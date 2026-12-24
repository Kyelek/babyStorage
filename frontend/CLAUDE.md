# Frontend (Angular)

Angular 21 (standalone, signals, sin SSR), @ngrx/signals, Tailwind 3 y Vitest.

## Comandos (en `frontend/`)

- `npm start`: web en http://localhost:4200; `/api` va al backend local (`.\startbbdd` en la raíz)
- `npm test -- --watch=false` y `npm run build`

## Convenciones

- Todas las pantallas son preguntas: `ask/ask.ts` las pinta, `ask/question.ts` dice qué puede llevar cada una y `ask/flow.ts` guarda el camino y el paso atrás.
- Tres respuestas como mucho. La última es la más probable (queda junto al pulgar); lo que borra lleva `danger` y nunca va destacado.
- Lo que se guarda se puede deshacer desde la pantalla siguiente.
- Móvil primero (390 × 844). El lienzo y `docs/design/` son la referencia visual; colores y fuentes en `tailwind.config.js`.
- La API siempre con rutas relativas `/api/...`. La sesión va en cookie `HttpOnly`: no guardes tokens de sesión.
- Partes de pago: `canActivate: [planGuard('PREMIUM')]`. Los guards solo ocultan; protege el backend.
