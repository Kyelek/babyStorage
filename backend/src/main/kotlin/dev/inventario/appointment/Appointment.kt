package dev.inventario.appointment

import dev.inventario.ApiError
import dev.inventario.fail
import dev.inventario.orNullIfBlank
import dev.inventario.parseInstant
import kotlinx.serialization.Serializable
import java.time.OffsetDateTime

@Serializable
data class Appointment(val id: Long, val title: String, val startsAt: String, val place: String?, val notes: String?)

@Serializable
data class AppointmentData(val title: String, val startsAt: String, val place: String? = null, val notes: String? = null)

class ValidAppointment(val title: String, val startsAt: OffsetDateTime, val place: String?, val notes: String?)

fun AppointmentData.validated(now: OffsetDateTime): ValidAppointment {
    val start = parseInstant(startsAt)
    val clean = ValidAppointment(title.trim(), start, place.orNullIfBlank(), notes.orNullIfBlank())
    val valid = clean.title.length in 1..80 &&
        start.isAfter(now.minusYears(4)) &&
        start.isBefore(now.plusYears(4)) &&
        (clean.place?.length ?: 0) <= 120 &&
        (clean.notes?.length ?: 0) <= 500
    if (!valid) fail(ApiError.INVALID_DATA)
    return clean
}
