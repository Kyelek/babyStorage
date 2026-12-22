package dev.inventario.security

import at.favre.lib.crypto.bcrypt.BCrypt
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

private val random = SecureRandom()

/** An unguessable token for a cookie or a pending registration. */
fun newToken(): String = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes(32))

fun newCode(): String = random.nextInt(1_000_000).toString().padStart(6, '0')

/** Enough for tokens, which are too long to guess. */
fun sha256(value: String): String = MessageDigest.getInstance("SHA-256").digest(value.toByteArray()).toHex()

object Passwords {
    // Render's free plan has a tenth of a CPU, so a higher cost would take seconds per login
    private const val COST = 10

    fun hash(password: String): String = BCrypt.withDefaults().hashToString(COST, password.toCharArray())

    fun matches(password: String, hash: String): Boolean = BCrypt.verifyer().verify(password.toCharArray(), hash).verified
}

/** Protects what is short or personal enough that a plain hash would give it away. */
class Vault(hmacSecret: String, encryptionKey: String) {
    init {
        require(hmacSecret.length >= 32) { "EMAIL_HMAC_SECRET needs 32 characters or more" }
        require(encryptionKey.length >= 32) { "EMAIL_ENCRYPTION_KEY needs 32 characters or more" }
    }

    private val hmacKey = SecretKeySpec(hmacSecret.toByteArray(), "HmacSHA256")
    private val aesKey = SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(encryptionKey.toByteArray()), "AES")

    /** The same value always gives the same result, so it can be searched for. */
    fun fingerprint(value: String): String = Mac.getInstance("HmacSHA256").run {
        init(hmacKey)
        doFinal(value.toByteArray()).toHex()
    }

    fun encrypt(value: String): String {
        val iv = randomBytes(IV_BYTES)
        return Base64.getEncoder().encodeToString(iv + cipher(Cipher.ENCRYPT_MODE, iv).doFinal(value.toByteArray()))
    }

    fun decrypt(encrypted: String): String {
        val bytes = Base64.getDecoder().decode(encrypted)
        val iv = bytes.copyOfRange(0, IV_BYTES)
        return String(cipher(Cipher.DECRYPT_MODE, iv).doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES))
    }

    private fun cipher(mode: Int, iv: ByteArray) = Cipher.getInstance("AES/GCM/NoPadding").apply {
        init(mode, aesKey, GCMParameterSpec(128, iv))
    }

    private companion object {
        const val IV_BYTES = 12
    }
}

private fun randomBytes(size: Int) = ByteArray(size).also(random::nextBytes)

private fun ByteArray.toHex() = joinToString("") { "%02x".format(it) }
