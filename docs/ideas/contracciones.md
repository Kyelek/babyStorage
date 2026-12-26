# Contador de contracciones

- **Estado:** aprobada
- **Orden:** 7
- **Rama:** `desarrollo-una-mano` (solo esa apariencia)

## Qué
La sección "Parto": un botón para marcar cuándo empieza y cuándo para cada contracción. Lo que manda es la frecuencia: enseña cada cuánto vienen (de principio a principio), en qué tramo está (más de 10 min, de 5 a 10, 5 o menos), cuánto duran y cuánto llevan así, y avisa cuando toca llamar o ir al hospital.

## Cuándo avisa
| Aviso | Regla | Fuente |
|---|---|---|
| Puede que estés de parto | cada 5 min durante 1 hora, primer parto | [Cartilla de la embarazada, Junta de Andalucía](https://juntadeandalucia.es/export/drupaljda/PDF_Cartilla_embarazada_2020.pdf) (dice 1 o 2 horas) |
| Puede que estés de parto | cada 10 min durante 1 hora, si no es el primero o no se sabe | La misma |
| Puede estar empezando | ya vienen a esa frecuencia, pero aún no llevan una hora | Paso previo nuestro a las dos de arriba |
| Llama ya | cualquier contracción antes de la semana 37 | [SERGAS](https://vida-saudable.sergas.gal/cartafol/Embarazo-motivos-para-asistir-hospital?pdf=1) |
| Llama ya | una de más de 2 min, o 6 en 10 min | [NHS](https://www.nhs.uk/best-start-in-life/pregnancy/preparing-for-labour-and-birth/signs-of-going-into-labour/) |

Las señales para llamar sin contar (bolsa rota, sangre, menos movimientos, fiebre, dolor de cabeza fuerte, ganas de empujar) están siempre a la vista.

## Decidido
- [Osakidetza](https://www.euskadi.eus/gobierno-vasco/-/parto/) coincide: cada 5 min en el primer parto (dice que se pueden esperar unas 2 horas) y cada 10 min durante 1 hora en los siguientes. Avisamos con 1 hora en los dos casos, para no llegar tarde.
- Se quitó apuntar si era suave, media o fuerte (2026-12-26): no cambiaba ningún aviso.
- Ante la duda, avisa antes. Nunca dice que no se está de parto.
- La duración se enseña, pero no hace falta que llegue a 60 segundos para avisar: la cartilla andaluza no lo pide y otras fuentes van de 30 a 60.
- Margen propio, no de las fuentes: un 10 % en la media, y se perdona haber olvidado apuntar una.
- "Van cogiendo ritmo" y "Sin un ritmo claro" son una orientación nuestra: el ritmo es la diferencia que más se repite con las de Braxton Hicks.
- Se guardan en el dispositivo (`localStorage`, por cuenta). Funciona sin cobertura y con el servidor dormido, a cambio de que la otra persona no las ve.
- La sección sale en el menú hasta que se marca que ha nacido.
- Falta que lo revise una matrona antes de publicarlo para más gente.
