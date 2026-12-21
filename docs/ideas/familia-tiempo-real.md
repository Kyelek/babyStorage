# Plan compartido e inventario en tiempo real

- **Estado:** borrador
- **Orden:** 3 de 3 (necesita el inventario, que aún no tiene idea escrita)
- **Rama:** `feat/back-familia-tiempo-real`

## Qué
Quien paga añade a otra persona a su plan, las dos ven el mismo inventario y los cambios aparecen al momento.

## Dónde
Pantalla Familia, `backend/` y `frontend/`.

## Cómo
- Invitación por correo, reutilizando `inventory_members` e `invitations`.
- La persona invitada disfruta del plan de quien la invita mientras siga dentro.
- WebSockets: el servidor avisa de cada alta, cambio o borrado a quienes comparten el inventario.
- Vercel no reenvía WebSockets: el navegador se conectará directamente a Render con un pase de un solo uso.
- Al reconectar (Render gratuito se duerme) se vuelve a pedir el inventario completo.

## Hecho cuando
- Con dos navegadores abiertos, un cambio en uno aparece en el otro sin recargar.
- Alguien ajeno al inventario no recibe nada.

## Fuera de alcance
Cobros.

## Por decidir
Cuántas personas puede añadir un plan.
