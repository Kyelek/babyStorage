package dev.inventario.inventory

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
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class InventoryRoutesTest {
    private val database: TestDatabase = startMigratedPostgres()
    private val emails = RecordingEmailSender()
    // 2026-12-21 at noon, UTC
    private val clock = TestClock()

    @AfterTest
    fun tearDown() = database.close()

    private var signer: PhotoSigner? = PhotoSigner("nube", "clave", "secreto")

    private fun api(test: suspend ApplicationTestBuilder.() -> Unit) = testApplication {
        application { configureApi(database.postgresDatabase, testSettings(), emails, clock, signer) }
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

    private suspend fun HttpClient.snapshot(): Snapshot = get("/api/inventory").read()

    private suspend fun HttpClient.add(body: String): Item = json("/api/inventory/items", body).read()

    @Test
    fun `the inventory needs a session`() = api {
        assertEquals(HttpStatusCode.Unauthorized, browser().get("/api/inventory").status)
        assertEquals(HttpStatusCode.Unauthorized, browser().json("/api/inventory/items", """{"name":"Body"}""").status)
    }

    @Test
    fun `a new inventory starts with the suggested lists, once`() = api {
        val ana = signedIn("ana")

        ana.snapshot()
        val snapshot = ana.snapshot()

        assertEquals(listOf("Bolsa del hospital", "Llegada a casa"), snapshot.sections.map { it.name })
        assertEquals(14, snapshot.sections[0].entries.size)
        assertEquals(11, snapshot.sections[1].entries.size)
        assertTrue(snapshot.items.isEmpty())
    }

    @Test
    fun `an item is created, found, edited and deleted`() = api {
        val ana = signedIn("ana")
        val hospital = ana.snapshot().sections[0].id

        val body = ana.add(
            """{"name":" Body ","category":"CLOTHING","quantity":5,"giftedBy":"Abuela Carmen","size":" ","sectionIds":[$hospital]}""",
        )
        ana.add("""{"name":"Sonajero","category":"TOYS"}""")

        assertEquals("Body", body.name)
        assertNull(body.size)
        assertEquals(listOf(hospital), body.sectionIds)
        assertEquals(listOf("Sonajero", "Body"), ana.snapshot().items.map { it.name })
        assertEquals(listOf("Body"), ana.get("/api/inventory/items?q=carmen").read<List<Item>>().map { it.name })
        assertEquals(listOf("Sonajero"), ana.get("/api/inventory/items?category=TOYS").read<List<Item>>().map { it.name })
        assertEquals(HttpStatusCode.BadRequest, ana.get("/api/inventory/items?category=CARS").status)

        val edited: Item = ana.change(
            "/api/inventory/items/${body.id}",
            """{"name":"Body azul","status":"STORED","thanked":true,"photoUrl":"https://res.cloudinary.com/nube/a.jpg"}""",
        ).read()
        assertEquals(ItemStatus.STORED, edited.status)
        assertTrue(edited.thanked)
        assertTrue(edited.sectionIds.isEmpty())
        assertEquals(14, ana.snapshot().sections[0].entries.size)

        assertEquals(HttpStatusCode.NoContent, ana.delete("/api/inventory/items/${body.id}").status)
        assertEquals(HttpStatusCode.NotFound, ana.delete("/api/inventory/items/${body.id}").status)
    }

    @Test
    fun `invalid items are rejected`() = api {
        val ana = signedIn("ana")

        for (body in listOf(
            """{"name":" "}""",
            """{"name":"Body","quantity":-1}""",
            """{"name":"Body","category":"CARS"}""",
            """{"name":"Body","photoUrl":"https://example.com/a.jpg"}""",
            """{"name":"${"a".repeat(81)}"}""",
        )) {
            assertEquals(HttpStatusCode.BadRequest, ana.json("/api/inventory/items", body).status, body)
        }
        assertEquals(HttpStatusCode.NotFound, ana.json("/api/inventory/items", """{"name":"Body","sectionIds":[999]}""").status)
        assertTrue(ana.snapshot().items.isEmpty())
    }

    @Test
    fun `a suggested line can be ticked, missed, added and removed`() = api {
        val ana = signedIn("ana")
        val hospital = ana.snapshot().sections[0]
        val base = "/api/inventory/sections/${hospital.id}/entries"
        val first = hospital.entries.first()

        assertTrue(ana.change("$base/${first.id}", """{"ready":true}""").read<Section>().entries.first().ready)

        val missing: Item = ana.post("$base/${first.id}/missing").read()
        ana.post("$base/${first.id}/missing")
        assertEquals(ItemStatus.MISSING, missing.status)
        assertEquals(listOf(missing.id), ana.snapshot().items.map { it.id })
        assertEquals(missing.id, ana.snapshot().sections[0].entries.first().itemId)

        val added: Section = ana.json(base, """{"name":"Chupete","group":"MOM"}""").read()
        assertEquals(EntryGroup.MOM, added.entries.last().group)
        assertEquals(HttpStatusCode.BadRequest, ana.json(base, """{"name":" "}""").status)

        assertEquals(HttpStatusCode.NoContent, ana.delete("$base/${added.entries.last().id}").status)
        assertEquals(14, ana.snapshot().sections[0].entries.size)
        assertEquals(HttpStatusCode.NotFound, ana.delete("$base/999999").status)
    }

    @Test
    fun `own sections are unique and can be deleted, suggested ones cannot`() = api {
        val ana = signedIn("ana")
        val hospital = ana.snapshot().sections[0].id

        val trip: Section = ana.json("/api/inventory/sections", """{"name":"Viaje"}""").read()
        val item = ana.add("""{"name":"Gorro","sectionIds":[${trip.id}]}""")

        assertEquals(HttpStatusCode.Conflict, ana.json("/api/inventory/sections", """{"name":"viaje"}""").status)
        assertEquals(HttpStatusCode.BadRequest, ana.json("/api/inventory/sections", """{"name":""}""").status)
        assertEquals(HttpStatusCode.Forbidden, ana.delete("/api/inventory/sections/$hospital").status)
        assertEquals(HttpStatusCode.NoContent, ana.delete("/api/inventory/sections/${trip.id}").status)
        assertEquals(listOf(item.id), ana.snapshot().items.map { it.id })
    }

    @Test
    fun `nobody reaches another inventory`() = api {
        val ana = signedIn("ana")
        val section = ana.snapshot().sections[0]
        val item = ana.add("""{"name":"Cuna"}""")
        val eva = signedIn("eva")

        assertTrue(eva.snapshot().items.isEmpty())
        assertEquals(HttpStatusCode.NotFound, eva.change("/api/inventory/items/${item.id}", """{"name":"Mía"}""").status)
        assertEquals(HttpStatusCode.NotFound, eva.delete("/api/inventory/items/${item.id}").status)
        assertEquals(
            HttpStatusCode.NotFound,
            eva.change("/api/inventory/sections/${section.id}/entries/${section.entries[0].id}", """{"ready":true}""").status,
        )
        assertEquals(HttpStatusCode.NotFound, eva.json("/api/inventory/items", """{"name":"X","sectionIds":[${section.id}]}""").status)
        assertEquals("Cuna", ana.snapshot().items.single().name)
    }

    @Test
    fun `photos are signed only when configured`() = api {
        val signature: PhotoSignature = signedIn("ana").post("/api/inventory/photo-signature").read()

        assertEquals("nube", signature.cloudName)
        assertEquals(40, signature.signature.length)
        assertNotNull(PhotoSigner.fromEnvironment(mapOf("CLOUDINARY_CLOUD_NAME" to "a", "CLOUDINARY_API_KEY" to "b", "CLOUDINARY_API_SECRET" to "c")))
        assertNull(PhotoSigner.fromEnvironment(emptyMap()))
    }

    @Test
    fun `without Cloudinary there are no photos`() {
        signer = null
        api {
            val ana = signedIn("ana")

            assertEquals(HttpStatusCode.ServiceUnavailable, ana.post("/api/inventory/photo-signature").status)
            assertEquals(false, ana.snapshot().photos)
        }
    }
}
