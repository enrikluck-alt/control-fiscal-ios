'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const doc=read('ARCHITECTURE.md');
const modules=fs.readdirSync(path.join(root,'www')).filter(f=>/\.(js|css)$/.test(f));
const suites=fs.readdirSync(path.join(root,'tests')).filter(f=>f.endsWith('.test.cjs'));
const scripts=Object.keys(JSON.parse(read('package.json')).scripts);

test('R33 ARCHITECTURE.md nombra todos los módulos de www y todas las pruebas',()=>{
 assert.ok(modules.length>=30&&suites.length>=40);
 const missingModules=modules.filter(f=>!doc.includes('`'+f+'`'));
 const missingTests=suites.filter(f=>!doc.includes(f));
 assert.deepEqual(missingModules,[],'Módulos de www sin explicar en ARCHITECTURE.md');
 assert.deepEqual(missingTests,[],'Pruebas sin explicar en ARCHITECTURE.md');
});

test('R33 ARCHITECTURE.md no cita ficheros que ya no existen ni órdenes npm inexistentes',()=>{
 const stale=[];
 for(const m of doc.matchAll(/`([^`\s]+)`/g)){
  const name=m[1];
  if(/^cf-[a-z0-9-]+\.(js|css)$/.test(name)&&!fs.existsSync(path.join(root,'www',name)))stale.push(name);
  if(/^[a-z0-9-]+\.test\.cjs$/.test(name)&&!fs.existsSync(path.join(root,'tests',name)))stale.push(name);
  if(/^tools\/[a-z0-9-]+\.cjs$/.test(name)&&!fs.existsSync(path.join(root,name)))stale.push(name);
 }
 for(const m of doc.matchAll(/\btests\/([a-z0-9-]+\.test\.cjs)/g))if(!fs.existsSync(path.join(root,'tests',m[1])))stale.push('tests/'+m[1]);
 // Los nombres de pruebas de las tablas aparecen sin extensión (r33-fiscal-calc): también deben corresponder a un archivo.
 for(const row of doc.split('\n').filter(l=>/^\| `cf-|^\| `index\.html`/.test(l))){
  const last=row.split('|').filter(Boolean).pop();
  for(const m of last.matchAll(/`([a-z0-9-]+)`/g))if(!fs.existsSync(path.join(root,'tests',m[1]+'.test.cjs')))stale.push('prueba '+m[1]);
 }
 assert.deepEqual(stale,[],'Referencias obsoletas en ARCHITECTURE.md');
 for(const m of doc.matchAll(/npm run ([a-z0-9:-]+)/g))assert.ok(scripts.includes(m[1]),'npm run '+m[1]+' no existe en package.json');
});

test('R33 index.html carga todos los módulos de www (ninguno huérfano) y todo lo que carga existe, salvo lo que genera la compilación',()=>{
 const html=read('www/index.html');
 const loaded=[...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/g)].map(m=>m[1]).filter(r=>!/^[a-z]+:|^\/\//i.test(r));
 const generated=name=>/\.bundle\.js$/.test(name)||name.startsWith('vendor/');
 for(const name of loaded)if(!generated(name))assert.ok(fs.existsSync(path.join(root,'www',name)),'index.html carga '+name+' y no existe en www/');
 const orphan=modules.filter(f=>!loaded.includes(f));
 assert.deepEqual(orphan,[],'Módulos en www/ que index.html no carga (¿se te olvidó la etiqueta <script>?)');
 assert.equal(new Set(loaded).size,loaded.length,'Ningún fichero se carga dos veces');
});
