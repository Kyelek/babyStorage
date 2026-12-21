# Registro, inicio de sesión y niveles de acceso (backend)

- **Estado:** aprobada
- **Orden:** 1 de 3 (después va `login-front.md`)
- **Rama:** `feat/back-registro`

## Qué
API para crear una cuenta confirmada con un código por correo, entrar, salir y saber qué nivel de acceso tiene cada cuenta, preparada para vender suscripciones más adelante.

## Dónde
Solo `backend/`, en los dominios `auth/` y `account/`. Rama `feat/back-registro`, desde `desarrollo`.

## Cómo
- Reutilizar las tablas de `V1__create_accounts.sql` (users, sessions, pending_registrations, email_sends). No editar V1 ni V2.
- Migración nueva `V3` en `users`:
  - `role`: `USER` (por defecto) o `ADMIN`.
  - `plan`: `FREE` (por defecto) o `PREMIUM`.
  - `plan_expires_at`: fecha opcional. Un PREMIUM caducado cuenta como FREE.
  - `terms_accepted_at`: cuándo aceptó los términos.
  - `email_encrypted`: el correo cifrado, para poder escribir al usuario.
  - `news_consent_at`: cuándo aceptó recibir noticias; vacío si no aceptó.
- Una sola función decide el acceso (rol y plan efectivo) y las rutas la usan para exigirlo. Ninguna petición del cliente puede cambiar `role` ni `plan`.
- El correo nunca se guarda en claro: su HMAC (`EMAIL_HMAC_SECRET`) sirve para buscarlo y una copia cifrada con AES-GCM (`EMAIL_ENCRYPTION_KEY`) para enviarle correos. También en `pending_registrations`. Contraseñas con bcrypt.
- Las noticias son opcionales: nunca vienen marcadas ni se exigen para registrarse.
- Sesión de 30 días en cookie `HttpOnly`, `Secure` (salvo en local) y `SameSite=Lax`. En la base solo el hash del token.
- Correo con la API HTTP de Brevo (`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`). En local sin clave, el código sale por la consola.
- Código de 6 cifras, caduca a los 15 minutos, máximo 5 intentos. Un envío por minuto y 5 por hora por correo.
- Límite de intentos fallidos de inicio de sesión.
- Si el correo ya tiene cuenta, el registro responde igual que si no la tuviera.

## Datos: contrato de la API
| Ruta | Envía | Responde |
|---|---|---|
| `POST /api/auth/register` | `{username, email, password, acceptedTerms, acceptsNews}` | `202 {registrationToken}` |
| `POST /api/auth/register/confirm` | `{registrationToken, code}` | `201` usuario + cookie |
| `POST /api/auth/login` | `{username, password}` | `200` usuario + cookie |
| `POST /api/auth/logout` | | `204` |
| `GET /api/me` | | `200` usuario, o `401` |

- Usuario: `{id, username, role, plan}`.
- Errores: `{error}` con `INVALID_DATA` (400), `INVALID_CREDENTIALS` (401), `USERNAME_TAKEN` (409), `INVALID_CODE` (400), `TOO_MANY_ATTEMPTS` (429), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `EMAIL_UNAVAILABLE` (503).
- Validación: usuario de 3 a 30 caracteres, único sin distinguir mayúsculas; contraseña de 8 a 72 bytes; `acceptedTerms` debe ser `true`.

## Hecho cuando
- `gradlew check` pasa (cobertura mínima del 80 %).
- En local se puede registrar, confirmar con el código de la consola, ver `/api/me`, salir y volver a entrar.
- Al cambiar `plan` a `PREMIUM` en pgAdmin, `/api/me` lo refleja; con `plan_expires_at` pasado vuelve a `FREE`.
- Las variables nuevas están en `.env.example` y `render.yaml`, sin valores reales.

## Fuera de alcance
Enviar noticias (antes hará falta un enlace para darse de baja), pagos y suscripciones, recuperar contraseña, cambiar correo, inventario e invitaciones, `frontend/`.
