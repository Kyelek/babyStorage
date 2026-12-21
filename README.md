# Inventario de Bebé

Aplicación para llevar el inventario de las cosas del bebé, compartido entre varias cuentas.
API en Kotlin/Ktor (`backend/`) con PostgreSQL. El frontend en Angular está pendiente.

## Arrancar en local

Necesita Java 21 y la variable `JAVA_HOME`. No necesita Docker.

```powershell
.\startbbdd
```

- API: http://localhost:8080/health/db
- Base de datos: `localhost:5433`, base `postgres`, usuario `postgres`, contraseña `postgres`

## Pruebas

```powershell
cd backend
.\gradlew.bat check
```

## Ramas

`master` (producción), `desarrollo` (integración) y `pruebas` (testeo). Cada tarea sale de `desarrollo` en una rama `feat/...` o `fix/...`.

## Estado del proyecto

```powershell
.\estado
```

Abre http://localhost:4300 con las tareas, las ramas y el grafo en directo, y mantiene `ESTADO.md` con lo que hay en `master`, `desarrollo` y `pruebas`.
Para que `ESTADO.md` se actualice también con el panel cerrado, una vez por ordenador: `git config core.hooksPath tools/hooks`.
