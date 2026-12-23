package dev.inventario.family

import dev.inventario.configureApi
import dev.inventario.inventory.Item
import dev.inventario.inventory.Section
import dev.inventario.inventory.Snapshot
import dev.inventario.live.LiveTicket
import dev.inventario.log.LogRecord
import dev.inventario.support.RecordingEmailSender
import dev.inventario.support.TestClock
import dev.inventario.support.TestDatabase
import dev.inventario.support.startMigratedPostgres
import dev.inventario.support.testSettings
import io.ktor.client.HttpClient
import io.ktor.client.plugins.DefaultRequest
import io.ktor.client.plugins.cookies.HttpCookies
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import io.ktor.websocket.send
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.Duration
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class FamilyRoutesTest {
    private val database: TestDatabase = startMigratedPostgres()
    private val emails = RecordingEmailSender()
    // 2026-12-21 at noon, UTC
    private val clock = TestClock()
    private var publicUrl: String? = null

    @AfterTest
    fun tearDown() = database.close()

    private fun api(test: suspend ApplicationTestBuilder.() -> Unit) = testApplication {
        application { configureApi(database.postgresDatabase, testSettings(), emails, clock, publicUrl) }
        test()
    }

    private fun ApplicationTestBuilder.browser() = createClient {
        install(HttpCookies)
        install(DefaultRequest) { url("https://localhost") }
    }

    /** A browser signed in to a new account. */
    private suspend fun ApplicationTestBuilder.signedIn(username: String): HttpClient {
        val client = browser()
        val registered = client.json(
            "/api/auth/register",
            """{"username":"$username","email":"$username@example.com","password":"contraseña-larga","acceptedTerms":true}""",
        )
        val token = Json.parseToJsonElement(registered.bodyAsText()).jsonObject.getValue("registrationToken").jsonPrimitive.content
        client.json("/api/auth/register/confirm", """{"registrationToken":"$token","code":"${emails.lastCode()}"}""")
        return client
    }

    private suspend fun HttpClient.json(path: String, body: String) = post(path) {
        contentType(ContentType.Application.Json)
        setBody(body)
    }

    private suspend fun HttpClient.change(path: String, body: String) = put(path) {
        contentType(ContentType.Application.Json)
        setBody(body)
    }

    private suspend inline fun <reified T> HttpResponse.read(): T = Json.decodeFromString<T>(bodyAsText())

    private suspend fun HttpClient.invite(): String = post("/api/family/invitation").read<NewInvitation>().token

    private suspend fun HttpClient.join(token: String) = json("/api/family/join", """{"token":"$token"}""")

    private suspend fun HttpClient.check(token: String) = json("/api/family/invitation/check", """{"token":"$token"}""")

    private suspend fun HttpClient.family(): Family = get("/api/family").read()

    private suspend fun HttpClient.snapshot(): Snapshot = get("/api/inventory").read()

    private suspend fun HttpResponse.assertError(status: HttpStatusCode, error: String) {
        assertEquals("""{"error":"$error"}""", bodyAsText())
        assertEquals(status, this.status)
    }

    /** Listens as [user] while [test] runs. */
    private suspend fun ApplicationTestBuilder.listening(
        user: HttpClient,
        test: suspend DefaultClientWebSocketSession.() -> Unit,
    ) {
        val ticket: LiveTicket = user.post("/api/live/ticket").read()
        createClient { install(WebSockets) }.webSocket("/api/live") {
            send(ticket.ticket)
            assertEquals("ready", next())
            test()
        }
    }

    private suspend fun DefaultClientWebSocketSession.next(): String =
        realTimeout { (incoming.receive() as Frame.Text).readText() }

    /** Off the clock of the test, which skips every wait. */
    private suspend fun <T> realTimeout(block: suspend () -> T): T =
        withContext(Dispatchers.Default) { withTimeout(10_000) { block() } }

    @Test
    fun `sharing needs a session`() = api {
        assertEquals(HttpStatusCode.Unauthorized, browser().get("/api/family").status)
        assertEquals(HttpStatusCode.Unauthorized, browser().join("x").status)
        assertEquals(HttpStatusCode.Unauthorized, browser().post("/api/live/ticket").status)
    }

    @Test
    fun `accepting a link shares the same baby`() = api {
        val ana = signedIn("ana")
        ana.change("/api/baby", """{"name":"Lucía","sex":"GIRL","dueDate":"2027-03-15"}""")
        val luis = signedIn("luis")
        assertEquals(listOf("ana"), ana.family().members.map { it.username })
        val token = ana.invite()
        assertNotNull(ana.family().invitationExpiresAt)

        assertEquals(Invitation("ana", "Lucía", hasData = false), luis.check(token).read())
        val family: Family = luis.join(token).read()

        assertEquals(listOf("ana" to false, "luis" to true), family.members.map { it.username to it.you })
        assertEquals(listOf(true, false), family.members.map { it.owner })
        assertNull(family.invitationExpiresAt)
        luis.json("/api/inventory/items", """{"name":"Cuna"}""")
        assertEquals("Cuna", ana.snapshot().items.single().name)
        assertEquals(ana.get("/api/baby").bodyAsText(), luis.get("/api/baby").bodyAsText())
    }

    @Test
    fun `a link works once, for one more person, until it expires or is replaced`() = api {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        val eva = signedIn("eva")
        val replaced = ana.invite()
        val token = ana.invite()

        luis.check(replaced).assertError(HttpStatusCode.NotFound, "INVITATION_INVALID")
        ana.join(token).assertError(HttpStatusCode.Conflict, "OWN_INVITATION")
        clock.advance(Duration.ofDays(8))
        luis.join(token).assertError(HttpStatusCode.NotFound, "INVITATION_INVALID")

        val cancelled = ana.invite()
        assertEquals(HttpStatusCode.NoContent, ana.delete("/api/family/invitation").status)
        luis.join(cancelled).assertError(HttpStatusCode.NotFound, "INVITATION_INVALID")

        val good = ana.invite()
        assertEquals(HttpStatusCode.OK, luis.join(good).status)
        eva.join(good).assertError(HttpStatusCode.NotFound, "INVITATION_INVALID")
        ana.post("/api/family/invitation").assertError(HttpStatusCode.Conflict, "FAMILY_FULL")
        luis.join(eva.invite()).assertError(HttpStatusCode.Conflict, "ALREADY_SHARING")
    }

    @Test
    fun `what the invited person had is merged without repeating lines`() = api {
        val ana = signedIn("ana")
        val hospital = ana.snapshot().sections[0]
        val removed = hospital.entries[0]
        val pending = hospital.entries[1]
        ana.delete("/api/inventory/sections/${hospital.id}/entries/${removed.id}")
        ana.json("/api/inventory/sections", """{"name":"Viaje"}""")
        ana.json("/api/inventory/items", """{"name":"Body"}""")
        ana.json("/api/log", """{"kind":"SLEEP","startedAt":"2026-12-21T11:00:00Z"}""")

        val luis = signedIn("luis")
        luis.change("/api/baby", """{"name":"Leo","dueDate":"2027-03-15"}""")
        val own = luis.snapshot().sections[0]
        luis.change("/api/inventory/sections/${own.id}/entries/${own.entries[1].id}", """{"ready":true}""")
        luis.json("/api/inventory/sections/${own.id}/entries", """{"name":"Zapatillas","group":"MOM"}""")
        val trip: Section = luis.json("/api/inventory/sections", """{"name":"viaje"}""").read()
        luis.json("/api/inventory/sections", """{"name":"Abuelos"}""")
        luis.json("/api/inventory/items", """{"name":"Body","sectionIds":[${own.id},${trip.id}]}""")
        luis.json("/api/log", """{"kind":"SLEEP","startedAt":"2026-12-21T10:00:00Z"}""")
        luis.json("/api/log", """{"kind":"WEIGHT","startedAt":"2026-12-21T10:00:00Z","amount":3450}""")
        luis.json("/api/appointments", """{"title":"Pediatra","startsAt":"2027-01-10T10:00:00Z"}""")
        val token = ana.invite()
        assertTrue(luis.check(token).read<Invitation>().hasData)

        assertEquals(HttpStatusCode.OK, luis.join(token).status)

        val merged = ana.snapshot()
        assertEquals(listOf("Body", "Body"), merged.items.map(Item::name))
        assertEquals(setOf("Bolsa del hospital", "Llegada a casa", "Viaje", "Abuelos"), merged.sections.map { it.name }.toSet())
        val bag = merged.sections.single { it.id == hospital.id }
        // 14 suggested, less the one Ana took off, plus the slippers and the body
        assertEquals(15, bag.entries.size)
        assertTrue(bag.entries.none { it.name == removed.name })
        assertTrue(bag.entries.single { it.id == pending.id }.ready)
        assertEquals(1, merged.sections.single { it.name == "Viaje" }.entries.size)
        assertEquals(11, merged.sections.single { it.name == "Llegada a casa" }.entries.size)
        assertEquals(
            listOf("2026-12-21T11:00:00Z"),
            ana.get("/api/log?kind=SLEEP").read<List<LogRecord>>().map { it.startedAt },
        )
        assertEquals(1, ana.get("/api/log?kind=WEIGHT").read<List<LogRecord>>().size)
        assertTrue("Pediatra" in ana.get("/api/appointments").bodyAsText())
        // Ana had no baby yet, so Luis's stays
        assertTrue("Leo" in ana.get("/api/baby").bodyAsText())
    }

    @Test
    fun `leaving keeps the data with whoever stays`() = api {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        ana.json("/api/inventory/items", """{"name":"Cuna"}""")
        ana.post("/api/family/leave").assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        luis.join(ana.invite())

        assertEquals(HttpStatusCode.NoContent, ana.post("/api/family/leave").status)

        assertTrue(ana.snapshot().items.isEmpty())
        assertEquals("Cuna", luis.snapshot().items.single().name)
        assertTrue(luis.family().members.single().owner)
    }

    @Test
    fun `only whoever started can remove the other person`() = api {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        ana.json("/api/inventory/items", """{"name":"Cuna"}""")
        val (anaId, luisId) = luis.join(ana.invite()).read<Family>().members.map { it.id }

        luis.delete("/api/family/members/$anaId").assertError(HttpStatusCode.Forbidden, "FORBIDDEN")
        ana.delete("/api/family/members/$anaId").assertError(HttpStatusCode.Forbidden, "FORBIDDEN")
        ana.delete("/api/family/members/999").assertError(HttpStatusCode.NotFound, "NOT_FOUND")
        assertEquals(HttpStatusCode.NoContent, ana.delete("/api/family/members/$luisId").status)

        assertTrue(luis.snapshot().items.isEmpty())
        assertEquals(1, ana.snapshot().items.size)
    }

    @Test
    fun `changes reach the other person at once, and nobody else`() = api {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        val eva = signedIn("eva")
        val token = ana.invite()

        listening(ana) {
            luis.join(token)
            assertEquals(setOf("inventory", "log", "appointments", "baby", "family"), List(5) { next() }.toSet())

            eva.json("/api/inventory/items", """{"name":"Ajeno"}""")
            luis.get("/api/inventory")
            luis.json("/api/inventory/items", """{"name":" "}""")
            luis.json("/api/log", """{"kind":"DIAPER","startedAt":"2026-12-21T11:00:00Z","detail":"WET"}""")
            // Neither what Eva did, nor reading, nor what was rejected
            assertEquals("log", next())
            luis.json("/api/inventory/items", """{"name":"Cuna"}""")
            assertEquals("inventory", next())

            luis.json("/api/me/delete", """{"password":"contraseña-larga"}""")
            assertEquals("family", next())
        }
    }

    @Test
    fun `whoever is taken out is told and hears nothing more`() = api {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        val luisId = luis.join(ana.invite()).read<Family>().members.last().id

        listening(luis) {
            ana.delete("/api/family/members/$luisId")
            assertEquals("moved", next())
            ana.json("/api/inventory/items", """{"name":"Cuna"}""")
            luis.json("/api/log", """{"kind":"DIAPER","startedAt":"2026-12-21T11:00:00Z","detail":"WET"}""")
            assertEquals("log", next())
        }
    }

    @Test
    fun `a live connection needs a fresh ticket, which works once`() = api {
        publicUrl = "https://api.example.com"
        val ana = signedIn("ana")
        val ticket: LiveTicket = ana.post("/api/live/ticket").read()
        assertEquals("wss://api.example.com/api/live", ticket.url)
        val expired: LiveTicket = ana.post("/api/live/ticket").read()
        val sockets = createClient { install(WebSockets) }

        suspend fun accepts(value: String): Boolean {
            var ready = false
            sockets.webSocket("/api/live") {
                send(value)
                ready = (realTimeout { incoming.receiveCatching().getOrNull() } as? Frame.Text)?.readText() == "ready"
            }
            return ready
        }

        assertTrue(accepts(ticket.ticket))
        assertEquals(false, accepts(ticket.ticket))
        assertEquals(false, accepts("inventado"))
        clock.advance(Duration.ofMinutes(1))
        assertEquals(false, accepts(expired.ticket))
    }
}
