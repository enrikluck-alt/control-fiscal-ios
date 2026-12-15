'use strict';
/* La documentación de la edición promete cifras y pasos concretos: estas pruebas evitan que se queden desfasados. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const FC=require('../www/cf-fiscal-calc.js');
const eur=value=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:2}).format(value).replace(/ /g,' ');
const instructions=read('INSTRUCCIONES_R33.md'),changes=read('CAMBIOS_R33.md');

test('R33 los ejemplos de INSTRUCCIONES_R33.md salen con exactamente las cifras documentadas',()=>{
 // 1. Factura con IVA mixto y retención del 15 %
 const invoice=FC.compute({lines:[{concepto:'Material',cantidad:2,precio:50,ivaPorcentaje:21},{concepto:'Servicio',cantidad:1,precio:80,ivaPorcentaje:10}],vat:21,retention:15},{requireNames:false,maxLines:500});
 for(const value of [invoice.base,invoice.iva,invoice.retention,invoice.total])assert.ok(instructions.includes(eur(value)),'Falta '+eur(value)+' del ejemplo de la factura');
 assert.deepEqual([invoice.base,invoice.iva,invoice.retention,invoice.total],[180,29,27,182]);
 // 2. Presupuesto: material 2 × 10 € al 10 %, mano de obra 50 € al 21 %, retención del 15 %
 const quote=FC.compute({lines:[{nombre:'Material',cantidad:2,costeReal:3,precioCliente:10,ivaPorcentaje:10}],labor:50,vat:21,retention:15});
 for(const value of [quote.base,quote.iva,quote.retention,quote.total])assert.ok(instructions.includes(eur(value)),'Falta '+eur(value)+' del ejemplo del presupuesto');
 assert.deepEqual([quote.base,quote.iva,quote.retention,quote.total],[70,12.5,10.5,72]);
 // 3. Ingreso: 2 × (coste 12, venta 30), mano de obra 50 al 10 %, IVA general 21 %, retención 15 %
 const income=FC.compute({lines:[{nombre:'Artículo',cantidad:2,costeReal:12,precioCliente:30}],labor:50,laborVat:10,vat:21,retention:15});
 for(const value of [income.base,income.iva,income.retention,income.total])assert.ok(instructions.includes(eur(value)),'Falta '+eur(value)+' del ejemplo del ingreso');
 const margin=FC.incomeMargin({materialesDetalle:[{nombre:'Artículo',cantidad:2,costeReal:12,precioCliente:30}],manoObra:50,manoObraIva:10,ivaPorcentaje:21,retencionPorcentaje:15});
 assert.equal(margin.margin,86);assert.equal(margin.marginPct,78.18);
 assert.ok(instructions.includes(eur(margin.margin)),'Falta el margen');assert.ok(instructions.includes(String(margin.marginPct.toFixed(1)).replace('.',',')+' %'),'Falta el porcentaje del margen');
 // 4. Primer trimestre: factura de 1.000 € + 21 % y compra de 300 € + 21 %
 const report=FC.quarterReport({year:2026,quarter:1,invoices:[{tipo:'Facturación',emitida:true,fecha:'2026-02-10',base:1000,iva:210,ivaPorcentaje:21,total:1210}],purchases:[{tipo:'Compra',fecha:'2026-01-15',base:300,iva:63,ivaPorcentaje:21,total:363}]});
 assert.equal(report.iva.resultado,147);assert.equal(report.irpf.rendimientoNeto,700);assert.equal(report.irpf.resultado,140);
 assert.ok(instructions.includes(eur(147))&&instructions.includes(eur(140))&&instructions.includes('700 €'));
});

test('R33 los documentos citan la edición, la versión y las órdenes que existen de verdad',()=>{
 const html=read('www/index.html'),pkg=JSON.parse(read('package.json'));
 const id=/data-cf-ui-build="([^"]+)"/.exec(html)[1];
 assert.ok(instructions.includes(id)&&changes.includes(id),'Los documentos deben citar '+id);
 assert.ok(changes.includes(pkg.version),'CAMBIOS_R33.md debe citar la versión '+pkg.version);
 for(const doc of [instructions,changes])for(const m of doc.matchAll(/npm run ([a-z0-9:-]+)/g))assert.ok(pkg.scripts[m[1]],'npm run '+m[1]+' no existe');
 for(const m of (instructions+changes).matchAll(/`((?:tools|tests|www|admin)\/[A-Za-z0-9._-]+)`/g))assert.ok(fs.existsSync(path.join(root,m[1])),'Cita un archivo que no existe: '+m[1]);
 for(const m of (instructions+changes).matchAll(/`(cf-[a-z0-9-]+\.(?:js|css))`/g))assert.ok(fs.existsSync(path.join(root,'www',m[1])),'Cita un módulo que no existe: '+m[1]);
});

test('R33 las instrucciones incluyen los pasos manuales que no se pueden hacer desde la entrega',()=>{
 for(const needle of ['set:admin-uid','REEMPLAZAR_UID_ADMIN','--check','firebase deploy --only firestore:rules,hosting','Identity Toolkit API','Token Service API','Cloud Firestore API','Restricciones de aplicación','Content-Security-Policy-Report-Only','npm ci','package-lock.json'])
  assert.ok(instructions.includes(needle),'INSTRUCCIONES_R33.md debe mencionar '+needle);
 for(const needle of ['No se ha compilado con Xcode ni con Gradle','no se ha ejecutado GitHub Actions','no se ha probado en iPhone ni en Android','CSP del panel no se ha probado','R34'])
  assert.ok(changes.includes(needle),'CAMBIOS_R33.md debe decir con honestidad: '+needle);
});

test('R33 las órdenes de la edición anterior ya no se entregan y no queda ninguna mención a ellas como vigentes',()=>{
 assert.ok(!fs.existsSync(path.join(root,'CAMBIOS_R32.md'))&&!fs.existsSync(path.join(root,'INSTRUCCIONES_R32.md')));
 assert.ok(fs.existsSync(path.join(root,'CAMBIOS_R33.md'))&&fs.existsSync(path.join(root,'INSTRUCCIONES_R33.md')));
});
