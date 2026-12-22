package dev.inventario.baby

import dev.inventario.configureApi
import dev.inventario.support.RecordingEmailSender
import dev.inventario.support.TestClock
import dev.inventario.support.TestDatabase
import dev.inventario.support.startMigratedPostgres
import dev.inventario.support.testSettings
import io.ktor.client.HttpClient
import io.ktor.client.plugins.DefaultRequest
import io.ktor.client.plugins.cookies.HttpCookies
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

class BabyRoutesTest {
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

    private suspend fun HttpClient.save(body: String) = put("/api/baby") {
        contentType(ContentType.Application.Json)
        setBody(body)
    }

    private suspend fun HttpResponse.assertInvalid() {
        assertEquals(HttpStatusCode.BadRequest, status)
        assertEquals("""{"error":"INVALID_DATA"}""", bodyAsText())
    }

    private fun count(table: String): String = database.postgresDatabase.connection.use { c ->
        c.createStatement().use { s -> s.executeQuery("SELECT count(*) FROM $table").use { it.next(); it.getString(1) } }
    }

    @Test
    fun `a baby needs a session`() = api {
        assertEquals(HttpStatusCode.Unauthorized, browser().get("/api/baby").status)
        assertEquals(HttpStatusCode.Unauthorized, browser().save("""{"dueDate":"2027-03-15"}""").status)
    }

    @Test
    fun `a new account has no baby yet`() = api {
        val response = signedIn("ana").get("/api/baby")

        assertEquals(HttpStatusCode.NotFound, response.status)
        assertEquals("""{"error":"BABY_NOT_FOUND"}""", response.bodyAsText())
    }

    @Test
    fun `saving a baby we are expecting creates the inventory once`() = api {
        val ana = signedIn("ana")
        val expected = """{"name":"Lucía","sex":"GIRL","born":false,"dueDate":"2027-03-15","birthDate":null}"""

        assertEquals(expected, ana.save("""{"name":" Lucía ","sex":"GIRL","born":false,"dueDate":"2027-03-15"}""").bodyAsText())
        ana.save("""{"name":"Lucía","sex":"GIRL","dueDate":"2027-03-15"}""")

        assertEquals(expected, ana.get("/api/baby").bodyAsText())
        assertEquals("1", count("inventories"))
        assertEquals("1", count("inventory_members"))
    }

    @Test
    fun `marking the baby as born keeps the due date, and going back drops the birth date`() = api {
        val ana = signedIn("ana")
        ana.save("""{"dueDate":"2026-12-30"}""")

        assertEquals(
            """{"name":null,"sex":"UNKNOWN","born":true,"dueDate":"2026-12-30","birthDate":"2026-12-21"}""",
            ana.save("""{"born":true,"dueDate":"2026-12-30","birthDate":"2026-12-21"}""").bodyAsText(),
        )
        assertEquals(
            """{"name":null,"sex":"UNKNOWN","born":false,"dueDate":"2026-12-30","birthDate":null}""",
            ana.save("""{"born":false,"dueDate":"2026-12-30","birthDate":"2026-12-21"}""").bodyAsText(),
        )
    }

    @Test
    fun `a baby can be born today in any time zone`() = api {
        // At noon UTC it is already the 22nd in the Pacific
        assertEquals(HttpStatusCode.OK, signedIn("ana").save("""{"born":true,"birthDate":"2026-12-22"}""").status)
    }

    @Test
    fun `invalid babies are rejected`() = api {
        val ana = signedIn("ana")

        ana.save("""{"born":false}""").assertInvalid()
        ana.save("""{"born":true,"dueDate":"2027-03-15"}""").assertInvalid()
        ana.save("""{"born":true,"birthDate":"2026-12-24"}""").assertInvalid()
        ana.save("""{"born":true,"birthDate":"2023-12-01"}""").assertInvalid()
        ana.save("""{"dueDate":"2026-10-01"}""").assertInvalid()
        ana.save("""{"dueDate":"2027-12-01"}""").assertInvalid()
        ana.save("""{"dueDate":"15/03/2027"}""").assertInvalid()
        ana.save("""{"dueDate":"2027-03-15","sex":"OTRO"}""").assertInvalid()
        ana.save("""{"dueDate":"2027-03-15","name":"${"a".repeat(41)}"}""").assertInvalid()
        assertEquals(HttpStatusCode.NotFound, ana.get("/api/baby").status)
    }

    @Test
    fun `everyone in the inventory sees and edits the same baby`() = api {
        val ana = signedIn("ana")
        ana.save("""{"name":"Leo","sex":"BOY","dueDate":"2027-03-15"}""")
        val luis = signedIn("luis")
        database.postgresDatabase.connection.use { c ->
            c.createStatement().use {
                it.execute("INSERT INTO inventory_members (inventory_id, user_id) SELECT id, 2 FROM inventories")
            }
        }

        assertEquals(ana.get("/api/baby").bodyAsText(), luis.get("/api/baby").bodyAsText())
        luis.save("""{"name":"Leo","sex":"BOY","born":true,"birthDate":"2026-12-20"}""")
        assertEquals(""""born":true""", Regex(""""born":\w+""").find(ana.get("/api/baby").bodyAsText())!!.value)
    }
}
