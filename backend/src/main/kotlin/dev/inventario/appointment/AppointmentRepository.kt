package dev.inventario.appointment

import dev.inventario.ApiError
import dev.inventario.database.Appointments
import dev.inventario.database.ensureInventory
import dev.inventario.fail
import dev.inventario.toText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

/** Every operation works inside the inventory of the user: ids of other inventories are NOT_FOUND. */
class AppointmentRepository(private val database: Database) {
    /** Earliest first. */
    suspend fun all(userId: Long): List<Appointment> = query {
        val inventory = ensureInventory(userId)
        Appointments.selectAll().where { Appointments.inventoryId eq inventory }
            .orderBy(Appointments.startsAt)
            .map { it.toAppointment() }
    }

    suspend fun add(userId: Long, appointment: ValidAppointment): Appointment = query {
        val inventory = ensureInventory(userId)
        val id = Appointments.insert {
            it[inventoryId] = inventory
            it[title] = appointment.title
            it[startsAt] = appointment.startsAt
            it[place] = appointment.place
            it[notes] = appointment.notes
        }[Appointments.id]
        find(id)
    }

    suspend fun update(userId: Long, id: Long, appointment: ValidAppointment): Appointment = query {
        val inventory = ensureInventory(userId)
        val changed = Appointments.update({ (Appointments.id eq id) and (Appointments.inventoryId eq inventory) }) {
            it[title] = appointment.title
            it[startsAt] = appointment.startsAt
            it[place] = appointment.place
            it[notes] = appointment.notes
        }
        if (changed == 0) fail(ApiError.NOT_FOUND)
        find(id)
    }

    suspend fun delete(userId: Long, appointment: Long): Unit = query {
        val inventory = ensureInventory(userId)
        val deleted = Appointments.deleteWhere { (id eq appointment) and (inventoryId eq inventory) }
        if (deleted == 0) fail(ApiError.NOT_FOUND)
    }

    private fun find(id: Long) = Appointments.selectAll().where { Appointments.id eq id }.single().toAppointment()

    private fun ResultRow.toAppointment() = Appointment(
        id = this[Appointments.id],
        title = this[Appointments.title],
        startsAt = this[Appointments.startsAt].toText(),
        place = this[Appointments.place],
        notes = this[Appointments.notes],
    )

    private suspend fun <T> query(block: JdbcTransaction.() -> T): T =
        withContext(Dispatchers.IO) { transaction(database) { block() } }
}
