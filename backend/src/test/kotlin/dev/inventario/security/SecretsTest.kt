package dev.inventario.security

import dev.inventario.support.testVault
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotEquals

class SecretsTest {
    @Test
    fun `encrypting twice gives different text that decrypts to the same`() {
        val vault = testVault()
        val first = vault.encrypt("ana@example.com")

        assertNotEquals(first, vault.encrypt("ana@example.com"))
        assertEquals("ana@example.com", vault.decrypt(first))
    }

    @Test
    fun `short secrets are refused`() {
        assertFailsWith<IllegalArgumentException> { Vault("corto", "x".repeat(32)) }
        assertFailsWith<IllegalArgumentException> { Vault("x".repeat(32), "corto") }
    }

    @Test
    fun `codes always have six digits`() {
        repeat(100) { assertEquals(6, newCode().length) }
    }
}
