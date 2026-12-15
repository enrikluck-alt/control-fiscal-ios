#!/usr/bin/env node
'use strict';
/* Cambia de una vez el número de edición de Control Fiscal en todos los sitios donde está escrito.
 *
 *   node tools/bump-version.cjs R<n+1>              muestra qué cambiaría (no escribe nada)
 *   node tools/bump-version.cjs R<n+1> --write      lo aplica
 *   opciones: --date AAAAMMDD   fecha del identificador (por defecto, hoy)
 *             --root ruta       carpeta del proyecto (por defecto, la que contiene tools/)
 *
 * Qué cambia:
 *   · el identificador de compilación  UI76-AAAAMMDD-R<n>  → UI76-<fecha>-R<n+1>  (www/index.html, workflows y pruebas)
 *   · el número de edición de los nombres de artefacto  ControlFiscal-R<n>-…  y  ControlFiscal_R<n>_…
 *   · la versión de package.json (1.<n+1>.0) y la de package-lock.json
 * No toca documentos (.md), que son el historial de cada edición, ni node_modules, ios/ ni android/.
 */
const fs = require('node:fs');
const path = require('node:path');

const BUILD_ID = /(UI\d+)-(\d{8})-R(\d+)/g;
const BUILD_ATTR = /data-cf-ui-build="(UI\d+)-(\d{8})-R(\d+)"/;
const ARTIFACT = /(ControlFiscal[-_])R(\d+)/g;
const SKIP_DIRS = new Set(['node_modules', '.git', 'ios', 'android', 'build', 'dist', 'vendor']);
const TEXT_EXT = new Set(['.html', '.js', '.cjs', '.mjs', '.json', '.yml', '.yaml']);

function today() {
  const d = new Date();
  return String(d.getFullYear()) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}

function parseEdition(value) {
  const m = /^R?(\d{1,3})$/i.exec(String(value ?? '').trim());
  if (!m) throw new Error('Indica la edición nueva, por ejemplo R<n+1>.');
  return Number(m[1]);
}

function validDate(value) {
  const text = String(value);
  if (!/^\d{8}$/.test(text)) throw new Error('La fecha debe tener el formato AAAAMMDD, por ejemplo 20270115.');
  const y = Number(text.slice(0, 4)), mo = Number(text.slice(4, 6)), d = Number(text.slice(6, 8));
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) throw new Error('La fecha ' + text + ' no existe.');
  return text;
}

function readCurrent(root) {
  const html = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
  const m = BUILD_ATTR.exec(html);
  if (!m) throw new Error('No encuentro data-cf-ui-build="UI76-AAAAMMDD-R<n>" en www/index.html.');
  return {prefix: m[1], date: m[2], edition: Number(m[3]), id: m[0].slice('data-cf-ui-build="'.length, -1)};
}

function listFiles(root) {
  const out = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name)); continue; }
      if (entry.isFile() && TEXT_EXT.has(path.extname(entry.name).toLowerCase())) out.push(path.join(dir, entry.name));
    }
  })(root);
  return out.sort();
}

function plan(root, {edition, date}) {
  const current = readCurrent(root);
  if (edition < current.edition) throw new Error(`La edición nueva (R${edition}) es anterior a la actual (R${current.edition}).`);
  const next = {prefix: current.prefix, date, edition, id: `${current.prefix}-${date}-R${edition}`};
  if (next.id === current.id) throw new Error('El identificador nuevo es igual al actual (' + current.id + '): cambia la edición o la fecha.');
  const changes = [];
  for (const file of listFiles(root)) {
    const original = fs.readFileSync(file, 'utf8');
    let text = original, count = 0;
    const base = path.basename(file);
    if (base === 'package.json' || base === 'package-lock.json') {
      // Solo la versión del propio proyecto, nunca las de las dependencias.
      const data = JSON.parse(original);
      const version = `1.${edition}.0`;
      if (data.version !== version) {
        const indent = /^(\s+)"/m.exec(original)?.[1] ?? '  ';
        data.version = version; count++;
        if (data.packages && data.packages['']) data.packages[''].version = version;
        text = JSON.stringify(data, null, indent) + (original.endsWith('\n') ? '\n' : '');
      }
    } else {
      text = original.replace(BUILD_ID, (all, prefix, d, e) => {
        if (prefix === current.prefix && d === current.date && Number(e) === current.edition) { count++; return next.id; }
        return all; // otro identificador (p. ej. de una prueba antigua): no se toca
      }).replace(ARTIFACT, (all, head, e) => {
        if (Number(e) === current.edition) { count++; return head + 'R' + edition; }
        return all;
      });
    }
    if (text !== original) changes.push({file, count, text});
  }
  return {current, next, changes};
}

function parseArgs(argv) {
  const out = {edition: null, date: today(), write: false, root: path.join(__dirname, '..'), help: false};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--write') out.write = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--date') out.date = validDate(argv[++i]);
    else if (arg === '--root') { if (!argv[i + 1]) throw new Error('Falta la ruta después de --root.'); out.root = path.resolve(argv[++i]); }
    else if (arg.startsWith('--')) throw new Error('Opción desconocida: ' + arg);
    else if (out.edition === null) out.edition = parseEdition(arg);
    else throw new Error('Sobra un argumento: ' + arg);
  }
  return out;
}

const HELP = `Uso: node tools/bump-version.cjs R<n+1> [--write] [--date AAAAMMDD] [--root ruta]
Sin --write solo enseña los cambios. Después de aplicarlos, ejecuta: npm test`;

function main(argv, io = {log: console.log, error: console.error}) {
  let args;
  try { args = parseArgs(argv); } catch (e) { io.error('ERROR: ' + e.message); return 2; }
  if (args.help) { io.log(HELP); return 0; }
  if (args.edition === null) { io.error('ERROR: indica la edición nueva, por ejemplo R<n+1>.\n' + HELP); return 2; }
  try {
    const result = plan(args.root, args);
    io.log(`Edición actual: ${result.current.id}  →  nueva: ${result.next.id}  (versión 1.${args.edition}.0)`);
    for (const c of result.changes) io.log(`  ${path.relative(args.root, c.file)}  (${c.count} ${c.count === 1 ? 'cambio' : 'cambios'})`);
    io.log(`${result.changes.length} archivos.`);
    if (!args.write) { io.log('No se ha escrito nada. Repite el comando con --write para aplicarlo.'); return 0; }
    for (const c of result.changes) {
      const temp = c.file + '.tmp-' + process.pid;
      fs.writeFileSync(temp, c.text);
      fs.renameSync(temp, c.file);
    }
    io.log('Aplicado. Ejecuta ahora: npm test');
    return 0;
  } catch (e) { io.error('ERROR: ' + e.message); return 1; }
}

module.exports = {parseEdition, validDate, readCurrent, plan, parseArgs, main};
if (require.main === module) process.exit(main(process.argv.slice(2)));
