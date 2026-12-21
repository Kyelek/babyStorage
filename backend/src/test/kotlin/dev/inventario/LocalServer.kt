package dev.inventario

import dev.inventario.config.DatabaseConfig
import dev.inventario.database.createDataSource
import dev.inventario.database.migrate
import dev.inventario.support.jdbcUrl
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import java.io.File

/**
 * Development only: the API on an embedded PostgreSQL, for machines without Docker.
 * The data survives restarts; delete `backend/.local-db` to start over.
 * Run it with `./gradlew runLocal`.
 */
fun main() {
    val postgres = EmbeddedPostgres.builder()
        .setDataDirectory(File(".local-db"))
        .setCleanDataDirectory(false)
        // Fixed, so a database client keeps working after restarts
        .setPort(5433)
        .start()
    Runtime.getRuntime().addShutdownHook(Thread { postgres.close() })

    val dataSource = createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres"))
    migrate(dataSource)

    println("PostgreSQL: ${postgres.jdbcUrl()}")
    embeddedServer(Netty, port = 8080, host = "127.0.0.1") {
        configureApi(dataSource)
    }.start(wait = true)
}
