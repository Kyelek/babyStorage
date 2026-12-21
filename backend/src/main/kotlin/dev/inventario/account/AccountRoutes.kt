package dev.inventario.account

import dev.inventario.ApiError
import dev.inventario.fail
import io.ktor.server.application.ApplicationCall
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get

const val SESSION_COOKIE = "session"

/** The signed-in account, if it may do this. Otherwise the request ends with 401 or 403. */
suspend fun ApplicationCall.requireAccount(
    accounts: AccountRepository,
    plan: Plan = Plan.FREE,
    role: Role = Role.USER,
): Account {
    val account = request.cookies[SESSION_COOKIE]?.let { accounts.findBySession(it) } ?: fail(ApiError.UNAUTHENTICATED)
    if (!account.allows(plan, role)) fail(ApiError.FORBIDDEN)
    return account
}

fun Route.accountRoutes(accounts: AccountRepository) {
    get("/api/me") {
        call.respond(call.requireAccount(accounts))
    }
}
