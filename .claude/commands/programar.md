---
description: Programar una idea ya aprobada
argument-hint: nombre de la idea (docs/ideas/)
disable-model-invocation: true
---

Programa la idea `docs/ideas/$ARGUMENTS.md`.

1. Si su estado no es **aprobada**, para y dilo.
2. Sigue el flujo de Git de `CLAUDE.md`. El lienzo https://claude.ai/artifact/4FygFGgh1Khe2qDoReQYVi es la referencia visual.
   Trabaja en la rama que indique la idea y termina cada commit con la línea `Tarea: $ARGUMENTS`.
3. Si necesita API, define primero el contrato. Si `frontend/` aún no existe, dilo y propón crear la base antes.
