'use strict';
/* La aplicación COMPLETA (www/index.html con todos sus scripts) cargada en jsdom y manejada como lo haría una persona:
   formulario de factura con IVA mixto y retención, emisión, presupuesto → factura, ingreso independiente y pantallas nuevas.
   Solo se sustituyen las piezas nativas: Google Sheets/Drive (en memoria), jsPDF (falso) y los diálogos. */
const {test,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole,requestInterceptor}=require('jsdom');
const WWW=path.join(__dirname,'..','www');
const plain=s=>String(s).replace(/ /g,' ');
const tick=(ms=0)=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,label,limit=4000){const start=Date.now();for(;;){const value=await check();if(value)return value;if(Date.now()-start>limit)throw Error('Tiempo agotado esperando: '+label);await tick(10);}}

// La aplicación real tiene temporizadores propios: sin cerrar cada ventana el proceso de pruebas no termina.
const windows=[];
after(()=>{for(const w of windows){try{w.close();}catch(_){/* ya cerrada */}}});

function bootPage(){
 return new Promise((resolve,reject)=>{
  const errors=[],vc=new VirtualConsole();
  vc.on('jsdomError',e=>errors.push(String(e.message||e)+(e.detail?' '+e.detail:'')));
  vc.on('error',(...a)=>errors.push(a.map(String).join(' ')));
  const dom=new JSDOM(fs.readFileSync(path.join(WWW,'index.html'),'utf8'),{url:'https://app.test/index.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
   resources:{interceptors:[requestInterceptor(request=>{
    const name=new URL(request.url).pathname.replace(/^\//,''),file=path.join(WWW,name);
    // Solo se sirven los archivos reales de www/. Los dos paquetes que genera la compilación (inicio de sesión de Google y contactos) no existen en el repositorio.
    if(/\.(js|css)$/.test(name)&&fs.existsSync(file))return new Response(fs.readFileSync(file),{headers:{'Content-Type':name.endsWith('.css')?'text/css':'application/javascript'}});
    return new Response('',{status:404});
   })]},
   beforeParse(w){
    windows.push(w);
    w.TextEncoder=TextEncoder;w.scrollTo=()=>{};w.Element.prototype.scrollTo=function(){};w.Element.prototype.scrollIntoView=function(){};
    w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}}));
   }});
  dom.window.addEventListener('load',()=>resolve({w:dom.window,errors}));
  setTimeout(()=>reject(Error('La página no terminó de cargar')),20000);
 });
}

/* Libro de Google Sheets en memoria (lectura, adición y sustitución de filas) + piezas nativas falsas. */
async function app(){
 const {w,errors}=await bootPage();
 const doc=w.document,sheets={},account={id:'BOOK_PAGE_ABCDEFGHIJKLMNOPQRSTUVWXYZ',email:'page@example.com',token:'TOKEN'};
 const pdfs=[],uploads=[];
 w.CFGoogleAccount={...w.CFGoogleAccount,active:()=>account,bookId:()=>account.id,http:async(url,method='GET',body)=>{
  const m=decodeURIComponent(url.split('/values/')[1]?.split('?')[0]||'').match(/^'([^']+)'!(.+)$/);
  if(!m)throw Error('Llamada inesperada a Google: '+url);
  const rows=(sheets[m[1]]??=[]);
  if(method==='GET')return {values:rows.map(x=>[...x])};
  if(url.includes(':append')){rows.push(...body.values);return {updates:{updatedRange:`'${m[1]}'!A${rows.length}:C${rows.length}`}};}
  if(method==='PUT'){rows[Number(m[2].match(/A(\d+)/)?.[1])-1]=[...body.values[0]];return {ok:true};}
  throw Error('Método inesperado '+method);
 }};
 class FakePdf{constructor(){this.words=[];pdfs.push(this);}
  setFillColor(){} rect(){} setTextColor(){} setFontSize(){} setFont(){} line(){} setDrawColor(){} setLineWidth(){} addPage(){} setPage(){} addImage(){}
  getNumberOfPages(){return 1;} getTextWidth(s){return String(s).length*1.8;} splitTextToSize(s){return [String(s)];} text(t){this.words.push(String(t));}
  output(kind){return kind==='datauristring'?'data:application/pdf;base64,JVBERi0xLjQ=':new ArrayBuffer(3);}}
 w.CFjsPDF=FakePdf;
 w.CFGoogleUploads={upload:async(name)=>{uploads.push(name);return 'https://drive.google.com/file/d/FAKE'+uploads.length+'/view';}};
 w.confirm=()=>true;w.alert=()=>{};w.cfSuccessFeedback=async()=>{};w.showInvoiceToast=()=>{};w.showToastMessage=()=>{};
 w.localStorage.setItem('cf_invoice_config',JSON.stringify({name:'Emisor SL',taxId:'B12345678',address:'Calle Mayor 1',postalCode:'16001',city:'Cuenca',province:'Cuenca',phone:'',email:'',iban:''}));
 const act=payload=>w.CFGoogleData.action(payload);
 const $=id=>doc.getElementById(id);
 const fire=(el,event)=>el.dispatchEvent(new w.Event(event,{bubbles:true}));
 const type=(id,value,event='input')=>{const el=$(id);if(!el)throw Error('No existe #'+id);el.value=value;fire(el,event);};
 const typeIn=(el,value,event='input')=>{el.value=value;fire(el,event);};
 const addOption=(id,value)=>{const option=doc.createElement('option');option.value=value;option.textContent=value;$(id).appendChild(option);};
 const fillClient=(extra={})=>{const c={invClientName:'Cliente de prueba',invClientTaxId:'P0000000G',invClientAddress:'Calle B 2',invClientPostalCode:'16002',invClientCity:'Cuenca',invClientProvince:'Cuenca',...extra};for(const [id,v] of Object.entries(c))type(id,v);};
 const lineRows=()=>[...doc.querySelectorAll('#invoiceLines .invoiceLine')];
 const setLine=(index,description,qty,price,vat)=>{const row=lineRows()[index];typeIn(row.querySelector('.invoiceDesc'),description);typeIn(row.querySelector('.invoiceQty'),String(qty));typeIn(row.querySelector('.invoicePrice'),String(price));if(vat!==undefined)typeIn(row.querySelector('.invoiceLineVat'),String(vat),'change');};
 const mixed=on=>{const box=$('invoiceMixedVat');box.checked=on;fire(box,'change');};
 const money=id=>plain($(id).textContent);
 // Filas escritas en todo el libro (leer una hoja no cuenta: solo importa lo que se ha guardado).
 const written=()=>Object.values(sheets).reduce((n,rows)=>n+rows.length,0);
 return {w,doc,errors,sheets,account,pdfs,uploads,act,$,fire,type,typeIn,addOption,fillClient,lineRows,setLine,mixed,money,written};
}

test('R33 la aplicación completa carga sin errores de script (solo faltan los dos paquetes que genera la compilación)',async()=>{
 const {errors,w}=await app();
 const real=errors.filter(e=>!/google-login\.bundle\.js|contacts\.bundle\.js|no se pudo precargar|módulo nativo/i.test(e));
 assert.deepEqual(real,[],'Errores al cargar la página:\n'+real.join('\n'));
 for(const name of ['CFFiscalCalc','CFR31Budget','CFR33','CFGoogleData','CFInvoiceShare','recalcInvoice','openInvoiceForm','openPendingIncomeForm','CFR33InvoicePrefill'])assert.ok(w[name],name+' no está definido');
});

test('R33 pantallas nuevas: botón de resumen trimestral, copia de seguridad en Ajustes y limpieza al cerrar sesión',async()=>{
 const a=await app();
 assert.ok(a.doc.querySelector('#summaryPage button[onclick="CFR33.openQuarter()"]')||a.doc.querySelector('button[onclick="CFR33.openQuarter()"]'),'Falta el botón del resumen trimestral');
 assert.ok(a.doc.querySelector('#cfR33BackupBtn'),'Falta el botón de copia de seguridad en Ajustes');
 a.w.localStorage.setItem('cf_r33_130_BOOK_X_2026_2','30');a.w.localStorage.setItem('cf_theme','light');
 a.w.clearUserLocalCaches();
 assert.equal(a.w.localStorage.getItem('cf_r33_130_BOOK_X_2026_2'),null,'Al cerrar sesión se borran los datos fiscales locales de la R33');
 assert.equal(a.w.localStorage.getItem('cf_theme'),'light','Los ajustes de apariencia no se tocan');
});

test('R33 formulario de factura: IVA distinto por línea, retención y totales en pantalla',async()=>{
 const a=await app();a.w.openInvoiceForm();
 a.type('invoiceIvaPct','21','change');a.w.addInvoiceLine();
 a.setLine(0,'Material',2,50);a.setLine(1,'Servicio',1,80);
 // Un solo tipo, sin retención: 180 + 21 % = 217,80
 assert.equal(a.money('invoiceTotal'),'217,80 €');assert.equal(a.$('invoiceRetentionRow').hidden,true);assert.equal(a.$('invoiceVatBreakdown').hidden,true);
 // IVA mixto: 100 al 21 % + 80 al 10 % → IVA 29; retención del 15 % sobre la base (27)
 a.mixed(true);
 assert.ok(a.$('formBody').classList.contains('cfR33MixedVat'));
 a.setLine(0,'Material',2,50,21);a.setLine(1,'Servicio',1,80,10);
 a.type('invoiceRetention','15','change');
 assert.equal(a.money('invoiceBase'),'180,00 €');assert.equal(a.money('invoiceIva'),'29,00 €');assert.equal(a.money('invoiceTotal'),'182,00 €');
 assert.equal(a.$('invoiceRetentionRow').hidden,false);assert.equal(a.money('invoiceRetentionValue'),'−27,00 €');
 assert.equal(a.$('invoiceVatBreakdown').hidden,false);
 assert.match(a.money('invoiceVatBreakdown'),/IVA 21 % sobre 100,00 €: 21,00 €/);assert.match(a.money('invoiceVatBreakdown'),/IVA 10 % sobre 80,00 €: 8,00 €/);
 assert.deepEqual(a.lineRows().map(r=>plain(r.querySelector('.invoiceLineTotal').textContent)),['100,00 €','80,00 €']);
 // Apagar el interruptor: todas las líneas vuelven al IVA general (21 %); la retención sigue: 180 + 37,80 − 27 = 190,80
 a.mixed(false);
 assert.equal(a.$('invoiceVatBreakdown').hidden,true);assert.equal(a.money('invoiceIva'),'37,80 €');assert.equal(a.money('invoiceTotal'),'190,80 €');
 a.type('invoiceRetention','0','change');
 assert.equal(a.money('invoiceTotal'),'217,80 €');assert.equal(a.$('invoiceRetentionRow').hidden,true);
 // El descuento se aplica antes del IVA y de la retención: 10 % sobre 180 = 162 → IVA 34,02 → 196,02
 a.type('invoiceDiscount','10');
 assert.equal(a.money('invoiceBase'),'162,00 €');assert.equal(a.money('invoiceTotal'),'196,02 €');
});

test('R33 emitir una factura con IVA mixto y retención: se registra, se genera el PDF y el formulario queda limpio',async()=>{
 const a=await app();a.w.openInvoiceForm();
 a.fillClient();a.type('invoiceIvaPct','21','change');a.w.addInvoiceLine();a.mixed(true);
 a.setLine(0,'Material',2,50,21);a.setLine(1,'Servicio',1,80,10);a.type('invoiceRetention','15','change');
 a.w.emitInvoice();
 await until(()=>/emitida correctamente/.test(a.$('invoiceMsg')?.textContent||''),'mensaje de factura emitida');
 const issued=(await a.act({accion:'listarFacturasEmitidas'})).facturas;
 assert.equal(issued.length,1);const f=issued[0];
 assert.equal(f.total,182);assert.equal(f.retencion,27);assert.equal(f.retencionPorcentaje,15);assert.equal(f.ivaPorcentaje,21);
 assert.deepEqual(JSON.parse(JSON.stringify(f.ivaDesglose)),[{tipo:21,base:100,cuota:21},{tipo:10,base:80,cuota:8}]);
 const words=a.pdfs.flatMap(p=>p.words).join(' | ');
 for(const expected of ['IVA (21 %)','IVA (10 %)','Retención IRPF (15 %)','Material (IVA 21 %)','Servicio (IVA 10 %)'])assert.ok(words.includes(expected),'El PDF no contiene '+expected+'\n'+words);
 assert.ok(a.uploads.length>=1,'El PDF se sube a Drive');
 assert.equal(a.lineRows().length,1,'Formulario nuevo y vacío');assert.equal(a.$('invoiceMixedVat').checked,false);assert.equal(a.$('invoiceRetention').value,'0');
});

test('R33 una factura de un solo tipo y sin retención se emite igual que antes (sin campos nuevos)',async()=>{
 const a=await app();a.w.openInvoiceForm();
 a.fillClient();a.type('invoiceIvaPct','21','change');a.setLine(0,'Servicio',1,100);
 a.w.emitInvoice();
 await until(()=>/emitida correctamente/.test(a.$('invoiceMsg')?.textContent||''),'mensaje de factura emitida');
 const f=(await a.act({accion:'listarFacturasEmitidas'})).facturas[0];
 assert.equal(f.total,121);assert.equal(f.ivaDesglose,undefined);assert.equal(f.retencion,undefined);
 assert.ok(!a.pdfs.flatMap(p=>p.words).join(' ').includes('Retención'),'Sin retención no aparece su fila en el PDF');
});

test('R33 guardar un borrador con retención conserva la retención y no cuenta como factura emitida',async()=>{
 const a=await app();a.w.openInvoiceForm();
 a.fillClient();a.type('invoiceIvaPct','21','change');a.setLine(0,'Servicio',1,1000);a.type('invoiceRetention','15','change');
 a.w.saveInvoice();
 await until(()=>/Borrador guardado/.test(a.$('invoiceMsg')?.textContent||''),'borrador guardado');
 const synced=await a.act({accion:'syncRecords'});
 const draft=synced.facturacion.find(x=>x.estado==='BORRADOR');
 assert.ok(draft,'El borrador está en el libro');assert.equal(draft.retencion,150);assert.equal(draft.total,1060,'1000 + 210 de IVA − 150 de retención');
 assert.equal((await a.act({accion:'listarFacturasEmitidas'})).facturas.length,0);
});

test('R33 un importe o tipo fuera de rango muestra el motivo, no rompe el formulario y no llega a Google',async()=>{
 const a=await app();a.w.openInvoiceForm();
 a.fillClient();a.setLine(0,'Servicio',1,100);
 // IVA del 45 % (por encima del máximo del 30 %): la lista solo ofrece tipos válidos, así que se fuerza una opción.
 a.addOption('invoiceIvaPct','45');a.type('invoiceIvaPct','45','change');
 let result=a.w.recalcInvoice();
 assert.equal(result.error,'IVA fuera de rango.');
 assert.equal(a.$('invoiceMsg').textContent,'IVA fuera de rango.');assert.equal(a.$('invoiceMsg').className,'msg err');assert.equal(a.money('invoiceTotal'),'—');
 a.w.saveInvoice();await tick(20);
 assert.equal(a.$('invoiceMsg').textContent,'IVA fuera de rango.');
 a.w.emitInvoice();await tick(20);
 assert.equal(a.$('invoiceMsg').textContent,'IVA fuera de rango.');
 assert.equal(a.written(),0,'No se ha escrito nada en el libro: '+JSON.stringify(a.sheets));
 // Al corregir el valor el aviso desaparece y vuelven los importes.
 a.type('invoiceIvaPct','21','change');
 assert.equal(a.$('invoiceMsg').textContent,'');assert.equal(a.money('invoiceTotal'),'121,00 €');
 // Retención del 80 % (máximo 50 %).
 a.addOption('invoiceRetention','80');a.type('invoiceRetention','80','change');
 assert.equal(a.w.recalcInvoice().error,'Retención de IRPF fuera de rango.');
 a.type('invoiceRetention','0','change');
 // Una cantidad absurda tampoco rompe nada, ni siquiera al volver a abrir el formulario con ese borrador en memoria.
 a.setLine(0,'Servicio',1000000000,100);
 assert.equal(a.w.recalcInvoice().error,'Revisa la cantidad.');
 assert.doesNotThrow(()=>a.w.openInvoiceForm());
 assert.equal(a.$('invoiceMsg').textContent,'Revisa la cantidad.');
 a.setLine(0,'Servicio',1,100);
 assert.equal(a.$('invoiceMsg').textContent,'');assert.equal(a.money('invoiceTotal'),'121,00 €');
 assert.equal(a.written(),0);
});

test('R33 presupuesto guardado → factura: precarga el formulario, la retención poco habitual se conserva y el presupuesto pasa a Facturado',async()=>{
 const a=await app();
 const saved=await a.act({accion:'guardarPresupuesto',presupuesto:JSON.stringify({fecha:'2026-12-01',referencia:'Obra del salón',cliente:{nombre:'Cliente de prueba',cif:'P0000000G',direccion:'Calle B 2',cp:'16002',ciudad:'Cuenca',provincia:'Cuenca'},emisor:{name:'Emisor SL'},
  materiales:[{nombre:'Cable',cantidad:2,costeReal:3,precioCliente:10,ivaPorcentaje:10}],manoObra:50,ivaPorcentaje:21,retencionPorcentaje:12,observaciones:'Pago a 30 días'})});
 // Base 20 + 50 = 70; IVA 2 (10 % de 20) + 10,50 (21 % de 50) = 12,50; retención 12 % de 70 = 8,40 → 74,10
 assert.equal(saved.presupuesto.total,74.1);
 a.w.CFR31Budget.open();await a.w.CFR31Budget.listSaved();
 const button=[...a.doc.querySelectorAll('.cfR31SavedQuote button')].find(b=>b.textContent.includes('Convertir en factura'));assert.ok(button,'Falta el botón «Convertir en factura»');
 const before=JSON.stringify(a.sheets);
 button.click();
 assert.equal(JSON.stringify(a.sheets),before,'Convertir no escribe nada');
 assert.equal(a.$('formHeader').dataset.tipo,'FacturaCompleta');
 assert.equal(a.$('invClientName').value,'Cliente de prueba');assert.equal(a.$('invoiceNotes').value,'Pago a 30 días');
 assert.match(a.$('invReference').value,/Obra del salón/);
 assert.equal(a.$('invoiceMixedVat').checked,true);assert.ok(a.$('formBody').classList.contains('cfR33MixedVat'));
 assert.equal(a.$('invoiceRetention').value,'12','Una retención que no está en la lista se conserva');
 assert.deepEqual(a.lineRows().map(r=>[r.querySelector('.invoiceDesc').value,r.querySelector('.invoiceQty').value,r.querySelector('.invoicePrice').value,r.querySelector('.invoiceLineVat').value]),[['Cable','2','10','10'],['Mano de obra','1','50','']]);
 assert.equal(a.money('invoiceBase'),'70,00 €');assert.equal(a.money('invoiceIva'),'12,50 €');assert.equal(a.money('invoiceTotal'),'74,10 €');
 assert.doesNotMatch(a.$('formBody').innerHTML,/costeReal|Coste real|coste de material/i,'Ningún coste interno en la factura');
 assert.match(a.$('invoiceMsg').textContent,/nada se ha guardado ni emitido/);
 a.w.emitInvoice();
 await until(()=>/emitida correctamente/.test(a.$('invoiceMsg')?.textContent||''),'factura emitida desde el presupuesto');
 const invoice=(await a.act({accion:'listarFacturasEmitidas'})).facturas[0];
 assert.equal(invoice.total,saved.presupuesto.total,'La factura emitida coincide con el presupuesto');
 const quote=await until(async()=>{const list=(await a.act({accion:'listarPresupuestos'})).presupuestos;return list[0]?.estado==='facturado'?list[0]:null;},'presupuesto marcado como facturado');
 assert.equal(quote.facturaNumero,invoice.numeroFactura);
});

test('R33 ingreso independiente: IVA propio de la mano de obra, retención, margen sin IVA y guardado',async()=>{
 const a=await app();a.w.openPendingIncomeForm();
 a.type('pendingPerson','Cliente de prueba');a.type('pendingDate','2026-12-10');a.type('pendingService','Instalación');
 a.w.CFR31Budget.addIncomeMaterial({nombre:'Artículo',cantidad:2,costeReal:12,precioCliente:30});
 a.type('cfR31IncomeLabor','50');a.type('cfR32IncomeVAT','21');a.type('cfR33IncomeLaborVat','10','change');a.type('cfR33IncomeRet','15','change');
 // Venta 60 al 21 % (12,60) + mano de obra 50 al 10 % (5,00): base 110, IVA 17,60, retención 15 % de 110 = 16,50 → 111,10
 assert.equal(a.money('cfR32BaseValue'),'110,00 €');assert.equal(a.money('cfR32VATValue'),'17,60 €');
 assert.equal(a.$('cfR33RetentionRow').hidden,false);assert.equal(a.money('cfR33RetentionValue'),'−16,50 €');
 assert.equal(a.money('cfR32TotalValue'),'111,10 €');
 // Margen sin IVA: base − coste interno (24) = 86 → 78,2 % de la base
 assert.equal(a.money('cfR33MarginValue'),'86,00 € · 78,2 %');
 a.type('pendingPaymentState','pagada','change');
 assert.equal(a.money('pendingBenefitValue'),'86,00 €','Beneficio = base − coste: no cuentan ni el IVA ni la retención');
 a.w.savePendingIncome();
 await until(async()=>(await a.act({accion:'listarIngresosPendientes'})).ingresos.length>0,'ingreso guardado');
 const saved=(await a.act({accion:'listarIngresosPendientes'})).ingresos[0];
 assert.equal(saved.importePrevisto,111.1);assert.equal(saved.retencion,16.5);assert.equal(saved.manoObraIva,10);assert.equal(saved.beneficio,86);assert.equal(saved.cobrado,111.1);
});
