package dev.inventario.auth

import java.time.Clock
import java.time.Duration
import java.time.Instant

/**
 * Stops password guessing: a few tries per username, then a pause.
 * Kept in memory, which is enough for a single instance.
 */
class LoginLimiter(private val clock: Clock, private val maxTries: Int = 5) {
    private data class Tries(val count: Int, val since: Instant)

    private val window = Duration.ofMinutes(15)
    private val tries = HashMap<String, Tries>()

    /** Counts a try before the password is checked, so parallel requests cannot slip past. */
    @Synchronized
    fun tryAcquire(username: String): Boolean {
        val now = clock.instant()
        tries.values.removeIf { it.since.plus(window) <= now }
        val current = tries[username] ?: Tries(0, now)
        if (current.count >= maxTries) return false
        tries[username] = current.copy(count = current.count + 1)
        return true
    }

    @Synchronized
    fun reset(username: String) {
        tries.remove(username)
    }
}
