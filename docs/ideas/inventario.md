# Inventario por secciones

- **Estado:** aprobada
- **Orden:** 4 (después de `inicio-bebe.md`)
- **Rama:** `feat/back-inventario` y `feat/front-inventario`

## Qué
El inventario del bebé, organizado por secciones.

## Dónde
`backend/` (dominio `inventory/`) y `frontend/` (`/inventario`). Lienzo: "Inventario · Secciones", "Sección · Bolsa del hospital", "Lo que me falta" y "Nuevo artículo".

## Cómo
- Portada: buscador, secciones con contadores, "+ Nueva sección", "Últimos añadidos" y "Añadir".
- **Todo**, **Lo que me falta**, **Regalos** y **Ya no le vale** se calculan a partir de los artículos: no hay que meter nada en ellas a mano.
- **Bolsa del hospital** y **Llegada a casa** nacen con una lista sugerida. Cada línea se marca como preparada, se quita o se añade otra.
- Una línea sugerida no es un artículo hasta que se marca "Me falta" (así "Lo que me falta" no se llena de cosas que nadie ha pedido).
- Un artículo puede estar en varias secciones. Las secciones propias se pueden borrar (los artículos se quedan).
- "Ya no le vale" es el estado `STORED`.

## Datos (migración `V5`)
- `items`: estado nuevo `MISSING` y columna `thanked`.
- `sections` (`HOSPITAL`, `HOME`, `CUSTOM`) y `section_entries` (un artículo o un nombre suelto, grupo y marca de preparado).

## Contrato de la API
Todas piden sesión y solo ven el inventario propio.

| Ruta | Envía | Responde |
|---|---|---|
| `GET /api/inventory` | | `200 {items, sections, photos}` |
| `GET /api/inventory/items?q=&category=` | | `200` artículos |
| `POST /api/inventory/items` | artículo | `201` artículo |
| `PUT /api/inventory/items/{id}` | artículo | `200` artículo |
| `DELETE /api/inventory/items/{id}` | | `204` |
| `POST /api/inventory/sections` | `{name}` | `201` sección |
| `DELETE /api/inventory/sections/{id}` | | `204` (solo propias) |
| `POST /api/inventory/sections/{id}/entries` | `{name, group}` | `201` sección |
| `PUT /api/inventory/sections/{id}/entries/{entry}` | `{ready}` | `200` sección |
| `POST /api/inventory/sections/{id}/entries/{entry}/missing` | | `201` artículo |
| `DELETE /api/inventory/sections/{id}/entries/{entry}` | | `204` |
| `POST /api/inventory/photo-signature` | | `200` firma, `503 PHOTOS_UNAVAILABLE` |

- Artículo: `{id, name, category, size, quantity, giftedBy, thanked, status, notes, photoUrl, sectionIds}`.
- Sección: `{id, kind, name, entries: [{id, itemId, name, group, ready}]}`; `group`: `BABY`, `MOM`, `PAPERS` o `null`.
- Errores: `INVALID_DATA` (400), `NOT_FOUND` (404), `SECTION_EXISTS` (409), `PHOTOS_UNAVAILABLE` (503).
- Fotos: el navegador sube a Cloudinary con la firma. Variables `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`; sin ellas no se ofrece la foto.

## Hecho cuando
- `gradlew check`, `npm test` y `npm run build` en verde.
- El recorrido completo (web, API y base de datos) pasa en el CI.

## Fuera de alcance
Familia en tiempo real, tomas, sueño, pañales, peso y citas.

## Decisiones donde el diseño no decía nada
- "Todo" lleva buscador y filtro por categoría; la portada busca en todo el inventario.
- "Regalos" son los artículos con "Quién lo regaló" que no están en "Me falta". Ahí se marcan las gracias.
- "Ya lo tengo" deja el artículo como "Nuevo".
- El borrado se confirma pulsando dos veces. Las líneas sugeridas se quitan sin confirmar.
- El estado "En uso" se conserva.
