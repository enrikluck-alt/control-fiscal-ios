'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');

/* ---- Google Sheets simulado (solo lectura y adición, como el libro real) ---- */
function create(){
 const sheets={},account={id:'BOOK_R33_ABCDEFGHIJKLMNOPQRSTUVWXYZ',email:'test@example.org',token:'TOK_R33'};
 const root={crypto:{randomUUID:()=>Math.random().toString(36).slice(2)},CFGoogleAccount:{active:()=>account,http:async(url,method='GET',body)=>{
  const m=decodeURIComponent(url.split('/values/')[1]?.split('?')[0]||'').match(/^'([^']+)'!(.+)$/);
  assert.ok(m,'Expected Google Sheets request '+url);const rows=(sheets[m[1]]??=[]);
  if(method==='GET')return {values:rows.map(x=>[...x])};
  if(url.includes(':append')){rows.push(...body.values);return{updates:{updatedRange:`'${m[1]}'!A${rows.length}:C${rows.length}`}};}
  if(method==='PUT'){rows[Number(m[2].match(/A(\d+)/)?.[1])-1]=[...body.values[0]];return {ok:true};}
  throw Error('Unknown method '+method);
 }}};root.window=root;
 const ctx={window:root,Date,Intl,console,URLSearchParams};
 vm.runInNewContext(read('www/cf-invoice-numbering.js'),ctx);
 vm.runInNewContext(read('www/cf-fiscal-calc.js')+'\n'+read('www/cf-google-data.js'),ctx);
 return {root,sheets,action:root.CFGoogleData.action};
}
const issuer={name:'Emisor',taxId:'00000000T',address:'Ejemplo',postalCode:'16250',city:'Castillejo',province:'Cuenca'};
const client={nombre:'Cliente de prueba',cif:'P0000000G',direccion:'Ejemplo',cp:'16250',ciudad:'Castillejo',provincia:'Cuenca'};
const mixedLines=[{concepto:'Material',cantidad:2,precio:50,iva:21},{concepto:'Servicio',cantidad:1,precio:80,iva:10}];
const invoice=(extra={})=>({accion:'emitirFactura',tercero:client.nombre,base:180,iva:29,ivaPorcentaje:21,total:182,retencionPorcentaje:15,retencion:27,
 lineas:JSON.stringify(mixedLines),emisor:JSON.stringify(issuer),cliente:JSON.stringify(client),requestId:'R33-REQ-'+Math.random().toString(36).slice(2,12),...extra});

/* ---- Facturas ---- */
test('R33 factura con dos tipos de IVA y retención del 15 % se emite y conserva su desglose',async()=>{
 const {action,sheets}=create();
 const out=await action(invoice());assert.equal(out.ok,true);assert.ok(out.numeroFactura);
 const saved=(await action({accion:'listarFacturasEmitidas'})).facturas[0];
 assert.equal(saved.total,182);assert.equal(saved.retencion,27);assert.equal(saved.retencionPorcentaje,15);
 assert.deepEqual(JSON.parse(JSON.stringify(saved.ivaDesglose)),[{tipo:21,base:100,cuota:21},{tipo:10,base:80,cuota:8}]);
 assert.equal(sheets.CF_Facturas_Emitidas.length,1);
});

test('R33 una factura con retención cuyo total la ignora se rechaza y no gasta número',async()=>{
 const {action,sheets}=create();
 await assert.rejects(()=>action(invoice({total:209})),/importes de la factura no coinciden/);
 await assert.rejects(()=>action(invoice({iva:30})),/importes de la factura no coinciden/);
 await assert.rejects(()=>action(invoice({base:179})),/importes de la factura no coinciden/);
 assert.equal((sheets.CF_Facturas_Emitidas||[]).length,0);
 const first=await action(invoice());const second=await action(invoice());
 assert.notEqual(first.numeroFactura,second.numeroFactura);assert.equal(sheets.CF_Facturas_Emitidas.length,2);
});

test('R33 una factura de un solo tipo y sin retención sigue siendo válida y no guarda campos nuevos',async()=>{
 const {action}=create();
 const out=await action({accion:'emitirFactura',tercero:client.nombre,base:100,iva:21,ivaPorcentaje:21,total:121,lineas:JSON.stringify([{concepto:'Servicio',cantidad:1,precio:100}]),emisor:JSON.stringify(issuer),cliente:JSON.stringify(client),requestId:'R33-REQ-LEGACY-0001'});
 assert.equal(out.ok,true);
 const saved=(await action({accion:'listarFacturasEmitidas'})).facturas[0];
 assert.equal(saved.ivaDesglose,undefined);assert.equal(saved.retencion,undefined);assert.equal(saved.total,121);
});

test('R33 descuento con IVA mixto: el servidor recalcula por grupo y rechaza importes que no cuadran',async()=>{
 const {action}=create();
 const discounted={base:162,iva:26.1,total:188.1,retencionPorcentaje:0,retencion:0,descuento:10};
 const out=await action(invoice(discounted));assert.equal(out.ok,true);
 await assert.rejects(()=>action(invoice({...discounted,total:188.2})),/importes de la factura no coinciden/);
});

test('R33 borrador con varios tipos de IVA guarda el desglose y no cuenta como emitida',async()=>{
 const {action,sheets}=create();
 const out=await action({...invoice(),accion:'crearFactura'});assert.equal(out.ok,true);assert.equal(out.borrador,true);
 const synced=await action({accion:'syncRecords'});
 const draft=synced.facturacion.find(x=>x.estado==='BORRADOR');assert.ok(draft);assert.equal(draft.retencion,27);assert.equal(draft.ivaDesglose.length,2);
 assert.equal((sheets.CF_Facturas_Emitidas||[]).length,0);
});

test('R33 editar una factura antigua con varios tipos de IVA no permite cambiar su base',async()=>{
 const {action}=create();
 await action({...invoice(),accion:'crearFactura'});
 const synced=await action({accion:'syncRecords'});const draft=synced.facturacion.find(x=>x.estado==='BORRADOR');
 await assert.rejects(()=>action({accion:'editar',tipo:'Facturación',key:draft._key||draft.id,tab:'Facturas',base:500}),/varios tipos de IVA|No se encontró/);
});

/* ---- Presupuestos ---- */
const quote=(extra={})=>({fecha:'2026-12-15',referencia:'Obra',cliente:{nombre:'Cliente'},emisor:{name:'Empresa'},
 materiales:[{nombre:'Artículo',cantidad:2,costeReal:12,precioCliente:30,ivaPorcentaje:21}],manoObra:50,manoObraIva:10,ivaPorcentaje:21,retencionPorcentaje:15,...extra});

test('R33 presupuesto guarda validez, estado, IVA mixto y retención calculados en el servidor',async()=>{
 const {action}=create();
 const res=await action({accion:'guardarPresupuesto',presupuesto:JSON.stringify(quote({validoHasta:'2027-01-14',estado:'enviado',total:1,base:1}))});
 const q=res.presupuesto;
 assert.equal(q.base,110);assert.equal(q.iva,17.6);assert.equal(q.retencion,16.5);assert.equal(q.total,111.1);
 assert.equal(q.validoHasta,'2027-01-14');assert.equal(q.estado,'enviado');assert.equal(q.manoObraIva,10);
 assert.deepEqual(JSON.parse(JSON.stringify(q.ivaDesglose)),[{tipo:21,base:60,cuota:12.6},{tipo:10,base:50,cuota:5}]);
});

test('R33 presupuesto: fechas y estados inválidos se rechazan',async()=>{
 const {action}=create();
 const save=extra=>action({accion:'guardarPresupuesto',presupuesto:JSON.stringify(quote(extra))});
 await assert.rejects(()=>save({validoHasta:'mañana'}),/fecha de validez no es correcta/);
 await assert.rejects(()=>save({validoHasta:'2026-12-01'}),/anterior a la del presupuesto/);
 await assert.rejects(()=>save({estado:'inventado'}),/Estado de presupuesto no válido/);
 await assert.rejects(()=>save({estado:'facturado'}),/solo se asigna al emitir la factura/);
 await assert.rejects(()=>save({retencionPorcentaje:60}),/Retención de IRPF fuera de rango/);
 await assert.rejects(()=>save({ivaPorcentaje:''}),/porcentaje de IVA/);
 await assert.rejects(()=>save({manoObra:undefined}),/mano de obra/);
});

test('R33 estados de presupuesto: transiciones, número de factura obligatorio y facturado es definitivo',async()=>{
 const {action}=create();
 const {id}=await action({accion:'guardarPresupuesto',presupuesto:JSON.stringify(quote())});
 assert.equal((await action({accion:'listarPresupuestos'})).presupuestos[0].estado,'borrador');
 await action({accion:'actualizarEstadoPresupuesto',id,estado:'enviado'});
 await action({accion:'actualizarEstadoPresupuesto',id,estado:'rechazado'});
 await action({accion:'actualizarEstadoPresupuesto',id,estado:'aceptado'});
 assert.equal((await action({accion:'listarPresupuestos'})).presupuestos[0].estado,'aceptado');
 await assert.rejects(()=>action({accion:'actualizarEstadoPresupuesto',id,estado:'facturado'}),/número de la factura/);
 await assert.rejects(()=>action({accion:'actualizarEstadoPresupuesto',id,estado:'nada'}),/Estado de presupuesto no válido/);
 await assert.rejects(()=>action({accion:'actualizarEstadoPresupuesto',id:'NO-EXISTE',estado:'enviado'}),/no existe/);
 await action({accion:'actualizarEstadoPresupuesto',id,estado:'facturado',facturaNumero:'F2026-007'});
 const listed=(await action({accion:'listarPresupuestos'})).presupuestos[0];assert.equal(listed.estado,'facturado');assert.equal(listed.facturaNumero,'F2026-007');
 await assert.rejects(()=>action({accion:'actualizarEstadoPresupuesto',id,estado:'borrador'}),/ya facturado/);
 // Reguardar un presupuesto facturado no lo reabre.
 await action({accion:'guardarPresupuesto',presupuesto:JSON.stringify(quote({id,estado:'borrador'}))});
 assert.equal((await action({accion:'listarPresupuestos'})).presupuestos[0].estado,'facturado');
});

/* ---- Ingresos independientes ---- */
const income=(extra={})=>({id:'IP33',fecha:'2026-11-06',persona:'Cliente',servicio:'Servicio',materialesDetalle:[{nombre:'Artículo',cantidad:2,costeReal:12,precioCliente:30}],
 manoObra:50,manoObraIva:10,ivaPorcentaje:21,retencionPorcentaje:15,desgloseVersion:2,material:24,importePrevisto:111.1,cobrado:0,...extra});

test('R33 ingreso con IVA propio de la mano de obra y retención: total, desglose y beneficio sin IVA',async()=>{
 const {action}=create();
 await action({accion:'guardarIngresoPendiente',ingreso:JSON.stringify(income({cobrado:111.1}))});
 const saved=(await action({accion:'listarIngresosPendientes'})).ingresos[0];
 assert.equal(saved.importePrevisto,111.1);assert.equal(saved.retencion,16.5);assert.equal(saved.manoObraIva,10);
 assert.deepEqual(JSON.parse(JSON.stringify(saved.ivaDesglose)),[{tipo:21,base:60,cuota:12.6},{tipo:10,base:50,cuota:5}]);
 // 111,10 cobrados − 17,60 de IVA + 16,50 de retención − 24 de coste = 86,00 (= base 110 − coste 24).
 assert.equal(saved.beneficio,86);
});

test('R33 ingreso: un total que ignora la retención se rechaza y un cobro parcial prorratea IVA y retención',async()=>{
 const {action}=create();
 await assert.rejects(()=>action({accion:'guardarIngresoPendiente',ingreso:JSON.stringify(income({importePrevisto:127.6}))}),/desglose/);
 await action({accion:'guardarIngresoPendiente',ingreso:JSON.stringify(income({cobrado:55.55}))});
 const saved=(await action({accion:'listarIngresosPendientes'})).ingresos[0];
 // Mitad cobrada: 55,55 − 8,80 + 8,25 − 24 = 31,00.
 assert.equal(saved.beneficio,31);
});

test('R33 ingresos antiguos sin retención conservan sus importes',async()=>{
 const {action}=create();
 await action({accion:'guardarIngresoPendiente',ingreso:JSON.stringify({id:'OLD',fecha:'2026-11-06',persona:'Cliente',servicio:'Antiguo',materialesDetalle:[{nombre:'Artículo',cantidad:2,costeReal:12,precioCliente:30}],manoObra:50,ivaPorcentaje:21,desgloseVersion:2,material:24,importePrevisto:133.1,cobrado:133.1})});
 const saved=(await action({accion:'listarIngresosPendientes'})).ingresos[0];
 assert.equal(saved.importePrevisto,133.1);assert.equal(saved.retencion,0);assert.equal(saved.beneficio,86);
});

/* ---- PDF ---- */
function pdfHarness(){
 const instances=[];
 class Pdf{
  constructor(){this.words=[];instances.push(this);}
  setFillColor(){} rect(){} setTextColor(){} setFontSize(){} setFont(){} line(){} setDrawColor(){} setLineWidth(){}
  splitTextToSize(str){return [String(str)];}
  text(t){this.words.push(String(t));}
  addPage(){} getNumberOfPages(){return 1;} setPage(){} addImage(){}
  getTextWidth(s){return String(s).length*1.8;}
  output(kind){if(kind==='datauristring')return 'data:application/pdf;base64,JVBERi0xLjQ=';if(kind==='arraybuffer')return new ArrayBuffer(3);throw Error('Unexpected '+kind);}
 }
 const root={CFjsPDF:Pdf,localStorage:{getItem:()=>null},fetch:async()=>({ok:true,arrayBuffer:async()=>new Uint8Array([137,80,78,71]).buffer}),btoa:globalThis.btoa,navigator:{},console};
 root.window=root;vm.runInNewContext(read('www/cf-invoice-share.js'),{window:root,console,Blob,File:class {},TextEncoder,Uint8Array,ArrayBuffer,Intl,Date,Number});
 return {root,instances};
}
const pdfPayload=(extra={})=>({emisor:JSON.stringify(issuer),cliente:JSON.stringify(client),lineas:JSON.stringify(mixedLines),base:180,ivaPorcentaje:21,iva:29,total:182,descuento:0,
 ivaDesglose:[{tipo:21,base:100,cuota:21},{tipo:10,base:80,cuota:8}],retencionPorcentaje:15,retencion:27,...extra});

test('R33 PDF de factura: una fila de IVA por tipo, retención restando y tipo de IVA en cada concepto',async()=>{
 const {root,instances}=pdfHarness();
 await root.CFInvoiceShare.generate({numero:'CF-000001',fecha:'2026-12-15T10:00:00.000Z',emitida:true,payload:pdfPayload()});
 const text=instances[0].words.join(' | ');
 for(const expected of ['IVA (21 %)','IVA (10 %)','Retención IRPF (15 %)','Material (IVA 21 %)','Servicio (IVA 10 %)','TOTAL FACTURA'])assert.ok(text.includes(expected),'PDF sin '+expected+'\n'+text);
 assert.ok(instances[0].words.some(w=>/-.*27/.test(w)),'La retención debe verse restando');
 assert.ok(instances[0].words.some(w=>/182/.test(w)),'El total debe ser 182,00');
});

test('R33 PDF de factura de un solo tipo de IVA y sin retención no cambia su aspecto',async()=>{
 const {root,instances}=pdfHarness();
 await root.CFInvoiceShare.generate({numero:'CF-000002',fecha:'2026-12-15T10:00:00.000Z',emitida:true,payload:{emisor:JSON.stringify(issuer),cliente:JSON.stringify(client),lineas:JSON.stringify([{concepto:'Servicio',cantidad:2,precio:150}]),base:300,ivaPorcentaje:21,iva:63,total:363,descuento:0}});
 const text=instances[0].words.join(' | ');
 assert.ok(text.includes('IVA (21 %)'));assert.ok(!text.includes('Retención'));assert.ok(!text.includes('(IVA 21 %)'));
});

test('R33 PDF de presupuesto: «Válido hasta», cantidades y precios a céntimos que cuadran con el total de la línea',async()=>{
 const {root,instances}=pdfHarness();
 await root.CFInvoiceShare.generate({numero:'PRE-1',fecha:'2026-12-15T10:00:00.000Z',presupuesto:true,validoHasta:'2027-01-14',payload:{...pdfPayload({lineas:JSON.stringify([{concepto:'Cable',cantidad:1.5,precio:0.33}]),base:0.5,iva:0.1,ivaPorcentaje:21,total:0.6,ivaDesglose:undefined,retencion:0,retencionPorcentaje:0})}});
 const words=instances[0].words;
 assert.ok(words.some(w=>w.includes('Válido hasta: 14/01/2027')),'Falta la fecha de validez');
 assert.ok(words.some(w=>/0,50/.test(w)),'La línea 1,5 × 0,33 debe valer 0,50 €');
});
