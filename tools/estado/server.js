// Panel de estado del proyecto: lee Git y docs/ideas, sirve el grafo y escribe ESTADO.md. Sin dependencias.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const PORT = Number(process.env.ESTADO_PORT) || 4300;
// De la más estable a la menos estable.
const BRANCHES = ['master', 'desarrollo', 'pruebas'];

function git(...args) {
  try {
    return execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16e6, windowsHide: true,
    }).replace(/\n$/, '');
  } catch {
    return '';
  }
}
const lines = (text) => (text ? text.split('\n') : []);
const exists = (ref) => git('rev-parse', '--verify', '--quiet', ref) !== '';
const count = (range) => Number(git('rev-list', '--count', range)) || 0;
const commits = (...args) =>
  lines(git('log', '--format=%h%x09%ad%x09%s', '--date=format:%Y-%m-%d %H:%M', ...args)).map((line) => {
    const [hash, date, subject] = line.split('\t');
    return { hash, date, subject };
  });

function branchInfo(name, lower) {
  if (!exists(name)) return { name, missing: true };
  const files = lines(git('ls-tree', '-r', '--name-only', name));
  const areas = {};
  for (const file of files) {
    const area = file.includes('/') ? file.split('/')[0] + '/' : '(raíz)';
    (areas[area] ||= []).push(file);
  }
  // Los argumentos van sin shell, así que la expresión llega tal cual a git grep.
  const routes = lines(git('grep', '-h', '-E', '^[[:space:]]*(route|get|post|put|patch|delete|webSocket)\\("', name, '--', 'backend/src/main'))
    .map((l) => l.trim().replace(/\s*\{.*$/, ''));
  const hasRemote = exists('origin/' + name);
  return {
    name,
    last: commits('-1', name)[0],
    total: count(name),
    unpushed: hasRemote ? count(`origin/${name}..${name}`) : null,
    unpulled: hasRemote ? count(`${name}..origin/${name}`) : null,
    extra: lower && exists(lower) ? commits(`${lower}..${name}`) : [],
    areas,
    migrations: files.filter((f) => f.includes('db/migration/')).map((f) => path.basename(f)),
    routes,
  };
}

function readIdeas() {
  const found = new Map();
  const add = (file, text) => {
    const id = path.basename(file, '.md');
    if (found.has(id)) return;
    const field = (name) => (text.match(new RegExp(`\\*\\*${name}:\\*\\*\\s*(.+)`)) || [])[1]?.replace(/`/g, '').trim() || '';
    const section = (name) => (text.split(new RegExp(`^## ${name}\\s*$`, 'm'))[1] || '').split(/^## /m)[0].trim();
    found.set(id, {
      id,
      title: (text.match(/^# (.+)$/m) || [])[1]?.trim() || id,
      status: field('Estado') || 'borrador',
      order: field('Orden'),
      branch: field('Rama').split(/\s/)[0],
      what: section('Qué'),
      checks: lines(section('Hecho cuando')).map((l) => l.replace(/^- /, '').replace(/`/g, '')),
    });
  };
  // Primero lo que hay en disco; después, ideas que solo existan en otra rama.
  const dir = path.join(ROOT, 'docs', 'ideas');
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) add(f, fs.readFileSync(path.join(dir, f), 'utf8'));
  }
  for (const ref of lines(git('for-each-ref', '--format=%(refname:short)', 'refs/heads'))) {
    for (const f of lines(git('ls-tree', '-r', '--name-only', ref, '--', 'docs/ideas'))) {
      if (f.endsWith('.md')) add(f, git('show', `${ref}:${f}`));
    }
  }
  return [...found.values()];
}

// La fase sale de los commits con la línea "Tarea: <idea>": la rama más estable que los contiene todos.
function readTasks() {
  const reached = Object.fromEntries(BRANCHES.map((b) => [b, new Set(exists(b) ? lines(git('rev-list', b)) : [])]));
  const byTask = {};
  const log = git('log', '--branches', '--format=%H%x09%(trailers:key=Tarea,valueonly,separator=%x2C)');
  for (const line of lines(log)) {
    const [hash, names] = line.split('\t');
    for (const name of (names || '').split(',').map((n) => n.trim()).filter(Boolean)) (byTask[name] ||= []).push(hash);
  }
  return readIdeas()
    .map((idea) => {
      const own = byTask[idea.id] || [];
      const inAll = (branch) => own.every((h) => reached[branch].has(h));
      let stage;
      if (own.length === 0) stage = idea.status === 'aprobada' ? 'pendiente' : 'borrador';
      else if (inAll('master')) stage = 'master';
      else if (inAll('desarrollo')) stage = 'desarrollo';
      else if (inAll('pruebas')) stage = 'pruebas';
      else stage = 'curso';
      return { ...idea, stage, commits: own.length };
    })
    .sort((a, b) => a.order.localeCompare(b.order, 'es', { numeric: true }) || a.id.localeCompare(b.id));
}

function collect() {
  return {
    current: git('rev-parse', '--abbrev-ref', 'HEAD'),
    changes: lines(git('status', '--porcelain')),
    branches: BRANCHES.map((name, i) => branchInfo(name, BRANCHES[i - 1])),
    others: lines(git('for-each-ref', '--format=%(refname:short)', 'refs/heads'))
      .filter((n) => !BRANCHES.includes(n))
      .map((name) => ({ name, pending: count(`pruebas..${name}`), last: commits('-1', name)[0] })),
    tasks: readTasks(),
    graph: lines(git('log', '--branches', '--remotes', '--topo-order', '-80', '--format=%h%x09%p%x09%D%x09%s')).map((line) => {
      const [hash, parents, refs, subject] = line.split('\t');
      return { hash, parents: parents ? parents.split(' ') : [], refs: refs ? refs.split(', ').filter((r) => !r.endsWith('/HEAD')) : [], subject };
    }),
  };
}

const STAGES = { borrador: 'Borrador', pendiente: 'Aprobada, sin empezar', curso: 'En curso', pruebas: 'En pruebas', desarrollo: 'En desarrollo', master: 'En producción' };

function markdown(data) {
  const out = ['# Estado del proyecto', '', '> Generado por `tools/estado`. No lo edites a mano.', '', '## Tareas', '', '| Tarea | Fase | Rama | Commits |', '|---|---|---|---|'];
  for (const t of data.tasks) out.push(`| ${t.title} | ${STAGES[t.stage]} | ${t.branch || '-'} | ${t.commits} |`);
  for (const b of data.branches) {
    out.push('', `## Rama ${b.name}`, '');
    if (b.missing) { out.push('No existe.'); continue; }
    out.push(`Último cambio: ${b.last.date}, \`${b.last.hash}\` ${b.last.subject} (${b.total} commits).`);
    if (b.unpushed) out.push('', `**Sin subir a GitHub:** ${b.unpushed} commits.`);
    if (b.extra.length) out.push('', '### Por delante de la rama anterior', '', ...b.extra.map((c) => `- \`${c.hash}\` ${c.subject}`));
    if (b.migrations.length) out.push('', '### Migraciones', '', ...b.migrations.map((m) => `- ${m}`));
    if (b.routes.length) out.push('', '### Rutas declaradas en el backend', '', ...b.routes.map((r) => `- \`${r}\``));
    out.push('', '### Archivos');
    for (const [area, files] of Object.entries(b.areas)) out.push('', `**${area}**`, '', ...files.map((f) => `- ${f}`));
  }
  return out.join('\n') + '\n';
}

function writeReport(data) {
  const file = path.join(ROOT, 'ESTADO.md');
  const text = markdown(data);
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) fs.writeFileSync(file, text);
}

const ping = (url) =>
  fetch(url, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);

async function health() {
  const [api, db, web] = await Promise.all([
    ping('http://localhost:8080/health'), ping('http://localhost:8080/health/db'), ping('http://localhost:4200'),
  ]);
  return { api, db, web, hasFrontend: fs.existsSync(path.join(ROOT, 'frontend', 'package.json')) };
}

if (process.argv.includes('--once')) {
  writeReport(collect());
} else {
  http
    .createServer(async (req, res) => {
      // Solo se atiende a este ordenador.
      if (!/^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host || '')) return res.writeHead(403).end();
      try {
        if (req.url === '/datos') {
          const data = collect();
          writeReport(data);
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          return res.end(JSON.stringify({ ...data, health: await health() }));
        }
        if (req.url === '/') {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          return res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
        }
        res.writeHead(404).end();
      } catch (error) {
        console.error(error);
        res.writeHead(500).end();
      }
    })
    .listen(PORT, '127.0.0.1', () => console.log(`Estado del proyecto en http://localhost:${PORT}`));
}
