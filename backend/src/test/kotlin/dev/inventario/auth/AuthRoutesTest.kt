package dev.inventario.auth

import dev.inventario.account.AccountRepository
import dev.inventario.account.Plan
import dev.inventario.account.Role
import dev.inventario.account.requireAccount
import dev.inventario.configureApi
import dev.inventario.support.RecordingEmailSender
import dev.inventario.support.TestClock
import dev.inventario.support.TestDatabase
import dev.inventario.support.startMigratedPostgres
import dev.inventario.support.testSettings
import dev.inventario.support.testVault
import io.ktor.client.HttpClient
import io.ktor.client.plugins.DefaultRequest
import io.ktor.client.plugins.cookies.HttpCookies
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.Duration
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

class AuthRoutesTest {
    private val database: TestDatabase = startMigratedPostgres()
    private val emails = RecordingEmailSender()
    private val clock = TestClock()

    @AfterTest
    fun tearDown() = database.close()

    /** Runs the test against the API, with a client that keeps cookies like a browser. */
    private fun api(test: suspend ApplicationTestBuilder.(HttpClient) -> Unit) = testApplication {
        application {
            configureApi(database.postgresDatabase, testSettings(), emails, clock)
            // Stand-ins for future restricted features, to prove the access check
            val accounts = AccountRepository(Database.connect(database.postgresDatabase), clock)
            routing {
                get("/premium") {
                    call.requireAccount(accounts, plan = Plan.PREMIUM)
                    call.respondText("ok")
                }
                get("/admin") {
                    call.requireAccount(accounts, role = Role.ADMIN)
                    call.respondText("ok")
                }
            }
        }
        // https, so the client accepts the Secure cookie
        val client = createClient {
            install(HttpCookies)
            install(DefaultRequest) { url("https://localhost") }
        }
        test(client)
    }

    private suspend fun HttpClient.send(path: String, body: String) = post(path) {
        contentType(ContentType.Application.Json)
        setBody(body)
    }

    private suspend fun HttpClient.register(
        username: String = "Ana",
        email: String = "ana@example.com",
        password: String = "contraseña-larga",
        acceptedTerms: Boolean = true,
        acceptsNews: Boolean = false,
    ) = send(
        "/api/auth/register",
        """{"username":"$username","email":"$email","password":"$password",""" +
            """"acceptedTerms":$acceptedTerms,"acceptsNews":$acceptsNews}""",
    )

    private suspend fun HttpClient.confirm(token: String, code: String) =
        send("/api/auth/register/confirm", """{"registrationToken":"$token","code":"$code"}""")

    private suspend fun HttpClient.login(username: String = "ana", password: String = "contraseña-larga") =
        send("/api/auth/login", """{"username":"$username","password":"$password"}""")

    private suspend fun HttpClient.createAccount(acceptsNews: Boolean = false): HttpResponse {
        val token = register(acceptsNews = acceptsNews).token()
        return confirm(token, emails.lastCode())
    }

    private suspend fun HttpResponse.token() =
        Json.parseToJsonElement(bodyAsText()).jsonObject.getValue("registrationToken").jsonPrimitive.content

    private suspend fun HttpResponse.assertError(status: HttpStatusCode, error: String) {
        assertEquals("""{"error":"$error"}""", bodyAsText())
        assertEquals(status, this.status)
    }

    private fun sql(statement: String) {
        database.postgresDatabase.connection.use { c -> c.createStatement().use { it.execute(statement) } }
    }

    private fun value(query: String): String? = database.postgresDatabase.connection.use { c ->
        c.createStatement().use { s -> s.executeQuery(query).use { if (it.next()) it.getString(1) else null } }
    }

    @Test
    fun `registering with the emailed code creates the account and signs it in`() = api { client ->
        val registered = client.register()
        assertEquals(HttpStatusCode.Accepted, registered.status)
        assertEquals("ana@example.com", emails.sent.single().to)

        val confirmed = client.confirm(registered.token(), emails.lastCode())
        assertEquals(HttpStatusCode.Created, confirmed.status)
        assertEquals("""{"id":1,"username":"Ana","role":"USER","plan":"FREE"}""", confirmed.bodyAsText())
        val cookie = assertNotNull(confirmed.headers[HttpHeaders.SetCookie])
        listOf("HttpOnly", "Secure", "SameSite=Lax", "Path=/").forEach { assertContains(cookie, it) }

        assertEquals(confirmed.bodyAsText(), client.get("/api/me").bodyAsText())
    }

    @Test
    fun `the email is stored protected, never as typed`() = api { client ->
        client.createAccount()

        assertEquals(testVault().fingerprint("email:ana@example.com"), value("SELECT email_hash FROM users"))
        val encrypted = assertNotNull(value("SELECT email_encrypted FROM users"))
        assertEquals("ana@example.com", testVault().decrypt(encrypted))
        assertNotNull(value("SELECT terms_accepted_at FROM users"))
        assertNull(value("SELECT news_consent_at FROM users"))
    }

    @Test
    fun `news are only recorded when asked for`() = api { client ->
        client.createAccount(acceptsNews = true)

        assertNotNull(value("SELECT news_consent_at FROM users"))
    }

    @Test
    fun `invalid data is rejected`() = api { client ->
        client.register(username = "ab").assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        client.register(email = "no-es-un-correo").assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        client.register(password = "corta").assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        client.register(password = "a".repeat(73)).assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        client.register(acceptedTerms = false).assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        client.send("/api/auth/register", "{roto").assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        client.post("/api/auth/login") { setBody("sin tipo") }
            .assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
        assertEquals(0, emails.sent.size)
    }

    @Test
    fun `a username cannot be taken twice, not even while waiting for the code`() = api { client ->
        client.register()
        client.register(username = "ANA", email = "otra@example.com")
            .assertError(HttpStatusCode.Conflict, "USERNAME_TAKEN")

        clock.advance(Duration.ofMinutes(2))
        val token = client.register().token()
        client.confirm(token, emails.lastCode())
        client.register(email = "otra@example.com").assertError(HttpStatusCode.Conflict, "USERNAME_TAKEN")
    }

    @Test
    fun `an email that already has an account gets the same answer but no code`() = api { client ->
        client.createAccount()
        clock.advance(Duration.ofMinutes(2))

        val again = client.register(username = "Otra", email = "ANA@example.com")

        assertEquals(HttpStatusCode.Accepted, again.status)
        assertContains(emails.sent.last().subject, "Ya tienes cuenta")
        client.confirm(again.token(), "000000").assertError(HttpStatusCode.BadRequest, "INVALID_CODE")
        assertEquals("1", value("SELECT count(*) FROM users"))
    }

    @Test
    fun `a code dies after five wrong tries`() = api { client ->
        val token = client.register().token()
        val code = emails.lastCode()
        val wrong = if (code == "000000") "111111" else "000000"

        repeat(5) { client.confirm(token, wrong).assertError(HttpStatusCode.BadRequest, "INVALID_CODE") }

        client.confirm(token, code).assertError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS")
    }

    @Test
    fun `a code expires after fifteen minutes`() = api { client ->
        val token = client.register().token()
        clock.advance(Duration.ofMinutes(16))

        client.confirm(token, emails.lastCode()).assertError(HttpStatusCode.BadRequest, "INVALID_CODE")
    }

    @Test
    fun `codes are limited to one a minute and five an hour`() = api { client ->
        client.register()
        client.register().assertError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS")

        repeat(4) {
            clock.advance(Duration.ofMinutes(2))
            assertEquals(HttpStatusCode.Accepted, client.register().status)
        }
        clock.advance(Duration.ofMinutes(2))
        client.register().assertError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS")

        clock.advance(Duration.ofHours(1))
        assertEquals(HttpStatusCode.Accepted, client.register().status)
    }

    @Test
    fun `if the email cannot be sent the registration can be retried at once`() = api { client ->
        emails.broken = true
        client.register().assertError(HttpStatusCode.ServiceUnavailable, "EMAIL_UNAVAILABLE")

        emails.broken = false
        assertEquals(HttpStatusCode.Accepted, client.register().status)
    }

    @Test
    fun `logging out ends the session and logging in starts another`() = api { client ->
        client.createAccount()

        assertEquals(HttpStatusCode.NoContent, client.post("/api/auth/logout").status)
        client.get("/api/me").assertError(HttpStatusCode.Unauthorized, "UNAUTHENTICATED")
        assertEquals("0", value("SELECT count(*) FROM sessions"))

        assertEquals(HttpStatusCode.OK, client.login(username = " ANA ").status)
        assertEquals(HttpStatusCode.OK, client.get("/api/me").status)
    }

    @Test
    fun `a session expires after thirty days`() = api { client ->
        client.createAccount()
        clock.advance(Duration.ofDays(31))

        client.get("/api/me").assertError(HttpStatusCode.Unauthorized, "UNAUTHENTICATED")
    }

    @Test
    fun `wrong credentials are rejected without saying which part failed`() = api { client ->
        client.createAccount()

        client.login(password = "equivocada").assertError(HttpStatusCode.Unauthorized, "INVALID_CREDENTIALS")
        client.login(username = "nadie").assertError(HttpStatusCode.Unauthorized, "INVALID_CREDENTIALS")
        client.login(username = "a".repeat(31)).assertError(HttpStatusCode.Unauthorized, "INVALID_CREDENTIALS")
    }

    @Test
    fun `password guessing is paused`() = api { client ->
        client.createAccount()

        repeat(5) { client.login(password = "equivocada") }
        client.login().assertError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS")

        clock.advance(Duration.ofMinutes(16))
        assertEquals(HttpStatusCode.OK, client.login().status)
    }

    @Test
    fun `premium opens restricted features until it expires`() = api { client ->
        client.get("/premium").assertError(HttpStatusCode.Unauthorized, "UNAUTHENTICATED")
        client.createAccount()
        client.get("/premium").assertError(HttpStatusCode.Forbidden, "FORBIDDEN")

        sql("UPDATE users SET plan = 'PREMIUM', plan_expires_at = '2026-12-22T00:00:00Z'")
        assertEquals(HttpStatusCode.OK, client.get("/premium").status)
        assertContains(client.get("/api/me").bodyAsText(), """"plan":"PREMIUM"""")

        clock.advance(Duration.ofDays(1))
        client.get("/premium").assertError(HttpStatusCode.Forbidden, "FORBIDDEN")
        assertContains(client.get("/api/me").bodyAsText(), """"plan":"FREE"""")
    }

    @Test
    fun `only admins pass the admin check`() = api { client ->
        client.createAccount()
        client.get("/admin").assertError(HttpStatusCode.Forbidden, "FORBIDDEN")

        sql("UPDATE users SET role = 'ADMIN'")
        assertEquals(HttpStatusCode.OK, client.get("/admin").status)
    }

    private suspend fun HttpClient.forgot(email: String = "ana@example.com") =
        send("/api/auth/password/forgot", """{"email":"$email"}""")

    private suspend fun HttpClient.reset(token: String, code: String, password: String = "otra-contraseña") =
        send("/api/auth/password/reset", """{"recoveryToken":"$token","code":"$code","password":"$password"}""")

    private suspend fun HttpResponse.recoveryToken() =
        Json.parseToJsonElement(bodyAsText()).jsonObject.getValue("recoveryToken").jsonPrimitive.content

    @Test
    fun `a forgotten password is changed with the emailed code, closing the other sessions`() = api { client ->
        client.createAccount()

        val asked = client.forgot(" ANA@example.com ")
        assertEquals(HttpStatusCode.Accepted, asked.status)
        assertContains(emails.sent.last().text, "Tu usuario es Ana")
        val token = asked.recoveryToken()
        client.reset(token, emails.lastCode(), password = "corta").assertError(HttpStatusCode.BadRequest, "INVALID_DATA")

        assertEquals(HttpStatusCode.OK, client.reset(token, emails.lastCode()).status)
        assertEquals("1", value("SELECT count(*) FROM sessions"))
        assertEquals(HttpStatusCode.OK, client.get("/api/me").status)
        client.login().assertError(HttpStatusCode.Unauthorized, "INVALID_CREDENTIALS")
        assertEquals(HttpStatusCode.OK, client.login(password = "otra-contraseña").status)
        client.reset(token, emails.lastCode()).assertError(HttpStatusCode.BadRequest, "INVALID_CODE")
    }

    @Test
    fun `recovering an email without account gets the same answer but no code`() = api { client ->
        val asked = client.forgot("nadie@example.com")

        assertEquals(HttpStatusCode.Accepted, asked.status)
        assertContains(emails.sent.last().subject, "No tienes cuenta")
        client.reset(asked.recoveryToken(), "000000").assertError(HttpStatusCode.BadRequest, "INVALID_CODE")
        client.forgot("nadie@example.com").assertError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS")
        client.forgot("no-es-un-correo").assertError(HttpStatusCode.BadRequest, "INVALID_DATA")
    }

    @Test
    fun `a recovery code dies after five wrong tries or fifteen minutes`() = api { client ->
        client.createAccount()
        val token = client.forgot().recoveryToken()
        val code = emails.lastCode()
        val wrong = if (code == "000000") "111111" else "000000"
        repeat(5) { client.reset(token, wrong).assertError(HttpStatusCode.BadRequest, "INVALID_CODE") }
        client.reset(token, code).assertError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS")

        clock.advance(Duration.ofMinutes(2))
        val second = client.forgot().recoveryToken()
        clock.advance(Duration.ofMinutes(16))
        client.reset(second, emails.lastCode()).assertError(HttpStatusCode.BadRequest, "INVALID_CODE")
        assertEquals(HttpStatusCode.OK, client.login().status)
    }

    @Test
    fun `a recovery email that fails can be asked for again at once`() = api { client ->
        client.createAccount()
        emails.broken = true
        client.forgot().assertError(HttpStatusCode.ServiceUnavailable, "EMAIL_UNAVAILABLE")

        emails.broken = false
        assertEquals(HttpStatusCode.Accepted, client.forgot().status)
    }

    @Test
    fun `deleting the account needs the password and leaves nothing behind`() = api { client ->
        client.send("/api/me/delete", """{"password":"contraseña-larga"}""")
            .assertError(HttpStatusCode.Unauthorized, "UNAUTHENTICATED")
        client.createAccount()
        client.get("/api/inventory")

        client.send("/api/me/delete", """{"password":"no-es-esta"}""").assertError(HttpStatusCode.Forbidden, "WRONG_PASSWORD")
        assertEquals("1", value("SELECT count(*) FROM users"))

        assertEquals(HttpStatusCode.NoContent, client.send("/api/me/delete", """{"password":"contraseña-larga"}""").status)
        listOf("users", "sessions", "inventories", "sections", "section_entries").forEach {
            assertEquals("0", value("SELECT count(*) FROM $it"), it)
        }
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/me").status)
    }

    @Test
    fun `a shared inventory survives when one of its members leaves`() = api { client ->
        client.createAccount()
        client.get("/api/inventory")
        sql("INSERT INTO users (username, email_hash, password_hash) VALUES ('Luis', 'x', 'x')")
        sql("INSERT INTO inventory_members (inventory_id, user_id) SELECT 1, id FROM users WHERE username = 'Luis'")

        client.send("/api/me/delete", """{"password":"contraseña-larga"}""")

        assertEquals("1", value("SELECT count(*) FROM inventories"))
        assertEquals("1", value("SELECT count(*) FROM inventory_members"))
    }
}
