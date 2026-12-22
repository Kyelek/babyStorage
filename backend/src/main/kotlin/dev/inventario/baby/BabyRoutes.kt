package dev.inventario.baby

import dev.inventario.ApiError
import dev.inventario.account.AccountRepository
import dev.inventario.account.requireAccount
import dev.inventario.fail
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import java.time.Clock
import java.time.LocalDate
import java.time.ZoneOffset

fun Route.babyRoutes(babies: BabyRepository, accounts: AccountRepository, clock: Clock) = route("/api/baby") {
    get {
        val account = call.requireAccount(accounts)
        call.respond(babies.find(account.id) ?: fail(ApiError.BABY_NOT_FOUND))
    }

    put {
        val account = call.requireAccount(accounts)
        // The furthest-ahead time zone, so a birth "today" is accepted everywhere
        val today = LocalDate.ofInstant(clock.instant(), ZoneOffset.ofHours(14))
        val baby = call.receive<Baby>().validated(today)
        call.respond(babies.save(account.id, baby))
    }
}
