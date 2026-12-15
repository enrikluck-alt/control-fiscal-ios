/* Control Fiscal R35 · Agenda (preparación, aviso con antelación, precio y facturación) y página «Pendientes».
 *
 * - Las reglas (fechas, avisos, importes, qué está sin pagar) están en cf-r35-core.js y se prueban con Node.
 * - Aquí solo está la parte visual: campos del formulario del evento, paneles de la agenda y la página de pendientes.
 * - Nada de lo que hace este módulo envía mensajes ni emite facturas por sí solo: «Facturar» solo rellena el formulario de factura.
 */
(function(root){
'use strict';
const C=root.CFR35Core;
if(!C)return;
const doc=()=>root.document;
const $=id=>doc().getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(Number(v)||0);
const text=C.text;
const plural=(n,one,many)=>n===1?one:many;
const isWeb=()=>!!root.CFWeb?.isWeb?.();
const toast=(title,body)=>{try{root.showToastMessage?.(title,body);}catch(_){/* sin aviso visual */}};
const events=()=>{try{return root.CFR18AgendaSnapshot?.()||[];}catch(_){return [];}};
const records=()=>{try{return root.CFR20Data?.records?.()||[];}catch(_){return [];}};
const incomes=()=>{try{return root.CFR20Data?.incomes?.()||[];}catch(_){return [];}};
const materials=()=>{try{return root.CFR21Materials?.items?.()||[];}catch(_){return [];}};
const notificationTime=()=>{let raw='';try{raw=root.localStorage.getItem('cf_notification_time')||'';}catch(_){raw='';}return C.timeParts(raw);};
const strip=obj=>{const out={...obj};for(const k of Object.keys(out))if(k.startsWith('_'))delete out[k];return out;};

/* Importe escrito a mano: «1250», «1250,5», «1.250,50», «12.5». Devuelve null si está vacío y NaN si no se entiende. */
function parseMoney(raw){
 let s=String(raw??'').replace(/[€\s ]/g,'');
 if(!s)return null;
 if(!/^[0-9.,]+$/.test(s))return NaN;
 const commas=(s.match(/,/g)||[]).length,dots=(s.match(/\./g)||[]).length;
 if(commas>1)return NaN;
 if(commas===1){
  const [int,dec]=s.split(',');
  if(!int||dec.length>2||dec.includes('.'))return NaN;
  if(int.includes('.')&&!/^\d{1,3}(\.\d{3})+$/.test(int))return NaN;
  s=int.replace(/\./g,'')+'.'+dec;
 }else if(dots>1){
  if(!/^\d{1,3}(\.\d{3})+$/.test(s))return NaN;
  s=s.replace(/\./g,'');
 }else if(dots===1){
  const [int,dec]=s.split('.');
  if(dec.length===3&&int.length<=3&&int!=='0')s=int+dec;      // 1.250 = mil doscientos cincuenta
  else if(!int||dec.length>2)return NaN;
 }
 const n=Number(s);
 return Number.isFinite(n)&&n>=0&&n<=10000000?Math.round(n*100)/100:NaN;
}
const showMoney=n=>String(n).replace('.',',');

/* ============================ Evento: campos nuevos del formulario ============================ */
let link=null;                                  // factura que se está preparando a partir de un evento
const val=id=>$(id)?.value??'';
function setVal(id,value){const el=$(id);if(el)el.value=value;}
function setSelect(id,value){
 const el=$(id);if(!el)return;
 const v=String(value);
 if(![...el.options].some(o=>o.value===v)&&v!=='none'){const o=doc().createElement('option');o.value=v;o.textContent=id==='agendaEarlyNotice'?v+' '+plural(Number(v),'día','días')+' antes':v;el.appendChild(o);}
 el.value=v;
}
// El evento tal como está ahora en el formulario (para los avisos y los importes de la ayuda en pantalla).
function draft(){
 const price=parseMoney(val('agendaPrice'));
 const early=val('agendaEarlyNotice');
 return {
  id:text(root.CFR18EditingEvent?.()),evento:val('agendaEventName'),fecha:val('agendaEventDate'),horaInicio:val('agendaEventStart'),
  ubicacion:val('agendaEventLocation'),llevar:val('agendaEventBring'),cliente:val('agendaEventClient'),
  preparacion:val('agendaPrepDate'),avisoPrevioDias:early===''?undefined:early==='none'?'none':Number(early),
  reminderMinutes:val('agendaReminder')==='none'?'none':Number(val('agendaReminder')||60),
  precio:price===null||Number.isNaN(price)?undefined:price,precioIva:Number(val('agendaPriceVat')||C.DEFAULT_VAT),precioIvaIncluido:!!$('agendaPriceIncl')?.checked
 };
}
function fmtDateTime(date){return C.formatDay(C.dayKey(date))+' a las '+C.pad(date.getHours())+':'+C.pad(date.getMinutes());}

function refreshForm(){
 const ev=draft(),hint=$('agendaPrepHint'),moneyHint=$('agendaMoneyHint');
 const lines=[];let warn=false;
 const fecha=text(ev.fecha).slice(0,10),prep=text(ev.preparacion).slice(0,10);
 if(prep&&fecha&&prep>fecha){lines.push('⚠ La preparación no puede ser posterior al día del evento.');warn=true;}
 else if(prep&&fecha&&prep===fecha)lines.push('🛠 Preparas y haces el evento el mismo día.');
 else if(prep&&fecha){
  const days=C.prepDays(ev);
  if(days.length)lines.push('🛠 Días reservados para preparar: '+days.length+' ('+C.formatDay(days[0])+(days.length>1?' – '+C.formatDay(days[days.length-1]):'')+'). El evento es el '+C.formatDay(fecha)+'.');
 }
 if(!isWeb()&&fecha){
  const now=Date.now(),alerts=C.buildAlerts([{...ev,reminderMinutes:'none'}],{now,horizonDays:3650,time:notificationTime(),limit:6});
  for(const a of alerts){
   const far=a.at.getTime()-now>C.SCHEDULE_HORIZON_DAYS*86400000;
   lines.push('🔔 '+(a.kind==='previo'?'Aviso '+a.days+' '+plural(a.days,'día','días')+' antes':'Aviso al empezar la preparación')+': '+fmtDateTime(a.at)+(far?' (el móvil lo programa al abrir la app cuando falten menos de '+C.SCHEDULE_HORIZON_DAYS+' días)':''));
  }
  if(C.earlyDays(ev)&&!alerts.some(a=>a.kind==='previo'))lines.push('🔔 La fecha del aviso previo ya ha pasado: no se programará.');
 }
 if(fecha){
  for(const found of C.prepConflicts(ev,events()).slice(0,3)){
   const name=text(found.event.evento)||'otro evento',day=C.formatDay(text(found.event.fecha));
   lines.push('⚠ '+(found.reason==='prep-other'?'Ese día estás preparando «'+name+'» (evento el '+day+').':found.reason==='same-day'?'Ese día tienes también «'+name+'».':'Durante la preparación tienes «'+name+'» ('+day+').'));
   warn=true;
  }
 }
 if(hint){hint.textContent=lines.join('\n');hint.classList.toggle('cfR35Warn',warn);hint.style.whiteSpace='pre-line';}
 // Precio, IVA y facturación.
 const priceText=val('agendaPrice').trim(),parsed=parseMoney(priceText);
 const billed=!!$('agendaBilled')?.checked,saved=!!events().find(x=>String(x.id)===text(root.CFR18EditingEvent?.()));
 const numberField=$('agendaBillNumberField');if(numberField)numberField.hidden=!billed;
 let message='',bad=false;
 if(priceText&&Number.isNaN(parsed)){message='⚠ No entiendo el importe. Escribe, por ejemplo, 350 o 1250,50.';bad=true;}
 else if(parsed&&parsed>0){
  const m=C.eventMoney({precio:parsed,precioIva:ev.precioIva,precioIvaIncluido:ev.precioIvaIncluido});
  message='Base '+money(m.base)+' + IVA '+String(m.vat).replace('.',',')+' % '+money(m.vatAmount)+' = Total '+money(m.total);
  if(!billed)message+='\nQuedará en «Pendiente de facturar» hasta que lo factures.';
 }else if(!billed)message='Apunta el precio acordado para no olvidar lo que tienes que facturar.';
 if(billed)message=(message?message+'\n':'')+'✅ Marcado como facturado.';
 if(moneyHint){moneyHint.textContent=message;moneyHint.classList.toggle('cfR35Warn',bad);moneyHint.style.whiteSpace='pre-line';}
 const button=$('agendaInvoiceBtn');
 if(button){
  const can=!billed&&parsed>0&&saved;
  button.disabled=!can;button.hidden=billed;
  button.title=can?'Prepara la factura con los datos del evento':!parsed?'Apunta primero el precio del evento':!saved?'Guarda el evento para poder facturarlo':'';
  button.textContent=saved||!parsed?'🧾 FACTURAR ESTE EVENTO':'🧾 FACTURAR (guarda antes el evento)';
 }
}

function onOpenEvent(e){
 const early=C.earlyDays(e);
 setVal('agendaPrepDate',text(e?.preparacion).slice(0,10));
 setSelect('agendaEarlyNotice',early===null?'none':early);
 setVal('agendaPrice',e&&C.eventMoney(e).hasPrice?showMoney(C.eventMoney(e).price):'');
 setVal('agendaPriceVat',String(C.eventMoney(e||{}).vat));
 const incl=$('agendaPriceIncl');if(incl)incl.checked=C.truthy(e?.precioIvaIncluido);
 const billed=$('agendaBilled');if(billed)billed.checked=C.isInvoiced(e);
 setVal('agendaBillNumber',text(e?.facturaNumero));
 refreshForm();
}

/* Campos nuevos que se guardan con el evento. Conserva los datos de facturación ya guardados.
   Los campos vacíos se devuelven vacíos (no se omiten): el evento guardado se sustituye entero y la copia local se mezcla con este objeto,
   así que un precio o una preparación que se borran en el formulario no pueden «resucitar» desde la copia anterior. */
function collectEvent(previous,obj){
 const fecha=text(obj?.fecha).slice(0,10),prep=text(val('agendaPrepDate')).slice(0,10);
 if(prep&&fecha&&prep>fecha)return {error:'La fecha de preparación no puede ser posterior al día del evento.'};
 const price=parseMoney(val('agendaPrice'));
 if(Number.isNaN(price))return {error:'No entiendo el precio del evento. Escribe, por ejemplo, 350 o 1250,50.'};
 const early=val('agendaEarlyNotice'),vat=Number(val('agendaPriceVat')),billed=!!$('agendaBilled')?.checked,wasBilled=C.isInvoiced(previous);
 const number=text(val('agendaBillNumber')).slice(0,60);
 const fields={
  preparacion:prep,
  avisoPrevioDias:early==='none'?'none':(Number(early)||C.DEFAULT_EARLY_DAYS),
  precio:price===null?'':price,
  precioIva:price===null?'':(C.VAT_CHOICES.includes(vat)?vat:C.DEFAULT_VAT),
  precioIvaIncluido:price!==null&&!!$('agendaPriceIncl')?.checked,
  facturado:billed,
  facturaNumero:billed?(number||(wasBilled?text(previous?.facturaNumero):'')):'',
  facturadoEn:billed?(wasBilled&&text(previous?.facturadoEn)?text(previous.facturadoEn):C.todayKey()):''
 };
 return {fields};
}

/* ============================ Evento → factura ============================ */
function findClient(name){
 const wanted=C.normalizeName(name);if(!wanted)return {};
 let list=[];try{list=JSON.parse(root.localStorage.getItem('cf_clients')||'[]');}catch(_){list=[];}
 const found=(Array.isArray(list)?list:[]).find(c=>C.normalizeName(c?.nombre)===wanted);
 return found?{nombre:found.nombre||'',cif:found.cif||'',direccion:found.direccion||'',cp:found.cp||'',ciudad:found.ciudad||'',provincia:found.provincia||'',telefono:found.telefono||'',email:found.email||''}:{nombre:text(name)};
}
function invoiceEvent(id){
 const ev=events().find(x=>String(x.id)===String(id));
 if(!ev){toast('Evento no encontrado','Actualiza la agenda y vuelve a intentarlo.');return false;}
 const m=C.eventMoney(ev);
 if(C.isInvoiced(ev)){toast('Ya facturado','Este evento ya está marcado como facturado.');return false;}
 if(!m.hasPrice){toast('Falta el precio','Abre el evento y apunta el precio acordado.');root.openAgendaEventModal?.(ev.id);return false;}
 // Si el formulario está abierto con un precio sin guardar, se pide guardarlo antes: la factura y el evento deben coincidir.
 const modal=$('agendaEventModal');
 if(modal&&!modal.classList.contains('hidden')&&text(root.CFR18EditingEvent?.())===String(ev.id)){
  const now=draft(),was=C.eventMoney(ev);
  if(Math.abs((now.precio||0)-was.price)>0.004||now.precioIva!==was.vat||now.precioIvaIncluido!==was.vatIncluded){
   const msg=$('agendaMsg');if(msg){msg.className='msg err';msg.textContent='Guarda el evento con el nuevo precio antes de facturarlo.';}
   return false;
  }
 }
 const plan=C.invoiceFromEvent(ev),client=findClient(ev.cliente);
 if(typeof root.CFR33InvoicePrefill!=='function'){toast('Factura no disponible','No se ha cargado el formulario de factura.');return false;}
 link={eventId:String(ev.id),client:client.nombre||text(ev.cliente),total:m.total,reference:plan.reference};
 root.closeAgendaEventModal?.();
 root.CFR33InvoicePrefill({client,lines:plan.lines,vat:String(plan.vat),mixed:false,retention:0,referenceText:plan.reference,
  note:'Factura preparada a partir del evento «'+(text(ev.evento)||'Evento')+'»'+(client.cif?'':'. Falta el CIF/NIF del cliente')+'. Revisa los datos y el importe: nada se ha guardado ni emitido todavía. Al emitirla, el evento se marcará como facturado.'});
 return true;
}
async function markEventInvoiced(eventId,number){
 const ev=events().find(x=>String(x.id)===String(eventId));if(!ev)return false;
 const updated=strip(C.markInvoiced(ev,number,C.todayKey()));
 await root.callAction({accion:'guardarEvento',evento:JSON.stringify(updated)});
 try{await root.loadAgenda?.(false);}catch(_){/* la lista se actualizará más tarde */}
 toast('Evento facturado','«'+(text(ev.evento)||'Evento')+'» ya consta como facturado con el número '+text(number)+'.');
 return true;
}
async function afterInvoiceIssued(number,payload){
 if(!link||!C.invoiceMatchesEvent(link,payload))return;
 const eventId=link.eventId;link=null;
 try{await markEventInvoiced(eventId,number);}
 catch(e){console.warn('La factura se emitió, pero no se pudo marcar el evento como facturado',e);toast('Factura emitida','No se pudo marcar el evento como facturado: ábrelo y marca «Ya está facturado».');}
}

/* ============================ Agenda: tarjetas, días de preparación y paneles ============================ */
function calendarEvents(list){
 const out=list.slice();
 for(const ev of list){
  for(const day of C.prepDays(ev))out.push({id:ev.id,evento:'🛠 Preparar: '+(text(ev.evento)||'Evento'),fecha:day,horaInicio:'',cliente:text(ev.cliente),ubicacion:'',_prep:true});
 }
 return out;
}
function cardExtras(e){
 const bits=[],fecha=text(e.fecha).slice(0,10),prep=C.prepDay(e);
 if(prep&&prep!==fecha){
  const days=C.prepDays(e).length;
  bits.push('🛠 Preparar desde el '+C.formatDay(prep)+(days?' ('+days+' '+plural(days,'día','días')+')':''));
 }
 const state=C.billingState(e),m=C.eventMoney(e);
 if(state==='pendiente')bits.push('💶 '+money(m.total)+' · pendiente de facturar');
 else if(state==='facturado')bits.push('✅ Facturado'+(text(e.facturaNumero)?' · '+text(e.facturaNumero):''));
 else if(fecha&&fecha<=C.todayKey())bits.push('⚠ Sin precio');
 return bits.length?'<div class="agendaCardMeta cfR35CardBits">'+bits.map(b=>'<span>'+esc(b)+'</span>').join('')+'</div>':'';
}
function cardActions(e){
 return C.billingState(e)==='pendiente'?'<button type="button" class="cfR35InvoiceBtn" data-cf-r35-invoice="'+esc(e.id)+'">🧾 FACTURAR</button>':'';
}
function daysLabel(n){return n<=0?'hoy':n===1?'mañana':'en '+n+' días';}
function renderAgendaPanels(){
 const host=$('cfR35AgendaPanels');if(!host)return;
 const list=events(),now=Date.now();
 const prep=C.prepAgenda(list,{now,aheadDays:7}).slice(0,6),toInvoice=C.eventsToInvoice(list,{now}),noPrice=C.eventsWithoutPrice(list,{now});
 const html=[];
 if(prep.length){
  html.push('<div class="cfR35Panel"><h4>🛠 PARA PREPARAR</h4>'+prep.map(p=>{
   const e=p.event,when=p.state==='en-curso'?'Preparación en curso desde el '+C.formatDay(p.prep):'Empiezas a preparar '+daysLabel(p.daysToPrep)+' ('+C.formatDay(p.prep)+')';
   return '<button type="button" class="cfR35PanelRow '+(p.state==='en-curso'?'now':'')+'" data-cf-r35-open="'+esc(e.id)+'"><span><strong>'+esc(text(e.evento)||'Evento')+'</strong><small>'+esc(when)+' · evento '+esc(C.formatDay(p.fecha))+(text(e.llevar)?' · '+esc(text(e.llevar).slice(0,60)):'')+'</small></span><b>›</b></button>';
  }).join('')+'</div>');
 }
 if(toInvoice.length){
  const total=C.round2(toInvoice.reduce((s,x)=>s+x.money.total,0));
  html.push('<div class="cfR35Panel"><h4>💶 PENDIENTE DE FACTURAR · '+toInvoice.length+' · '+esc(money(total))+'</h4>'+toInvoice.slice(0,3).map(x=>{
   const e=x.event;
   return '<div class="cfR35PanelRow"><span><strong>'+esc(text(e.evento)||'Evento')+'</strong><small>'+esc(C.formatDay(x.fecha))+(text(e.cliente)?' · '+esc(text(e.cliente)):'')+' · '+esc(money(x.money.total))+(x.past?' · celebrado hace '+x.days+' '+plural(x.days,'día','días'):'')+'</small></span><button type="button" data-cf-r35-invoice="'+esc(e.id)+'">FACTURAR</button></div>';
  }).join('')+(toInvoice.length>3?'<button type="button" class="cfR35More" data-cf-r35-go="events">Ver los '+toInvoice.length+' en Pendientes ›</button>':'')+'</div>');
 }
 if(noPrice.length){
  html.push('<div class="cfR35Panel cfR35Alert"><h4>⚠ SIN PRECIO · '+noPrice.length+'</h4><p>'+(noPrice.length===1?'Un evento ya celebrado no tiene':noPrice.length+' eventos ya celebrados no tienen')+' precio apuntado, así que no sabrás qué facturar.</p><button type="button" class="cfR35More" data-cf-r35-go="events">Revisarlos ›</button></div>');
 }
 host.innerHTML=html.join('');
}

/* ============================ Pendientes ============================ */
const S={view:'all',period:'year',refs:[],loading:false};
const visible=()=>{const page=$('cfR35PendingPage');return !!page&&!page.classList.contains('hidden');};
function pendingData(){
 const now=Date.now(),year=new Date().getFullYear();
 const from=S.period==='year'?year+'-01-01':'',to=S.period==='year'?year+'-12-31':'';
 return {
  now,
  invoices:C.unpaidInvoices(records(),{now}),
  incomes:C.pendingIncomes(incomes(),{now}),
  expenses:C.independentExpenses(incomes(),materials(),{from,to}),
  events:C.eventsToInvoice(events(),{now}),
  noPrice:C.eventsWithoutPrice(events(),{now})
 };
}
function ref(item){S.refs.push(item);return S.refs.length-1;}
function ageLabel(days){
 if(days===null||days===undefined||Number.isNaN(days))return '';
 if(days<=0)return 'hoy';return 'hace '+days+' '+plural(days,'día','días');
}
function rowHtml({title,sub,amount,amountLabel,late,actions}){
 return '<div class="cfR35Row'+(late?' late':'')+'"><div class="cfR35RowMain"><strong>'+esc(title)+'</strong><span>'+esc(sub)+'</span></div><div class="cfR35RowAmount">'+esc(amount)+(amountLabel?'<small>'+esc(amountLabel)+'</small>':'')+'</div><div class="cfR35RowActions">'+actions+'</div></div>';
}
const btn=(act,i,label,cls='')=>'<button type="button" class="'+cls+'" data-cf-r35-act="'+act+'" data-i="'+i+'">'+label+'</button>';
function section(id,title,summary,body,note){
 const hidden=S.view!=='all'&&S.view!==id;
 return '<div class="cfR35Section" data-section="'+id+'"'+(hidden?' hidden':'')+'><h3>'+title+'<span class="cfR35Count">'+esc(summary)+'</span></h3>'+(note?'<p class="settingsHint">'+note+'</p>':'')+body+'</div>';
}
function invoiceRow(x){
 const r=x.record,partial=x.state==='parcial';
 const sub=[C.formatDay(x.fecha),ageLabel(x.days),partial?'cobrado '+money(x.paid):''].filter(Boolean).join(' · ');
 return rowHtml({title:(text(r.numeroFactura)||'Factura')+' · '+(text(r.tercero)||'Sin cliente'),sub,amount:money(x.due),amountLabel:partial?'por cobrar':'',late:x.days!==null&&x.days>60,
  actions:btn('pay-invoice',ref(r),'COBRO','primary')+btn('view-invoice',ref(r),'VER')});
}
function renderPending(){
 const host=$('cfR35PendingBody');if(!host)return;
 S.refs=[];
 const d=pendingData();
 const html=[];
 // Resumen superior
 const cards=[
  ['invoices','Facturas sin pagar',d.invoices.total,d.invoices.pending.length+' '+plural(d.invoices.pending.length,'factura','facturas')],
  ['incomes','Ingresos por cobrar',d.incomes.total,d.incomes.rows.length+' '+plural(d.incomes.rows.length,'ingreso','ingresos')],
  ['expenses','Gastos independientes',C.round2(d.expenses.totalIncomeMaterial+d.expenses.totalInvoices),(d.expenses.incomeRows.length+d.expenses.invoiceRows.length)+' '+plural(d.expenses.incomeRows.length+d.expenses.invoiceRows.length,'apunte','apuntes')],
  ['events','Eventos por facturar',C.round2(d.events.reduce((s,x)=>s+x.money.total,0)),d.events.length+' '+plural(d.events.length,'evento','eventos')]
 ];
 html.push('<div class="cfR35Totals">'+cards.map(([id,label,amount,count])=>'<button type="button" class="cfR35Total'+(S.view===id?' active':'')+'" data-cf-pending-view="'+id+'"><small>'+esc(label)+'</small><strong>'+esc(money(amount))+'</strong><span>'+esc(count)+'</span></button>').join('')+'</div>');

 // Facturas sin pagar
 let body=d.invoices.pending.length?d.invoices.pending.map(invoiceRow).join(''):'<div class="cfR35Empty">✅ No hay facturas pendientes de cobro.</div>';
 if(d.invoices.unknown.length){
  body+='<details class="cfR35Unknown"><summary>Cobro sin indicar · '+d.invoices.unknown.length+' '+plural(d.invoices.unknown.length,'factura','facturas')+' · '+esc(money(d.invoices.totalUnknown))+'</summary><p class="settingsHint">Facturas emitidas antes del control de cobros: no consta si están cobradas. Abre cada una con COBRO para indicarlo.</p>'+d.invoices.unknown.map(invoiceRow).join('')+'</details>';
 }
 html.push(section('invoices','🧾 FACTURAS SIN PAGAR',d.invoices.pending.length?d.invoices.pending.length+' · '+money(d.invoices.total):'al día',body));

 // Ingresos independientes por cobrar
 body=d.incomes.rows.length?d.incomes.rows.map(x=>{
  const r=x.record;
  return rowHtml({title:(text(r.persona)||'Sin nombre')+(text(r.servicio)?' · '+text(r.servicio):''),sub:[C.formatDay(x.fecha),ageLabel(x.days),text(r.proyecto)?'Proyecto: '+text(r.proyecto):'',x.state==='parcial'?'cobrado '+money(x.collected)+' de '+money(x.agreed):''].filter(Boolean).join(' · '),
   amount:money(x.due),amountLabel:'por cobrar',late:x.days!==null&&x.days>60,actions:btn('pay-income',ref(r),'COBRO','primary')+btn('view-income',ref(r),'VER')});
 }).join(''):'<div class="cfR35Empty">✅ No hay ingresos independientes por cobrar.</div>';
 html.push(section('incomes','💼 INGRESOS INDEPENDIENTES POR COBRAR',d.incomes.rows.length?d.incomes.rows.length+' · '+money(d.incomes.total):'al día',body));

 // Gastos independientes
 const ex=d.expenses,exTotal=C.round2(ex.totalIncomeMaterial+ex.totalInvoices);
 body='<div class="field cfR35Period"><label for="cfR35ExpensePeriod">Período</label><select id="cfR35ExpensePeriod" class="select"><option value="year"'+(S.period==='year'?' selected':'')+'>Este año</option><option value="all"'+(S.period==='all'?' selected':'')+'>Todo</option></select></div>';
 if(ex.projects.length){
  body+='<h4>Por proyecto</h4><div class="cfR35Table"><div class="head"><span>Proyecto</span><span>Material de ingresos</span><span>Facturas de material</span><span>Total</span></div>'+ex.projects.map(p=>'<div><span>'+esc(p.project)+'</span><span>'+esc(money(p.materialIncome))+'</span><span>'+esc(money(p.materialInvoices))+'</span><b>'+esc(money(C.round2(p.materialIncome+p.materialInvoices)))+'</b></div>').join('')+'</div>';
 }
 body+='<h4>Material de ingresos independientes · '+esc(money(ex.totalIncomeMaterial))+'</h4>';
 body+=ex.incomeRows.length?ex.incomeRows.map(x=>rowHtml({title:(x.project||'Sin proyecto')+' · '+(text(x.record.persona)||'Sin nombre'),sub:[C.formatDay(x.fecha),text(x.record.servicio)].filter(Boolean).join(' · '),amount:money(x.amount),actions:btn('view-income',ref(x.record),'VER')})).join(''):'<div class="cfR35Empty">Sin material apuntado en tus ingresos independientes.</div>';
 body+='<h4>Facturas de material por proyecto · '+esc(money(ex.totalInvoices))+'</h4>';
 body+=ex.invoiceRows.length?ex.invoiceRows.map(x=>rowHtml({title:(x.project||'Sin proyecto')+' · '+(x.vendor||'Sin proveedor'),sub:C.formatDay(x.fecha),amount:money(x.amount),actions:btn('view-material',ref(x.record),'VER')})).join(''):'<div class="cfR35Empty">Todavía no has añadido facturas de material a ningún proyecto.</div>';
 html.push(section('expenses','🧰 GASTOS INDEPENDIENTES',(ex.incomeRows.length+ex.invoiceRows.length)?money(exTotal):'sin gastos',body,'Lo que gastas fuera de «Compras»: el material de tus ingresos independientes y las facturas de material de cada proyecto.'));

 // Eventos por facturar
 body=d.events.length?d.events.map(x=>{
  const e=x.event;
  return rowHtml({title:text(e.evento)||'Evento',sub:[C.formatDay(x.fecha),text(e.cliente),x.past?'celebrado '+ageLabel(x.days):'próximo'].filter(Boolean).join(' · '),amount:money(x.money.total),amountLabel:'con IVA',
   actions:btn('invoice-event',ref(e),'FACTURAR','primary')+btn('open-event',ref(e),'ABRIR')});
 }).join(''):'<div class="cfR35Empty">✅ No hay eventos con precio pendientes de facturar.</div>';
 if(d.noPrice.length){
  body+='<h4>Celebrados sin precio · '+d.noPrice.length+'</h4>'+d.noPrice.map(e=>rowHtml({title:text(e.evento)||'Evento',sub:[C.formatDay(text(e.fecha)),text(e.cliente)].filter(Boolean).join(' · '),amount:'—',amountLabel:'sin precio',actions:btn('open-event',ref(e),'AÑADIR PRECIO','primary')})).join('');
 }
 html.push(section('events','🎫 EVENTOS POR FACTURAR',d.events.length?d.events.length+' · '+money(d.events.reduce((s,x)=>s+x.money.total,0)):'al día',body));
 host.innerHTML=html.join('');
 for(const el of doc().querySelectorAll('#cfR35PendingChips button'))el.classList.toggle('active',el.dataset.cfPendingView===S.view);
 return d;
}
function setStatus(message){const el=$('cfR35PendingStatus');if(el)el.textContent=message||'';}
async function refreshData(){
 if(S.loading)return;
 S.loading=true;setStatus('Actualizando datos de Google…');
 const jobs=[root.loadPendingIncome?.(false),root.CFR21Materials?.load?.(),root.loadAgenda?.(false),root.syncFromSheets?.()];
 const results=await Promise.allSettled(jobs.map(j=>Promise.resolve(j)));
 S.loading=false;
 setStatus(results.some(r=>r.status==='rejected')?'Sin conexión con alguno de los datos: se muestra lo último que había guardado.':'');
 if(visible())renderPending();
 refreshHome();
}
function openPending(view){
 if(['all','invoices','incomes','expenses','events'].includes(view))S.view=view;
 root.only?.('cfR35PendingPage');root.nav?.('home');
 renderPending();
 refreshData();
}
function plainCount(n,one,many){return n+' '+plural(n,one,many);}
function refreshHome(){
 const sub=$('cfR35HomeEntrySub');
 if(visible())renderPending();
 if(!sub)return;
 try{
  const s=C.pendingSummary({records:records(),incomes:incomes(),events:events(),now:Date.now()});
  const parts=[];
  if(s.invoices)parts.push(plainCount(s.invoices,'factura sin pagar','facturas sin pagar')+' · '+money(s.invoicesTotal));
  if(s.incomes)parts.push(plainCount(s.incomes,'ingreso por cobrar','ingresos por cobrar')+' · '+money(s.incomesTotal));
  if(s.events)parts.push(plainCount(s.events,'evento por facturar','eventos por facturar'));
  sub.textContent=parts.length?parts.join(' · ').toUpperCase():'TODO AL DÍA · FACTURAS, GASTOS Y EVENTOS';
 }catch(_){sub.textContent='FACTURAS SIN PAGAR · GASTOS · EVENTOS POR FACTURAR';}
}

/* ============================ Eventos de la interfaz ============================ */
function onClick(event){
 const target=event.target.closest?.('button,[data-cf-r35-open],[data-cf-r35-invoice],[data-cf-r35-go]');if(!target)return;
 const invoice=target.closest('[data-cf-r35-invoice]');
 if(invoice){event.preventDefault();invoiceEvent(invoice.dataset.cfR35Invoice);return;}
 const open=target.closest('[data-cf-r35-open]');
 if(open){event.preventDefault();root.openAgendaEventModal?.(open.dataset.cfR35Open);return;}
 const go=target.closest('[data-cf-r35-go]');
 if(go){event.preventDefault();openPending(go.dataset.cfR35Go);return;}
 const view=target.closest('[data-cf-pending-view]');
 if(view){S.view=S.view===view.dataset.cfPendingView&&view.classList.contains('cfR35Total')?'all':view.dataset.cfPendingView;renderPending();return;}
 const act=target.closest('[data-cf-r35-act]');
 if(act){
  const item=S.refs[Number(act.dataset.i)];if(!item)return;
  switch(act.dataset.cfR35Act){
   case 'pay-invoice':root.openCFPayment?.('factura',root.CFR20Payments?.invoiceKey?.(item)||'factura:'+text(item.requestId||item.id||item._key));break;
   case 'view-invoice':root.openRecordData?.(item);break;
   case 'pay-income':root.openCFPayment?.('ingreso',String(item.id));break;
   case 'view-income':root.openPendingIncomeForm?.(String(item.id));break;
   case 'view-material':if(root.CFR21Materials?.openItem)root.CFR21Materials.openItem(item.id);break;
   case 'invoice-event':invoiceEvent(item.id);break;
   case 'open-event':root.openAgendaEventModal?.(item.id);break;
  }
 }
}
function init(){
 const d=doc();if(!d||init.done)return;init.done=true;
 d.addEventListener('click',event=>{
  if(event.target.closest?.('#cfR35AgendaPanels,#cfR35PendingPage,#agendaUpcoming'))onClick(event);
  const invoiceBtn=event.target.closest?.('#agendaInvoiceBtn');
  if(invoiceBtn&&!invoiceBtn.disabled){event.preventDefault();invoiceEvent(root.CFR18EditingEvent?.());}
 });
 const refresh=event=>{if(event.target?.closest?.('#agendaEventModal'))refreshForm();};
 d.addEventListener('input',refresh);d.addEventListener('change',event=>{
  refresh(event);
  if(event.target?.id==='cfR35ExpensePeriod'){S.period=event.target.value==='all'?'all':'year';renderPending();}
 });
 // Al cerrar el cobro (guardado o no), la lista de pendientes se pone al día.
 const modal=$('cfR20PaymentModal');
 if(modal&&root.MutationObserver)new root.MutationObserver(()=>{if(modal.classList.contains('hidden')&&visible())setTimeout(()=>{renderPending();refreshHome();},300);}).observe(modal,{attributes:true,attributeFilter:['class']});
 refreshHome();
}
if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init);else init();

/*i18n-en:start*/
// Textos fijos en inglés: el módulo de idiomas traduce por frase exacta, así que lo que lleva números o nombres sigue en español. Las lenguas sin entrada propia ven el español (catalán, neerlandés y polaco, el inglés).
root.CFi18n?.addTranslations?.({en:{
 '🛠 Preparación del evento':'🛠 Event preparation',
 'Fecha de preparación':'Preparation date',
 'Avisarme con antelación':'Remind me in advance',
 'Sin aviso previo':'No early reminder',
 '3 días antes':'3 days before',
 '5 días antes':'5 days before',
 '7 días antes':'7 days before',
 '10 días antes':'10 days before',
 '14 días antes':'14 days before',
 'La fecha de preparación es el primer día que necesitas estar libre: se marca en el calendario y el móvil te avisa ese día. El aviso con antelación llega a la hora que elegiste en Ajustes (por defecto, las 09:00).':'The preparation date is the first day you need to be free: it is marked on the calendar and your phone reminds you that day. The early reminder arrives at the time you chose in Settings (09:00 by default).',
 'En Windows no hay avisos en segundo plano: los eventos por preparar aparecen en la agenda y en Pendientes. Los avisos suenan en el iPhone o Android donde tengas la app.':'Windows has no background reminders: events to prepare appear in the calendar and in Pending. Reminders ring on the iPhone or Android where you have the app.',
 '💶 Precio y facturación':'💶 Price and invoicing',
 'Precio acordado (€)':'Agreed price (€)',
 'IVA':'VAT',
 '0 % (exento)':'0 % (exempt)',
 'El precio ya incluye el IVA':'The price already includes VAT',
 'Ya está facturado':'Already invoiced',
 'Número de factura (opcional)':'Invoice number (optional)',
 '🧾 FACTURAR ESTE EVENTO':'🧾 INVOICE THIS EVENT',
 'Sin precio todavía':'No price yet',
 'Por ejemplo CF-2026-0042':'For example CF-2026-0042',
 '⚠ La preparación no puede ser posterior al día del evento.':'⚠ The preparation cannot be after the event day.',
 '🛠 Preparas y haces el evento el mismo día.':'🛠 You prepare and hold the event on the same day.',
 '🔔 La fecha del aviso previo ya ha pasado: no se programará.':'🔔 The early reminder date has already passed: it will not be scheduled.',
 '⚠ No entiendo el importe. Escribe, por ejemplo, 350 o 1250,50.':'⚠ I do not understand the amount. Type, for example, 350 or 1250,50.',
 'Apunta el precio acordado para no olvidar lo que tienes que facturar.':'Note the agreed price so you do not forget what you have to invoice.',
 '✅ Marcado como facturado.':'✅ Marked as invoiced.',
 'Prepara la factura con los datos del evento':'Prepare the invoice with the event data',
 'Apunta primero el precio del evento':'Note the event price first',
 'Guarda el evento para poder facturarlo':'Save the event so you can invoice it',
 '🧾 FACTURAR (guarda antes el evento)':'🧾 INVOICE (save the event first)',
 'La fecha de preparación no puede ser posterior al día del evento.':'The preparation date cannot be after the event day.',
 'No entiendo el precio del evento. Escribe, por ejemplo, 350 o 1250,50.':'I do not understand the event price. Type, for example, 350 or 1250,50.',
 'Evento no encontrado':'Event not found',
 'Actualiza la agenda y vuelve a intentarlo.':'Refresh the calendar and try again.',
 'Ya facturado':'Already invoiced',
 'Este evento ya está marcado como facturado.':'This event is already marked as invoiced.',
 'Falta el precio':'Price missing',
 'Abre el evento y apunta el precio acordado.':'Open the event and note the agreed price.',
 'Guarda el evento con el nuevo precio antes de facturarlo.':'Save the event with the new price before invoicing it.',
 'Factura no disponible':'Invoice not available',
 'No se ha cargado el formulario de factura.':'The invoice form has not loaded.',
 'Evento facturado':'Event invoiced',
 'Factura emitida':'Invoice issued',
 'La factura se emitió, pero no se pudo marcar el evento como facturado':'The invoice was issued, but the event could not be marked as invoiced',
 'No se pudo marcar el evento como facturado: ábrelo y marca «Ya está facturado».':'The event could not be marked as invoiced: open it and tick «Already invoiced».',
 'Aviso al empezar la preparación':'Reminder when the preparation starts',
 '✅ Facturado':'✅ Invoiced',
 '⚠ Sin precio':'⚠ No price',
 'FACTURAR':'INVOICE',
 'Revisarlos ›':'Review them ›',
 'Un evento ya celebrado no tiene precio apuntado, así que no sabrás qué facturar.':'A past event has no price noted, so you will not know what to invoice.',
 'PENDIENTES':'PENDING',
 'Lo que falta por cobrar, pagar o facturar':'What is left to collect, pay or invoice',
 'Todo':'All',
 'Facturas sin pagar':'Unpaid invoices',
 'Ingresos por cobrar':'Income to collect',
 'Gastos independientes':'Independent expenses',
 'Eventos por facturar':'Events to invoice',
 '🧾 FACTURAS SIN PAGAR':'🧾 UNPAID INVOICES',
 'COBRO':'PAYMENT',
 'VER':'VIEW',
 'por cobrar':'to collect',
 '💼 INGRESOS INDEPENDIENTES POR COBRAR':'💼 INDEPENDENT INCOME TO COLLECT',
 '🧰 GASTOS INDEPENDIENTES':'🧰 INDEPENDENT EXPENSES',
 'Lo que gastas fuera de «Compras»: el material de tus ingresos independientes y las facturas de material de cada proyecto.':'What you spend outside «Purchases»: the material of your independent income and the material invoices of each project.',
 'Período':'Period',
 'Este año':'This year',
 'Por proyecto':'By project',
 'Proyecto':'Project',
 'Material de ingresos':'Income material',
 'Facturas de material':'Material invoices',
 '🎫 EVENTOS POR FACTURAR':'🎫 EVENTS TO INVOICE',
 'con IVA':'with VAT',
 'ABRIR':'OPEN',
 'sin precio':'no price',
 'AÑADIR PRECIO':'ADD PRICE',
 'Mostrar':'Show',
 'Sin nombre':'No name',
 'Sin proyecto':'No project',
 'sin gastos':'no expenses',
 '✅ No hay facturas pendientes de cobro.':'✅ There are no invoices pending collection.',
 '✅ No hay ingresos independientes por cobrar.':'✅ There is no independent income to collect.',
 '✅ No hay eventos con precio pendientes de facturar.':'✅ There are no priced events waiting to be invoiced.',
 'Actualizando datos de Google…':'Updating data from Google…',
 'Sin conexión con alguno de los datos: se muestra lo último que había guardado.':'No connection for some of the data: the last saved information is shown.',
 'Abrir pendientes: facturas sin pagar, gastos independientes y eventos por facturar':'Open pending: unpaid invoices, independent expenses and events to invoice',
 'FACTURAS SIN PAGAR · GASTOS · EVENTOS POR FACTURAR':'UNPAID INVOICES · EXPENSES · EVENTS TO INVOICE'
}});
/*i18n-en:end*/
root.CFR35=Object.freeze({parseMoney,onOpenEvent,collectEvent,refreshForm,invoiceEvent,markEventInvoiced,afterInvoiceIssued,calendarEvents,cardExtras,cardActions,renderAgendaPanels,openPending,renderPending,refreshHome,refreshData,
 state:()=>({link:link&&{...link},view:S.view,period:S.period})});
if(typeof module!=='undefined'&&module.exports)module.exports=root.CFR35;
})(typeof window!=='undefined'?window:globalThis);
