package dev.inventario.live

import dev.inventario.account.AccountRepository
import dev.inventario.account.USER_ID
import dev.inventario.account.requireAccount
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.isSuccess
import io.ktor.server.application.Application
import io.ktor.server.application.createApplicationPlugin
import io.ktor.server.application.hooks.ResponseSent
import io.ktor.server.application.install
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import io.ktor.websocket.send
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable

private const val TICKET_WAIT_MS = 10_000L

/** [url] is where to connect, or null if it is the same place as the API. */
@Serializable
data class LiveTicket(val ticket: String, val url: String?)

fun Route.liveRoutes(live: Live, accounts: AccountRepository, publicUrl: String?) {
    // Vercel does not forward WebSockets, so browsers connect straight to this server
    val url = publicUrl?.let { it.trimEnd('/').replaceFirst("http", "ws") + "/api/live" }

    post("/api/live/ticket") {
        val user = call.requireAccount(accounts).id
        call.respond(HttpStatusCode.Created, LiveTicket(live.newTicket(user), url))
    }

    webSocket("/api/live") {
        // As a message, because addresses end up in the logs
        val first = withTimeoutOrNull(TICKET_WAIT_MS) { incoming.receiveCatching().getOrNull() } as? Frame.Text
        val user = first?.let { live.redeem(it.readText()) }
        if (user == null) {
            close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "ticket"))
            return@webSocket
        }
        live.connect(user, this)
        try {
            send("ready")
            // Nothing else is expected: this only waits for the browser to leave
            for (frame in incoming) Unit
        } finally {
            live.disconnect(user, this)
        }
    }
}

private val TOPICS = mapOf(
    "/api/inventory" to Topic.INVENTORY,
    "/api/log" to Topic.LOG,
    "/api/appointments" to Topic.APPOINTMENTS,
    "/api/baby" to Topic.BABY,
    "/api/contractions" to Topic.CONTRACTIONS,
)

/** Tells the family about every change that went well, so that no route can forget to. */
fun Application.publishChanges(live: Live) {
    install(
        createApplicationPlugin("LiveUpdates") {
            on(ResponseSent) { call ->
                val topic = TOPICS.entries.find { (path, _) ->
                    call.request.path() == path || call.request.path().startsWith("$path/")
                }?.value
                val user = call.attributes.getOrNull(USER_ID)
                val changed = call.request.httpMethod != HttpMethod.Get && call.response.status()?.isSuccess() != false
                if (topic != null && user != null && changed) {
                    call.application.launch { live.publish(user, topic) }
                }
            }
        },
    )
}
