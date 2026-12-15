/* Control Fiscal R35 · Inventario: foto de cada artículo, código de estantería (QR, DataMatrix o código de barras),
 * etiquetas en PDF y escáner que suma o resta stock. Funciona igual en iPhone, Android y Windows.
 *
 * - Las reglas (códigos, sesión de escaneo, cola de ajustes, geometría de etiquetas) están en cf-r35-core.js y se prueban con Node.
 * - Generar y leer códigos usa cf-codes.bundle.js (bwip-js + zxing-js), que se carga solo cuando hace falta.
 * - El stock se cambia al instante en la pantalla y los ajustes se envían a Google Sheets agrupados (acción «ajustarInventario»).
 */
(function(root){
'use strict';
const C=root.CFR35Core;
if(!C)return;
const doc=()=>root.document;
const $=id=>doc().getElementById(id);
const text=C.text;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isWeb=()=>!!root.CFWeb?.isWeb?.();
const toast=(title,body)=>{try{root.showToastMessage?.(title,body);}catch(_){/* sin aviso visual */}};
const items=()=>{try{return root.CFR18InventorySnapshot?.()||[];}catch(_){return [];}};
const account=()=>{try{return root.CFGoogleAccount?.active?.()||null;}catch(_){return null;}};
const store={
 get(key,fallback){try{const raw=root.localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}catch(_){return fallback;}},
 set(key,value){try{root.localStorage.setItem(key,JSON.stringify(value));}catch(_){/* almacenamiento lleno o bloqueado */}},
 del(key){try{root.localStorage.removeItem(key);}catch(_){/* nada */}}
};
const plural=(n,one,many)=>n===1?one:many;
// Frases sueltas de los avisos que llevan una cantidad: el módulo de idiomas no puede traducir «4 artículos…» entero, pero sí cada trozo (en español devuelve el mismo trozo).
const tr=phrase=>root.CFi18n?.t?.(phrase)||phrase;
// Las fuentes estándar del PDF solo incluyen Latin-1: los signos habituales fuera de él se transcriben en vez de perderse.
const PDF_SUBST={'\u03a9':'ohm','\u2126':'ohm','\u20ac':'EUR','\u2013':'-','\u2014':'-','\u2212':'-','\u2018':"'",'\u2019':"'",'\u201a':',','\u201c':'"','\u201d':'"','\u201e':'"','\u2026':'...','\u2022':'-','\u2265':'>=','\u2264':'<=','\u2248':'~','\u2192':'->','\u2190':'<-','\u2122':'(TM)'};
const latin1=value=>text(value).normalize('NFC').replace(/[^\u0020-\u007e\u00a0-\u00ff]/g,c=>PDF_SUBST[c]??'').replace(/\s+/g,' ').trim();

/* ============================ Código: formato y biblioteca ============================ */
// Un código de artículo se guarda siempre como «CF-XXXXXX».
function displayCode(value){const c=C.canon(value);return /^CF[0-9A-HJKMNP-TV-Z]{6}$/.test(c)?'CF-'+c.slice(2):'';}

let libPromise=null;
function loadLib(){
 if(root.CFCodesLib)return Promise.resolve(root.CFCodesLib);
 if(libPromise)return libPromise;
 libPromise=new Promise((resolve,reject)=>{
  const script=doc().createElement('script');
  script.src='cf-codes.bundle.js';script.async=true;
  script.onload=()=>root.CFCodesLib?resolve(root.CFCodesLib):(libPromise=null,reject(Error('El generador de códigos no se ha cargado bien.')));
  script.onerror=()=>{libPromise=null;reject(Error('Falta el generador de códigos (cf-codes.bundle.js). Se crea al compilar la app: ejecuta «npm run build:codes» o abre Control Fiscal con el acceso de Windows.'));};
  doc().head.appendChild(script);
 });
 return libPromise;
}
// Un código nuevo solo se da por bueno si el lector lo reconoce en las tres simbologías (QR, DataMatrix y código de barras).
function acceptFor(lib){return lib?code=>{try{const r=lib.selfTest(code);return !!(r.qr&&r.dm&&r.c128);}catch(_){return true;}}:undefined;}
async function newUniqueCode(extraTaken=[]){
 const lib=await loadLib().catch(e=>{root.console?.warn?.('Códigos sin comprobación de lectura:',e.message||e);return null;});
 return C.newCode([...items().map(i=>i.codigo),...extraTaken],{accept:acceptFor(lib)});
}
// Conserva el código que ya tiene el artículo; si no tiene, genera uno.
async function assignCode(previous,obj){
 const own=displayCode(previous?.codigo)||displayCode(obj?.codigo);
 if(own)return own;
 return newUniqueCode();
}
// Campos del artículo que el formulario no conoce (código, etc.) y que no deben perderse al guardar.
function carryOver(previous){
 const out={};
 if(!previous||typeof previous!=='object')return out;
 for(const [key,value] of Object.entries(previous))if(!key.startsWith('_'))out[key]=value;
 return out;
}

/* ============================ Símbolos en SVG (vista previa) ============================ */
const KIND_NAMES={qr:'QR',dm:'DataMatrix',c128:'Código de barras (Code 128)'};
function symbolSvg(code){
 const q=code.quiet,oneD=code.kind==='c128',W=code.cols+2*q,barH=oneD?Math.max(24,Math.round(code.cols*0.2)):0,H=oneD?barH+8:code.rows+2*q;
 let d='';
 if(oneD)for(const r of C.barRects(code.grid[0]))d+='M'+(r.x+q)+' 4h'+r.w+'v'+barH+'h-'+r.w+'z';
 else for(const r of C.matrixRects(code.grid))d+='M'+(r.x+q)+' '+(r.y+q)+'h'+r.w+'v'+r.h+'h-'+r.w+'z';
 return '<svg xmlns="http://www.w3.org/2000/svg" class="cfR35Symbol" data-kind="'+code.kind+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(KIND_NAMES[code.kind]+' '+code.text)+'" shape-rendering="crispEdges" preserveAspectRatio="xMidYMid meet"><rect width="'+W+'" height="'+H+'" fill="#fff"/><path d="'+d+'" fill="#000"/></svg>';
}
const prefs={
 read(){const p=store.get('cf_r35_label_prefs',{});return {kind:KIND_NAMES[p.kind]?p.kind:'qr',preset:C.labelPreset(p.preset).id,name:p.name!==false,code:p.code!==false,place:p.place!==false,copies:[1,2,3,4,5].includes(Number(p.copies))?Number(p.copies):1};},
 write(patch){store.set('cf_r35_label_prefs',{...prefs.read(),...patch});}
};

/* ============================ Foto del artículo ============================ */
const PHOTO_MAX_SIDE=1024,PHOTO_QUALITY=0.82,PHOTO_MAX_BYTES=1500*1024,PHOTO_INPUT_LIMIT=40*1024*1024;
async function decodeImage(file){
 if(typeof root.createImageBitmap==='function'){
  try{const bitmap=await root.createImageBitmap(file,{imageOrientation:'from-image'});return {source:bitmap,width:bitmap.width,height:bitmap.height,release(){try{bitmap.close?.();}catch(_){/* nada */}}};}
  catch(_){/* se prueba con una etiqueta <img> */}
 }
 const url=root.URL.createObjectURL(file);
 const img=new root.Image();
 try{await new Promise((ok,bad)=>{img.onload=ok;img.onerror=()=>bad(Error('x'));img.src=url;});}
 catch(_){try{root.URL.revokeObjectURL(url);}catch(__){/* nada */}throw Error('No se puede leer esta imagen. Haz la foto con «HACER FOTO» o elige una imagen JPG o PNG.');}
 return {source:img,width:img.naturalWidth||img.width,height:img.naturalHeight||img.height,release(){try{root.URL.revokeObjectURL(url);}catch(_){/* nada */}}};
}
/* Reduce la foto a un máximo de 1024 px y la guarda como JPEG: las fotos del móvil (3–8 MB, a veces HEIC) pasan a unos 150–300 KB. */
async function preparePhoto(file,options={}){
 if(!file)throw Error('No se ha elegido ninguna foto.');
 if(file.size>PHOTO_INPUT_LIMIT)throw Error('La foto es demasiado grande (más de 40 MB).');
 const type=text(file.type).toLowerCase();
 if(type&&!type.startsWith('image/'))throw Error('El archivo elegido no es una imagen.');
 const max=options.max||PHOTO_MAX_SIDE;let quality=options.quality||PHOTO_QUALITY;
 const image=await decodeImage(file);
 try{
  if(!(image.width>0&&image.height>0))throw Error('La imagen está vacía.');
  const size=C.fitSize(image.width,image.height,max);
  const canvas=doc().createElement('canvas');canvas.width=size.width;canvas.height=size.height;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Este dispositivo no puede preparar la foto.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size.width,size.height);          // un PNG con transparencia no se queda negro
  ctx.drawImage(image.source,0,0,size.width,size.height);
  let dataUrl=canvas.toDataURL('image/jpeg',quality);
  while(dataUrl.length*0.75>PHOTO_MAX_BYTES&&quality>0.45){quality=Math.round((quality-0.1)*100)/100;dataUrl=canvas.toDataURL('image/jpeg',quality);}
  const base64=dataUrl.slice(dataUrl.indexOf(',')+1);
  if(!base64)throw Error('No se pudo comprimir la foto.');
  return {base64,dataUrl,mime:'image/jpeg',width:size.width,height:size.height,bytes:Math.floor(base64.length*0.75),original:{width:image.width,height:image.height,bytes:file.size},scaled:size.scaled};
 }finally{image.release();}
}
function pickPhoto(mode){
 const input=$(mode==='camera'?'cfR35PhotoCamera':'cfInventoryPhotoUpload');
 if(input)input.click();
}

/* ============================ Formulario del artículo: código y vista previa ============================ */
let shownItem=null;
async function renderCodeBox(){
 const box=$('cfR35CodeBox');if(!box)return;
 const code=displayCode(shownItem?.codigo),textEl=$('cfR35CodeText'),holder=$('cfR35CodePreview'),print=$('cfR35CodePrint');
 const kind=prefs.read().kind,select=$('cfR35CodeKind');if(select)select.value=kind;
 if(textEl)textEl.textContent=code||'Se asignará al guardar el artículo';
 if(print)print.hidden=!code;
 if(!holder)return;
 if(!code){holder.innerHTML='';return;}
 try{
  const lib=await loadLib();
  if(displayCode(shownItem?.codigo)!==code)return;            // se cerró o se cambió de artículo mientras cargaba
  holder.innerHTML=symbolSvg(lib.encode(select?.value||kind,code));
 }catch(e){holder.innerHTML='<small class="settingsHint">'+esc(e.message||e)+'</small>';}
}
const currentItemId=()=>shownItem?.id??null;
function onOpenItem(item){
 shownItem=item||null;
 renderCodeBox();
 const status=$('cfInventoryPhotoStatus');
 if(status&&!status.textContent)status.textContent='';
}
function codeKindChanged(){
 const select=$('cfR35CodeKind');if(select)prefs.write({kind:select.value});
 renderCodeBox();
}

/* ============================ Lista de inventario: código visible ============================ */
function decorateList(){
 const wrap=$('inventoryList');if(!wrap)return;
 for(const card of wrap.querySelectorAll('.stockCard')){
  card.querySelector('.cfR35ItemCode')?.remove();
  const id=card.querySelector('[data-inv-id]')?.getAttribute('data-inv-id');
  const item=items().find(x=>String(x.id)===String(id));if(!item)continue;
  const code=displayCode(item.codigo),meta=card.querySelector('.stockMeta');
  if(!meta)continue;
  const tag=doc().createElement('div');tag.className='cfR35ItemCode';
  tag.textContent=code?'🏷 '+code:'🏷 sin código';
  if(!code)tag.dataset.missing='1';
  meta.after(tag);
 }
 const missing=items().filter(i=>!displayCode(i.codigo)).length;
 const hint=$('cfR35InvHint');
 if(hint){
  hint.hidden=!missing;
  hint.querySelector('span').textContent=missing?missing+' '+plural(missing,'artículo no tiene','artículos no tienen')+' código de estantería.':'';
 }
}

/* ============================ Asignar códigos a los artículos que no tienen ============================ */
async function assignMissingCodes(){
 const missing=items().filter(i=>!displayCode(i.codigo));
 if(!missing.length)return {assigned:0,rejected:[]};
 const lib=await loadLib().catch(()=>null),accept=acceptFor(lib);
 const taken=items().map(i=>i.codigo),plan=[];
 for(const item of missing){const code=C.newCode([...taken,...plan.map(p=>p.codigo)],{accept});plan.push({id:String(item.id),codigo:code});}
 let assigned=0;const rejected=[];
 for(let i=0;i<plan.length;i+=400){
  const chunk=plan.slice(i,i+400);
  const result=await root.callAction({accion:'guardarCodigosInventario',codigos:JSON.stringify(chunk)});
  for(const a of result.asignados||[]){const item=items().find(x=>String(x.id)===String(a.id));if(item)item.codigo=a.codigo;assigned++;}
  rejected.push(...(result.rechazados||[]));
 }
 store.set('cf_inventory',items());
 try{root.renderInventory?.();}catch(_){/* la lista se pintará al abrirla */}
 return {assigned,rejected};
}
async function assignMissingFromButton(button){
 if(button)button.disabled=true;
 try{
  const result=await assignMissingCodes();
  toast('Códigos asignados',result.assigned+' '+plural(result.assigned,'artículo ya tiene','artículos ya tienen')+' su código'+(result.rejected.length?'. '+result.rejected.length+' no se pudieron guardar.':'.'));
  if(!$('cfR35LabelsModal')?.classList.contains('hidden'))renderLabelList();
 }catch(e){toast('No se asignaron los códigos',e.message||String(e));}
 finally{if(button)button.disabled=false;}
}

/* ============================ Etiquetas en PDF ============================ */
const MM_PER_PT=25.4/72;
function newPdf(width,height){
 if(!root.CFjsPDF)throw Error('No se ha cargado el generador de PDF.');
 return new root.CFjsPDF({unit:'mm',format:[width,height],orientation:width>height?'landscape':'portrait',compress:true});
}
// Dibuja el símbolo dentro de un área (x,y,w,h) en mm, con su zona de silencio, en vectores (rectángulos negros).
function drawSymbol(pdf,code,x,y,w,h){
 const q=code.quiet,overlap=0.012;                   // pequeño solape: sin rendijas blancas entre módulos al imprimir
 pdf.setFillColor(0,0,0);
 if(code.kind==='c128'){
  const m=w/(code.cols+2*q),ox=x+q*m;
  for(const r of C.barRects(code.grid[0]))pdf.rect(ox+r.x*m,y,r.w*m+overlap,h,'F');
  return {module:m};
 }
 const cells=code.cols+2*q,m=Math.min(w,h)/cells,ox=x+(w-cells*m)/2+q*m,oy=y+(h-cells*m)/2+q*m;
 for(const r of C.matrixRects(code.grid))pdf.rect(ox+r.x*m,oy+r.y*m,r.w*m+overlap,r.h*m+overlap,'F');
 return {module:m};
}
function fitLines(pdf,value,sizePt,widthMm,maxLines){
 pdf.setFontSize(sizePt);
 const all=pdf.splitTextToSize(latin1(value),widthMm),lines=all.slice(0,maxLines);
 if(all.length>maxLines&&lines.length)lines[lines.length-1]=String(lines[lines.length-1]).replace(/.{0,3}$/,'').trimEnd()+'...';
 return lines;
}
function drawLabel(pdf,box,item,code,fields){
 const pad=Math.min(2,box.w*0.05,box.h*0.08),innerW=box.w-2*pad,innerH=box.h-2*pad,oneD=code.kind==='c128';
 const name=fields.name?text(item.articulo):'',place=fields.place?text(item.ubicacion):'',show=fields.code?displayCode(item.codigo):'';
 const lh=pt=>pt*MM_PER_PT*1.18;
 if(oneD){
  const barsH=innerH*(name||place?0.5:0.72);
  drawSymbol(pdf,code,box.x+pad,box.y+pad,innerW,barsH);
  let y=box.y+pad+barsH+0.8;
  pdf.setTextColor(0,0,0);
  if(show){const size=Math.max(6,Math.min(10,innerH*0.2));pdf.setFont('courier','bold');pdf.setFontSize(size);y+=size*MM_PER_PT*0.8;pdf.text(show,box.x+box.w/2,y,{align:'center'});y+=1;}
  const size=Math.max(6,Math.min(11,innerH*0.2));
  pdf.setFont('helvetica','bold');
  const room=Math.max(0,box.y+box.h-pad-y),lines=Math.max(0,Math.floor(room/lh(size)));
  if(name&&lines>0){for(const line of fitLines(pdf,name,size,innerW,Math.min(2,lines))){y+=lh(size);pdf.setFontSize(size);pdf.text(line,box.x+box.w/2,y-0.6,{align:'center'});}}
  if(place&&room-lh(size)*Math.min(2,lines)>lh(size*0.8)){pdf.setFont('helvetica','normal');pdf.setFontSize(size*0.8);pdf.text(fitLines(pdf,place,size*0.8,innerW,1)[0]||'',box.x+box.w/2,box.y+box.h-pad-0.4,{align:'center'});}
  return;
 }
 const side=Math.min(innerH,innerW*0.5);
 drawSymbol(pdf,code,box.x+pad,box.y+pad+(innerH-side)/2,side,side);
 const tx=box.x+pad+side+pad,tw=box.x+box.w-pad-tx;
 if(tw<8)return;
 let y=box.y+pad;pdf.setTextColor(0,0,0);
 const nameSize=Math.max(6.5,Math.min(13,innerH*0.27));
 if(name){
  pdf.setFont('helvetica','bold');
  const maxLines=Math.max(1,Math.min(3,Math.floor((innerH*(show?0.62:0.8))/lh(nameSize))));
  for(const line of fitLines(pdf,name,nameSize,tw,maxLines)){y+=lh(nameSize);pdf.setFontSize(nameSize);pdf.text(line,tx,y-0.7);}
 }
 if(show){
  const size=Math.max(6,Math.min(11,tw*0.2));
  pdf.setFont('courier','bold');pdf.setFontSize(size);y+=lh(size)+0.6;pdf.text(show,tx,y-0.7);
 }
 if(place&&y+lh(7)<=box.y+box.h-pad+0.2){
  pdf.setFont('helvetica','normal');pdf.setFontSize(7);y+=lh(7);pdf.text(fitLines(pdf,place,7,tw,1)[0]||'',tx,y-0.7);
 }
}
/* Hoja de etiquetas: una por artículo (y copia) en la plantilla elegida. */
async function buildLabels(selected,options){
 const lib=await loadLib(),preset=C.labelPreset(options.preset),fields={name:options.name!==false,code:options.code!==false,place:options.place!==false};
 const copies=Math.max(1,Math.min(5,Number(options.copies)||1)),list=[];
 for(const item of selected)for(let i=0;i<copies;i++)list.push(item);
 if(!list.length)throw Error('No hay etiquetas que imprimir.');
 const cache=new Map(),boxes=C.layoutLabels(preset,list.length);
 const pdf=newPdf(preset.page[0],preset.page[1]);
 let page=0;
 list.forEach((item,index)=>{
  const box=boxes[index];
  while(page<box.page){pdf.addPage([preset.page[0],preset.page[1]],preset.page[0]>preset.page[1]?'landscape':'portrait');page++;}
  const code=displayCode(item.codigo);
  if(!cache.has(code))cache.set(code,lib.encode(options.kind,code));
  drawLabel(pdf,box,item,cache.get(code),fields);
 });
 return {pdf,labels:list.length,pages:page+1,name:'Etiquetas_Control_Fiscal_'+C.todayKey()+'.pdf'};
}
/* Hoja con los dos códigos de control: uno suma y otro resta. */
async function buildControlSheet(kind){
 const lib=await loadLib(),pdf=newPdf(210,297);
 const blocks=[{key:'sumar',title:'SUMAR  ( + )',help:'Escanea esta etiqueta y después los artículos: cada lectura SUMA unidades al stock.',y:14},{key:'restar',title:'RESTAR  ( − )',help:'Escanea esta etiqueta y después los artículos: cada lectura RESTA unidades del stock.',y:154}];
 for(const block of blocks){
  const value=C.CONTROL_CODES[block.key],code=lib.encode(kind,value);
  pdf.setTextColor(0,0,0);pdf.setFont('helvetica','bold');pdf.setFontSize(34);pdf.text(latin1(block.title.replace('−','-')),105,block.y+12,{align:'center'});
  if(kind==='c128')drawSymbol(pdf,code,20,block.y+22,170,48);else drawSymbol(pdf,code,55,block.y+16,100,100);
  pdf.setFont('courier','bold');pdf.setFontSize(20);pdf.text(value,105,block.y+(kind==='c128'?82:126),{align:'center'});
  pdf.setFont('helvetica','normal');pdf.setFontSize(11);
  pdf.text(pdf.splitTextToSize(block.help,170),105,block.y+(kind==='c128'?92:134),{align:'center'});
 }
 pdf.setFontSize(9);pdf.text('Control Fiscal · Pega esta hoja junto al almacén. Por defecto el escáner RESTAR; con SUMAR se repone stock.',105,288,{align:'center'});
 return {pdf,name:'Hoja_de_control_SUMAR_RESTAR.pdf'};
}
async function deliverPdf(pdf,name){
 const base64=pdf.output('datauristring').split(',')[1],filename=name.replace(/[^A-Za-z0-9_.-]/g,'_');
 if(isWeb()){root.CFWeb.saveBase64(base64,filename,'application/pdf');return 'descargado';}
 if(!root.CFFilesystem||!root.CFShare||!root.CFDirectory)throw Error('Compartir o imprimir requiere la aplicación instalada en el móvil.');
 const path='control-fiscal-'+Date.now()+'-'+filename;
 await root.CFFilesystem.writeFile({path,data:base64,directory:root.CFDirectory.Cache});
 try{
  const uri=await root.CFFilesystem.getUri({path,directory:root.CFDirectory.Cache});
  await root.CFShare.share({title:filename,url:uri.uri,dialogTitle:'Imprimir las etiquetas o compartir el PDF'});
 }finally{try{await root.CFFilesystem.deleteFile({path,directory:root.CFDirectory.Cache});}catch(_){/* la caché se limpia sola */}}
 return 'compartido';
}

/* ---- Cuadro de diálogo de etiquetas ---- */
let labelSelection=new Set();
function labelMessage(message,kind='') {const el=$('cfR35LabMsg');if(el){el.className='msg'+(kind?' '+kind:'');el.textContent=message||'';}}
function renderLabelList(){
 const list=$('cfR35LabList');if(!list)return;
 const q=text($('cfR35LabSearch')?.value).toLowerCase(),all=items().slice().sort((a,b)=>text(a.articulo).localeCompare(text(b.articulo),'es',{sensitivity:'base'}));
 const missing=all.filter(i=>!displayCode(i.codigo)).length;
 const banner=$('cfR35LabMissing');
 if(banner){banner.hidden=!missing;banner.querySelector('span').textContent=missing?missing+' '+tr(plural(missing,'artículo todavía no tiene','artículos todavía no tienen'))+' '+tr('código. Se asigna uno a cada uno y no cambia más.'):'';}
 const visible=all.filter(i=>displayCode(i.codigo)&&(!q||(text(i.articulo)+' '+text(i.categoria)+' '+text(i.ubicacion)+' '+displayCode(i.codigo)).toLowerCase().includes(q)));
 list.innerHTML=visible.length?visible.map(i=>'<label><input type="checkbox" data-cf-lab-id="'+esc(i.id)+'"'+(labelSelection.has(String(i.id))?' checked':'')+'><span>'+esc(text(i.articulo)||'Sin nombre')+' <small class="cfR35ItemCode">'+esc(displayCode(i.codigo))+'</small></span></label>').join(''):'<div class="cfR35Empty">'+(all.length?'Ningún artículo con ese filtro.':'Todavía no hay material en el inventario.')+'</div>';
 labelSummary();
}
function selectedItems(){return items().filter(i=>labelSelection.has(String(i.id))&&displayCode(i.codigo));}
function labelSummary(){
 const el=$('cfR35LabSummary');if(!el)return;
 const n=selectedItems().length,p=prefs.read(),per=C.labelPreset(p.preset),total=n*p.copies,pages=Math.max(1,Math.ceil(total/(per.cols*per.rows)));
 el.textContent=n?total+' '+plural(total,'etiqueta','etiquetas')+' · '+pages+' '+plural(pages,'página','páginas')+' ('+n+' '+plural(n,'artículo','artículos')+')':'Elige los artículos de los que quieres la etiqueta.';
 const button=$('cfR35LabPrint');if(button)button.disabled=!n;
}
function fillPresets(){
 const select=$('cfR35LabPreset');
 if(!select||select.options.length)return;
 for(const preset of C.LABEL_PRESETS){const o=doc().createElement('option');o.value=preset.id;o.textContent=preset.name;select.appendChild(o);}
}
async function openLabels(preselectId){
 const modal=$('cfR35LabelsModal');if(!modal)return;
 fillPresets();
 const p=prefs.read();
 $('cfR35LabKind').value=p.kind;$('cfR35LabPreset').value=p.preset;$('cfR35LabName').checked=p.name;$('cfR35LabCode').checked=p.code;$('cfR35LabPlace').checked=p.place;$('cfR35LabCopies').value=String(p.copies);
 const search=$('cfR35LabSearch');if(search)search.value='';
 labelMessage('');
 labelSelection=preselectId?new Set([String(preselectId)]):new Set(items().filter(i=>displayCode(i.codigo)).map(i=>String(i.id)));
 renderLabelList();
 modal.classList.remove('hidden');
 try{await root.loadInventory?.(false);}catch(_){/* se usa la lista local */}
 if(modal.classList.contains('hidden'))return;
 if(!preselectId)labelSelection=new Set([...labelSelection,...items().filter(i=>displayCode(i.codigo)).map(i=>String(i.id))]);
 renderLabelList();
}
function closeLabels(){$('cfR35LabelsModal')?.classList.add('hidden');}
function labelsAll(on){
 labelSelection=on?new Set(items().filter(i=>displayCode(i.codigo)).map(i=>String(i.id))):new Set();
 renderLabelList();
}
function labelOptions(){
 return {kind:$('cfR35LabKind').value,preset:$('cfR35LabPreset').value,name:$('cfR35LabName').checked,code:$('cfR35LabCode').checked,place:$('cfR35LabPlace').checked,copies:Number($('cfR35LabCopies').value)||1};
}
function labelsChanged(event){
 const target=event?.target;
 if(target?.matches?.('[data-cf-lab-id]')){const id=String(target.getAttribute('data-cf-lab-id'));if(target.checked)labelSelection.add(id);else labelSelection.delete(id);labelSummary();return;}
 if(target?.id==='cfR35LabSearch'){renderLabelList();return;}
 if(target?.id&&/^cfR35Lab(Kind|Preset|Name|Code|Place|Copies)$/.test(target.id)){const o=labelOptions();prefs.write({kind:o.kind,preset:o.preset,name:o.name,code:o.code,place:o.place,copies:o.copies});labelSummary();}
}
async function printLabels(){
 const button=$('cfR35LabPrint');
 try{
  const chosen=selectedItems();
  if(!chosen.length){labelMessage('Elige al menos un artículo con código.','err');return;}
  if(button)button.disabled=true;labelMessage('Preparando las etiquetas…');
  const built=await buildLabels(chosen,labelOptions());
  const how=await deliverPdf(built.pdf,built.name);
  labelMessage('✅ '+built.labels+' '+plural(built.labels,'etiqueta','etiquetas')+' en '+built.pages+' '+plural(built.pages,'página','páginas')+(how==='descargado'?'. El PDF se ha descargado: imprímelo al 100 % (sin «ajustar a la página»).':'. Elige AirPrint, tu impresora o compártelo.'),'ok');
 }catch(e){labelMessage(e.message||String(e),'err');}
 finally{if(button)button.disabled=!selectedItems().length;}
}
async function printControlSheet(){
 const button=$('cfR35LabControl');
 try{
  if(button)button.disabled=true;labelMessage('Preparando la hoja de control…');
  const built=await buildControlSheet($('cfR35LabKind').value);
  await deliverPdf(built.pdf,built.name);
  labelMessage('✅ Hoja de control lista: pégala junto al almacén (un código suma y otro resta).','ok');
 }catch(e){labelMessage(e.message||String(e),'err');}
 finally{if(button)button.disabled=false;}
}

/* ============================ Escáner ============================ */
const SCAN_MAX_SIDE=800,QUEUE_PREFIX='cf_r35_stock_queue_',OWN_FORMATS=['qr','dm','c128'];
const scan={open:false,session:C.newSession(),queue:{},inflight:null,loadedKey:'',stream:null,timer:0,busy:false,frame:0,lib:null,canvas:null,ctx:null,flushTimer:0,flushing:false,retry:0,failToasted:false,audio:null,sound:true,wake:null,lastShown:null,renderTimer:0};
const queueKey=()=>{const a=account();return QUEUE_PREFIX+(a?String(a.id||a.email||''):'sin_cuenta');};
const round3=v=>Math.round((Number(v)+Number.EPSILON)*1000)/1000;
const pending=()=>Object.keys(scan.queue).length>0||!!scan.inflight;
const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
/* Cola de movimientos sin enviar: {queue:{id:delta}, inflight:{lote,entries}}. `inflight` es el envío que está en curso o
   que falló: se repite con el mismo `lote` para que Google no lo aplique dos veces si la respuesta se perdió. */
function readQueue(){
 const raw=store.get(queueKey(),null),queue={};
 if(isObj(raw)&&isObj(raw.queue))for(const [id,v] of Object.entries(raw.queue)){const n=Number(v);if(id&&Number.isFinite(n)&&n!==0)queue[String(id)]=n;}
 const f=isObj(raw)?raw.inflight:null;
 const valid=isObj(f)&&/^[A-Za-z0-9_-]{4,40}$/.test(String(f.lote))&&Array.isArray(f.entries)&&f.entries.length>0&&f.entries.every(e=>isObj(e)&&e.id&&Number.isFinite(Number(e.delta)));
 return {queue,inflight:valid?{lote:String(f.lote),entries:f.entries.map(e=>({id:String(e.id),delta:Number(e.delta)}))}:null};
}
// La cola pertenece a la cuenta: si cambia la cuenta, se carga la suya.
function ensureLoaded(){
 const key=queueKey();
 if(scan.loadedKey===key)return;
 const stored=readQueue();scan.queue=stored.queue;scan.inflight=stored.inflight;scan.loadedKey=key;
}
function saveQueue(){
 const key=queueKey();
 if(pending())store.set(key,{queue:scan.queue,inflight:scan.inflight});else store.del(key);
}
const newLote=()=>'L'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const scanPrefs={read(){const p=store.get('cf_r35_scan_prefs',{});return {qty:C.QTY_CHOICES.includes(Number(p.qty))?Number(p.qty):1,oneShot:!!p.oneShot,sound:p.sound!==false};},write(patch){store.set('cf_r35_scan_prefs',{...scanPrefs.read(),...patch});}};

function setSync(message,tone=''){const el=$('cfR35ScanSync');if(el){el.textContent=message||'';el.dataset.tone=tone;}}
function modeText(){
 const s=scan.session,n=s.qty;
 return s.mode==='sumar'?'➕ SUMAR · cada lectura añade '+n+' '+plural(n,'unidad','unidades'):'➖ RESTAR · cada lectura quita '+n+' '+plural(n,'unidad','unidades');
}
function renderScanUi(){
 const s=scan.session,banner=$('cfR35ScanBanner');
 if(banner){banner.className='cfR35Banner '+s.mode;banner.textContent=modeText()+(s.oneShot&&s.mode==='sumar'?' (solo la siguiente lectura)':'');}
 for(const b of doc().querySelectorAll('#cfR35ScanModal .cfR35Mode button'))b.classList.toggle('active',b.dataset.mode===s.mode);
 const qty=$('cfR35ScanQty');if(qty&&qty.value!==String(s.qty))qty.value=String(s.qty);
 const once=$('cfR35ScanOnce');if(once)once.checked=!!s.oneShot;
 const sound=$('cfR35ScanSound');if(sound)sound.checked=!!scan.sound;
 const log=$('cfR35ScanLog');
 if(log){
  log.innerHTML=s.log.slice(0,8).map(e=>'<div class="cfR35LogRow'+(e.undone?' undone':'')+'"><strong>'+(e.delta>0?'+':'−')+Math.abs(e.delta)+'</strong><span>'+esc(e.name||e.code)+' → '+esc(e.after)+'</span>'+(e.undone?'<small>deshecho</small>':'<button type="button" data-cf-scan-undo="'+e.n+'">DESHACER</button>')+'</div>').join('');
 }
 const missing=items().filter(i=>!displayCode(i.codigo)).length,hint=$('cfR35ScanMissing');
 if(hint){hint.hidden=!missing;hint.querySelector('span').textContent=missing?missing+' '+tr(plural(missing,'artículo no tiene','artículos no tienen'))+' '+tr('código y no se puede escanear.'):'';}
}
function showResult(tone,message,detail=''){
 const el=$('cfR35ScanResult');if(!el)return;
 el.className='cfR35Banner '+tone;el.hidden=false;
 el.innerHTML='<strong>'+esc(message)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'');
 scan.lastShown={tone,message,detail};
}
/* Sonido y vibración: el sonido se crea con WebAudio (sin archivos) y solo suena si la persona no lo ha desactivado. */
function beep(kind){
 try{
  const pattern={ok:[40],mode:[30,40,30],low:[60,50,60],error:[120,60,120]}[kind]||[40];
  root.navigator?.vibrate?.(pattern);
 }catch(_){/* iOS no vibra desde la web */}
 if(!scan.sound)return;
 try{
  const AC=root.AudioContext||root.webkitAudioContext;if(!AC)return;
  scan.audio=scan.audio||new AC();if(scan.audio.state==='suspended')scan.audio.resume?.();
  const tones={ok:[[880,0.09]],mode:[[660,0.07],[990,0.09]],low:[[520,0.1],[520,0.1]],error:[[220,0.16],[180,0.18]]}[kind]||[[880,0.09]];
  let t=scan.audio.currentTime;
  for(const [freq,len] of tones){
   const osc=scan.audio.createOscillator(),gain=scan.audio.createGain();
   osc.frequency.value=freq;osc.type='sine';gain.gain.value=0.12;osc.connect(gain);gain.connect(scan.audio.destination);
   osc.start(t);osc.stop(t+len);t+=len+0.04;
  }
 }catch(_){/* sin sonido */}
}
function persistItems(){store.set('cf_inventory',items());}
function refreshListSoon(){
 if(scan.renderTimer||scan.open)return;           // con el escáner abierto la lista se pinta al cerrarlo
 scan.renderTimer=root.setTimeout(()=>{scan.renderTimer=0;try{root.renderInventory?.();}catch(_){/* nada */}},120);
}
// Aplica un movimiento de stock al instante (en pantalla) y lo deja en la cola para enviarlo a Google Sheets.
function applyLocal(item,delta){
 ensureLoaded();
 const result=C.applyDelta(item,delta);
 item.cantidad=result.after;
 scan.queue=C.queueAdd(scan.queue,item.id,result.applied);saveQueue();
 persistItems();refreshListSoon();
 return result;
}
function handleCode(raw,source='manual'){
 const res=C.applyScan(scan.session,raw,items(),Date.now());
 scan.session=res.session;
 const e=res.effect;
 switch(e.kind){
  case 'ignored':return e;
  case 'mode':
   beep('mode');showResult(e.mode,e.mode==='sumar'?'Modo SUMAR':'Modo RESTAR',e.mode==='sumar'?'Las próximas lecturas añaden stock.':'Las próximas lecturas quitan stock.');
   break;
  case 'unknown':
   beep('error');showResult('warn','Código no registrado',e.code+' · No pertenece a ningún artículo del inventario.');
   break;
  case 'blocked':
   beep('error');showResult('warn',text(e.item.articulo)+': no queda stock',e.mode==='restar'?'No se puede restar más: ya está a 0.':'');
   break;
  case 'delta':{
   applyLocal(e.item,e.delta);
   beep(e.low||e.out?'low':'ok');
   const unit=e.unit,sign=e.delta>0?'+':'−';
   const notes=[];
   if(e.partial)notes.push('Solo había '+e.before);
   if(e.out)notes.push('⚠ Sin stock');else if(e.low)notes.push('⚠ Stock bajo (mínimo '+C.num(e.item.minimo)+')');
   showResult(e.delta>0?'sumar':(e.low||e.out?'warn':'restar'),sign+Math.abs(e.delta)+' · '+text(e.item.articulo),'Quedan '+e.after+' '+unit+(notes.length?' · '+notes.join(' · ')+'.':''));
   scheduleFlush();
   break;
  }
 }
 renderScanUi();
 return e;
}
function undoScan(n){
 const result=C.undoEntry(scan.session,Number(n));
 if(!result.undo)return;
 scan.session=result.session;
 const item=items().find(i=>String(i.id)===String(result.undo.id));
 if(item){applyLocal(item,result.undo.delta);showResult('warn','Lectura deshecha',text(item.articulo)+' · ahora '+item.cantidad+' '+(text(item.unidad)||'unidades'));beep('mode');}
 renderScanUi();scheduleFlush();
}
/* ---- Envío agrupado a Google Sheets ---- */
function scheduleFlush(delay=2500){
 if(scan.flushTimer)root.clearTimeout(scan.flushTimer);
 scan.flushTimer=0;
 ensureLoaded();
 if(!pending())return;
 scan.flushTimer=root.setTimeout(()=>{scan.flushTimer=0;flush();},delay);
}
async function flush(){
 ensureLoaded();
 if(scan.flushing)return false;
 if(scan.flushTimer){root.clearTimeout(scan.flushTimer);scan.flushTimer=0;}
 let batch=scan.inflight;
 if(!batch){
  const entries=C.queueEntries(scan.queue);
  if(!entries.length){setSync('');return true;}
  batch={lote:newLote(),entries};scan.inflight=batch;saveQueue();
 }
 scan.flushing=true;setSync('Guardando '+batch.entries.length+' '+plural(batch.entries.length,'artículo','artículos')+' en Google Sheets…');
 try{
  const result=await root.callAction({accion:'ajustarInventario',ajustes:JSON.stringify(batch.entries),lote:batch.lote});
  ensureLoaded();
  scan.queue=C.queueSubtract(scan.queue,batch.entries);
  scan.inflight=null;
  const missing=(result.notFound||[]).map(String);
  for(const id of missing)delete scan.queue[id];
  saveQueue();
  // Lo que confirma Google manda; encima se vuelve a poner lo escaneado mientras tanto.
  for(const row of result.items||[]){
   const item=items().find(i=>String(i.id)===String(row.id));
   if(item)item.cantidad=Math.max(0,round3(C.num(row.cantidad)+C.num(scan.queue[String(row.id)])));
  }
  persistItems();refreshListSoon();
  scan.retry=0;scan.failToasted=false;
  setSync(missing.length?'✓ Guardado. '+missing.length+' '+plural(missing.length,'artículo ya no existe','artículos ya no existen')+' y se ha ignorado.':'✓ Stock guardado en Google Sheets.','ok');
  if(pending())scheduleFlush(600);
  return true;
 }catch(e){
  scan.retry++;
  const n=Object.keys(scan.queue).length;
  setSync('No se ha podido guardar en Google: '+n+' '+plural(n,'artículo queda','artículos quedan')+' en este dispositivo y se reenviarán solos. '+(e&&e.message?'('+String(e.message).slice(0,90)+')':''),'warn');
  if(!scan.open&&!scan.failToasted){scan.failToasted=true;toast('Stock sin enviar','Los cambios de stock se han guardado en este dispositivo y se enviarán a Google cuando haya conexión.');}
  scheduleFlush(Math.min(60000,2000*Math.pow(2,Math.min(scan.retry,5))));
  return false;
 }finally{scan.flushing=false;}
}
// Espera a que no quede nada por enviar (por ejemplo, antes de guardar el formulario de un artículo).
async function settle(){
 ensureLoaded();
 for(let i=0;i<150&&scan.flushing;i++)await new Promise(r=>root.setTimeout(r,100));
 if(!pending())return true;
 return flush();
}
// Al cargar el inventario desde Google: lo que está por enviar se vuelve a aplicar encima, para que la pantalla no «salte atrás».
function afterLoad(list){
 ensureLoaded();
 for(const [id,delta] of Object.entries(scan.queue)){
  const item=(list||items()).find(i=>String(i.id)===String(id));
  if(item)item.cantidad=Math.max(0,round3(C.num(item.cantidad)+delta));
 }
 if(pending())scheduleFlush(1500);
}
// Stock pendiente de enviar de un artículo (para no contarlo dos veces al guardar su ficha).
function pendingFor(id){ensureLoaded();return C.num(scan.queue[String(id)]);}
// Botones − 1 / ＋ 1 de la lista: mismo camino que el escáner (cambio al instante, envío agrupado y reintentos).
function adjust(id,delta){
 ensureLoaded();
 const item=items().find(i=>String(i.id)===String(id));
 if(!item)return false;
 const result=applyLocal(item,Number(delta)||0);
 if(!result.applied)return false;
 scheduleFlush();
 return true;
}
/* ---- Cámara ---- */
function cameraMessage(message){
 const off=$('cfR35ScanOff');if(!off)return;
 off.hidden=!message;off.textContent=message||'';
}
async function startCamera(){
 const video=$('cfR35ScanVideo');
 if(!video)return;
 if(!root.navigator?.mediaDevices?.getUserMedia){cameraMessage('Este dispositivo no permite usar la cámara aquí. Escribe el código o usa un lector USB.');return;}
 try{
  const lib=await loadLib();
  scan.stream=await root.navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
  if(!scan.open){stopCamera();return;}
  video.srcObject=scan.stream;video.setAttribute('playsinline','');video.muted=true;
  await video.play?.();
  cameraMessage('');
  const track=scan.stream.getVideoTracks?.()[0],torch=$('cfR35ScanTorch');
  if(torch)torch.hidden=!(track?.getCapabilities?.().torch);
  scan.canvas=doc().createElement('canvas');scan.ctx=scan.canvas.getContext('2d',{willReadFrequently:true});
  scan.frame=0;
  scan.lib=lib;
  tick();
 }catch(e){
  const name=text(e?.name);
  cameraMessage(name==='NotAllowedError'||name==='SecurityError'?'La cámara está bloqueada. Permite el acceso a la cámara en los ajustes del dispositivo, o escribe el código a mano.'
   :name==='NotFoundError'||name==='OverconstrainedError'?'No se ha encontrado ninguna cámara. Escribe el código o usa un lector USB.'
   :'No se pudo abrir la cámara: '+(e?.message||e));
 }
}
function stopCamera(){
 if(scan.timer){root.clearTimeout(scan.timer);scan.timer=0;}
 try{scan.stream?.getTracks?.().forEach(t=>t.stop());}catch(_){/* nada */}
 scan.stream=null;
 const video=$('cfR35ScanVideo');if(video){try{video.pause?.();}catch(_){/* nada */}video.srcObject=null;}
}
// Una imagen de la cámara → texto del código (o null). `luma` son los grises de la imagen, uno por píxel.
function decodeLuma(luma,width,height){
 const lib=scan.lib||root.CFCodesLib;if(!lib)return null;
 const n=scan.frame++;
 // La binarización y el giro se alternan: así se leen etiquetas con poca luz, con brillos o puestas de lado.
 return lib.decode(luma,width,height,{only:OWN_FORMATS,global:n%2===1,rotated:n%3===2});
}
function frameLuma(video){
 const size=C.fitSize(video.videoWidth,video.videoHeight,SCAN_MAX_SIDE);
 if(scan.canvas.width!==size.width||scan.canvas.height!==size.height){scan.canvas.width=size.width;scan.canvas.height=size.height;}
 scan.ctx.drawImage(video,0,0,size.width,size.height);
 const data=scan.ctx.getImageData(0,0,size.width,size.height).data,luma=new Uint8ClampedArray(size.width*size.height);
 for(let i=0,j=0;j<luma.length;i+=4,j++)luma[j]=(data[i]*77+data[i+1]*150+data[i+2]*29)>>8;
 return {luma,width:size.width,height:size.height};
}
function tick(){
 if(!scan.open||!scan.stream)return;
 const video=$('cfR35ScanVideo');
 if(video&&video.readyState>=2&&video.videoWidth&&!scan.busy&&doc().visibilityState!=='hidden'){
  scan.busy=true;
  try{
   const {luma,width,height}=frameLuma(video),found=decodeLuma(luma,width,height);
   if(found?.text)handleCode(found.text,'camera');
  }catch(e){root.console?.warn?.('Lectura de la cámara:',e?.message||e);}
  finally{scan.busy=false;}
 }
 scan.timer=root.setTimeout(tick,90);
}
async function toggleTorch(){
 const track=scan.stream?.getVideoTracks?.()[0];if(!track)return;
 const button=$('cfR35ScanTorch'),on=button?.dataset.on!=='1';
 try{await track.applyConstraints({advanced:[{torch:on}]});if(button){button.dataset.on=on?'1':'0';button.classList.toggle('active',on);}}
 catch(_){toast('Linterna no disponible','Este dispositivo no deja encender la linterna desde la app.');}
}
/* ---- Abrir y cerrar ---- */
async function openScan(){
 const modal=$('cfR35ScanModal');if(!modal||scan.open)return;
 const p=scanPrefs.read();
 scan.session=C.newSession({mode:'restar',qty:p.qty,oneShot:p.oneShot});scan.sound=p.sound;
 ensureLoaded();scan.open=true;
 const result=$('cfR35ScanResult');if(result){result.hidden=true;result.innerHTML='';}
 cameraMessage('');setSync('');
 modal.classList.remove('hidden');
 renderScanUi();
 try{scan.audio=scan.audio||new (root.AudioContext||root.webkitAudioContext)();scan.audio.resume?.();}catch(_){/* sin audio */}
 try{if(root.navigator?.wakeLock?.request)scan.wake=await root.navigator.wakeLock.request('screen');}catch(_){scan.wake=null;}
 // Teclado de pantalla solo en ordenadores: en el móvil molestaría a la cámara. Un lector USB escribe en este campo.
 const touch='ontouchstart' in root||(root.navigator?.maxTouchPoints||0)>0;
 if(!touch)$('cfR35ScanManual')?.focus();
 startCamera();
 Promise.resolve(root.loadInventory?.(false)).then(()=>{if(scan.open){renderScanUi();}}).catch(()=>{});
}
async function closeScan(){
 if(!scan.open&&$('cfR35ScanModal')?.classList.contains('hidden'))return;
 scan.open=false;
 stopCamera();
 try{await scan.wake?.release?.();}catch(_){/* nada */}
 scan.wake=null;
 $('cfR35ScanModal')?.classList.add('hidden');
 const sent=await settle();
 if(!sent&&pending()){const n=Object.keys(scan.queue).length;toast('Stock pendiente de enviar',n+' '+plural(n,'artículo se enviará','artículos se enviarán')+' cuando haya conexión.');}
 try{root.renderInventory?.();}catch(_){/* nada */}
}
function submitManual(){
 const input=$('cfR35ScanManual');if(!input)return;
 const value=input.value;input.value='';
 if(text(value))handleCode(value,'manual');
}
function setMode(mode){scan.session={...scan.session,mode:mode==='sumar'?'sumar':'restar'};beep('mode');renderScanUi();}
function setQty(value){const n=Number(value);scan.session={...scan.session,qty:C.QTY_CHOICES.includes(n)?n:1};scanPrefs.write({qty:scan.session.qty});renderScanUi();}
function setOnce(on){scan.session={...scan.session,oneShot:!!on};scanPrefs.write({oneShot:!!on});renderScanUi();}
function setSound(on){scan.sound=!!on;scanPrefs.write({sound:!!on});}

/* ============================ Eventos de la interfaz ============================ */
function init(){
 const d=doc();if(!d||init.done)return;init.done=true;
 d.addEventListener('click',event=>{
  const t=event.target;if(!t?.closest)return;
  const mode=t.closest('#cfR35ScanModal .cfR35Mode button');if(mode){setMode(mode.dataset.mode);return;}
  const undo=t.closest('[data-cf-scan-undo]');if(undo){undoScan(undo.getAttribute('data-cf-scan-undo'));return;}
  if(t.closest('#cfR35ScanTorch')){toggleTorch();return;}
  const assign=t.closest('[data-cf-r35-assign]');if(assign){assignMissingFromButton(assign);return;}
 });
 d.addEventListener('change',event=>{
  const t=event.target;
  if(t?.id==='cfR35ScanQty')setQty(t.value);
  else if(t?.id==='cfR35ScanOnce')setOnce(t.checked);
  else if(t?.id==='cfR35ScanSound')setSound(t.checked);
  else if(t?.id==='cfR35CodeKind')codeKindChanged();
  else if(t?.closest?.('#cfR35LabelsModal'))labelsChanged(event);
 });
 d.addEventListener('input',event=>{if(event.target?.id==='cfR35LabSearch')labelsChanged(event);});
 d.addEventListener('keydown',event=>{
  const t=event.target;
  if(t?.id==='cfR35ScanManual'&&event.key==='Enter'){event.preventDefault();submitManual();return;}
  // Un lector USB teclea el código aunque no haya ningún campo seleccionado: se recoge en el campo del escáner.
  if(scan.open&&event.key&&event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!/^(INPUT|SELECT|TEXTAREA)$/.test(t?.tagName||'')){$('cfR35ScanManual')?.focus();}
 });
 root.addEventListener?.('online',()=>{ensureLoaded();if(pending())scheduleFlush(500);});
 root.addEventListener?.('pagehide',()=>{ensureLoaded();saveQueue();});
 d.addEventListener('visibilitychange',()=>{if(d.visibilityState==='hidden'){ensureLoaded();saveQueue();}else if(scan.open&&!scan.stream)startCamera();});
}
if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init);else init();

/*i18n-en:start*/
// Textos fijos en inglés del inventario, el escáner y las etiquetas (mismo criterio que en cf-r35-features.js).
root.CFi18n?.addTranslations?.({en:{
 'Código de estantería':'Shelf code',
 'Código de barras':'Barcode',
 '🏷️ ETIQUETA DE ESTE ARTÍCULO':'🏷️ LABEL FOR THIS ITEM',
 'El código se crea solo al guardar el artículo y no cambia. Imprime la etiqueta y pégala en la estantería: al escanearla con el móvil se resta una unidad del stock (o se suma, si antes escaneas la hoja SUMAR).':'The code is created automatically when you save the item and never changes. Print the label and stick it on the shelf: scanning it with your phone takes one unit off the stock (or adds one, if you scan the ADD sheet first).',
 'Tipo de código':'Code type',
 'Se asignará al guardar el artículo':'It will be assigned when you save the item',
 'ASIGNAR CÓDIGOS':'ASSIGN CODES',
 '📷 ESCANEAR':'📷 SCAN',
 '🏷️ ETIQUETAS':'🏷️ LABELS',
 '📷 HACER FOTO':'📷 TAKE PHOTO',
 '🖼️ ELEGIR FOTO DEL DISPOSITIVO':'🖼️ CHOOSE PHOTO FROM DEVICE',
 'No se puede leer esta imagen. Haz la foto con «HACER FOTO» o elige una imagen JPG o PNG.':'This image cannot be read. Take the photo with «TAKE PHOTO» or choose a JPG or PNG image.',
 'No se ha elegido ninguna foto.':'No photo was chosen.',
 'La foto es demasiado grande (más de 40 MB).':'The photo is too large (over 40 MB).',
 'El archivo elegido no es una imagen.':'The chosen file is not an image.',
 'La imagen está vacía.':'The image is empty.',
 'Este dispositivo no puede preparar la foto.':'This device cannot prepare the photo.',
 'No se pudo comprimir la foto.':'The photo could not be compressed.',
 '📷 Escáner de inventario':'📷 Inventory scanner',
 '➖ RESTAR':'➖ SUBTRACT',
 '➕ SUMAR':'➕ ADD',
 'Unidades por lectura':'Units per scan',
 'Después de sumar una lectura, volver a RESTAR':'After one scan in ADD mode, go back to SUBTRACT',
 'Sonido y vibración':'Sound and vibration',
 'Código escrito o de un lector USB':'Typed code or from a USB reader',
 'Por defecto cada lectura RESTA unidades. Para reponer, escanea primero el código SUMAR y después los artículos; con RESTAR vuelves a quitar. Los cambios se ven al instante y se envían juntos a Google Sheets.':'By default every scan SUBTRACTS units. To restock, scan the ADD code (CF-SUMAR) first and then the items; scan the SUBTRACT code (CF-RESTAR) to go back to removing. Changes show instantly and are sent together to Google Sheets.',
 'Escáner de inventario':'Inventory scanner',
 'Cerrar el escáner':'Close the scanner',
 'Linterna':'Torch',
 'Modo del escáner':'Scanner mode',
 '➖ RESTAR · cada lectura quita 1 unidad':'➖ SUBTRACT · each scan removes 1 unit',
 '➕ SUMAR · cada lectura añade 1 unidad':'➕ ADD · each scan adds 1 unit',
 'Modo SUMAR':'ADD mode',
 'Modo RESTAR':'SUBTRACT mode',
 'Las próximas lecturas añaden stock.':'The next scans add stock.',
 'Las próximas lecturas quitan stock.':'The next scans remove stock.',
 'Código no registrado':'Code not registered',
 'No se puede restar más: ya está a 0.':'Cannot subtract any more: it is already at 0.',
 '⚠ Sin stock':'⚠ Out of stock',
 'Lectura deshecha':'Scan undone',
 '✓ Stock guardado en Google Sheets.':'✓ Stock saved to Google Sheets.',
 'Stock sin enviar':'Stock not sent',
 'Los cambios de stock se han guardado en este dispositivo y se enviarán a Google cuando haya conexión.':'The stock changes were saved on this device and will be sent to Google when there is a connection.',
 'Stock pendiente de enviar':'Stock waiting to be sent',
 'Este dispositivo no permite usar la cámara aquí. Escribe el código o usa un lector USB.':'This device does not allow using the camera here. Type the code or use a USB reader.',
 'La cámara está bloqueada. Permite el acceso a la cámara en los ajustes del dispositivo, o escribe el código a mano.':'The camera is blocked. Allow camera access in the device settings, or type the code by hand.',
 'No se ha encontrado ninguna cámara. Escribe el código o usa un lector USB.':'No camera was found. Type the code or use a USB reader.',
 'Linterna no disponible':'Torch not available',
 'Este dispositivo no deja encender la linterna desde la app.':'This device does not allow turning on the torch from the app.',
 '🏷️ Etiquetas para las estanterías':'🏷️ Shelf labels',
 'QR (el más fácil de leer)':'QR (the easiest to read)',
 'DataMatrix (muy compacto)':'DataMatrix (very compact)',
 'Código de barras (Code 128)':'Barcode (Code 128)',
 'Hoja o etiqueta':'Sheet or label',
 'Copias de cada una':'Copies of each',
 'Texto en la etiqueta':'Text on the label',
 'Nombre':'Name',
 'Código':'Code',
 'Artículos':'Items',
 'TODOS':'ALL',
 'NINGUNO':'NONE',
 'CREAR PDF DE ETIQUETAS':'CREATE LABELS PDF',
 '🔀 HOJA DE CONTROL «SUMAR / RESTAR»':'🔀 «ADD / SUBTRACT» CONTROL SHEET',
 'Imprime el PDF al 100 % (sin «ajustar a la página») para que los códigos mantengan su tamaño. Un código de al menos 2 cm de lado se lee bien con cualquier móvil.':'Print the PDF at 100 % (without «fit to page») so the codes keep their size. A code at least 2 cm on a side reads well with any phone.',
 'Cerrar':'Close',
 'Buscar por nombre, tipo o ubicación':'Search by name, type or location',
 'Hoja A4 · 24 etiquetas (70 × 37 mm)':'A4 sheet · 24 labels (70 × 37 mm)',
 'Hoja A4 · 40 etiquetas (48,5 × 25,4 mm)':'A4 sheet · 40 labels (48.5 × 25.4 mm)',
 'Hoja A4 · 8 etiquetas grandes (99 × 67 mm)':'A4 sheet · 8 large labels (99 × 67 mm)',
 'Etiqueta suelta 50 × 30 mm (impresora de etiquetas)':'Single label 50 × 30 mm (label printer)',
 'Etiqueta suelta 100 × 50 mm (impresora de etiquetas)':'Single label 100 × 50 mm (label printer)',
 'Elige los artículos de los que quieres la etiqueta.':'Choose the items you want labels for.',
 'Elige al menos un artículo con código.':'Choose at least one item with a code.',
 'Preparando las etiquetas…':'Preparing the labels…',
 'Preparando la hoja de control…':'Preparing the control sheet…',
 '✅ Hoja de control lista: pégala junto al almacén (un código suma y otro resta).':'✅ Control sheet ready: stick it next to the storeroom (one code adds and another subtracts).',
 'No hay etiquetas que imprimir.':'There are no labels to print.',
 'Ningún artículo con ese filtro.':'No item matches that filter.',
 'Todavía no hay material en el inventario.':'There is no material in the inventory yet.',
 'artículo no tiene':'item has no',
 'artículos no tienen':'items have no',
 'código y no se puede escanear.':'code and cannot be scanned.',
 'artículo todavía no tiene':'item still has no',
 'artículos todavía no tienen':'items still have no',
 'código. Se asigna uno a cada uno y no cambia más.':'code. One is assigned to each and it never changes.',
 'DESHACER':'UNDO',
 'deshecho':'undone',
 'Compartir o imprimir requiere la aplicación instalada en el móvil.':'Sharing or printing needs the app installed on the phone.',
 'Imprimir las etiquetas o compartir el PDF':'Print the labels or share the PDF',
 'El generador de códigos no se ha cargado bien.':'The code generator did not load correctly.',
 'No se ha cargado el generador de PDF.':'The PDF generator did not load.'
}});
/*i18n-en:end*/
root.CFR35Inv=Object.freeze({
 displayCode,loadLib,assignCode,carryOver,newUniqueCode,assignMissingCodes,preparePhoto,pickPhoto,onOpenItem,currentItemId,decorateList,afterLoad,
 symbolSvg,buildLabels,buildControlSheet,deliverPdf,openLabels,closeLabels,labelsAll,printLabels,printControlSheet,
 openScan,closeScan,handleCode,undoScan,flush,settle,adjust,pendingFor,decodeLuma,
 state:()=>({open:scan.open,session:{...scan.session,log:scan.session.log.map(e=>({...e}))},queue:{...scan.queue},inflight:scan.inflight?{lote:scan.inflight.lote,entries:scan.inflight.entries.map(e=>({...e}))}:null,flushing:scan.flushing,retry:scan.retry,lastShown:scan.lastShown})
});
if(typeof module!=='undefined'&&module.exports)module.exports=root.CFR35Inv;
})(typeof window!=='undefined'?window:globalThis);
