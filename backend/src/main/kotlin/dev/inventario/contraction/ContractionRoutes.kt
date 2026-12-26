package dev.inventario.contraction

import dev.inventario.account.AccountRepository
import dev.inventario.account.requireAccount
import dev.inventario.pathId
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import java.time.Clock
import java.time.OffsetDateTime

/** Every answer is the whole count, so the phone never has to guess what the other one did. */
fun Route.contractionRoutes(contractions: ContractionRepository, accounts: AccountRepository, clock: Clock) =
    route("/api/contractions") {
        get { call.respond(contractions.find(call.requireAccount(accounts).id)) }

        delete { call.respond(contractions.clear(call.requireAccount(accounts).id)) }

        put("/first-birth") {
            val user = call.requireAccount(accounts).id
            call.respond(contractions.setFirstBirth(user, call.receive<FirstBirth>().firstBirth))
        }

        put("/{start}") {
            val user = call.requireAccount(accounts).id
            val end = call.receive<ContractionEnd>().end
            call.respond(contractions.save(user, validContraction(call.pathId("start"), end, OffsetDateTime.now(clock))))
        }

        delete("/{start}") {
            val user = call.requireAccount(accounts).id
            call.respond(contractions.delete(user, call.pathId("start")))
        }
    }
