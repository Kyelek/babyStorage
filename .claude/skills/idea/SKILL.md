---
name: idea
description: Convierte una idea en un prompt optimizado y la muestra en el prototipo (móvil y PC) antes de programarla.
argument-hint: la idea, con tus palabras
disable-model-invocation: true
---

Idea: $ARGUMENTS

No programes nada en `frontend/` ni en `backend/`.

1. Si falta una decisión que cambie el resultado, pregunta (máximo 3 preguntas, en lenguaje sencillo).
2. Escribe `docs/ideas/<nombre-corto>.md` con:
   - **Estado:** borrador
   - **Rama:** la rama `feat/...` o `fix/...` en la que se programará
   - **Qué:** lo que se quiere, en una o dos frases.
   - **Dónde:** pantalla o carpeta.
   - **Cómo:** comportamiento en móvil (390 × 844) y en PC, reutilizando lo que ya exista.
   - **Hecho cuando:** comprobaciones concretas.
   - **Fuera de alcance:** lo que no se toca.
   - **Datos:** campos o cambios de API que necesita, si los hay.
3. Refleja la idea en el lienzo de diseño https://claude.ai/artifact/4FygFGgh1Khe2qDoReQYVi (móvil y PC). Cambia solo la pantalla afectada.
4. Di cómo verlo y espera. Ajusta idea y prototipo hasta que el usuario lo apruebe; entonces pon **Estado:** aprobada.
