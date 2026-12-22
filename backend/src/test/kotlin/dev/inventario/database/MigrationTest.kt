package dev.inventario.database

import dev.inventario.support.startMigratedPostgres
import java.sql.SQLException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class MigrationTest {
    @Test
    fun `creates every table`() {
        startMigratedPostgres().use { database ->
            val tables = database.postgresDatabase.connection.use { connection ->
                val rows = connection.createStatement().executeQuery(
                    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'flyway_schema_history'",
                )
                buildSet { while (rows.next()) add(rows.getString(1)) }
            }

            assertEquals(
                setOf(
                    "users", "sessions", "pending_registrations", "email_sends", "account_codes",
                    "inventories", "inventory_members", "invitations", "items", "babies", "sections", "section_entries",
                ),
                tables,
            )
        }
    }

    @Test
    fun `rejects an item with an unknown category`() {
        startMigratedPostgres().use { database ->
            database.postgresDatabase.connection.use { connection ->
                val statement = connection.createStatement()
                statement.execute("INSERT INTO inventories (name) VALUES ('Casa')")

                assertFailsWith<SQLException> {
                    statement.execute(
                        "INSERT INTO items (inventory_id, name, category) SELECT id, 'Body', 'CARS' FROM inventories",
                    )
                }
            }
        }
    }
}
