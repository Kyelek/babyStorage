package dev.inventario.log

import dev.inventario.ApiError
import dev.inventario.database.LogRecords
import dev.inventario.database.ensureInventory
import dev.inventario.fail
import dev.inventario.toText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.greaterEq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.or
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

private const val MAX_RECORDS = 200
private const val LATEST = 5

/** Every operation works inside the inventory of the user: ids of other inventories are NOT_FOUND. */
class LogRepository(private val database: Database, private val clock: Clock) {
    /** Newest first. */
    suspend fun records(userId: Long, kind: Kind): List<LogRecord> = query {
        val inventory = ensureInventory(userId)
        LogRecords.selectAll()
            .where { (LogRecords.inventoryId eq inventory) and (LogRecords.kind eq kind.name) }
            .orderBy(LogRecords.startedAt to SortOrder.DESC, LogRecords.id to SortOrder.DESC)
            .limit(MAX_RECORDS)
            .map { it.toRecord() }
    }

    /** What happened since the day of whoever looks began, and the latest records of any day. */
    suspend fun summary(userId: Long, since: OffsetDateTime): Summary = query {
        val inventory = ensureInventory(userId)
        val now = OffsetDateTime.now(clock)
        val today = LogRecords.selectAll().where {
            (LogRecords.inventoryId eq inventory) and
                (
                    (LogRecords.startedAt greaterEq since) or
                        (LogRecords.endedAt greater since) or
                        ((LogRecords.kind eq Kind.SLEEP.name) and LogRecords.endedAt.isNull())
                )
        }.toList()
        val sleeps = today.filter { it[LogRecords.kind] == Kind.SLEEP.name }
        val slept = sleeps.sumOf { row ->
            val start = maxOf(row[LogRecords.startedAt].toInstant(), since.toInstant())
            val end = (row[LogRecords.endedAt] ?: now).toInstant()
            Duration.between(start, end).seconds.coerceAtLeast(0)
        }
        Summary(
            feedings = today.count { it[LogRecords.kind] == Kind.FEEDING.name },
            diapers = today.count { it[LogRecords.kind] == Kind.DIAPER.name },
            sleepMinutes = slept / 60,
            sleepingSince = sleeps.find { it[LogRecords.endedAt] == null }?.get(LogRecords.startedAt)?.toText(),
            latest = LogRecords.selectAll()
                .where { LogRecords.inventoryId eq inventory }
                .orderBy(LogRecords.startedAt to SortOrder.DESC, LogRecords.id to SortOrder.DESC)
                .limit(LATEST)
                .map { it.toRecord() },
        )
    }

    suspend fun add(userId: Long, record: ValidRecord): LogRecord = query {
        val inventory = ensureInventory(userId)
        if (record.isOpenSleep()) checkAwake(inventory, except = null)
        val id = LogRecords.insert {
            it[inventoryId] = inventory
            it[kind] = record.kind.name
            it[startedAt] = record.startedAt
            it[endedAt] = record.endedAt
            it[detail] = record.detail
            it[amount] = record.amount
            it[notes] = record.notes
        }[LogRecords.id]
        find(id)
    }

    /** The kind of a record never changes. */
    suspend fun update(userId: Long, id: Long, record: ValidRecord): LogRecord = query {
        val inventory = ensureInventory(userId)
        if (record.isOpenSleep()) checkAwake(inventory, except = id)
        val changed = LogRecords.update({
            (LogRecords.id eq id) and (LogRecords.inventoryId eq inventory) and (LogRecords.kind eq record.kind.name)
        }) {
            it[startedAt] = record.startedAt
            it[endedAt] = record.endedAt
            it[detail] = record.detail
            it[amount] = record.amount
            it[notes] = record.notes
        }
        if (changed == 0) fail(ApiError.NOT_FOUND)
        find(id)
    }

    suspend fun delete(userId: Long, record: Long): Unit = query {
        val inventory = ensureInventory(userId)
        val deleted = LogRecords.deleteWhere { (id eq record) and (inventoryId eq inventory) }
        if (deleted == 0) fail(ApiError.NOT_FOUND)
    }

    private fun ValidRecord.isOpenSleep() = kind == Kind.SLEEP && endedAt == null

    private fun checkAwake(inventory: Long, except: Long?) {
        val sleeping = LogRecords.selectAll().where {
            (LogRecords.inventoryId eq inventory) and (LogRecords.kind eq Kind.SLEEP.name) and LogRecords.endedAt.isNull()
        }.any { it[LogRecords.id] != except }
        if (sleeping) fail(ApiError.ALREADY_SLEEPING)
    }

    private fun find(id: Long): LogRecord = LogRecords.selectAll().where { LogRecords.id eq id }.single().toRecord()

    private fun ResultRow.toRecord() = LogRecord(
        id = this[LogRecords.id],
        kind = Kind.valueOf(this[LogRecords.kind]),
        startedAt = this[LogRecords.startedAt].toText(),
        endedAt = this[LogRecords.endedAt]?.toText(),
        detail = this[LogRecords.detail],
        amount = this[LogRecords.amount],
        notes = this[LogRecords.notes],
    )

    private suspend fun <T> query(block: JdbcTransaction.() -> T): T =
        withContext(Dispatchers.IO) { transaction(database) { block() } }
}
