#!/usr/bin/env node
'use strict';
/* Control Fiscal R34 · servidor local para usar la app en Windows (y en cualquier ordenador con Node).
   - Sirve www/ en http://localhost:8765/ y admin/ en /admin/ (importador masivo de compras). Solo escucha en este ordenador.
   - Si faltan los paquetes que genera la compilación (acceso de Google, contactos, PDF.js) los construye con npm.
   - Con --open abre Edge (o Chrome) en una ventana de aplicación, sin barras del navegador.
   No guarda ni envía datos: la app habla directamente con tu Google Drive y Google Sheets, igual que en el móvil. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_PORT = 8765;
const APP_ID = 'control-fiscal-windows';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json'
};

/* ---------- Argumentos ---------- */
function parseArgs(argv) {
  const out = { port: Number(process.env.CF_PORT) || DEFAULT_PORT, open: false, build: true, rebuild: false, help: false, error: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--open') out.open = true;
    else if (a === '--no-build') out.build = false;
    else if (a === '--rebuild') out.rebuild = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--port') { out.port = Number(argv[++i]); }
    else if (/^--port=/.test(a)) out.port = Number(a.slice(7));
    else out.error = 'Opción desconocida: ' + a;
  }
  if (!Number.isInteger(out.port) || out.port < 1024 || out.port > 65535) out.error = out.error || 'El puerto debe ser un número entre 1024 y 65535.';
  return out;
}

/* ---------- Rutas: solo se sirve lo que hay dentro de www/ y admin/ ---------- */
function resolvePath(root, rawUrlPath) {
  let decoded;
  try { decoded = decodeURIComponent(String(rawUrlPath || '/')); } catch (_) { return null; }
  if (decoded.includes('\0') || decoded.includes('\\') || !decoded.startsWith('/')) return null;
  const parts = decoded.split('/').filter(Boolean);
  // Ningún segmento puede subir de carpeta ni ser un fichero oculto o de dependencias.
  if (parts.some(p => p === '..' || p === '.' || p.startsWith('.') || p.toLowerCase() === 'node_modules')) return null;
  let base = path.join(root, 'www'), rest = parts;
  if (parts[0] === 'admin') { base = path.join(root, 'admin'); rest = parts.slice(1); }
  let file = path.join(base, ...rest);
  if (!file.startsWith(base + path.sep) && file !== base) return null;
  try {
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
    // Un enlace simbólico no puede sacar un fichero de la carpeta servida.
    const real = fs.realpathSync(file), realBase = fs.realpathSync(base);
    if (!real.startsWith(realBase + path.sep)) return null;
  } catch (_) { return null; }
  return file;
}

function hostAllowed(hostHeader, port) {
  const host = String(hostHeader || '').toLowerCase();
  return [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`].includes(host);
}

function version(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version || ''; } catch (_) { return ''; }
}

function createServer(options) {
  const root = options.root || ROOT;
  const getPort = () => options.getPort ? options.getPort() : options.port;
  return http.createServer((req, res) => {
    const send = (status, body, type = 'text/plain; charset=utf-8', extra = {}) => {
      if (status >= 400 && options.log && !/favicon\.ico/.test(String(req.url))) options.log(status + ' ' + String(req.url).slice(0, 120));
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    if (!hostAllowed(req.headers.host, getPort())) return send(403, 'Dirección no permitida.');
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'Método no permitido.', 'text/plain; charset=utf-8', { Allow: 'GET, HEAD' });
    if (String(req.url || '').length > 2048) return send(414, 'Dirección demasiado larga.');
    let pathname;
    try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (_) { return send(400, 'Dirección no válida.'); }
    if (pathname === '/admin') return send(301, '', 'text/plain; charset=utf-8', { Location: '/admin/' });
    if (pathname === '/__cf') return send(200, JSON.stringify({ app: APP_ID, version: version(root), port: getPort() }), 'application/json; charset=utf-8');
    const file = resolvePath(root, pathname);
    if (!file) return send(404, 'No encontrado.');
    let stat;
    try { stat = fs.statSync(file); } catch (_) { return send(404, 'No encontrado.'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
}

/* Escucha solo en este ordenador (IPv4 y, si existe, IPv6): nunca en la red local. */
async function listen(options) {
  const state = { port: options.port };
  const primary = createServer({ ...options, getPort: () => state.port });
  await new Promise((resolve, reject) => {
    primary.once('error', reject);
    primary.listen(options.port, '127.0.0.1', () => { primary.removeListener('error', reject); resolve(); });
  });
  primary.on('error', () => { /* un fallo suelto de una conexión no debe parar el servidor */ });
  state.port = primary.address().port;
  const servers = [primary];
  // «localhost» puede resolverse a ::1: se atiende también, si el sistema tiene IPv6.
  const secondary = createServer({ ...options, getPort: () => state.port });
  await new Promise(resolve => {
    secondary.once('error', () => resolve()); // sin IPv6 o puerto ocupado en ::1: basta con IPv4
    secondary.listen(state.port, '::1', () => { secondary.on('error', () => {}); servers.push(secondary); resolve(); });
  });
  const close = () => Promise.all(servers.map(server => new Promise(done => {
    server.close(() => done());
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  })));
  return { servers, port: state.port, close };
}

/* ---------- Construcción de los paquetes que no están en el repositorio ---------- */
const BUILDS = [
  { script: 'build:google', outputs: ['www/google-login.bundle.js'], inputs: ['google-login-entry.js', 'package-lock.json'] },
  { script: 'build:contacts', outputs: ['www/contacts.bundle.js'], inputs: ['contacts-entry.js', 'package-lock.json'] },
  { script: 'build:codes', outputs: ['www/cf-codes.bundle.js'], inputs: ['codes-entry.js', 'package-lock.json'] },
  { script: 'build:pdf', outputs: ['www/vendor/pdf.min.mjs', 'www/vendor/pdf.worker.min.mjs'], inputs: ['package-lock.json'] }
];
function mtime(root, rel) { try { return fs.statSync(path.join(root, rel)).mtimeMs; } catch (_) { return 0; } }
function neededBuilds(root, force) {
  return BUILDS.filter(b => {
    if (force) return true;
    if (b.outputs.some(o => !mtime(root, o))) return true;
    const oldest = Math.min(...b.outputs.map(o => mtime(root, o)));
    return b.inputs.some(i => mtime(root, i) > oldest);
  });
}
function dependenciesInstalled(root) {
  if (!['esbuild', '@capgo/capacitor-social-login', 'pdfjs-dist', 'jspdf', 'bwip-js', '@zxing/library'].every(n => fs.existsSync(path.join(root, 'node_modules', n)))) return false;
  // npm anota lo instalado en node_modules/.package-lock.json: si el package-lock.json es más nuevo, hay que volver a instalar.
  const installed = mtime(root, 'node_modules/.package-lock.json'), wanted = mtime(root, 'package-lock.json');
  return !installed || !wanted || installed + 2000 >= wanted;
}
function npm(root, args, runner) {
  const result = runner('npm ' + args.join(' '), { cwd: root, stdio: 'inherit', shell: true });
  if (result.error || result.status !== 0) throw Error('Ha fallado «npm ' + args.join(' ') + '». Revisa el mensaje anterior.');
}
function prepare(root, opts, runner, log) {
  if (!dependenciesInstalled(root)) {
    log('Instalando dependencias (solo la primera vez; puede tardar unos minutos)…');
    npm(root, [fs.existsSync(path.join(root, 'package-lock.json')) ? 'ci' : 'install', '--no-audit', '--no-fund'], runner);
  }
  const todo = opts.build ? neededBuilds(root, opts.rebuild) : [];
  for (const build of todo) { log('Preparando ' + build.outputs[0].replace(/^www\//, '') + '…'); npm(root, ['run', build.script, '--silent'], runner); }
  const missing = BUILDS.flatMap(b => b.outputs).filter(o => !mtime(root, o));
  if (missing.length) throw Error('Faltan ficheros generados: ' + missing.join(', ') + '. Ejecuta de nuevo sin --no-build.');
  return todo.length;
}

/* ---------- Abrir la ventana de la aplicación ---------- */
function browserCandidates(env) {
  const pf = env.ProgramFiles || 'C:\\Program Files', pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', local = env.LOCALAPPDATA || '';
  const list = [
    [pf86, 'Microsoft\\Edge\\Application\\msedge.exe'], [pf, 'Microsoft\\Edge\\Application\\msedge.exe'], [local, 'Microsoft\\Edge\\Application\\msedge.exe'],
    [pf, 'Google\\Chrome\\Application\\chrome.exe'], [pf86, 'Google\\Chrome\\Application\\chrome.exe'], [local, 'Google\\Chrome\\Application\\chrome.exe']
  ];
  return list.filter(([base]) => base).map(([base, rel]) => base + '\\' + rel);
}
function openApp(url, options) {
  const o = options || {}, platform = o.platform || process.platform, exists = o.exists || fs.existsSync, spawn = o.spawn || cp.spawn;
  if (platform === 'win32') {
    const exe = browserCandidates(o.env || process.env).find(f => exists(f));
    if (exe) {
      const child = spawn(exe, ['--app=' + url, '--window-size=1280,860'], { detached: true, stdio: 'ignore', windowsHide: false });
      if (child && child.unref) child.unref();
      return { how: 'app', exe };
    }
    const child = spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
    if (child && child.unref) child.unref();
    return { how: 'default' };
  }
  const opener = platform === 'darwin' ? 'open' : 'xdg-open';
  const child = spawn(opener, [url], { detached: true, stdio: 'ignore' });
  if (child && child.on) child.on('error', () => { /* sin navegador gráfico: la dirección ya está en pantalla */ });
  if (child && child.unref) child.unref();
  return { how: 'default' };
}

/* ¿Hay ya un Control Fiscal escuchando en ese puerto? (por ejemplo, el archivo .bat abierto dos veces) */
function isOurs(port) {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port, path: '/__cf', headers: { Host: '127.0.0.1:' + port }, timeout: 2000 }, res => {
      let body = ''; res.on('data', c => { body += c; if (body.length > 2000) res.destroy(); });
      res.on('end', () => { try { resolve(JSON.parse(body).app === APP_ID); } catch (_) { resolve(false); } });
    });
    req.on('error', () => resolve(false)); req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

const HELP = `Control Fiscal para Windows · servidor local

Uso: node tools/serve-windows.cjs [--open] [--port N] [--no-build] [--rebuild]

  --open       abre la app en una ventana de Edge o Chrome
  --port N     puerto (por defecto ${DEFAULT_PORT}). Cámbialo solo si hace falta: los datos locales (código, ajustes) son por dirección
  --no-build   no construye los paquetes que faltan
  --rebuild    reconstruye siempre los paquetes
`;

async function main(argv, deps) {
  const d = Object.assign({ root: ROOT, log: console.log, runner: cp.spawnSync, open: openApp, listenFn: listen, logRequests: true }, deps || {});
  const opts = parseArgs(argv || []);
  if (opts.help) { d.log(HELP); return 0; }
  if (opts.error) { d.log('ERROR: ' + opts.error); d.log(HELP); return 2; }
  try { prepare(d.root, opts, d.runner, d.log); } catch (e) { d.log('ERROR: ' + e.message); return 1; }
  const url = 'http://localhost:' + opts.port + '/';
  let running;
  try { running = await d.listenFn({ root: d.root, port: opts.port, log: d.logRequests ? d.log : null }); }
  catch (e) {
    if (e && e.code === 'EADDRINUSE') {
      if (await isOurs(opts.port)) {
        d.log('Control Fiscal ya estaba en marcha en ' + url + ' (no hace falta arrancarlo otra vez).');
        if (opts.open) d.open(url);
        return 0;
      }
      d.log('ERROR: el puerto ' + opts.port + ' lo está usando otro programa. Ciérralo o elige otro con --port (los datos locales, como el código de la app, son por dirección).');
      return 1;
    }
    d.log('ERROR: no se pudo arrancar el servidor: ' + (e && e.message || e));
    return 1;
  }
  d.log('');
  d.log('Control Fiscal está en marcha en ' + url);
  d.log('Deja esta ventana abierta mientras lo uses. Para cerrarlo: Ctrl+C o cierra esta ventana.');
  d.log('Importador masivo de compras: ' + url + 'admin/importar-compras.html');
  if (opts.open) {
    try { const r = d.open(url); d.log(r && r.how === 'app' ? 'Abriendo la ventana de la aplicación…' : 'Abriendo el navegador…'); }
    catch (e) { d.log('No se pudo abrir el navegador solo: abre ' + url + ' a mano.'); }
  }
  if (typeof d.onStarted === 'function') d.onStarted(running);
  if (d.wait === false) return 0; // gancho de las pruebas: no se queda esperando
  await new Promise(resolve => { for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => running.close().then(resolve)); });
  return 0;
}

module.exports = { DEFAULT_PORT, APP_ID, MIME, BUILDS, parseArgs, resolvePath, hostAllowed, createServer, listen, neededBuilds, dependenciesInstalled, prepare, browserCandidates, openApp, isOurs, main };

if (require.main === module) {
  main(process.argv.slice(2)).then(code => process.exit(code), e => { console.error('ERROR:', e && e.message || e); process.exit(1); });
}
