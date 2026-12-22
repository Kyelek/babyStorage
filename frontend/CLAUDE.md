# Frontend (Angular)

Angular 21 (standalone, signals, sin SSR), @ngrx/signals, PrimeNG 21, Tailwind 3 y Vitest.

## Comandos (en `frontend/`)

- `npm start`: web en http://localhost:4200; `/api` va al backend local (`.\startbbdd` en la raíz)
- `npm test -- --watch=false` y `npm run build`

## Convenciones

- Móvil primero (390 × 844). El lienzo y `docs/design/` son la referencia visual; colores y fuentes en `tailwind.config.js`.
- La API siempre con rutas relativas `/api/...`. La sesión va en cookie `HttpOnly`: no guardes tokens de sesión.
- Partes de pago: `canActivate: [planGuard('PREMIUM')]`. Los guards solo ocultan; protege el backend.
