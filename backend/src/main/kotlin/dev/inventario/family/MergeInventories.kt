package dev.inventario.family

import dev.inventario.database.Appointments
import dev.inventario.database.Babies
import dev.inventario.database.Contractions
import dev.inventario.database.Inventories
import dev.inventario.database.Items
import dev.inventario.database.LogRecords
import dev.inventario.database.SectionEntries
import dev.inventario.database.Sections
import dev.inventario.inventory.EntryGroup
import dev.inventario.inventory.SUGGESTIONS
import dev.inventario.inventory.SectionKind
import dev.inventario.log.Kind
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update

/** Moves everything in [from] to [to] and deletes [from]. Runs inside a transaction. */
fun mergeInventories(from: Long, to: Long) {
    Items.update({ Items.inventoryId eq from }) { it[inventoryId] = to }
    Appointments.update({ Appointments.inventoryId eq from }) { it[inventoryId] = to }
    mergeLog(from, to)
    mergeContractions(from, to)
    mergeSections(from, to)
    if (Babies.selectAll().where { Babies.inventoryId eq to }.empty()) {
        Babies.update({ Babies.inventoryId eq from }) { it[inventoryId] = to }
    }
    Inventories.deleteWhere { id eq from }
}

private fun mergeLog(from: Long, to: Long) {
    fun openSleep(inventory: Long) = (LogRecords.inventoryId eq inventory) and
        (LogRecords.kind eq Kind.SLEEP.name) and LogRecords.endedAt.isNull()
    // It is the same baby, who sleeps once at a time
    if (!LogRecords.selectAll().where { openSleep(to) }.empty()) LogRecords.deleteWhere { openSleep(from) }
    LogRecords.update({ LogRecords.inventoryId eq from }) { it[inventoryId] = to }
}

/** Two counts of the same labour would mix up every interval, so only one stays: the one of whoever invites, if any. */
private fun mergeContractions(from: Long, to: Long) {
    if (Contractions.selectAll().where { Contractions.inventoryId eq to }.empty()) {
        Contractions.update({ Contractions.inventoryId eq from }) { it[inventoryId] = to }
    }
    val firstBirth = Inventories.selectAll().where { Inventories.id eq from }.single()[Inventories.firstBirth]
    if (firstBirth != null) {
        Inventories.update({ (Inventories.id eq to) and Inventories.firstBirth.isNull() }) { it[Inventories.firstBirth] = firstBirth }
    }
}

private fun mergeSections(from: Long, to: Long) {
    for (section in Sections.selectAll().where { Sections.inventoryId eq from }.toList()) {
        val existing = Sections.selectAll().where { Sections.inventoryId eq to }.toList()
        val kind = section[Sections.kind]
        val twin = existing.find { kind != SectionKind.CUSTOM.name && it[Sections.kind] == kind }
            ?: existing.find { it[Sections.name].equals(section[Sections.name], ignoreCase = true) }
        if (twin == null) {
            Sections.update({ Sections.id eq section[Sections.id] }) { it[inventoryId] = to }
        } else {
            mergeEntries(section, twin)
        }
    }
}

/** The lines of [section] that [twin] lacks move to it. What is left goes away with its inventory. */
private fun mergeEntries(section: ResultRow, twin: ResultRow) {
    val target = twin[Sections.id]
    val suggested = SUGGESTIONS.find { it.kind.name == twin[Sections.kind] }?.lines.orEmpty()
        .map { (_, line) -> line.lowercase() }.toSet()
    val present = entries(target).associateBy { it.label() }
    for (entry in entries(section[Sections.id])) {
        val same = present[entry.label()]
        val ready = entry[SectionEntries.ready]
        val isItem = entry[SectionEntries.itemId] != null
        when {
            // Items are never the same one, even if they share a name
            !isItem && same != null -> if (ready) {
                SectionEntries.update({ SectionEntries.id eq same[SectionEntries.id] }) { it[SectionEntries.ready] = true }
            }
            // A suggestion that was taken off the list on purpose stays off
            !isItem && !ready && entry.label() in suggested -> Unit
            else -> SectionEntries.update({ SectionEntries.id eq entry[SectionEntries.id] }) {
                it[sectionId] = target
                it[groupName] = if (twin[Sections.kind] == SectionKind.HOSPITAL.name) {
                    entry[groupName] ?: EntryGroup.BABY.name
                } else {
                    null
                }
            }
        }
    }
}

private fun entries(section: Long) = SectionEntries.selectAll().where { SectionEntries.sectionId eq section }.toList()

private fun ResultRow.label(): String {
    val item = this[SectionEntries.itemId]
    val name = if (item == null) {
        this[SectionEntries.name].orEmpty()
    } else {
        Items.selectAll().where { Items.id eq item }.single()[Items.name]
    }
    return name.lowercase()
}
