#!/usr/bin/env node
'use strict';
/* Configura el UID del administrador en firestore.rules.
 *
 *   node tools/set-admin-uid.cjs <UID>            sustituye REEMPLAZAR_UID_ADMIN por el UID
 *   node tools/set-admin-uid.cjs --check          comprueba que el UID ya está puesto (sale con 1 si no)
 *   node tools/set-admin-uid.cjs <UID> --force    cambia un UID que ya estaba configurado
 *   opciones: --file ruta/a/firestore.rules       (por defecto, firestore.rules de la raíz del proyecto)
 *
 * El UID es el de Firebase Authentication del propietario (Consola de Firebase → Authentication → Usuarios → «UID de usuario»).
 * NUNCA un correo electrónico: las reglas conceden la administración solo por UID.
 * Mientras quede el marcador, nadie es administrador (las reglas están cerradas por defecto).
 */
const fs = require('node:fs');
const path = require('node:path');

const PLACEHOLDER = 'REEMPLAZAR_UID_ADMIN';
const UID_RULE = /(request\.auth\.uid\s*==\s*')([^'\r\n]*)(')/g;
// Los UID que genera Firebase tienen 28 caracteres alfanuméricos; se admiten entre 20 y 128 por si el proyecto usa UID propios.
const UID_FORMAT = /^[A-Za-z0-9_-]{20,128}$/;

function validateUid(value) {
  const uid = String(value ?? '').trim();
  if (!uid) throw new Error('Indica el UID de administrador. Ejemplo: node tools/set-admin-uid.cjs <UID>');
  if (uid === PLACEHOLDER) throw new Error('Ese es el marcador, no un UID real.');
  if (uid.includes('@')) throw new Error('Eso parece un correo electrónico. Las reglas NO admiten correos: copia el «UID de usuario» de Firebase → Authentication → Usuarios.');
  if (/\s/.test(uid) || /['"`\\/]/.test(uid)) throw new Error('El UID no puede contener espacios, comillas ni barras.');
  if (!UID_FORMAT.test(uid)) throw new Error('El UID no tiene el formato esperado (de 20 a 128 letras, números, guion o guion bajo). Los de Firebase tienen 28 caracteres. Revisa que lo has copiado entero.');
  return uid;
}

function currentUid(rules) {
  const found = [...String(rules).matchAll(UID_RULE)];
  if (found.length !== 1) throw new Error(`Se esperaba exactamente una comparación «request.auth.uid == '…'» en las reglas y hay ${found.length}. No se modifica nada.`);
  return found[0][2];
}

function checkRules(rules) {
  const uid = currentUid(rules);
  if (uid === PLACEHOLDER) return {configured: false, uid};
  return {configured: UID_FORMAT.test(uid), uid};
}

function applyUid(rules, newUid, {force = false} = {}) {
  const uid = validateUid(newUid);
  const before = currentUid(rules);
  if (before === uid) return {rules, changed: false, previous: before};
  if (before !== PLACEHOLDER && !force) {
    throw new Error('Las reglas ya tienen un UID de administrador distinto. Si de verdad quieres cambiarlo, repite el comando con --force.');
  }
  const updated = String(rules).replace(UID_RULE, (_all, open, _old, close) => open + uid + close);
  return {rules: updated, changed: true, previous: before};
}

function parseArgs(argv) {
  const out = {uid: '', check: false, force: false, file: path.join(__dirname, '..', 'firestore.rules'), help: false};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') out.check = true;
    else if (arg === '--force') out.force = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--file') { out.file = path.resolve(argv[++i] || ''); if (!argv[i]) throw new Error('Falta la ruta después de --file.'); }
    else if (arg.startsWith('--')) throw new Error('Opción desconocida: ' + arg);
    else if (!out.uid) out.uid = arg;
    else throw new Error('Sobra un argumento: ' + arg);
  }
  return out;
}

const HELP = `Uso:
  node tools/set-admin-uid.cjs <UID> [--force] [--file ruta]
  node tools/set-admin-uid.cjs --check [--file ruta]
El UID está en Firebase → Authentication → Usuarios → «UID de usuario» (nunca un correo).
Después, despliega las reglas: firebase deploy --only firestore:rules`;

function main(argv, io = {log: console.log, error: console.error}) {
  let args;
  try { args = parseArgs(argv); } catch (e) { io.error('ERROR: ' + e.message); return 2; }
  if (args.help) { io.log(HELP); return 0; }
  let rules;
  try { rules = fs.readFileSync(args.file, 'utf8'); } catch (e) { io.error('ERROR: no se puede leer ' + args.file + ' (' + e.code + ')'); return 2; }
  try {
    if (args.check) {
      const state = checkRules(rules);
      if (state.configured) { io.log('OK: las reglas tienen un UID de administrador configurado.'); return 0; }
      io.error('FALTA: las reglas siguen con el marcador ' + PLACEHOLDER + '. Nadie puede leer la bandeja de sugerencias hasta que lo configures: node tools/set-admin-uid.cjs <UID>');
      return 1;
    }
    const result = applyUid(rules, args.uid, {force: args.force});
    if (!result.changed) { io.log('Sin cambios: ese UID ya estaba configurado.'); return 0; }
    // Se escribe en un fichero temporal y se renombra: un corte a mitad no deja las reglas a medias.
    const temp = args.file + '.tmp-' + process.pid;
    fs.writeFileSync(temp, result.rules);
    fs.renameSync(temp, args.file);
    io.log('Listo: UID de administrador configurado en ' + path.basename(args.file) + '.');
    io.log('Ahora despliega las reglas:  firebase deploy --only firestore:rules');
    return 0;
  } catch (e) { io.error('ERROR: ' + e.message); return 1; }
}

module.exports = {PLACEHOLDER, validateUid, currentUid, checkRules, applyUid, parseArgs, main};
if (require.main === module) process.exit(main(process.argv.slice(2)));
