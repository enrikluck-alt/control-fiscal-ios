/* Control Fiscal R33 · cálculo fiscal único.
 *
 * Una sola implementación para ingresos independientes, presupuestos, facturas, PDF y
 * la validación que hace cf-google-data.js antes de escribir en Google Sheets.
 * Antes cada módulo repetía sus propias cuentas y podían diferir en céntimos.
 *
 * Reglas:
 *  - Cada línea se redondea a céntimos (cantidad × precio) y la base es la suma de líneas ya redondeadas.
 *  - El descuento (%) se aplica sobre cada grupo de IVA, no al total, para que varios tipos cuadren.
 *  - El IVA se calcula por tipo sobre la base de ese tipo y se suma (como en una factura con varios tipos).
 *  - La retención de IRPF se calcula sobre la base imponible (nunca sobre el IVA) y RESTA del total.
 *  - «total» es siempre lo que paga el cliente: base + IVA − retención.
 *
 * Módulo sin dependencias del DOM: se usa igual en la app y en las pruebas de Node.
 * Las estimaciones trimestrales son orientativas y no sustituyen a un asesor fiscal.
 */
(function(root){'use strict';
const MAX_LINES=70,MAX_VAT=30,MAX_RETENTION=50,MAX_QTY=10000,MAX_AMOUNT=100000000;
const VAT_RATES=Object.freeze([21,10,4,0]);
const RETENTION_RATES=Object.freeze([0,1,2,7,15,19]);
const QUOTE_STATES=Object.freeze(['borrador','enviado','aceptado','rechazado','facturado']);
const QUOTE_STATE_LABELS=Object.freeze({borrador:'Borrador',enviado:'Enviado',aceptado:'Aceptado',rechazado:'Rechazado',facturado:'Facturado',caducado:'Caducado'});
const has=v=>v!==undefined&&v!==null&&String(v).trim()!=='';
const txt=v=>String(v??'').trim();

// Redondeo comercial a céntimos, corrigiendo errores binarios (1,005 → 1,01).
function round2(value){
 const n=Number(value);if(!Number.isFinite(n))return 0;
 const scaled=Number((Math.abs(n)*100).toPrecision(15));
 const result=(n<0?-1:1)*Math.round(scaled)/100;
 return result===0?0:result;
}
function amount(value,label,max=MAX_AMOUNT){
 const n=Number(value);
 if(!Number.isFinite(n)||n<0||n>max)throw Error('Revisa '+label+'.');
 return round2(n);
}
function vatRate(value,label='IVA'){const n=amount(value,label);if(n>MAX_VAT)throw Error('IVA fuera de rango.');return n;}
function retentionRate(value){const n=amount(value,'la retención de IRPF');if(n>MAX_RETENTION)throw Error('Retención de IRPF fuera de rango.');return n;}
const lineTotal=(quantity,price)=>round2((Number(quantity)||0)*(Number(price)||0));

/* compute({lines,labor,laborVat,vat,retention,discount})
 * lines: [{nombre|concepto, cantidad, costeReal?, precioCliente|precio, ivaPorcentaje?}]
 *        ivaPorcentaje vacío/ausente = usa el IVA general.
 * labor: mano de obra a cliente (€) · laborVat: IVA propio de la mano de obra (vacío = general)
 * vat: IVA general (%) · retention: retención de IRPF (%) · discount: descuento (%) */
function compute(input={},options={}){
 const raw=Array.isArray(input.lines)?input.lines:[];
 const maxLines=options.maxLines??MAX_LINES;
 if(raw.length>maxLines)throw Error('Máximo de '+maxLines+' líneas.');
 const general=vatRate(input.vat??0);
 const lines=raw.map(r=>{
  const out={
   nombre:txt(r.nombre??r.concepto).slice(0,160),
   cantidad:amount(r.cantidad,'la cantidad'),
   costeReal:has(r.costeReal)?amount(r.costeReal,'el coste real'):0,
   precioCliente:amount(r.precioCliente??r.precio,'el precio de venta')
  };
  if(has(r.ivaPorcentaje))out.ivaPorcentaje=vatRate(r.ivaPorcentaje);
  return out;
 });
 if(options.requireNames!==false&&lines.some(r=>!r.nombre||r.cantidad<=0||r.cantidad>MAX_QTY))
  throw Error(options.lineMessage||'Cada línea necesita un nombre y una cantidad válida.');
 const labor=amount(input.labor??0,'la mano de obra');
 const laborVat=has(input.laborVat)?vatRate(input.laborVat,'el IVA de la mano de obra'):null;
 const retentionPct=retentionRate(input.retention??0);
 const discountPct=Number(input.discount)||0;
 if(!(discountPct>=0&&discountPct<=100))throw Error('Revisa el descuento.');

 const detail=lines.map(r=>({...r,total:lineTotal(r.cantidad,r.precioCliente),tipoIva:has(r.ivaPorcentaje)?r.ivaPorcentaje:general}));
 const groups=new Map();
 const add=(rate,base)=>{if(base>0||!groups.has(rate))groups.set(rate,round2((groups.get(rate)||0)+base));};
 detail.forEach(r=>add(r.tipoIva,r.total));
 const laborRate=laborVat??general;
 if(labor>0)add(laborRate,labor);
 const saleMaterials=round2(detail.reduce((n,r)=>n+r.total,0));
 const subtotal=round2(saleMaterials+labor);
 const vatGroups=[...groups.entries()].filter(([,b])=>b>0).sort((a,b)=>b[0]-a[0]).map(([tipo,base])=>{
  const discounted=discountPct>0?round2(base*(1-discountPct/100)):base;
  return {tipo,base:discounted,cuota:round2(discounted*tipo/100)};
 });
 const base=round2(vatGroups.reduce((n,g)=>n+g.base,0));
 const iva=round2(vatGroups.reduce((n,g)=>n+g.cuota,0));
 const retention=round2(base*retentionPct/100);
 const totalBruto=round2(base+iva);
 const total=round2(totalBruto-retention);
 const rates=[...new Set(vatGroups.map(g=>g.tipo))];
 return {
  lines,detail,realCost:round2(lines.reduce((n,r)=>n+r.cantidad*r.costeReal,0)),
  saleMaterials,labor,laborVat,subtotal,discountPct,discount:round2(subtotal-base),
  base,vatGroups,iva,vat:rates.length===1?rates[0]:general,generalVat:general,mixedVat:rates.length>1,
  retentionPct,retention,totalBruto,total,totalSale:base,
  hasBreakdown:lines.length>0||labor>0
 };
}

// Forma que se guarda en los registros: solo añade campos cuando se usan funciones nuevas.
function extras(result){
 const out={};
 if(result.mixedVat||result.vatGroups.length>1)out.ivaDesglose=result.vatGroups.map(g=>({tipo:g.tipo,base:g.base,cuota:g.cuota}));
 if(result.retentionPct>0){out.retencionPorcentaje=result.retentionPct;out.retencion=result.retention;}
 if(result.laborVat!==null)out.manoObraIva=result.laborVat;
 return out;
}

// Agrupa cualquier documento (factura, compra, ingreso) por tipo de IVA.
function groupsOf(record){
 const list=Array.isArray(record?.ivaDesglose)?record.ivaDesglose:null;
 if(list&&list.length)return list.map(g=>({tipo:Number(g.tipo)||0,base:round2(g.base),cuota:round2(g.cuota)}));
 const base=round2(record?.base),cuota=round2(record?.iva);
 if(!base&&!cuota)return [];
 return [{tipo:Number(record?.ivaPorcentaje)||0,base,cuota}];
}
function mergeGroups(lists){
 const map=new Map();
 for(const list of lists)for(const g of list){const cur=map.get(g.tipo)||{tipo:g.tipo,base:0,cuota:0};cur.base=round2(cur.base+g.base);cur.cuota=round2(cur.cuota+g.cuota);map.set(g.tipo,cur);}
 return [...map.values()].sort((a,b)=>b.tipo-a.tipo);
}
const sumOf=(items,key)=>round2(items.reduce((n,x)=>n+(Number(x[key])||0),0));

// Ingreso independiente → importes sin IVA para márgenes y resúmenes.
function incomeFigures(record){
 const lines=Array.isArray(record?.materialesDetalle)?record.materialesDetalle:[];
 const labor=Number(record?.manoObra)||0;
 if(lines.length||labor>0){
  try{
   const c=compute({lines,labor,laborVat:record.manoObraIva,vat:record.ivaPorcentaje,retention:record.retencionPorcentaje});
   return {base:c.base,iva:c.iva,retention:c.retention,groups:c.vatGroups,cost:round2(record.material??c.realCost),total:c.total};
  }catch(_){/* datos antiguos o incompletos: se usan los importes guardados */}
 }
 const total=round2(record?.importePrevisto||record?.cobrado);
 return {base:total,iva:0,retention:0,groups:total>0?[{tipo:0,base:total,cuota:0}]:[],cost:round2(record?.material),total};
}
function incomeMargin(record){
 const f=incomeFigures(record),margin=round2(f.base-f.cost);
 return {base:f.base,cost:f.cost,margin,marginPct:f.base>0?round2(margin/f.base*100):0};
}

// Beneficio de un ingreso según lo cobrado: sin IVA (no es tuyo) y sumando la retención de IRPF
// (es un anticipo de tu impuesto, no un coste). Cobrado completo ⇒ coincide con el margen sin IVA.
function profitFrom(figures,collected){
 const paid=Math.max(0,Number(collected)||0),total=Number(figures?.total)||0;
 const ratio=total>0?Math.min(1,paid/total):0;
 return round2(paid-(Number(figures?.iva)||0)*ratio+(Number(figures?.retention)||0)*ratio-(Number(figures?.cost)||0));
}
function incomeProfit(record,collected){return profitFrom(incomeFigures(record),collected);}

/* ---------- Fechas y trimestres ---------- */
function dateParts(value){
 const text=txt(value);const iso=/^(\d{4})-(\d{2})-(\d{2})/.exec(text);
 if(iso)return {y:Number(iso[1]),m:Number(iso[2]),d:Number(iso[3])};
 const parsed=new Date(text);if(!text||Number.isNaN(parsed.getTime()))return null;
 return {y:parsed.getFullYear(),m:parsed.getMonth()+1,d:parsed.getDate()};
}
const quarterOf=value=>{const p=dateParts(value);return p?{year:p.y,quarter:Math.floor((p.m-1)/3)+1}:null;};
function inPeriod(value,year,fromQuarter,toQuarter){
 const q=quarterOf(value);return !!q&&q.year===Number(year)&&q.quarter>=fromQuarter&&q.quarter<=toQuarter;
}
function addDays(dateText,days){
 const p=dateParts(dateText);if(!p)return '';
 const d=new Date(Date.UTC(p.y,p.m-1,p.d+Number(days||0)));
 return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');
}
function quoteDisplayState(quote,today){
 const state=QUOTE_STATES.includes(quote?.estado)?quote.estado:'borrador';
 const until=txt(quote?.validoHasta).slice(0,10);
 if((state==='borrador'||state==='enviado')&&/^\d{4}-\d{2}-\d{2}$/.test(until)&&/^\d{4}-\d{2}-\d{2}$/.test(txt(today))&&until<txt(today))return 'caducado';
 return state;
}

/* ---------- Resumen trimestral orientativo (modelos 303 y 130) ---------- */
function isIssuedInvoice(r){
 if(!r||r.tipo==='Compra')return false;
 if(r.estado==='BORRADOR'||r.tipo==='Borrador')return false;
 return ['Facturado','Facturación'].includes(r.tipo)||r.emitida===true;
}
function quarterReport(input={}){
 const year=Number(input.year),quarter=Number(input.quarter);
 if(!Number.isInteger(year)||year<2000||year>2200||![1,2,3,4].includes(quarter))throw Error('Indica un año y un trimestre válidos.');
 const options=input.options||{};
 const includeIncomes=!!options.includeIncomes;
 const previousPayments=amount(options.previousPayments??0,'los pagos fraccionados anteriores');
 const invoices=(input.invoices||[]).filter(isIssuedInvoice);
 const purchases=(input.purchases||[]).filter(r=>r?.tipo==='Compra');
 const incomes=includeIncomes?(input.incomes||[]).map(r=>({record:r,fig:incomeFigures(r)})):[];
 const pick=(date,from,to)=>inPeriod(date,year,from,to);

 const invQ=invoices.filter(r=>pick(r.fecha,quarter,quarter)),purQ=purchases.filter(r=>pick(r.fecha,quarter,quarter));
 const incQ=incomes.filter(x=>pick(x.record.fecha,quarter,quarter));
 const devengado=mergeGroups([...invQ.map(groupsOf),...incQ.map(x=>x.fig.groups)]);
 const soportado=mergeGroups(purQ.map(groupsOf));
 const devengadoBase=sumOf(devengado,'base'),devengadoCuota=sumOf(devengado,'cuota');
 const soportadoBase=sumOf(soportado,'base'),soportadoCuota=sumOf(soportado,'cuota');
 const ivaResult=round2(devengadoCuota-soportadoCuota);

 const invY=invoices.filter(r=>pick(r.fecha,1,quarter)),purY=purchases.filter(r=>pick(r.fecha,1,quarter));
 const incY=incomes.filter(x=>pick(x.record.fecha,1,quarter));
 const incomeYTD=round2(sumOf(invY,'base')+incY.reduce((n,x)=>n+x.fig.base,0));
 const expenseYTD=round2(sumOf(purY,'base')+incY.reduce((n,x)=>n+x.fig.cost,0));
 const withheldYTD=round2(sumOf(invY,'retencion')+incY.reduce((n,x)=>n+x.fig.retention,0));
 const net=round2(incomeYTD-expenseYTD);
 const gross=net>0?round2(net*0.20):0;
 const irpfResult=round2(gross-withheldYTD-previousPayments);
 return {
  year,quarter,includeIncomes,
  counts:{facturas:invQ.length,compras:purQ.length,ingresos:incQ.length},
  iva:{devengado,soportado,devengadoBase,devengadoCuota,soportadoBase,soportadoCuota,resultado:ivaResult},
  irpf:{ingresosAcumulados:incomeYTD,gastosAcumulados:expenseYTD,rendimientoNeto:net,pagoBruto:gross,
        retenciones:withheldYTD,pagosAnteriores:previousPayments,resultado:irpfResult,
        trimestre:{ingresos:round2(sumOf(invQ,'base')+incQ.reduce((n,x)=>n+x.fig.base,0)),gastos:round2(sumOf(purQ,'base')+incQ.reduce((n,x)=>n+x.fig.cost,0))}}
 };
}

root.CFFiscalCalc=Object.freeze({
 VAT_RATES,RETENTION_RATES,QUOTE_STATES,QUOTE_STATE_LABELS,MAX_LINES,
 round2,lineTotal,compute,extras,groupsOf,mergeGroups,incomeFigures,incomeMargin,profitFrom,incomeProfit,
 dateParts,quarterOf,inPeriod,addDays,quoteDisplayState,isIssuedInvoice,quarterReport
});
if(typeof module!=='undefined'&&module.exports)module.exports=root.CFFiscalCalc;
})(typeof window!=='undefined'?window:globalThis);
