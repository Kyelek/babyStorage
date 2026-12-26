package dev.inventario.database

import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.javatime.date
import org.jetbrains.exposed.v1.javatime.timestampWithTimeZone

// The schema belongs to the migrations; these only describe the columns the code uses.

object Users : Table("users") {
    val id = long("id").autoIncrement()
    val username = varchar("username", 30)
    val emailHash = varchar("email_hash", 64)
    val passwordHash = varchar("password_hash", 100)
    val role = varchar("role", 16).default("USER")
    val plan = varchar("plan", 16).default("FREE")
    val planExpiresAt = timestampWithTimeZone("plan_expires_at").nullable()
    val termsAcceptedAt = timestampWithTimeZone("terms_accepted_at").nullable()
    val emailEncrypted = varchar("email_encrypted", 512).nullable()
    val newsConsentAt = timestampWithTimeZone("news_consent_at").nullable()
    override val primaryKey = PrimaryKey(id)
}

object Sessions : Table("sessions") {
    val userId = long("user_id")
    val tokenHash = varchar("token_hash", 64)
    val expiresAt = timestampWithTimeZone("expires_at")
}

object PendingRegistrations : Table("pending_registrations") {
    val tokenHash = varchar("token_hash", 64)
    val username = varchar("username", 30)
    val emailHash = varchar("email_hash", 64)
    val passwordHash = varchar("password_hash", 100)
    val codeHash = varchar("code_hash", 64).nullable()
    val expiresAt = timestampWithTimeZone("expires_at")
    val attempts = integer("attempts").default(0)
    val emailEncrypted = varchar("email_encrypted", 512).nullable()
    val acceptsNews = bool("accepts_news")
}

object EmailSends : Table("email_sends") {
    val emailHash = varchar("email_hash", 64)
    val purpose = varchar("purpose", 32)
    val sentAt = timestampWithTimeZone("sent_at")
}

object Inventories : Table("inventories") {
    val id = long("id").autoIncrement()
    val name = varchar("name", 60)
    val firstBirth = bool("first_birth").nullable()
    override val primaryKey = PrimaryKey(id)
}

object InventoryMembers : Table("inventory_members") {
    val inventoryId = long("inventory_id")
    val userId = long("user_id")
    val joinedAt = timestampWithTimeZone("joined_at")
}

object Invitations : Table("invitations") {
    val inventoryId = long("inventory_id")
    val invitedBy = long("invited_by")
    val tokenHash = varchar("token_hash", 64)
    val expiresAt = timestampWithTimeZone("expires_at")
}

object Babies : Table("babies") {
    val inventoryId = long("inventory_id")
    val name = varchar("name", 40).nullable()
    val sex = varchar("sex", 8)
    val born = bool("born")
    val dueDate = date("due_date").nullable()
    val birthDate = date("birth_date").nullable()
    val updatedAt = timestampWithTimeZone("updated_at")
    override val primaryKey = PrimaryKey(inventoryId)
}

object Items : Table("items") {
    val id = long("id").autoIncrement()
    val inventoryId = long("inventory_id")
    val name = varchar("name", 80)
    val category = varchar("category", 16)
    val size = varchar("size", 30).nullable()
    val quantity = integer("quantity")
    val giftedBy = varchar("gifted_by", 80).nullable()
    val thanked = bool("thanked")
    val status = varchar("status", 16)
    val notes = varchar("notes", 1000).nullable()
    val updatedAt = timestampWithTimeZone("updated_at")
    override val primaryKey = PrimaryKey(id)
}

object Sections : Table("sections") {
    val id = long("id").autoIncrement()
    val inventoryId = long("inventory_id")
    val kind = varchar("kind", 8)
    val name = varchar("name", 40)
    override val primaryKey = PrimaryKey(id)
}

object SectionEntries : Table("section_entries") {
    val id = long("id").autoIncrement()
    val sectionId = long("section_id")
    val itemId = long("item_id").nullable()
    val name = varchar("name", 80).nullable()
    val groupName = varchar("group_name", 8).nullable()
    val ready = bool("ready")
    override val primaryKey = PrimaryKey(id)
}

object AccountCodes : Table("account_codes") {
    val tokenHash = varchar("token_hash", 64)
    val userId = long("user_id").nullable()
    val operation = varchar("operation", 32)
    val step = varchar("step", 32)
    val emailHash = varchar("email_hash", 64)
    val codeHash = varchar("code_hash", 64).nullable()
    val expiresAt = timestampWithTimeZone("expires_at")
    val attempts = integer("attempts").default(0)
}

object LogRecords : Table("log_records") {
    val id = long("id").autoIncrement()
    val inventoryId = long("inventory_id")
    val kind = varchar("kind", 8)
    val startedAt = timestampWithTimeZone("started_at")
    val endedAt = timestampWithTimeZone("ended_at").nullable()
    val detail = varchar("detail", 16).nullable()
    val amount = integer("amount").nullable()
    val notes = varchar("notes", 300).nullable()
    override val primaryKey = PrimaryKey(id)
}

object Appointments : Table("appointments") {
    val id = long("id").autoIncrement()
    val inventoryId = long("inventory_id")
    val title = varchar("title", 80)
    val startsAt = timestampWithTimeZone("starts_at")
    val place = varchar("place", 120).nullable()
    val notes = varchar("notes", 500).nullable()
    override val primaryKey = PrimaryKey(id)
}

object Contractions : Table("contractions") {
    val inventoryId = long("inventory_id")
    val startedAt = timestampWithTimeZone("started_at")
    val endedAt = timestampWithTimeZone("ended_at").nullable()
    override val primaryKey = PrimaryKey(inventoryId, startedAt)
}
