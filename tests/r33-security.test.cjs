'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const tool=require('../tools/set-admin-uid.cjs');
const REAL_UID='Zk3Jq9XvT2aB7mNpL4sR8wYcD1eF'; // 28 caracteres, como los de Firebase
const withTemp=fn=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cf-sec-'));try{return fn(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}};
const capture=()=>{const out={log:[],error:[]};return {out,io:{log:m=>out.log.push(m),error:m=>out.error.push(m)}};};

/* ───────── Reglas de Firestore y herramienta del UID de administrador ───────── */

test('R33 las reglas se entregan cerradas: sin UID real nadie es administrador y la herramienta lo detecta',()=>{
 const rules=read('firestore.rules');
 assert.equal(rules.split(tool.PLACEHOLDER).length-1,1,'El marcador aparece exactamente una vez');
 assert.equal(tool.currentUid(rules),tool.PLACEHOLDER);
 assert.deepEqual(tool.checkRules(rules),{configured:false,uid:tool.PLACEHOLDER});
 assert.match(rules,/match \/\{document=\*\*\} \{allow read, write: if false;\}/,'Todo lo demás sigue denegado');
 assert.doesNotMatch(rules,/@/,'Las reglas no conceden nada por correo electrónico');
});

test('R33 set-admin-uid rechaza lo que no es un UID: vacío, marcador, correo, comillas, espacios, barras y longitudes raras',()=>{
 for(const bad of ['','   ',tool.PLACEHOLDER,'alguien@example.com',"abc'def1234567890123456","a b c d e f g h i j k l m",'abc"def12345678901234567','ruta/con/barras1234567890','corto','x'.repeat(129),'🙂'.repeat(10)])
  assert.throws(()=>tool.validateUid(bad),Error,'Debe rechazar: '+JSON.stringify(bad));
 assert.throws(()=>tool.validateUid('alguien@example.com'),/correo/i);
 assert.equal(tool.validateUid('  '+REAL_UID+'\n'),REAL_UID,'Recorta espacios y saltos de línea al pegar');
 assert.equal(tool.validateUid('a'.repeat(20)),'a'.repeat(20));
});

test('R33 applyUid cambia solo el UID, es idempotente y no pisa otro UID sin --force',()=>{
 const rules=read('firestore.rules');
 const set=tool.applyUid(rules,REAL_UID);
 assert.equal(set.changed,true);assert.equal(set.previous,tool.PLACEHOLDER);
 assert.equal(set.rules.replace(REAL_UID,tool.PLACEHOLDER),rules,'El resto del archivo queda byte a byte igual');
 assert.deepEqual(tool.checkRules(set.rules),{configured:true,uid:REAL_UID});
 const again=tool.applyUid(set.rules,REAL_UID);assert.equal(again.changed,false);assert.equal(again.rules,set.rules);
 const OTHER='Qw1Er2Ty3Ui4Op5As6Df7Gh8Jk9L';
 assert.throws(()=>tool.applyUid(set.rules,OTHER),/--force/);
 assert.equal(tool.applyUid(set.rules,OTHER,{force:true}).rules.includes(OTHER),true);
 assert.equal(tool.applyUid(set.rules,OTHER,{force:true}).rules.includes(REAL_UID),false);
 assert.throws(()=>tool.applyUid('rules sin comparación',REAL_UID),/exactamente una comparación/);
 assert.throws(()=>tool.applyUid(rules+"\n// request.auth.uid == 'OTRO'\n",REAL_UID),/exactamente una comparación/,'Dos comparaciones: no se adivina cuál es la buena');
});

test('R33 set-admin-uid desde la línea de órdenes: escribe, comprueba y no deja ficheros temporales',()=>{
 withTemp(dir=>{
  const file=path.join(dir,'firestore.rules');fs.copyFileSync(path.join(root,'firestore.rules'),file);
  const original=fs.readFileSync(file,'utf8');
  let c=capture();
  assert.equal(tool.main(['--check','--file',file],c.io),1);assert.match(c.out.error.join(' '),/FALTA/);
  c=capture();assert.equal(tool.main(['alguien@example.com','--file',file],c.io),1);
  assert.equal(fs.readFileSync(file,'utf8'),original,'Un UID inválido no modifica el archivo');
  c=capture();assert.equal(tool.main([REAL_UID,'--file',file],c.io),0);assert.match(c.out.log.join(' '),/firebase deploy --only firestore:rules/);
  assert.equal(fs.readFileSync(file,'utf8').includes(REAL_UID),true);
  assert.deepEqual(fs.readdirSync(dir),['firestore.rules'],'Sin temporales');
  c=capture();assert.equal(tool.main(['--check','--file',file],c.io),0);
  c=capture();assert.equal(tool.main([REAL_UID,'--file',file],c.io),0);assert.match(c.out.log.join(' '),/Sin cambios/);
  c=capture();assert.equal(tool.main(['Qw1Er2Ty3Ui4Op5As6Df7Gh8Jk9L','--file',file],c.io),1,'Otro UID sin --force');
  c=capture();assert.equal(tool.main(['Qw1Er2Ty3Ui4Op5As6Df7Gh8Jk9L','--force','--file',file],c.io),0);
  c=capture();assert.equal(tool.main([],c.io),1,'Sin UID ni --check');
  c=capture();assert.equal(tool.main(['--no-existe'],c.io),2);
  c=capture();assert.equal(tool.main(['a','b'],c.io),2);
  c=capture();assert.equal(tool.main([REAL_UID,'--file',path.join(dir,'no-existe.rules')],c.io),2);
  c=capture();assert.equal(tool.main(['--help'],c.io),0);assert.match(c.out.log.join(' '),/Uso/);
 });
});

test('R33 package.json enlaza las herramientas y los archivos existen',()=>{
 const pkg=JSON.parse(read('package.json'));
 assert.equal(pkg.scripts['set:admin-uid'],'node tools/set-admin-uid.cjs');
 assert.equal(pkg.scripts['bump:version'],'node tools/bump-version.cjs');
 for(const script of Object.values(pkg.scripts)){const m=/node (tools\/\S+)/.exec(script);if(m)assert.ok(fs.existsSync(path.join(root,m[1])),'Falta '+m[1]);}
});

/* ───────── Política de seguridad de contenido del panel de administración ───────── */

function csp(){
 const config=JSON.parse(read('firebase.json'));
 const all=config.hosting.headers.find(h=>h.source==='**');
 const header=all.headers.find(h=>h.key==='Content-Security-Policy');
 assert.ok(header,'Falta Content-Security-Policy en las cabeceras de **');
 const directives={};
 for(const part of header.value.split(';').map(x=>x.trim()).filter(Boolean)){const [name,...sources]=part.split(/\s+/);directives[name]=sources;}
 return {config,all,directives};
}
const allows=(sources,url)=>{
 const u=new URL(url);
 return sources.some(source=>{
  if(source==="'self'"||source.startsWith("'")||source.endsWith(':'))return false;
  const m=/^https:\/\/(\*\.)?([^/*]+)$/.exec(source);if(!m)return false;
  return u.protocol==='https:'&&(m[1]?u.hostname.endsWith('.'+m[2]):u.hostname===m[2]);
 });
};

test('R33 el panel de administración lleva CSP sin scripts en línea ni eval y no se puede enmarcar',()=>{
 const {all,directives}=csp();
 const keys=all.headers.map(h=>h.key);
 for(const key of ['X-Content-Type-Options','Referrer-Policy','X-Frame-Options'])assert.ok(keys.includes(key),'Se mantiene '+key);
 assert.deepEqual(directives['default-src'],["'self'"]);
 assert.ok(!directives['script-src'].includes("'unsafe-inline'"),'Los scripts en línea siguen bloqueados');
 assert.ok(!directives['script-src'].includes("'unsafe-eval'"));
 for(const [name,sources] of Object.entries(directives))assert.ok(!sources.includes('*'),name+' no admite cualquier origen');
 assert.deepEqual(directives['frame-ancestors'],["'none'"]);
 assert.deepEqual(directives['base-uri'],["'none'"]);
 assert.deepEqual(directives['form-action'],["'self'"]);
 assert.ok(directives['object-src'],'object-src definido (no hereda un valor más abierto)');
 assert.ok(!directives['script-src'].some(s=>/^https:\/\/\*\.(google|googleapis|gstatic)\.com$/.test(s)),'Los scripts solo vienen de hosts concretos');
});

test('R33 la CSP cubre todo lo que el panel carga de verdad: importaciones, llamadas a Google y HTML sin código en línea',()=>{
 const {directives}=csp();
 const adminDir=path.join(root,'admin');
 for(const file of fs.readdirSync(adminDir).filter(f=>/\.(js|mjs)$/.test(f))){
  const code=fs.readFileSync(path.join(adminDir,file),'utf8');
  for(const m of code.matchAll(/\bimport\b[^'"`;]*?from\s*['"](https?:\/\/[^'"]+)['"]/g))assert.ok(allows(directives['script-src'],m[1]),`${file}: script-src no permite ${m[1]}`);
  assert.doesNotMatch(code,/\beval\s*\(|new Function\s*\(/,file+' no usa eval');
  for(const m of code.matchAll(/https:\/\/([a-z0-9-]+\.)*googleapis\.com[^'"`\s)]*/g))assert.ok(allows(directives['connect-src'],m[0]),`${file}: connect-src no permite ${m[0]}`);
 }
 for(const file of fs.readdirSync(adminDir).filter(f=>f.endsWith('.html'))){
  const html=fs.readFileSync(path.join(adminDir,file),'utf8');
  for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
   assert.match(m[1],/\bsrc=/,file+': script sin src (código en línea)');assert.equal(m[2].trim(),'',file+': el script con src no lleva cuerpo');
   const src=/src="([^"]+)"/.exec(m[1])[1];if(/^https?:/.test(src))assert.ok(allows(directives['script-src'],src),`${file}: script-src no permite ${src}`);
  }
  assert.doesNotMatch(html,/\son[a-z]+\s*=\s*["']/i,file+': sin manejadores de eventos en línea (onclick=…)');
  assert.doesNotMatch(html,/javascript:/i,file+': sin enlaces javascript:');
  assert.doesNotMatch(html,/<form\b/i,file+': sin formularios (form-action \'self\' no estorba)');
  for(const m of html.matchAll(/<(?:img|iframe|link)\b[^>]*\b(?:src|href)="(https?:[^"]+)"/gi))assert.fail(`${file}: carga un recurso externo no previsto en la CSP: ${m[1]}`);
 }
});

test('R33 la CSP conserva lo necesario para iniciar sesión con Firebase y abrir la vista previa de un PDF',()=>{
 const {directives}=csp();
 // Orígenes que usa el SDK de Firebase Authentication con ventana emergente (documentados por Google).
 assert.ok(allows(directives['script-src'],'https://apis.google.com/js/api.js'));
 assert.ok(allows(directives['script-src'],'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'));
 assert.ok(allows(directives['frame-src'],'https://control-fiscal-511118.firebaseapp.com/__/auth/iframe'));
 assert.ok(allows(directives['frame-src'],'https://accounts.google.com/o/oauth2/auth'));
 for(const url of ['https://identitytoolkit.googleapis.com/v1/accounts','https://securetoken.googleapis.com/v1/token','https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen','https://sheets.googleapis.com/v4/spreadsheets','https://www.googleapis.com/drive/v3/files'])
  assert.ok(allows(directives['connect-src'],url),'connect-src debe permitir '+url);
 assert.ok(directives['object-src'].includes('blob:')&&directives['img-src'].includes('blob:'),'La vista previa de PDF e imágenes del importador usa blob:');
});

/* ───────── Dependencias y compilación reproducible ───────── */

test('R33 dependencias con versión exacta y package-lock.json coherente, con hashes y registro público',()=>{
 const pkg=JSON.parse(read('package.json'));
 for(const group of ['dependencies','devDependencies'])for(const [name,version] of Object.entries(pkg[group]||{}))assert.match(version,/^\d+\.\d+\.\d+$/,`${name} debe estar fijada a una versión exacta y es ${version}`);
 assert.equal(pkg.devDependencies.esbuild,'0.25.12');
 const lock=JSON.parse(read('package-lock.json'));
 assert.ok(lock.lockfileVersion>=2);
 assert.equal(lock.version,pkg.version);assert.equal(lock.packages[''].version,pkg.version);
 assert.deepEqual(lock.packages[''].dependencies,pkg.dependencies);assert.deepEqual(lock.packages[''].devDependencies,pkg.devDependencies);
 const entries=Object.entries(lock.packages).filter(([name])=>name);
 assert.ok(entries.length>50);
 for(const [name,meta] of entries){
  assert.match(meta.resolved||'',/^https:\/\/registry\.npmjs\.org\//,`${name}: debe resolverse en el registro público de npm`);
  assert.match(meta.integrity||'',/^sha(256|384|512)-/,`${name}: falta el hash de integridad`);
 }
 for(const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies}))assert.equal(lock.packages['node_modules/'+name]?.version,version,`${name}: el lock no coincide con package.json`);
});

test('R33 las compilaciones instalan con npm ci (exactamente lo del lock) y no con npm install',()=>{
 for(const file of ['.github/workflows/build-ios.yml','.github/workflows/build-android.yml']){
  const workflow=read(file);
  assert.match(workflow,/run: npm ci --no-audit --no-fund/,file+' usa npm ci');
  assert.doesNotMatch(workflow,/npm install/,file+' ya no usa npm install');
 }
 assert.match(read('.gitignore'),/^node_modules\/$/m,'node_modules no se sube');
 assert.doesNotMatch(read('.gitignore'),/package-lock/,'El lock tiene que subirse');
});
