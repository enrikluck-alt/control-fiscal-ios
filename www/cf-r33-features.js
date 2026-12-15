/* R33: resumen trimestral orientativo (modelos 303 y 130) y copia de seguridad exportable.
   - Los cálculos fiscales están en cf-fiscal-calc.js (un único sitio para la app, el PDF y la validación).
   - Nada de lo que hace este módulo escribe en Google Sheets/Drive: solo lee y genera un archivo local. */
(function(root){
'use strict';
const doc=()=>root.document;
const $=id=>doc().getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(Number(v)||0);
const pct=v=>String(Number(v)||0).replace('.',',')+' %';
const fiscal=()=>{if(!root.CFFiscalCalc)throw Error('No se ha cargado el módulo de cálculo fiscal.');return root.CFFiscalCalc;};
const account=()=>{try{return root.CFGoogleAccount?.active?.()?.id||'local';}catch(_){return 'local';}};
const store={
 get(key){try{return root.localStorage.getItem(key);}catch(_){return null;}},
 set(key,value){try{root.localStorage.setItem(key,value);return true;}catch(_){return false;}}
};

/* ---------------------------------------------------------------- */
/* Resumen trimestral                                                */
/* ---------------------------------------------------------------- */
const QUARTER_LABELS={1:'1.º trimestre (enero–marzo)',2:'2.º trimestre (abril–junio)',3:'3.º trimestre (julio–septiembre)',4:'4.º trimestre (octubre–diciembre)'};
const prevKey=(year,quarter)=>'cf_r33_130_'+account()+'_'+year+'_'+quarter;
const S={year:0,quarter:0,includeIncomes:false,data:null,loading:false,error:''};

// El primer mes de cada trimestre es cuando se presentan los modelos del trimestre anterior.
function defaultPeriod(now=new Date()){
 const month=now.getMonth(),year=now.getFullYear();
 if(month%3===0)return month===0?{year:year-1,quarter:4}:{year,quarter:month/3};
 return {year,quarter:Math.floor(month/3)+1};
}
function savedPrevious(year,quarter){const n=Number(store.get(prevKey(year,quarter)));return Number.isFinite(n)&&n>=0?n:0;}

function yearsAvailable(data,selected){
 const years=new Set([new Date().getFullYear(),selected]);
 const add=list=>(list||[]).forEach(r=>{const q=fiscal().quarterOf(r?.fecha);if(q)years.add(q.year);});
 if(data){add(data.invoices);add(data.purchases);add(data.incomes);}
 return [...years].filter(y=>y>=2000&&y<=2200).sort((a,b)=>b-a);
}

function computeReport(data,year,quarter,includeIncomes,previousPayments){
 return fiscal().quarterReport({year,quarter,invoices:data.invoices,purchases:data.purchases,incomes:data.incomes,options:{includeIncomes,previousPayments}});
}

function rateRows(list){
 if(!list.length)return '<div class="cfR33Row cfR33Empty"><span>Sin operaciones en el trimestre</span></div>';
 return list.map(g=>'<div class="cfR33Row"><span>'+esc(pct(g.tipo))+'</span><span>Base '+esc(money(g.base))+'</span><strong>'+esc(money(g.cuota))+'</strong></div>').join('');
}
function resultBox(label,value,positiveText,otherText){
 const positive=value>0;
 return '<div class="cfR33Result '+(positive?'cfR33Pay':'cfR33Free')+'"><span>'+esc(label)+'</span><strong>'+esc(money(value))+'</strong><small>'+esc(positive?positiveText:otherText)+'</small></div>';
}
function reportHTML(r){
 const iva=r.iva,irpf=r.irpf;
 return '<div class="invoiceSection cfR33Card"><h3>IVA · MODELO 303</h3>'
  +'<p class="settingsHint">'+esc(QUARTER_LABELS[r.quarter])+' de '+r.year+' · '+r.counts.facturas+' facturas emitidas, '+r.counts.compras+' compras'+(r.includeIncomes?', '+r.counts.ingresos+' ingresos independientes':'')+'</p>'
  +'<h4>IVA repercutido (lo que has facturado)</h4>'+rateRows(iva.devengado)
  +'<div class="cfR33Row cfR33Sum"><span>Total repercutido</span><span>Base '+esc(money(iva.devengadoBase))+'</span><strong>'+esc(money(iva.devengadoCuota))+'</strong></div>'
  +'<h4>IVA soportado (lo que has pagado en compras)</h4>'+rateRows(iva.soportado)
  +'<div class="cfR33Row cfR33Sum"><span>Total soportado</span><span>Base '+esc(money(iva.soportadoBase))+'</span><strong>'+esc(money(iva.soportadoCuota))+'</strong></div>'
  +resultBox('Resultado orientativo del IVA',iva.resultado,'A ingresar a Hacienda (orientativo)',iva.resultado<0?'A compensar o a devolver (orientativo)':'Sin diferencia en este trimestre')
  +'</div>'
  +'<div class="invoiceSection cfR33Card"><h3>IRPF · MODELO 130</h3>'
  +'<p class="settingsHint">Acumulado desde el 1 de enero hasta el final del '+esc(QUARTER_LABELS[r.quarter].split(' (')[0])+'.</p>'
  +'<div class="cfR33Row"><span>Ingresos (sin IVA)</span><strong>'+esc(money(irpf.ingresosAcumulados))+'</strong></div>'
  +'<div class="cfR33Row"><span>Gastos (sin IVA)</span><strong>'+esc(money(irpf.gastosAcumulados))+'</strong></div>'
  +'<div class="cfR33Row cfR33Sum"><span>Rendimiento neto</span><strong>'+esc(money(irpf.rendimientoNeto))+'</strong></div>'
  +'<div class="cfR33Row"><span>20 % del rendimiento neto</span><strong>'+esc(money(irpf.pagoBruto))+'</strong></div>'
  +'<div class="cfR33Row"><span>Retenciones soportadas en tus facturas</span><strong>−'+esc(money(irpf.retenciones))+'</strong></div>'
  +'<div class="field cfR33PrevField"><label for="cfR33Prev">Pagos del modelo 130 ya ingresados en trimestres anteriores de este año (€)</label>'
  +'<input id="cfR33Prev" class="input" type="number" inputmode="decimal" min="0" step="0.01" value="'+esc(String(irpf.pagosAnteriores))+'" oninput="CFR33.previousChanged()">'
  +'<small class="settingsHint">Suma de lo que ingresaste en el 130 de los trimestres anteriores. Se guarda solo en este dispositivo.</small></div>'
  +'<div id="cfR33IrpfResult">'+irpfResultHTML(r)+'</div>'
  +'</div>';
}
function irpfResultHTML(r){
 return resultBox('Resultado orientativo del IRPF',r.irpf.resultado,'A ingresar en el modelo 130 (orientativo)','Sin ingreso en este trimestre (resultado ≤ 0)');
}
const DISCLAIMER='Cálculo orientativo con los datos de Control Fiscal; no sustituye a tu gestor ni a la presentación oficial. '
 +'Se cuentan todas las facturas emitidas (también las archivadas) y todas las compras del trimestre, estén o no pagadas; los borradores no cuentan. '
 +'Modelo 303: no incluye compensaciones de trimestres anteriores, prorrata, regularizaciones, operaciones intracomunitarias, recargo de equivalencia, regímenes especiales ni criterio de caja. '
 +'Modelo 130: no incluye minoraciones, deducciones, gastos de difícil justificación ni reducciones especiales, y solo aplica a la estimación directa; si en el año anterior al menos el 70 % de tus ingresos llevaron retención, podrías estar exento: consúltalo.';

function setStatus(text,kind){const box=$('cfR33Status');if(!box)return;box.className='msg'+(kind?' '+kind:'');box.textContent=text||'';}

function renderReport(usePrevInput){
 const box=$('cfR33ReportBody');if(!box)return;
 if(S.error){box.innerHTML='';setStatus(S.error,'err');return;}
 if(!S.data){box.innerHTML='';return;}
 try{
  const input=usePrevInput?$('cfR33Prev'):null;
  const previous=input?(input.value===''?0:input.value):savedPrevious(S.year,S.quarter);
  box.innerHTML=reportHTML(computeReport(S.data,S.year,S.quarter,S.includeIncomes,previous));
  const at=S.data.loadedAt?S.data.loadedAt.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}):'';
  setStatus(S.loading?'Actualizando datos…':'Datos cargados'+(at?' a las '+at:'')+'.','');
 }catch(e){
  box.innerHTML='';setStatus(e?.message||'No se pudo calcular el resumen.','err');
 }
}

async function load(){
 if(S.loading)return;
 S.loading=true;S.error='';
 const reload=$('cfR33Reload');if(reload)reload.disabled=true;
 setStatus('Cargando facturas, compras e ingresos…','');
 try{
  const api=root.CFGoogleData;if(!api||typeof api.action!=='function')throw Error('No hay conexión con tus datos.');
  const [sync,incomes]=await Promise.all([api.action({accion:'syncRecords'}),api.action({accion:'listarIngresosPendientes'})]);
  S.data={
   invoices:Array.isArray(sync?.facturacion)?sync.facturacion:[],
   purchases:Array.isArray(sync?.compras)?sync.compras:[],
   incomes:Array.isArray(incomes?.ingresos)?incomes.ingresos:[],
   loadedAt:new Date()
  };
  const select=$('cfR33Year');if(select)fillYears(select);
 }catch(e){
  S.data=null;S.error='No se han podido cargar los datos. Revisa la conexión e inténtalo de nuevo. '+(e?.message?'('+e.message+')':'');
 }finally{
  S.loading=false;if(reload)reload.disabled=false;
 }
 renderReport(false);
}
function fillYears(select){
 const years=yearsAvailable(S.data,S.year);
 select.innerHTML=years.map(y=>'<option value="'+y+'"'+(y===S.year?' selected':'')+'>'+y+'</option>').join('');
}
function readControls(){
 S.year=Number($('cfR33Year')?.value)||S.year;
 S.quarter=Number($('cfR33Quarter')?.value)||S.quarter;
 S.includeIncomes=!!$('cfR33IncludeIncomes')?.checked;
}
function quarterChanged(){
 readControls();
 // Cada trimestre tiene sus propios «pagos anteriores»: se recupera el guardado de ese periodo.
 renderReport(false);
}
function previousChanged(){
 const input=$('cfR33Prev');if(!input||!S.data)return;
 const raw=input.value===''?0:Number(input.value);
 try{
  // Solo se repinta el resultado: el campo no se vuelve a crear, para no perder el foco al teclear.
  const report=computeReport(S.data,S.year,S.quarter,S.includeIncomes,input.value===''?0:input.value);
  const slot=$('cfR33IrpfResult');if(slot)slot.innerHTML=irpfResultHTML(report);
  if(Number.isFinite(raw)&&raw>=0)store.set(prevKey(S.year,S.quarter),String(raw));
  setStatus('','');
 }catch(e){setStatus(e?.message||'Revisa el importe indicado.','err');}
}

function openQuarter(){
 if(typeof root.only!=='function'||typeof root.nav!=='function')throw Error('No se ha cargado la navegación.');
 root.only('formPage');root.nav('sum');
 const header=$('formHeader'),body=$('formBody');
 header.dataset.tipo='ResumenTrimestral';
 body.classList.remove('cfR25CompactBilling','cfR33MixedVat');
 header.innerHTML='<button class="back" onclick="openSummary()">‹</button><div class="headericon">📅</div><div><h2>RESUMEN TRIMESTRAL</h2><p>IVA (303) e IRPF (130) · orientativo</p></div>';
 const period=defaultPeriod();S.year=period.year;S.quarter=period.quarter;S.includeIncomes=false;S.data=null;S.error='';
 body.innerHTML='<div class="cfR33Report">'
  +'<div class="invoiceSection"><h3>PERIODO</h3><div class="two">'
  +'<div class="field"><label for="cfR33Year">Año</label><select id="cfR33Year" class="select" onchange="CFR33.quarterChanged()"></select></div>'
  +'<div class="field"><label for="cfR33Quarter">Trimestre</label><select id="cfR33Quarter" class="select" onchange="CFR33.quarterChanged()">'
  +[1,2,3,4].map(n=>'<option value="'+n+'"'+(n===S.quarter?' selected':'')+'>'+esc(QUARTER_LABELS[n])+'</option>').join('')+'</select></div></div>'
  +'<label class="cfR33InlineToggle"><input type="checkbox" id="cfR33IncludeIncomes" onchange="CFR33.quarterChanged()"> Incluir los ingresos independientes («facturación sin declarar»)</label>'
  +'<p class="settingsHint">Por defecto no se incluyen, porque la app los trata como facturación sin declarar. Si los activas, se suman por su fecha y por el importe previsto completo.</p>'
  +'<button type="button" id="cfR33Reload" class="guideBtn cfR31Wide" onclick="CFR33.reload()">↻ ACTUALIZAR DATOS</button></div>'
  +'<div id="cfR33Status" class="msg" role="status" aria-live="polite"></div>'
  +'<div id="cfR33ReportBody" aria-live="polite"></div>'
  +'<div class="invoiceSection cfR33Disclaimer"><h3>⚠️ IMPORTANTE</h3><p class="settingsHint">'+esc(DISCLAIMER)+'</p></div>'
  +'</div>';
 fillYears($('cfR33Year'));
 body.scrollTop=0;
 return load();
}

/* ---------------------------------------------------------------- */
/* Copia de seguridad                                                */
/* ---------------------------------------------------------------- */
const SECRET_KEY=/(token|secret|password|passwd|contrase|apikey|api_key|authorization|bearer|refresh|credential|private_?key)/i;
function sanitize(value,depth=0){
 if(depth>14)return null;
 if(Array.isArray(value))return value.map(v=>sanitize(v,depth+1));
 if(value&&typeof value==='object'){
  const out={};
  for(const [key,v] of Object.entries(value)){
   if(SECRET_KEY.test(key)||key.startsWith('_'))continue;
   out[key]=sanitize(v,depth+1);
  }
  return out;
 }
 if(typeof value==='string'&&value.length>4000&&/^data:[^;,]+;base64,/.test(value))return '[imagen omitida en la copia]';
 return value;
}
const LOCAL_SETTING_KEYS=['cf_invoice_config','cf_invoice_settings','cf_theme','cf_buy_color','cf_sale_color','cf_pending_income_color','cf_notification_time'];
function readLocalSettings(){
 const out={};
 for(const key of LOCAL_SETTING_KEYS){
  const raw=store.get(key);if(raw===null||raw===undefined)continue;
  try{out[key]=JSON.parse(raw);}catch(_){out[key]=raw;}
 }
 const prefix='cf_r33_130_'+account()+'_';
 const previous={};
 try{for(let i=0;i<root.localStorage.length;i++){const key=root.localStorage.key(i);if(key&&key.startsWith(prefix))previous[key.slice(prefix.length)]=Number(root.localStorage.getItem(key))||0;}}catch(_){}
 if(Object.keys(previous).length)out.pagos_130_anteriores=previous;
 return out;
}

// Secciones de la copia. «required» = datos fiscales: si fallan, no se entrega una copia incompleta.
const SECTIONS=[
 {name:'compras',action:'syncRecords',pick:r=>r.compras,required:true},
 {name:'facturas',action:'syncRecords',pick:r=>r.facturacion,required:true},
 {name:'ingresos_independientes',action:'listarIngresosPendientes',pick:r=>r.ingresos,required:true},
 {name:'presupuestos',action:'listarPresupuestos',pick:r=>r.presupuestos},
 {name:'clientes',action:'listarClientes',pick:r=>r.clientes},
 {name:'inventario',action:'listarInventario',pick:r=>r.items},
 {name:'tipos_inventario',action:'listarTiposInventario',pick:r=>r.tipos},
 {name:'agenda',action:'listarAgenda',pick:r=>r.eventos},
 {name:'documentos',action:'listarDocumentos',pick:r=>r.documentos},
 {name:'facturas_material_proyecto',action:'listarFacturasMaterialProyecto',pick:r=>r.facturas},
 {name:'terceros',action:'listarTerceros',pick:r=>{const {ok,...rest}=r||{};return rest;}},
 {name:'configuracion',action:'obtenerConfiguracion',pick:r=>r.configuracion}
];
function uiBuild(){try{return doc().documentElement.getAttribute('data-cf-ui-build')||'';}catch(_){return '';}}

async function collectBackup(){
 const api=root.CFGoogleData;if(!api||typeof api.action!=='function')throw Error('No hay conexión con tus datos.');
 const actions=[...new Set(SECTIONS.map(s=>s.action))];
 const settled=await Promise.allSettled(actions.map(a=>api.action({accion:a})));
 const byAction=new Map(actions.map((a,i)=>[a,settled[i]]));
 const datos={},resumen={},omitidas=[];
 for(const section of SECTIONS){
  const result=byAction.get(section.action);
  if(result.status!=='fulfilled'||!result.value||result.value.ok===false){
   if(section.required)throw Error('No se pudo leer «'+section.name.replace(/_/g,' ')+'». La copia no se ha creado para no entregarte datos fiscales incompletos. Inténtalo de nuevo con conexión.');
   omitidas.push({seccion:section.name,motivo:String(result.reason?.message||result.value?.error||'No disponible').slice(0,160)});continue;
  }
  const value=section.pick(result.value);
  datos[section.name]=sanitize(value===undefined?null:value);
  resumen[section.name]=Array.isArray(value)?value.length:(value&&typeof value==='object'?Object.keys(value).length:(value==null?0:1));
 }
 return {
  aplicacion:'Control Fiscal',
  formato:1,
  version:uiBuild(),
  creada:new Date().toISOString(),
  aviso:'Copia de seguridad de solo lectura. Contiene datos personales y fiscales: guárdala en un lugar seguro. No incluye contraseñas ni tokens de acceso.',
  resumen,
  omitidas,
  datos,
  ajustes_locales:sanitize(readLocalSettings())
 };
}
function backupFileName(now=new Date()){
 const p=n=>String(n).padStart(2,'0');
 return 'ControlFiscal_copia_'+now.getFullYear()+'-'+p(now.getMonth()+1)+'-'+p(now.getDate())+'.json';
}
function toBase64(text){
 const bytes=new TextEncoder().encode(text);let binary='';
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));
 return root.btoa(binary);
}
async function deliver(text,filename){
 const fs=root.CFFilesystem,share=root.CFShare,dir=root.CFDirectory;
 // R34 · Windows: en el navegador no hay hoja de compartir; se usa la descarga de más abajo.
 if(!root.CFWeb?.isWeb?.()&&fs?.writeFile&&share?.share){
  const cache=dir?.Cache||'CACHE';
  await fs.writeFile({path:filename,data:toBase64(text),directory:cache});
  try{
   const target=await fs.getUri({path:filename,directory:cache});
   await share.share({title:filename,url:target.uri,dialogTitle:'Guardar la copia de seguridad'});
  }finally{
   try{await fs.deleteFile({path:filename,directory:cache});}catch(e){root.console?.warn?.('No se pudo limpiar la copia temporal',e);}
  }
  return 'compartida';
 }
 const blob=new root.Blob([text],{type:'application/json'});
 const url=root.URL.createObjectURL(blob);
 const link=doc().createElement('a');link.href=url;link.download=filename;doc().body.appendChild(link);link.click();link.remove();
 root.setTimeout(()=>root.URL.revokeObjectURL(url),1500);
 return 'descargada';
}
let backupRunning=false;
function backupStatus(text,kind){const box=$('cfR33BackupStatus');if(!box)return;box.className='msg'+(kind?' '+kind:'');box.textContent=text||'';}
async function exportBackup(){
 if(backupRunning)return null;
 backupRunning=true;
 const button=$('cfR33BackupBtn');if(button)button.disabled=true;
 backupStatus('Leyendo tus datos de Google Sheets…','');
 try{
  const backup=await collectBackup();
  const text=JSON.stringify(backup,null,1);
  const how=await deliver(text,backupFileName());
  const counts=Object.entries(backup.resumen).filter(([,n])=>n>0).map(([k,n])=>n+' '+k.replace(/_/g,' ')).join(', ');
  backupStatus('Copia '+how+': '+(counts||'sin datos')+'.'+(backup.omitidas.length?' No se pudieron leer: '+backup.omitidas.map(x=>x.seccion.replace(/_/g,' ')).join(', ')+'.':'')+' Guárdala en un lugar seguro.','ok');
  return backup;
 }catch(e){
  const message=String(e?.message||e||'');
  // Cancelar el menú de compartir no es un fallo.
  if(/cancel/i.test(message))backupStatus('Copia cancelada.','');
  else backupStatus('No se pudo crear la copia: '+message,'err');
  return null;
 }finally{
  backupRunning=false;if(button)button.disabled=false;
 }
}

root.CFR33=Object.freeze({
 openQuarter,quarterChanged,previousChanged,reload:load,
 exportBackup,collectBackup,backupFileName,sanitize,defaultPeriod,computeReport,reportHTML,
 _state:S
});
if(typeof module!=='undefined'&&module.exports)module.exports=root.CFR33;
})(typeof window!=='undefined'?window:globalThis);
