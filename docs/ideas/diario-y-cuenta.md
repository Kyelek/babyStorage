# Diario del bebé, citas y cuenta

- **Estado:** aprobada
- **Orden:** 4 (después de `inventario.md`)
- **Rama:** `feat/back-diario` y `feat/front-diario`

## Qué
Que funcione todo lo que el inicio enseña: Tomas, Sueño, Pañales, Peso, Citas del médico, Más, "Hoy" y "Actividad". Además, recuperar la contraseña, borrar la cuenta y los textos de privacidad y términos.

## Dónde
- `/diario/tomas`, `/diario/sueno`, `/diario/panales`, `/diario/peso`: apuntar arriba, historial por días debajo. Al tocar un apunte se edita o se borra.
- `/citas`: próximas y pasadas.
- Menú del inicio: datos del bebé, compartir, privacidad, términos, salir y borrar la cuenta (`/borrar-cuenta`). La pantalla "Más" se quitó el 2026-12-23.
- `/recuperar`, `/privacidad` y `/terminos`: sin sesión.

## Datos: contrato de la API
Fechas con hora en ISO 8601 con zona (`2026-12-23T10:00:00Z`). Todo pertenece al inventario, así que lo ven y editan sus miembros.

| Ruta | Envía | Responde |
|---|---|---|
| `GET /api/log?kind=` | | `200` apuntes, los 200 más recientes |
| `GET /api/log/summary?since=` | medianoche de quien mira | `200 {feedings, diapers, sleepMinutes, sleepingSince, latest}` |
| `POST /api/log` | apunte sin `id` | `201` apunte |
| `PUT /api/log/{id}` | apunte sin `id` | `200` apunte |
| `DELETE /api/log/{id}` | | `204` |
| `GET /api/appointments` | | `200` citas, por fecha |
| `POST /api/appointments`, `PUT /api/appointments/{id}` | `{title, startsAt, place, notes}` | `201` / `200` cita |
| `DELETE /api/appointments/{id}` | | `204` |
| `POST /api/auth/password/forgot` | `{email}` | `202 {recoveryToken}` |
| `POST /api/auth/password/reset` | `{recoveryToken, code, password}` | `200` usuario + cookie |
| `POST /api/me/delete` | `{password}` | `204` |

- Apunte: `{id, kind, startedAt, endedAt, detail, amount, notes}`.

| `kind` | `detail` | `amount` | `endedAt` |
|---|---|---|---|
| `FEEDING` | `BREAST_LEFT`, `BREAST_RIGHT`, `BOTTLE`, `SOLIDS` | minutos (pecho) o ml (biberón), opcional | |
| `SLEEP` | | | vacío mientras duerme |
| `DIAPER` | `WET`, `DIRTY`, `BOTH` | | |
| `WEIGHT` | | gramos, obligatorio | |

- Errores nuevos: `ALREADY_SLEEPING` (409), `WRONG_PASSWORD` (403).
- Migración `V6`: tablas `log_records` y `appointments`.

## Decisiones
- Solo puede haber un sueño sin terminar por inventario.
- De un sueño que empezó ayer, "Hoy" cuenta solo los minutos desde medianoche.
- Recuperar la contraseña responde igual tenga o no cuenta ese correo, recuerda el usuario y cierra las demás sesiones.
- Al borrar la cuenta se borra también su inventario, salvo que lo comparta con otra persona.
- La app apunta, no aconseja: sin percentiles ni valoraciones de salud.

## Hecho cuando
- Cada acceso del inicio abre su pantalla y "Hoy" y "Actividad" enseñan datos reales.
- Una cuenta no ve ni cambia los apuntes de otra.
- Pruebas del backend, de la web y recorrido completo en verde.

## Fuera de alcance
Plan compartido y tiempo real (`familia-tiempo-real.md`), avisos de citas, gráficas, cobros, enviar noticias.
