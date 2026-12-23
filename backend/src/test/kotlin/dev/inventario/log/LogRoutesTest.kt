package dev.inventario.log

import dev.inventario.configureApi
import dev.inventario.support.RecordingEmailSender
import dev.inventario.support.TestClock
import dev.inventario.support.TestDatabase
import dev.inventario.support.startMigratedPostgres
import dev.inventario.support.testSettings
import io.ktor.client.HttpClient
import io.ktor.client.plugins.DefaultRequest
import io.ktor.client.plugins.cookies.HttpCookies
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
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class LogRoutesTest {
    private val database: TestDatabase = startMigratedPostgres()
    private val emails = RecordingEmailSender()
    // 2026-12-21 at noon, UTC
    private val clock = TestClock()

    @AfterTest
    fun tearDown() = database.close()

    private fun api(test: suspend ApplicationTestBuilder.() -> Unit) = testApplication {
        application { configureApi(database.postgresDatabase, testSettings(), emails, clock) }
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

    private suspend fun HttpClient.add(body: String): LogRecord = json("/api/log", body).read()

    private suspend fun HttpClient.summary(since: String = "2026-12-21T00:00:00Z"): Summary =
        get("/api/log/summary?since=$since").read()

    @Test
    fun `the log needs a session`() = api {
        assertEquals(HttpStatusCode.Unauthorized, browser().get("/api/log?kind=SLEEP").status)
        assertEquals(HttpStatusCode.Unauthorized, browser().get("/api/log/summary?since=2026-12-21T00:00:00Z").status)
    }

    @Test
    fun `records are listed by kind, newest first, edited and deleted`() = api {
        val ana = signedIn("ana")
        val bottle = ana.add(
            """{"kind":"FEEDING","startedAt":"2026-12-21T09:00:00+01:00","detail":"BOTTLE","amount":120,"notes":" "}""",
        )
        ana.add("""{"kind":"FEEDING","startedAt":"2026-12-21T11:00:00Z","detail":"BREAST_LEFT"}""")
        ana.add("""{"kind":"DIAPER","startedAt":"2026-12-21T11:30:00Z","detail":"WET"}""")

        assertEquals("2026-12-21T08:00:00Z", bottle.startedAt)
        assertNull(bottle.notes)
        assertEquals(
            listOf("BREAST_LEFT", "BOTTLE"),
            ana.get("/api/log?kind=FEEDING").read<List<LogRecord>>().map { it.detail },
        )
        assertEquals(HttpStatusCode.BadRequest, ana.get("/api/log?kind=OTRO").status)

        val edited: LogRecord = ana.change(
            "/api/log/${bottle.id}",
            """{"kind":"FEEDING","startedAt":"2026-12-21T08:00:00Z","detail":"BOTTLE","amount":90,"notes":"Con sueño"}""",
        ).read()
        assertEquals(90, edited.amount)
        assertEquals("Con sueño", edited.notes)
        // A record cannot turn into another kind
        assertEquals(
            HttpStatusCode.NotFound,
            ana.change("/api/log/${bottle.id}", """{"kind":"DIAPER","startedAt":"2026-12-21T08:00:00Z","detail":"WET"}""").status,
        )

        assertEquals(HttpStatusCode.NoContent, ana.delete("/api/log/${bottle.id}").status)
        assertEquals(HttpStatusCode.NotFound, ana.delete("/api/log/${bottle.id}").status)
        assertEquals(HttpStatusCode.NotFound, ana.delete("/api/log/nada").status)
    }

    @Test
    fun `the summary counts today only, with last night's sleep cut at midnight`() = api {
        val ana = signedIn("ana")
        ana.add("""{"kind":"FEEDING","startedAt":"2026-12-20T20:00:00Z","detail":"SOLIDS"}""")
        ana.add("""{"kind":"FEEDING","startedAt":"2026-12-21T08:00:00Z","detail":"SOLIDS"}""")
        ana.add("""{"kind":"DIAPER","startedAt":"2026-12-21T08:10:00Z","detail":"BOTH"}""")
        ana.add("""{"kind":"SLEEP","startedAt":"2026-12-20T10:00:00Z","endedAt":"2026-12-20T11:00:00Z"}""")
        ana.add("""{"kind":"SLEEP","startedAt":"2026-12-20T22:00:00Z","endedAt":"2026-12-21T02:00:00Z"}""")
        // Still asleep at noon
        ana.add("""{"kind":"SLEEP","startedAt":"2026-12-21T11:30:00Z"}""")

        val summary = ana.summary()

        assertEquals(1, summary.feedings)
        assertEquals(1, summary.diapers)
        assertEquals(150, summary.sleepMinutes)
        assertEquals("2026-12-21T11:30:00Z", summary.sleepingSince)
        assertEquals(5, summary.latest.size)
        assertEquals(Kind.SLEEP, summary.latest.first().kind)
        assertEquals(HttpStatusCode.BadRequest, ana.get("/api/log/summary").status)
        assertEquals(HttpStatusCode.BadRequest, ana.get("/api/log/summary?since=ayer").status)
    }

    @Test
    fun `a baby sleeps once at a time`() = api {
        val ana = signedIn("ana")
        val nap = ana.add("""{"kind":"SLEEP","startedAt":"2026-12-21T11:00:00Z"}""")

        val second = ana.json("/api/log", """{"kind":"SLEEP","startedAt":"2026-12-21T11:30:00Z"}""")
        assertEquals(HttpStatusCode.Conflict, second.status)
        assertEquals("""{"error":"ALREADY_SLEEPING"}""", second.bodyAsText())

        // Moving the start of the one still going on is fine
        assertEquals(
            HttpStatusCode.OK,
            ana.change("/api/log/${nap.id}", """{"kind":"SLEEP","startedAt":"2026-12-21T10:50:00Z"}""").status,
        )
        ana.change("/api/log/${nap.id}", """{"kind":"SLEEP","startedAt":"2026-12-21T10:50:00Z","endedAt":"2026-12-21T11:50:00Z"}""")
        assertNull(ana.summary().sleepingSince)
        assertEquals(HttpStatusCode.Created, ana.json("/api/log", """{"kind":"SLEEP","startedAt":"2026-12-21T11:55:00Z"}""").status)
    }

    @Test
    fun `records that make no sense are rejected`() = api {
        val ana = signedIn("ana")
        for (body in listOf(
            """{"kind":"FEEDING","startedAt":"2026-12-21T11:00:00Z"}""",
            """{"kind":"FEEDING","startedAt":"2026-12-21T11:00:00Z","detail":"WET"}""",
            """{"kind":"FEEDING","startedAt":"2026-12-21T11:00:00Z","detail":"BOTTLE","amount":0}""",
            """{"kind":"FEEDING","startedAt":"2026-12-21T11:00:00Z","detail":"BOTTLE","endedAt":"2026-12-21T11:10:00Z"}""",
            """{"kind":"FEEDING","startedAt":"2026-12-21T13:00:00Z","detail":"BOTTLE"}""",
            """{"kind":"FEEDING","startedAt":"ayer","detail":"BOTTLE"}""",
            """{"kind":"DIAPER","startedAt":"2026-12-21T11:00:00Z","detail":"WET","amount":3}""",
            """{"kind":"WEIGHT","startedAt":"2026-12-21T11:00:00Z"}""",
            """{"kind":"WEIGHT","startedAt":"2026-12-21T11:00:00Z","amount":100}""",
            """{"kind":"SLEEP","startedAt":"2026-12-21T11:00:00Z","endedAt":"2026-12-21T10:00:00Z"}""",
            """{"kind":"SLEEP","startedAt":"2026-12-19T11:00:00Z","endedAt":"2026-12-21T10:00:00Z"}""",
            """{"kind":"SLEEP","startedAt":"2026-12-21T11:00:00Z","notes":"${"a".repeat(301)}"}""",
        )) {
            assertEquals(HttpStatusCode.BadRequest, ana.json("/api/log", body).status, body)
        }
        assertTrue(ana.summary().latest.isEmpty())
    }

    @Test
    fun `nobody reaches the log of another family`() = api {
        val ana = signedIn("ana")
        val weight = ana.add("""{"kind":"WEIGHT","startedAt":"2026-12-21T11:00:00Z","amount":3450}""")
        val eva = signedIn("eva")

        assertTrue(eva.get("/api/log?kind=WEIGHT").read<List<LogRecord>>().isEmpty())
        assertTrue(eva.summary().latest.isEmpty())
        assertEquals(
            HttpStatusCode.NotFound,
            eva.change("/api/log/${weight.id}", """{"kind":"WEIGHT","startedAt":"2026-12-21T11:00:00Z","amount":9000}""").status,
        )
        assertEquals(HttpStatusCode.NotFound, eva.delete("/api/log/${weight.id}").status)
        assertEquals(3450, ana.summary().latest.single().amount)
    }
}
