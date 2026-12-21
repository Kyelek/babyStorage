# Backend (Kotlin + Ktor)

Kotlin, Ktor, Exposed, Flyway y PostgreSQL (Java 21). Paquete `dev.inventario`, una carpeta por dominio con `*Routes.kt` y `*Repository.kt`.

## Comandos (en `backend/`)

- `./gradlew runLocal`: API en http://localhost:8080 con PostgreSQL embebido, datos en `backend/.local-db`
- Base de datos local: `localhost:5433`, base `postgres`, usuario `postgres`, contraseña `postgres`
- `./gradlew check`: tests y cobertura mínima del 80%

## Convenciones

- Cada cambio de esquema va en una migración nueva (`V<n>__description.sql`). No edites migraciones ya publicadas.
- `/health` no consulta la base de datos, para que Neon pueda suspenderse. `/health/db` sí.
- Tests con aserciones explícitas, sin snapshots.
- Configuración por variables de entorno (ver `.env.example`); nunca valores reales en el código.
