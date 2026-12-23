package dev.inventario.log

import dev.inventario.ApiError
import dev.inventario.account.AccountRepository
import dev.inventario.account.requireAccount
import dev.inventario.fail
import dev.inventario.parseInstant
import dev.inventario.pathId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import java.time.Clock
import java.time.OffsetDateTime

fun Route.logRoutes(records: LogRepository, accounts: AccountRepository, clock: Clock) = route("/api/log") {
    get {
        val user = call.requireAccount(accounts).id
        val kind = Kind.entries.find { it.name == call.request.queryParameters["kind"] } ?: fail(ApiError.INVALID_DATA)
        call.respond(records.records(user, kind))
    }

    get("/summary") {
        val user = call.requireAccount(accounts).id
        val since = parseInstant(call.request.queryParameters["since"] ?: fail(ApiError.INVALID_DATA))
        call.respond(records.summary(user, since))
    }

    post {
        val user = call.requireAccount(accounts).id
        val record = call.receive<LogRecordData>().validated(OffsetDateTime.now(clock))
        call.respond(HttpStatusCode.Created, records.add(user, record))
    }

    put("/{id}") {
        val user = call.requireAccount(accounts).id
        val record = call.receive<LogRecordData>().validated(OffsetDateTime.now(clock))
        call.respond(records.update(user, call.pathId(), record))
    }

    delete("/{id}") {
        records.delete(call.requireAccount(accounts).id, call.pathId())
        call.respond(HttpStatusCode.NoContent)
    }
}
