package dev.inventario.account

import dev.inventario.ApiError
import dev.inventario.auth.LoginLimiter
import dev.inventario.auth.clearSession
import dev.inventario.auth.hashing
import dev.inventario.config.AuthSettings
import dev.inventario.fail
import dev.inventario.live.Live
import dev.inventario.live.Topic
import dev.inventario.security.Passwords
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.util.AttributeKey
import kotlinx.serialization.Serializable

const val SESSION_COOKIE = "session"

/** Who makes the request, once [requireAccount] has checked it. */
val USER_ID = AttributeKey<Long>("userId")

/** The signed-in account, if it may do this. Otherwise the request ends with 401 or 403. */
suspend fun ApplicationCall.requireAccount(
    accounts: AccountRepository,
    plan: Plan = Plan.FREE,
    role: Role = Role.USER,
): Account {
    val account = request.cookies[SESSION_COOKIE]?.let { accounts.findBySession(it) } ?: fail(ApiError.UNAUTHENTICATED)
    if (!account.allows(plan, role)) fail(ApiError.FORBIDDEN)
    attributes.put(USER_ID, account.id)
    return account
}

@Serializable
data class DeleteAccountRequest(val password: String)

fun Route.accountRoutes(accounts: AccountRepository, settings: AuthSettings, limiter: LoginLimiter, live: Live) {
    get("/api/me") {
        call.respond(call.requireAccount(accounts))
    }

    // A POST and not a DELETE, because it carries the password in its body
    post("/api/me/delete") {
        val account = call.requireAccount(accounts)
        val password = call.receive<DeleteAccountRequest>().password
        val username = account.username.lowercase()
        // An open session is not enough to guess the password
        if (!limiter.tryAcquire(username)) fail(ApiError.TOO_MANY_ATTEMPTS)
        val hash = accounts.passwordHash(account.id)
        val matches = password.toByteArray().size <= 72 && hashing { Passwords.matches(password, hash) }
        if (!matches) fail(ApiError.WRONG_PASSWORD)

        limiter.reset(username)
        val others = live.membersWith(account.id) - account.id
        accounts.delete(account.id)
        live.send(others, Topic.FAMILY)
        call.clearSession(settings)
        call.respond(HttpStatusCode.NoContent)
    }
}
