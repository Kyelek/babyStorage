package dev.inventario.log

import dev.inventario.ApiError
import dev.inventario.fail
import dev.inventario.orNullIfBlank
import dev.inventario.parseInstant
import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.OffsetDateTime

enum class Kind(val details: Set<String> = emptySet(), val amounts: IntRange? = null) {
    /** Minutes at the breast or millilitres in a bottle. */
    FEEDING(setOf("BREAST_LEFT", "BREAST_RIGHT", "BOTTLE", "SOLIDS"), 1..1000),
    SLEEP,
    DIAPER(setOf("WET", "DIRTY", "BOTH")),

    /** Grams. */
    WEIGHT(amounts = 300..40_000),
}

@Serializable
data class LogRecord(
    val id: Long,
    val kind: Kind,
    val startedAt: String,
    val endedAt: String?,
    val detail: String?,
    val amount: Int?,
    val notes: String?,
)

@Serializable
data class LogRecordData(
    val kind: Kind,
    val startedAt: String,
    val endedAt: String? = null,
    val detail: String? = null,
    val amount: Int? = null,
    val notes: String? = null,
)

class ValidRecord(
    val kind: Kind,
    val startedAt: OffsetDateTime,
    val endedAt: OffsetDateTime?,
    val detail: String?,
    val amount: Int?,
    val notes: String?,
)

/** [sleepMinutes] counts from the start of the day asked for, the sleep still going on included. */
@Serializable
data class Summary(
    val feedings: Int,
    val diapers: Int,
    val sleepMinutes: Long,
    val sleepingSince: String?,
    val latest: List<LogRecord>,
)

/** Phones are not always on time, so a little of the future is allowed. */
private val CLOCK_DRIFT = Duration.ofMinutes(10)

fun LogRecordData.validated(now: OffsetDateTime): ValidRecord {
    val start = parseInstant(startedAt)
    val end = endedAt?.let(::parseInstant)
    val cleanNotes = notes.orNullIfBlank()
    val latest = now.plus(CLOCK_DRIFT)
    val valid = !start.isAfter(latest) &&
        start.isAfter(now.minusYears(4)) &&
        (if (kind.details.isEmpty()) detail == null else detail in kind.details) &&
        (amount == null || (kind.amounts != null && amount in kind.amounts)) &&
        (kind != Kind.WEIGHT || amount != null) &&
        (end == null || (kind == Kind.SLEEP && !end.isBefore(start) && !end.isAfter(latest))) &&
        (end == null || Duration.between(start, end) <= Duration.ofDays(1)) &&
        (cleanNotes?.length ?: 0) <= 300
    if (!valid) fail(ApiError.INVALID_DATA)
    return ValidRecord(kind, start, end, detail, amount, cleanNotes)
}
