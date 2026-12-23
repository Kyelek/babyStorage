package dev.inventario

import io.ktor.server.application.ApplicationCall
import java.time.DateTimeException
import java.time.OffsetDateTime
import java.time.ZoneOffset

/** An instant with its time zone, such as `2026-12-23T10:00:00Z`, or INVALID_DATA. */
fun parseInstant(text: String): OffsetDateTime =
    try {
        OffsetDateTime.parse(text).withOffsetSameInstant(ZoneOffset.UTC)
    } catch (_: DateTimeException) {
        fail(ApiError.INVALID_DATA)
    }

fun OffsetDateTime.toText(): String = toInstant().toString()

/** Trimmed, or null if there is nothing left. */
fun String?.orNullIfBlank(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

/** A numeric id of the path. Anything else cannot exist. */
fun ApplicationCall.pathId(name: String = "id"): Long = parameters[name]?.toLongOrNull() ?: fail(ApiError.NOT_FOUND)
