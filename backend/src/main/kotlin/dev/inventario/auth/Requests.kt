package dev.inventario.auth

import dev.inventario.ApiError
import dev.inventario.fail
import kotlinx.serialization.Serializable

private val USERNAME = Regex("""[\p{L}\p{N} ._-]{3,30}""")
private val EMAIL = Regex("""[^@\s]+@[^@\s]+\.[^@\s]+""")

private fun isValidEmail(email: String) = EMAIL.matches(email) && email.toByteArray().size <= 254

// bcrypt ignores everything past 72 bytes
private fun isValidPassword(password: String) = password.length >= 8 && password.toByteArray().size <= 72

@Serializable
data class RegisterRequest(
    val username: String,
    val email: String,
    val password: String,
    val acceptedTerms: Boolean = false,
    val acceptsNews: Boolean = false,
) {
    /** The request with its spaces trimmed and the email in lower case, or INVALID_DATA. */
    fun validated(): RegisterRequest {
        val clean = copy(username = username.trim(), email = email.trim().lowercase())
        val valid = USERNAME.matches(clean.username) &&
            isValidEmail(clean.email) &&
            isValidPassword(password) &&
            acceptedTerms
        if (!valid) fail(ApiError.INVALID_DATA)
        return clean
    }
}

@Serializable
data class RegisterResponse(val registrationToken: String)

@Serializable
data class ConfirmRequest(val registrationToken: String, val code: String)

@Serializable
data class LoginRequest(val username: String, val password: String)

@Serializable
data class ForgotPasswordRequest(val email: String) {
    fun validated(): ForgotPasswordRequest {
        val clean = ForgotPasswordRequest(email.trim().lowercase())
        if (!isValidEmail(clean.email)) fail(ApiError.INVALID_DATA)
        return clean
    }
}

@Serializable
data class ForgotPasswordResponse(val recoveryToken: String)

@Serializable
data class ResetPasswordRequest(val recoveryToken: String, val code: String, val password: String) {
    fun validated(): ResetPasswordRequest {
        if (!isValidPassword(password)) fail(ApiError.INVALID_DATA)
        return this
    }
}
