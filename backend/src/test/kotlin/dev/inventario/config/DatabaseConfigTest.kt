package dev.inventario.config

import io.ktor.server.config.MapApplicationConfig
import kotlin.test.Test
import kotlin.test.assertEquals

class DatabaseConfigTest {
    private fun config(url: String) = DatabaseConfig.from(
        MapApplicationConfig("database.url" to url, "database.user" to "ana", "database.password" to "secret"),
    )

    @Test
    fun `turns a Neon connection string into a JDBC url without credentials`() {
        assertEquals(
            "jdbc:postgresql://host.neon.tech/db?sslmode=require",
            config("postgresql://someone:hidden@host.neon.tech/db?sslmode=require").url,
        )
    }

    @Test
    fun `keeps a JDBC url as it is`() {
        val result = config("jdbc:postgresql://localhost:5432/inventario")

        assertEquals(DatabaseConfig("jdbc:postgresql://localhost:5432/inventario", "ana", "secret"), result)
    }
}
