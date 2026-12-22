package dev.inventario.account

import kotlinx.serialization.Serializable

enum class Role { USER, ADMIN }

enum class Plan { FREE, PREMIUM }

/** What the API tells about an account. [plan] is the one in force, expiry already applied. */
@Serializable
data class Account(val id: Long, val username: String, val role: Role, val plan: Plan) {
    /** The only place that decides access: every restricted route goes through here. */
    fun allows(requiredPlan: Plan = Plan.FREE, requiredRole: Role = Role.USER): Boolean =
        (role == Role.ADMIN || requiredRole == Role.USER) && (plan == Plan.PREMIUM || requiredPlan == Plan.FREE)
}
