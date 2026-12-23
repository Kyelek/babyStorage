package dev.inventario.family

import kotlinx.serialization.Serializable

/** [owner] is who can remove the others: the one who has been in the inventory the longest. */
@Serializable
data class Member(val id: Long, val username: String, val you: Boolean, val owner: Boolean)

@Serializable
data class Family(val members: List<Member>, val limit: Int, val invitationExpiresAt: String?)

@Serializable
data class NewInvitation(val token: String, val expiresAt: String)

@Serializable
data class InvitationToken(val token: String)

/** What someone sees before accepting. [hasData] means their own things would be merged. */
@Serializable
data class Invitation(val invitedBy: String, val babyName: String?, val hasData: Boolean)
