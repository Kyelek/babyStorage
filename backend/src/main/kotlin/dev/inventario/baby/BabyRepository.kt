package dev.inventario.baby

import dev.inventario.database.Babies
import dev.inventario.database.ensureInventory
import dev.inventario.database.inventoryOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.upsert
import java.time.Clock
import java.time.OffsetDateTime

class BabyRepository(private val database: Database, private val clock: Clock) {
    suspend fun find(userId: Long): Baby? = query {
        inventoryOf(userId)?.let { inventory ->
            Babies.selectAll().where { Babies.inventoryId eq inventory }.singleOrNull()?.toBaby()
        }
    }

    /** Saves the baby of the user's inventory, creating the inventory the first time. */
    suspend fun save(userId: Long, baby: ValidBaby): Baby = query {
        val inventory = ensureInventory(userId)
        Babies.upsert {
            it[inventoryId] = inventory
            it[name] = baby.name
            it[sex] = baby.sex.name
            it[born] = baby.born
            it[dueDate] = baby.dueDate
            it[birthDate] = baby.birthDate
            it[updatedAt] = OffsetDateTime.now(clock)
        }
        Babies.selectAll().where { Babies.inventoryId eq inventory }.single().toBaby()
    }

    private fun ResultRow.toBaby() = Baby(
        name = this[Babies.name],
        sex = Sex.valueOf(this[Babies.sex]),
        born = this[Babies.born],
        dueDate = this[Babies.dueDate]?.toString(),
        birthDate = this[Babies.birthDate]?.toString(),
    )

    private suspend fun <T> query(block: JdbcTransaction.() -> T): T =
        withContext(Dispatchers.IO) { transaction(database) { block() } }
}
