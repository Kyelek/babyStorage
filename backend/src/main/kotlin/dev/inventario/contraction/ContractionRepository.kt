package dev.inventario.contraction

import dev.inventario.database.Contractions
import dev.inventario.database.Inventories
import dev.inventario.database.ensureInventory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Duration

private const val MAX_CONTRACTIONS = 300

/** Two starts this close are the same contraction, marked on both phones. */
private val SAME = Duration.ofSeconds(30)

/** Every operation can be repeated without harm, because phones send again whatever got no answer. */
class ContractionRepository(private val database: Database) {
    suspend fun find(userId: Long): Labour = query { labour(ensureInventory(userId)) }

    /** Starts one, or says when it ended. An end is never taken back. */
    suspend fun save(userId: Long, contraction: ValidContraction): Labour = query {
        val inventory = ensureInventory(userId)
        // Both phones may be saving at once
        Inventories.selectAll().where { Inventories.id eq inventory }.forUpdate().single()
        val near = Contractions.selectAll().where {
            (Contractions.inventoryId eq inventory) and
                (Contractions.startedAt greaterEq contraction.startedAt.minus(SAME)) and
                (Contractions.startedAt lessEq contraction.startedAt.plus(SAME))
        }.toList()
        val exact = near.find { it[Contractions.startedAt].toInstant() == contraction.startedAt.toInstant() }
        val same = exact ?: near.firstOrNull()
        if (same == null) {
            Contractions.insert {
                it[inventoryId] = inventory
                it[startedAt] = contraction.startedAt
                it[endedAt] = contraction.endedAt
            }
        } else if (contraction.endedAt != null && (exact != null || same[Contractions.endedAt] == null)) {
            val start = same[Contractions.startedAt]
            Contractions.update({ (Contractions.inventoryId eq inventory) and (Contractions.startedAt eq start) }) {
                it[endedAt] = maxOf(start, contraction.endedAt)
            }
        }
        labour(inventory)
    }

    suspend fun delete(userId: Long, start: Long): Labour = query {
        val inventory = ensureInventory(userId)
        Contractions.deleteWhere { (inventoryId eq inventory) and (startedAt eq instantOf(start)) }
        labour(inventory)
    }

    suspend fun clear(userId: Long): Labour = query {
        val inventory = ensureInventory(userId)
        Contractions.deleteWhere { inventoryId eq inventory }
        labour(inventory)
    }

    suspend fun setFirstBirth(userId: Long, first: Boolean): Labour = query {
        val inventory = ensureInventory(userId)
        Inventories.update({ Inventories.id eq inventory }) { it[firstBirth] = first }
        labour(inventory)
    }

    private fun labour(inventory: Long) = Labour(
        firstBirth = Inventories.selectAll().where { Inventories.id eq inventory }.single()[Inventories.firstBirth],
        contractions = Contractions.selectAll()
            .where { Contractions.inventoryId eq inventory }
            .orderBy(Contractions.startedAt to SortOrder.DESC)
            .limit(MAX_CONTRACTIONS)
            .map { row ->
                Contraction(
                    start = row[Contractions.startedAt].toInstant().toEpochMilli(),
                    end = row[Contractions.endedAt]?.toInstant()?.toEpochMilli(),
                )
            }
            .asReversed(),
    )

    private suspend fun <T> query(block: JdbcTransaction.() -> T): T =
        withContext(Dispatchers.IO) { transaction(database) { block() } }
}
