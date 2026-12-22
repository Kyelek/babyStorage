package dev.inventario.inventory

import dev.inventario.ApiError
import dev.inventario.database.Items
import dev.inventario.database.SectionEntries
import dev.inventario.database.Sections
import dev.inventario.database.ensureInventory
import dev.inventario.fail
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.JdbcTransaction
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import java.time.OffsetDateTime

/** Every operation works inside the inventory of [userId]: ids of other inventories are NOT_FOUND. */
class InventoryRepository(private val database: Database, private val clock: Clock) {
    suspend fun inventoryId(userId: Long): Long = query { ensureInventory(userId) }

    suspend fun snapshot(userId: Long, photos: Boolean): Snapshot = query {
        val inventory = ensureInventory(userId)
        addSuggestedSections(inventory)
        val sections = sectionsOf(inventory)
        Snapshot(itemsOf(inventory, sections), sections, photos)
    }

    /** Newest first. [text] looks in the name and in who gave it. */
    suspend fun items(userId: Long, text: String?, category: Category?): List<Item> = query {
        val inventory = ensureInventory(userId)
        val wanted = text?.trim().orEmpty()
        itemsOf(inventory, sectionsOf(inventory)).filter {
            (category == null || it.category == category) &&
                (it.name.contains(wanted, ignoreCase = true) || it.giftedBy.orEmpty().contains(wanted, ignoreCase = true))
        }
    }

    suspend fun addItem(userId: Long, data: ItemData): Item = query {
        val inventory = ensureInventory(userId)
        val id = insertItem(inventory, data)
        setSections(inventory, id, data.sectionIds)
        item(inventory, id)
    }

    suspend fun updateItem(userId: Long, id: Long, data: ItemData): Item = query {
        val inventory = ensureInventory(userId)
        val changed = Items.update({ (Items.id eq id) and (Items.inventoryId eq inventory) }) {
            it[name] = data.name
            it[category] = data.category.name
            it[size] = data.size
            it[quantity] = data.quantity
            it[giftedBy] = data.giftedBy
            it[thanked] = data.thanked
            it[status] = data.status.name
            it[notes] = data.notes
            it[photoUrl] = data.photoUrl
            it[updatedAt] = OffsetDateTime.now(clock)
        }
        if (changed == 0) fail(ApiError.NOT_FOUND)
        setSections(inventory, id, data.sectionIds)
        item(inventory, id)
    }

    suspend fun deleteItem(userId: Long, id: Long): Unit = query {
        val inventory = ensureInventory(userId)
        if (Items.deleteWhere { (Items.id eq id) and (inventoryId eq inventory) } == 0) fail(ApiError.NOT_FOUND)
    }

    suspend fun addSection(userId: Long, name: String): Section = query {
        val inventory = ensureInventory(userId)
        val clean = name.trim()
        if (clean.length !in 1..40) fail(ApiError.INVALID_DATA)
        addSuggestedSections(inventory)
        if (sectionsOf(inventory).any { it.name.equals(clean, ignoreCase = true) }) fail(ApiError.SECTION_EXISTS)
        val id = insertSection(inventory, SectionKind.CUSTOM, clean)
        Section(id, SectionKind.CUSTOM, clean, emptyList())
    }

    suspend fun deleteSection(userId: Long, id: Long): Unit = query {
        val inventory = ensureInventory(userId)
        val section = section(inventory, id)
        if (section.kind != SectionKind.CUSTOM) fail(ApiError.FORBIDDEN)
        Sections.deleteWhere { Sections.id eq id }
    }

    suspend fun addEntry(userId: Long, sectionId: Long, entry: NewEntry): Section = query {
        val inventory = ensureInventory(userId)
        val section = section(inventory, sectionId)
        val clean = entry.name.trim()
        if (clean.length !in 1..80) fail(ApiError.INVALID_DATA)
        SectionEntries.insert {
            it[SectionEntries.sectionId] = sectionId
            it[name] = clean
            it[groupName] = groupFor(section.kind, entry.group)
            it[ready] = false
        }
        section(inventory, sectionId)
    }

    suspend fun setReady(userId: Long, sectionId: Long, entryId: Long, ready: Boolean): Section = query {
        val inventory = ensureInventory(userId)
        entry(inventory, sectionId, entryId)
        SectionEntries.update({ SectionEntries.id eq entryId }) { it[SectionEntries.ready] = ready }
        section(inventory, sectionId)
    }

    /** Puts a line on the list of what is missing, turning it into an item if it was only a name. */
    suspend fun markMissing(userId: Long, sectionId: Long, entryId: Long): Item = query {
        val inventory = ensureInventory(userId)
        val entry = entry(inventory, sectionId, entryId)
        val itemId = entry.itemId ?: insertItem(inventory, ItemData(entry.name, status = ItemStatus.MISSING))
        Items.update({ Items.id eq itemId }) {
            it[status] = ItemStatus.MISSING.name
            it[updatedAt] = OffsetDateTime.now(clock)
        }
        SectionEntries.update({ SectionEntries.id eq entryId }) {
            it[SectionEntries.itemId] = itemId
            it[name] = null
            it[ready] = false
        }
        item(inventory, itemId)
    }

    suspend fun deleteEntry(userId: Long, sectionId: Long, entryId: Long): Unit = query {
        val inventory = ensureInventory(userId)
        entry(inventory, sectionId, entryId)
        SectionEntries.deleteWhere { id eq entryId }
    }

    private fun JdbcTransaction.addSuggestedSections(inventory: Long) {
        val existing = Sections.selectAll().where { Sections.inventoryId eq inventory }
            .map { it[Sections.kind] }.toSet()
        for (suggestion in SUGGESTIONS.filter { it.kind.name !in existing }) {
            val section = insertSection(inventory, suggestion.kind, suggestion.title)
            for ((group, line) in suggestion.lines) {
                SectionEntries.insert {
                    it[sectionId] = section
                    it[name] = line
                    it[groupName] = group?.name
                    it[ready] = false
                }
            }
        }
    }

    private fun insertSection(inventory: Long, kind: SectionKind, title: String): Long =
        Sections.insert {
            it[inventoryId] = inventory
            it[Sections.kind] = kind.name
            it[name] = title
        }[Sections.id]

    private fun insertItem(inventory: Long, data: ItemData): Long =
        Items.insert {
            it[inventoryId] = inventory
            it[name] = data.name
            it[category] = data.category.name
            it[size] = data.size
            it[quantity] = data.quantity
            it[giftedBy] = data.giftedBy
            it[thanked] = data.thanked
            it[status] = data.status.name
            it[notes] = data.notes
            it[photoUrl] = data.photoUrl
            it[updatedAt] = OffsetDateTime.now(clock)
        }[Items.id]

    private fun setSections(inventory: Long, itemId: Long, wanted: List<Long>) {
        val sections = sectionsOf(inventory)
        if (wanted.any { id -> sections.none { it.id == id } }) fail(ApiError.NOT_FOUND)
        for (section in sections) {
            val present = section.entries.any { it.itemId == itemId }
            if (section.id in wanted && !present) {
                SectionEntries.insert {
                    it[sectionId] = section.id
                    it[SectionEntries.itemId] = itemId
                    it[groupName] = groupFor(section.kind, null)
                    it[ready] = false
                }
            } else if (section.id !in wanted && present) {
                SectionEntries.deleteWhere { (sectionId eq section.id) and (SectionEntries.itemId eq itemId) }
            }
        }
    }

    /** Only the hospital bag is split in groups. */
    private fun groupFor(kind: SectionKind, asked: EntryGroup?): String? =
        if (kind == SectionKind.HOSPITAL) (asked ?: EntryGroup.BABY).name else null

    private fun sectionsOf(inventory: Long): List<Section> {
        val names = Items.selectAll().where { Items.inventoryId eq inventory }
            .associate { it[Items.id] to it[Items.name] }
        return Sections.selectAll().where { Sections.inventoryId eq inventory }
            .orderBy(Sections.id)
            .map { row -> Triple(row[Sections.id], SectionKind.valueOf(row[Sections.kind]), row[Sections.name]) }
            .map { (id, kind, name) -> Section(id, kind, name, entriesOf(id, names)) }
    }

    private fun entriesOf(sectionId: Long, itemNames: Map<Long, String>): List<Entry> =
        SectionEntries.selectAll().where { SectionEntries.sectionId eq sectionId }
            .orderBy(SectionEntries.id)
            .map { row ->
                val itemId = row[SectionEntries.itemId]
                Entry(
                    id = row[SectionEntries.id],
                    itemId = itemId,
                    name = itemId?.let(itemNames::get) ?: row[SectionEntries.name].orEmpty(),
                    group = row[SectionEntries.groupName]?.let(EntryGroup::valueOf),
                    ready = row[SectionEntries.ready],
                )
            }

    private fun section(inventory: Long, id: Long): Section =
        sectionsOf(inventory).find { it.id == id } ?: fail(ApiError.NOT_FOUND)

    private fun entry(inventory: Long, sectionId: Long, entryId: Long): Entry =
        section(inventory, sectionId).entries.find { it.id == entryId } ?: fail(ApiError.NOT_FOUND)

    private fun itemsOf(inventory: Long, sections: List<Section>): List<Item> =
        Items.selectAll().where { Items.inventoryId eq inventory }
            .orderBy(Items.id, SortOrder.DESC)
            .map { row -> row.toItem(sections) }

    private fun item(inventory: Long, id: Long): Item =
        itemsOf(inventory, sectionsOf(inventory)).find { it.id == id } ?: fail(ApiError.NOT_FOUND)

    private fun ResultRow.toItem(sections: List<Section>): Item {
        val id = this[Items.id]
        return Item(
            id = id,
            name = this[Items.name],
            category = Category.valueOf(this[Items.category]),
            size = this[Items.size],
            quantity = this[Items.quantity],
            giftedBy = this[Items.giftedBy],
            thanked = this[Items.thanked],
            status = ItemStatus.valueOf(this[Items.status]),
            notes = this[Items.notes],
            photoUrl = this[Items.photoUrl],
            sectionIds = sections.filter { section -> section.entries.any { it.itemId == id } }.map { it.id },
        )
    }

    private suspend fun <T> query(block: JdbcTransaction.() -> T): T =
        withContext(Dispatchers.IO) { transaction(database) { block() } }
}
