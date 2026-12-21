package dev.inventario.account

import dev.inventario.database.Sessions
import dev.inventario.database.Users
import dev.inventario.security.sha256
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.JoinType
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.time.Clock
import java.time.OffsetDateTime

class AccountRepository(private val database: Database, private val clock: Clock) {
    /** The owner of a session that is still valid, or null. */
    suspend fun findBySession(token: String): Account? = withContext(Dispatchers.IO) {
        transaction(database) {
            val now = OffsetDateTime.now(clock)
            Sessions.join(Users, JoinType.INNER, Sessions.userId, Users.id)
                .selectAll()
                .where { (Sessions.tokenHash eq sha256(token)) and (Sessions.expiresAt greater now) }
                .singleOrNull()
                ?.toAccount(now)
        }
    }
}

fun ResultRow.toAccount(now: OffsetDateTime): Account {
    val expiresAt = this[Users.planExpiresAt]
    val expired = expiresAt != null && !expiresAt.isAfter(now)
    return Account(
        id = this[Users.id],
        username = this[Users.username],
        role = Role.valueOf(this[Users.role]),
        plan = if (expired) Plan.FREE else Plan.valueOf(this[Users.plan]),
    )
}
