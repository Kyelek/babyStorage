package dev.inventario.auth

import dev.inventario.ApiError
import dev.inventario.account.SESSION_COOKIE
import dev.inventario.config.AuthSettings
import dev.inventario.email.EmailSender
import dev.inventario.fail
import dev.inventario.security.Passwords
import dev.inventario.security.newCode
import dev.inventario.security.newToken
import dev.inventario.security.sha256
import io.ktor.http.Cookie
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Compared against when there is no such user, so that answering takes just as long. */
private val NO_USER_HASH: String by lazy { Passwords.hash("no user has this password") }

fun Route.authRoutes(
    repository: AuthRepository,
    emails: EmailSender,
    settings: AuthSettings,
    limiter: LoginLimiter,
) = route("/api/auth") {
    val vault = settings.vault

    post("/register") {
        val request = call.receive<RegisterRequest>().validated()
        val token = newToken()
        val code = newCode()
        val registration = NewRegistration(
            tokenHash = sha256(token),
            username = request.username,
            emailHash = vault.fingerprint("email:${request.email}"),
            emailEncrypted = vault.encrypt(request.email),
            passwordHash = hashing { Passwords.hash(request.password) },
            codeHash = vault.fingerprint("code:$code"),
            acceptsNews = request.acceptsNews,
        )
        val isNew = repository.startRegistration(registration)
        try {
            if (isNew) {
                emails.send(
                    request.email,
                    "Tu código de Mi bebé y yo",
                    "Tu código es $code\n\nCaduca en 15 minutos. Si no has pedido una cuenta, ignora este mensaje.",
                )
            } else {
                emails.send(
                    request.email,
                    "Ya tienes cuenta en Mi bebé y yo",
                    "Alguien ha intentado crear una cuenta con tu correo, pero ya tienes una. Entra con tu usuario.",
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            call.application.log.error("Could not send the registration email: ${e.message}")
            repository.cancelRegistration(registration)
            fail(ApiError.EMAIL_UNAVAILABLE)
        }
        call.respond(HttpStatusCode.Accepted, RegisterResponse(token))
    }

    post("/register/confirm") {
        val request = call.receive<ConfirmRequest>()
        val session = newToken()
        val account = repository.confirmRegistration(
            request.registrationToken,
            vault.fingerprint("code:${request.code.trim()}"),
            session,
        )
        call.setSession(session, settings)
        call.respond(HttpStatusCode.Created, account)
    }

    post("/login") {
        val request = call.receive<LoginRequest>()
        val username = request.username.trim().lowercase()
        if (username.length > 30 || request.password.toByteArray().size > 72) fail(ApiError.INVALID_CREDENTIALS)
        if (!limiter.tryAcquire(username)) fail(ApiError.TOO_MANY_ATTEMPTS)

        val credentials = repository.findCredentials(username)
        val matches = hashing { Passwords.matches(request.password, credentials?.passwordHash ?: NO_USER_HASH) }
        if (credentials == null || !matches) fail(ApiError.INVALID_CREDENTIALS)

        limiter.reset(username)
        val session = newToken()
        val account = repository.createSession(credentials.userId, session)
        call.setSession(session, settings)
        call.respond(account)
    }

    post("/password/forgot") {
        val email = call.receive<ForgotPasswordRequest>().validated().email
        val token = newToken()
        val code = newCode()
        val emailHash = vault.fingerprint("email:$email")
        val username = repository.startRecovery(token, emailHash, vault.fingerprint("code:$code"))
        try {
            if (username != null) {
                emails.send(
                    email,
                    "Cambia tu contraseña de Mi bebé y yo",
                    "Tu código es $code\n\nTu usuario es $username. El código caduca en 15 minutos. " +
                        "Si no lo has pedido, ignora este mensaje: tu contraseña no cambia.",
                )
            } else {
                emails.send(
                    email,
                    "No tienes cuenta en Mi bebé y yo",
                    "Alguien ha pedido cambiar la contraseña de este correo, pero no tiene ninguna cuenta. " +
                        "Si has sido tú, prueba con otro correo o crea una cuenta.",
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            call.application.log.error("Could not send the recovery email: ${e.message}")
            repository.cancelRecovery(token, emailHash)
            fail(ApiError.EMAIL_UNAVAILABLE)
        }
        call.respond(HttpStatusCode.Accepted, ForgotPasswordResponse(token))
    }

    post("/password/reset") {
        val request = call.receive<ResetPasswordRequest>().validated()
        val session = newToken()
        val account = repository.resetPassword(
            request.recoveryToken,
            vault.fingerprint("code:${request.code.trim()}"),
            hashing { Passwords.hash(request.password) },
            session,
        )
        limiter.reset(account.username.lowercase())
        call.setSession(session, settings)
        call.respond(account)
    }

    post("/logout") {
        call.request.cookies[SESSION_COOKIE]?.let { repository.deleteSession(it) }
        call.clearSession(settings)
        call.respond(HttpStatusCode.NoContent)
    }
}

/** bcrypt is slow on purpose, so it stays off the threads that answer requests. */
suspend fun <T> hashing(block: () -> T): T = withContext(Dispatchers.Default) { block() }

private fun ApplicationCall.setSession(token: String, settings: AuthSettings) {
    response.cookies.append(sessionCookie(token, SESSION_LIFETIME.seconds.toInt(), settings))
}

fun ApplicationCall.clearSession(settings: AuthSettings) {
    response.cookies.append(sessionCookie("", maxAge = 0, settings))
}

// Lax keeps other sites from using the session in their requests
private fun sessionCookie(value: String, maxAge: Int, settings: AuthSettings) = Cookie(
    name = SESSION_COOKIE,
    value = value,
    maxAge = maxAge,
    path = "/",
    secure = settings.secureCookie,
    httpOnly = true,
    extensions = mapOf("SameSite" to "Lax"),
)
