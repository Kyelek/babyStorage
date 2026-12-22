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
    override val primaryKey = PrimaryKey(id)
}

object InventoryMembers : Table("inventory_members") {
    val inventoryId = long("inventory_id")
    val userId = long("user_id")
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
