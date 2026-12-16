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
// Un código de artículo se guarda siempre como «ALT-XXXXXX»: las 3 primeras letras de su tipo de material, un guion y 6 caracteres.
// Los «CF-XXXXXX» de la R35 siguen valiendo. Las reglas están en cf-r35-core.js.
const displayCode=value=>C.displayCode(value);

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
// `tipo` es el tipo de material del artículo: de él salen las 3 letras con las que empieza el código (ALT-, TRU-, CAB-…).
async function newUniqueCode(extraTaken=[],tipo){
 const lib=await loadLib().catch(e=>{root.console?.warn?.('Códigos sin comprobación de lectura:',e.message||e);return null;});
 return C.newCode([...items().map(i=>i.codigo),...extraTaken],{accept:acceptFor(lib),tipo:tipo===undefined?undefined:text(tipo)});
}
// Conserva el código que ya tiene el artículo; si no tiene, genera uno con el prefijo de su tipo de material.
async function assignCode(previous,obj){
 const own=displayCode(previous?.codigo)||displayCode(obj?.codigo);
 if(own)return own;
 return newUniqueCode([],obj?.categoria??previous?.categoria??'');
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
/* Preferencias de las etiquetas. Desde la R36 se guardan aparte (cf_r36_label_prefs): la ubicación ya no se imprime por defecto,
   porque la etiqueta lleva símbolo, nombre y número de código. El símbolo y la plantilla elegidos en la R35 se conservan. */
const prefs={
 read(){
  const stored=store.get('cf_r36_label_prefs',null),old=store.get('cf_r35_label_prefs',{});
  const p=stored&&typeof stored==='object'&&!Array.isArray(stored)?stored:{kind:old?.kind,preset:old?.preset,copies:old?.copies};
  return {
   kind:KIND_NAMES[p.kind]?p.kind:'qr',                                             // símbolo de los artículos que no tienen uno propio
   printKind:p.printKind==='item'||KIND_NAMES[p.printKind]?p.printKind:'item',        // al imprimir: el de cada artículo, o uno para todos
   preset:C.labelPreset(p.preset).id,name:p.name!==false,code:p.code!==false,place:p.place===true,
   copies:[1,2,3,4,5].includes(Number(p.copies))?Number(p.copies):1
  };
 },
 write(patch){store.set('cf_r36_label_prefs',{...prefs.read(),...patch});}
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
let shownItem=null,shownKind='qr',kindTouched=false;
// Tipo de material que está elegido en la ficha ahora mismo (si se está creando uno nuevo, el que se escribe).
function formCategory(){
 const select=$('invItemCategory');let value=select?select.value:'';
 if(value==='__new__')value=$('cfInventoryNewTypeName')?.value||'';
 return text(value);
}
async function renderCodeBox(){
 const box=$('cfR35CodeBox');if(!box)return;
 const code=displayCode(shownItem?.codigo),textEl=$('cfR35CodeText'),noteEl=$('cfR35CodeNote'),holder=$('cfR35CodePreview'),print=$('cfR35CodePrint');
 const select=$('cfR35CodeKind');if(select)select.value=shownKind;
 // Sin código todavía: se enseñan ya las 3 letras que tendrá, las de su tipo de material (ALT-······).
 if(textEl)textEl.textContent=code||C.typePrefix(formCategory())+'-······';
 if(noteEl)noteEl.textContent=code?'':'Se asignará al guardar el artículo';
 if(print)print.hidden=!code;
 if(!holder)return;
 if(!code){holder.innerHTML='';return;}
 try{
  const lib=await loadLib();
  if(displayCode(shownItem?.codigo)!==code)return;            // se cerró o se cambió de artículo mientras cargaba
  holder.innerHTML=symbolSvg(lib.encode(select?.value||shownKind,code));
 }catch(e){holder.innerHTML='<small class="settingsHint">'+esc(e.message||e)+'</small>';}
}
const currentItemId=()=>shownItem?.id??null;
function onOpenItem(item){
 shownItem=item||null;kindTouched=false;
 shownKind=C.kindOf(item,prefs.read().kind);          // el símbolo que tiene el artículo; si no tiene, el último que se eligió
 renderCodeBox();
 onOpenStock(item||null);
 const status=$('cfInventoryPhotoStatus');
 if(status&&!status.textContent)status.textContent='';
}
function codeKindChanged(){
 const select=$('cfR35CodeKind');if(!select)return;
 shownKind=C.KINDS.includes(select.value)?select.value:'qr';kindTouched=true;
 prefs.write({kind:shownKind});                       // el último elegido pasa a ser el de los artículos nuevos
 renderCodeBox();
}
// Símbolo que se guarda con el artículo: el elegido en la ficha si es nuevo o si se ha tocado el desplegable; si no, el que ya tenía.
function kindForSave(previous){
 if(!previous||kindTouched)return shownKind;
 return C.KINDS.includes(text(previous.codigoTipo))?text(previous.codigoTipo):undefined;
}

/* ============================ Ficha: material propio (con máximo) o consumible (R37) ============================ */
/* «Material propio» (altavoces, truss, cables…): las unidades que tienes son siempre las mismas, así que hay un MÁXIMO y sumar nunca lo pasa.
   «Consumible» (automáticos, cinta, fusibles…): no hay tope porque se puede comprar más. Los artículos anteriores a la R37 quedan como
   consumibles (sin tope, igual que antes) hasta que se les ponga un máximo; uno nuevo propone «material propio». */
const stockUi={kind:'propio',kindTouched:false,maxTouched:false,editing:false};
function stockNote(){
 const el=$('cfR37StockNote');if(!el)return;
 if(stockUi.kind==='consumible'){el.textContent='Sin tope: puedes sumar todas las unidades que compres.';return;}
 const max=Math.max(0,C.round3(C.num($('invItemMax')?.value)));
 el.textContent=max>0?tr('Sumar con el escáner o con ＋ 1 nunca pasará de')+' '+max+'. '+tr('Si compras más, sube este número.'):'Escribe cuántas unidades tienes en total.';
}
// El máximo acompaña a la cantidad mientras nadie lo haya escrito: un artículo nuevo de 4 unidades queda con máximo 4 sin hacer nada más.
function followQuantity(){
 const max=$('invItemMax'),qty=$('invItemQty');if(!max||!qty||stockUi.maxTouched)return;
 const n=Math.max(0,C.round3(C.num(qty.value)));max.value=n>0?String(n):'';
}
function setStockKind(kind,byUser){
 stockUi.kind=kind==='consumible'?'consumible':'propio';if(byUser)stockUi.kindTouched=true;
 for(const b of doc().querySelectorAll('#cfR37StockBox [data-cf-kind]')){const on=b.dataset.cfKind===stockUi.kind;b.setAttribute('aria-checked',on?'true':'false');b.classList.toggle('active',on);}
 const row=$('cfR37MaxRow');if(row)row.hidden=stockUi.kind!=='propio';
 if(stockUi.kind==='propio')followQuantity();
 stockNote();
}
function onOpenStock(item){
 stockUi.kindTouched=false;stockUi.editing=!!item;stockUi.maxTouched=!!item&&C.hasMax(item);
 const max=$('invItemMax');if(max)max.value=item&&C.hasMax(item)?String(C.stockMax(item)):'';
 setStockKind(item?(C.hasMax(item)?'propio':'consumible'):C.defaultStockKind(items(),formCategory()));
}
// En un artículo nuevo, al elegir su tipo se propone lo que ya tienen los demás de ese tipo (si todos son consumibles, consumible).
function stockCategoryChanged(){
 if(stockUi.editing||stockUi.kindTouched)return;
 setStockKind(C.defaultStockKind(items(),formCategory()));
}
// Existencias que se guardan con el artículo: {fields,remove} o {error}. `quantity` es la cantidad escrita en la ficha.
function readStock(quantity){
 if(stockUi.kind==='consumible')return {fields:{consumible:true},remove:['maximo']};
 const fields={consumible:false,maximo:Math.max(0,C.round3(C.num($('invItemMax')?.value)))};
 const problem=C.stockProblem({...fields,cantidad:quantity});
 return problem?{error:problem}:{fields,remove:[]};
}

/* ============================ Lista de inventario: código visible ============================ */
// Lo que se ve bajo el nombre: el máximo y cuántas unidades están fuera (material propio) o «consumible». Un artículo antiguo sin esos datos no lleva nada.
function stockChip(item){
 const max=C.stockMax(item);
 if(max>0){const out=C.unitsOut(item);return {kind:'own',out,text:'🔒 '+tr('máx.')+' '+max+' · '+(out>0?out+' '+tr('fuera'):tr('completo'))};}
 if(C.truthy(item?.consumible))return {kind:'cons',out:0,text:'🛒 '+tr('consumible')};
 return null;
}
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
  card.querySelector('.cfR37Stock')?.remove();
  const chip=stockChip(item);
  if(chip){const el=doc().createElement('div');el.className='cfR37Stock '+chip.kind;el.textContent=chip.text;if(chip.out)el.dataset.out='1';tag.after(el);}
 }
 const missing=items().filter(i=>!displayCode(i.codigo)).length;
 const hint=$('cfR35InvHint');
 if(hint){
  hint.hidden=!missing;
  hint.querySelector('span').textContent=missing?missing+' '+plural(missing,'artículo no tiene','artículos no tienen')+' código de estantería.':'';
 }
 decorateSelection();
}

/* ============================ Asignar códigos a los artículos que no tienen ============================ */
// Crea y guarda un código nuevo para cada artículo de la lista, con las 3 letras de su tipo de material.
async function writeCodes(list){
 if(!list.length)return {assigned:0,rejected:[]};
 const lib=await loadLib().catch(()=>null),accept=acceptFor(lib);
 const taken=items().map(i=>i.codigo),plan=[];
 for(const item of list){const code=C.newCode([...taken,...plan.map(p=>p.codigo)],{accept,tipo:text(item.categoria)});plan.push({id:String(item.id),codigo:code});}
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
// Solo a los que no tienen código (todos, o los de la lista que se indique).
const assignMissingCodes=async only=>writeCodes((Array.isArray(only)?only:items()).filter(i=>!displayCode(i.codigo)));
// Código nuevo para los de la lista aunque ya tengan uno (la etiqueta pegada con el código antiguo deja de servir).
const renewCodes=async list=>writeCodes(Array.isArray(list)?list:[]);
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
// Margen blanco (en módulos) que ocupa el símbolo dentro de su caja en la etiqueta: el del código; en el de barras, 6 (fuera de la caja hay otros 2 mm blancos).
const labelQuiet=code=>code.kind==='c128'?Math.min(code.quiet,C.LABEL_QUIET_1D):code.quiet;
function drawSymbol(pdf,code,x,y,w,h){
 const q=labelQuiet(code),overlap=0.012;             // pequeño solape: sin rendijas blancas entre módulos al imprimir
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
/* Nombre del artículo (y la ubicación, si se pide) dentro de su zona: el cuerpo de la letra baja hasta que todo cabe y el bloque
   queda centrado en vertical. Si ni con la letra más pequeña cabe, el nombre se corta con puntos suspensivos. */
function drawTextBlock(pdf,area,name,place){
 const lh=pt=>pt*MM_PER_PT*1.18,placeSize=7,placeH=place?lh(placeSize)+0.8:0,avail=Math.max(0,area.h-placeH);
 let size=C.LABEL_NAME_PT.min,lines=[];
 if(name){
  pdf.setFont('helvetica','bold');
  for(let s=C.LABEL_NAME_PT.max;s>=C.LABEL_NAME_PT.min-1e-9;s-=0.5){
   pdf.setFontSize(s);lines=pdf.splitTextToSize(latin1(name),area.w);size=s;
   if(lines.length*lh(s)<=avail+0.01)break;
  }
  const most=Math.max(1,Math.floor(avail/lh(size)));
  if(lines.length>most){lines=lines.slice(0,most);lines[most-1]=String(lines[most-1]).replace(/.{0,3}$/,'').trimEnd()+'...';}
 }
 const blockH=lines.length*lh(size)+placeH,center=area.align==='center';
 let y=area.y+Math.max(0,(area.h-blockH)/2);
 const x=center?area.x+area.w/2:area.x,opts=center?{align:'center'}:undefined;
 pdf.setTextColor(0,0,0);
 if(lines.length){pdf.setFont('helvetica','bold');pdf.setFontSize(size);for(const line of lines){y+=lh(size);pdf.text(line,x,y-0.7,opts);}}
 if(place){pdf.setFont('helvetica','normal');pdf.setFontSize(placeSize);y+=lh(placeSize)+0.8;pdf.text(fitLines(pdf,place,placeSize,area.w,1)[0]||'',x,y-0.7,opts);}
}
/* Una etiqueta: el símbolo (QR, DataMatrix o código de barras) en el lateral, el nombre a su derecha y el número de código
   centrado abajo. La geometría está en C.labelParts (cf-r35-core.js). */
function drawLabel(pdf,box,item,code,fields){
 const name=fields.name?text(item.articulo):'',place=fields.place?text(item.ubicacion):'',show=fields.code?displayCode(item.codigo):'';
 const parts=C.labelParts(box,{kind:code.kind,name:!!name,place:!!place,code:!!show,codeChars:show.length,modules:code.cols+2*labelQuiet(code)});
 drawSymbol(pdf,code,parts.symbol.x,parts.symbol.y,parts.symbol.w,parts.symbol.h);
 if(parts.text)drawTextBlock(pdf,parts.text,name,place);
 if(parts.code&&show){pdf.setTextColor(0,0,0);pdf.setFont('courier','bold');pdf.setFontSize(parts.code.size);pdf.text(show,parts.code.x,parts.code.y,{align:'center'});}
}
/* Hoja de etiquetas: una por artículo (y copia) en la plantilla elegida. */
async function buildLabels(selected,options){
 const lib=await loadLib(),preset=C.labelPreset(options.preset),fields={name:options.name!==false,code:options.code!==false,place:!!options.place};
 // options.kind: un símbolo para todas las etiquetas, o «item» (por defecto) = el que tiene cada artículo; los que no tienen uno usan options.defaultKind.
 const forced=C.KINDS.includes(options.kind)?options.kind:null,fallback=C.KINDS.includes(options.defaultKind)?options.defaultKind:prefs.read().kind;
 const copies=Math.max(1,Math.min(5,Number(options.copies)||1)),list=[];
 for(const item of C.printOrder(selected)){   // por tipo de material y, dentro de cada tipo, por nombre
  if(!displayCode(item?.codigo))throw Error('«'+(text(item?.articulo)||'Un artículo')+'» no tiene código todavía.');
  for(let i=0;i<copies;i++)list.push(item);
 }
 if(!list.length)throw Error('No hay etiquetas que imprimir.');
 const cache=new Map(),boxes=C.layoutLabels(preset,list.length);
 const pdf=newPdf(preset.page[0],preset.page[1]);
 let page=0;
 list.forEach((item,index)=>{
  const box=boxes[index];
  while(page<box.page){pdf.addPage([preset.page[0],preset.page[1]],preset.page[0]>preset.page[1]?'landscape':'portrait');page++;}
  const code=displayCode(item.codigo),kind=forced||C.kindOf(item,fallback),key=kind+'|'+code;
  if(!cache.has(key))cache.set(key,lib.encode(kind,code));
  drawLabel(pdf,box,item,cache.get(key),fields);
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
// `preselect`: el id de un artículo, o varios (lista o conjunto de ids). Sin nada, se marcan todos los que tienen código.
async function openLabels(preselect){
 const modal=$('cfR35LabelsModal');if(!modal)return;
 fillPresets();
 const p=prefs.read(),chosen=preselect===undefined||preselect===null||preselect===''?null:(Array.isArray(preselect)||preselect instanceof Set?[...preselect]:[preselect]).map(String);
 $('cfR35LabKind').value=p.printKind;$('cfR35LabPreset').value=p.preset;$('cfR35LabName').checked=p.name;$('cfR35LabCode').checked=p.code;$('cfR35LabPlace').checked=p.place;$('cfR35LabCopies').value=String(p.copies);
 const search=$('cfR35LabSearch');if(search)search.value='';
 labelMessage('');
 labelSelection=chosen?new Set(chosen):new Set(items().filter(i=>displayCode(i.codigo)).map(i=>String(i.id)));
 renderLabelList();
 modal.classList.remove('hidden');
 try{await root.loadInventory?.(false);}catch(_){/* se usa la lista local */}
 if(modal.classList.contains('hidden'))return;
 if(!chosen)labelSelection=new Set([...labelSelection,...items().filter(i=>displayCode(i.codigo)).map(i=>String(i.id))]);
 renderLabelList();
}
function closeLabels(){$('cfR35LabelsModal')?.classList.add('hidden');}
function labelsAll(on){
 labelSelection=on?new Set(items().filter(i=>displayCode(i.codigo)).map(i=>String(i.id))):new Set();
 renderLabelList();
}
function labelOptions(){
 return {kind:$('cfR35LabKind').value,defaultKind:prefs.read().kind,preset:$('cfR35LabPreset').value,name:$('cfR35LabName').checked,code:$('cfR35LabCode').checked,place:$('cfR35LabPlace').checked,copies:Number($('cfR35LabCopies').value)||1};
}
function labelsChanged(event){
 const target=event?.target;
 if(target?.matches?.('[data-cf-lab-id]')){const id=String(target.getAttribute('data-cf-lab-id'));if(target.checked)labelSelection.add(id);else labelSelection.delete(id);labelSummary();return;}
 if(target?.id==='cfR35LabSearch'){renderLabelList();return;}
 if(target?.id&&/^cfR35Lab(Kind|Preset|Name|Code|Place|Copies)$/.test(target.id)){const o=labelOptions();prefs.write({printKind:o.kind,preset:o.preset,name:o.name,code:o.code,place:o.place,copies:o.copies});labelSummary();}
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
  const shown=$('cfR35LabKind').value,built=await buildControlSheet(C.KINDS.includes(shown)?shown:prefs.read().kind);   // «el de cada artículo» no existe en la hoja de control: usa el de respaldo
  await deliverPdf(built.pdf,built.name);
  labelMessage('✅ Hoja de control lista: pégala junto al almacén (un código suma y otro resta).','ok');
 }catch(e){labelMessage(e.message||String(e),'err');}
 finally{if(button)button.disabled=false;}
}

/* ============================ Seleccionar material (como la galería de fotos del iPhone) e imprimir ============================ */
/* «SELECCIONAR» convierte la lista en una galería: cada artículo (y cada tipo de material) tiene un círculo que se marca al tocar.
   Abajo aparece la barra con IMPRIMIR: crea el PDF con una etiqueta por artículo marcado y lo entrega para imprimir en cualquier
   impresora (hoja para compartir/AirPrint en el móvil, descarga en Windows). Los que aún no tienen código lo reciben al imprimir. */
const sel={on:false,ids:new Set(),busy:false};
const cardId=card=>text(card?.dataset?.cfId||card?.querySelector?.('[data-inv-id]')?.getAttribute('data-inv-id'));
const visibleIds=()=>{const wrap=$('inventoryList');return wrap?[...wrap.querySelectorAll('.stockCard')].map(cardId).filter(Boolean):[];};
const selectedNow=()=>C.printOrder(items().filter(i=>sel.ids.has(String(i.id))));
function selMessage(message,kind=''){const el=$('cfR36SelMsg');if(el){el.className='msg'+(kind?' '+kind:'');el.textContent=message||'';}}
function makePick(className){
 const pick=doc().createElement('button');pick.type='button';pick.className=className;pick.setAttribute('role','checkbox');pick.setAttribute('aria-checked','false');
 return pick;
}
// Pone los círculos y las marcas en las tarjetas que hay pintadas (se llama tras pintar la lista y tras cada cambio).
function decorateSelection(){
 const wrap=$('inventoryList');if(!wrap)return;
 wrap.classList.toggle('cfSelecting',sel.on);
 const known=new Set(items().map(i=>String(i.id)));
 for(const id of [...sel.ids])if(!known.has(id))sel.ids.delete(id);            // un artículo eliminado deja de estar seleccionado
 for(const card of wrap.querySelectorAll('.stockCard')){
  const id=text(card.querySelector('[data-inv-id]')?.getAttribute('data-inv-id'));if(!id)continue;
  card.dataset.cfId=id;
  let pick=[...card.children].find(c=>c.classList?.contains('cfR36Pick'));
  if(!pick){pick=makePick('cfR36Pick');card.insertBefore(pick,card.firstChild);}
  const on=sel.ids.has(id);
  pick.setAttribute('aria-checked',on?'true':'false');
  pick.setAttribute('aria-label',(tr('Seleccionar')+' '+text(card.querySelector('.stockName')?.textContent)).trim());
  card.classList.toggle('isPicked',on);
 }
 for(const group of wrap.querySelectorAll('.stockCategoryGroup')){
  const title=group.querySelector('.stockCategoryTitle');if(!title)continue;
  const ids=[...group.querySelectorAll('.stockCard')].map(c=>c.dataset.cfId).filter(Boolean),state=C.groupState(ids,sel.ids);
  let pick=[...title.children].find(c=>c.classList?.contains('cfR36PickGroup'));
  if(!pick){pick=makePick('cfR36PickGroup');title.insertBefore(pick,title.firstChild);}
  pick.setAttribute('aria-checked',state==='all'?'true':state==='some'?'mixed':'false');
  pick.setAttribute('aria-label',(tr('Seleccionar todo el tipo')+' '+text(title.childNodes[1]?.textContent||title.textContent).replace(/\s*\d+\s*$/,'')).trim());
  pick.dataset.state=state;
 }
 updateSelectionBar();
}
function updateSelectionBar(){
 const bar=$('cfR36SelBar'),toggle=$('cfR36SelToggle'),count=$('cfR36SelCount'),all=$('cfR36SelAll');
 if(toggle){toggle.textContent=sel.on?'CANCELAR':'☑ SELECCIONAR';toggle.setAttribute('aria-pressed',sel.on?'true':'false');}
 if(bar)bar.hidden=!sel.on;
 const n=sel.ids.size,shown=new Set(visibleIds()),hidden=[...sel.ids].filter(id=>!shown.has(id)).length;
 if(count)count.textContent=!sel.on?'':n?n+' '+tr(plural(n,'seleccionado','seleccionados'))+(hidden?' · '+hidden+' '+tr(plural(hidden,'oculto por el filtro','ocultos por el filtro')):''):tr('Toca el material que quieras imprimir');
 if(all){
  all.hidden=!sel.on||!shown.size;
  all.textContent=[...shown].length&&[...shown].every(id=>sel.ids.has(id))?'NINGUNO':'TODOS';
 }
 const none=!n||sel.busy;
 for(const id of ['cfR36SelPrint','cfR36SelFormat','cfR36SelRenew','cfR37SelOwn','cfR37SelCons']){const b=$(id);if(b)b.disabled=none;}
 const badge=$('cfR36SelPrintN');if(badge)badge.textContent=n?'('+n+')':'';
}
function setSelecting(on){
 sel.on=!!on;if(!sel.on)sel.ids=new Set();
 selMessage('');
 decorateSelection();
}
const resetSelection=()=>{if(sel.on||sel.ids.size)setSelecting(false);};
function toggleCard(id){
 const key=text(id);if(!key)return;
 if(sel.ids.has(key))sel.ids.delete(key);else sel.ids.add(key);
 selMessage('');decorateSelection();
}
function toggleGroupOf(element){
 const group=element?.closest?.('.stockCategoryGroup');if(!group)return;
 sel.ids=C.toggleGroup([...group.querySelectorAll('.stockCard')].map(cardId).filter(Boolean),sel.ids);
 selMessage('');decorateSelection();
}
// TODOS marca lo que se ve en la lista (con el filtro y la búsqueda actuales); si ya está todo marcado, lo desmarca.
function selectAllVisible(){sel.ids=C.toggleGroup(visibleIds(),sel.ids);selMessage('');decorateSelection();}
function labelSettings(){
 const p=prefs.read();
 return {kind:p.printKind,defaultKind:p.kind,preset:p.preset,name:p.name,code:p.code,place:p.place,copies:p.copies};
}
async function printSelection(){
 if(sel.busy)return;
 try{
  const chosen=selectedNow();
  if(!chosen.length){selMessage('Toca el material que quieras imprimir.','err');return;}
  sel.busy=true;updateSelectionBar();selMessage('Preparando las etiquetas…');
  // Los que todavía no tienen código lo reciben ahora, con las 3 letras de su tipo de material.
  const without=chosen.filter(i=>!displayCode(i.codigo));
  let created=0,failed=0;
  if(without.length){const r=await assignMissingCodes(without);created=r.assigned;failed=r.rejected.length;}
  const ready=selectedNow().filter(i=>displayCode(i.codigo));
  if(!ready.length)throw Error('No se han podido crear los códigos. Inténtalo de nuevo cuando haya conexión.');
  const built=await buildLabels(ready,labelSettings());
  const how=await deliverPdf(built.pdf,built.name);
  selMessage('✅ '+built.labels+' '+plural(built.labels,'etiqueta','etiquetas')+' en '+built.pages+' '+plural(built.pages,'página','páginas')
   +(created?' · '+created+' '+plural(created,'código nuevo','códigos nuevos'):'')+(failed?' · '+failed+' sin código (no se pudieron guardar)':'')
   +(how==='descargado'?'. El PDF se ha descargado: ábrelo e imprímelo al 100 % (sin «ajustar a la página»).':'. Elige tu impresora (AirPrint) o comparte el PDF.'),failed?'err':'ok');
 }catch(e){selMessage(e.message||String(e),'err');}
 finally{sel.busy=false;updateSelectionBar();}
}
// «Material propio» / «Consumible» para todo lo marcado, de una vez: el máximo pasa a ser lo que hay ahora, o se quita el tope.
async function setLimits(kind){
 if(sel.busy)return;
 const chosen=selectedNow();if(!chosen.length)return;
 const own=kind!=='consumible',n=chosen.length,noun=tr(plural(n,'artículo','artículos'));
 const question=own
  ?tr('Material propio para')+' '+n+' '+noun+'. '+tr('Su máximo será la cantidad que hay ahora en cada uno (o el que ya tenían, si es mayor): sumar con el escáner nunca pasará de ahí.')+'\n\n'+tr('Si ahora hay material fuera (en un evento), ponle después en su ficha el total que tienes de verdad.')+'\n\n'+tr('¿Continuar?')
  :tr('Consumible para')+' '+n+' '+noun+'. '+tr('No tendrán máximo: podrás sumar todo lo que compres.')+'\n\n'+tr('¿Continuar?');
 if(!(typeof root.confirm==='function'&&root.confirm(question)))return;
 sel.busy=true;updateSelectionBar();selMessage('Guardando…');
 try{
  let done=0,bad=0;
  const plan=chosen.map(i=>({id:String(i.id),...C.limitPatch(i,own?'propio':'consumible')}));
  for(let i=0;i<plan.length;i+=400){
   const r=await root.callAction({accion:'guardarLimitesInventario',limites:JSON.stringify(plan.slice(i,i+400))});
   for(const a of r.asignados||[]){
    const item=items().find(x=>String(x.id)===String(a.id));
    if(item){item.consumible=!!a.consumible;if(a.consumible)delete item.maximo;else item.maximo=a.maximo;}
    done++;
   }
   bad+=(r.rechazados||[]).length;
  }
  store.set('cf_inventory',items());
  try{root.renderInventory?.();}catch(_){/* la lista se pintará al abrirla */}
  selMessage('✅ '+done+' '+plural(done,'artículo','artículos')+' '+(own?'como material propio':'como consumible')+(bad?' · '+bad+' no se pudieron guardar':'')+'.',bad?'err':'ok');
 }catch(e){selMessage(e.message||String(e),'err');}
 finally{sel.busy=false;decorateSelection();}
}
async function renewSelection(){
 if(sel.busy)return;
 const chosen=selectedNow();if(!chosen.length)return;
 const had=chosen.filter(i=>displayCode(i.codigo)).length;
 const question=tr('Código nuevo para')+' '+chosen.length+' '+tr(plural(chosen.length,'artículo','artículos'))+'. '+tr('Llevarán las 3 primeras letras de su tipo de material (ALT-, CAB-, TRU-…).')
  +(had?'\n\n'+tr('Las etiquetas ya pegadas con el código antiguo dejarán de funcionar y habrá que imprimirlas otra vez.'):'')+'\n\n'+tr('¿Continuar?');
 if(!(typeof root.confirm==='function'&&root.confirm(question)))return;
 sel.busy=true;updateSelectionBar();selMessage('Creando los códigos nuevos…');
 try{
  const r=await renewCodes(chosen);
  selMessage('✅ '+r.assigned+' '+plural(r.assigned,'código nuevo','códigos nuevos')+(r.rejected.length?' · '+r.rejected.length+' no se pudieron guardar':'')+'.',r.rejected.length?'err':'ok');
 }catch(e){selMessage(e.message||String(e),'err');}
 finally{sel.busy=false;decorateSelection();}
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
 const res=C.applyScan(scan.session,raw,items(),Date.now(),source==='photo'?{debounceMs:0}:{});   // dos fotos seguidas de la misma etiqueta cuentan las dos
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
   beep('error');
   if(e.reason==='maximo')showResult('warn',text(e.item.articulo)+': ya están todas','Tienes '+e.max+' en total y ya constan '+e.before+' en el almacén, así que no se puede sumar más. Si has comprado más, sube el máximo en la ficha del artículo.');
   else showResult('warn',text(e.item.articulo)+': no queda stock',e.mode==='restar'?'No se puede restar más: ya está a 0.':'');
   break;
  case 'delta':{
   applyLocal(e.item,e.delta);
   beep(e.low||e.out?'low':'ok');
   const unit=e.unit,sign=e.delta>0?'+':'−';
   const notes=[];
   if(e.capped)notes.push('Máximo '+e.max+': solo se ha sumado '+Math.abs(e.delta));
   else if(e.partial)notes.push('Solo había '+e.before);
   if(e.full&&e.delta>0)notes.push('✔ Completo');
   if(e.out)notes.push('⚠ Sin stock');else if(e.low)notes.push('⚠ Stock bajo (mínimo '+C.num(e.item.minimo)+')');
   showResult(e.delta>0?'sumar':(e.low||e.out?'warn':'restar'),sign+Math.abs(e.delta)+' · '+text(e.item.articulo),'Quedan '+e.after+(e.max>0?' de '+e.max:'')+' '+unit+(notes.length?' · '+notes.join(' · ')+'.':''));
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
  // Lo que confirma Google manda; encima se vuelve a poner lo escaneado mientras tanto (sin pasar del máximo, en el material propio).
  let limited=0;
  for(const row of result.items||[]){
   const item=items().find(i=>String(i.id)===String(row.id));
   if(row.limitado)limited++;
   if(item)item.cantidad=C.applyDelta({...item,cantidad:row.cantidad},C.num(scan.queue[String(row.id)])).after;
  }
  persistItems();refreshListSoon();
  scan.retry=0;scan.failToasted=false;
  setSync((missing.length?'✓ Guardado. '+missing.length+' '+plural(missing.length,'artículo ya no existe','artículos ya no existen')+' y se ha ignorado.':'✓ Stock guardado en Google Sheets.')
   +(limited?' '+limited+' '+plural(limited,'artículo superaba','artículos superaban')+' el máximo y se ha ajustado.':''),limited?'warn':'ok');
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
  if(item)item.cantidad=C.applyDelta(item,delta).after;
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
 if(!result.applied){
  // Material propio que ya está completo: el ＋ 1 no hace nada, y se dice por qué.
  if(result.capped)toast('Ya están todas las unidades','Tienes '+result.max+' «'+text(item.articulo)+'» en total. Si has comprado más, edita el artículo y sube el máximo.');
  return false;
 }
 scheduleFlush();
 return true;
}
/* ---- Cámara ---- */
// Qué ve la página de la cámara: sirve para saber por qué el iPhone no la ofrece (dirección no segura, API ausente…).
function cameraDiagnostic(){
 const n=root.navigator,l=root.location;
 return 'Diagnóstico: '+(l?.protocol||'?')+'//'+(l?.host||'')+' · contexto seguro: '+(root.isSecureContext===false?'no':root.isSecureContext===true?'sí':'?')
  +' · cámara en directo: '+(n?.mediaDevices?.getUserMedia?'sí':'no')+' · '+(root.Capacitor?.isNativePlatform?.()?'app instalada':'navegador');
}
function cameraMessage(message){
 const off=$('cfR35ScanOff');if(!off)return;
 off.hidden=!message;off.textContent=message||'';
 // Sin cámara en directo, hacer una foto a la etiqueta pasa a ser el botón principal y se enseña qué ha impedido abrirla.
 const photo=$('cfR37ScanPhoto');if(photo)photo.classList.toggle('primary',!!message);
 const diag=$('cfR37ScanDiag');if(diag){diag.hidden=!message;diag.textContent=message?cameraDiagnostic():'';}
}
async function startCamera(){
 const video=$('cfR35ScanVideo');
 if(!video)return;
 if(!root.navigator?.mediaDevices?.getUserMedia){
  cameraMessage(root.isSecureContext===false
   ?'La cámara en directo no funciona en una dirección no segura (http). Haz una foto a la etiqueta con el botón de abajo, o escribe el código.'
   :'Este dispositivo no deja usar la cámara en directo aquí. Haz una foto a la etiqueta con el botón de abajo, o escribe el código.');
  return;
 }
 try{
  const libLoading=loadLib();libLoading.catch(()=>{});          // la biblioteca de lectura se carga mientras se espera a la cámara
  scan.stream=await root.navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
  const lib=await libLoading;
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
  cameraMessage(name==='NotAllowedError'||name==='SecurityError'?'La cámara está bloqueada. Permite el acceso a la cámara en los ajustes del dispositivo (en el iPhone: Ajustes › Control Fiscal › Cámara), haz una foto a la etiqueta o escribe el código a mano.'
   :name==='NotFoundError'||name==='OverconstrainedError'?'No se ha encontrado ninguna cámara. Haz una foto a la etiqueta, escribe el código o usa un lector USB.'
   :'No se pudo abrir la cámara: '+(e?.message||e)+'. Puedes hacer una foto a la etiqueta o escribir el código.');
 }
}
/* ---- Foto de la etiqueta (R37): el plan B que funciona en cualquier iPhone, aunque la página no pueda abrir la cámara en directo ---- */
// La foto se lee a varios tamaños, con los dos binarizadores y también girada: una foto de móvil es grande y la etiqueta suele ocupar poco.
async function readPhotoCode(file){
 const lib=await loadLib(),image=await decodeImage(file);
 try{
  let last=0;
  for(const side of [1280,1920,800]){
   const size=C.fitSize(image.width,image.height,side);
   if(size.width===last)continue;last=size.width;
   const canvas=doc().createElement('canvas');canvas.width=size.width;canvas.height=size.height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Este dispositivo no puede preparar la foto.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,size.width,size.height);ctx.drawImage(image.source,0,0,size.width,size.height);
   const data=ctx.getImageData(0,0,size.width,size.height).data,luma=new Uint8ClampedArray(size.width*size.height);
   for(let i=0,j=0;j<luma.length;i+=4,j++)luma[j]=(data[i]*77+data[i+1]*150+data[i+2]*29)>>8;
   for(const global of [false,true]){
    const found=lib.decode(luma,size.width,size.height,{only:OWN_FORMATS,global,rotated:true});
    if(found?.text)return found.text;
    await new Promise(r=>root.setTimeout(r,0));                // deja respirar a la pantalla entre intento e intento
   }
  }
 }finally{image.release();}
 return '';
}
async function scanPhotoFile(file){
 if(!file)return null;
 showResult('info','Leyendo la foto…','');
 try{
  const found=await readPhotoCode(file);
  if(!found){beep('error');showResult('warn','No se ha encontrado ningún código en la foto','Acércate hasta que la etiqueta ocupe buena parte de la foto, con buena luz y bien enfocada, e inténtalo otra vez.');return null;}
  return handleCode(found,'photo');
 }catch(e){beep('error');showResult('warn','No se pudo leer la foto',e?.message||String(e));return null;}
}
function pickScanPhoto(){const input=$('cfR37ScanPhotoInput');if(input){input.value='';input.click();}}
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
 // Abierto desde Inicio nada más arrancar, la lista aún puede estar vacía: se usa la copia guardada en este dispositivo mientras llega la de Google.
 if(!items().length){const cached=store.get('cf_inventory',[]);if(Array.isArray(cached)&&cached.length)root.CFR18ReplaceInventory?.(cached);}
 const loading=!items().length;
 const result=$('cfR35ScanResult');if(result){result.hidden=true;result.innerHTML='';}
 cameraMessage('');setSync(loading?'Cargando el inventario…':'');
 modal.classList.remove('hidden');
 renderScanUi();
 try{scan.audio=scan.audio||new (root.AudioContext||root.webkitAudioContext)();scan.audio.resume?.();}catch(_){/* sin audio */}
 try{if(root.navigator?.wakeLock?.request)scan.wake=await root.navigator.wakeLock.request('screen');}catch(_){scan.wake=null;}
 // Teclado de pantalla solo en ordenadores: en el móvil molestaría a la cámara. Un lector USB escribe en este campo.
 const touch='ontouchstart' in root||(root.navigator?.maxTouchPoints||0)>0;
 if(!touch)$('cfR35ScanManual')?.focus();
 startCamera();
 Promise.resolve(root.loadInventory?.(false)).then(()=>{if(scan.open){if(loading&&!pending())setSync('');renderScanUi();}}).catch(()=>{});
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
  if(t.closest('#cfR36SelToggle')){setSelecting(!sel.on);return;}
  if(t.closest('#cfR36SelAll')){selectAllVisible();return;}
  if(t.closest('#cfR36SelPrint')){printSelection();return;}
  if(t.closest('#cfR36SelFormat')){openLabels([...sel.ids]);return;}
  if(t.closest('#cfR36SelRenew')){renewSelection();return;}
  if(t.closest('#cfR37SelOwn')){setLimits('propio');return;}
  if(t.closest('#cfR37SelCons')){setLimits('consumible');return;}
  const kind=t.closest('#cfR37StockBox [data-cf-kind]');if(kind){setStockKind(kind.dataset.cfKind,true);return;}
  if(t.closest('#cfR37ScanPhoto')){pickScanPhoto();return;}
 });
 // En modo selección, tocar una tarjeta (o el círculo de un tipo) la marca en vez de hacer lo de siempre: va en la fase de captura.
 d.addEventListener('click',event=>{
  if(!sel.on)return;
  const t=event.target;if(!t?.closest||!t.closest('#inventoryList'))return;
  const title=t.closest('.stockCategoryTitle'),card=t.closest('.stockCard');
  if(title){event.preventDefault();event.stopPropagation();toggleGroupOf(title);return;}
  if(card){event.preventDefault();event.stopPropagation();toggleCard(cardId(card));}
 },true);
 d.addEventListener('change',event=>{
  const t=event.target;
  if(t?.id==='cfR35ScanQty')setQty(t.value);
  else if(t?.id==='cfR35ScanOnce')setOnce(t.checked);
  else if(t?.id==='cfR35ScanSound')setSound(t.checked);
  else if(t?.id==='cfR35CodeKind')codeKindChanged();
  else if(t?.id==='invItemCategory'){renderCodeBox();stockCategoryChanged();}            // el prefijo del código nuevo sigue al tipo de material elegido
  else if(t?.id==='cfR37ScanPhotoInput')scanPhotoFile(t.files&&t.files[0]);
  else if(t?.closest?.('#cfR35LabelsModal'))labelsChanged(event);
 });
 d.addEventListener('input',event=>{
  const id=event.target?.id;
  if(id==='cfR35LabSearch')labelsChanged(event);
  else if(id==='cfInventoryNewTypeName')renderCodeBox();         // …y al nombre del tipo nuevo mientras se escribe
  else if(id==='invItemQty'){followQuantity();stockNote();}      // R37: el máximo acompaña a la cantidad hasta que se escribe a mano
  else if(id==='invItemMax'){stockUi.maxTouched=true;stockNote();}
 });
 d.addEventListener('keydown',event=>{
  const t=event.target;
  if(t?.id==='cfR35ScanManual'&&event.key==='Enter'){event.preventDefault();submitManual();return;}
  if(event.key==='Escape'&&sel.on&&$('cfR35LabelsModal')?.classList.contains('hidden')){setSelecting(false);return;}
  // Un lector USB teclea el código aunque no haya ningún campo seleccionado: se recoge en el campo del escáner.
  if(scan.open&&event.key&&event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!/^(INPUT|SELECT|TEXTAREA)$/.test(t?.tagName||'')){$('cfR35ScanManual')?.focus();}
 });
 root.addEventListener?.('online',()=>{ensureLoaded();if(pending())scheduleFlush(500);});
 root.addEventListener?.('pagehide',()=>{ensureLoaded();saveQueue();});
 d.addEventListener('visibilitychange',()=>{if(d.visibilityState==='hidden'){ensureLoaded();saveQueue();}else if(scan.open&&!scan.stream)startCamera();});
 // Al salir de la página del inventario se cancela la selección. Se vigila la propia página: las funciones de navegación de V76 no se tocan.
 const page=$('inventoryPage');
 if(page&&root.MutationObserver)new root.MutationObserver(()=>{if(page.classList.contains('hidden'))resetSelection();}).observe(page,{attributes:true,attributeFilter:['class']});
}
if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init);else init();

/*i18n-en:start*/
// Textos fijos en inglés del inventario, el escáner y las etiquetas (mismo criterio que en cf-r35-features.js).
root.CFi18n?.addTranslations?.({en:{
 'Código de estantería':'Shelf code',
 '🏷 sin código':'🏷 no code',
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
 'No se ha cargado el generador de PDF.':'The PDF generator did not load.',
 // R36: seleccionar material, imprimir sus etiquetas y renovar códigos
 '☑ SELECCIONAR':'☑ SELECT',
 'CANCELAR':'CANCEL',
 'FORMATO':'FORMAT',
 'CÓDIGO NUEVO':'NEW CODE',
 'IMPRIMIR':'PRINT',
 'El de cada artículo':"Each item's own",
 'Seleccionar':'Select',
 'Seleccionar todo el tipo':'Select the whole type',
 'Toca el material que quieras imprimir':'Tap the items you want to print',
 'Toca el material que quieras imprimir.':'Tap the items you want to print.',
 'seleccionado':'selected',
 'seleccionados':'selected',
 'oculto por el filtro':'hidden by the filter',
 'ocultos por el filtro':'hidden by the filter',
 'Creando los códigos nuevos…':'Creating the new codes…',
 'No se han podido crear los códigos. Inténtalo de nuevo cuando haya conexión.':'The codes could not be created. Try again when you are online.',
 'Código nuevo para':'New code for',
 'artículo':'item',
 'artículos':'items',
 'Llevarán las 3 primeras letras de su tipo de material (ALT-, CAB-, TRU-…).':'They will start with the first 3 letters of their material type (ALT-, CAB-, TRU-…).',
 'Las etiquetas ya pegadas con el código antiguo dejarán de funcionar y habrá que imprimirlas otra vez.':'Labels already stuck on with the old code will stop working and will have to be printed again.',
 '¿Continuar?':'Continue?',
 'La cámara en directo no funciona en una dirección no segura (http). Haz una foto a la etiqueta con el botón de abajo, o escribe el código.':'The live camera does not work on an insecure address (http). Take a photo of the label with the button below, or type the code.',
 'Este dispositivo no deja usar la cámara en directo aquí. Haz una foto a la etiqueta con el botón de abajo, o escribe el código.':'This device does not allow the live camera here. Take a photo of the label with the button below, or type the code.',
 'La cámara está bloqueada. Permite el acceso a la cámara en los ajustes del dispositivo (en el iPhone: Ajustes › Control Fiscal › Cámara), haz una foto a la etiqueta o escribe el código a mano.':'The camera is blocked. Allow camera access in the device settings (on iPhone: Settings › Control Fiscal › Camera), take a photo of the label or type the code by hand.',
 'No se ha encontrado ninguna cámara. Haz una foto a la etiqueta, escribe el código o usa un lector USB.':'No camera was found. Take a photo of the label, type the code or use a USB reader.',
 'ESCANEAR':'SCAN',
 'SUMA O RESTA STOCK CON LA CÁMARA':'ADD OR SUBTRACT STOCK WITH THE CAMERA',
 '📸 HACER FOTO A LA ETIQUETA':'📸 TAKE A PHOTO OF THE LABEL',
 'Leyendo la foto…':'Reading the photo…',
 'No se ha encontrado ningún código en la foto':'No code was found in the photo',
 'Acércate hasta que la etiqueta ocupe buena parte de la foto, con buena luz y bien enfocada, e inténtalo otra vez.':'Move closer until the label fills a good part of the photo, with good light and in focus, and try again.',
 'No se pudo leer la foto':'The photo could not be read',
 'Cargando el inventario…':'Loading the inventory…',
 'Guardando…':'Saving…',
 'Tipo de existencias':'Stock type',
 '🔒 MATERIAL PROPIO':'🔒 OWN EQUIPMENT',
 'Siempre tengo las mismas unidades':'I always have the same units',
 '🛒 CONSUMIBLE':'🛒 CONSUMABLE',
 'Puedo comprar más':'I can buy more',
 'Unidades que tengo en total (máximo)':'Total units I own (maximum)',
 'Ej. 4':'e.g. 4',
 'Sin tope: puedes sumar todas las unidades que compres.':'No cap: you can add as many units as you buy.',
 'Escribe cuántas unidades tienes en total.':'Enter how many units you own in total.',
 'Sumar con el escáner o con ＋ 1 nunca pasará de':'Adding with the scanner or with ＋ 1 will never go above',
 'Si compras más, sube este número.':'If you buy more, raise this number.',
 'Indica cuántas unidades tienes en total (el máximo).':'Enter how many units you own in total (the maximum).',
 'Ya están todas las unidades':'All the units are already here',
 'máx.':'max.',
 'fuera':'out',
 'completo':'complete',
 'consumible':'consumable',
 'MATERIAL PROPIO':'OWN EQUIPMENT',
 'CONSUMIBLE':'CONSUMABLE',
 'Material propio para':'Own equipment for',
 'Su máximo será la cantidad que hay ahora en cada uno (o el que ya tenían, si es mayor): sumar con el escáner nunca pasará de ahí.':'The maximum of each will be the quantity there is now (or the one it already had, if higher): adding with the scanner will never go above it.',
 'Si ahora hay material fuera (en un evento), ponle después en su ficha el total que tienes de verdad.':'If some equipment is out right now (at an event), later enter the real total you own in its record.',
 'Consumible para':'Consumable for',
 'No tendrán máximo: podrás sumar todo lo que compres.':'They will have no maximum: you will be able to add everything you buy.'
}});
/*i18n-en:end*/
root.CFR35Inv=Object.freeze({
 displayCode,loadLib,assignCode,carryOver,newUniqueCode,assignMissingCodes,renewCodes,preparePhoto,pickPhoto,onOpenItem,currentItemId,kindForSave,decorateList,afterLoad,
 symbolSvg,buildLabels,buildControlSheet,deliverPdf,openLabels,closeLabels,labelsAll,printLabels,printControlSheet,
 readStock,stockChip,setLimits,stockCategoryChanged,pickScanPhoto,scanPhotoFile,readPhotoCode,cameraDiagnostic,
 setSelecting,resetSelection,printSelection,renewSelection,selection:()=>({on:sel.on,ids:[...sel.ids],busy:sel.busy}),
 openScan,closeScan,handleCode,undoScan,flush,settle,adjust,pendingFor,decodeLuma,
 state:()=>({open:scan.open,session:{...scan.session,log:scan.session.log.map(e=>({...e}))},queue:{...scan.queue},inflight:scan.inflight?{lote:scan.inflight.lote,entries:scan.inflight.entries.map(e=>({...e}))}:null,flushing:scan.flushing,retry:scan.retry,lastShown:scan.lastShown})
});
if(typeof module!=='undefined'&&module.exports)module.exports=root.CFR35Inv;
})(typeof window!=='undefined'?window:globalThis);
