/* Control Fiscal R35 · lógica pura (sin DOM, sin red, sin almacenamiento).
 *
 * Aquí viven las reglas que se pueden comprobar con tests de Node:
 *  - Eventos: fecha de preparación, aviso previo en días (5 por defecto), avisos del móvil y avisos de Google Calendar.
 *  - Eventos: precio, IVA y estado de facturación («pendiente de facturar»).
 *  - Pendientes: facturas sin pagar, ingresos independientes por cobrar y gastos independientes.
 *  - Inventario: códigos de estantería, códigos de control SUMAR / RESTAR y sesión de escaneo.
 *  - Inventario (R37): máximo de unidades del material propio (sumar nunca lo pasa) y consumibles sin tope.
 *  - Cola de ajustes de stock (se agrupan lecturas y se envían de una vez a Google Sheets).
 *  - Geometría de las hojas de etiquetas.
 *
 * Todo se calcula con la hora local del dispositivo y con importes en euros redondeados a céntimos.
 */
(function(root){'use strict';
const pad=n=>String(n).padStart(2,'0');
const text=v=>String(v??'').trim();
const num=v=>{const n=Number(typeof v==='string'?v.replace(',','.'):v);return Number.isFinite(n)?n:0;};
const round2=v=>Math.round((Number(v)+Number.EPSILON)*100)/100;
const round3=v=>Math.round((Number(v)+Number.EPSILON)*1000)/1000;   // cantidades de stock: 0,1 + 0,2 = 0,3
const truthy=v=>v===true||v==='true'||v===1||v==='1'||v==='sí'||v==='si';

/* ---------- Fechas ---------- */
const DAY=/^\d{4}-\d{2}-\d{2}$/;
function parseDay(v){
 const raw=text(v).slice(0,10);if(!DAY.test(raw))return null;
 const [y,m,d]=raw.split('-').map(Number),date=new Date(y,m-1,d,0,0,0,0);
 return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d?date:null;
}
const dayKey=date=>date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());
function addDays(day,n){const date=parseDay(day);if(!date)return '';date.setDate(date.getDate()+n);return dayKey(date);}
function daysBetween(from,to){
 const a=parseDay(from),b=parseDay(to);if(!a||!b)return NaN;
 // Mediodía UTC: el cambio de hora de marzo y octubre no desplaza el resultado.
 return Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/86400000);
}
const toMs=now=>now instanceof Date?now.getTime():Number.isFinite(Number(now))?Number(now):Date.now();
const todayKey=now=>dayKey(new Date(toMs(now)));
function formatDay(day){const p=text(day).slice(0,10).split('-');return p.length===3&&p[0].length===4?p[2]+'/'+p[1]+'/'+p[0]:text(day);}
function timeParts(value,fallback={h:9,m:0}){
 const m=/^(\d{1,2}):(\d{2})$/.exec(text(value));
 if(!m)return fallback;const h=Number(m[1]),min=Number(m[2]);
 return h<=23&&min<=59?{h,m:min}:fallback;
}
function atTime(day,time){const date=parseDay(day);if(!date)return null;const t=time||{h:9,m:0};date.setHours(t.h,t.m,0,0);return date;}
const plural=(n,one,many)=>n===1?one:many;

/* ---------- Eventos: preparación y avisos ---------- */
const DEFAULT_EARLY_DAYS=5;
const SCHEDULE_HORIZON_DAYS=90;        // el móvil programa los avisos de los próximos 90 días cada vez que se abre la app
const EARLY_CHOICES=Object.freeze([1,2,3,5,7,10,14]);
const MAX_REMINDER_MINUTES=43200;      // 30 días: límite que ya tenía el aviso normal
const MAX_CALENDAR_MINUTES=40320;      // Google Calendar admite como máximo 4 semanas
function earlyDays(ev){
 const v=ev?.avisoPrevioDias;
 if(v===undefined||v===null||v==='')return DEFAULT_EARLY_DAYS;
 if(v==='none'||v===false)return null;
 const n=Number(v);return Number.isInteger(n)&&n>=1&&n<=28?n:null;
}
function eventStart(ev){
 if(!DAY.test(text(ev?.fecha).slice(0,10)))return null;
 const time=/^\d\d:\d\d$/.test(text(ev.horaInicio))?text(ev.horaInicio):'09:00';
 const date=new Date(text(ev.fecha).slice(0,10)+'T'+time+':00');
 return Number.isNaN(date.getTime())?null:date;
}
// Día en que hay que empezar a preparar: nunca después del evento.
function prepDay(ev){
 const p=text(ev?.preparacion).slice(0,10),f=text(ev?.fecha).slice(0,10);
 if(!parseDay(p)||!parseDay(f)||p>f)return '';
 return p;
}
// Días completos reservados para preparar: desde la fecha de preparación hasta la víspera del evento.
function prepDays(ev){
 const p=prepDay(ev);if(!p||p===text(ev.fecha).slice(0,10))return [];
 const n=daysBetween(p,text(ev.fecha).slice(0,10));
 if(!(n>0)||n>31)return [];
 return Array.from({length:n},(_,i)=>addDays(p,i));
}
function describeEarly(ev){
 const n=earlyDays(ev);
 return n?n+' '+plural(n,'día','días')+' antes del evento':'Sin aviso previo';
}
function alertTexts(kind,ev,extra={}){
 const title=text(ev.evento)||'Evento',loc=text(ev.ubicacion),when=formatDay(ev.fecha),hour=/^\d\d:\d\d$/.test(text(ev.horaInicio))?' a las '+text(ev.horaInicio):'';
 const prep=prepDay(ev);
 if(kind==='previo'){
  const n=extra.days;
  return {title:'📅 En '+n+' '+plural(n,'día','días')+': '+title.slice(0,60),
   body:'El evento es el '+when+hour+'.'+(prep&&prep!==text(ev.fecha).slice(0,10)?' Preparación desde el '+formatDay(prep)+': deja esos días libres.':' Revisa si necesitas dejar días libres para prepararlo.')+(loc?' Lugar: '+loc.slice(0,80)+'.':'')};
 }
 if(kind==='preparacion'){
  return {title:'🛠 Hoy empieza la preparación: '+title.slice(0,50),
   body:'Evento el '+when+hour+'.'+(text(ev.llevar)?' Material: '+text(ev.llevar).slice(0,90)+'.':' Revisa el material y la hoja de carga.')};
 }
 const minutes=extra.minutes;
 const notice=minutes===0?'El evento comienza ahora. ':minutes>=1440?'Evento dentro de '+Math.round(minutes/1440)+' día(s). ':'Evento dentro de '+minutes+' minutos. ';
 return {title:'📅 '+title.slice(0,70),body:notice+(loc?'Ubicación: '+loc.slice(0,100)+'. Toca para ver la ruta.':'Revisa tu agenda.')};
}
/* Lista ordenada de avisos pendientes de programar en el móvil.
   opts: {now, horizonDays=90, time={h,m}, limit=40}
   kind: 'recordatorio' (minutos antes, como siempre) · 'previo' (N días antes) · 'preparacion' (día de inicio). */
function buildAlerts(events,opts={}){
 const now=toMs(opts.now),horizon=now+(opts.horizonDays??90)*86400000,time=opts.time||{h:9,m:0},limit=opts.limit??40;
 const out=[];
 for(const ev of events||[]){
  const start=eventStart(ev);if(!start)continue;
  const eventId=text(ev.id),fecha=text(ev.fecha).slice(0,10);
  const before=ev.reminderMinutes===undefined?60:ev.reminderMinutes;
  if(before!=='none'){
   const minutes=Number(before);
   if(Number.isFinite(minutes)&&minutes>=0&&minutes<=MAX_REMINDER_MINUTES)out.push({kind:'recordatorio',at:new Date(start.getTime()-minutes*60000),eventId,minutes,...alertTexts('recordatorio',ev,{minutes})});
  }
  const days=earlyDays(ev),earlyDay=days?addDays(fecha,-days):'';
  if(days&&earlyDay)out.push({kind:'previo',at:atTime(earlyDay,time),eventId,days,...alertTexts('previo',ev,{days})});
  const prep=prepDay(ev);
  if(prep&&prep!==fecha&&prep!==earlyDay)out.push({kind:'preparacion',at:atTime(prep,time),eventId,...alertTexts('preparacion',ev)});
 }
 const rank={previo:0,preparacion:1,recordatorio:2};
 return out.filter(a=>a.at&&a.at.getTime()>now&&a.at.getTime()<=horizon)
  .sort((a,b)=>a.at-b.at||rank[a.kind]-rank[b.kind]||String(a.eventId).localeCompare(String(b.eventId)))
  .slice(0,limit);
}
/* Avisos «popup» de Google Calendar (como mucho 5, cada uno entre 0 y 40320 minutos antes del inicio).
   Un evento sin hora es de día completo y Calendar cuenta desde las 00:00 de ese día. */
function calendarOverrides(ev,time={h:9,m:0}){
 const fecha=text(ev?.fecha).slice(0,10);if(!parseDay(fecha))return [];
 const timed=/^\d\d:\d\d$/.test(text(ev.horaInicio));
 const origin=timed?eventStart(ev):parseDay(fecha);if(!origin)return [];
 const list=[];
 const before=ev.reminderMinutes===undefined?60:ev.reminderMinutes;
 if(before!=='none'){const m=Number(before);if(Number.isFinite(m)&&m>=0)list.push(Math.min(Math.round(m),MAX_CALENDAR_MINUTES));}
 const days=earlyDays(ev);
 if(days){const at=atTime(addDays(fecha,-days),time);if(at)list.push(Math.round((origin.getTime()-at.getTime())/60000));}
 const prep=prepDay(ev);
 if(prep&&prep!==fecha){const at=atTime(prep,time);if(at)list.push(Math.round((origin.getTime()-at.getTime())/60000));}
 return [...new Set(list.filter(m=>Number.isInteger(m)&&m>=0&&m<=MAX_CALENDAR_MINUTES))].sort((a,b)=>a-b).slice(0,5).map(minutes=>({method:'popup',minutes}));
}
/* Avisa, sin bloquear, si el día del evento cae dentro de la preparación de otro evento. */
function prepConflicts(ev,events){
 const own=text(ev?.id),fecha=text(ev?.fecha).slice(0,10),found=[];
 if(!parseDay(fecha))return found;
 for(const other of events||[]){
  if(own&&text(other.id)===own)continue;
  if(prepDays(other).includes(fecha))found.push({event:other,reason:'prep-other'});
  else if(text(other.fecha).slice(0,10)===fecha)found.push({event:other,reason:'same-day'});
 }
 for(const day of prepDays(ev))for(const other of events||[]){
  if(own&&text(other.id)===own)continue;
  if(text(other.fecha).slice(0,10)===day&&!found.some(x=>x.event===other))found.push({event:other,reason:'event-in-prep'});
 }
 return found;
}
/* Eventos en preparación o a punto de empezar: para el panel «Para preparar» de la agenda. */
function prepAgenda(events,opts={}){
 const today=todayKey(opts.now),ahead=opts.aheadDays??7,out=[];
 for(const ev of events||[]){
  const fecha=text(ev.fecha).slice(0,10);if(!parseDay(fecha)||fecha<today)continue;
  const prep=prepDay(ev);if(!prep||prep===fecha)continue;
  const untilPrep=daysBetween(today,prep);
  if(untilPrep<=ahead)out.push({event:ev,prep,fecha,state:untilPrep<=0?'en-curso':'pronto',daysToPrep:Math.max(0,untilPrep),daysToEvent:daysBetween(today,fecha)});
 }
 return out.sort((a,b)=>a.fecha.localeCompare(b.fecha)||text(a.event.horaInicio).localeCompare(text(b.event.horaInicio)));
}

/* ---------- Eventos: precio y facturación ---------- */
const DEFAULT_VAT=21;
const VAT_CHOICES=Object.freeze([21,10,4,0]);
// Tipo de IVA del evento: el que se eligió al guardarlo (21, 10, 4 o 0) o el general.
function eventVat(ev){
 const raw=ev?.precioIva;
 if(raw===undefined||raw===null||text(raw)==='')return DEFAULT_VAT;
 const n=Number(raw);return VAT_CHOICES.includes(n)?n:DEFAULT_VAT;
}
function eventMoney(ev,vatPct){
 const price=Math.max(0,round2(num(ev?.precio))),vat=Math.max(0,num(vatPct===undefined?eventVat(ev):vatPct)),incl=truthy(ev?.precioIvaIncluido);
 const base=incl?round2(price/(1+vat/100)):price;
 const total=incl?price:round2(price*(1+vat/100));
 return {price,hasPrice:price>0,vatIncluded:incl,vat,base,total,vatAmount:round2(total-base)};
}
function isInvoiced(ev){return truthy(ev?.facturado)||!!text(ev?.facturaNumero);}
function billingState(ev){
 if(isInvoiced(ev))return 'facturado';
 return eventMoney(ev).hasPrice?'pendiente':'sin-precio';
}
/* Eventos con precio que todavía no se han facturado, de los más antiguos a los más nuevos. */
function eventsToInvoice(events,opts={}){
 const today=todayKey(opts.now);
 return (events||[]).filter(ev=>parseDay(ev?.fecha)&&billingState(ev)==='pendiente')
  .map(ev=>{const fecha=text(ev.fecha).slice(0,10);return {event:ev,money:eventMoney(ev,opts.vat),fecha,past:fecha<today,days:daysBetween(fecha,today)};})
  .sort((a,b)=>a.fecha.localeCompare(b.fecha)||text(a.event.evento).localeCompare(text(b.event.evento),'es'));
}
// Eventos sin precio: cuantos haya, el usuario no sabrá qué facturar.
function eventsWithoutPrice(events,opts={}){
 const today=todayKey(opts.now);
 return (events||[]).filter(ev=>parseDay(ev?.fecha)&&text(ev.fecha).slice(0,10)<=today&&billingState(ev)==='sin-precio');
}
// Datos para precargar el formulario de factura (el IVA se aplica sobre la base).
function invoiceFromEvent(ev,vatPct){
 const m=eventMoney(ev,vatPct);
 const when=formatDay(ev.fecha);
 return {
  reference:('Evento «'+(text(ev.evento)||'Evento')+'» · '+when).slice(0,120),
  vat:m.vat,
  lines:[{description:(text(ev.evento)||'Evento')+' ('+when+(text(ev.ubicacion)?' · '+text(ev.ubicacion).slice(0,60):'')+')',qty:'1',price:String(m.base),vat:String(m.vat)}],
  money:m
 };
}
const normalizeName=v=>text(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toLowerCase();
// Una factura emitida corresponde al evento si repite la referencia generada o si coinciden cliente y total.
function invoiceMatchesEvent(link,payload){
 if(!link||!payload)return false;
 if(link.reference&&text(payload.referencia)===link.reference)return true;
 const sameClient=link.client&&normalizeName(payload.tercero)===normalizeName(link.client);
 return !!sameClient&&Math.abs(num(payload.total)-num(link.total))<0.011;
}
function markInvoiced(ev,invoiceNumber,when){
 return {...ev,facturado:true,facturaNumero:text(invoiceNumber).slice(0,60),facturadoEn:text(when).slice(0,10)||todayKey()};
}

/* ---------- Pendientes de cobro y gastos independientes ---------- */
function isIssuedInvoice(r){
 if(!r||r.tipo==='Compra')return false;
 if(r.estado==='BORRADOR'||r.tipo==='Borrador')return false;
 return ['Facturado','Facturación'].includes(r.tipo)||r.emitida===true;
}
/* Facturas emitidas sin cobrar del todo. Las de «cobro sin indicar» (anteriores al control de cobros) van aparte. */
function unpaidInvoices(records,opts={}){
 const today=todayKey(opts.now),pending=[],unknown=[];
 for(const r of records||[]){
  if(!isIssuedInvoice(r)||r.archivada)continue;
  const total=round2(num(r.total)),paid=Math.min(total,Math.max(0,round2(num(r.cobrado))));
  const state=text(r.estadoCobro);
  const row={record:r,total,paid,due:round2(total-(state==='parcial'?paid:0)),state,fecha:text(r.fecha).slice(0,10),days:parseDay(r.fecha)?daysBetween(text(r.fecha).slice(0,10),today):null};
  if(state==='pendiente'||state==='parcial'){if(row.due>0.004)pending.push(row);}
  else if(state!=='pagada')unknown.push({...row,due:total});
 }
 const byDate=(a,b)=>String(a.fecha).localeCompare(String(b.fecha))||text(a.record.numeroFactura).localeCompare(text(b.record.numeroFactura));
 pending.sort(byDate);unknown.sort(byDate);
 return {pending,unknown,total:round2(pending.reduce((s,x)=>s+x.due,0)),totalUnknown:round2(unknown.reduce((s,x)=>s+x.total,0))};
}
function pendingIncomes(incomes,opts={}){
 const today=todayKey(opts.now),rows=[];
 for(const r of incomes||[]){
  const agreed=round2(num(r.importePrevisto)||num(r.cobrado)),collected=round2(num(r.cobrado)),due=round2(Math.max(0,agreed-collected));
  if(due<=0.004)continue;
  const fecha=text(r.fecha).slice(0,10);
  rows.push({record:r,agreed,collected,due,fecha,days:parseDay(fecha)?daysBetween(fecha,today):null,state:collected>0.004?'parcial':'pendiente'});
 }
 rows.sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));
 return {rows,total:round2(rows.reduce((s,x)=>s+x.due,0))};
}
/* Gastos que no están en «Compras»: el material de cada ingreso independiente y las facturas de material por proyecto. */
function independentExpenses(incomes,materialInvoices,opts={}){
 const inRange=r=>{const f=text(r.fecha).slice(0,10);return (!opts.from||f>=opts.from)&&(!opts.to||f<=opts.to);};
 const incomeRows=(incomes||[]).filter(r=>num(r.material)>0&&inRange(r)).map(r=>({record:r,amount:round2(num(r.material)),project:text(r.proyecto),fecha:text(r.fecha).slice(0,10),state:text(r.estadoCobro)}))
  .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
 const invoiceRows=(materialInvoices||[]).filter(r=>num(r.importe)>0&&inRange(r)).map(r=>({record:r,amount:round2(num(r.importe)),project:text(r.proyecto),vendor:text(r.proveedor),fecha:text(r.fecha).slice(0,10),url:text(r.documentoUrl)}))
  .sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)));
 const projects=new Map();
 for(const r of incomeRows){const key=r.project||'Sin proyecto',p=projects.get(key)||{project:key,materialIncome:0,materialInvoices:0};p.materialIncome=round2(p.materialIncome+r.amount);projects.set(key,p);}
 for(const r of invoiceRows){const key=r.project||'Sin proyecto',p=projects.get(key)||{project:key,materialIncome:0,materialInvoices:0};p.materialInvoices=round2(p.materialInvoices+r.amount);projects.set(key,p);}
 return {incomeRows,invoiceRows,projects:[...projects.values()].sort((a,b)=>a.project.localeCompare(b.project,'es')),
  totalIncomeMaterial:round2(incomeRows.reduce((s,x)=>s+x.amount,0)),totalInvoices:round2(invoiceRows.reduce((s,x)=>s+x.amount,0))};
}
function pendingSummary(input={}){
 const invoices=unpaidInvoices(input.records,input),incomes=pendingIncomes(input.incomes,input),events=eventsToInvoice(input.events,input);
 return {
  invoices:invoices.pending.length,invoicesTotal:invoices.total,invoicesUnknown:invoices.unknown.length,
  incomes:incomes.rows.length,incomesTotal:incomes.total,
  events:events.length,eventsTotal:round2(events.reduce((s,x)=>s+x.money.total,0)),
  prep:prepAgenda(input.events,input).length
 };
}

/* ---------- Inventario: códigos ---------- */
const GENERIC_PREFIX='CF';                 // códigos de control y artículos de la R35, que se creaban sin mirar el tipo de material
const CODE_PREFIX=GENERIC_PREFIX+'-';
const CODE_ALPHABET='0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // sin I, L, O ni U: no se confunden al leerlos
const CODE_LENGTH=6;
const FALLBACK_PREFIX='OTR';               // tipo de material vacío o sin letras: «Otros», como lo muestra la lista
const PREFIX_RE=/^[A-Z]{2,3}$/;
const CONTROL_CODES=Object.freeze({sumar:'CF-SUMAR',restar:'CF-RESTAR'});
const KINDS=Object.freeze(['qr','dm','c128']);   // símbolos: QR, DataMatrix y código de barras (Code 128)
/* Prefijo del código de un artículo = las 3 primeras letras de su tipo de material, en mayúsculas y sin acentos:
   «Altavoces» → ALT · «Truss» → TRU · «Cables» → CAB. Un tipo de solo 2 letras («TV») da 2; sin letras suficientes, OTR. */
function typePrefix(type){
 const letters=text(type).toUpperCase().normalize('NFD').replace(/[^A-Z]/g,'');
 return letters.length>=2?letters.slice(0,3):FALLBACK_PREFIX;
}
// Símbolo que lleva un artículo («el que tenga»): el suyo si lo tiene guardado y, si no, el de respaldo.
const kindOf=(item,fallback='qr')=>KINDS.includes(text(item?.codigoTipo))?text(item.codigoTipo):(KINDS.includes(fallback)?fallback:'qr');
// Se comparan sin signos ni mayúsculas: un lector USB con distribución de teclado distinta puede cambiar «-» por «'».
const canon=v=>text(v).toUpperCase().replace(/[^A-Z0-9]/g,'');
// Quita finales de línea, tabuladores y el identificador de simbología (]Q1, ]d2, ]C0) que añaden algunos lectores.
function normalizeScan(raw){
 let s=String(raw??'').replace(/[\u0000-\u001f\u007f]/g,'').trim();
 const aim=/^\][A-Za-z][0-9A-Za-z]/.exec(s);
 if(aim&&s.length>aim[0].length)s=s.slice(aim[0].length);
 return s.trim().slice(0,120);
}
function controlOf(code){
 const c=canon(code);
 if(c===canon(CONTROL_CODES.sumar))return 'sumar';
 if(c===canon(CONTROL_CODES.restar))return 'restar';
 return null;
}
// Un código de artículo es «ALT-4F8K2Q»: 2 o 3 letras (las del tipo de material), un guion y seis caracteres del alfabeto.
function isProductCode(code){return /^[A-Z]{2,3}-[0-9A-HJKMNP-TV-Z]{6}$/.test(text(code))&&!controlOf(code);}
// «alt 4f8k2q», «ALT4F8K2Q» o «alt'4f8k2q» (lector USB con otro teclado) → «ALT-4F8K2Q». Si no es un código de artículo, cadena vacía.
function displayCode(value){
 const c=canon(value),m=/^([A-Z]{2,3})([0-9A-HJKMNP-TV-Z]{6})$/.exec(c);
 return m&&!controlOf(c)?m[1]+'-'+m[2]:'';
}
// Prefijo (sin guion) de un código de artículo: «ALT» en «ALT-4F8K2Q»; cadena vacía si no es un código de artículo.
const prefixOf=code=>displayCode(code).slice(0,-7);
function randomBytes(n,rng){
 if(!rng&&root.crypto?.getRandomValues)return root.crypto.getRandomValues(new Uint8Array(n));
 const r=rng||Math.random,out=new Uint8Array(n);for(let i=0;i<n;i++)out[i]=Math.floor(r()*256);return out;
}
function randomCode(rng,prefix){
 const bytes=randomBytes(CODE_LENGTH,rng);let out=(PREFIX_RE.test(text(prefix))?text(prefix):GENERIC_PREFIX)+'-';
 for(let i=0;i<CODE_LENGTH;i++)out+=CODE_ALPHABET[bytes[i]%CODE_ALPHABET.length];   // 256 es múltiplo de 32: sin sesgo
 return out;
}
/* Código nuevo y único. `taken` puede ser una lista de códigos o de artículos.
   El prefijo sale del tipo de material (`opts.tipo`) o se da ya hecho (`opts.prefix`); sin ninguno de los dos es «CF».
   `accept` permite rechazar candidatos (por ejemplo, los que el decodificador no consigue leer en una prueba de ida y vuelta). */
function newCode(taken,opts={}){
 const used=new Set();
 for(const t of taken||[])used.add(canon(typeof t==='string'?t:t?.codigo));
 const prefix=opts.tipo!==undefined?typePrefix(opts.tipo):(PREFIX_RE.test(text(opts.prefix))?text(opts.prefix):GENERIC_PREFIX);
 for(let tries=0;tries<500;tries++){
  const c=randomCode(opts.rng,prefix);
  if(used.has(canon(c))||controlOf(c))continue;
  if(opts.accept&&!opts.accept(c))continue;
  return c;
 }
 throw Error('No se ha podido generar un código nuevo.');
}
function findItemByCode(items,code){
 const c=canon(code);if(!c)return null;
 return (items||[]).find(i=>canon(i?.codigo)===c)||null;
}
// Artículos que comparten código (por ejemplo, por una importación): se detectan para avisar al usuario.
function duplicateCodes(items){
 const seen=new Map(),dup=new Set();
 for(const i of items||[]){const c=canon(i?.codigo);if(!c)continue;if(seen.has(c))dup.add(c);else seen.set(c,i);}
 return [...dup];
}

/* ---------- Inventario: sesión de escaneo ---------- */
const QTY_CHOICES=Object.freeze([1,2,3,5,10]);
function newSession(opts={}){
 return {mode:opts.mode==='sumar'?'sumar':'restar',qty:QTY_CHOICES.includes(Number(opts.qty))?Number(opts.qty):1,oneShot:!!opts.oneShot,seq:0,lastCode:'',lastAt:0,log:[]};
}
const isLow=item=>{const min=Math.max(0,num(item?.minimo));return min>0&&Math.max(0,num(item?.cantidad))<=min;};

/* ---------- Inventario: material propio (con máximo) y consumible (sin tope) (R37) ---------- */
/* El material propio (altavoces, truss, cables…) siempre es el mismo: lo que tienes es el MÁXIMO y sumar nunca pasa de ahí.
   Un consumible (automáticos, cinta, fusibles…) no tiene tope porque se puede comprar más. Un artículo anterior a la R37
   (sin esos campos) tampoco lo tiene: sigue funcionando exactamente como hasta ahora hasta que se le indique un máximo. */
const stockMax=item=>truthy(item?.consumible)?0:Math.max(0,round3(num(item?.maximo)));   // 0 = sin tope
const hasMax=item=>stockMax(item)>0;
// Unidades que están fuera del almacén (en un evento, prestadas…): las que faltan hasta el máximo.
const unitsOut=item=>{const max=stockMax(item);return max>0?Math.max(0,round3(max-Math.max(0,num(item?.cantidad)))):0;};
// Comprueba las existencias de un artículo antes de guardarlo. Devuelve el texto del problema o una cadena vacía.
function stockProblem(item){
 if(truthy(item?.consumible))return '';
 const max=round3(num(item?.maximo)),qty=Math.max(0,round3(num(item?.cantidad)));
 const own=item?.consumible!==undefined&&item?.consumible!==null&&item?.consumible!=='';          // marcado expresamente como material propio
 if(own&&!(max>0))return 'Indica cuántas unidades tienes en total (el máximo).';
 if(max>0&&qty>max)return 'La cantidad ('+qty+') no puede superar el máximo ('+max+'). Si has comprado más, sube también el máximo.';
 return '';
}
// Qué se propone para un artículo nuevo: consumible solo si ya hay material de ese tipo y todo él es consumible; en cualquier otro caso, material propio.
function defaultStockKind(items,category){
 const key=text(category||'Otros').toLowerCase();
 const same=(items||[]).filter(i=>text(i?.categoria||'Otros').toLowerCase()===key);
 return same.length&&same.every(i=>truthy(i?.consumible))?'consumible':'propio';
}
// Cambios que se aplican al marcar varios artículos de una vez: «propio» fija el máximo en lo que hay ahora (o el que ya tenían, si es mayor); «consumible» quita el tope.
function limitPatch(item,kind){
 if(kind==='consumible')return {consumible:true};
 return {consumible:false,maximo:Math.max(1,stockMax(item),Math.max(0,round3(num(item?.cantidad))))};
}
/* Aplica una lectura. NO modifica `items`: devuelve la nueva sesión y el efecto para que la interfaz actualice la lista.
   effect.kind: 'ignored' · 'mode' · 'unknown' · 'blocked' (reason 'vacio': sin stock que restar · 'maximo': ya están todas las unidades) · 'delta'. */
function applyScan(session,raw,items,now,opts={}){
 const code=normalizeScan(raw);
 if(!code)return {session,effect:{kind:'ignored',reason:'vacío'}};
 const time=toMs(now),debounce=opts.debounceMs??1500,same=canon(code)===canon(session.lastCode);
 // Mientras la misma etiqueta siga delante de la cámara no se cuenta otra vez: la ventana se renueva en cada lectura.
 if(same&&time-session.lastAt<debounce)return {session:{...session,lastAt:time},effect:{kind:'ignored',reason:'repetido',code}};
 const base={...session,lastCode:code,lastAt:time};
 const control=controlOf(code);
 if(control)return {session:{...base,mode:control},effect:{kind:'mode',mode:control,code}};
 const item=findItemByCode(items,code);
 if(!item)return {session:base,effect:{kind:'unknown',code}};
 const requested=(session.mode==='sumar'?1:-1)*session.qty;
 const step=applyDelta(item,requested),before=step.before,after=step.after,delta=step.applied,max=step.max;
 if(delta===0)return {session:base,effect:{kind:'blocked',reason:requested>0?'maximo':'vacio',item,code,before,max,mode:session.mode,requested}};
 const seq=session.seq+1;
 const entry={n:seq,id:text(item.id),code,name:text(item.articulo),delta,before,after,at:time,undone:false};
 const next={...base,seq,log:[entry,...session.log].slice(0,200),mode:session.oneShot?'restar':session.mode};
 const unit=text(item.unidad)||'unidades';
 return {session:next,effect:{kind:'delta',item,code,delta,requested,before,after,unit,low:isLow({...item,cantidad:after}),out:after===0,partial:delta!==requested,capped:step.capped,max,full:max>0&&after>=max,entry}};
}
// Deshace una lectura concreta del registro: devuelve el ajuste inverso que hay que aplicar al stock.
function undoEntry(session,n){
 const entry=session.log.find(e=>e.n===n);
 if(!entry||entry.undone)return {session,undo:null};
 return {session:{...session,log:session.log.map(e=>e.n===n?{...e,undone:true}:e)},undo:{id:entry.id,delta:-entry.delta,entry}};
}

/* ---------- Inventario: cola de ajustes pendientes de enviar ---------- */
function queueAdd(queue,id,delta){
 const key=text(id);if(!key||!Number.isFinite(delta)||delta===0)return {...(queue||{})};
 const next={...(queue||{})},value=round3((next[key]||0)+delta);
 if(value===0)delete next[key];else next[key]=value;
 return next;
}
const queueEntries=queue=>Object.entries(queue||{}).filter(([,v])=>Number.isFinite(v)&&v!==0).map(([id,delta])=>({id,delta}));
// Resta de la cola lo que ya confirmó el servidor (por si se escaneó algo más mientras se enviaba).
function queueSubtract(queue,sent){
 let next={...(queue||{})};
 for(const s of sent||[])next=queueAdd(next,s.id,-s.delta);
 return next;
}
// Cambia el stock de un artículo: nunca baja de 0 y, si es material propio, sumar nunca pasa del máximo (lo que ya hubiera de más se deja como está).
function applyDelta(item,delta){
 const before=Math.max(0,num(item?.cantidad)),max=stockMax(item);
 let after=Math.max(0,round3(before+delta));
 const capped=delta>0&&max>0&&after>Math.max(before,max);
 if(capped)after=Math.max(before,max);
 return {before,after,applied:round3(after-before),max,capped};
}

/* ---------- Etiquetas ---------- */
const LABEL_PRESETS=Object.freeze([
 {id:'a4-3x8',name:'Hoja A4 · 24 etiquetas (70 × 37 mm)',page:[210,297],cols:3,rows:8,w:70,h:37,x:0,y:0.5,gx:0,gy:0},
 {id:'a4-4x10',name:'Hoja A4 · 40 etiquetas (48,5 × 25,4 mm)',page:[210,297],cols:4,rows:10,w:48.5,h:25.4,x:8,y:21.5,gx:0,gy:0},
 {id:'a4-2x4',name:'Hoja A4 · 8 etiquetas grandes (99 × 67 mm)',page:[210,297],cols:2,rows:4,w:99,h:67,x:6,y:14.5,gx:0,gy:0},
 {id:'single-50x30',name:'Etiqueta suelta 50 × 30 mm (impresora de etiquetas)',page:[50,30],cols:1,rows:1,w:50,h:30,x:0,y:0,gx:0,gy:0},
 {id:'single-100x50',name:'Etiqueta suelta 100 × 50 mm (impresora de etiquetas)',page:[100,50],cols:1,rows:1,w:100,h:50,x:0,y:0,gx:0,gy:0}
]);
function labelPreset(id){return LABEL_PRESETS.find(p=>p.id===id)||LABEL_PRESETS[0];}
// Posición de cada etiqueta: {page, x, y, w, h} en milímetros, rellenando fila a fila.
function layoutLabels(preset,count){
 const per=preset.cols*preset.rows,out=[];
 for(let i=0;i<count;i++){
  const page=Math.floor(i/per),pos=i%per,col=pos%preset.cols,row=Math.floor(pos/preset.cols);
  out.push({page,x:preset.x+col*(preset.w+preset.gx),y:preset.y+row*(preset.h+preset.gy),w:preset.w,h:preset.h});
 }
 return out;
}
/* ---- Maquetación de cada etiqueta (R36) ----
   Símbolo (QR, DataMatrix o código de barras) en el lateral izquierdo, el nombre del artículo a su derecha y el número de
   código centrado abajo, a lo ancho de la etiqueta. Todo en milímetros dentro de la caja de la etiqueta. */
const MM_PER_PT=25.4/72;
const LABEL_NAME_PT=Object.freeze({max:13,min:6.5});
const BAR_MODULE_MIN_MM=0.25;   // barra más fina (10 mil) que se lee con garantías con un lector o con la cámara de un móvil
const LABEL_QUIET_1D=6;         // margen blanco del código de barras dentro de la caja del símbolo, en módulos: fuera de la caja siguen los 2 mm de la etiqueta
function labelParts(box,opts={}){
 const w=num(box?.w),h=num(box?.h),x0=num(box?.x),y0=num(box?.y);
 const pad=Math.min(2,w*0.05,h*0.08),innerW=w-2*pad,innerH=h-2*pad,oneD=opts.kind==='c128';
 const wantText=!!(opts.name||opts.place),codeChars=Math.max(1,Math.round(num(opts.codeChars))||10);   // «ALT-4F8K2Q» tiene 10
 let code=null,areaH=innerH;
 if(opts.code){
  // Altura de la franja: un quinto de la etiqueta (entre 3,4 y 6 mm); el número cabe siempre en el ancho (Courier: 0,6 em por carácter).
  const lineH=Math.min(6,Math.max(3.4,innerH*0.2));
  const size=Math.max(6,Math.min(lineH/(MM_PER_PT*1.2),innerW*0.92/(codeChars*0.6*MM_PER_PT)));
  const band=size*MM_PER_PT*1.2;
  code={x:x0+w/2,y:y0+h-pad-size*MM_PER_PT*0.25,size,band,w:innerW,align:'center'};
  areaH=Math.max(0,innerH-band-0.8);
 }
 const top=y0+pad;let symbol,area=null,stacked=false;
 if(oneD){
  const modules=Math.max(0,num(opts.modules)),sideW=innerW*0.62;
  if(wantText&&modules&&sideW<modules*BAR_MODULE_MIN_MM){
   // Etiqueta pequeña: de lado las barras quedarían demasiado finas para leerse. Van arriba, a todo lo ancho, y el nombre debajo.
   stacked=true;
   const sh=Math.min(areaH*0.55,innerW*0.35),textTop=top+sh+0.8;
   symbol={x:x0+pad,y:top,w:innerW,h:sh};
   if(top+areaH-textTop>=3)area={x:x0+pad,y:textTop,w:innerW,h:top+areaH-textTop,align:'center'};
  }else{
   const sw=wantText?sideW:innerW,sh=Math.min(areaH,sw*0.55);
   symbol={x:x0+pad+(wantText?0:(innerW-sw)/2),y:top+(areaH-sh)/2,w:sw,h:sh};
  }
 }else{
  const side=Math.min(areaH,wantText?innerW*0.5:innerW);
  symbol={x:x0+pad+(wantText?0:(innerW-side)/2),y:top+(areaH-side)/2,w:side,h:side};
 }
 if(wantText&&!stacked){const left=symbol.x+symbol.w+pad,tw=x0+w-pad-left;if(tw>=8)area={x:left,y:top,w:tw,h:areaH,align:'left'};}
 return {pad,innerW,innerH,symbol,text:area,code,stacked};
}
const collate=(a,b)=>text(a).localeCompare(text(b),'es',{sensitivity:'base'});
// Orden en el que salen las etiquetas: por tipo de material (de la A a la Z; «Otros» si no tiene) y, dentro de cada tipo, por nombre.
function printOrder(list){
 return [...(list||[])].filter(Boolean).sort((a,b)=>collate(a.categoria||'Otros',b.categoria||'Otros')||collate(a.articulo,b.articulo)||collate(a.id,b.id));
}
/* ---- Selección de artículos («Seleccionar» en el inventario) ---- */
// Estado de un grupo de artículos respecto a lo seleccionado: 'all', 'some' o 'none'.
function groupState(ids,selected){
 const list=[...(ids||[])].map(String);if(!list.length)return 'none';
 let n=0;for(const id of list)if(selected?.has(id))n++;
 return n===0?'none':n===list.length?'all':'some';
}
// Marca todo el grupo; si ya estaba todo marcado, lo desmarca. Devuelve un conjunto nuevo.
function toggleGroup(ids,selected){
 const list=[...(ids||[])].map(String),next=new Set(selected||[]),all=list.length>0&&list.every(id=>next.has(id));
 for(const id of list){if(all)next.delete(id);else next.add(id);}
 return next;
}
/* Convierte la matriz de módulos en rectángulos (se unen los módulos negros contiguos de cada fila) para dibujarla en vectores. */
function matrixRects(rows){
 const out=[];
 for(let y=0;y<rows.length;y++){
  let x=0;const row=rows[y];
  while(x<row.length){
   if(!row[x]){x++;continue;}
   let w=1;while(x+w<row.length&&row[x+w])w++;
   out.push({x,y,w,h:1});x+=w;
  }
 }
 return out;
}
// Igual para un código de barras 1D (lista de módulos 0/1 de izquierda a derecha).
function barRects(modules){
 const out=[];let x=0;
 while(x<modules.length){
  if(!modules[x]){x++;continue;}
  let w=1;while(x+w<modules.length&&modules[x+w])w++;
  out.push({x,w});x+=w;
 }
 return out;
}
// Reduce un texto para que quepa en N líneas de un ancho aproximado (en caracteres).
function wrapText(value,maxChars,maxLines){
 const words=text(value).split(/\s+/).filter(Boolean),lines=[];let cur='';
 for(const w of words){
  if((cur?cur.length+1:0)+w.length<=maxChars)cur=cur?cur+' '+w:w;
  else{if(cur)lines.push(cur);cur=w.length>maxChars?w.slice(0,maxChars):w;}
  if(lines.length>=maxLines)break;
 }
 if(cur&&lines.length<maxLines)lines.push(cur);
 if(lines.length===maxLines&&words.join(' ').length>lines.join(' ').length)lines[maxLines-1]=lines[maxLines-1].slice(0,Math.max(1,maxChars-1))+'…';
 return lines;
}

/* ---------- Fotos ---------- */
// Tamaño final de una foto reducida: lado mayor ≤ max, sin ampliar nunca.
function fitSize(width,height,max=1024){
 const w=Math.max(1,Math.round(num(width))),h=Math.max(1,Math.round(num(height)));
 const scale=Math.min(1,max/Math.max(w,h));
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale)),scaled:scale<1};
}

root.CFR35Core=Object.freeze({
 pad,text,num,round2,round3,truthy,parseDay,dayKey,addDays,daysBetween,todayKey,formatDay,timeParts,atTime,
 DEFAULT_EARLY_DAYS,SCHEDULE_HORIZON_DAYS,EARLY_CHOICES,MAX_CALENDAR_MINUTES,earlyDays,eventStart,prepDay,prepDays,describeEarly,alertTexts,buildAlerts,calendarOverrides,prepConflicts,prepAgenda,
 DEFAULT_VAT,VAT_CHOICES,eventVat,eventMoney,isInvoiced,billingState,eventsToInvoice,eventsWithoutPrice,invoiceFromEvent,normalizeName,invoiceMatchesEvent,markInvoiced,
 isIssuedInvoice,unpaidInvoices,pendingIncomes,independentExpenses,pendingSummary,
 CODE_PREFIX,GENERIC_PREFIX,FALLBACK_PREFIX,CODE_ALPHABET,CODE_LENGTH,CONTROL_CODES,KINDS,typePrefix,kindOf,canon,normalizeScan,controlOf,isProductCode,displayCode,prefixOf,randomCode,newCode,findItemByCode,duplicateCodes,
 QTY_CHOICES,newSession,isLow,stockMax,hasMax,unitsOut,stockProblem,defaultStockKind,limitPatch,applyScan,undoEntry,queueAdd,queueEntries,queueSubtract,applyDelta,
 LABEL_PRESETS,LABEL_NAME_PT,BAR_MODULE_MIN_MM,LABEL_QUIET_1D,MM_PER_PT,labelPreset,layoutLabels,labelParts,printOrder,groupState,toggleGroup,matrixRects,barRects,wrapText,fitSize
});
if(typeof module!=='undefined'&&module.exports)module.exports=root.CFR35Core;
})(typeof window!=='undefined'?window:globalThis);
