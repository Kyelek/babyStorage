package dev.inventario.contraction

import dev.inventario.configureApi
import dev.inventario.family.NewInvitation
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
import kotlin.test.assertTrue

class ContractionRoutesTest {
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

    private suspend fun HttpClient.labour(): Labour = get("/api/contractions").read()

    private suspend fun HttpClient.mark(start: Long, end: Long? = null) = change("/api/contractions/$start", """{"end":$end}""")

    private fun ago(minutes: Long, seconds: Long = 0) = clock.instant().toEpochMilli() - minutes * 60_000 + seconds * 1000

    private suspend fun share(owner: HttpClient, guest: HttpClient) {
        val token = owner.post("/api/family/invitation").read<NewInvitation>().token
        assertEquals(HttpStatusCode.OK, guest.json("/api/family/join", """{"token":"$token"}""").status)
    }

    @Test
    fun `counting needs a session`() = api {
        assertEquals(HttpStatusCode.Unauthorized, browser().get("/api/contractions").status)
        assertEquals(HttpStatusCode.Unauthorized, browser().mark(ago(1)).status)
        assertEquals(HttpStatusCode.Unauthorized, browser().delete("/api/contractions").status)
    }

    @Test
    fun `contractions start, end and are deleted, and sending twice changes nothing`() = api {
        val ana = signedIn("ana")
        assertEquals(Labour(firstBirth = null, contractions = emptyList()), ana.labour())

        ana.mark(ago(5))
        ana.mark(ago(5))
        assertEquals(listOf(Contraction(ago(5), null)), ana.labour().contractions)

        ana.mark(ago(5), ago(5, 50))
        // The start, sent again after the end by a phone that got no answer
        val answer: Labour = ana.mark(ago(5)).read()
        assertEquals(listOf(Contraction(ago(5), ago(5, 50))), answer.contractions)

        // Older ones that were kept without a connection go in their place
        ana.mark(ago(10), ago(10, 45))
        assertEquals(listOf(ago(10), ago(5)), ana.labour().contractions.map { it.start })

        ana.delete("/api/contractions/${ago(10)}")
        assertEquals(HttpStatusCode.OK, ana.delete("/api/contractions/${ago(10)}").status)
        assertEquals(listOf(ago(5)), ana.labour().contractions.map { it.start })
        assertEquals(HttpStatusCode.NotFound, ana.delete("/api/contractions/nada").status)
        ana.delete("/api/contractions")
        assertTrue(ana.labour().contractions.isEmpty())
    }

    @Test
    fun `both phones count the same labour`() = api {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        share(ana, luis)

        ana.mark(ago(5))
        // Marked on the other phone too, a few seconds later
        val seen: Labour = luis.mark(ago(5, 8)).read()
        assertEquals(listOf(Contraction(ago(5), null)), seen.contractions)
        luis.mark(ago(5, 8), ago(5, 55))
        assertEquals(listOf(Contraction(ago(5), ago(5, 55))), ana.labour().contractions)
        // Whoever ends it second does not change it
        luis.mark(ago(5, 8), ago(4))
        assertEquals(ago(5, 55), ana.labour().contractions.single().end)

        luis.change("/api/contractions/first-birth", """{"firstBirth":true}""")
        assertEquals(true, ana.labour().firstBirth)
    }

    @Test
    fun `joining keeps one count, and a stranger sees nothing`() = api {
        val ana = signedIn("ana")
        val luis = signedIn("luis")
        val eva = signedIn("eva")
        luis.mark(ago(30), ago(29))
        luis.change("/api/contractions/first-birth", """{"firstBirth":false}""")
        share(ana, luis)
        assertEquals(listOf(ago(30)), ana.labour().contractions.map { it.start })
        assertEquals(false, ana.labour().firstBirth)
        assertTrue(eva.labour().contractions.isEmpty())
        eva.delete("/api/contractions/${ago(30)}")
        eva.delete("/api/contractions")
        assertEquals(1, ana.labour().contractions.size)

        val marta = signedIn("marta")
        val pau = signedIn("pau")
        marta.mark(ago(20))
        pau.mark(ago(19))
        share(marta, pau)
        assertEquals(listOf(ago(20)), pau.labour().contractions.map { it.start })
    }

    @Test
    fun `times that make no sense are rejected`() = api {
        val ana = signedIn("ana")
        for ((start, end) in listOf(
            ago(-20) to null,
            ago(60L * 24 * 400) to null,
            ago(5) to ago(6),
            ago(5) to ago(-20),
            ago(60L * 30) to ago(1),
        )) {
            assertEquals(HttpStatusCode.BadRequest, ana.mark(start, end).status, "$start $end")
        }
        assertTrue(ana.labour().contractions.isEmpty())
    }
}
