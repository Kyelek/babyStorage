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
const go = (path) => page.goto(`${WEB}/${path}`);
/** Abre el menú de la bola, elige una sección y espera a que se recoja. */
async function tab(name) {
  await page.getByRole('button', { name: 'Abrir el menú' }).click();
  await page.getByRole('navigation').getByRole('link', { name }).click();
  await page.locator('nav[inert]').waitFor({ state: 'attached' });
}
const radio = (group, name) => page.getByRole('radiogroup', { name: group, exact: true }).getByRole('radio', { name, exact: true }).click();

/** Toca varios botones seguidos. */
async function tap(...names) {
  for (const name of names) await button(name).click();
}

/** Escribe en el campo que se llama así. */
async function write(label, value) {
  await page.getByLabel(label, { exact: true }).fill(value);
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
  await write('Usuario', username);
  await write('Correo', email);
  await write('Contraseña', password);
  await tap('Crear cuenta');
  await see('Tienes que aceptarlos');
  await page.getByRole('checkbox', { name: /Acepto/ }).click();
  await tap('Crear cuenta');
  await write('Código', await code(email));
  await tap('Confirmar');
}

async function login(username, key) {
  await go('entrar');
  await write('Usuario', username);
  await write('Contraseña', key);
  await tap('Entrar');
}

/**
 * Nada se sale por los lados. La bola está a media altura en el borde de la mano, sin tapar ningún
 * botón, y al abrirla caben las ocho secciones (nueve hasta que nace), sin pisarse.
 */
async function fits(side, count = 8) {
  const boxes = (selector) => page.evaluate((selector) => [...document.querySelectorAll(selector)].map((e) => {
    const { left, right, top, bottom } = e.getBoundingClientRect();
    return { left, right, top, bottom };
  }).filter((b) => b.right > b.left), selector);
  const { width, height } = page.viewportSize();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) throw new Error(`La pantalla se sale ${overflow}px`);
  await page.waitForTimeout(300);
  const [ball] = await boxes('.menu-bola');
  if (Math.abs((ball.top + ball.bottom) / 2 - height / 2) > 1 || (side === 'derecha' ? ball.right !== width : ball.left !== 0)) throw new Error(`Bola mal puesta: ${JSON.stringify(ball)}`);
  const [content] = await boxes('app-sheet main');
  if (Math.abs((content.left + content.right) / 2 - width / 2) > 1) throw new Error(`No está centrada: ${JSON.stringify(content)}`);
  for (const box of await boxes('app-sheet button, app-sheet a, app-sheet input')) {
    if (box.right > ball.left && box.left < ball.right) throw new Error(`La bola tapa un botón: ${JSON.stringify(box)}`);
  }
  await page.getByRole('button', { name: 'Abrir el menú' }).click();
  await page.waitForTimeout(600);
  const sections = await boxes('nav a');
  if (sections.length !== count) throw new Error(`Hay ${sections.length} secciones`);
  const center = (b) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
  sections.forEach((b, i) => {
    const size = b.right - b.left;
    if (size < 60 || b.left < 0 || b.right > width || b.top < 0 || b.bottom > height) throw new Error(`Sección fuera de la pantalla: ${JSON.stringify(b)}`);
    for (const other of [...sections.slice(i + 1), { ...ball }]) {
      const [[x, y], [x2, y2]] = [center(b), center(other)];
      if (Math.hypot(x - x2, y - y2) < size) throw new Error(`Secciones que se pisan: ${JSON.stringify([b, other])}`);
    }
  });
  await page.getByRole('button', { name: 'Cerrar el menú' }).click();
  await page.locator('nav[inert]').waitFor({ state: 'attached' });
  await page.waitForTimeout(350);
}

const user = `prueba${Date.now() % 1_000_000}`;
await page.goto(WEB);
await shot('01-registro');
await register(user);
await see('¿Con qué mano usas el móvil?');
await shot('02-mano');
await tap('Izquierda');
await see('Háblanos de tu bebé');
await radio('¿Ha nacido?', 'Aún no');
await tap('Mes: más', 'Día: menos');
await shot('03-bebe');
await tap('Continuar');
await see('¡Ya ha nacido!');
await see('0 de 14 preparadas');
await fits('izquierda', 9);
await tap('Abrir el menú');
await page.waitForTimeout(600);
await shot('04-menu-izquierda');
await tap('Cerrar el menú');
await shot('04-antes-de-nacer');
step('registro, código del correo, mano zurda y bebé en camino');

await tab('Más');
await radio('Mano', 'Derecha');
await page.waitForFunction(() => document.querySelector('.menu-bola').getBoundingClientRect().left > 200);
await fits('derecha', 9);
await shot('05-mas');
// Se cierra también tocando fuera y con Escape
await tap('Abrir el menú');
await page.waitForTimeout(90);
await shot('05-menu-abriendo');
await page.waitForTimeout(500);
await shot('05-menu');
await page.mouse.click(40, 60);
await button('Abrir el menú').click();
await page.keyboard.press('Escape');
await button('Abrir el menú').waitFor();
await see('¿Con qué mano usas el móvil?');

// Contracciones: cuentan al instante y se guardan en el servidor
await tab('Parto');
await see('Cuenta las contracciones');
await shot('05-parto-vacio');
await button(/^Empieza una/).click();
await button(/^Ya ha parado/).waitFor();
await page.waitForTimeout(1200);
await page.reload();
await button(/^Ya ha parado 0:0[1-9]/).click();
// Faltan más de tres semanas: con una basta
await see('Llama a tu hospital');
await shot('05-parto-pronto');
const soon = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
const { dueDate, ...rest } = await (await page.request.get(`${WEB}/api/baby`)).json();
if (!(await page.request.put(`${WEB}/api/baby`, { data: { ...rest, dueDate: soon } })).ok()) throw new Error('No se ha cambiado la fecha');
await fits('derecha', 9);
/** Contracciones de 50 segundos que empezaron hace esos minutos. */
const seed = async (ago) => {
  await page.request.delete(`${WEB}/api/contractions`);
  await page.request.put(`${WEB}/api/contractions/first-birth`, { data: { firstBirth: true } });
  for (const m of ago) {
    const start = Date.now() - m * 60000;
    await page.request.put(`${WEB}/api/contractions/${start}`, { data: { end: start + 50000 } });
  }
  await page.reload();
};
await seed([50, 41, 25, 21, 2]);
await see('Sin un ritmo claro');
await shot('05-parto-sin-ritmo');
await seed([22, 17, 12, 7, 2]);
await see('Puede estar empezando');
await see('máx. 5 min');
await shot('05-parto-empezando');
await seed([62, 57, 52, 47, 42, 37, 32, 27, 22, 17, 12, 7, 2]);
await page.getByRole('alert').getByText('Puede que estés de parto').waitFor();
await see('Las tres a la vez indican parto');
if ((await page.getByText('Se cumple:').count()) !== 3) throw new Error('No se cumplen las tres');
if (await page.getByText('112').count()) throw new Error('Sigue saliendo el 112');
await shot('05-parto-aviso');
await page.setViewportSize({ width: 360, height: 600 });
await page.waitForTimeout(300);
await fits('derecha', 9);
await shot('05-parto-pequeno');
await page.setViewportSize({ width: 390, height: 844 });
await tap('Ver todas (13)');
await button(/^Borrar la de las/).first().click();
await button(/^Sí, borrar la de las/).click();
if ((await button(/^Borrar la de las/).count()) !== 12) throw new Error('No se ha borrado solo una');
await tap('Es el primer parto · Cambiar');
await radio('Primer parto', 'No');
await tap('No es el primer parto · Cambiar');
await radio('Primer parto', 'Sí');
await tap('Empezar de cero', '¿Seguro? Borrarlas todas');
await see('Cuenta las contracciones');
step('contracciones: empezar, recargar a medias, parar, avisos y borrar');

// Sin conexión se sigue contando, y al volver se manda
await page.context().setOffline(true);
await button(/^Empieza una/).click();
await see('Sin conexión');
await page.waitForTimeout(1000);
await button(/^Ya ha parado/).click();
await shot('05-parto-sin-conexion');
await page.context().setOffline(false);
await gone('Sin conexión');
if ((await (await page.request.get(`${WEB}/api/contractions`)).json()).contractions.length !== 1) throw new Error('No ha llegado la de sin conexión');
await tap('Empezar de cero', '¿Seguro? Borrarlas todas');
step('contracciones sin conexión: se cuentan y llegan después');
await tab('Inicio');
await tap('¡Ya ha nacido!', 'Sí, hoy');
await see('Todavía no has apuntado nada');
await fits('derecha');
step('cambiar de mano y ¡ya ha nacido!');

// Tomas
await tab('Tomas');
await see('Todavía no has apuntado ninguna toma');
await button(/^Biberón/).click();
await see('Apuntado. ¿Lo ajustas?');
await tap('Biberón: más', 'Biberón: más', 'Cuándo: antes');
await write('Nota', 'Con hambre');
await shot('06-toma-apuntada');
await tap('Listo');
await see('Con hambre');
await button(/^Cambiar Biberón · 100 ml/).waitFor();
await button(/^Pecho dcho/).click();
await tap('Deshacer');
await gone('Pecho derecho');
await button(/^Pecho dcho/).click();
await tap('Pecho: menos', 'Listo');
await button(/^Cambiar Pecho derecho · 14 min/).waitFor();
await see('Hoy, 2 tomas');
await fits('derecha');
await shot('07-tomas');
await button(/^Cambiar Biberón · 100 ml/).click();
await tap('Biberón: menos', 'Guardar');
await button(/^Cambiar Biberón · 95 ml/).waitFor();
await button(/^Cambiar Pecho derecho/).click();
await tap('Borrar', '¿Seguro? Borrar');
await gone('Pecho derecho · 14 min');
step('tomas: un toque, ajustar, nota, deshacer, corregir y borrar');

// Pañales
await tab('Pañales');
await tap('Las dos', 'Listo');
await see('0 pis, 0 caca, 1 las dos');
await shot('08-panales');

// Sueño
await tab('Sueño');
await tap('Apuntar uno que ya acabó', 'Se despertó: antes', 'Ha dormido: más', 'Guardar');
await see('Sueño · 1 h 5 min');
await tap('Se ha dormido');
await tap('Listo');
await see('Durmiendo desde');
await shot('09-durmiendo');
await tap('Se ha despertado');
await see('Lleva despierto');

// Peso
await tab('Peso');
await tap('Gramos: más', 'Gramos: más', 'Kilos: menos', 'Guardar 3,42 kg');
await tap('Cuándo: antes', 'Listo');
// "Ayer" también se lee mientras se guarda: hay que esperar a que se cierre el apunte
await button('Guardar 3,42 kg').waitFor();
await see('Ayer');
await tap('Kilos: más', 'Guardar 3,52 kg', 'Listo');
await see('+100 g desde el anterior');
await fits('derecha');
await shot('10-peso');
step('pañales, sueño acabado y en marcha, y peso con su gráfica');

// Citas
await tab('Citas');
await see('No tienes ninguna cita pendiente');
await link('+ Nueva cita').click();
await tap('Día: más', 'Hora: más');
await write('Nota', 'Llevar la cartilla');
await shot('11-nueva-cita');
await tap('Guardar');
await see('Llevar la cartilla');
await see('En 8 días');
await see('10:15');
await link('+ Nueva cita').click();
await radio('Para qué es', 'Otra cosa');
await tap('Guardar');
await see('Escribe para qué es');
await write('Para qué es la cita', 'Dentista');
await radio('Dónde', 'Otro sitio');
await write('Dónde es', 'Clínica');
await tap('Semana: más', 'Guardar');
await see('Clínica');
await fits('derecha');
await shot('12-citas');
await link(/Dentista/).click();
await tap('Borrar la cita', '¿Seguro? Borrar la cita');
await gone('Dentista');
await link('Cambiar la próxima').click();
await radio('Para qué es', 'Revisión');
await tap('Guardar');
await see('Revisión, ');
step('citas: crear, cambiar y borrar');

// Inventario
await tab('Inventario');
await see('Todavía no hay nada');
await link('+ Añadir algo').click();
await tap('Guardar');
await see('Elige qué es');
await radio('Qué es', 'Body');
await tap('Cantidad: más', 'Talla, regalo, listas y notas');
await write('Talla o edad', '0-3 meses');
await write('Quién lo regaló', 'Abuela');
await shot('13-anadir');
await tap('Guardar');
await see('2 ud. · 0-3 meses');
await link(/Me falta/).click();
await see('¡No te falta nada!');
await link('+ Añadir algo').click();
await radio('Tipo', 'Sueño');
await write('Nombre', 'Cuna de viaje');
await tap('Guardar');
await see('Cuna de viaje');
await shot('14-me-falta');
await tap('Ya lo tengo: Cuna de viaje');
await tap('Lo tengo: Cuna de viaje');
await tap('Ya lo tengo: Cuna de viaje');
await see('0 cosas');
await tab('Inventario');
await link(/^Regalos/).click();
await tap('Gracias: Body');
await button('Dadas: Body').waitFor();
await shot('15-regalos');
await tab('Inventario');
await see('Todo agradecido');
await fits('derecha');
await shot('16-inventario');
await link('Buscar en tus cosas').click();
await write('Buscar en tus cosas', 'bódy');
await gone('Cuna de viaje');
await link(/Body/).click();
await radio('Estado', 'Ya no le vale');
await tap('Guardar');
await page.waitForURL(/\/inventario\/todo/);
await tab('Inventario');
await link(/^Ya no le vale/).click();
await see('De Abuela');
await go('inventario/todo');
await radio('Tipo', 'Ropa');
await gone('Cuna de viaje');
await shot('17-todo');
step('inventario: añadir, lo que falta, regalos, buscar, tipos y lo que ya no le vale');

// Listas
await tab('Inventario');
await link(/^Hospital/).click();
await see('0 de 14 preparadas');
const entries = page.locator('button[aria-pressed]');
// Con el servidor lento, dos toques seguidos cuentan los dos
await page.route('**/api/inventory**', async (route) => {
  await new Promise((r) => setTimeout(r, 400));
  await route.continue();
});
await entries.nth(0).click();
await entries.nth(1).click();
await see('2 de 14 preparadas');
await fits('derecha');
await shot('18-lista');
await entries.nth(1).click();
await see('1 de 14 preparadas');
await tap('Cambiar la lista');
await button(/^Me falta: /).nth(1).click();
await button(/^Quitar /).nth(2).click();
await see('de 13 preparadas');
await shot('19-cambiar-lista');
await page.reload();
await see('de 13 preparadas');
await tab('Inventario');
await tap('+ Lista nueva');
await write('Nombre de la lista', 'Viaje');
await tap('Crear la lista');
await see('Esta lista está vacía');
await tap('+ Añadir a la lista');
await write('Añadir a la lista', 'Biberón');
await tap('Añadir');
await see('0 de 1 preparadas');
await tap('Cerrar', 'Cambiar la lista', 'Borrar la lista', '¿Seguro? Borrar la lista');
await see('Últimas cosas');
await gone(/^Viaje$/);
step('listas: marcar, desmarcar, me falta, quitar, y crear y borrar una propia');

// La foto: se queda en el navegador y nada de ella sale por la red
const sent = [];
const watch = (request) => sent.push(request);
page.on('request', watch);
const png = await page.screenshot();
const openCot = async () => {
  await go('inventario/todo');
  await link(/Cuna de viaje/).click();
};
await openCot();
// Nada más abrir, con el inventario poniéndose al día por detrás
await page.locator('input[type=file]').setInputFiles({ name: 'cuna.png', mimeType: 'image/png', buffer: png });
await page.getByAltText('Foto del artículo').waitFor();
await tap('Guardar');
await page.waitForURL(/\/inventario\/todo/);
await page.reload();
await link(/Cuna de viaje/).locator('img').waitFor();
await shot('20-foto');
page.off('request', watch);
for (const request of sent) {
  const url = new URL(request.url());
  if (url.protocol === 'blob:') continue;
  const body = request.postData() ?? '';
  const type = request.headers()['content-type'] ?? '';
  if (/image|multipart/.test(type) || body.length > 2000) throw new Error(`Se ha enviado algo grande o una imagen: ${url}`);
  if (request.method() !== 'GET' && url.origin !== new URL(WEB).origin) throw new Error(`Envío fuera de la app: ${url}`);
}
await openCot();
await tap('Quitar la foto', 'Guardar');
await page.waitForURL(/\/inventario\/todo/);
await openCot();
await see('+ Foto');
await page.unrouteAll({ behavior: 'ignoreErrors' });
step('foto guardada solo en el dispositivo, sigue tras recargar y se puede quitar');

// El inicio, con de todo
await tab('Inicio');
await button(/^Repetir la toma/).click();
await button('Deshacer la toma').waitFor();
await fits('derecha');
await shot('21-inicio');
await page.waitForTimeout(800);
await tap('Deshacer la toma');
await button(/^Repetir la toma/).waitFor();
if ((await (await page.request.get(`${WEB}/api/log?kind=FEEDING`)).json()).length !== 1) throw new Error('Deshacer no ha quitado la toma');
await page.setViewportSize({ width: 360, height: 600 });
await fits('derecha');
await shot('22-inicio-pequeno');
for (const path of ['tomas', 'inventario', 'inventario/articulo/nuevo', 'citas/nueva', 'mas']) {
  await go(path);
  await button('Abrir el menú').waitFor();
  await page.waitForTimeout(400);
  await fits('derecha');
  if (path === 'mas') {
    await tap('Abrir el menú');
    await page.waitForTimeout(600);
  }
  await shot(`22-pequeno-${path.replaceAll('/', '-')}`);
}
await tap('Cerrar el menú');
await page.setViewportSize({ width: 390, height: 844 });
step('repetir la toma desde el inicio, y pantallas pequeñas');

// Salir y volver: la mano y los datos siguen
await go('mas');
await see(user);
await tap('Salir');
await tap('Entrar');
await see('Escribe tu usuario');
await shot('23-entrar');
await login(user, password);
await see('Lo último');
await fits('derecha');
step('salir y volver a entrar no vuelve a preguntar la mano');

const mine = await (await page.request.get(`${WEB}/api/inventory`)).json();
const first = page;
page = await open();
const second = page;
await register(`otra${Date.now() % 1_000_000}`);
await tap('Derecha');
await write('Nombre', 'Lucía');
await radio('¿Ha nacido?', 'Ya ha nacido');
await radio('Sexo', 'Niña');
await tap('Continuar');
await see('Lucía');
const foreign = await page.request.delete(`${WEB}/api/inventory/items/${mine.items[0].id}`);
if (foreign.status() !== 404) throw new Error(`Se ha podido tocar un artículo ajeno: ${foreign.status()}`);
if ((await (await page.request.get(`${WEB}/api/log?kind=WEIGHT`)).json()).length) throw new Error('Se ven los apuntes de otra cuenta');
step('otra cuenta no ve ni puede borrar lo ajeno');

// Compartir, con los dos navegadores abiertos a la vez y sin recargar ninguno
page = first;
await tab('Más');
await link(/^Compartir/).click();
await see('De momento solo tú');
await tap('Invitar a otra persona');
const invitation = await page.getByText('/unirse#').innerText();
await shot('24-compartir');
page = second;
await page.goto(invitation.trim());
await see(`${user} te invita`);
await see('no se puede deshacer');
await shot('25-unirse');
await tap('Aceptar y juntar');
await see('Lo último');
page = first;
await see('Sois dos');
await go('inicio');
await see('Lo último');
page = second;
await tab('Tomas');
await button(/^Biberón/).click();
await tap('Biberón: menos', 'Listo');
page = first;
await see('Biberón · 90 ml');
step('compartir: la otra persona acepta y lo que apunta aparece al momento');

// Una la empieza y la otra la para. El bebé ya ha nacido, así que se entra por la dirección
await go('parto');
page = second;
await go('parto');
await button(/^Empieza una/).click();
page = first;
await button(/^Ya ha parado/).waitFor();
await page.waitForTimeout(2200);
await button(/^Ya ha parado/).click();
page = second;
await button(/^Empieza una/).waitFor();
await see('Sigue contando');
await shot('25-parto-compartido');
page = first;
step('compartir: una persona empieza la contracción y la otra la para');


await go('familia');
await button(/^Quitar a/).click();
await tap('Sí, quitar');
await button('Invitar a otra persona').waitFor();
page = second;
// Se queda sin bebé: la app lo nota sola y vuelve a pedir sus datos
await see('Háblanos de tu bebé');
if ((await (await page.request.get(`${WEB}/api/inventory`)).json()).items.length) throw new Error('Sigue viendo lo compartido');
await page.goto(invitation.trim());
await see('ya se ha usado');
step('quitar a la otra persona y enlace de un solo uso');

// La contraseña olvidada y el final de la cuenta
page = await open();
await go('entrar');
await link('La he olvidado').click();
await write('Correo', `${user}@example.com`);
await tap('Enviar código');
await write('Código', '000000');
await write('Contraseña nueva', 'otra-clave-456');
await tap('Guardar y entrar');
await see('El código no es correcto');
await write('Código', await code(`${user}@example.com`, 2));
await tap('Guardar y entrar');
// En este navegador es la primera vez que entra
await tap('Derecha');
await see('Lo último');
step('contraseña olvidada: código equivocado, código bueno y contraseña nueva');

await tab('Más');
await link('Privacidad').click();
await see('Las fotos no salen de tu dispositivo');
await link('Volver').click();
await link('Borrar mi cuenta').click();
await write('Tu contraseña, para confirmarlo', password);
await tap('Borrar para siempre');
await see('La contraseña no es correcta');
await shot('26-borrar-cuenta');
await write('Tu contraseña, para confirmarlo', 'otra-clave-456');
await tap('Borrar para siempre');
await button('Crear cuenta').waitFor();
await login(user, 'otra-clave-456');
await see('no son correctos');
step('privacidad y borrar la cuenta, con la contraseña correcta');

await browser.close();
if (errors.length) throw new Error(`Errores en la consola:\n${errors.join('\n')}`);
console.log('Recorrido completo correcto');
