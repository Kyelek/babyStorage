package dev.inventario.config

import dev.inventario.security.Vault
import io.ktor.server.config.ApplicationConfig

class AuthSettings(val vault: Vault, val secureCookie: Boolean) {
    companion object {
        fun from(config: ApplicationConfig) = AuthSettings(
            vault = Vault(
                hmacSecret = config.property("auth.emailHmacSecret").getString(),
                encryptionKey = config.property("auth.emailEncryptionKey").getString(),
            ),
            secureCookie = config.property("auth.secureCookie").getString().toBooleanStrict(),
        )
    }
}
