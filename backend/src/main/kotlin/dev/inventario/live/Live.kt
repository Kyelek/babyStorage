package dev.inventario.live

import dev.inventario.family.FamilyRepository
import dev.inventario.security.newToken
import io.ktor.websocket.Frame
import io.ktor.websocket.WebSocketSession
import java.time.Clock
import java.time.Duration
import java.time.Instant

/** What has changed. The data itself is asked for through the API, with its usual checks. */
enum class Topic {
    INVENTORY,
    LOG,
    APPOINTMENTS,
    BABY,
    CONTRACTIONS,

    /** Someone joined or left. */
    FAMILY,

    /** The account is in another inventory now, so nothing it had on screen is valid. */
    MOVED,
    ;

    val text = name.lowercase()
}

private val TICKET_LIFETIME = Duration.ofSeconds(30)

/** The browsers connected now. Kept in memory, which is enough for a single instance. */
class Live(private val families: FamilyRepository, private val clock: Clock) {
    private class Ticket(val userId: Long, val expiresAt: Instant)

    private val tickets = HashMap<String, Ticket>()
    private val connections = HashMap<Long, MutableSet<WebSocketSession>>()

    /** The session cookie does not reach the address of the WebSocket, so this goes in its place. */
    @Synchronized
    fun newTicket(userId: Long): String {
        val now = clock.instant()
        tickets.values.removeIf { it.expiresAt <= now }
        return newToken().also { tickets[it] = Ticket(userId, now.plus(TICKET_LIFETIME)) }
    }

    /** Whose ticket it is. It only works once. */
    @Synchronized
    fun redeem(ticket: String): Long? = tickets.remove(ticket)?.takeIf { it.expiresAt > clock.instant() }?.userId

    @Synchronized
    fun connect(userId: Long, session: WebSocketSession) {
        connections.getOrPut(userId) { mutableSetOf() }.add(session)
    }

    @Synchronized
    fun disconnect(userId: Long, session: WebSocketSession) {
        val sessions = connections[userId] ?: return
        sessions.remove(session)
        if (sessions.isEmpty()) connections.remove(userId)
    }

    suspend fun membersWith(userId: Long): List<Long> = families.memberIds(userId)

    /** Tells everyone who shares the inventory of [userId]. */
    suspend fun publish(userId: Long, topic: Topic) {
        if (nobodyConnected()) return
        send(membersWith(userId), topic)
    }

    /** Does not wait for slow browsers: they ask for everything again when they reconnect. */
    @Synchronized
    fun send(users: Collection<Long>, vararg topics: Topic) {
        for (session in users.flatMap { connections[it].orEmpty() }) {
            for (topic in topics) session.outgoing.trySend(Frame.Text(topic.text))
        }
    }

    @Synchronized
    private fun nobodyConnected() = connections.isEmpty()
}
