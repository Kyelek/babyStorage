# Backend (Kotlin + Ktor)

Kotlin, Ktor, Exposed, Flyway y PostgreSQL (Java 21). Paquete `dev.inventario`, una carpeta por dominio con `*Routes.kt` y `*Repository.kt`.

## Comandos (en `backend/`)

- `npm start` (raíz): PostgreSQL en Docker, API en http://localhost:8080 y web
- `./gradlew runLocal`: la API sola; sin `LOCAL_DATABASE_URL` usa PostgreSQL embebido (`backend/.local-db`)
- Base de datos local: `localhost:5433`, base `postgres`, usuario `postgres`, contraseña `postgres`
- `./gradlew check`: tests y cobertura mínima del 80%

## Acceso y cuentas

- El acceso se exige con `call.requireAccount(accounts, plan, role)`; no compruebes `plan` ni `role` por tu cuenta.
- En local el código de registro sale en la terminal, salvo `npm start -- --con-correo`.
- Premium a mano: `UPDATE users SET plan = 'PREMIUM' WHERE username = '...';`
- El correo solo se guarda como HMAC y cifrado. No lo escribas en logs.

## Convenciones

- Cada cambio de esquema va en una migración nueva (`V<n>__description.sql`). No edites migraciones ya publicadas.
- `/health` no consulta la base de datos, para que Neon pueda suspenderse. `/health/db` sí.
- Tests con aserciones explícitas, sin snapshots.
- Configuración por variables de entorno (ver `.env.example`); nunca valores reales en el código.
