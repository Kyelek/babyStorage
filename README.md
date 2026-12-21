# Inventario de Bebé

Aplicación para llevar el inventario de las cosas del bebé, compartido entre varias cuentas.
API en Kotlin/Ktor (`backend/`) con PostgreSQL. Web en Angular (`frontend/`).

## Arrancar en local

Todo a la vez (base de datos, API y web), desde la raíz:

```powershell
npm start
```

Levanta PostgreSQL en Docker (`docker-compose.yml`), la API y la web. Ctrl+C lo para todo y conserva los datos.
Los códigos de registro salen en la consola; con `npm start -- --con-correo` se envían con Brevo.

Para arrancar solo la base de datos y la API:

Necesita Java 21 (variable `JAVA_HOME`), Node 24 y Docker Desktop. Sin Docker usa una base de datos embebida.

```powershell
.\startbbdd
```

- API: http://localhost:8080/health/db
- Base de datos: `localhost:5433`, base `postgres`, usuario `postgres`, contraseña `postgres`

## Web

Con el backend arrancado:

```powershell
cd frontend
npm install
npm start
```

Abre http://localhost:4200. Al registrarte, el código sale en la terminal.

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
