package dev.inventario.email

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

fun interface EmailSender {
    /** Throws if the message could not be handed over. */
    suspend fun send(to: String, subject: String, text: String)
}

/** Development only: the codes show up in the terminal instead of an inbox. */
class ConsoleEmailSender : EmailSender {
    override suspend fun send(to: String, subject: String, text: String) {
        println("\n--- Correo para $to ---\n$subject\n\n$text\n---\n")
    }
}

/** Brevo's HTTP API, not SMTP: Render's free plan blocks the SMTP ports. */
class BrevoEmailSender(
    private val apiKey: String,
    private val senderEmail: String,
    private val endpoint: URI = URI("https://api.brevo.com/v3/smtp/email"),
) : EmailSender {
    private val client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build()

    override suspend fun send(to: String, subject: String, text: String) {
        val message = Message(Address(senderEmail, "Mi bebé y yo"), listOf(Address(to)), subject, text)
        val request = HttpRequest.newBuilder(endpoint)
            .timeout(Duration.ofSeconds(15))
            .header("api-key", apiKey)
            .header("content-type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(Json.encodeToString(message)))
            .build()
        val status = withContext(Dispatchers.IO) {
            client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode()
        }
        check(status in 200..299) { "Brevo answered $status" }
    }

    @Serializable
    private data class Address(val email: String, val name: String? = null)

    @Serializable
    private data class Message(val sender: Address, val to: List<Address>, val subject: String, val textContent: String)
}
