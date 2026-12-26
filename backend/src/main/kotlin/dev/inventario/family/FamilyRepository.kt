package dev.inventario.family

import dev.inventario.ApiError
import dev.inventario.database.Appointments
import dev.inventario.database.Babies
import dev.inventario.database.Contractions
import dev.inventario.database.InventoryMembers
import dev.inventario.database.Inventories
import dev.inventario.database.Invitations
import dev.inventario.database.Items
import dev.inventario.database.LogRecords
import dev.inventario.database.SectionEntries
import dev.inventario.database.Sections
import dev.inventario.database.Users
import dev.inventario.database.ensureInventory
import dev.inventario.database.inventoryOf
import dev.inventario.database.membersOf
import dev.inventario.fail
import dev.inventario.inventory.SectionKind
import dev.inventario.security.sha256
import dev.inventario.toText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.time.Clock
import java.time.Duration
import java.time.OffsetDateTime

/** How many people can share a baby. */
const val FAMILY_LIMIT = 2
private val INVITATION_LIFETIME = Duration.ofDays(7)

class FamilyRepository(private val database: Database, private val clock: Clock) {
    suspend fun find(userId: Long): Family = query { family(userId, ensureInventory(userId)) }

    /** Everyone who shares the inventory of [userId], who is included. */
    suspend fun memberIds(userId: Long): List<Long> = query {
        inventoryOf(userId)?.let { membersOf(it) } ?: listOf(userId)
    }

    /** A new link replaces the previous one. */
    suspend fun invite(user: Long, token: String): NewInvitation = query {
        val inventory = ensureInventory(user)
        lock(inventory)
        if (membersOf(inventory).size >= FAMILY_LIMIT) fail(ApiError.FAMILY_FULL)
        val expires = now().plus(INVITATION_LIFETIME)
        cancelInvitations(inventory)
        Invitations.insert {
            it[inventoryId] = inventory
            it[invitedBy] = user
            it[tokenHash] = sha256(token)
            it[expiresAt] = expires
        }
        NewInvitation(token, expires.toText())
    }

    suspend fun cancelInvitation(userId: Long): Unit = query { cancelInvitations(ensureInventory(userId)) }

    suspend fun check(userId: Long, token: String): Invitation = query {
        val own = ensureInventory(userId)
        val invitation = usable(token, own)
        val inventory = invitation[Invitations.inventoryId]
        Invitation(
            invitedBy = username(invitation[Invitations.invitedBy]),
            babyName = Babies.selectAll().where { Babies.inventoryId eq inventory }.singleOrNull()?.get(Babies.name),
            hasData = hasData(own),
        )
    }

    /** Takes the user, with everything they had, to the inventory of whoever invited them. */
    suspend fun join(user: Long, token: String): Family = query {
        val own = ensureInventory(user)
        val inventory = usable(token, own)[Invitations.inventoryId]
        lock(inventory)
        // Looked up again now that nobody else can be using the same link
        usable(token, own)
        mergeInventories(from = own, to = inventory)
        cancelInvitations(inventory)
        InventoryMembers.insert {
            it[inventoryId] = inventory
            it[userId] = user
            it[joinedAt] = OffsetDateTime.now()
        }
        family(user, inventory)
    }

    /** The data stays with whoever is left. Returns them. */
    suspend fun leave(userId: Long): List<Long> = query {
        val inventory = ensureInventory(userId)
        lock(inventory)
        remove(inventory, userId)
    }

    /** Only whoever started the inventory can take someone else out. */
    suspend fun removeMember(userId: Long, member: Long): Unit = query {
        val inventory = ensureInventory(userId)
        lock(inventory)
        val members = membersOf(inventory)
        if (member !in members) fail(ApiError.NOT_FOUND)
        if (members.first() != userId || member == userId) fail(ApiError.FORBIDDEN)
        remove(inventory, member)
    }

    private fun JdbcTransaction.remove(inventory: Long, member: Long): List<Long> {
        val others = membersOf(inventory) - member
        // Alone there is nothing to leave, and the data would be lost
        if (others.isEmpty()) fail(ApiError.INVALID_DATA)
        InventoryMembers.deleteWhere { (inventoryId eq inventory) and (userId eq member) }
        cancelInvitations(inventory)
        return others
    }

    /** The invitation behind a link, if this user can accept it. */
    private fun JdbcTransaction.usable(token: String, own: Long) =
        Invitations.selectAll()
            .where { (Invitations.tokenHash eq sha256(token)) and (Invitations.expiresAt greater now()) }
            .singleOrNull()
            .let { it ?: fail(ApiError.INVITATION_INVALID) }
            .also {
                val inventory = it[Invitations.inventoryId]
                if (inventory == own) fail(ApiError.OWN_INVITATION)
                // Merging would take the things of the other person along
                if (membersOf(own).size > 1) fail(ApiError.ALREADY_SHARING)
                if (membersOf(inventory).size >= FAMILY_LIMIT) fail(ApiError.FAMILY_FULL)
            }

    private fun JdbcTransaction.family(user: Long, inventory: Long): Family {
        val ids = membersOf(inventory)
        val names = Users.selectAll().where { Users.id inList ids }.associate { it[Users.id] to it[Users.username] }
        val invitation = Invitations.selectAll()
            .where { (Invitations.inventoryId eq inventory) and (Invitations.expiresAt greater now()) }
            .singleOrNull()
        return Family(
            members = ids.map { Member(it, names.getValue(it), you = it == user, owner = it == ids.first()) },
            limit = FAMILY_LIMIT,
            invitationExpiresAt = invitation?.get(Invitations.expiresAt)?.toText(),
        )
    }

    /** Anything the user wrote, leaving out the lists every inventory starts with. */
    private fun hasData(inventory: Long): Boolean {
        val sections = Sections.selectAll().where { Sections.inventoryId eq inventory }.toList()
        return !Items.selectAll().where { Items.inventoryId eq inventory }.empty() ||
            !LogRecords.selectAll().where { LogRecords.inventoryId eq inventory }.empty() ||
            !Appointments.selectAll().where { Appointments.inventoryId eq inventory }.empty() ||
            !Contractions.selectAll().where { Contractions.inventoryId eq inventory }.empty() ||
            !Babies.selectAll().where { Babies.inventoryId eq inventory }.empty() ||
            sections.any { it[Sections.kind] == SectionKind.CUSTOM.name } ||
            !SectionEntries.selectAll().where {
                (SectionEntries.sectionId inList sections.map { it[Sections.id] }) and (SectionEntries.ready eq true)
            }.empty()
    }

    private fun username(id: Long): String = Users.selectAll().where { Users.id eq id }.single()[Users.username]

    private fun cancelInvitations(inventory: Long) {
        Invitations.deleteWhere { inventoryId eq inventory }
    }

    /** People come and go one at a time. */
    private fun lock(inventory: Long) {
        Inventories.selectAll().where { Inventories.id eq inventory }.forUpdate().singleOrNull()
            ?: fail(ApiError.INVITATION_INVALID)
    }

    private fun now(): OffsetDateTime = OffsetDateTime.now(clock)

    private suspend fun <T> query(block: JdbcTransaction.() -> T): T =
        withContext(Dispatchers.IO) { transaction(database) { block() } }
}
