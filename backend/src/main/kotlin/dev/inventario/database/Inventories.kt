package dev.inventario.database

import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import java.time.OffsetDateTime

/** Lock keys for one user's first save, kept clear of the registration lock (1). */
private const val USER_LOCKS = 1_000_000_000_000L

fun JdbcTransaction.inventoryOf(userId: Long): Long? =
    InventoryMembers.selectAll().where { InventoryMembers.userId eq userId }
        .orderBy(InventoryMembers.inventoryId)
        .firstOrNull()?.get(InventoryMembers.inventoryId)

/** Everyone in an inventory. The first one is who started it, or who has been there the longest. */
fun JdbcTransaction.membersOf(inventory: Long): List<Long> =
    InventoryMembers.selectAll().where { InventoryMembers.inventoryId eq inventory }
        .orderBy(InventoryMembers.joinedAt to SortOrder.ASC, InventoryMembers.userId to SortOrder.ASC)
        .map { it[InventoryMembers.userId] }

/** The user's inventory, created the first time it is needed. */
fun JdbcTransaction.ensureInventory(userId: Long): Long {
    // Two first requests at once must not make two inventories
    exec("SELECT pg_advisory_xact_lock(${USER_LOCKS + userId})")
    return inventoryOf(userId) ?: createInventory(userId)
}

private fun createInventory(user: Long): Long {
    val inventory = Inventories.insert { it[name] = "Mi bebé" }[Inventories.id]
    InventoryMembers.insert {
        it[inventoryId] = inventory
        it[userId] = user
        it[joinedAt] = OffsetDateTime.now()
    }
    return inventory
}
