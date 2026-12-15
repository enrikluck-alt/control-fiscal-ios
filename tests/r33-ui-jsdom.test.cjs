'use strict';
/* Pruebas con un DOM real (jsdom): lo que ve y toca la persona en presupuestos, resumen trimestral y copia de seguridad.
   No hay Google ni dispositivo: las acciones de datos están simuladas en memoria. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const read=f=>fs.readFileSync(f,'utf8');
const plain=s=>String(s).replace(/ /g,' ');
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

function makeApp(handlers={}){
 const dom=new JSDOM(`<!doctype html><html lang="es" data-cf-ui-build="UI76-20261215-R33"><body>
  <section id="formPage"><div id="formHeader"></div><div id="formBody"></div></section>
  <button id="cfR33BackupBtn" type="button"></button><div id="cfR33BackupStatus" class="msg"></div>
 </body></html>`,{runScripts:'dangerously',url:'https://app.test/'});
 const w=dom.window;
 w.TextEncoder=TextEncoder;
 const calls=[],pages=[],shares=[],toasts=[],prefills=[];
 w.only=id=>pages.push(id);w.nav=()=>{};
 w.getInvoiceConfig=()=>({name:'Empresa de prueba',taxId:'A00000000'});
 w.showToastMessage=(title,text)=>toasts.push([title,text]);
 w.CFGoogleAccount={active:()=>({id:'BOOK_UI',email:'ui@example.com',token:'TOKEN-SECRETO-NO-EXPORTAR'})};
 w.CFInvoiceShare={share:async doc=>{shares.push(doc);return true;},generate:async()=>({filename:'x.pdf',base64:'JVBERi0='})};
 w.CFR33InvoicePrefill=data=>prefills.push(data);
 w.CFGoogleData={action:async payload=>{
  calls.push(payload);
  const handler=handlers[payload.accion];
  if(handler)return typeof handler==='function'?handler(payload):handler;
  return {ok:true};
 }};
 w.eval(read('www/cf-fiscal-calc.js'));
 w.eval(read('www/cf-r31-budget.js'));
 w.eval(read('www/cf-r33-features.js'));
 return {w,doc:w.document,calls,pages,shares,toasts,prefills,$:id=>w.document.getElementById(id)};
}
const setValue=(el,value,type='input')=>{el.value=value;el.dispatchEvent(new el.ownerDocument.defaultView.Event(type,{bubbles:true}));};
const isoToday=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};

/* ------------------------------------------------------------------ */
/* Presupuestos                                                         */
/* ------------------------------------------------------------------ */
test('R33 pantalla de presupuesto: validez a 30 días, IVA por línea, retención y totales a la vista',()=>{
 const app=makeApp({listarPresupuestos:{ok:true,presupuestos:[]}});
 app.w.CFR31Budget.open();
 assert.deepEqual(app.pages,['formPage']);
 const fiscal=app.w.CFFiscalCalc;
 assert.equal(app.$('cfR33QuoteValid').value,fiscal.addDays(isoToday(),30));
 assert.equal(app.$('cfR33QuoteState').value,'borrador');
 app.w.CFR31Budget.addQuoteMaterial({nombre:'Cable',cantidad:2,costeReal:3,precioCliente:10});
 const row=app.doc.querySelector('.cfR31MaterialRow');
 setValue(row.querySelector('.cfR33Vat'),'10','change');
 setValue(app.$('cfR31QuoteLabor'),'50');
 setValue(app.$('cfR33QuoteRet'),'15','change');
 const text=plain(app.$('cfR31Totals').textContent);
 // 20 € al 10 % + 50 € de mano de obra al 21 %: base 70, IVA 2 + 10,50, retención 15 % = 10,50.
 assert.match(text,/Base: 70,00 €/);assert.match(text,/IVA \(21%\): 10,50 €/);assert.match(text,/IVA \(10%\): 2,00 €/);
 assert.match(text,/Retención IRPF \(15%\): −10,50 €/);assert.match(text,/Total: 72,00 €/);
 assert.equal(app.w.CFR31Budget.readRows('cfR31QuoteMaterials')[0].ivaPorcentaje,'10');
 // La retención se queda como opción y el tipo de IVA propio de la mano de obra también.
 // Con la mano de obra también al 10 % solo queda un tipo: 70 + 7 de IVA − 10,50 de retención = 66,50.
 setValue(app.$('cfR33QuoteLaborVat'),'10','change');
 const single=plain(app.$('cfR31Totals').textContent);
 assert.match(single,/IVA \(10%\): 7,00 €/);assert.doesNotMatch(single,/IVA \(21%\)/);assert.match(single,/Total: 66,50 €/);
});

test('R33 una línea con datos inválidos avisa en pantalla sin romper el formulario',()=>{
 const app=makeApp({listarPresupuestos:{ok:true,presupuestos:[]}});
 app.w.CFR31Budget.open();
 app.w.CFR31Budget.addQuoteMaterial({nombre:'',cantidad:1,costeReal:0,precioCliente:5});
 assert.match(app.$('cfR31Totals').textContent,/Revisa el presupuesto/);
 setValue(app.doc.querySelector('.cfR31Name'),'Ya tiene nombre');
 assert.doesNotMatch(app.$('cfR31Totals').textContent,/Revisa el presupuesto/);
});

const savedQuotes=()=>[
 {id:'PRE-A',fecha:'2026-01-10',cliente:{nombre:'Cliente de prueba'},referencia:'Obra A',total:72,estado:'enviado',validoHasta:'2026-02-09',manoObra:50,ivaPorcentaje:21,materiales:[{nombre:'Cable',cantidad:2,costeReal:3,precioCliente:10,ivaPorcentaje:10}],manoObraIva:null,retencionPorcentaje:15},
 {id:'PRE-B',fecha:'2026-12-01',cliente:{nombre:'Otro cliente'},referencia:'Obra B',total:100,estado:'aceptado',validoHasta:'2999-12-31',manoObra:100,ivaPorcentaje:0,materiales:[]},
 {id:'PRE-C',fecha:'2026-03-01',cliente:{nombre:'Tercero'},referencia:'Obra C',total:10,estado:'facturado',facturaNumero:'F2026-010',manoObra:10,ivaPorcentaje:0,materiales:[]},
 {id:'PRE-D',fecha:'2026-03-01',cliente:{nombre:'Cuarto'},referencia:'Obra D',total:10,estado:'rechazado',manoObra:10,ivaPorcentaje:0,materiales:[]}
];
test('R33 lista de presupuestos: insignia de estado, caducado derivado y acciones según el estado',async()=>{
 const app=makeApp({listarPresupuestos:{ok:true,presupuestos:savedQuotes()}});
 app.w.CFR31Budget.open();await app.w.CFR31Budget.listSaved();
 const cards=[...app.doc.querySelectorAll('.cfR31SavedQuote')];assert.equal(cards.length,4);
 const badge=card=>card.querySelector('.cfR33Badge').className.match(/cfR33State_(\w+)/)[1];
 assert.deepEqual(cards.map(badge),['caducado','aceptado','facturado','rechazado']);
 const has=(card,label)=>[...card.querySelectorAll('button')].some(b=>b.textContent.includes(label));
 assert.ok(has(cards[0],'Convertir en factura'));assert.ok(has(cards[1],'Convertir en factura'));
 assert.ok(!has(cards[2],'Convertir en factura'),'Un presupuesto ya facturado no se vuelve a convertir');
 assert.ok(!has(cards[3],'Convertir en factura'),'Un presupuesto rechazado no se convierte');
 assert.ok(cards[0].querySelector('.cfR33StateSelect')&&!cards[2].querySelector('.cfR33StateSelect'),'Facturado es definitivo: sin selector de estado');
 assert.match(cards[0].textContent,/Válido hasta 09\/02\/2026/);assert.match(cards[2].textContent,/Factura F2026-010/);
});

test('R33 cambiar el estado desde la lista llama a la acción correcta y vuelve a leer la lista',async()=>{
 let list=savedQuotes();
 const app=makeApp({listarPresupuestos:()=>({ok:true,presupuestos:list}),actualizarEstadoPresupuesto:payload=>{list=list.map(q=>q.id===payload.id?{...q,estado:payload.estado}:q);return {ok:true,estado:payload.estado};}});
 app.w.CFR31Budget.open();await app.w.CFR31Budget.listSaved();
 const select=app.doc.querySelector('.cfR31SavedQuote .cfR33StateSelect');
 setValue(select,'aceptado','change');await tick();await tick();
 const update=app.calls.find(c=>c.accion==='actualizarEstadoPresupuesto');
 assert.deepEqual({id:update.id,estado:update.estado,facturaNumero:update.facturaNumero},{id:'PRE-A',estado:'aceptado',facturaNumero:''});
 const first=app.doc.querySelector('.cfR31SavedQuote .cfR33Badge');assert.match(first.className,/cfR33State_aceptado/);
 assert.match(app.$('cfR31Status').textContent,/Estado actualizado a «Aceptado»/);
});

test('R33 convertir en factura: precarga el formulario sin costes internos y no guarda nada',async()=>{
 const app=makeApp({listarPresupuestos:{ok:true,presupuestos:savedQuotes()}});
 app.w.CFR31Budget.open();await app.w.CFR31Budget.listSaved();
 const button=[...app.doc.querySelectorAll('.cfR31SavedQuote')[0].querySelectorAll('button')].find(b=>b.textContent.includes('Convertir'));
 const before=app.calls.length;button.click();
 assert.equal(app.prefills.length,1);
 const prefill=app.prefills[0];
 assert.deepEqual(prefill.lines.map(l=>[l.description,l.qty,l.price,l.vat]),[['Cable','2','10','10'],['Mano de obra','1','50','']]);
 assert.equal(prefill.vat,'21');assert.equal(prefill.mixed,true);assert.equal(prefill.retention,'15');assert.equal(prefill.client.nombre,'Cliente de prueba');
 assert.doesNotMatch(JSON.stringify(prefill),/costeReal|"3"|coste/i,'El coste interno nunca llega a la factura');
 assert.equal(app.calls.length,before,'Convertir no escribe nada en Google');
});

test('R33 tras emitir la factura el presupuesto pasa a «Facturado» solo si cliente e importe coinciden',async()=>{
 const app=makeApp({listarPresupuestos:{ok:true,presupuestos:savedQuotes()},actualizarEstadoPresupuesto:{ok:true}});
 app.w.CFR31Budget.open();await app.w.CFR31Budget.listSaved();
 const convert=()=>[...app.doc.querySelectorAll('.cfR31SavedQuote')[0].querySelectorAll('button')].find(b=>b.textContent.includes('Convertir')).click();
 convert();
 assert.equal(await app.w.CFR31Budget.afterInvoiceIssued('F2026-020',{tercero:'Otro cliente',total:72}),false,'Cliente distinto: no se toca el presupuesto');
 assert.equal(app.calls.filter(c=>c.accion==='actualizarEstadoPresupuesto').length,0);
 convert();
 assert.equal(await app.w.CFR31Budget.afterInvoiceIssued('F2026-020',{tercero:'CLIENTE DE PRUEBA',total:72.01}),true);
 const call=app.calls.find(c=>c.accion==='actualizarEstadoPresupuesto');
 assert.deepEqual({id:call.id,estado:call.estado,facturaNumero:call.facturaNumero},{id:'PRE-A',estado:'facturado',facturaNumero:'F2026-020'});
 assert.equal(await app.w.CFR31Budget.afterInvoiceIssued('F2026-021',{tercero:'CLIENTE DE PRUEBA',total:72}),false,'El vínculo se usa una sola vez');
});

test('R33 el texto de recordatorio usa los importes de cada línea redondeados y no falla con datos raros',()=>{
 const app=makeApp();
 const record={materialesDetalle:Array.from({length:3},(_,i)=>({nombre:'L'+i,cantidad:1.5,costeReal:1,precioCliente:0.33})),manoObra:0,ivaPorcentaje:21};
 const text=plain(app.w.CFR31Budget.breakdownText(record,1.81,0));
 assert.equal((text.match(/= 0,50 €/g)||[]).length,3);assert.match(text,/Total materiales: 1,50 €/);assert.match(text,/IVA \(21%\): 0,32 €/);
 assert.doesNotMatch(text,/costeReal|coste/i);
 // Datos antiguos que no se pueden recalcular: el texto sigue saliendo con los importes acordados.
 const broken=plain(app.w.CFR31Budget.breakdownText({materialesDetalle:[{nombre:'',cantidad:'x',precioCliente:'y'}],manoObra:10,ivaPorcentaje:'???'},50,10));
 assert.match(broken,/Total acordado: 50,00 €/);assert.match(broken,/Pendiente: 40,00 €/);
});

/* ------------------------------------------------------------------ */
/* Resumen trimestral                                                   */
/* ------------------------------------------------------------------ */
const invoices=[
 {tipo:'Facturación',emitida:true,fecha:'2026-02-10',base:1000,iva:210,ivaPorcentaje:21,total:1210},
 {tipo:'Facturación',emitida:true,fecha:'2026-05-12',base:500,iva:50,ivaPorcentaje:10,retencion:75,retencionPorcentaje:15,total:475},
 {tipo:'Borrador',estado:'BORRADOR',fecha:'2026-05-20',base:9999,iva:2099.79,ivaPorcentaje:21,total:12098.79},
 {tipo:'Facturación',fecha:'2026-05-30',base:200,iva:42,ivaPorcentaje:21,total:242}
];
const purchases=[
 {tipo:'Compra',fecha:'2026-01-15',base:300,iva:63,ivaPorcentaje:21,total:363},
 {tipo:'Compra',fecha:'2026-05-05',base:100,iva:10,ivaPorcentaje:10,total:110},
 {tipo:'Compra',fecha:'2025-12-31',base:777,iva:163.17,ivaPorcentaje:21,total:940.17}
];
const income={materialesDetalle:[{nombre:'Artículo',cantidad:2,costeReal:12,precioCliente:30}],manoObra:50,ivaPorcentaje:21,material:24,importePrevisto:133.1,fecha:'2026-04-10'};
const dataHandlers=()=>({syncRecords:{ok:true,compras:purchases,facturacion:invoices},listarIngresosPendientes:{ok:true,ingresos:[income]}});
const chooseQuarter=(app,year,quarter)=>{
 const y=app.$('cfR33Year'),q=app.$('cfR33Quarter');
 assert.ok([...y.options].some(o=>o.value===String(year)),'El año de los datos aparece en el selector');
 y.value=String(year);q.value=String(quarter);app.w.CFR33.quarterChanged();
};

test('R33 resumen trimestral: carga datos, calcula IVA e IRPF y muestra el aviso de que es orientativo',async()=>{
 const app=makeApp(dataHandlers());
 await app.w.CFR33.openQuarter();
 assert.deepEqual(app.pages,['formPage']);
 assert.match(app.$('formHeader').textContent,/RESUMEN TRIMESTRAL/);
 chooseQuarter(app,2026,2);
 const body=plain(app.$('cfR33ReportBody').textContent);
 assert.match(body,/2 facturas emitidas, 1 compras/);
 assert.match(body,/Total repercutido[\s\S]*92,00 €/);assert.match(body,/Total soportado[\s\S]*10,00 €/);
 assert.match(plain(app.$('cfR33ReportBody').querySelector('.cfR33Result').textContent),/82,00 €/);
 assert.match(plain(app.$('cfR33IrpfResult').textContent),/A ingresar en el modelo 130[\s\S]*|260,00/);
 assert.match(plain(app.$('formBody').textContent),/no sustituye a tu gestor/);
 assert.match(plain(app.$('formBody').textContent),/minoraciones/);
 assert.deepEqual(app.calls.map(c=>c.accion).sort(),['listarIngresosPendientes','syncRecords']);
});

test('R33 resumen trimestral: pagos anteriores se recalculan al teclear, se guardan por trimestre y no pierden el foco',async()=>{
 const app=makeApp(dataHandlers());
 await app.w.CFR33.openQuarter();chooseQuarter(app,2026,2);
 const input=app.$('cfR33Prev');input.focus();
 setValue(input,'30');
 assert.equal(app.doc.activeElement,input,'El campo sigue siendo el mismo: no se vuelve a pintar');
 assert.match(plain(app.$('cfR33IrpfResult').textContent),/155,00 €/);
 assert.equal(app.w.localStorage.getItem('cf_r33_130_BOOK_UI_2026_2'),'30');
 chooseQuarter(app,2026,3);assert.equal(app.$('cfR33Prev').value,'0');
 chooseQuarter(app,2026,2);assert.equal(app.$('cfR33Prev').value,'30');
 assert.match(plain(app.$('cfR33IrpfResult').textContent),/155,00 €/);
 setValue(app.$('cfR33Prev'),'-5');
 assert.match(app.$('cfR33Status').textContent,/pagos fraccionados anteriores/);
 assert.equal(app.w.localStorage.getItem('cf_r33_130_BOOK_UI_2026_2'),'30','Un valor inválido no se guarda');
});

test('R33 resumen trimestral: los ingresos independientes solo suman si se activa la casilla',async()=>{
 const app=makeApp(dataHandlers());
 await app.w.CFR33.openQuarter();chooseQuarter(app,2026,2);
 setValue(app.$('cfR33Prev'),'30');
 assert.match(plain(app.$('cfR33ReportBody').querySelector('.cfR33Result').textContent),/82,00 €/);
 app.$('cfR33IncludeIncomes').checked=true;app.w.CFR33.quarterChanged();
 assert.match(plain(app.$('cfR33ReportBody').querySelector('.cfR33Result').textContent),/105,10 €/);
 assert.match(plain(app.$('cfR33IrpfResult').textContent),/172,20 €/);
 assert.match(plain(app.$('cfR33ReportBody').textContent),/1 ingresos independientes/);
});

test('R33 resumen trimestral: sin conexión muestra el error y permite reintentar',async()=>{
 let fail=true;
 const app=makeApp({syncRecords:()=>{if(fail)throw Error('sin red');return {ok:true,compras:purchases,facturacion:invoices};},listarIngresosPendientes:{ok:true,ingresos:[]}});
 await app.w.CFR33.openQuarter();
 assert.match(app.$('cfR33Status').className,/err/);assert.match(app.$('cfR33Status').textContent,/No se han podido cargar los datos/);
 assert.equal(app.$('cfR33ReportBody').textContent,'');assert.equal(app.$('cfR33Reload').disabled,false);
 fail=false;await app.w.CFR33.reload();
 chooseQuarter(app,2026,2);
 assert.match(plain(app.$('cfR33ReportBody').textContent),/2 facturas emitidas/);assert.doesNotMatch(app.$('cfR33Status').className,/err/);
});

test('R33 periodo propuesto: el trimestre recién terminado en el primer mes de cada trimestre',()=>{
 const {w}=makeApp();
 const at=(y,m,d)=>w.CFR33.defaultPeriod(new Date(y,m-1,d));
 assert.deepEqual({...at(2027,1,10)},{year:2026,quarter:4});assert.deepEqual({...at(2026,4,15)},{year:2026,quarter:1});
 assert.deepEqual({...at(2026,7,20)},{year:2026,quarter:2});assert.deepEqual({...at(2026,10,5)},{year:2026,quarter:3});
 assert.deepEqual({...at(2026,5,15)},{year:2026,quarter:2});assert.deepEqual({...at(2026,12,15)},{year:2026,quarter:4});
});

/* ------------------------------------------------------------------ */
/* Copia de seguridad                                                   */
/* ------------------------------------------------------------------ */
const backupHandlers=(extra={})=>({
 syncRecords:{ok:true,compras:[{id:'C1',tipo:'Compra',total:10,_row:2,_key:'k1'}],facturacion:[{id:'F1',tipo:'Facturación',total:20,accessToken:'NO',_tab:'Facturas'}]},
 listarIngresosPendientes:{ok:true,ingresos:[{id:'I1',persona:'Cliente',foto:'data:image/png;base64,'+'A'.repeat(5000)}]},
 listarPresupuestos:{ok:true,presupuestos:[{id:'P1',total:5,password:'x'}]},
 listarClientes:{ok:true,clientes:[{nombre:'Cliente',cif:'P0000000G'}]},
 listarInventario:{ok:true,items:[]},listarTiposInventario:{ok:true,tipos:['Cable']},listarAgenda:{ok:true,eventos:[]},
 listarDocumentos:{ok:true,documentos:[]},listarFacturasMaterialProyecto:{ok:true,facturas:[]},
 listarTerceros:{ok:true,tiendas:['Tienda'],proveedores:[]},obtenerConfiguracion:{ok:true,configuracion:{cf_nombre:'Empresa',refresh_token:'NO'}},
 ...extra
});
function nativeShare(app){
 const writes=[],shares=[],deletes=[];
 app.w.CFFilesystem={writeFile:async o=>{writes.push(o);return {uri:'file:///cache/'+o.path};},getUri:async o=>({uri:'file:///cache/'+o.path}),deleteFile:async o=>{deletes.push(o);}};
 app.w.CFShare={share:async o=>{shares.push(o);}};app.w.CFDirectory={Cache:'CACHE'};
 return {writes,shares,deletes};
}
const decode=b64=>JSON.parse(Buffer.from(b64,'base64').toString('utf8'));

test('R33 copia de seguridad: contiene los datos, no contiene tokens ni claves internas y se comparte desde la caché',async()=>{
 const app=makeApp(backupHandlers());const native=nativeShare(app);
 app.w.localStorage.setItem('cf_invoice_config',JSON.stringify({name:'Empresa',taxId:'A1'}));
 app.w.localStorage.setItem('cf_google_token_x','TOKEN-LOCAL-NO-EXPORTAR');app.w.localStorage.setItem('cf_theme','light');
 app.w.localStorage.setItem('cf_r33_130_BOOK_UI_2026_2','30');
 const backup=await app.w.CFR33.exportBackup();
 assert.ok(backup);assert.equal(native.writes.length,1);assert.equal(native.shares.length,1);assert.equal(native.deletes.length,1,'El archivo temporal se borra');
 assert.match(native.writes[0].path,/^ControlFiscal_copia_\d{4}-\d{2}-\d{2}\.json$/);
 const file=decode(native.writes[0].data);
 assert.equal(file.aplicacion,'Control Fiscal');assert.equal(file.formato,1);assert.equal(file.version,'UI76-20261215-R33');
 assert.deepEqual({...file.resumen}.compras,1);assert.equal(file.resumen.facturas,1);assert.equal(file.resumen.clientes,1);
 assert.equal(file.datos.facturas[0].total,20);assert.equal(file.datos.compras[0]._row,undefined);assert.equal(file.datos.compras[0]._key,undefined);
 assert.equal(file.datos.ingresos_independientes[0].foto,'[imagen omitida en la copia]');
 assert.equal(file.ajustes_locales.cf_theme,'light');assert.deepEqual({...file.ajustes_locales.pagos_130_anteriores},{'2026_2':30});
 const raw=JSON.stringify(file);
 for(const forbidden of ['TOKEN-SECRETO-NO-EXPORTAR','TOKEN-LOCAL-NO-EXPORTAR','accessToken','refresh_token','"password"'])assert.ok(!raw.includes(forbidden),'La copia no debe incluir '+forbidden);
 assert.match(app.$('cfR33BackupStatus').textContent,/Copia compartida/);assert.match(app.$('cfR33BackupStatus').className,/ok/);assert.equal(app.$('cfR33BackupBtn').disabled,false);
});

test('R33 copia de seguridad: una sección opcional que falla se anota; una fiscal que falla cancela la copia',async()=>{
 const optional=makeApp(backupHandlers({listarAgenda:()=>{throw Error('Agenda no disponible');}}));const nativeOptional=nativeShare(optional);
 const backup=await optional.w.CFR33.exportBackup();
 assert.ok(backup);assert.deepEqual(Array.from(backup.omitidas,x=>x.seccion),['agenda']);assert.equal(backup.datos.agenda,undefined);
 assert.match(optional.$('cfR33BackupStatus').textContent,/No se pudieron leer: agenda/);assert.equal(nativeOptional.writes.length,1);

 const required=makeApp(backupHandlers({listarIngresosPendientes:()=>{throw Error('sin red');}}));const nativeRequired=nativeShare(required);
 assert.equal(await required.w.CFR33.exportBackup(),null);
 assert.equal(nativeRequired.writes.length,0,'No se entrega una copia con datos fiscales incompletos');
 assert.match(required.$('cfR33BackupStatus').textContent,/No se pudo crear la copia/);assert.match(required.$('cfR33BackupStatus').className,/err/);
 assert.equal(required.$('cfR33BackupBtn').disabled,false,'El botón vuelve a estar disponible para reintentar');
});

test('R33 copia de seguridad: pulsar dos veces solo crea un archivo y cancelar el menú no es un error',async()=>{
 const app=makeApp(backupHandlers());const native=nativeShare(app);
 const [first,second]=await Promise.all([app.w.CFR33.exportBackup(),app.w.CFR33.exportBackup()]);
 assert.ok(first);assert.equal(second,null);assert.equal(native.writes.length,1);
 app.w.CFShare.share=async()=>{throw Error('Share canceled');};
 assert.equal(await app.w.CFR33.exportBackup(),null);
 assert.match(app.$('cfR33BackupStatus').textContent,/Copia cancelada/);assert.doesNotMatch(app.$('cfR33BackupStatus').className,/err/);
});

test('R33 copia de seguridad en navegador: se descarga como archivo JSON',async()=>{
 const app=makeApp(backupHandlers());
 const clicks=[];app.w.URL.createObjectURL=blob=>{clicks.push(['blob',blob.type]);return 'blob:test';};app.w.URL.revokeObjectURL=()=>{};
 app.w.HTMLAnchorElement.prototype.click=function(){clicks.push(['click',this.download]);};
 const backup=await app.w.CFR33.exportBackup();
 assert.ok(backup);assert.deepEqual(clicks[0],['blob','application/json']);assert.match(clicks[1][1],/^ControlFiscal_copia_\d{4}-\d{2}-\d{2}\.json$/);
 assert.match(app.$('cfR33BackupStatus').textContent,/Copia descargada/);
});

test('R33 la copia de seguridad es de solo lectura: no llama a ninguna acción que escriba',async()=>{
 const app=makeApp(backupHandlers());nativeShare(app);
 await app.w.CFR33.exportBackup();
 const writers=/^(guardar|editar|eliminar|crear|emitir|enviar|vincular|actualizar|cambiar|ocultar|restaurar|registrar)/;
 assert.deepEqual(app.calls.map(c=>c.accion).filter(a=>writers.test(a)),[]);
 assert.ok(app.calls.length>=9);
});
