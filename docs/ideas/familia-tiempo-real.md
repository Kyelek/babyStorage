# Compartir el bebé en tiempo real

- **Estado:** aprobada
- **Orden:** 5 (después de `diario-y-cuenta.md`)
- **Rama:** `feat/back-familia` y `feat/front-familia`

## Qué
Dos personas, cada una con su cuenta, ven y editan el mismo bebé, y lo que cambia una aparece al momento en la otra.

## Decidido (2026-12-23)
- Gratis por ahora. Más adelante se puede limitar al plan de pago con `requireAccount(plan = PREMIUM)`.
- Dos personas como mucho.
- Se invita con un enlace para mandar por donde se quiera. Sirve una vez y caduca a los 7 días; pedir otro anula el anterior.
- Lo que ya tuviera la persona invitada se junta con lo de quien invita. No se puede deshacer y se avisa antes.

## Cómo se juntan los datos
- Artículos, apuntes y citas se suman. Si las dos tenían un sueño sin terminar, queda el de quien invita.
- Las secciones con el mismo nombre se unen, sin repetir líneas; una línea marcada en cualquiera de las dos queda marcada. Las líneas sugeridas que quien invita ya quitó no vuelven.
- Los datos del bebé son los de quien invita, si los tiene.
- Las fotos no se comparten: siguen solo en el dispositivo de cada una.

## Dejar de compartir
- Cualquiera puede irse. Quien empezó el inventario puede además quitar a la otra persona.
- Los datos se quedan con quien sigue; quien se va empieza de cero.

## Datos: contrato de la API
| Ruta | Envía | Responde |
|---|---|---|
| `GET /api/family` | | `200 {members: [{id, username, you, owner}], limit, invitationExpiresAt}` |
| `POST /api/family/invitation` | | `201 {token, expiresAt}` |
| `DELETE /api/family/invitation` | | `204` |
| `POST /api/family/invitation/check` | `{token}` | `200 {invitedBy, babyName, hasData}` |
| `POST /api/family/join` | `{token}` | `200` familia |
| `POST /api/family/leave` | | `204` |
| `DELETE /api/family/members/{id}` | | `204` |
| `POST /api/live/ticket` | | `201 {ticket, url}` |
| WebSocket `/api/live` | el pase, como primer mensaje | `ready` y después un tema por cambio |

- Errores nuevos: `INVITATION_INVALID` (404), `OWN_INVITATION`, `ALREADY_SHARING` y `FAMILY_FULL` (409).
- Temas: `inventory`, `log`, `appointments`, `baby`, `family` (alguien entra o sale) y `moved` (tu cuenta ha cambiado de inventario). Solo dicen qué ha cambiado: los datos se piden por la API de siempre.
- Vercel no reenvía WebSockets: el navegador se conecta directamente a Render (`RENDER_EXTERNAL_URL`) con un pase de un solo uso que dura 30 segundos. En local `url` es `null` y va por el proxy.
- El enlace es `/unirse#<pase>`: lo que va detrás de `#` no llega a ningún servidor ni a sus registros.
- Las conexiones viven en memoria, suficiente para una sola instancia. Al volver a la app se reconecta y se piden los datos otra vez.
- Migración `V7`: `invitations` deja de exigir correo y admite una invitación por inventario.

## Hecho cuando
- Con dos navegadores abiertos, un cambio en uno aparece en el otro sin recargar.
- Alguien ajeno al inventario no recibe nada, ni quien ha dejado de compartir.
- Pruebas del backend, de la web y recorrido completo en verde.

## Fuera de alcance
Cobros, más de dos personas, permisos distintos para cada una, avisos con la app cerrada.
