package dev.inventario.account

import dev.inventario.database.Inventories
import dev.inventario.database.InventoryMembers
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
import org.jetbrains.exposed.v1.jdbc.deleteWhere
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

    suspend fun passwordHash(userId: Long): String = withContext(Dispatchers.IO) {
        transaction(database) {
            Users.selectAll().where { Users.id eq userId }.single()[Users.passwordHash]
        }
    }

    /** Deletes the account and everything that was only its own. A shared inventory stays with its other members. */
    suspend fun delete(user: Long): Unit = withContext(Dispatchers.IO) {
        transaction(database) {
            val own = InventoryMembers.selectAll().where { InventoryMembers.userId eq user }
                .map { it[InventoryMembers.inventoryId] }
                .filter { inventory ->
                    InventoryMembers.selectAll().where { InventoryMembers.inventoryId eq inventory }.count() == 1L
                }
            own.forEach { inventory -> Inventories.deleteWhere { id eq inventory } }
            Users.deleteWhere { id eq user }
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
