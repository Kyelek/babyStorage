package dev.inventario.inventory

import kotlinx.serialization.Serializable
import java.security.MessageDigest

/** What the browser needs to upload one photo straight to Cloudinary. */
@Serializable
data class PhotoSignature(
    val cloudName: String,
    val apiKey: String,
    val timestamp: Long,
    val folder: String,
    val signature: String,
)

class PhotoSigner(private val cloudName: String, private val apiKey: String, private val apiSecret: String) {
    /** Every photo of this account starts like this. */
    val urlPrefix = "https://res.cloudinary.com/$cloudName/"

    fun sign(folder: String, timestamp: Long): PhotoSignature {
        // Cloudinary signs the parameters in alphabetical order followed by the secret
        val digest = MessageDigest.getInstance("SHA-1")
            .digest("folder=$folder&timestamp=$timestamp$apiSecret".toByteArray())
        val signature = digest.joinToString("") { "%02x".format(it) }
        return PhotoSignature(cloudName, apiKey, timestamp, folder, signature)
    }

    companion object {
        /** Null, and no photos, unless the three variables are set. */
        fun fromEnvironment(env: Map<String, String> = System.getenv()): PhotoSigner? {
            val (cloud, key, secret) = listOf("CLOUD_NAME", "API_KEY", "API_SECRET")
                .map { env["CLOUDINARY_$it"].orEmpty() }
            return if (cloud.isBlank() || key.isBlank() || secret.isBlank()) null else PhotoSigner(cloud, key, secret)
        }
    }
}
