package dev.inventario.health

import dev.inventario.config.DatabaseConfig
import dev.inventario.configureApi
import dev.inventario.database.createDataSource
import dev.inventario.module
import dev.inventario.support.RecordingEmailSender
import dev.inventario.support.jdbcUrl
import dev.inventario.support.startOwnPostgres
import dev.inventario.support.testSettings
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.testing.testApplication
import kotlin.test.Test
import kotlin.test.assertEquals

class HealthRoutesTest {
    @Test
    fun `the application migrates on start and reaches the database`() {
        startOwnPostgres().use { postgres ->
            testApplication {
                environment {
                    config = MapApplicationConfig(
                        "database.url" to postgres.jdbcUrl(),
                        "database.user" to "postgres",
                        "database.password" to "postgres",
                        "auth.emailHmacSecret" to "test-hmac-secret-of-32-characters",
                        "auth.emailEncryptionKey" to "test-encryption-key-of-32-characters",
                        "auth.secureCookie" to "true",
                        "brevo.apiKey" to "test",
                        "brevo.senderEmail" to "sender@example.com",
                    )
                }
                application { module() }

                assertEquals("""{"status":"ok","database":"up"}""", client.get("/health/db").bodyAsText())
            }
        }
    }

    @Test
    fun `only the database check fails when the database goes away`() {
        val postgres = startOwnPostgres()
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            // Fail fast instead of waiting the default 30 seconds on each retry
            dataSource.connectionTimeout = 500
            postgres.close()

            testApplication {
                application { configureApi(dataSource, testSettings(), RecordingEmailSender()) }

                assertEquals(HttpStatusCode.OK, client.get("/health").status)
                assertEquals(HttpStatusCode.ServiceUnavailable, client.get("/health/db").status)
            }
        }
    }
}
