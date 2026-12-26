package dev.inventario.database

import dev.inventario.support.startMigratedPostgres
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import org.flywaydb.core.Flyway
import java.sql.SQLException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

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
                    "log_records", "appointments", "contractions",
                ),
                tables,
            )
        }
    }

    @Test
    fun `V5 keeps the data that was already there`() {
        EmbeddedPostgres.start().use { database ->
            val flyway = Flyway.configure().dataSource(database.postgresDatabase)
            flyway.target("4").load().migrate()
            database.postgresDatabase.connection.use { connection ->
                val statement = connection.createStatement()
                statement.execute("INSERT INTO inventories (name) VALUES ('Casa')")
                statement.execute(
                    "INSERT INTO items (inventory_id, name, category, quantity, gifted_by, status) " +
                        "SELECT id, 'Body', 'CLOTHING', 3, 'Abuela', 'STORED' FROM inventories",
                )
            }

            flyway.target("latest").load().migrate()

            database.postgresDatabase.connection.use { connection ->
                val row = connection.createStatement()
                    .executeQuery("SELECT name, quantity, gifted_by, status, thanked FROM items")
                assertTrue(row.next())
                assertEquals("Body", row.getString("name"))
                assertEquals(3, row.getInt("quantity"))
                assertEquals("Abuela", row.getString("gifted_by"))
                assertEquals("STORED", row.getString("status"))
                assertFalse(row.getBoolean("thanked"))
                assertFalse(row.next())
            }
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
