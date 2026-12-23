package dev.inventario

import io.ktor.http.HttpStatusCode
import kotlinx.serialization.Serializable

/** Every failure the API reports, as `{"error": "<name>"}`. */
enum class ApiError(val status: HttpStatusCode) {
    INVALID_DATA(HttpStatusCode.BadRequest),
    INVALID_CODE(HttpStatusCode.BadRequest),
    INVALID_CREDENTIALS(HttpStatusCode.Unauthorized),
    UNAUTHENTICATED(HttpStatusCode.Unauthorized),
    FORBIDDEN(HttpStatusCode.Forbidden),
    USERNAME_TAKEN(HttpStatusCode.Conflict),
    TOO_MANY_ATTEMPTS(HttpStatusCode.TooManyRequests),
    BABY_NOT_FOUND(HttpStatusCode.NotFound),
    EMAIL_UNAVAILABLE(HttpStatusCode.ServiceUnavailable),
    NOT_FOUND(HttpStatusCode.NotFound),
    SECTION_EXISTS(HttpStatusCode.Conflict),
    ALREADY_SLEEPING(HttpStatusCode.Conflict),
    WRONG_PASSWORD(HttpStatusCode.Forbidden),
}

class ApiException(val error: ApiError) : RuntimeException(error.name)

@Serializable
data class ErrorResponse(val error: String)

fun fail(error: ApiError): Nothing = throw ApiException(error)
