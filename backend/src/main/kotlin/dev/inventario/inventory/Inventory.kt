package dev.inventario.inventory

import dev.inventario.ApiError
import dev.inventario.fail
import kotlinx.serialization.Serializable

enum class Category { CLOTHING, OUTINGS, HYGIENE, SLEEP, FEEDING, TOYS, OTHER }

enum class ItemStatus { MISSING, NEW, IN_USE, STORED }

enum class SectionKind { HOSPITAL, HOME, CUSTOM }

enum class EntryGroup { BABY, MOM, PAPERS }

@Serializable
data class Item(
    val id: Long,
    val name: String,
    val category: Category,
    val size: String?,
    val quantity: Int,
    val giftedBy: String?,
    val thanked: Boolean,
    val status: ItemStatus,
    val notes: String?,
    val photoUrl: String?,
    val sectionIds: List<Long>,
)

@Serializable
data class ItemData(
    val name: String,
    val category: Category = Category.OTHER,
    val size: String? = null,
    val quantity: Int = 1,
    val giftedBy: String? = null,
    val thanked: Boolean = false,
    val status: ItemStatus = ItemStatus.NEW,
    val notes: String? = null,
    val photoUrl: String? = null,
    val sectionIds: List<Long> = emptyList(),
) {
    /** Trimmed, with empty texts as null, or INVALID_DATA. Photos must come from [photoPrefix]. */
    fun validated(photoPrefix: String?): ItemData {
        val clean = copy(
            name = name.trim(),
            size = size.clean(),
            giftedBy = giftedBy.clean(),
            notes = notes.clean(),
            photoUrl = photoUrl.clean(),
            sectionIds = sectionIds.distinct(),
        )
        val photo = clean.photoUrl
        val valid = clean.name.length in 1..80 &&
            (clean.size?.length ?: 0) <= 30 &&
            quantity in 0..999 &&
            (clean.giftedBy?.length ?: 0) <= 80 &&
            (clean.notes?.length ?: 0) <= 1000 &&
            (photo == null || (photoPrefix != null && photo.length <= 500 && photo.startsWith(photoPrefix)))
        if (!valid) fail(ApiError.INVALID_DATA)
        return clean
    }
}

private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

@Serializable
data class Entry(val id: Long, val itemId: Long?, val name: String, val group: EntryGroup?, val ready: Boolean)

@Serializable
data class Section(val id: Long, val kind: SectionKind, val name: String, val entries: List<Entry>)

@Serializable
data class Snapshot(val items: List<Item>, val sections: List<Section>, val photos: Boolean)

@Serializable
data class NewSection(val name: String)

@Serializable
data class NewEntry(val name: String, val group: EntryGroup? = null)

@Serializable
data class EntryChange(val ready: Boolean)
