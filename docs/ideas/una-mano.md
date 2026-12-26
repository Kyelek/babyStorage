# La app con una sola mano

- **Estado:** aprobada
- **Orden:** 6 (después de `familia-tiempo-real.md`)
- **Rama:** `desarrollo-una-mano`, que convive con `desarrollo`

## Qué
La misma app, con otra apariencia pensada para quien tiene el bebé en el otro brazo: una cartilla con separadores. Diseño: https://claude.ai/artifact/PotT8FGpF7NuVeb68mBJnD, página "Cartilla con separadores".

La primera versión hacía una pregunta por pantalla (hasta el commit 178be45). Se descartó el 2026-12-24: el centro quedaba vacío y costaba encontrar las opciones.

## Decidido
- El backend no cambia: usa la misma API y las mismas cuentas que `desarrollo`.
- Las secciones están en un menú recogido (2026-12-25): una bola en el borde de la mano elegida, a media altura. Al tocarla se abre un abanico con dos arcos (2026-12-26, como el tablero "Abanico" del lienzo): en el de dentro, inicio, pañales, tomas y sueño. Hasta que nace hay una más, "Parto".
- El contenido va centrado, con el mismo margen a los dos lados.
- El centro enseña lo que ha pasado. Las opciones están abajo, todas a la vista.
- Tomas, sueño y pañales se apuntan con un toque y después se ajustan o se deshacen.
- La mano se pregunta al entrar por primera vez y se cambia en "Más". Se guarda por cuenta y en cada dispositivo (`localStorage`); para que siguiera a la cuenta a otro móvil haría falta un campo nuevo en el backend.
- En las listas, lo que falta por preparar sale primero, y al marcar nada se mueve de sitio.

## Dónde
| Ruta | Qué |
|---|---|
| `/registro`, `/entrar`, `/recuperar` | acceso |
| `/mano`, `/bebe` | se piden la primera vez |
| `/inicio` | el día, lo último, avisos y repetir la toma |
| `/tomas`, `/sueno`, `/panales`, `/peso` | apuntar, ver y corregir |
| `/citas` | citas del médico |
| `/parto` | contador de contracciones (`contracciones.md`) |
| `/inventario` | todo, listas, lo que falta, regalos y lo que ya no le vale |
| `/mas`, `/familia`, `/borrar-cuenta` | cuenta, compartir y mano |
