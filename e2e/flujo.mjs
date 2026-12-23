// El recorrido completo en un navegador real: web, API y base de datos.
// Necesita la API (`gradlew runLocal`, con su salida en API_LOG) y la web (`ng serve`).
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const WEB = process.env.WEB_URL ?? 'http://localhost:4200';
const API_LOG = process.env.API_LOG;
const SHOTS = process.env.SHOTS_DIR ?? 'capturas';
const password = 'clave-de-prueba-123';
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const errors = [];

async function open() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES' });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (e) => errors.push(e.message));
  return page;
}

let page = await open();
const see = (text) => page.getByText(text).first().waitFor();
const gone = (text) => page.getByText(text).first().waitFor({ state: 'detached' });
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const link = (name) => page.getByRole('link', { name });
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const step = (text) => console.log(`✓ ${text}`);
const start = () => page.goto(`${WEB}/inicio`);
const things = () => page.goto(`${WEB}/cosas`);

/** Contesta varias preguntas seguidas. */
async function tap(...answers) {
  for (const answer of answers) await button(answer).click();
}

/** Escribe en el campo de esa pregunta. */
async function write(question, value) {
  await page.getByLabel(question, { exact: true }).fill(value);
}

/** El código del correo número `nth` que ha recibido esa cuenta. */
async function code(email, nth = 1) {
  for (let i = 0; i < 40; i++) {
    const after = readFileSync(API_LOG, 'utf8').split(`Correo para ${email}`)[nth];
    const found = after?.match(/código es (\d{6})/);
    if (found) return found[1];
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No ha salido el código de ${email}`);
}

async function register(username) {
  const email = `${username}@example.com`;
  await page.goto(WEB);
  await tap('No, crear cuenta');
  await write('¿Qué usuario quieres?', username);
  await tap('Seguir');
  await write('¿Cuál es tu correo?', email);
  await tap('Seguir');
  await write('Elige una contraseña', password);
  await tap('Seguir', 'Leerlos antes');
  await see('No sustituye al médico');
  await tap('Sí, volver', 'Sí, acepto', 'No');
  await write('¿Qué código te ha llegado?', await code(email));
  await tap('Confirmar');
}

async function login(username, key) {
  await page.goto(`${WEB}/entrar`);
  await write('¿Cuál es tu usuario?', username);
  await tap('Seguir');
  await write('¿Y tu contraseña?', key);
  await tap('Entrar');
}

/** Los botones que se ven caen en la mitad de abajo y del lado de la mano elegida, y no hay más de cuatro. */
async function reachable(side) {
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('button, a')].filter((e) => !e.closest('[data-arriba]') && e.getClientRects().length).map((e) => {
      const r = e.getBoundingClientRect();
      return { text: e.textContent.trim(), left: r.left, right: r.right, middle: r.top + r.height / 2, bottom: r.bottom };
    }));
  const { width, height } = page.viewportSize();
  for (const box of boxes) {
    const near = side === 'derecha' ? box.left >= 50 && box.right <= width : box.right <= width - 50 && box.left >= 0;
    if (!near || box.middle < height * 0.5 || box.bottom > height) throw new Error(`Fuera del alcance del pulgar: ${JSON.stringify(box)}`);
  }
  if (!boxes.length || boxes.length > 5) throw new Error(`Hay ${boxes.length} botones`);
}

const user = `prueba${Date.now() % 1_000_000}`;
await register(user);
await see('¿Con qué mano usas el móvil?');
await shot('01-mano');
await tap('Izquierda');
await see('¿Ya ha nacido?');
await reachable('izquierda');
await tap('Todavía no', 'Más', 'Ese mes', 'Ese día', 'No lo sé', 'Aún no tiene nombre');
await see('Faltan');
await see('Preparar sus cosas');
await reachable('izquierda');
await shot('02-antes-de-nacer');
step('registro dato a dato, código del correo, mano zurda y bebé en camino');

await link('Más').click();
await tap('Ajustes', 'Mi mano', 'Derecha');
await see('Preparar sus cosas');
await reachable('derecha');
await tap('¡Ya ha nacido!', 'Sí, hoy');
await see('¿Qué apuntamos?');
await see('Todavía no has apuntado nada');
await reachable('derecha');
await shot('03-inicio');
step('cambiar de mano y ¡ya ha nacido!');

// Tomas
await link(/^Toma/).click();
await tap('Biberón', 'Más', 'Más', 'Así está bien', 'Sí, ahora');
await button('Deshacer').waitFor();
await reachable('derecha');
await shot('04-apuntado');
await tap('Listo');
await see('Biberón · 100 ml');
await link(/^Toma/).click();
await tap('Biberón', 'Sí, 100 ml', 'Sí, ahora', 'Deshacer');
await see('¿Qué apuntamos?');
if ((await (await page.request.get(`${WEB}/api/log?kind=FEEDING`)).json()).length !== 1) throw new Error('Deshacer no ha quitado la toma');
await link(/^Toma/).click();
await tap('Pecho', 'Derecho', 'Menos', 'Así está bien', 'No, antes', 'Más', 'Así está bien');
await see('Pecho derecho · 14 min');
await see('Hace 30 min');
await tap('Listo');
step('tomas: nueva, repetir la última en cuatro toques, deshacer, y pecho de hace un rato');

// Volver, con el botón de la app y con el del móvil
await link(/^Pañal/).click();
await tap('Pis');
await see('¿Y caca también?');
await page.goBack();
await see('¿Qué había?');
await tap('Caca', 'Volver', 'Pis', 'Sí, las dos', 'Sí, ahora');
await see('Pañal · Las dos');
await tap('Listo');
await see('¿Qué apuntamos?');
step('pañal, y volver recupera la pregunta anterior');

// Sueño
await link(/^Sueño/).click();
await tap('No, antes', 'No, ya despertó', 'Más', 'Así está bien', 'Sí, ahora');
await see('Sueño · 1 h 15 min');
await tap('Listo');
await link(/^Sueño/).click();
await tap('Sí, ahora', 'Listo');
await see('Durmiendo desde las');
await shot('05-durmiendo');
await link(/^Se despierta/).click();
await tap('Sí, ahora');
await see('Se despertó a las');
await tap('Listo');
await see('Está despierto');
step('sueño ya acabado, dormirse y despertarse');

// Peso y lo apuntado
await link('Más').click();
await tap('Su día a día', 'Apuntar el peso', 'Menos', 'Más o menos así', 'Más', 'Guardar');
await see('Peso · 3,41 kg');
await tap('Listo');
await page.goto(`${WEB}/apuntes`);
await see('Peso · 3,41 kg');
await shot('06-lo-apuntado');
await button(/^Biberón · 100 ml/).click();
await tap('Cambiar este', 'La cantidad', 'Menos', 'Menos', 'Guardar');
await button(/^Biberón · 90 ml/).waitFor();
await button(/^Pecho derecho/).click();
await tap('Cambiar este', 'Borrarlo', 'Sí, borrar');
await gone('Pecho derecho · 14 min');
await tap('Siguiente', 'Cambiar este', 'Volver');
await see('¿Cuál quieres?');
step('peso, y corregir y borrar lo apuntado');

// Citas
await page.goto(`${WEB}/citas`);
await tap('Nueva cita', 'Vacunas', 'Más', 'En esa semana', 'Más', 'Ese día', 'Por la mañana', 'Menos', 'A esa hora');
await see('¿En «Centro de salud»?');
await tap('Sí');
await see('Cita · Vacunas');
await see('09:45');
await tap('Listo');
await page.goto(`${WEB}/citas`);
await tap('Cambiar esta', 'La nota');
await write('¿Qué hay que recordar?', 'Llevar la cartilla');
await tap('Guardar', 'Listo');
await page.goto(`${WEB}/citas`);
await see('Llevar la cartilla');
await see('Centro de salud');
await reachable('derecha');
await shot('07-citas');
await tap('Nueva cita', 'Otra cosa', 'Seguir');
await see('Escribe para qué es');
await write('¿Para qué es la cita?', 'Pediatra');
await tap('Seguir', 'En esa semana', 'Ese día', 'Por la tarde', 'A esa hora', 'En otro sitio');
await write('¿Dónde es?', 'Clínica');
await tap('Guardar', 'Deshacer');
await see('¿Qué hacemos?');
await gone('Pediatra');
step('citas: crear, nota, otro sitio y deshacer');

// Las cosas
await things();
await tap('Añadir algo', 'Sí, ropa', 'Body', 'Sí', 'Más', 'Así está bien', 'Sí');
await write('¿Quién lo regala?', 'Abuela');
await tap('Guardar');
await see('2 ud. · de Abuela');
await tap('Listo', 'Añadir algo', 'No, otra cosa', 'Para dormir', 'Otro nombre');
await write('¿Cómo se llama?', 'Cuna de viaje');
await tap('Seguir', 'No, me falta');
await see('En lo que te falta');
await tap('Listo', 'Ver lo que hay', 'Lo que me falta');
await see('¿Ya tienes «Cuna de viaje»?');
await shot('08-me-falta');
await tap('Sí, ya lo tengo');
await see('¡No te falta nada!');
await tap('Listo', 'Repasar listas', 'Siguiente', 'Siguiente', 'Repasar esta');
await see('Body, de Abuela');
await tap('Sí, dadas');
await see('¡Todas dadas!');
step('añadir cosas, lo que falta y dar las gracias');

await things();
await tap('Ver lo que hay', 'Buscar algo');
await write('¿Qué buscas?', 'bódy');
await tap('Buscar');
await gone('Cuna de viaje');
await tap('Cambiar este', 'Su estado', 'Ya no le vale');
await see('Ya no le vale');
await tap('Listo', 'Ver lo que hay', 'Lo que hay', 'Elegir tipo', 'Menos', 'Ver esto');
await see('Body');
await gone('Cuna de viaje');
step('buscar sin tildes, cambiar el estado y elegir tipo');

// Listas
await things();
await tap('Repasar listas');
await see('0 de 14');
await tap('Repasar esta');
await see('Quedan 14');
await reachable('derecha');
await shot('09-repaso');
await tap('Sí, lista');
await see('Quedan 13');
await tap('No, me falta');
await see('Quedan 12');
await tap('Quitar de la lista');
await see('Quedan 11');
await page.reload();
await tap('Repasar listas');
await see('1 de 13');
await tap('Lista nueva');
await write('¿Cómo se llama la lista?', 'Viaje');
await tap('Crear');
await see('Esta lista está vacía');
await tap('Añadir a la lista');
await write('¿Qué añadimos?', 'Biberón');
await tap('Añadir');
await see('Te falta: Biberón');
await tap('Borrar la lista', 'Sí, borrar');
await see('¿Qué lista?');
await gone('Viaje');
step('repasar una lista de una en una, y crear y borrar una propia');

// La foto: se queda en el navegador y nada de ella sale por la red
const sent = [];
const watch = (request) => sent.push(request);
page.on('request', watch);
const png = await page.screenshot();
const chooseCot = async () => {
  await things();
  await tap('Ver lo que hay', 'Lo que hay');
  await button(/^Cuna de viaje/).click();
};
await chooseCot();
await tap('Cambiar este', 'Otra cosa', 'La foto');
await page.locator('input[type=file]').setInputFiles({ name: 'cuna.png', mimeType: 'image/png', buffer: png });
await page.getByAltText('Foto del artículo').waitFor();
await chooseCot();
await button(/^Cuna de viaje/).locator('img').waitFor();
await shot('10-foto');
page.off('request', watch);
for (const request of sent) {
  const url = new URL(request.url());
  if (url.protocol === 'blob:') continue;
  const body = request.postData() ?? '';
  const type = request.headers()['content-type'] ?? '';
  if (/image|multipart/.test(type) || body.length > 2000) throw new Error(`Se ha enviado algo grande o una imagen: ${url}`);
  if (request.method() !== 'GET' && url.origin !== new URL(WEB).origin) throw new Error(`Envío fuera de la app: ${url}`);
}
await tap('Cambiar este', 'Otra cosa', 'La foto', 'Quitarla');
await see('¿Le ponemos una foto?');
step('foto guardada solo en el dispositivo, sigue tras recargar y se puede quitar');

// Salir y volver: la mano y los datos siguen
await page.goto(`${WEB}/cuenta`);
await see(`Has entrado como ${user}`);
await tap('Salir');
await see('¿Cuál es tu usuario?');
await login(user, password);
await see('¿Qué apuntamos?');
await reachable('derecha');
step('salir y volver a entrar no vuelve a preguntar la mano');

await page.setViewportSize({ width: 360, height: 600 });
await reachable('derecha');
await shot('11-movil-pequeno');
await page.setViewportSize({ width: 390, height: 844 });

const mine = await (await page.request.get(`${WEB}/api/inventory`)).json();
const first = page;
page = await open();
const second = page;
await register(`otra${Date.now() % 1_000_000}`);
await tap('Derecha', 'Sí', 'Ese mes', 'Ese día', 'Niña');
await write('¿Cómo se llama?', 'Lucía');
await tap('Guardar');
await see('Lucía');
const foreign = await page.request.delete(`${WEB}/api/inventory/items/${mine.items[0].id}`);
if (foreign.status() !== 404) throw new Error(`Se ha podido tocar un artículo ajeno: ${foreign.status()}`);
if ((await (await page.request.get(`${WEB}/api/log?kind=WEIGHT`)).json()).length) throw new Error('Se ven los apuntes de otra cuenta');
step('otra cuenta no ve ni puede borrar lo ajeno');

// Compartir, con los dos navegadores abiertos a la vez y sin recargar ninguno
page = first;
await page.goto(`${WEB}/ajustes`);
await tap('Compartir', 'Sí, crear enlace');
const invitation = await page.getByText('/unirse#').innerText();
await shot('12-compartir');
page = second;
await page.goto(invitation.trim());
await see(`${user} te invita`);
await see('no se puede deshacer');
await shot('13-unirse');
await tap('Aceptar y juntar');
await see('¿Qué apuntamos?');
page = first;
await see('Compartes el bebé con');
await start();
await see('¿Qué apuntamos?');
page = second;
await link(/^Toma/).click();
await tap('Biberón', 'No, otra cantidad', 'Menos', 'Así está bien', 'Sí, ahora');
page = first;
await see('Biberón · 85 ml');
step('compartir: la otra persona acepta y lo que apunta aparece al momento');

await page.goto(`${WEB}/familia`);
await button(/^Quitar a/).click();
await tap('Sí, quitar');
await see('¿Invitamos a otra persona?');
page = second;
// Se queda sin bebé: la app lo nota sola y vuelve a pedir sus datos
await see('Háblanos de tu bebé');
if ((await (await page.request.get(`${WEB}/api/inventory`)).json()).items.length) throw new Error('Sigue viendo lo compartido');
await page.goto(invitation.trim());
await see('ya se ha usado');
step('quitar a la otra persona y enlace de un solo uso');

// La contraseña olvidada y el final de la cuenta
page = await open();
await page.goto(`${WEB}/entrar`);
await tap('No me acuerdo');
await write('¿Cuál es tu correo?', `${user}@example.com`);
await tap('Enviar código');
await write('¿Qué código te ha llegado?', '000000');
await tap('Seguir');
await write('Elige una contraseña nueva', 'otra-clave-456');
await tap('Guardar y entrar');
await see('El código no es correcto');
await write('¿Qué código te ha llegado?', await code(`${user}@example.com`, 2));
await tap('Seguir');
await write('Elige una contraseña nueva', 'otra-clave-456');
await tap('Guardar y entrar');
// En este navegador es la primera vez que entra
await tap('Derecha');
await see('¿Qué apuntamos?');
step('contraseña olvidada: código equivocado, código bueno y contraseña nueva');

await page.goto(`${WEB}/opciones`);
await tap('Privacidad');
await see('Las fotos no salen de tu dispositivo');
await tap('Sí, volver', 'Borrar mi cuenta', 'Sí, borrarla');
await write('Escribe tu contraseña para confirmarlo', password);
await tap('Borrar para siempre');
await see('La contraseña no es correcta');
await write('Escribe tu contraseña para confirmarlo', 'otra-clave-456');
await tap('Borrar para siempre');
await see('¿Ya tienes cuenta?');
await shot('14-hola');
await login(user, 'otra-clave-456');
await see('no son correctos');
step('privacidad y borrar la cuenta, con la contraseña correcta');

await browser.close();
if (errors.length) throw new Error(`Errores en la consola:\n${errors.join('\n')}`);
console.log('Recorrido completo correcto');
