package dev.inventario.appointment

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

class AppointmentRoutesTest {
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

    @Test
    fun `appointments are listed by date, edited and deleted`() = api {
        val ana = signedIn("ana")
        assertEquals(HttpStatusCode.Unauthorized, browser().get("/api/appointments").status)
        val vaccine: Appointment = ana.json(
            "/api/appointments",
            """{"title":" Vacunas ","startsAt":"2027-02-01T09:30:00+01:00","place":"Centro de salud","notes":""}""",
        ).read()
        ana.json("/api/appointments", """{"title":"Ecografía","startsAt":"2027-01-10T10:00:00Z"}""")

        assertEquals(Appointment(vaccine.id, "Vacunas", "2027-02-01T08:30:00Z", "Centro de salud", null), vaccine)
        assertEquals(listOf("Ecografía", "Vacunas"), ana.get("/api/appointments").read<List<Appointment>>().map { it.title })

        val moved: Appointment = ana.change(
            "/api/appointments/${vaccine.id}",
            """{"title":"Vacunas","startsAt":"2027-01-05T08:30:00Z"}""",
        ).read()
        assertNull(moved.place)
        assertEquals(listOf("Vacunas", "Ecografía"), ana.get("/api/appointments").read<List<Appointment>>().map { it.title })

        assertEquals(HttpStatusCode.NoContent, ana.delete("/api/appointments/${vaccine.id}").status)
        assertEquals(HttpStatusCode.NotFound, ana.delete("/api/appointments/${vaccine.id}").status)
    }

    @Test
    fun `invalid appointments and those of another family are rejected`() = api {
        val ana = signedIn("ana")
        for (body in listOf(
            """{"title":" ","startsAt":"2027-01-10T10:00:00Z"}""",
            """{"title":"Pediatra","startsAt":"mañana"}""",
            """{"title":"Pediatra","startsAt":"2127-01-10T10:00:00Z"}""",
            """{"title":"Pediatra","startsAt":"2027-01-10T10:00:00Z","place":"${"a".repeat(121)}"}""",
        )) {
            assertEquals(HttpStatusCode.BadRequest, ana.json("/api/appointments", body).status, body)
        }
        val valid = """{"title":"Pediatra","startsAt":"2027-01-10T10:00:00Z"}"""
        val own: Appointment = ana.json("/api/appointments", valid).read()
        val eva = signedIn("eva")

        assertTrue(eva.get("/api/appointments").read<List<Appointment>>().isEmpty())
        assertEquals(HttpStatusCode.NotFound, eva.change("/api/appointments/${own.id}", valid).status)
        assertEquals(HttpStatusCode.NotFound, eva.delete("/api/appointments/${own.id}").status)
    }
}
