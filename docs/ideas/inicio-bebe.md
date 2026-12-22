# Datos del bebé e inicio

- **Estado:** aprobada
- **Orden:** 3 (después de `login-front.md`)
- **Rama:** `feat/back-bebe` y `feat/front-inicio-bebe`

## Qué
Tras entrar, si aún no hay datos del bebé se piden; después el inicio cambia según si lo estamos esperando o ya ha nacido.

## Dónde
`backend/` (dominio `baby/`) y `frontend/` (pantallas `/bebe` e `/inicio`). Lienzo: "Inicio · Antes de nacer" e "Inicio · Ya ha nacido".

## Cómo
- Un bebé por inventario. El primer guardado crea el inventario de la cuenta.
- Lo ven y editan todos los miembros del inventario (como mucho dos personas).
- **Antes de nacer:** días que faltan, fecha esperada editable y botón "¡Ya ha nacido!" (pone hoy como fecha de nacimiento, editable).
- **Ya ha nacido:** su edad, fecha de nacimiento editable y "Todavía no ha nacido".
- Debajo, los accesos (Tomas, Sueño, Pañales, Inventario, Peso, Citas del médico, Más), "Hoy" y "Actividad": de momento sin funcionalidad, avisan de que llegarán pronto.
- Nacido o no lo marca la persona a mano. "Editar datos" permite cambiarlo todo.

## Datos: contrato de la API
| Ruta | Envía | Responde |
|---|---|---|
| `GET /api/baby` | | `200` bebé, `404 BABY_NOT_FOUND` si aún no hay datos, `401` sin sesión |
| `PUT /api/baby` | `{name, sex, born, dueDate, birthDate}` | `200` bebé |

- Bebé: `{name, sex, born, dueDate, birthDate}`. Fechas `AAAA-MM-DD` o `null`; `name` puede ser `null`.
- `sex`: `GIRL`, `BOY` o `UNKNOWN`.
- Validación (`400 INVALID_DATA`): nombre de hasta 40 caracteres; esperando, `dueDate` obligatoria, desde hace 60 días hasta dentro de 300; nacido, `birthDate` obligatoria, de los últimos 3 años y no futura. Al marcarlo esperando se borra `birthDate`.
- Migración `V4`: tabla `babies` con `inventory_id` como clave.

## Hecho cuando
- Una cuenta nueva pasa por `/bebe` antes de `/inicio`, y una con datos va directa al inicio.
- Las dos versiones del inicio se ven en móvil sin desplazamiento horizontal.
- Un segundo miembro del inventario ve y edita el mismo bebé.
- Pruebas del backend y de la web en verde.

## Fuera de alcance
Foto del bebé, varios bebés, invitar a la segunda persona, el inventario en sí.
