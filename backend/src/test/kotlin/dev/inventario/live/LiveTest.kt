package dev.inventario.live

import dev.inventario.config.AuthSettings
import dev.inventario.configureApi
import dev.inventario.support.RecordingEmailSender
import dev.inventario.support.TestClock
import dev.inventario.support.TestDatabase
import dev.inventario.support.startMigratedPostgres
import dev.inventario.support.testVault
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.CookieManager
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.net.http.WebSocket
import java.time.Duration
import java.util.concurrent.CompletionStage
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals

private const val CLOSED = "closed"

/** On a real Netty server: WebSockets do not go through the simulated one of the other tests. */
class LiveTest {
    private val database: TestDatabase = startMigratedPostgres()
    private val emails = RecordingEmailSender()
    private val clock = TestClock()
    private val server = embeddedServer(Netty, port = 0, host = "127.0.0.1") {
        // Without TLS the browser would not send back a Secure cookie
        val settings = AuthSettings(testVault(), secureCookie = false)
        configureApi(database.postgresDatabase, settings, emails, clock, publicUrl = "https://api.example.com")
    }.start(wait = false)
    private val port = runBlocking { server.engine.resolvedConnectors().first().port }

    @AfterTest
    fun tearDown() {
        server.stop(0, 0)
        database.close()
    }

    private inner class Browser {
        private val http = HttpClient.newBuilder().cookieHandler(CookieManager()).build()

        fun send(method: String, path: String, body: String? = null): HttpResponse<String> {
            val request = HttpRequest.newBuilder(URI("http://127.0.0.1:$port$path"))
                .header("Content-Type", "application/json")
                .method(method, body?.let(HttpRequest.BodyPublishers::ofString) ?: HttpRequest.BodyPublishers.noBody())
                .build()
            return http.send(request, HttpResponse.BodyHandlers.ofString())
        }

        fun post(path: String, body: String? = null) = send("POST", path, body)

        fun ticket(): String = post("/api/live/ticket").field("ticket")

        /** Connects with [ticket] and returns what arrives, ending in [CLOSED] if the server hangs up. */
        fun listen(ticket: String = ticket()): LinkedBlockingQueue<String> {
            val messages = LinkedBlockingQueue<String>()
            val listener = object : WebSocket.Listener {
                override fun onText(socket: WebSocket, data: CharSequence, last: Boolean): CompletionStage<*>? {
                    messages += data.toString()
                    socket.request(1)
                    return null
                }

                override fun onClose(socket: WebSocket, code: Int, reason: String): CompletionStage<*>? {
                    messages += CLOSED
                    return null
                }
            }
            http.newWebSocketBuilder().buildAsync(URI("ws://127.0.0.1:$port/api/live"), listener).join()
                .sendText(ticket, true).join()
            return messages
        }
    }

    private fun HttpResponse<String>.field(name: String) =
        Json.parseToJsonElement(body()).jsonObject.getValue(name).jsonPrimitive.content

    private fun LinkedBlockingQueue<String>.next(): String? = poll(10, TimeUnit.SECONDS)

    private fun signedIn(username: String): Browser {
        val browser = Browser()
        val token = browser.post(
            "/api/auth/register",
            """{"username":"$username","email":"$username@example.com","password":"contraseña-larga","acceptedTerms":true}""",
        ).field("registrationToken")
        browser.post("/api/auth/register/confirm", """{"registrationToken":"$token","code":"${emails.lastCode()}"}""")
        return browser
    }

    private fun share(owner: Browser, guest: Browser) {
        val token = owner.post("/api/family/invitation").field("token")
        assertEquals(200, guest.post("/api/family/join", """{"token":"$token"}""").statusCode())
    }

    @Test
    fun `changes reach the other person at once, and nobody else`() {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        val eva = signedIn("eva")
        val heard = ana.listen()
        assertEquals("ready", heard.next())

        share(ana, luis)
        assertEquals(setOf("inventory", "log", "appointments", "baby", "contractions", "family"), List(6) { heard.next() }.toSet())

        // Neither what Eva does, nor reading, nor what is rejected
        eva.post("/api/inventory/items", """{"name":"Ajeno"}""")
        luis.send("GET", "/api/inventory")
        assertEquals(400, luis.post("/api/inventory/items", """{"name":" "}""").statusCode())
        luis.post("/api/log", """{"kind":"DIAPER","startedAt":"2026-12-21T11:00:00Z","detail":"WET"}""")
        assertEquals("log", heard.next())
        luis.post("/api/inventory/items", """{"name":"Cuna"}""")
        assertEquals("inventory", heard.next())
        luis.send("DELETE", "/api/contractions")
        assertEquals("contractions", heard.next())

        luis.post("/api/me/delete", """{"password":"contraseña-larga"}""")
        assertEquals("family", heard.next())
    }

    @Test
    fun `whoever is taken out is told and hears nothing more`() {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        share(ana, luis)
        val heard = luis.listen()
        assertEquals("ready", heard.next())

        assertEquals(204, ana.send("DELETE", "/api/family/members/2").statusCode())
        assertEquals("moved", heard.next())
        ana.post("/api/inventory/items", """{"name":"Cuna"}""")
        luis.post("/api/log", """{"kind":"DIAPER","startedAt":"2026-12-21T11:00:00Z","detail":"WET"}""")
        assertEquals("log", heard.next())
    }

    @Test
    fun `a connection needs a fresh ticket, which works once`() {
        val ana = signedIn("ana")
        assertContains(ana.post("/api/live/ticket").body(), """"url":"wss://api.example.com/api/live"""")
        val ticket = ana.ticket()
        val expired = ana.ticket()

        assertEquals("ready", ana.listen(ticket).next())
        assertEquals(CLOSED, ana.listen(ticket).next())
        assertEquals(CLOSED, ana.listen("inventado").next())
        clock.advance(Duration.ofMinutes(1))
        assertEquals(CLOSED, ana.listen(expired).next())
    }
}
