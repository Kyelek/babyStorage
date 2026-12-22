package dev.inventario.inventory

import dev.inventario.ApiError
import dev.inventario.account.AccountRepository
import dev.inventario.account.requireAccount
import dev.inventario.fail
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import java.time.Clock

fun Route.inventoryRoutes(
    inventory: InventoryRepository,
    accounts: AccountRepository,
    photos: PhotoSigner?,
    clock: Clock,
) = route("/api/inventory") {
    suspend fun ApplicationCall.user() = requireAccount(accounts).id

    get {
        call.respond(inventory.snapshot(call.user(), photos != null))
    }

    get("/items") {
        val user = call.user()
        val category = call.request.queryParameters["category"]?.let { wanted ->
            Category.entries.find { it.name == wanted } ?: fail(ApiError.INVALID_DATA)
        }
        call.respond(inventory.items(user, call.request.queryParameters["q"], category))
    }

    post("/items") {
        val user = call.user()
        val data = call.receive<ItemData>().validated(photos?.urlPrefix)
        call.respond(HttpStatusCode.Created, inventory.addItem(user, data))
    }

    put("/items/{id}") {
        val user = call.user()
        val data = call.receive<ItemData>().validated(photos?.urlPrefix)
        call.respond(inventory.updateItem(user, call.id("id"), data))
    }

    delete("/items/{id}") {
        inventory.deleteItem(call.user(), call.id("id"))
        call.respond(HttpStatusCode.NoContent)
    }

    post("/sections") {
        val user = call.user()
        call.respond(HttpStatusCode.Created, inventory.addSection(user, call.receive<NewSection>().name))
    }

    delete("/sections/{id}") {
        inventory.deleteSection(call.user(), call.id("id"))
        call.respond(HttpStatusCode.NoContent)
    }

    post("/sections/{id}/entries") {
        val user = call.user()
        val entry = call.receive<NewEntry>()
        call.respond(HttpStatusCode.Created, inventory.addEntry(user, call.id("id"), entry))
    }

    put("/sections/{id}/entries/{entry}") {
        val user = call.user()
        val change = call.receive<EntryChange>()
        call.respond(inventory.setReady(user, call.id("id"), call.id("entry"), change.ready))
    }

    post("/sections/{id}/entries/{entry}/missing") {
        val item = inventory.markMissing(call.user(), call.id("id"), call.id("entry"))
        call.respond(HttpStatusCode.Created, item)
    }

    delete("/sections/{id}/entries/{entry}") {
        inventory.deleteEntry(call.user(), call.id("id"), call.id("entry"))
        call.respond(HttpStatusCode.NoContent)
    }

    post("/photo-signature") {
        val user = call.user()
        val signer = photos ?: fail(ApiError.PHOTOS_UNAVAILABLE)
        val folder = "mi-bebe/${inventory.inventoryId(user)}"
        call.respond(signer.sign(folder, clock.instant().epochSecond))
    }
}

private fun ApplicationCall.id(name: String): Long = parameters[name]?.toLongOrNull() ?: fail(ApiError.NOT_FOUND)
