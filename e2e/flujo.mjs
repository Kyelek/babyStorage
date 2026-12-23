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
const button = (name) => page.getByRole('button', { name });
const link = (name) => page.getByRole('link', { name });
const field = (name) => page.getByLabel(name, { exact: true });
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const step = (text) => console.log(`✓ ${text}`);
const home = () => page.goto(`${WEB}/inventario`);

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
  await page.goto(`${WEB}/registro`);
  await field('Usuario / Nombre').fill(username);
  await field('Email').fill(email);
  await field('Contraseña').fill(password);
  await page.getByText('Acepto los términos').click();
  await button('Crear cuenta').click();
  await field('Código').fill(await code(email));
  await button('Confirmar').click();
  await button('Continuar').waitFor();
  const due = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  await field('Fecha prevista de parto').fill(due);
  await button('Continuar').click();
  await link('Inventario').waitFor();
}

async function newItem(name, { status, giftedBy, section } = {}) {
  await home();
  await link('+ Añadir').click();
  await field('Nombre').fill(name);
  if (status) await page.getByRole('radio', { name: status }).click();
  if (giftedBy) await page.getByLabel(/Quién lo/).fill(giftedBy);
  if (section) await button(section).click();
  await button('Guardar').click();
  await link(new RegExp(name)).waitFor();
}

const user = `prueba${Date.now() % 1_000_000}`;
await register(user);
step('registro, confirmación por correo y datos del bebé');

await link('Inventario').click();
await link(/Bolsa del hospital 0 de 14/).waitFor();
await link(/Llegada a casa 0 de 11/).waitFor();
await see('Todavía no hay nada');
step('el inicio abre el inventario con sus dos listas sugeridas');

await newItem('Body de algodón', { giftedBy: 'Abuela', section: 'Bolsa del hospital' });
await newItem('Cuna de viaje', { status: 'Me falta' });
await link(/Todo 2 cosas/).waitFor();
await link(/Lo que me falta 1 cosa/).waitFor();
await link(/Bolsa del hospital 0 de 15/).waitFor();
await link(/Regalos 1 · 1 sin dar las gracias/).waitFor();
await shot('1-secciones');
step('alta de artículos y contadores');

await field('Buscar en todo el inventario').fill('algodon');
await link(/Body de algodón/).waitFor();
await gone('Cuna de viaje');
step('búsqueda sin tildes');

await home();
await link(/Lo que me falta/).click();
await see('Cuna de viaje');
await shot('2-me-falta');
await button('Ya lo tengo').click();
await see('¡No te falta nada!');
step('«Ya lo tengo» vacía la lista de lo que falta');

await home();
await link(/Regalos/).click();
await button('Dar las gracias').click();
await button('✓ Gracias dadas').waitFor();
step('gracias dadas');

await home();
await link(/Bolsa del hospital/).click();
await button(/^Pijamas/).click();
await see('1 de 15 preparadas');
await button(/^Mamá/).click();
await field('Añadir a la lista').fill('Zapatillas');
await button('Añadir').click();
await button(/^Zapatillas/).waitFor();
await button('Me falta: Neceser').click();
await button('Me falta: Neceser').waitFor({ state: 'detached' });
await button('Quitar Zapatillas').click();
await button(/^Zapatillas/).waitFor({ state: 'detached' });
await shot('3-bolsa-hospital');
await page.reload();
await see('1 de 15 preparadas');
step('lista del hospital: marcar, ampliar, «me falta», recortar y sigue tras recargar');

await home();
await button('+ Nueva sección').click();
await field('Nombre de la sección').fill('Biberones');
await button('Crear').click();
await link(/Biberones/).click();
await link('+ Artículo nuevo en esta sección').click();
await field('Nombre').fill('Biberón');
await shot('4-nuevo-articulo');
await button('Guardar').click();
await link(/Biberones 0 de 1/).click();
await button('Borrar sección').click();
await button('Confirmar: borrar la sección').click();
await link(/Todo 4 cosas/).waitFor();
await gone('Biberones');
step('sección propia: crear, usar y borrar sin perder el artículo');

await link(/Body de algodón/).click();
await page.getByRole('radio', { name: 'Ya no le vale' }).click();
await button('Uno más').click();
await button('Guardar').click();
await link(/Ya no le vale 1 cosa/).click();
await see('2 ud.');
await link(/Body de algodón/).click();
await button('Borrar').click();
await button('Confirmar borrado').click();
await link(/Todo 3 cosas/).waitFor();
step('editar y borrar con confirmación');

// La foto: se queda en el navegador y nada de ella sale por la red
const sent = [];
const watch = (request) => sent.push(request);
page.on('request', watch);
const png = await page.screenshot();
await home();
await link(/Cuna de viaje/).click();
await page.locator('input[type=file]').setInputFiles({ name: 'cuna.png', mimeType: 'image/png', buffer: png });
await page.getByAltText('Foto del artículo').waitFor();
await button('Guardar').click();
await link(/Cuna de viaje/).locator('img').waitFor();
await page.reload();
await link(/Cuna de viaje/).locator('img').waitFor();
await shot('6-foto');
page.off('request', watch);
for (const request of sent) {
  const url = new URL(request.url());
  if (url.protocol === 'blob:') continue;
  const body = request.postData() ?? '';
  const type = request.headers()['content-type'] ?? '';
  if (/image|multipart/.test(type) || body.length > 2000) throw new Error(`Se ha enviado algo grande o una imagen: ${url}`);
  if (request.method() !== 'GET' && url.origin !== new URL(WEB).origin) throw new Error(`Envío fuera de la app: ${url}`);
}
await link(/Cuna de viaje/).click();
await button('Quitar foto').click();
await button('Guardar').click();
await link(/Cuna de viaje/).waitFor();
if (await link(/Cuna de viaje/).locator('img').count()) throw new Error('La foto quitada sigue ahí');
step('foto guardada solo en el dispositivo, sigue tras recargar y se puede quitar');

await page.setViewportSize({ width: 1280, height: 800 });
await shot('5-pc');
await page.setViewportSize({ width: 390, height: 844 });

await page.goto(`${WEB}/inicio`);
await button('Menú').click();
await link('Inventario').click();
await link(/Todo 3 cosas/).waitFor();
await page.goto(`${WEB}/inicio`);
await button('Menú').click();
await button('Salir').click();
await field('Usuario / Nombre').fill(user);
await field('Contraseña').fill(password);
await button('Entrar').click();
await link('Inventario').click();
await link(/Todo 3 cosas/).waitFor();
step('inventario, salir, volver a entrar y los datos siguen');

// Lo que falta del inicio: diario y citas
const start = () => page.goto(`${WEB}/inicio`);
await start();
await see('Todavía no has apuntado nada');
await link('Tomas').click();
await page.getByRole('radio', { name: 'Biberón' }).click();
await field('Cantidad en ml').fill('120');
await button('Guardar').click();
await button(/Cambiar Biberón · 120 ml/).click();
await field('Cantidad en ml').fill('90');
await button('Guardar').click();
await button(/Cambiar Biberón · 90 ml/).waitFor();
await shot('7-tomas');
await start();
await link('Pañales').click();
await page.getByRole('radio', { name: 'Las dos' }).click();
await button('Guardar').click();
await button(/Pañal · Las dos/).waitFor();
await start();
await link('Peso').click();
await button('Guardar').click();
await see('Escribe el peso en kilos');
await field('Peso en kilos').fill('3,45');
await button('Guardar').click();
await button(/3,45 kg/).waitFor();
await start();
await link('Sueño').click();
await button('Se ha dormido ahora').click();
await see('Durmiendo desde las');
await shot('8-sueno');
await start();
await see('Durmiendo desde las');
await see('Biberón · 90 ml');
await shot('9-inicio');
await link('Sueño').click();
await button('Se ha despertado').click();
await button('Se ha dormido ahora').waitFor();
await button(/Sueño · 0 min/).click();
await button('Borrar').click();
await button('Confirmar borrado').click();
await see('Todavía no has apuntado ningún sueño');
step('tomas, pañales, peso y sueño: apuntar, cambiar y borrar; el inicio lo enseña');

await start();
await link('Citas del médico').click();
await field('Para qué es').fill('Vacunas');
await field('Cuándo').fill(`${new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10)}T09:30`);
await field('Dónde').fill('Centro de salud');
await button('Guardar').click();
await see('Próximas');
await shot('10-citas');
await button('Cambiar Vacunas').click();
await field('Cuándo').fill('2026-01-10T09:30');
await button('Guardar').click();
await see('Pasadas');
step('citas: crear y mover');

const mine = await (await page.request.get(`${WEB}/api/inventory`)).json();
const first = page;
page = await open();
const second = page;
await register(`otra${Date.now() % 1_000_000}`);
await home();
await link(/Todo 0 cosas/).waitFor();
const foreign = await page.request.delete(`${WEB}/api/inventory/items/${mine.items[0].id}`);
if (foreign.status() !== 404) throw new Error(`Se ha podido tocar un artículo ajeno: ${foreign.status()}`);
const records = await (await page.request.get(`${WEB}/api/log?kind=WEIGHT`)).json();
if (records.length) throw new Error('Se ven los apuntes de otra cuenta');
step('otra cuenta no ve ni puede borrar lo ajeno');

// Compartir, con los dos navegadores abiertos a la vez y sin recargar ninguno
page = first;
await start();
await button('Menú').click();
await link('Compartir con otra persona').click();
await see('De momento solo estás tú');
await button('Crear enlace de invitación').click();
const invitation = await page.getByText('/unirse#').innerText();
await shot('14-compartir');
page = second;
await page.goto(invitation.trim());
await see(`${user} te invita`);
await see('no se puede deshacer');
await shot('15-unirse');
await button('Aceptar y juntar').click();
await see('Biberón · 90 ml');
page = first;
await see('Compartís el bebé');
await shot('16-compartiendo');
await start();
await see('Biberón · 90 ml');
page = second;
await link('Tomas').click();
await page.getByRole('radio', { name: 'Biberón' }).click();
await field('Cantidad en ml').fill('55');
await button('Guardar').click();
page = first;
await see('Biberón · 55 ml');
step('compartir: la otra persona acepta y lo que apunta aparece al momento');

await home();
await link(/Todo 3 cosas/).waitFor();
page = second;
await newItem('Hamaca');
page = first;
await link(/Todo 4 cosas/).waitFor();
await start();
await button('Menú').click();
await link('Compartir con otra persona').click();
await see('Compartís el bebé');
await button('Quitar').click();
await button('Confirmar: quitar').click();
await see('De momento solo estás tú');
page = second;
// Se queda sin bebé: la app lo nota sola y vuelve a pedir sus datos
await see('Háblanos de tu bebé');
if ((await (await page.request.get(`${WEB}/api/inventory`)).json()).items.length) throw new Error('Sigue viendo lo compartido');
await page.goto(invitation.trim());
await see('ya se ha usado');
step('inventario en directo, quitar a la otra persona y enlace de un solo uso');

// La contraseña olvidada y el final de la cuenta
page = await open();
await page.goto(`${WEB}/entrar`);
await link('He olvidado mi usuario o mi contraseña').click();
await field('Email').fill(`${user}@example.com`);
await button('Enviar código').click();
await field('Contraseña nueva').fill('otra-clave-456');
await field('Código').fill(await code(`${user}@example.com`, 2));
await button('Cambiar contraseña').click();
await button('Menú').click();
await see(`Hola, ${user}`);
await shot('11-menu');
step('contraseña olvidada: código por correo y contraseña nueva');

await link('Privacidad').click();
await see('Las fotos no salen de tu dispositivo');
await link('Volver').click();
await button('Menú').click();
await link('Borrar mi cuenta').click();
await page.getByLabel('Escribe tu contraseña para confirmarlo').fill(password);
await button('Borrar para siempre').click();
await see('La contraseña no es correcta');
await page.getByLabel('Escribe tu contraseña para confirmarlo').fill('otra-clave-456');
await shot('12-borrar');
await button('Borrar para siempre').click();
await button('Crear cuenta').waitFor();
await shot('13-registro');
await link('Ya tengo cuenta').click();
await field('Usuario / Nombre').fill(user);
await field('Contraseña').fill('otra-clave-456');
await button('Entrar').click();
await see('no son correctos');
step('privacidad y borrar la cuenta, con la contraseña correcta');

await browser.close();
if (errors.length) throw new Error(`Errores en la consola:\n${errors.join('\n')}`);
console.log('Recorrido completo correcto');
