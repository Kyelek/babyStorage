package dev.inventario.family

import dev.inventario.account.AccountRepository
import dev.inventario.account.requireAccount
import dev.inventario.live.Live
import dev.inventario.live.Topic
import dev.inventario.pathId
import dev.inventario.security.newToken
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route

fun Route.familyRoutes(families: FamilyRepository, accounts: AccountRepository, live: Live) = route("/api/family") {
    get {
        call.respond(families.find(call.requireAccount(accounts).id))
    }

    post("/invitation") {
        val user = call.requireAccount(accounts).id
        call.respond(HttpStatusCode.Created, families.invite(user, newToken()))
    }

    delete("/invitation") {
        families.cancelInvitation(call.requireAccount(accounts).id)
        call.respond(HttpStatusCode.NoContent)
    }

    // A POST, so that the token does not end up in the logs with the address
    post("/invitation/check") {
        val user = call.requireAccount(accounts).id
        call.respond(families.check(user, call.receive<InvitationToken>().token))
    }

    post("/join") {
        val user = call.requireAccount(accounts).id
        val family = families.join(user, call.receive<InvitationToken>().token)
        live.send(listOf(user), Topic.MOVED)
        live.send(family.members.map { it.id } - user, *Topic.entries.minus(Topic.MOVED).toTypedArray())
        call.respond(family)
    }

    post("/leave") {
        val user = call.requireAccount(accounts).id
        val others = families.leave(user)
        live.send(listOf(user), Topic.MOVED)
        live.send(others, Topic.FAMILY)
        call.respond(HttpStatusCode.NoContent)
    }

    delete("/members/{id}") {
        val user = call.requireAccount(accounts).id
        val member = call.pathId()
        families.removeMember(user, member)
        live.send(listOf(member), Topic.MOVED)
        live.send(listOf(user), Topic.FAMILY)
        call.respond(HttpStatusCode.NoContent)
    }
}
