package dev.inventario

import dev.inventario.config.AuthSettings
import dev.inventario.config.DatabaseConfig
import dev.inventario.database.createDataSource
import dev.inventario.database.migrate
import dev.inventario.email.BrevoEmailSender
import dev.inventario.email.ConsoleEmailSender
import dev.inventario.inventory.PhotoSigner
import dev.inventario.security.Vault
import dev.inventario.support.jdbcUrl
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import java.io.File

/**
 * Development only: the API with harmless secrets and the emails printed in the terminal.
 * It uses the database in LOCAL_DATABASE_URL (`npm start` sets it to the Docker one) or,
 * without it, an embedded PostgreSQL kept in `backend/.local-db`.
 */
fun main() {
    // Not DATABASE_URL, which may point to the production database
    val url = System.getenv("LOCAL_DATABASE_URL")?.takeIf { it.isNotBlank() } ?: startEmbeddedPostgres()
    val dataSource = createDataSource(DatabaseConfig(url, "postgres", "postgres"))
    migrate(dataSource)

    // Not secrets: they only protect the data of this throwaway database
    val settings = AuthSettings(
        Vault("local-development-hmac-secret-000", "local-development-encryption-key"),
        secureCookie = false,
    )
    // Without a Brevo key the codes are printed here instead of being sent
    val key = System.getenv("BREVO_API_KEY").orEmpty()
    val emails = if (key.isBlank()) ConsoleEmailSender() else BrevoEmailSender(key, System.getenv("BREVO_SENDER_EMAIL"))

    println("PostgreSQL: $url")
    embeddedServer(Netty, port = 8080, host = "127.0.0.1") {
        configureApi(dataSource, settings, emails, photos = PhotoSigner.fromEnvironment())
    }.start(wait = true)
}

/** For machines without Docker. */
private fun startEmbeddedPostgres(): String {
    val postgres = EmbeddedPostgres.builder()
        .setDataDirectory(File(".local-db"))
        .setCleanDataDirectory(false)
        // Fixed, so a database client keeps working after restarts
        .setPort(5433)
        .start()
    Runtime.getRuntime().addShutdownHook(Thread { postgres.close() })
    return postgres.jdbcUrl()
}
