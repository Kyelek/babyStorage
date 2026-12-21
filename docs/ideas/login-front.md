# Registro e inicio de sesión (frontend)

- **Estado:** aprobada
- **Orden:** 2 de 3 (necesita `registro-backend.md`)
- **Rama:** `feat/front-login`

## Qué
Crear la base de la aplicación Angular y las pantallas de registro, código de confirmación e inicio de sesión de "Mi bebé y yo".

## Dónde
Solo `frontend/`. Rama `feat/front-login`, desde `desarrollo`.

## Cómo
- Base: Angular 21 (componentes standalone y signals), @ngrx/signals, PrimeNG 21, Tailwind 3, Vitest y Prettier. Sin SSR, para poder envolverla después con Capacitor.
- Referencia visual: el lienzo https://claude.ai/artifact/4FygFGgh1Khe2qDoReQYVi y `docs/design/referencia-registro.jpeg`. Colores y tipografías (Baloo 2, Nunito) como variables del tema.
- La imagen del bebé se recorta de la referencia y se guarda en `frontend/`.
- `/registro` (pantalla inicial): usuario, correo, contraseña, casilla de términos (obligatoria), casilla "Quiero recibir noticias por correo" (opcional y sin marcar), botón "Crear cuenta" y enlace "Ya tengo cuenta".
- `/registro/codigo`: código de 6 cifras, "Confirmar" y volver al registro para pedir otro.
- `/entrar`: usuario, contraseña, "Entrar" y enlace "No tengo cuenta".
- `/inicio` (protegida): saludo con el nombre y botón "Salir". Será el inventario más adelante.
- Móvil (390 × 844): una columna, sin desplazamiento horizontal. PC: la tarjeta centrada con el mismo ancho.
- Errores en español junto al campo. Botón desactivado mientras envía. Aviso si el servidor tarda en despertar (Render gratuito).
- El servicio de sesión expone `role` y `plan`, y hay un guard reutilizable para futuras partes premium. El frontend solo oculta: quien protege es el backend.
- La API se llama en `/api`: proxy a `localhost:8080` en local y rewrite a Render en `vercel.json`.

## Datos
El contrato de la API está en `registro-backend.md`. No se guarda ningún token en `localStorage`; la sesión va en cookie.

## Hecho cuando
- `npm test` y `npm run build` pasan.
- Con el backend local se completa registro, código, inicio, salir y entrar, en ancho móvil y de PC.
- Sin sesión, `/inicio` lleva a `/entrar`.
- Los campos se usan con teclado y tienen etiqueta accesible.

## Fuera de alcance
Inventario, familia, pagos, recuperar contraseña, texto legal de los términos, `backend/`.
