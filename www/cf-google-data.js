/* Control Fiscal V76 — datos personales en Google Sheets.
   V2: diario de cambios APEND-ONLY en CF_Registros_v2.
   NO reescribe, limpia ni cambia el esquema de ninguna hoja antigua.
   Las facturas nuevas pueden guardarse como BORRADORES o registrarse como EMITIDAS
   en pestañas nuevas separadas. La app NO certifica cumplimiento de sistemas de facturación. */
(function(root){
'use strict';
const MARK='CFV76_GOOGLE_2', OLD_MARK='CFV76_GOOGLE_1', LEDGER='CF_Registros_v2';
const API='https://sheets.googleapis.com/v4/spreadsheets/';
const ISSUED_TAB='CF_Facturas_Emitidas',ISSUED_DOC_TAB='CF_Facturas_Documentos',ISSUED_ARCHIVE_TAB='CF_Facturas_Archivadas';
const PAYMENT_TAB='CF_EstadosCobro',PAYMENT_MARK='CF_ESTADO_COBRO_1';
const has=v=>v!==undefined&&v!==null&&String(v)!=='';
const num=v=>Number(v)||0;
const round3=v=>Math.round(v*1000)/1000;
/* Código de estantería: 2 o 3 letras (las del tipo de material: ALT, TRU, CAB…), un guion y seis caracteres sin I, L, O ni U
   (se confunden al leer o imprimir). Los códigos «CF-XXXXXX» de la R35 siguen siendo válidos. */
const CODE_RE=/^[A-Z]{2,3}-[0-9A-HJKMNP-TV-Z]{6}$/;
const canonCode=v=>String(v??'').toUpperCase().replace(/[^0-9A-Z]/g,'');
const CONTROL_CANON=new Set(['CFSUMAR','CFRESTAR']);   // códigos de control del escáner: ningún artículo puede llevarlos
function productCode(v){
 const c=canonCode(v);if(c.length<8||c.length>9||CONTROL_CANON.has(c))return '';
 const out=c.slice(0,c.length-6)+'-'+c.slice(-6);
 return CODE_RE.test(out)?out:'';
}
const CODE_KINDS=['qr','dm','c128'];
/* Existencias de un artículo (R37): el material propio tiene un MÁXIMO (las unidades que posee) y sumar nunca lo pasa; un consumible
   no tiene tope porque se puede comprar más. Un artículo anterior a la R37 (sin esos campos) tampoco lo tiene.
   Mismas reglas que cf-r35-core.js: la prueba r37-stock-limit comprueba que las dos coinciden. */
const isTrue=v=>v===true||v==='true'||v===1||v==='1'||v==='sí'||v==='si';
const stockMax=x=>isTrue(x&&x.consumible)?0:Math.max(0,round3(num(x&&x.maximo)));
function cleanStock(x){
 if(has(x.consumible))x.consumible=isTrue(x.consumible);else delete x.consumible;
 if(has(x.maximo)){const m=round3(num(String(x.maximo).replace(',','.')));if(m>0&&m<=1000000)x.maximo=m;else delete x.maximo;}else delete x.maximo;
 if(x.consumible===true)delete x.maximo;                  // un consumible no lleva tope
 const max=stockMax(x),qty=Math.max(0,round3(num(x.cantidad)));
 if(x.consumible===false&&!(max>0))throw Error('Indica cuántas unidades tienes en total (el máximo).');
 if(max>0&&qty>max)throw Error('La cantidad ('+qty+') no puede superar el máximo ('+max+'). Si has comprado más, sube también el máximo.');
 return x;
}
const DAY_RE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
/* Campos nuevos de la agenda (R35): preparación, aviso previo, precio y facturación. Si faltan, el evento sigue siendo válido. */
function cleanEvent(x){
 const day=String(x.fecha||'').slice(0,10);
 if(has(x.preparacion)){
  const d=String(x.preparacion).slice(0,10);
  if(!DAY_RE.test(d))throw Error('La fecha de preparación no es válida.');
  if(DAY_RE.test(day)&&d>day)throw Error('La preparación no puede ser posterior al día del evento.');
  x.preparacion=d;
 }else delete x.preparacion;
 if(has(x.avisoPrevioDias)){
  if(String(x.avisoPrevioDias)==='none')x.avisoPrevioDias='none';
  else{const n=Number(x.avisoPrevioDias);if(!Number.isInteger(n)||n<1||n>28)throw Error('El aviso previo debe ser de 1 a 28 días.');x.avisoPrevioDias=n;}
 }else delete x.avisoPrevioDias;
 if(has(x.precio)){
  const n=Number(String(x.precio).replace(',','.'));
  if(!Number.isFinite(n)||n<0||n>10000000)throw Error('El precio del evento no es válido.');
  x.precio=Math.round(n*100)/100;
 }else delete x.precio;
 if(has(x.precioIva)){
  const n=Number(x.precioIva);
  if(![21,10,4,0].includes(n))throw Error('El IVA del evento debe ser 21, 10, 4 o 0 %.');
  x.precioIva=n;
 }else delete x.precioIva;
 for(const f of ['precioIvaIncluido','facturado'])if(f in x){if(has(x[f]))x[f]=x[f]===true||x[f]==='true'||x[f]===1||x[f]==='1';else delete x[f];}
 for(const [f,max] of [['facturaNumero',60],['facturadoEn',30]])if(f in x){const v=has(x[f])?String(x[f]).trim().slice(0,max):'';if(v)x[f]=v;else delete x[f];}
 return x;
}
const now=()=>new Date().toISOString();
const ident=p=>p+'-'+(root.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2));
const parseJSON=(s,f={})=>{try{return typeof s==='string'?JSON.parse(s):s??f;}catch{return f;}};
const quote=t=>"'"+String(t).replace(/'/g,"''")+"'";
const range=(t,addr='A:U')=>encodeURIComponent(quote(t)+'!'+addr);
function session(){const s=root.CFGoogleAccount?.active();if(!s?.token||!s.id)throw Error('Inicia sesión con Google y selecciona un libro.');return s;}
function check(s){const current=root.CFGoogleAccount?.active();if(!current||current.email!==s.email||current.id!==s.id)throw Error('La cuenta ha cambiado. No se aplicaron los datos de otra sesión.');if(current.token!==s.token)s.token=current.token;}
async function api(s,path,method='GET',data){check(s);const result=await root.CFGoogleAccount.http(API+encodeURIComponent(s.id)+path,method,data,s.token);check(s);return result;}
async function read(s,tab){const r=await api(s,'/values/'+range(tab));return Array.isArray(r.values)?r.values:[];}
async function appendRows(s,tab,rows){return api(s,'/values/'+range(tab,'A:C')+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:rows});}
async function append(s,tab,row){return appendRows(s,tab,[row]);}
const missing=e=>/Unable to parse range|not found|does not exist|Cannot find range|HTTP 400/i.test(String(e.message||e));
async function maybeRead(s,tab){try{return await read(s,tab);}catch(e){if(missing(e))return [];throw e;}}
function legacy(tab,r,idx){
 if(!r.length||!has(r[0]))return null;
 if(tab==='Clientes'){
  if(r[0]==='Nombre / Empresa'||String(r[8]).toLowerCase()==='false')return null;
  return {nombre:r[0]||'',cif:r[1]||'',direccion:r[2]||'',cp:r[3]||'',ciudad:r[4]||'',provincia:r[5]||'',telefono:r[6]||'',email:r[7]||''};
 }
 if(tab==='Inventario'){
  if(r[0]==='ID')return null;
  return {id:r[0],actualizado:r[1]||'',articulo:r[2]||'',categoria:r[3]||'',cantidad:num(r[4]),unidad:r[5]||'unidades',minimo:num(r[6]),ubicacion:r[7]||'',estado:r[8]||'Disponible',notas:r[9]||''};
 }
 if(tab==='Agenda'){
  if(r[0]==='ID')return null;
  return {id:r[0],fecha:String(r[1]||'').slice(0,10),horaInicio:r[2]||'',horaFin:r[3]||'',evento:r[4]||'',cliente:r[5]||'',ubicacion:r[6]||'',llevar:r[7]||'',comentarios:r[8]||''};
 }
 if(['Ingresos independientes','Ingresos pendientes','Ingresos'].includes(tab)){
  if(r[0]==='ID')return null;
  return {id:r[0],fecha:r[1]||'',persona:r[2]||'',servicio:r[3]||'',material:num(r[4]),cobrado:num(r[5]),beneficio:num(r[6])};
 }
 if(tab==='Compras'||tab==='Facturación'){
  if(r[0]==='Fecha')return null;
  return {fecha:r[0]||'',tercero:r[1]||'',concepto:r[2]||'',base:num(r[3]),ivaPorcentaje:num(r[4]),iva:num(r[5]),total:num(r[6]),facturaUrl:r[7]||'',numeroFactura:r[8]||'',tipo:tab==='Compras'?'Compra':'Facturación'};
 }
 return null;
}
function objectRow(tab,row,index){
 const marker=String(row[0]||'');
 if(marker===OLD_MARK||marker==='CFV78_FORM_V1'){
  const obj=parseJSON(row[2],null);return obj&&typeof obj==='object'?{...obj,_row:index+1,_tab:tab,_key:'legacy:'+tab+':'+(index+1)}:null;
 }
 if(/^CFV78_/.test(marker))return null;
 if(index===0)return null;
 const old=legacy(tab,row,index);
 return old?{...old,_row:index+1,_tab:tab,_key:'legacy:'+tab+':'+(index+1)}:null;
}
async function ledger(s){
 const rows=await maybeRead(s,LEDGER),latest=new Map(),first=new Map();
 rows.forEach((r,i)=>{
  if(r[0]!==MARK||!r[1])return;
  const e=parseJSON(r[2],null);
  if(!e||typeof e!=='object'||!e.tab||!e.key||e.key!==r[1])return;
  if(!first.has(e.key))first.set(e.key,i+1);
  latest.set(e.key,{...e,_ledgerRow:i+1,_sourceRow:first.get(e.key)});
 });
 return latest;
}
async function items(s,tab,ledgerEntries){
 const rows=await maybeRead(s,tab);
 const found=new Map();
 rows.forEach((r,i)=>{const item=objectRow(tab,r,i);if(item)found.set(item._key,item);});
 const changes=ledgerEntries||await ledger(s);
 for(const change of changes.values()){
  if(change.tab!==tab)continue;
  const old=found.get(change.key);
  if(change.deleted){found.delete(change.key);continue;}
  if(!change.data||typeof change.data!=='object')continue;
  // La fila legacy conserva su identificador. Las filas nuevas usan índices negativos
  // para que un alta nunca colisione con una fila histórica de la misma pestaña.
  const originalRow=old?._row||((change.key.startsWith('legacy:'+tab+':'))?Number(change.key.slice(('legacy:'+tab+':').length)):null);
  found.set(change.key,{...change.data,_key:change.key,_tab:tab,_row:originalRow||-change._sourceRow});
 }
 return [...found.values()];
}
async function all(s,tabs){const changes=await ledger(s);const out=[];for(const tab of tabs)out.push(...await items(s,tab,changes));return out;}
async function revision(s,tab,key,data,deleted=false){
 if(!key)throw Error('No se puede actualizar un registro sin identificador.');
 const target=data&&typeof data==='object'?{...data}:{};
 for(const k of Object.keys(target))if(k.startsWith('_'))delete target[k];
 await append(s,LEDGER,[MARK,key,JSON.stringify({key,tab,deleted,data:target,at:now()})]);
}
/* Varios cambios en una sola petición (las filas se añaden juntas, o ninguna). */
async function revisions(s,tab,list){
 const rows=list.map(({key,data})=>{
  if(!key)throw Error('No se puede actualizar un registro sin identificador.');
  const target=data&&typeof data==='object'?{...data}:{};
  for(const k of Object.keys(target))if(k.startsWith('_'))delete target[k];
  return [MARK,key,JSON.stringify({key,tab,deleted:false,data:target,at:now()})];
 });
 if(rows.length)await appendRows(s,LEDGER,rows);
}
async function upsert(s,tab,obj,key='id',match,validate){
 const known=await items(s,tab);
 const found=known.find(x=>match?match(x):has(obj[key])&&String(x[key]||'')===String(obj[key]));
 const value={...obj};for(const field of Object.keys(value))if(field.startsWith('_'))delete value[field];
 if(validate)validate(known,found,value);
 const recordKey=found?._key||ident('new');
 await revision(s,tab,recordKey,value);
 return recordKey;
}
async function remove(s,tab,test){const found=(await items(s,tab)).find(test);if(found)await revision(s,tab,found._key,{},true);return {ok:true};}
async function config(s){const rows=await maybeRead(s,'Configuracion'),out={};for(const r of rows)if(has(r[0])&&r[0]!=='Clave')out[r[0]]=String(r[1]||'');return out;}
async function putConfig(s,object){
 const rows=await maybeRead(s,'Configuracion');
 for(const [key,value] of Object.entries(object)){
  const i=rows.findIndex(r=>r[0]===key),pair=[key,String(value??'')];
  if(i>=0)await api(s,'/values/'+range('Configuracion','A'+(i+1)+':B'+(i+1))+'?valueInputOption=RAW','PUT',{values:[pair]});
  else await api(s,'/values/'+range('Configuracion','A:B')+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[pair]});
 }
}
const inflightDrafts=new Map();
const inflightIssues=new Map();
async function issuedRecords(s){
 const [rows,files,archivedRows]=await Promise.all([maybeRead(s,ISSUED_TAB),maybeRead(s,ISSUED_DOC_TAB),maybeRead(s,ISSUED_ARCHIVE_TAB)]);
 const archived=new Map();for(const r of archivedRows)if(r[0]==='CF_ISSUED_ARCHIVE_1'&&r[1])archived.set(r[1],r[2]==='ocultar');
 const pdfs=new Map();for(const f of files)if(f[0]==='CF_PDF_1'&&f[1]&&/^https:\/\//.test(f[2]||''))pdfs.set(f[1],f[2]);
 return rows.map((r,index)=>{
  if(r[0]!=='CF_FACTURA_EMITIDA_1'||!r[1])return null;
  const doc=parseJSON(r[2],null);if(!doc||typeof doc!=='object')return null;
  const invoiceNumber=doc.numeroAsignado|| (doc.numbering&&root.CFInvoiceNumbering?root.CFInvoiceNumbering.format(doc.numbering,doc.sequenceIndex||index+1,doc.fecha):'CF-'+String(index+1).padStart(6,'0'));
  return {...doc,numeroFactura:invoiceNumber, facturaUrl:pdfs.get(invoiceNumber)||'',fila:index+1,emitida:true,archivada:!!archived.get(r[1]),tipo:'Facturación',estado:'EMITIDA',requestId:r[1],_tab:ISSUED_TAB};
 }).filter(Boolean);
}

// Estados de cobro en hoja separada, append-only; nunca modifica facturas emitidas.
async function paymentStates(s){
 const rows=await maybeRead(s,PAYMENT_TAB),latest=new Map();
 for(const row of rows){
  if(row[0]!==PAYMENT_MARK||!row[1])continue;
  const v=parseJSON(row[2],null);
  if(v&&['pendiente','parcial','pagada'].includes(v.estado))latest.set(String(row[1]),v);
 }
 return latest;
}
function paymentKey(rec,kind='factura'){
 const id=String(rec?.requestId||rec?.id||rec?._key||'');
 return id?kind+':'+id:'';
}
function paymentAttach(item,states,kind='factura'){
 const known=states.get(paymentKey(item,kind));
 const oldPaid=kind==='ingreso'&&Number(item.cobrado)>0;
 return {...item,estadoCobro:known?.estado||item.estadoCobro||(oldPaid?'pagada':'sin_indicar'),
  cobrado:kind==='ingreso'?(known?.cobrado===undefined?num(item.cobrado):num(known.cobrado)):num(known?.cobrado),
  correoCobro:known?.correo||item.correoCobro||item.cliente?.email||'',
  telefonoCobro:known?.telefono||item.telefonoCobro||item.cliente?.telefono||'',
  fechaCobro:known?.fechaCobro||''};
}

function fiscal(){if(!root.CFFiscalCalc)throw Error('No se ha cargado el módulo de cálculo fiscal.');return root.CFFiscalCalc;}
// R33: la validación usa EXACTAMENTE la misma fórmula que la app (cf-fiscal-calc.js).
function validateIncomeBreakdown(record){
 const FC=fiscal();
 const raw=record.materialesDetalle??[];
 if(!Array.isArray(raw)||raw.length>70)throw Error('Máximo 70 materiales por ingreso.');
 const c=FC.compute({lines:raw,labor:record.manoObra??0,laborVat:record.manoObraIva,vat:record.ivaPorcentaje??0,retention:record.retencionPorcentaje??0},{lineMessage:'Cada material requiere un nombre y una cantidad válida.'});
 if(Number(record.desgloseVersion)===2 && !c.lines.length && !c.labor)throw Error('Desglosa los materiales y/o la mano de obra antes de guardar.');
 if(c.hasBreakdown){
  if(Math.abs(c.realCost-num(record.material))>.011||Math.abs(c.total-num(record.importePrevisto))>.011)throw Error('El desglose no coincide con el coste interno ni con el total de venta, IVA y retención.');
 }
 const extra=FC.extras(c);
 // Las claves ausentes se devuelven explícitas para que una edición no arrastre valores antiguos.
 return {materialesDetalle:c.lines,manoObra:c.labor,ivaPorcentaje:c.generalVat,ivaDesglose:extra.ivaDesglose,retencionPorcentaje:extra.retencionPorcentaje??0,retencion:extra.retencion??0,manoObraIva:extra.manoObraIva};
}
// R33: comprueba que base, IVA, retención y total de una factura salen de sus propios conceptos.
function invoiceMath(p,lines){
 const FC=fiscal();
 const c=FC.compute({lines:lines.map(x=>({nombre:x.concepto,cantidad:x.cantidad,precioCliente:x.precio,ivaPorcentaje:x.iva})),vat:p.ivaPorcentaje,retention:p.retencionPorcentaje,discount:p.descuento},{requireNames:false,maxLines:500});
 if(Math.abs(c.base-num(p.base))>.02||Math.abs(c.iva-num(p.iva))>.02||Math.abs(c.total-num(p.total))>.02)
  throw Error('Los importes de la factura no coinciden con sus conceptos, descuento, IVA y retención. Revisa el formulario antes de guardar.');
 return {...FC.extras(c),totalBruto:c.totalBruto};
}
function verifyEmissionDoc(p){
 const issuer=parseJSON(p.emisor),client=parseJSON(p.cliente),lines=parseJSON(p.lineas,[]);
 for(const [name,obj] of [['Emisor',issuer],['Cliente',client]]){
  const fields=name==='Emisor'?['name','taxId','address','postalCode','city','province']:['nombre','cif','direccion','cp','ciudad','provincia'];
  if(fields.some(k=>!String(obj?.[k]||'').trim()))throw Error('Completa nombre, NIF/CIF, dirección, CP, ciudad y provincia del '+name.toLowerCase()+' antes de emitir.');
 }
 if(!Array.isArray(lines)||!lines.length||lines.some(x=>!x.concepto||!(num(x.cantidad)>0)||num(x.precio)<0))throw Error('La factura requiere conceptos, cantidades y precios correctos.');
 if(!(num(p.total)>0))throw Error('La factura debe tener un importe positivo.');
 // R33: los importes se comprueban antes de reservar ningún número de factura.
 invoiceMath(p,lines);
 return {issuer,client,lines};
}

async function action(p){
 const s=session(),a=String(p.accion||'');
 switch(a){
 case 'syncRecords':{
  const [result,states]=await Promise.all([Promise.all([all(s,['Compras','Facturas','Facturación']),issuedRecords(s)]),paymentStates(s)]);
  const normalized=[...result[0],...result[1]].map(x=>paymentAttach({...x,fila:x._row,fecha:x.fecha||now(),tipo:x.tipo||((x._tab==='Compras')?'Compra':'Facturación')},states));
  return {ok:true,compras:normalized.filter(x=>x.tipo==='Compra'),facturacion:normalized.filter(x=>x.tipo!=='Compra')};
 }
 case 'guardarRegistro':{
  const t=p.tipo==='Compra'?'Compras':'Facturas';
  const requestId=String(p.requestId||ident('REQ'));
  // Idempotencia: si un reintento sigue a una respuesta de red perdida, no crear dos compras.
  const existing=(await items(s,t)).find(x=>x.requestId===requestId);
  if(existing)return {ok:true,id:existing.id||'',repetida:true};
  const selectedDate=String(p.fecha||'').slice(0,10);
  if(p.fecha&&!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate))throw Error('La fecha de compra/factura no es válida.');
  let url='';if(p.archivoBase64)url=await root.CFGoogleUploads.upload(p.archivoNombre,p.archivoMime,p.archivoBase64,s);
  const obj={id:ident('REG'),requestId,fecha:selectedDate||now().slice(0,10),tipo:p.tipo==='Compra'?'Compra':'Facturación',tercero:p.tercero,concepto:p.concepto,base:num(p.base),ivaPorcentaje:num(p.ivaPorcentaje),iva:num(p.iva),total:num(p.total),facturaUrl:url,estadoCobro:p.tipo==='Compra'?'':(p.estadoCobro==='pagada'?'pagada':'pendiente')};
  await upsert(s,t,obj);return {ok:true,id:obj.id};
 }
 case 'crearFactura':{
  const key=String(p.requestId||ident('REQ'));
  const guard=s.id+':'+key;
  if(inflightDrafts.has(guard))return inflightDrafts.get(guard);
  const operation=(async()=>{
   const existing=(await all(s,['Facturas','Facturación'])).find(x=>x.requestId===key);
   if(existing)return {ok:true,numeroFactura:existing.numeroFactura||'',borrador:existing.estado==='BORRADOR',pdfGenerado:false,repetida:true};
   // Google Sheets no ofrece un contador fiscal atómico entre distintos dispositivos.
   // En ningún caso inventamos una numeración fiscal correlativa.
   const numeroFactura='BOR-'+new Date().getFullYear()+'-'+ident('ID').replace(/^ID-/,'').replace(/-/g,'').slice(0,20);
   const draftLines=parseJSON(p.lineas,[]);
   const math=Array.isArray(draftLines)&&draftLines.length?invoiceMath(p,draftLines):{};
   const doc={id:ident('FAC'),fecha:now(),tipo:'Borrador',estado:'BORRADOR',requestId:key,numeroFactura,
    tercero:p.tercero||'',concepto:p.concepto||'',base:num(p.base),ivaPorcentaje:num(p.ivaPorcentaje),iva:num(p.iva),total:num(p.total),
    ...(math.ivaDesglose?{ivaDesglose:math.ivaDesglose}:{}),...(math.retencionPorcentaje?{retencionPorcentaje:math.retencionPorcentaje,retencion:math.retencion}:{}),
    cliente:parseJSON(p.cliente),lineas:draftLines,emisor:parseJSON(p.emisor),descuento:num(p.descuento),observaciones:p.observaciones||'',referencia:String(p.referencia||'').trim().slice(0,140)};
   await upsert(s,'Facturas',doc);
   return {ok:true,numeroFactura,pdfGenerado:false,borrador:true,facturaEmitida:false};
  })();
  inflightDrafts.set(guard,operation);
  try{return await operation;}finally{inflightDrafts.delete(guard);}
 }
 case 'emitirFactura':{
  const key=String(p.requestId||'');if(key.length<10)throw Error('Falta el identificador de emisión.');
  const validation=verifyEmissionDoc(p);
  const guard=s.id+':ISSUE:'+key;
  if(inflightIssues.has(guard))return inflightIssues.get(guard);
  const issue=(async()=>{
   const existing=(await issuedRecords(s)).find(x=>x.requestId===key);
   if(existing)return {ok:true,numeroFactura:existing.numeroFactura,fecha:existing.fecha,facturaEmitida:true,repetida:true};
   // Solo una fila anexada en una pestaña DEDICADA por emisión. El número
   // corresponde a la posición de la fila que confirma Google Sheets.
   // No se sobrescriben las facturas previas y la serie CF es independiente
   // de los libros antiguos. No equivale a certificación RRSIF/VeriFactu.
   const preferences=(await config(s)).cf_invoice_numbering_v1;
   const numbering=preferences?root.CFInvoiceNumbering?.normalize(preferences):null;
   if(preferences&&!numbering)throw Error('La configuración de numeración no es válida. Corrígela antes de emitir.');
   // Serie y número son decisiones anteriores a la emisión. Si el usuario pide
   // un número personalizado, debe pertenecer al patrón configurado.
   const issuedAt=now(),history=await all(s,['Facturas','Facturación']),already=await issuedRecords(s);
   const issuedRows=await maybeRead(s,ISSUED_TAB);
   const currentNumbering=numbering||root.CFInvoiceNumbering?.DEFAULT;
   let nextIndex=issuedRows.length+1;
   if(currentNumbering&&root.CFInvoiceNumbering?.parseIndex){
    for(const invoice of already){
     const parsed=root.CFInvoiceNumbering.parseIndex(currentNumbering,invoice.numeroFactura,issuedAt);
     if(parsed!==null)nextIndex=Math.max(nextIndex,parsed+1);
    }
   }
   const requested=String(p.numeroSolicitado||'').trim();
   if(requested&&!/^[A-Za-z0-9_\-/.]{1,64}$/.test(requested))throw Error('Número solicitado no válido. Usa letras, números, guion, barra o punto.');
   let manualIndex=null;
   if(requested){
    if(!currentNumbering||!root.CFInvoiceNumbering?.parseIndex)throw Error('Configura la numeración en Ajustes antes de elegir un número.');
    manualIndex=root.CFInvoiceNumbering.parseIndex(currentNumbering,requested,issuedAt);
    if(manualIndex===null)throw Error('El número '+requested+' no coincide con la serie configurada en Ajustes ni con el año actual.');
   }
   const selectedIndex=manualIndex||nextIndex;
   const candidate=requested|| (numbering?root.CFInvoiceNumbering.format(numbering,selectedIndex,issuedAt):'CF-'+String(selectedIndex).padStart(6,'0'));
   const conflict=[...history,...already].find(x=>String(x.numeroFactura||'').toUpperCase()===candidate.toUpperCase());
   if(conflict)throw Error('El número '+candidate+' ya existe y está asignado a otra factura: '+String(conflict.tercero||'cliente no indicado').slice(0,80)+' ('+String(conflict.fecha||'sin fecha').slice(0,10)+'). No se ha emitido una factura duplicada.');
   if(manualIndex!==null&&manualIndex<nextIndex)throw Error('El número '+requested+' retrocede respecto a la siguiente numeración de la serie. No se pueden reutilizar posiciones de la secuencia.');
   const math=invoiceMath(p,validation.lines);
   const doc={id:ident('ISS'),fecha:issuedAt,tipo:'Facturación',estado:'EMITIDA',requestId:key,numbering,
    numeroAsignado:candidate,sequenceIndex:selectedIndex,
    tercero:p.tercero||validation.client.nombre,concepto:p.concepto||'',
    base:num(p.base),ivaPorcentaje:num(p.ivaPorcentaje),iva:num(p.iva),total:num(p.total),
    ...(math.ivaDesglose?{ivaDesglose:math.ivaDesglose}:{}),...(math.retencionPorcentaje?{retencionPorcentaje:math.retencionPorcentaje,retencion:math.retencion}:{}),
    cliente:validation.client,emisor:validation.issuer,lineas:validation.lines,descuento:num(p.descuento),observaciones:p.observaciones||'',referencia:String(p.referencia||'').trim().slice(0,140),estadoCobro:p.estadoCobro==='pagada'?'pagada':'pendiente'};
   const resp=await append(s,ISSUED_TAB,['CF_FACTURA_EMITIDA_1',key,JSON.stringify(doc)]);
   const matched=String(resp.updates?.updatedRange||'').match(/![A-Z]+(\d+)(?::|$)/);
   if(!matched){
    const reread=(await issuedRecords(s)).find(x=>x.requestId===key);
    if(!reread)throw Error('Google no devolvió la fila de la factura; comprueba el libro antes de reintentar para evitar duplicados.');
    return {ok:true,numeroFactura:reread.numeroFactura,fecha:reread.fecha,facturaEmitida:true};
   }
   const row=Number(matched[1]);
   if(!Number.isInteger(row)||row<1)throw Error('Fila de numeración no válida. Consulta el libro de Google.');
   try{const draft=(await items(s,'Facturas')).find(x=>x.requestId===key&&x.estado==='BORRADOR');if(draft)await revision(s,'Facturas',draft._key,{},true);}catch(e){console.warn('La factura está emitida, pero el borrador anterior sigue visible',e);}
   const invoiceNumber=doc.numeroAsignado;
   return {ok:true,numeroFactura:invoiceNumber,fecha:doc.fecha,facturaEmitida:true};
  })();
  inflightIssues.set(guard,issue);try{return await issue;}finally{inflightIssues.delete(guard);}
 }
 case 'listarFacturasEmitidas':return {ok:true,facturas:await issuedRecords(s)};
 case 'ocultarFacturaEmitida':case 'restaurarFacturaEmitida':{
  const requestId=String(p.requestId||'');
  if(!requestId)throw Error('No se puede identificar la factura.');
  const invoice=(await issuedRecords(s)).find(x=>x.requestId===requestId);
  if(!invoice)throw Error('Factura no encontrada en la cuenta actual.');
  const hide=a==='ocultarFacturaEmitida';
  if(!!invoice.archivada===hide)return {ok:true,repetido:true};
  await append(s,ISSUED_ARCHIVE_TAB,['CF_ISSUED_ARCHIVE_1',requestId,hide?'ocultar':'restaurar']);
  return {ok:true,archivada:hide};
 }
 case 'listarDocumentos':{
  return {ok:true,documentos:await items(s,'Documentos')};
 }
 case 'guardarDocumento':{
  const doc=typeof p.documento==='string'?parseJSON(p.documento):p.documento;
  if(!doc||!['carpeta','archivo'].includes(doc.tipo)||!String(doc.nombre||'').trim())throw Error('Nombre y tipo de documento obligatorios.');
  const nodes=await items(s,'Documentos');
  if(doc.parentId){const parent=nodes.find(x=>x.id===doc.parentId&&x.tipo==='carpeta');if(!parent)throw Error('La carpeta de destino ya no existe.');}
  if(doc.tipo==='archivo'&&!/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]{15,}\/view/.test(doc.url||''))throw Error('Adjunta un documento válido de tu Drive.');
  doc.id=String(doc.id||ident('DOC'));doc.nombre=String(doc.nombre).trim().slice(0,120);
  await upsert(s,'Documentos',doc);
  return {ok:true,id:doc.id};
 }
 case 'eliminarDocumento':{
  const id=String(p.id||''),nodes=await items(s,'Documentos');const target=nodes.find(x=>x.id===id);
  if(!target)return {ok:true,alreadyDeleted:true};
  if(nodes.some(x=>x.parentId===id))throw Error('Esta carpeta contiene elementos. Vacíala antes de eliminarla.');
  await revision(s,'Documentos',target._key,{},true);return {ok:true};
 }

 case 'registrarDocumentoFactura':{
  const no=String(p.numeroFactura||'');const url=String(p.url||'');
  if(!/^[A-Za-z0-9_\-/.]{1,64}$/.test(no)||!/^https:\/\/(drive\.google\.com|docs\.google\.com)\//.test(url))throw Error('Número o URL de PDF no válidos.');
  const exists=(await issuedRecords(s)).some(x=>x.numeroFactura===no);
  if(!exists)throw Error('No se encontró la factura emitida para guardar su PDF.');
  await append(s,ISSUED_DOC_TAB,['CF_PDF_1',no,url]);return {ok:true};
 }

 case 'listarTiposInventario':{
  const cfg=await config(s);const arr=parseJSON(cfg.cf_inventory_categories,[]);
  return {ok:true,tipos:Array.isArray(arr)?arr:[]};
 }
 case 'guardarTipoInventario':{
  const tipo=String(p.tipo||'').trim();if(!tipo||tipo.length>65)throw Error('El tipo de material debe tener entre 1 y 65 caracteres.');
  const cfg=await config(s),list=parseJSON(cfg.cf_inventory_categories,[]);
  const out=[...new Set([...(Array.isArray(list)?list:[]),tipo])];
  await putConfig(s,{cf_inventory_categories:JSON.stringify(out)});
  return {ok:true,tipos:out};
 }
 case 'editar':{
  const tabs=p.tab?[p.tab]:(p.tipo==='Compra'?['Compras']:['Facturas','Facturación']);
  for(const tab of tabs){
   const old=(await items(s,tab)).find(x=>p.key?x._key===String(p.key):x._row===num(p.fila));if(!old)continue;
   const tipo=old.tipo||p.tipo,ivaPorcentaje=num(p.ivaPorcentaje||old.ivaPorcentaje);
   if(p.facturaUrl&&!/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+\/view/.test(String(p.facturaUrl)))throw Error('El adjunto debe estar guardado en Google Drive.');
   // R33: una factura con varios tipos de IVA no se recalcula con un único porcentaje.
   const multiRate=tipo!=='Compra'&&Array.isArray(old.ivaDesglose)&&old.ivaDesglose.length>1;
   if(multiRate&&p.base!==undefined&&Math.abs(num(p.base)-num(old.base))>0.005)throw Error('Esta factura tiene varios tipos de IVA: no se pueden cambiar sus importes desde aquí. Crea una factura nueva desde Facturación.');
   const retentionPct=tipo==='Compra'?0:num(old.retencionPorcentaje);
   const base=tipo==='Compra'?num(p.total||old.total)/(1+ivaPorcentaje/100):num(p.base||old.base);
   let total=tipo==='Compra'?num(p.total||old.total):base*(1+ivaPorcentaje/100);
   let iva=total-base,retention=0;
   if(multiRate){total=num(old.total);iva=num(old.iva);}
   else if(tipo!=='Compra'){const FC=fiscal();iva=FC.round2(base*ivaPorcentaje/100);retention=FC.round2(base*retentionPct/100);total=FC.round2(base+iva-retention);}
   const updated={...old,...p,tipo,base:Number(multiRate?num(old.base):base.toFixed(2)),ivaPorcentaje:multiRate?num(old.ivaPorcentaje):ivaPorcentaje,iva:Number(iva.toFixed(2)),total:Number(total.toFixed(2)),...(retentionPct>0&&!multiRate?{retencionPorcentaje:retentionPct,retencion:retention}:{})};
   ['accion','_row','_tab','_key','fila','tab'].forEach(k=>delete updated[k]);
   await revision(s,tab,old._key,updated);return {ok:true};
  }
  throw Error('No se encontró el registro para editar.');
 }
 case 'eliminar':{
  const tabs=p.tab?[p.tab]:(p.tipo==='Compra'?['Compras']:['Facturas','Facturación']);
  for(const tab of tabs){
   const old=(await items(s,tab)).find(x=>p.key?x._key===String(p.key):x._row===num(p.fila));
   if(old){await revision(s,tab,old._key,{},true);return {ok:true,key:old._key};}
  }
  // Un registro borrado previamente devuelve éxito idempotente si la tumba existe.
  if(p.key){const changes=await ledger(s);const gone=changes.get(String(p.key));if(gone?.deleted&&tabs.includes(gone.tab))return {ok:true,alreadyDeleted:true};}
  throw Error('El registro no aparece en este libro. Actualiza la lista antes de intentar borrarlo de nuevo.');
 }
 case 'listarClientes':return {ok:true,clientes:await items(s,'Clientes')};
 case 'guardarCliente':{
  const c=parseJSON(p.cliente);if(!c.nombre||!c.cif)throw Error('Indica nombre y CIF/NIF del cliente.');
  await upsert(s,'Clientes',c,'cif',x=>Boolean(x.cif)&&String(x.cif).toLowerCase()===String(c.cif).toLowerCase());
  return {ok:true,clientes:await items(s,'Clientes')};
 }
 case 'editarCliente':{
  const c=parseJSON(p.cliente);
  if(!c.nombre||!c.cif)throw Error('El cliente necesita nombre y NIF/CIF.');
  const clients=await items(s,'Clientes');
  const original=clients.find(x=>(p.originalKey&&x._key===p.originalKey)||(p.originalCif&&String(x.cif||'').toLocaleLowerCase('es')===String(p.originalCif).toLocaleLowerCase('es')));
  if(!original)throw Error('No se encontró el cliente original. Actualiza la lista antes de editar.');
  if(clients.some(x=>x._key!==original._key&&String(x.cif||'').toLocaleLowerCase('es')===String(c.cif).toLocaleLowerCase('es')))
    throw Error('Ya existe otro cliente con ese NIF/CIF.');
  await revision(s,'Clientes',original._key,{...original,...c});
  return {ok:true,clientes:await items(s,'Clientes')};
 }
 case 'eliminarCliente':{
  const clients=await items(s,'Clientes');
  const old=clients.find(x=>p.key?x._key===String(p.key):Boolean(p.cif)&&String(x.cif||'').toLocaleLowerCase('es')===String(p.cif).toLocaleLowerCase('es'));
  if(!old)throw Error('No se encontró el cliente en la cuenta actual. Actualiza el listado.');
  await revision(s,'Clientes',old._key,{},true);
  return {ok:true,clientes:await items(s,'Clientes')};
 }
 case 'listarInventario':return {ok:true,items:await items(s,'Inventario')};
 case 'guardarInventario':{
  const x=parseJSON(p.item);if(!x.articulo)throw Error('Indica un artículo.');if(!x.id)x.id=ident('INV');
  if(has(x.codigo)){
   x.codigo=productCode(x.codigo);if(!x.codigo)throw Error('El código del artículo no es válido.');
  }
  // Símbolo del artículo (R36): QR, DataMatrix o código de barras. Si no se indica, se imprime el de respaldo.
  if(has(x.codigoTipo)){
   x.codigoTipo=String(x.codigoTipo);if(!CODE_KINDS.includes(x.codigoTipo))throw Error('El tipo de código no es válido.');
  }else delete x.codigoTipo;
  cleanStock(x);   // R37: material propio (con máximo) o consumible (sin tope)
  await upsert(s,'Inventario',x,'id',undefined,(known,found)=>{
   const other=has(x.codigo)&&known.find(k=>k!==found&&String(k.id)!==String(x.id)&&canonCode(k.codigo)===canonCode(x.codigo));
   if(other)throw Error('Ese código ya pertenece a «'+(other.articulo||'otro artículo')+'».');
  });
  return {ok:true,id:x.id};
 }
 case 'eliminarInventario':return remove(s,'Inventario',x=>String(x.id)===String(p.id));
 case 'ajustarInventario':{
  /* Movimientos de stock hechos con el escáner: [{id,delta}]. Se agrupan por artículo, se leen los datos una sola vez y
     todas las revisiones se añaden en una única petición. La cantidad no baja de 0.
     `lote` identifica el envío: si la respuesta se pierde y la app lo repite, un artículo que ya recibió ese lote no se suma dos veces. */
  const lote=String(p.lote||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40);
  const list=parseJSON(p.ajustes,[]);
  if(!Array.isArray(list)||!list.length)throw Error('No hay movimientos de stock que aplicar.');
  if(list.length>500)throw Error('Demasiados movimientos a la vez.');
  const net=new Map();
  for(const a of list){
   const id=String(a&&a.id||''),delta=Number(a&&a.delta);
   if(!id||!Number.isFinite(delta)||Math.abs(delta)>100000)throw Error('Movimiento de stock no válido.');
   net.set(id,(net.get(id)||0)+delta);
  }
  const known=await items(s,'Inventario'),batch=[],done=[],notFound=[];
  for(const [id,delta] of net){
   const old=known.find(k=>String(k.id)===id);
   if(!old){notFound.push(id);continue;}
   const before=round3(num(old.cantidad)),seen=Array.isArray(old.lotes)?old.lotes.map(String):[];
   if(lote&&seen.includes(lote)){   // este envío ya se aplicó antes: se devuelve el stock actual sin sumar otra vez
    done.push({id,articulo:old.articulo||'',antes:before,cantidad:before,minimo:num(old.minimo),unidad:old.unidad||'',repetido:true});
    continue;
   }
   // R37: en el material propio, sumar nunca pasa del máximo (si ya hubiera de más, no se toca lo que hay).
   const max=stockMax(old);
   let after=Math.max(0,round3(before+delta));
   const limited=delta>0&&max>0&&after>Math.max(before,max);
   if(limited)after=Math.max(before,max);
   if(after!==before||lote)batch.push({key:old._key,data:{...old,cantidad:after,...(lote?{lotes:[...seen,lote].slice(-8)}:{})}});
   done.push({id,articulo:old.articulo||'',antes:before,cantidad:after,minimo:num(old.minimo),unidad:old.unidad||'',...(max>0?{maximo:max}:{}),...(limited?{limitado:true}:{})});
  }
  await revisions(s,'Inventario',batch);
  return {ok:true,items:done,notFound};
 }
 case 'guardarCodigosInventario':{
  /* Asigna el código de estantería a varios artículos de una vez: [{id,codigo}]. Los repetidos se rechazan. */
  const list=parseJSON(p.codigos,[]);
  if(!Array.isArray(list)||!list.length)throw Error('No hay códigos que guardar.');
  if(list.length>500)throw Error('Demasiados códigos a la vez.');
  const known=await items(s,'Inventario'),used=new Map(),batch=[],assigned=[],rejected=[];
  for(const k of known)if(has(k.codigo))used.set(canonCode(k.codigo),String(k.id));
  for(const a of list){
   const id=String(a&&a.id||''),code=productCode(a&&a.codigo),old=known.find(k=>String(k.id)===id);
   if(!old){rejected.push({id,motivo:'No existe el artículo.'});continue;}
   if(!code){rejected.push({id,motivo:'Código no válido.'});continue;}
   if(has(old.codigo)&&canonCode(old.codigo)===canonCode(code)){assigned.push({id,codigo:productCode(old.codigo)});continue;}
   const owner=used.get(canonCode(code));
   if(owner&&owner!==id){rejected.push({id,motivo:'Código repetido.'});continue;}
   used.set(canonCode(code),id);batch.push({key:old._key,data:{...old,codigo:code}});assigned.push({id,codigo:code});
  }
  await revisions(s,'Inventario',batch);
  return {ok:true,asignados:assigned,rechazados:rejected};
 }
 case 'guardarLimitesInventario':{
  /* R37 · Marca de una vez varios artículos como material propio (con máximo) o como consumibles (sin tope): [{id,consumible,maximo}].
     Cada artículo se valida por separado: los que no se pueden cambiar se devuelven en `rechazados` y el resto se guarda. */
  const list=parseJSON(p.limites,[]);
  if(!Array.isArray(list)||!list.length)throw Error('No hay artículos que cambiar.');
  if(list.length>500)throw Error('Demasiados artículos a la vez.');
  const known=await items(s,'Inventario'),batch=[],done=[],rejected=[];
  for(const a of list){
   const id=String(a&&a.id||''),old=known.find(k=>String(k.id)===id);
   if(!old){rejected.push({id,motivo:'No existe el artículo.'});continue;}
   const next={...old,consumible:isTrue(a.consumible)};
   if(next.consumible)delete next.maximo;else next.maximo=a.maximo;
   try{cleanStock(next);}catch(e){rejected.push({id,motivo:e.message});continue;}
   batch.push({key:old._key,data:next});
   done.push({id,consumible:next.consumible,...(next.maximo?{maximo:next.maximo}:{})});
  }
  await revisions(s,'Inventario',batch);
  return {ok:true,asignados:done,rechazados:rejected};
 }
 case 'listarAgenda':return {ok:true,eventos:await items(s,'Agenda')};
 case 'guardarEvento':{
  const x=parseJSON(p.evento);if(!x.evento||!x.fecha)throw Error('Indica evento y fecha.');if(!x.id)x.id=ident('EV');
  cleanEvent(x);
  await upsert(s,'Agenda',x);return {ok:true,id:x.id};
 }
 case 'eliminarEvento':return remove(s,'Agenda',x=>String(x.id)===String(p.id));
 case 'listarFacturasMaterialProyecto':return {ok:true,facturas:await items(s,'CF_Material_Facturas')};
 case 'guardarFacturaMaterialProyecto':{
  const x=parseJSON(p.factura);
  if(!x.proyecto||!x.proveedor||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(x.fecha||'')))throw Error('Indica proyecto, proveedor y fecha válida.');
  if(!(num(x.importe)>0)||!/^https:\/\/drive\.google\.com\//.test(String(x.documentoUrl||'')))throw Error('Indica importe y adjunta una factura en Drive.');
  x.id=ident('MAT');x.creado=now();x.proyecto=String(x.proyecto).trim().slice(0,120);x.proveedor=String(x.proveedor).trim().slice(0,120);x.importe=num(x.importe);
  await upsert(s,'CF_Material_Facturas',x);return {ok:true,id:x.id};
 }
 case 'editarFacturaMaterialProyecto':{
  const old=(await items(s,'CF_Material_Facturas')).find(x=>String(x.id)===String(p.id||''));
  if(!old)throw Error('No se encuentra la factura de material de esta cuenta.');
  const x=parseJSON(p.factura),fecha=String(x.fecha||'').slice(0,10),importe=Number(x.importe);
  if(!x.proyecto||!x.proveedor||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fecha)||!Number.isFinite(importe)||importe<=0)throw Error('Revisa proyecto, proveedor, fecha e importe.');
  const url=String(x.documentoUrl||old.documentoUrl||'');
  if(!/^https:\/\/drive\.google\.com\//.test(url))throw Error('Falta un justificante válido.');
  await revision(s,'CF_Material_Facturas',old._key,{...old,proyecto:String(x.proyecto).trim().slice(0,120),proveedor:String(x.proveedor).trim().slice(0,120),fecha,importe,documentoUrl:url});
  return {ok:true,id:old.id};
 }
 case 'listarIngresosPendientes':{const [income,states]=await Promise.all([all(s,['Ingresos','Ingresos independientes','Ingresos pendientes']),paymentStates(s)]);return {ok:true,ingresos:income.map(x=>paymentAttach(x,states,'ingreso'))};}
 case 'guardarIngresoPendiente':{
  const x=parseJSON(p.ingreso);
  if(!x.persona||!x.servicio)throw Error('Indica persona y servicio.');
  if(!x.id)x.id=ident('IP');
  if(!x.fecha)x.fecha=now().slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(x.fecha).slice(0,10)))throw Error('Indica la fecha del servicio.');
  x.importePrevisto=num(x.importePrevisto||x.cobrado);
  x.material=num(x.material);
  if(x.importePrevisto<=0||x.material<0)throw Error('Revisa los importes del ingreso.');
  const paid=num(x.cobrado);
  if(!Number.isFinite(paid)||paid<0||paid>100000000)throw Error('El importe cobrado no es válido.');
  x.cobrado=paid;
  x.estadoCobro=x.cobrado<=0?'pendiente':x.cobrado>=x.importePrevisto?'pagada':'parcial';
  Object.assign(x,validateIncomeBreakdown(x));
  x.beneficio=fiscal().incomeProfit(x,x.cobrado);
  x.excedente=Math.round(Math.max(0,x.cobrado-x.importePrevisto)*100)/100;
  await upsert(s,'Ingresos',x);return {ok:true,id:x.id};
 }
 case 'editarIngresoIndependiente':{
  const originalId=String(p.id||''),fields=parseJSON(p.ingreso),keys=['Ingresos','Ingresos independientes','Ingresos pendientes'];
  let tab='',record=null;
  for(const name of keys){record=(await items(s,name)).find(x=>String(x.id)===originalId);if(record){tab=name;break;}}
  if(!record)throw Error('No se encontró el ingreso en la cuenta actual.');
  const persona=String(fields.persona||'').trim().slice(0,150),servicio=String(fields.servicio||'').trim().slice(0,200),fecha=String(fields.fecha||'').slice(0,10);
  const importePrevisto=Number(fields.importePrevisto),material=Number(fields.material),cobrado=Number(fields.cobrado);
  if(!persona||!servicio||!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||!Number.isFinite(importePrevisto)||importePrevisto<=0||!Number.isFinite(material)||material<0||!Number.isFinite(cobrado)||cobrado<0||cobrado>100000000)throw Error('Comprueba fecha, descripción y pagos.');
  const breakdown=validateIncomeBreakdown(fields);
  const patch={...record,...breakdown,persona,servicio,fecha,importePrevisto,material,cobrado,excedente:Math.round(Math.max(0,cobrado-importePrevisto)*100)/100,beneficio:fiscal().incomeProfit({...record,...breakdown,importePrevisto,material},cobrado),estadoCobro:cobrado===0?'pendiente':cobrado>=importePrevisto?'pagada':'parcial',correoCobro:String(fields.correoCobro||'').trim().slice(0,180),telefonoCobro:String(fields.telefonoCobro||'').trim().slice(0,35),proyecto:String(fields.proyecto||'').trim().slice(0,120),facturaUrl:String(fields.facturaUrl||record.facturaUrl||'').trim()};
  await revision(s,tab,record._key,patch);
  await append(s,PAYMENT_TAB,[PAYMENT_MARK,'ingreso:'+originalId,JSON.stringify({estado:patch.estadoCobro,cobrado,correo:patch.correoCobro,telefono:patch.telefonoCobro,fechaCobro:cobrado>0?now():'',actualizado:now()})]);
  return {ok:true,id:originalId};
 }
 case 'cambiarEstadoCobro':{
  const kind=p.clase==='ingreso'?'ingreso':'factura';
  const key=String(p.clave||'');
  const state=String(p.estadoCobro||'');
  const email=String(p.correo||'').trim().slice(0,180),phone=String(p.telefono||'').trim().slice(0,35);
  if(!['pendiente','parcial','pagada'].includes(state))throw Error('Estado de cobro no válido.');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Correo del cliente no válido.');
  if(phone&&!/^[+\d() .-]{6,35}$/.test(phone))throw Error('Teléfono no válido.');
  let record=null,tab='';
  if(kind==='ingreso'){
   for(const name of ['Ingresos','Ingresos independientes','Ingresos pendientes']){
    record=(await items(s,name)).find(x=>paymentKey(x,'ingreso')===key);
    if(record){tab=name;break;}
   }
  } else {
    record=[...await all(s,['Facturas','Facturación']),...await issuedRecords(s)]
      .find(x=>paymentKey(x)===key&&x.tipo!=='Compra');
  }
  if(!record)throw Error('El documento no existe en tu cuenta Google actual.');
  const due=kind==='ingreso'?num(record.importePrevisto||record.cobrado):num(record.total);
  if(!(due>0))throw Error('El importe total debe ser positivo.');
  const specified=Number(p.cobradoParcial);
  const paid=state==='pagada'?(kind==='ingreso'&&Number.isFinite(specified)&&specified>0?specified:due):state==='pendiente'?0:specified;
  if(!Number.isFinite(paid)||paid<0||paid>100000000||(kind!=='ingreso'&&paid>due)||(state==='parcial'&&(paid<=0||paid>=due)))throw Error('Comprueba el total recibido. El pago parcial debe ser inferior al importe acordado.');
  if(kind==='ingreso'){
    await revision(s,tab,record._key,{...record,importePrevisto:due,estadoCobro:state,
      cobrado:paid,excedente:Math.max(0,paid-due),beneficio:fiscal().incomeProfit({...record,importePrevisto:due},paid),
      correoCobro:email,telefonoCobro:phone});
  }
  await append(s,PAYMENT_TAB,[PAYMENT_MARK,key,JSON.stringify({estado:state,cobrado:paid,correo:email,telefono:phone,
    fechaCobro:paid>0?now():'',actualizado:now()})]);
  return {ok:true,estadoCobro:state,cobrado:paid,pendiente:Math.max(0,due-paid),excedente:Math.max(0,paid-due)};
 }
 case 'listarPresupuestos':{
  const budgets=await items(s,'CF_Presupuestos');
  return {ok:true,presupuestos:budgets.sort((a,b)=>String(b.fecha||'').localeCompare(String(a.fecha||'')))};
 }
 case 'guardarPresupuesto':{
  const FC=fiscal();
  const data=parseJSON(p.presupuesto,null);
  if(!data||typeof data!=='object')throw Error('El presupuesto está vacío.');
  const lines=Array.isArray(data.materiales)?data.materiales:[];
  if(lines.length>70)throw Error('Máximo 70 materiales por presupuesto.');
  if(!has(data.manoObra))throw Error('Revisa la mano de obra.');
  if(!has(data.ivaPorcentaje))throw Error('Revisa el porcentaje de IVA.');
  const c=FC.compute({lines,labor:data.manoObra,laborVat:data.manoObraIva,vat:data.ivaPorcentaje,retention:data.retencionPorcentaje??0},{lineMessage:'Revisa las líneas del material.'});
  if(c.base<=0)throw Error('Incluye al menos un material o mano de obra con importe.');
  const client=data.cliente||{},issuer=data.emisor||{},fecha=String(data.fecha||'').slice(0,10);
  if(!String(client.nombre||'').trim()||!String(issuer.name||'').trim()||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(fecha))throw Error('Indica cliente, emisor y fecha válidos.');
  const old=String(data.id||'')?(await items(s,'CF_Presupuestos')).find(x=>String(x.id)===String(data.id)):null;
  if(data.id&&!old)throw Error('No se encuentra el presupuesto en este libro.');
  const until=String(data.validoHasta||'').slice(0,10);
  if(until&&!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(until))throw Error('La fecha de validez no es correcta.');
  if(until&&until<fecha)throw Error('La fecha de validez no puede ser anterior a la del presupuesto.');
  let state=String(data.estado||old?.estado||'borrador');
  if(!FC.QUOTE_STATES.includes(state))throw Error('Estado de presupuesto no válido.');
  if(old?.estado==='facturado')state='facturado';
  else if(state==='facturado')throw Error('El estado «Facturado» solo se asigna al emitir la factura del presupuesto.');
  const extra=FC.extras(c);
  const id=old?.id||ident('PRE'),saved={...old,id,fecha,referencia:String(data.referencia||'').slice(0,140),cliente:client,emisor:issuer,materiales:c.lines,manoObra:c.labor,ivaPorcentaje:c.generalVat,base:c.base,total:c.total,iva:c.iva,
   ivaDesglose:extra.ivaDesglose,retencionPorcentaje:extra.retencionPorcentaje??0,retencion:extra.retencion??0,manoObraIva:extra.manoObraIva,
   observaciones:String(data.observaciones||'').slice(0,2000),validoHasta:until,estado:state,documentoUrl:old?.documentoUrl||'',actualizado:now()};
  await upsert(s,'CF_Presupuestos',saved);
  return {ok:true,id,presupuesto:saved};
 }
 case 'actualizarEstadoPresupuesto':{
  const FC=fiscal();
  const id=String(p.id||''),state=String(p.estado||'');
  if(!FC.QUOTE_STATES.includes(state))throw Error('Estado de presupuesto no válido.');
  const old=(await items(s,'CF_Presupuestos')).find(x=>String(x.id)===id);
  if(!old)throw Error('El presupuesto no existe en tu libro.');
  if(old.estado==='facturado'&&state!=='facturado')throw Error('Un presupuesto ya facturado no puede cambiar de estado.');
  const invoiceNumber=String(p.facturaNumero||'').trim();
  if(state==='facturado'&&!/^[A-Za-z0-9_\-/.]{1,64}$/.test(invoiceNumber))throw Error('Indica el número de la factura emitida.');
  await revision(s,'CF_Presupuestos',old._key,{...old,estado:state,facturaNumero:state==='facturado'?invoiceNumber:(old.facturaNumero||''),actualizado:now()});
  return {ok:true,id,estado:state};
 }
 case 'vincularPDFPresupuesto':{
  const id=String(p.id||''),url=String(p.url||'');
  if(!/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+\/view/.test(url))throw Error('El PDF debe estar en tu Drive.');
  const old=(await items(s,'CF_Presupuestos')).find(x=>String(x.id)===id);
  if(!old)throw Error('El presupuesto no existe en tu libro.');
  await revision(s,'CF_Presupuestos',old._key,{...old,documentoUrl:url,actualizado:now()});return {ok:true,id};
 }
 case 'eliminarIngresoPendiente':{
  for(const tab of ['Ingresos','Ingresos independientes','Ingresos pendientes']){
   const old=(await items(s,tab)).find(x=>String(x.id)===String(p.id));if(old){await revision(s,tab,old._key,{},true);return {ok:true};}
  }return {ok:true};
 }
 case 'obtenerConfiguracion':return {ok:true,configuracion:await config(s)};
 case 'guardarConfiguracion':{
  await putConfig(s,parseJSON(p.configuracion));return {ok:true,configuracion:await config(s)};
 }
 case 'listarTerceros':{
  const conf=await config(s);
  const tiendas=parseJSON(conf.cf_tiendas,[]),proveedores=parseJSON(conf.cf_proveedores,[]);
  const ocultos=parseJSON(conf.cf_distribuidores_ocultos_v1,[]);
  const hidden=new Set((Array.isArray(ocultos)?ocultos:[]).map(v=>String(v).trim().toLocaleLowerCase('es')));
  try{const rows=await maybeRead(s,'Listas');for(const r of rows.slice(1)){
   if(!r[0])continue;const cat=String(r[0]).toLowerCase(),name=String(r[1]||'').trim();
   if(name){if(cat.startsWith('prov'))proveedores.push(name);else tiendas.push(name);}
  }}catch(e){if(!missing(e))throw e;}
  const unique=arr=>[...new Map((Array.isArray(arr)?arr:[]).map(v=>String(v||'').trim()).filter(Boolean)
       .filter(v=>!hidden.has(v.toLocaleLowerCase('es'))).map(v=>[v.toLocaleLowerCase('es'),v])).values()];
  const detalles=parseJSON(conf.cf_distribuidores_detalles_v1,{});
  return {ok:true,tiendas:unique(tiendas),proveedores:unique(proveedores),detalles:detalles&&typeof detalles==='object'?detalles:{}};
 }
 case 'guardarTercero':case 'eliminarTercero':case 'editarTercero':{
  const conf=await config(s);
  const categories={cf_proveedores:[...(parseJSON(conf.cf_proveedores,[])||[])],cf_tiendas:[...(parseJSON(conf.cf_tiendas,[])||[])]};
  const hidden=new Set(parseJSON(conf.cf_distribuidores_ocultos_v1,[])||[]);
  const details=parseJSON(conf.cf_distribuidores_detalles_v1,{})||{};
  const value=String(p.nombre||'').trim(),original=String(p.original||'').trim();
  if(a!=='eliminarTercero'&&!value)throw Error('Escribe el nombre del distribuidor.');
  if(value.length>150)throw Error('Nombre demasiado largo.');
  const old= a==='editarTercero'?original:value;
  const target=/prov|distribu/i.test(String(p.categoria||''))?'cf_proveedores':'cf_tiendas';
  if(a==='editarTercero'&&!old)throw Error('Falta el distribuidor original.');
  if(a!=='guardarTercero'){
    for(const arr of Object.values(categories))for(let i=arr.length-1;i>=0;i--)if(String(arr[i]).toLocaleLowerCase('es')===old.toLocaleLowerCase('es'))arr.splice(i,1);
    // Compatibilidad con la antigua pestaña de Listas, que es de solo lectura.
    if(old)hidden.add(old);
    if(details[old])delete details[old];
  }
  if(a!=='eliminarTercero'){
    if([...categories.cf_proveedores,...categories.cf_tiendas].some(v=>String(v).toLocaleLowerCase('es')===value.toLocaleLowerCase('es'))&&a==='editarTercero')
      throw Error('Ya existe un distribuidor con ese nombre.');
    if(!categories[target].some(v=>String(v).toLocaleLowerCase('es')===value.toLocaleLowerCase('es')))categories[target].push(value);
    // Editar permite devolver a la lista un nombre anteriormente oculto.
    hidden.delete(value);
    if(p.detalles){const obj=typeof p.detalles==='string'?parseJSON(p.detalles,{}):p.detalles;
      if(obj&&typeof obj==='object')details[value]={nombre:value,cif:String(obj.cif||''),direccion:String(obj.direccion||''),telefono:String(obj.telefono||''),email:String(obj.email||'')};}
  }
  await putConfig(s,{
    cf_proveedores:JSON.stringify(categories.cf_proveedores),cf_tiendas:JSON.stringify(categories.cf_tiendas),
    cf_distribuidores_ocultos_v1:JSON.stringify([...hidden]),cf_distribuidores_detalles_v1:JSON.stringify(details)
  });
  return {ok:true,detalles:details};
 }
 case 'enviarFacturas':throw Error('Enviar documentación por correo no está disponible. No se ha enviado ningún correo.');
 default:throw Error('Operación no implementada: '+a);
 }
}
root.CFGoogleData=Object.freeze({action,read,items,objectRow,MARK,LEDGER});
})(window);
