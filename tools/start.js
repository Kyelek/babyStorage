// `npm start`: base de datos (Docker), API y web en una sola consola. Ctrl+C lo para todo. Sin dependencias.
// Opciones: --con-correo envía los correos con Brevo; --sin-web arranca solo base de datos y API.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BACKEND = path.join(ROOT, 'backend');
const FRONTEND = path.join(ROOT, 'frontend');
const DATA = path.join(BACKEND, '.local-db');
const windows = process.platform === 'win32';

/** La variable de la terminal o, en Windows, la del usuario aunque la terminal sea anterior. */
function setting(name) {
  if (windows) {
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Environment', '/v', name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const value = out.match(/REG_\w+\s+(.*)/)?.[1].trim();
      if (value) return value;
    } catch {
      // No está definida para el usuario
    }
  }
  return process.env[name];
}

const listening = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: 'localhost' });
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });

/** En Windows, el PATH actual del sistema: una terminal abierta antes de instalar Docker no lo ve. */
function refreshPath() {
  if (!windows) return;
  const read = (key) => {
    try {
      const out = execFileSync('reg', ['query', key, '/v', 'Path'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return (out.match(/REG_\w+\s+(.*)/)?.[1] || '').trim();
    } catch {
      return '';
    }
  };
  const expand = (text) => text.replace(/%([^%]+)%/g, (all, name) => process.env[name] ?? all);
  const fresh = [read('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment'), read('HKCU\\Environment')]
    .map(expand).join(';');
  const parts = [...new Set([...fresh.split(';'), ...(process.env.Path || '').split(';')].filter(Boolean))];
  process.env.Path = parts.join(';');
}

/** 'listo', 'apagado' (instalado sin arrancar) o 'falta'. */
function docker() {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore', timeout: 30000 });
    return 'listo';
  } catch (error) {
    return error.code === 'ENOENT' ? 'falta' : 'apagado';
  }
}

const compose = (...args) => execFileSync('docker', ['compose', ...args], { cwd: ROOT, stdio: 'inherit' });

/** PostgreSQL embebido puede quedarse abierto al parar la API. */
function stopEmbedded() {
  if (!fs.existsSync(path.join(DATA, 'postmaster.pid'))) return;
  const base = path.join(os.tmpdir(), 'embedded-pg');
  const pgCtl = (fs.existsSync(base) ? fs.readdirSync(base) : [])
    .map((dir) => path.join(base, dir, 'bin', windows ? 'pg_ctl.exe' : 'pg_ctl'))
    .find((file) => fs.existsSync(file));
  if (!pgCtl) return;
  try {
    execFileSync(pgCtl, ['stop', '-D', DATA, '-m', 'fast'], { stdio: 'ignore' });
  } catch {
    // Ya estaba parado
  }
}

const children = [];
let startedBackend = false;
let startedContainer = false;
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    try {
      // En Windows hay que cerrar también los procesos que cada uno ha abierto
      if (windows) execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      else child.kill('SIGINT');
    } catch {
      // Ya había terminado
    }
  }
  if (startedContainer) {
    try {
      // Se para, no se borra: los datos siguen ahí
      compose('stop', 'db');
    } catch {
      // Docker ya no responde
    }
  } else if (startedBackend) stopEmbedded();
  process.exit(code);
}

/** Arranca un proceso y antepone su nombre a cada línea. */
function run(name, command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) {
    let rest = '';
    stream.setEncoding('utf8').on('data', (text) => {
      const lines = (rest + text).split(/\r?\n/);
      rest = lines.pop();
      for (const line of lines) console.log(`[${name}] ${line}`);
    });
  }
  child.on('error', (error) => { console.error(`[${name}] ${error.message}`); stop(1); });
  child.on('exit', (code) => { if (!stopping) { console.error(`[${name}] se ha parado (código ${code})`); stop(1); } });
  children.push(child);
}

async function main() {
  process.on('SIGINT', () => stop());
  process.on('SIGTERM', () => stop());
  process.on('SIGBREAK', () => stop());

  refreshPath();
  const env = { ...process.env };
  for (const name of ['JAVA_HOME', 'BREVO_API_KEY', 'BREVO_SENDER_EMAIL']) {
    const value = setting(name);
    if (value) env[name] = value;
  }
  // Sin Brevo, los códigos de registro salen en esta consola
  if (!process.argv.includes('--con-correo')) delete env.BREVO_API_KEY;

  if (await listening(8080)) {
    console.log('La API ya estaba en marcha en http://localhost:8080: se usa esa.');
  } else {
    // Restos de una base embebida que se quedó abierta
    stopEmbedded();
    const state = docker();
    if (state === 'apagado') throw new Error('Docker está instalado pero apagado: abre Docker Desktop y repite.');
    if (state === 'listo') {
      startedContainer = true;
      compose('up', '-d', '--wait', 'db');
      env.LOCAL_DATABASE_URL = 'jdbc:postgresql://localhost:5433/postgres';
    } else {
      console.log('AVISO: Docker no está instalado. Se usa la base de datos embebida (backend/.local-db).\n');
    }
    const java = env.JAVA_HOME ? path.join(env.JAVA_HOME, 'bin', 'java') : 'java';
    startedBackend = true;
    run('api', java, ['-jar', path.join('gradle', 'wrapper', 'gradle-wrapper.jar'), 'runLocal', '--console=plain'], BACKEND, env);
  }

  if (process.argv.includes('--sin-web')) {
    // Solo base de datos y API
  } else if (await listening(4200)) {
    console.log('La web ya estaba en marcha en http://localhost:4200: se usa esa.');
  } else {
    if (!fs.existsSync(path.join(FRONTEND, 'node_modules'))) {
      console.log('Instalando las dependencias de la web (solo la primera vez)…');
      execFileSync(windows ? 'npm.cmd' : 'npm', ['install'], { cwd: FRONTEND, stdio: 'inherit', shell: windows });
    }
    run('web', process.execPath, [path.join('node_modules', '@angular', 'cli', 'bin', 'ng.js'), 'serve'], FRONTEND, env);
  }

  if (!children.length) return;
  console.log('\nWeb: http://localhost:4200 · API: http://localhost:8080 · Base de datos: localhost:5433');
  console.log('Ctrl+C para pararlo todo.\n');
}

main().catch((error) => { console.error(error.message); stop(1); });
