# Contador de contracciones

- **Estado:** aprobada
- **Orden:** 7
- **Rama:** la pantalla en `desarrollo-una-mano` (solo esa apariencia); el servidor en las dos

## Qué
La sección "Parto": un botón para marcar cuándo empieza y cuándo para cada contracción. Lo que importa son tres cosas, a la vista con lo que falta para cada una: **cada cuánto vienen** (de principio a principio), **cuánto duran** y **cuánto llevan así**. Debajo, un dibujo de la última hora: las barras están separadas como vinieron y son más altas cuanto más duraron.

La cuenta es una por inventario: las dos personas ven las mismas al momento, y una puede parar la que empezó la otra.

## Las tres señales
| Señal | Se cumple con | Fuentes |
|---|---|---|
| Ritmo | cada 5 min o menos en el primer parto; cada 10 o menos si no es el primero o no se sabe | [Junta de Andalucía](https://juntadeandalucia.es/export/drupaljda/PDF_Cartilla_embarazada_2020.pdf), [Osakidetza](https://www.euskadi.eus/gobierno-vasco/-/parto/), OHSU |
| Duración | 45 s o más de media | Kaiser Permanente (al menos 45 a 60 s); la regla 5-1-1 dice alrededor de 1 min; el Manual MSD, 30 s |
| Tiempo | una hora seguida a ese ritmo | la regla 5-1-1 y las de arriba |

Las medias son de la última hora; tras un parón de más de 22 min, solo de las de después, si ya son tres.

## Cuándo avisa
| Aviso | Regla | Fuente |
|---|---|---|
| Puede que estés de parto | cada 5 min durante 1 hora, primer parto | [Cartilla de la embarazada, Junta de Andalucía](https://juntadeandalucia.es/export/drupaljda/PDF_Cartilla_embarazada_2020.pdf) (dice 1 o 2 horas) |
| Puede que estés de parto | cada 10 min durante 1 hora, si no es el primero o no se sabe | La misma |
| Puede estar empezando | ya vienen a esa frecuencia, pero aún no llevan una hora | Paso previo nuestro a las dos de arriba |
| Llama a tu hospital | cualquier contracción antes de la semana 37 | [SERGAS](https://vida-saudable.sergas.gal/cartafol/Embarazo-motivos-para-asistir-hospital?pdf=1) |
| Llama a tu hospital | una de más de 2 min, o 6 en 10 min | [NHS](https://www.nhs.uk/best-start-in-life/pregnancy/preparing-for-labour-and-birth/signs-of-going-into-labour/) |

Lo que hay que consultar aparte del ritmo (bolsa rota, sangre, menos movimientos, fiebre, dolor de cabeza fuerte, ganas de empujar) está en una línea al final, en el mismo tono que el resto.

## Decidido
- [Osakidetza](https://www.euskadi.eus/gobierno-vasco/-/parto/) coincide: cada 5 min en el primer parto (dice que se pueden esperar unas 2 horas) y cada 10 min durante 1 hora en los siguientes. Avisamos con 1 hora en los dos casos, para no llegar tarde.
- Se quitó apuntar si era suave, media o fuerte (2026-12-26): no cambiaba ningún aviso.
- Ante la duda, avisa antes. Nunca dice que no se está de parto.
- La duración es una de las tres señales, pero no retrasa el aviso: si llevan una hora a su ritmo se avisa aunque sean cortas, porque la cartilla andaluza no pide duración y las fuentes no coinciden (de 30 a 60 s).
- Sin alarmas (2026-12-26): fuera el 112, el "llama ya" y el fondo oscuro del aviso. El aviso es el mismo recuadro, en rosa.
- Margen propio, no de las fuentes: un 10 % en la media, y se perdona haber olvidado apuntar una.
- "Van cogiendo ritmo" y "Sin un ritmo claro" son una orientación nuestra: el ritmo es la diferencia que más se repite con las de Braxton Hicks.
- Se comparten (2026-12-26). Lo que se toca cuenta al instante y se guarda en el dispositivo hasta que el servidor lo confirma, así que sigue funcionando sin cobertura y con el servidor dormido.
- Si las dos personas marcan el principio con menos de 30 s de diferencia, es la misma. Si las dos marcan el final, vale el primero.
- Al juntar dos inventarios se queda una sola cuenta, la de quien invita si tiene: mezclar dos del mismo parto estropearía los intervalos.
- La sección sale en el menú hasta que se marca que ha nacido.
- Falta que lo revise una matrona antes de publicarlo para más gente.

## API
Todas devuelven la cuenta entera, `{ firstBirth, contractions: [{ start, end }] }`, con las horas en milisegundos. Repetir una petición no cambia nada. Avisan en directo con `contractions`.

| Ruta | Qué hace |
|---|---|
| `GET /api/contractions` | La cuenta (las 300 últimas) |
| `PUT /api/contractions/{start}` con `{ end }` | Empieza una, o dice cuándo paró |
| `DELETE /api/contractions/{start}` | Borra una |
| `DELETE /api/contractions` | Empezar de cero |
| `PUT /api/contractions/first-birth` con `{ firstBirth }` | Si es el primer parto |
