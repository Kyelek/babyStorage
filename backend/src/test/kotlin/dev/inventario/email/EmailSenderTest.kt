package dev.inventario.email

import com.sun.net.httpserver.HttpServer
import kotlinx.coroutines.runBlocking
import java.net.InetSocketAddress
import java.net.URI
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class EmailSenderTest {
    /** Stands in for Brevo and keeps what it received. */
    private fun withBrevo(status: Int, test: (URI, () -> Pair<String?, String>) -> Unit) {
        var received: Pair<String?, String> = null to ""
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { exchange ->
            received = exchange.requestHeaders.getFirst("api-key") to exchange.requestBody.reader().readText()
            exchange.sendResponseHeaders(status, -1)
            exchange.close()
        }
        server.start()
        try {
            test(URI("http://127.0.0.1:${server.address.port}/")) { received }
        } finally {
            server.stop(0)
        }
    }

    @Test
    fun `sends the message to Brevo with the key`() = withBrevo(201) { endpoint, received ->
        runBlocking {
            BrevoEmailSender("clave", "yo@example.com", endpoint).send("ana@example.com", "Asunto", "Texto")
        }

        val (key, body) = received()
        assertEquals("clave", key)
        listOf("yo@example.com", "ana@example.com", "Asunto", "\"textContent\":\"Texto\"")
            .forEach { assertContains(body, it) }
    }

    @Test
    fun `fails when Brevo rejects the message`() = withBrevo(401) { endpoint, _ ->
        assertFailsWith<IllegalStateException> {
            runBlocking { BrevoEmailSender("mala", "yo@example.com", endpoint).send("a@b.es", "s", "t") }
        }
        Unit
    }

    @Test
    fun `the console sender only prints`() = runBlocking {
        ConsoleEmailSender().send("ana@example.com", "Asunto", "Texto")
    }
}
