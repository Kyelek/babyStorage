package dev.inventario.appointment

import dev.inventario.account.AccountRepository
import dev.inventario.account.requireAccount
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

fun Route.appointmentRoutes(
    appointments: AppointmentRepository,
    accounts: AccountRepository,
    clock: Clock,
) = route("/api/appointments") {
    get {
        call.respond(appointments.all(call.requireAccount(accounts).id))
    }

    post {
        val user = call.requireAccount(accounts).id
        val appointment = call.receive<AppointmentData>().validated(OffsetDateTime.now(clock))
        call.respond(HttpStatusCode.Created, appointments.add(user, appointment))
    }

    put("/{id}") {
        val user = call.requireAccount(accounts).id
        val appointment = call.receive<AppointmentData>().validated(OffsetDateTime.now(clock))
        call.respond(appointments.update(user, call.pathId(), appointment))
    }

    delete("/{id}") {
        appointments.delete(call.requireAccount(accounts).id, call.pathId())
        call.respond(HttpStatusCode.NoContent)
    }
}
