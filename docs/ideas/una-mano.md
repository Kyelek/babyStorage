# La app con una sola mano

- **Estado:** aprobada
- **Orden:** 6 (después de `familia-tiempo-real.md`)
- **Rama:** `desarrollo-una-mano`, que convive con `desarrollo`

## Qué
La misma app, con otra apariencia pensada para quien tiene el bebé en el otro brazo. Muy pocos botones: se contesta a una pregunta cada vez. Diseño: https://claude.ai/artifact/PotT8FGpF7NuVeb68mBJnD

## Decidido (2026-12-23)
- El backend no cambia: usa la misma API y las mismas cuentas que `desarrollo`.
- El inicio tiene tres apuntes (pañal, sueño y toma). Todo lo demás está en "Más".
- Los botones salen del borde de la mano elegida. Se pregunta al entrar por primera vez y se cambia en Más, Ajustes, Mi mano.
- La mano se guarda por cuenta y en cada dispositivo (`localStorage`). Para que siguiera a la cuenta a otro móvil haría falta un campo nuevo en el backend.
- Una pregunta nueva no admite toques durante 0,3 segundos, para que un doble toque no la conteste.

## Dónde
| Ruta | Qué |
|---|---|
| `/hola`, `/entrar`, `/registro`, `/recuperar` | acceso, un dato cada vez |
| `/mano`, `/bebe` | se piden la primera vez |
| `/inicio` | cómo va el día y los tres apuntes |
| `/toma`, `/sueno`, `/panal`, `/peso` | apuntar |
| `/mas`, `/dia`, `/ajustes`, `/cuenta`, `/opciones` | menús |
| `/apuntes`, `/citas`, `/cosas`, `/familia` | mirar, corregir y organizar |

## Lo que no está respecto a `desarrollo`
- Notas en tomas, sueño, pañales y peso: las que haya se ven y se conservan, pero no se escriben.
- Meter en una lista un artículo que ya existe.
- Cambiar la categoría de un artículo, o el motivo y el lugar de una cita ya creada.
- En las listas, desmarcar algo ya preparado.
