# CLAUDE.md — Inventario de Bebé

## 1. Propósito del proyecto
Aplicación para llevar el inventario de todas las cosas del bebé (regalos, ropa, accesorios, higiene, paseo, sueño, etc.).
- **Prioridad:** Muy fácil de usar para cualquier persona (sin curva de aprendizaje).
- **Enfoque:** *Mobile-first* (pensada primero para móvil y escalable a multiplataforma/web).

## 2. Arquitectura y estructura del monorepo
Un único repositorio con dos carpetas principales:
- `/frontend` → Aplicación **Angular** (diseño *mobile-first*, preparada para responsive/web y futura envoltura móvil con Capacitor/PWA). Despliegue en **Vercel** (`Root Directory: frontend`).
- `/backend` → **API REST** (Kotlin + Ktor sobre Java 21, optimizada para bajo consumo en capa gratuita). Despliegue en **Render** (`Root Directory: backend`).
- **Base de datos:** **PostgreSQL gratuito y persistente** (Supabase o Neon — **NO** usar PostgreSQL gratuito de Render por su caducidad a 30 días). Gestionada mediante migraciones/ORM desde `/backend`.

## 3. Funcionalidades clave (MVP)
- **Autenticación:** Registro e inicio de sesión de usuarios con **confirmación por correo electrónico**.
- **Gestión de inventario (CRUD):** Alta, edición, borrado, búsqueda y filtrado por categorías (ropa, paseo, higiene, sueño, alimentación, juguetes, otros).
- **Campos base por artículo:** nombre, categoría, talla/edad recomendada, cantidad, quién lo regaló, estado (nuevo, en uso, guardado/pequeño), notas y foto (opcional).

## 4. Roles / Agentes de trabajo
Trabajar siempre respetando la separación estricta de responsabilidades:

### Agente Frontend (`/frontend`)
- Interfaz Angular, UX/UI *mobile-first*, formularios, estado y consumo de la API REST.
- Configuración de build y variables de entorno para **Vercel**.
- **Límite:** No modificar código ni migraciones dentro de `/backend`.

### Agente Backend (`/backend`)
- Endpoints REST, validación de datos, autenticación, flujo de confirmación por correo y seguridad.
- Esquema de base de datos, migraciones y conexión con PostgreSQL gratuito (Supabase/Neon).
- Configuración de despliegue para **Render** (puerto dinámico, CORS para Vercel, healthcheck).
- **Límite:** No modificar código dentro de `/frontend`.

*Cuando una tarea afecte a ambos lados, definir primero el contrato de la API (rutas, payloads JSON y respuestas) antes de implementar.*

## 5. Flujo de trabajo con Git (ESTRICTO)
Ramas principales:
- `master` → Producción.
- `desarrollo` → Integración estable.
- `pruebas` → Entorno de testeo previo.

**Dos apariencias, un mismo backend (2026-12-23):**
- `desarrollo` → la apariencia de siempre.
- `desarrollo-una-mano` → la apariencia nueva, para usar la app con una sola mano. No se fusiona en `desarrollo` ni en `pruebas` sin una orden explícita.
- El backend es el mismo en las dos: se cambia siempre en `desarrollo` y de ahí se trae a `desarrollo-una-mano`. En esta rama no se toca `/backend`.

Reglas obligatorias:
1. Toda nueva tarea sale **siempre de `desarrollo`** en una rama propia según el agente:
   - Frontend: `feat/front-<nombre>` o `fix/front-<nombre>`
   - Backend: `feat/back-<nombre>` o `fix/back-<nombre>`
2. Al terminar la tarea, se fusiona en `pruebas` y se avisa al usuario para que pruebe los cambios.
3. **Solo bajo aprobación explícita del usuario**, los cambios verificados en `pruebas` se fusionan en `desarrollo`.
4. **Solo cuando el usuario lo ordene explícitamente**, `desarrollo` se fusiona en `master`.
5. **PROHIBIDO** hacer push directo o merge a `desarrollo` o `master` sin permiso explícito.
6. Cada commit de una tarea de `docs/ideas/` termina con la línea `Tarea: <nombre-del-archivo-sin-md>`; el panel de estado (`estado.cmd`) la usa para saber en qué rama está.

**Permiso permanente (2026-12-21):** se puede fusionar en `desarrollo`, backend y frontend, sin pedir aprobación cada vez, siempre pasando antes por `pruebas` y con las comprobaciones en verde. Sustituye a las reglas 3 y 5 en lo que toca a `desarrollo`; `master` sigue necesitando una orden explícita.

## 6. Reglas de código y coste cero
- Priorizar siempre herramientas y servicios **100% gratuitos** (sin tarjetas ni planes de pago).
- No subir archivos `.env`, claves de API ni credenciales al repositorio; usar `.env.example` para documentar las variables necesarias.
- Mantener los endpoints REST bien documentados y desacoplados para que el mismo backend sirva tanto para la web como para futuras apps móviles.

## 7. Decisiones tomadas (2026-12-21)
- **Backend:** Kotlin + Ktor (Java 21), Exposed para consultas y Flyway para migraciones, siguiendo https://github.com/IamJosito/poke-game. PostgreSQL en Docker en local (embebido si no hay Docker) y la API en Docker en Render.
- **Base de datos:** Neon.
- **Correo de confirmación:** Brevo, mediante su API HTTP (no SMTP).
- **Fotos:** solo en el dispositivo (IndexedDB del navegador). Nunca se suben a la nube ni a un servidor (2026-12-22).
- **Inventario compartido:** varias cuentas pueden ver y editar el mismo inventario (p. ej. ambos padres).
- **Plan compartido:** quien paga puede añadir a otra persona a su plan; los cambios se ven al momento con WebSockets.
- **Correo del usuario:** se guarda cifrado (más su HMAC) para poder enviar noticias, solo a quien lo acepte.
- **Base de datos local en Docker** (`docker-compose.yml`, puerto 5433), como poke-game.
- **Frontend sin SSR,** para poder envolverlo con Capacitor.

## 8. Diseño
- Nombre visible de la aplicación: **Mi bebé y yo**.
- Estilo pastel (crema, rosa y azul) como en `docs/design/referencia-registro.jpeg`. La primera pantalla es el registro.
- En `desarrollo-una-mano`: una hoja por sección, con el menú en abanico recogido en una bola en el borde de la mano elegida, el centro para leer y las opciones a la vista abajo. Lo explica `docs/ideas/una-mano.md`.
