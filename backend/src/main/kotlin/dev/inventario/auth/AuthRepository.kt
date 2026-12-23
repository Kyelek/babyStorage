package dev.inventario.auth

import dev.inventario.ApiError
import dev.inventario.account.Account
import dev.inventario.account.toAccount
import dev.inventario.database.AccountCodes
import dev.inventario.database.EmailSends
import dev.inventario.database.PendingRegistrations
import dev.inventario.database.Sessions
import dev.inventario.database.Users
import dev.inventario.fail
import dev.inventario.security.sha256
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import java.time.Duration
import java.time.OffsetDateTime

val SESSION_LIFETIME: Duration = Duration.ofDays(30)
private val CODE_LIFETIME = Duration.ofMinutes(15)
private const val MAX_CODE_TRIES = 5
private const val MAX_SENDS_PER_HOUR = 5
private const val REGISTRATION = "REGISTRATION"
private const val PASSWORD = "PASSWORD"

class NewRegistration(
    val tokenHash: String,
    val username: String,
    val emailHash: String,
    val emailEncrypted: String,
    val passwordHash: String,
    val codeHash: String,
    val acceptsNews: Boolean,
)

class Credentials(val userId: Long, val passwordHash: String)

class AuthRepository(private val database: Database, private val clock: Clock) {
    /**
     * Saves a registration waiting for its code. Returns false if the email already has an account:
     * it is saved all the same, with no code, so that nothing outside tells the two cases apart.
     */
    suspend fun startRegistration(registration: NewRegistration): Boolean = query {
        // Registrations go one at a time, so two cannot take the same name or dodge the email limit
        exec("SELECT pg_advisory_xact_lock(1)")
        val now = now()
        PendingRegistrations.deleteWhere { expiresAt less now }
        checkEmailLimit(registration.emailHash, REGISTRATION, now)

        val name = registration.username.lowercase()
        val reserved = !PendingRegistrations.selectAll().where {
            (PendingRegistrations.username.lowerCase() eq name) and
                (PendingRegistrations.emailHash neq registration.emailHash)
        }.empty()
        if (reserved || usernameExists(name)) fail(ApiError.USERNAME_TAKEN)

        val free = Users.selectAll().where { Users.emailHash eq registration.emailHash }.empty()

        PendingRegistrations.deleteWhere { emailHash eq registration.emailHash }
        PendingRegistrations.insert {
            it[tokenHash] = registration.tokenHash
            it[username] = registration.username
            it[emailHash] = registration.emailHash
            it[emailEncrypted] = registration.emailEncrypted
            it[passwordHash] = registration.passwordHash
            it[codeHash] = if (free) registration.codeHash else null
            it[expiresAt] = now.plus(CODE_LIFETIME)
            it[acceptsNews] = registration.acceptsNews
        }
        recordSend(registration.emailHash, REGISTRATION, now)
        free
    }

    /** Undoes [startRegistration] when the email could not be sent, so it can be retried at once. */
    suspend fun cancelRegistration(registration: NewRegistration): Unit = query {
        PendingRegistrations.deleteWhere { tokenHash eq registration.tokenHash }
        forgetSends(registration.emailHash, REGISTRATION)
    }

    /** Creates the account and signs it in if the code is right. */
    suspend fun confirmRegistration(token: String, codeHash: String, sessionToken: String): Account {
        // Failures come back as a value: throwing inside would roll back the count of wrong codes
        val result: Any = query {
            val now = now()
            val hash = sha256(token)
            val pending = PendingRegistrations.selectAll()
                .where { (PendingRegistrations.tokenHash eq hash) and (PendingRegistrations.expiresAt greater now) }
                .forUpdate()
                .singleOrNull()
                ?: return@query ApiError.INVALID_CODE
            val tries = pending[PendingRegistrations.attempts]
            if (tries >= MAX_CODE_TRIES) return@query ApiError.TOO_MANY_ATTEMPTS

            if (pending[PendingRegistrations.codeHash] != codeHash) {
                PendingRegistrations.update({ PendingRegistrations.tokenHash eq hash }) {
                    it[attempts] = tries + 1
                }
                return@query ApiError.INVALID_CODE
            }

            val userId = Users.insert {
                it[username] = pending[PendingRegistrations.username]
                it[emailHash] = pending[PendingRegistrations.emailHash]
                it[emailEncrypted] = pending[PendingRegistrations.emailEncrypted]
                it[passwordHash] = pending[PendingRegistrations.passwordHash]
                it[termsAcceptedAt] = now
                it[newsConsentAt] = if (pending[PendingRegistrations.acceptsNews]) now else null
            }[Users.id]
            PendingRegistrations.deleteWhere { tokenHash eq hash }
            insertSession(userId, sessionToken, now)
            Users.selectAll().where { Users.id eq userId }.single().toAccount(now)
        }
        return result as? Account ?: fail(result as ApiError)
    }

    /**
     * Saves a code to change the password and returns the username, or null if nobody has that email.
     * A code is saved all the same, so that nothing outside tells the two cases apart.
     */
    suspend fun startRecovery(token: String, email: String, code: String): String? = query {
        // Shares the registration lock, so two requests cannot dodge the email limit
        exec("SELECT pg_advisory_xact_lock(1)")
        val now = now()
        AccountCodes.deleteWhere { expiresAt less now }
        checkEmailLimit(email, PASSWORD, now)
        val user = Users.selectAll().where { Users.emailHash eq email }.singleOrNull()

        AccountCodes.deleteWhere { (emailHash eq email) and (operation eq PASSWORD) }
        AccountCodes.insert {
            it[tokenHash] = sha256(token)
            it[userId] = user?.get(Users.id)
            it[operation] = PASSWORD
            it[step] = "CODE"
            it[emailHash] = email
            it[codeHash] = if (user != null) code else null
            it[expiresAt] = now.plus(CODE_LIFETIME)
        }
        recordSend(email, PASSWORD, now)
        user?.get(Users.username)
    }

    /** Undoes [startRecovery] when the email could not be sent. */
    suspend fun cancelRecovery(token: String, email: String): Unit = query {
        val hash = sha256(token)
        AccountCodes.deleteWhere { tokenHash eq hash }
        forgetSends(email, PASSWORD)
    }

    /** Changes the password if the code is right, closes every session and opens a new one. */
    suspend fun resetPassword(token: String, code: String, newPasswordHash: String, sessionToken: String): Account {
        // As in confirmRegistration: throwing inside would roll back the count of wrong codes
        val result: Any = query {
            val now = now()
            val hash = sha256(token)
            val saved = AccountCodes.selectAll().where {
                (AccountCodes.tokenHash eq hash) and
                    (AccountCodes.operation eq PASSWORD) and
                    (AccountCodes.expiresAt greater now)
            }.forUpdate().singleOrNull() ?: return@query ApiError.INVALID_CODE
            val tries = saved[AccountCodes.attempts]
            if (tries >= MAX_CODE_TRIES) return@query ApiError.TOO_MANY_ATTEMPTS

            val user = saved[AccountCodes.userId]
            if (user == null || saved[AccountCodes.codeHash] != code) {
                AccountCodes.update({ AccountCodes.tokenHash eq hash }) { it[attempts] = tries + 1 }
                return@query ApiError.INVALID_CODE
            }

            Users.update({ Users.id eq user }) { it[passwordHash] = newPasswordHash }
            AccountCodes.deleteWhere { tokenHash eq hash }
            Sessions.deleteWhere { userId eq user }
            insertSession(user, sessionToken, now)
            Users.selectAll().where { Users.id eq user }.single().toAccount(now)
        }
        return result as? Account ?: fail(result as ApiError)
    }

    suspend fun findCredentials(username: String): Credentials? = query {
        Users.selectAll()
            .where { Users.username.lowerCase() eq username.lowercase() }
            .singleOrNull()
            ?.let { Credentials(it[Users.id], it[Users.passwordHash]) }
    }

    suspend fun createSession(userId: Long, token: String): Account = query {
        val now = now()
        Sessions.deleteWhere { expiresAt less now }
        insertSession(userId, token, now)
        Users.selectAll().where { Users.id eq userId }.single().toAccount(now)
    }

    suspend fun deleteSession(token: String): Unit = query {
        val hash = sha256(token)
        Sessions.deleteWhere { tokenHash eq hash }
    }

    private fun insertSession(user: Long, token: String, now: OffsetDateTime) {
        Sessions.insert {
            it[userId] = user
            it[tokenHash] = sha256(token)
            it[expiresAt] = now.plus(SESSION_LIFETIME)
        }
    }

    /** One email a minute and a few per hour to each address. */
    private fun checkEmailLimit(email: String, reason: String, now: OffsetDateTime) {
        EmailSends.deleteWhere { sentAt less now.minusHours(1) }
        val sends = EmailSends.selectAll()
            .where { (EmailSends.emailHash eq email) and (EmailSends.purpose eq reason) }
            .map { it[EmailSends.sentAt] }
        if (sends.size >= MAX_SENDS_PER_HOUR || sends.any { it.isAfter(now.minusMinutes(1)) }) {
            fail(ApiError.TOO_MANY_ATTEMPTS)
        }
    }

    private fun recordSend(email: String, reason: String, now: OffsetDateTime) {
        EmailSends.insert {
            it[emailHash] = email
            it[purpose] = reason
            it[sentAt] = now
        }
    }

    private fun forgetSends(email: String, reason: String) {
        EmailSends.deleteWhere { (emailHash eq email) and (purpose eq reason) }
    }

    private fun usernameExists(lowercaseName: String) =
        !Users.selectAll().where { Users.username.lowerCase() eq lowercaseName }.empty()

    private fun now(): OffsetDateTime = OffsetDateTime.now(clock)

    private suspend fun <T> query(block: JdbcTransaction.() -> T): T =
        withContext(Dispatchers.IO) { transaction(database) { block() } }
}
