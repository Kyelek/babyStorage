package dev.inventario.support

import dev.inventario.config.AuthSettings
import dev.inventario.email.EmailSender
import dev.inventario.security.Vault
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

fun testVault() = Vault("test-hmac-secret-of-32-characters", "test-encryption-key-of-32-characters")

fun testSettings() = AuthSettings(testVault(), secureCookie = true)

class SentEmail(val to: String, val subject: String, val text: String)

class RecordingEmailSender : EmailSender {
    val sent = mutableListOf<SentEmail>()
    var broken = false

    override suspend fun send(to: String, subject: String, text: String) {
        check(!broken) { "the email provider is down" }
        sent += SentEmail(to, subject, text)
    }

    fun lastCode(): String = Regex("""\d{6}""").find(sent.last().text)!!.value
}

/** A clock the tests move forward by hand. */
class TestClock(private var now: Instant = Instant.parse("2026-12-21T12:00:00Z")) : Clock() {
    fun advance(duration: Duration) {
        now += duration
    }

    override fun instant(): Instant = now
    override fun getZone(): ZoneId = ZoneOffset.UTC
    override fun withZone(zone: ZoneId): Clock = this
}
