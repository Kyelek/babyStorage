# Frontend (Angular)

Angular 21 (standalone, signals, sin SSR), @ngrx/signals, Tailwind 3 y Vitest.

## Comandos (en `frontend/`)

- `npm start`: web en http://localhost:4200; `/api` va al backend local (`.\startbbdd` en la raíz)
- `npm test -- --watch=false` y `npm run build`

## Convenciones

- Cada sección es una hoja: `ui/sheet.ts` pinta el título, el centro (`<ng-content>`) y las opciones de abajo (`<div opciones class="contents">`). El menú es el abanico de `ui/section-menu.ts`, que vive en `app.ts`, fuera de las pantallas. Las pantallas sin sesión usan `ui/welcome.ts`.
- El centro es para leer; lo que se toca a menudo va abajo y del lado de la mano (`core/hand.ts`). El botón principal es el último. Lo que borra va en rojo, nunca destacado, y pide confirmación.
- Valores que se ajustan: `ui/stepper.ts`. Elegir entre varias opciones: `ui/choice.ts`. Clases comunes (`principal`, `secundario`, `tarjeta`, `marco`…) en `styles.css`.
- Una toma, un pañal o un sueño se apuntan con un toque y después se ajustan o se deshacen.
- Móvil primero (390 × 844). El lienzo y `docs/design/` son la referencia visual; colores y fuentes en `tailwind.config.js`.
- La API siempre con rutas relativas `/api/...`. La sesión va en cookie `HttpOnly`: no guardes tokens de sesión.
- Partes de pago: `canActivate: [planGuard('PREMIUM')]`. Los guards solo ocultan; protege el backend.
