package dev.inventario.baby

import dev.inventario.ApiError
import dev.inventario.fail
import kotlinx.serialization.Serializable
import java.time.LocalDate
import java.time.format.DateTimeParseException

enum class Sex { GIRL, BOY, UNKNOWN }

/** What the API sends and receives. Dates are `YYYY-MM-DD`. */
@Serializable
data class Baby(
    val name: String? = null,
    val sex: Sex = Sex.UNKNOWN,
    val born: Boolean = false,
    val dueDate: String? = null,
    val birthDate: String? = null,
)

/** A baby checked against [today]: the date of whoever is furthest ahead, so nobody is told their today is the future. */
class ValidBaby(val name: String?, val sex: Sex, val born: Boolean, val dueDate: LocalDate?, val birthDate: LocalDate?)

fun Baby.validated(today: LocalDate): ValidBaby {
    val cleanName = name?.trim()?.takeIf { it.isNotEmpty() }
    val due = dueDate?.let(::parseDate)
    val birth = if (born) birthDate?.let(::parseDate) else null
    val valid = (cleanName == null || cleanName.length <= 40) &&
        if (born) {
            birth != null && !birth.isAfter(today) && birth.isAfter(today.minusYears(3))
        } else {
            due != null && !due.isBefore(today.minusDays(60)) && !due.isAfter(today.plusDays(300))
        }
    if (!valid) fail(ApiError.INVALID_DATA)
    return ValidBaby(cleanName, sex, born, due, birth)
}

private fun parseDate(text: String): LocalDate =
    try {
        LocalDate.parse(text)
    } catch (_: DateTimeParseException) {
        fail(ApiError.INVALID_DATA)
    }
