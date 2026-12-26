package dev.inventario

import dev.inventario.account.AccountRepository
import dev.inventario.account.accountRoutes
import dev.inventario.appointment.AppointmentRepository
import dev.inventario.appointment.appointmentRoutes
import dev.inventario.auth.AuthRepository
import dev.inventario.auth.LoginLimiter
import dev.inventario.auth.authRoutes
import dev.inventario.baby.BabyRepository
import dev.inventario.baby.babyRoutes
import dev.inventario.config.AuthSettings
import dev.inventario.config.DatabaseConfig
import dev.inventario.contraction.ContractionRepository
import dev.inventario.contraction.contractionRoutes
import dev.inventario.database.createDataSource
import dev.inventario.database.migrate
import dev.inventario.email.BrevoEmailSender
import dev.inventario.email.EmailSender
import dev.inventario.family.FamilyRepository
import dev.inventario.family.familyRoutes
import dev.inventario.health.healthRoutes
import dev.inventario.inventory.InventoryRepository
import dev.inventario.inventory.inventoryRoutes
import dev.inventario.live.Live
import dev.inventario.live.liveRoutes
import dev.inventario.live.publishChanges
import dev.inventario.log.LogRepository
import dev.inventario.log.logRoutes
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.install
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.plugins.ContentTransformationException
import io.ktor.server.plugins.bodylimit.RequestBodyLimit
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.response.respond
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import org.jetbrains.exposed.v1.jdbc.Database
import java.time.Clock
import javax.sql.DataSource

fun Application.module() {
    val settings = AuthSettings.from(environment.config)
    val emails = BrevoEmailSender(
        apiKey = environment.config.property("brevo.apiKey").getString(),
        senderEmail = environment.config.property("brevo.senderEmail").getString(),
    )
    val dataSource = createDataSource(DatabaseConfig.from(environment.config))
    monitor.subscribe(ApplicationStopped) { dataSource.close() }
    migrate(dataSource)
    // Render sets this one by itself
    configureApi(dataSource, settings, emails, publicUrl = System.getenv("RENDER_EXTERNAL_URL"))
}

fun Application.configureApi(
    dataSource: DataSource,
    settings: AuthSettings,
    emails: EmailSender,
    clock: Clock = Clock.systemUTC(),
    publicUrl: String? = null,
) {
    val database = Database.connect(dataSource)
    install(ContentNegotiation) {
        json()
    }
    install(RequestBodyLimit) {
        bodyLimit { 16 * 1024 }
    }
    install(StatusPages) {
        exception<ApiException> { call, cause -> call.respondError(cause.error) }
        exception<BadRequestException> { call, _ -> call.respondError(ApiError.INVALID_DATA) }
        exception<ContentTransformationException> { call, _ -> call.respondError(ApiError.INVALID_DATA) }
    }
    install(WebSockets) {
        pingPeriodMillis = 25_000
        timeoutMillis = 60_000
        // Browsers only send their ticket
        maxFrameSize = 1024
    }
    val families = FamilyRepository(database, clock)
    val live = Live(families, clock)
    publishChanges(live)
    routing {
        healthRoutes(database)
        val limiter = LoginLimiter(clock)
        authRoutes(AuthRepository(database, clock), emails, settings, limiter)
        val accounts = AccountRepository(database, clock)
        accountRoutes(accounts, settings, limiter, live)
        babyRoutes(BabyRepository(database, clock), accounts, clock)
        inventoryRoutes(InventoryRepository(database, clock), accounts)
        familyRoutes(families, accounts, live)
        liveRoutes(live, accounts, publicUrl)
        logRoutes(LogRepository(database, clock), accounts, clock)
        contractionRoutes(ContractionRepository(database), accounts, clock)
        appointmentRoutes(AppointmentRepository(database), accounts, clock)
    }
}

private suspend fun ApplicationCall.respondError(error: ApiError) {
    respond(error.status, ErrorResponse(error.name))
}
