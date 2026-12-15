'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const bump=require('../tools/bump-version.cjs');
const python=(()=>{for(const bin of ['python3','python']){const r=cp.spawnSync(bin,['-c','import sys;print(sys.version_info[0])'],{encoding:'utf8'});if(r.status===0&&r.stdout.trim()==='3')return bin;}return null;})();
const withTemp=fn=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cf-wf-'));try{return fn(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}};
const capture=()=>{const out={log:[],error:[]};return {out,io:{log:m=>out.log.push(m),error:m=>out.error.push(m)}};};

/* ───────── Paso «Limpiar www» del workflow de iOS: se ejecuta de verdad, con Python, sobre copias de www ───────── */

function cleanupScript(){
 const workflow=read('.github/workflows/build-ios.yml');
 const start=workflow.indexOf('- name: Limpiar restos no usados');assert.ok(start>0,'No encuentro el paso de limpieza');
 const opening="python3 - <<'PY'\n",from=workflow.indexOf(opening,start);assert.ok(from>0);
 const to=workflow.indexOf('\n          PY\n',from);assert.ok(to>from);
 const lines=workflow.slice(from+opening.length,to).split('\n');
 return lines.map(line=>line.startsWith('          ')?line.slice(10):line).join('\n')+'\n';
}
function runCleanup(dir){
 const r=cp.spawnSync(python,['-I','-'],{cwd:dir,input:cleanupScript(),encoding:'utf8'});
 return {status:r.status,out:(r.stdout||'')+(r.stderr||'')};
}
const copyWww=dir=>fs.cpSync(path.join(root,'www'),path.join(dir,'www'),{recursive:true});
const names=dir=>fs.readdirSync(path.join(dir,'www')).sort();

test('R33 iOS: el paso de limpieza conserva todo lo que index.html carga y retira solo lo sobrante',{skip:!python&&'Python 3 no está instalado'},()=>withTemp(dir=>{
 copyWww(dir);
 const before=names(dir);
 fs.writeFileSync(path.join(dir,'www','cf-antiguo.js'),'//');fs.mkdirSync(path.join(dir,'www','carpeta-vieja'));fs.writeFileSync(path.join(dir,'www','carpeta-vieja','x.txt'),'x');
 const r=runCleanup(dir);
 assert.equal(r.status,0,r.out);
 assert.deepEqual(names(dir),before,'Queda exactamente lo que había antes de añadir lo sobrante');
 assert.match(r.out,/Retirando fichero antiguo.*cf-antiguo\.js/);assert.match(r.out,/carpeta-vieja/);
 for(const needed of ['cf-fiscal-calc.js','cf-r33-features.js','cf-r33.css','sounds'])assert.ok(names(dir).includes(needed),needed+' no se debe borrar de la IPA');
}));

test('R33 iOS: un módulo nuevo cargado desde index.html entra solo, sin tocar el workflow',{skip:!python&&'Python 3 no está instalado'},()=>withTemp(dir=>{
 copyWww(dir);
 fs.writeFileSync(path.join(dir,'www','cf-r34-nuevo.js'),'//');fs.writeFileSync(path.join(dir,'www','cf-r34-nuevo.css'),'/**/');
 const file=path.join(dir,'www','index.html');
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('<script src="cf-r33-features.js"></script>','<script src="cf-r33-features.js"></script><script src="./cf-r34-nuevo.js?v=2"></script><link rel="stylesheet" href="cf-r34-nuevo.css">'));
 assert.match(fs.readFileSync(file,'utf8'),/cf-r34-nuevo\.js\?v=2/);
 const r=runCleanup(dir);
 assert.equal(r.status,0,r.out);
 assert.ok(names(dir).includes('cf-r34-nuevo.js')&&names(dir).includes('cf-r34-nuevo.css'),'Los módulos nuevos se conservan');
}));

test('R33 iOS: si index.html pide un fichero que no existe, la compilación se detiene y dice cuál',{skip:!python&&'Python 3 no está instalado'},()=>withTemp(dir=>{
 copyWww(dir);fs.unlinkSync(path.join(dir,'www','cf-fiscal-calc.js'));
 const r=runCleanup(dir);
 assert.notEqual(r.status,0);assert.match(r.out,/cf-fiscal-calc\.js/);
 withTemp(dir2=>{copyWww(dir2);fs.rmSync(path.join(dir2,'www','sounds'),{recursive:true});assert.notEqual(runCleanup(dir2).status,0,'Sin sonidos tampoco sigue');});
}));

test('R33 iOS: los paquetes que se generan después (esbuild y PDF.js) no impiden la limpieza ni se borran si ya existen',{skip:!python&&'Python 3 no está instalado'},()=>withTemp(dir=>{
 copyWww(dir);
 assert.ok(!fs.existsSync(path.join(dir,'www','google-login.bundle.js')),'En el repositorio no existen todavía');
 fs.writeFileSync(path.join(dir,'www','google-login.bundle.js'),'//');fs.writeFileSync(path.join(dir,'www','contacts.bundle.js'),'//');
 const r=runCleanup(dir);assert.equal(r.status,0,r.out);
 assert.ok(names(dir).includes('google-login.bundle.js')&&names(dir).includes('contacts.bundle.js'));
}));

test('R33 iOS: la comprobación final exige que todo lo que carga index.html esté dentro de la app',()=>{
 const workflow=read('.github/workflows/build-ios.yml');
 assert.match(workflow,/index\.html carga ficheros que no están en la app iOS/);
 assert.match(workflow,/Comprobado: los '\+str\(len\(loaded\)\)\+' ficheros locales/);
});

test('R33 los dos workflows siguen siendo YAML válido',{skip:!python&&'Python 3 no está instalado'},()=>{
 const probe=cp.spawnSync(python,['-c','import yaml'],{encoding:'utf8'});
 if(probe.status!==0)return; // PyYAML no está instalado: la comprobación se omite sin fallar
 for(const file of ['.github/workflows/build-ios.yml','.github/workflows/build-android.yml']){
  const r=cp.spawnSync(python,['-c','import sys,yaml;d=yaml.safe_load(open(sys.argv[1],encoding="utf-8"));assert d["jobs"];print(sum(len(j["steps"]) for j in d["jobs"].values()))',path.join(root,file)],{encoding:'utf8'});
  assert.equal(r.status,0,file+': '+r.stderr);assert.ok(Number(r.stdout)>5);
 }
});

/* ───────── tools/bump-version.cjs ───────── */

function project(dir,{edition=33,date='20261215',extra={}}={}){
 const id=`UI76-${date}-R${edition}`;
 const files={
  'www/index.html':`<html data-cf-ui-build="${id}"><body><span>${id}</span></body></html>`,
  'www/cf-otro.js':`// versión ${id}`,
  '.github/workflows/build-ios.yml':`env: ${id}\nname: ControlFiscal-R${edition}-Fiscal-IPA\npath: build/ControlFiscal_R${edition}_Fiscal.ipa\nold: UI76-20200101-R5\n`,
  'tests/uno.test.cjs':`assert.match(wf,/${id}/);assert.match(wf,/ControlFiscal-R${edition}-Fiscal-IPA/);`,
  'CAMBIOS_R33.md':`Historial: ${id}`,
  'node_modules/dep/index.js':`// ${id}`,
  'ios/App/x.js':`// ${id}`,
  'package.json':JSON.stringify({name:'x',version:`1.${edition}.0`,dependencies:{lib:'1.33.0'}},null,2)+'\n',
  'package-lock.json':JSON.stringify({name:'x',version:`1.${edition}.0`,lockfileVersion:3,packages:{'':{name:'x',version:`1.${edition}.0`,dependencies:{lib:'1.33.0'}},'node_modules/lib':{version:'1.33.0'}}},null,2)+'\n',
  ...extra
 };
 for(const [name,content] of Object.entries(files)){const file=path.join(dir,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);}
 return id;
}
const snapshot=dir=>{const out={};(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else out[path.relative(dir,p)]=fs.readFileSync(p,'utf8');}})(dir);return out;};

test('R33 bump-version: sin --write enseña los cambios y no toca nada',()=>withTemp(dir=>{
 project(dir);const before=snapshot(dir);
 const c=capture();
 assert.equal(bump.main(['R34','--date','20270115','--root',dir],c.io),0);
 assert.deepEqual(snapshot(dir),before);
 const text=c.out.log.join('\n');
 assert.match(text,/UI76-20261215-R33\s+→\s+nueva: UI76-20270115-R34/);assert.match(text,/No se ha escrito nada/);
 for(const f of ['www/index.html','www/cf-otro.js','tests/uno.test.cjs','package.json','package-lock.json'])assert.ok(text.includes(f.replaceAll('/',path.sep)),'Debe listar '+f);
 assert.ok(!text.includes('CAMBIOS_R33.md')&&!text.includes('node_modules')&&!text.includes('ios'+path.sep),'No toca documentos, node_modules ni ios/');
}));

test('R33 bump-version --write: cambia el identificador, los nombres de artefacto y la versión, y nada más',()=>withTemp(dir=>{
 project(dir);const before=snapshot(dir);
 const c=capture();assert.equal(bump.main(['34','--write','--date','20270115','--root',dir],c.io),0);
 const after=snapshot(dir);
 assert.match(after['www/index.html'],/data-cf-ui-build="UI76-20270115-R34"/);assert.ok(!after['www/index.html'].includes('R33'));
 assert.equal(after['www/cf-otro.js'],'// versión UI76-20270115-R34');
 assert.equal(after['.github/workflows/build-ios.yml'],'env: UI76-20270115-R34\nname: ControlFiscal-R34-Fiscal-IPA\npath: build/ControlFiscal_R34_Fiscal.ipa\nold: UI76-20200101-R5\n','Otro identificador antiguo no se toca');
 assert.match(after['tests/uno.test.cjs'],/UI76-20270115-R34.*ControlFiscal-R34-Fiscal-IPA/);
 assert.equal(JSON.parse(after['package.json']).version,'1.34.0');assert.equal(JSON.parse(after['package.json']).dependencies.lib,'1.33.0','Las dependencias no cambian de versión');
 const lock=JSON.parse(after['package-lock.json']);assert.equal(lock.version,'1.34.0');assert.equal(lock.packages[''].version,'1.34.0');assert.equal(lock.packages['node_modules/lib'].version,'1.33.0');
 for(const untouched of ['CAMBIOS_R33.md','node_modules/dep/index.js','ios/App/x.js'])assert.equal(after[untouched],before[untouched],untouched+' no se modifica');
 assert.equal(Object.keys(after).length,Object.keys(before).length,'Sin ficheros temporales');
 assert.equal(bump.readCurrent(dir).id,'UI76-20270115-R34');
 // Repetirlo con los mismos datos ya no tiene nada que cambiar
 const again=capture();assert.equal(bump.main(['R34','--date','20270115','--root',dir],again.io),1);assert.match(again.out.error.join(' '),/igual al actual/);
}));

test('R33 bump-version rechaza ediciones anteriores, fechas imposibles y argumentos raros',()=>withTemp(dir=>{
 project(dir);const before=snapshot(dir);
 for(const argv of [['R32','--write'],['abc'],['R34','--date','20261340'],['R34','--date','2026-12-15'],['R34','--sorpresa'],['R34','R35'],[]]){
  const c=capture();
  assert.notEqual(bump.main([...argv,'--root',dir],c.io),0,'Debe fallar: '+argv.join(' '));
  assert.ok(c.out.error.length>0,'Y explicar por qué: '+argv.join(' '));
 }
 assert.notEqual(bump.main(['R34','--root'],capture().io),0,'--root sin ruta');
 assert.deepEqual(snapshot(dir),before,'Un error nunca deja cambios a medias');
 assert.equal(bump.main(['--help'],capture().io),0);
 assert.throws(()=>bump.parseEdition('R'),/edición/);assert.equal(bump.parseEdition('r34'),34);
 assert.equal(bump.validDate('20240229'),'20240229');assert.throws(()=>bump.validDate('20230229'),/no existe/);
}));

test('R33 bump-version sobre el proyecto real (solo lectura): encuentra el identificador y todos los sitios donde está',()=>{
 const current=bump.readCurrent(root);
 assert.match(current.id,/^UI76-\d{8}-R33$/);
 const result=bump.plan(root,{edition:current.edition+1,date:'20991231'});
 const touched=result.changes.map(c=>path.relative(root,c.file).replaceAll(path.sep,'/'));
 for(const f of ['www/index.html','.github/workflows/build-ios.yml','package.json','package-lock.json'])assert.ok(touched.includes(f),f+' debe cambiarse con la edición');
 assert.ok(touched.some(f=>f.startsWith('tests/')),'Las pruebas que citan el identificador también');
 assert.ok(!touched.some(f=>/node_modules|\.md$/.test(f)));
 // Todo lo que contiene el identificador actual está en la lista: ningún sitio se queda atrás con el número viejo.
 const stale=[];
 (function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){if(['node_modules','.git','ios','android'].includes(e.name))continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(/\.(html|js|cjs|mjs|json|yml)$/.test(e.name)&&fs.readFileSync(p,'utf8').includes(current.id)&&!touched.includes(path.relative(root,p).replaceAll(path.sep,'/')))stale.push(p);}})(root);
 assert.deepEqual(stale,[],'Archivos con el identificador actual que bump-version no actualizaría');
});
