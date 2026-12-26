package dev.inventario.contraction

import dev.inventario.ApiError
import dev.inventario.fail
import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset

/** Both in milliseconds since 1970. When it started is also what identifies it. */
@Serializable
data class Contraction(val start: Long, val end: Long?)

/** Oldest first. */
@Serializable
data class Labour(val firstBirth: Boolean?, val contractions: List<Contraction>)

@Serializable
data class ContractionEnd(val end: Long? = null)

@Serializable
data class FirstBirth(val firstBirth: Boolean)

class ValidContraction(val startedAt: OffsetDateTime, val endedAt: OffsetDateTime?)

/** Phones are not always on time, so a little of the future is allowed. */
private val CLOCK_DRIFT = Duration.ofMinutes(10)

fun validContraction(start: Long, end: Long?, now: OffsetDateTime): ValidContraction {
    val nowMs = now.toInstant().toEpochMilli()
    val latest = nowMs + CLOCK_DRIFT.toMillis()
    val valid = start in (nowMs - Duration.ofDays(365).toMillis())..latest &&
        (end == null || (end in start..latest && end - start <= Duration.ofDays(1).toMillis()))
    if (!valid) fail(ApiError.INVALID_DATA)
    return ValidContraction(instantOf(start), end?.let(::instantOf))
}

fun instantOf(milliseconds: Long): OffsetDateTime =
    Instant.ofEpochMilli(milliseconds).atOffset(ZoneOffset.UTC)
