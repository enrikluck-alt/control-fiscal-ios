'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const FC=require('../www/cf-fiscal-calc.js');

const line=(nombre,cantidad,precioCliente,extra={})=>({nombre,cantidad,precioCliente,...extra});

test('R33 redondeo comercial a céntimos sin errores binarios',()=>{
 assert.equal(FC.round2(1.005),1.01);assert.equal(FC.round2(-1.005),-1.01);
 assert.equal(FC.round2(0.1+0.2),0.3);assert.equal(FC.round2('abc'),0);assert.equal(FC.round2(-0.001),0);
 assert.equal(FC.lineTotal(3,0.335),1.01);
});

test('R33 caso base: 2 × 30 € + mano de obra 50 € con IVA 21 % = 133,10 € y coste interno 24 €',()=>{
 const c=FC.compute({lines:[line('Artículo',2,30,{costeReal:12})],labor:50,vat:21});
 assert.equal(c.base,110);assert.equal(c.iva,23.1);assert.equal(c.total,133.1);assert.equal(c.realCost,24);
 assert.equal(c.saleMaterials,60);assert.equal(c.retention,0);assert.equal(c.mixedVat,false);assert.equal(c.vat,21);
});

test('R33 cada línea se redondea a céntimos y la base es exactamente la suma de líneas redondeadas',()=>{
 // 1,5 × 0,33 = 0,495: cada línea impresa vale 0,50 €, y 7 líneas suman 3,50 € (no 3,47 €).
 const lines=Array.from({length:7},(_,i)=>line('L'+i,1.5,0.33));
 const c=FC.compute({lines,vat:21});
 const cents=c.detail.reduce((n,r)=>n+Math.round(r.total*100),0);
 assert.equal(c.detail[0].total,0.5);assert.equal(c.base,3.5);assert.equal(Math.round(c.base*100),cents);
 // Con 70 líneas la base nunca se desvía de la suma que ve el cliente.
 const many=FC.compute({lines:Array.from({length:70},(_,i)=>line('L'+i,1.5,0.33))});
 assert.equal(Math.round(many.base*100),many.detail.reduce((n,r)=>n+Math.round(r.total*100),0));
 assert.equal(many.base,35);
 // Los precios y cantidades se guardan a céntimos, igual que en la R32.
 assert.equal(FC.compute({lines:[line('A',1,0.335)]}).detail[0].precioCliente,0.34);
});

test('R33 IVA mixto con IVA propio de la mano de obra y retención del 15 %',()=>{
 const c=FC.compute({lines:[line('A',1,100,{ivaPorcentaje:21}),line('B',2,20,{ivaPorcentaje:10})],labor:40,laborVat:10,vat:21,retention:15});
 assert.deepEqual(c.vatGroups.map(g=>[g.tipo,g.base,g.cuota]),[[21,100,21],[10,80,8]]);
 assert.equal(c.base,180);assert.equal(c.iva,29);assert.equal(c.retention,27);assert.equal(c.totalBruto,209);assert.equal(c.total,182);
 assert.equal(c.mixedVat,true);assert.equal(c.generalVat,21);
});

test('R33 una línea sin IVA propio usa el general y una con 0 % sigue siendo 0 %',()=>{
 const c=FC.compute({lines:[line('A',1,100),line('B',1,50,{ivaPorcentaje:0})],vat:21});
 assert.deepEqual(c.vatGroups.map(g=>[g.tipo,g.base,g.cuota]),[[21,100,21],[0,50,0]]);
 assert.equal(c.total,171);
});

test('R33 el descuento se aplica por grupo de IVA y la retención se calcula sobre la base descontada',()=>{
 const single=FC.compute({lines:[line('A',1,100)],vat:21,discount:10});
 assert.equal(single.base,90);assert.equal(single.iva,18.9);assert.equal(single.total,108.9);assert.equal(single.discount,10);
 const mixed=FC.compute({lines:[line('A',1,100,{ivaPorcentaje:21}),line('B',1,80,{ivaPorcentaje:10})],vat:21,discount:10,retention:7});
 assert.deepEqual(mixed.vatGroups.map(g=>[g.tipo,g.base,g.cuota]),[[21,90,18.9],[10,72,7.2]]);
 assert.equal(mixed.base,162);assert.equal(mixed.iva,26.1);assert.equal(mixed.retention,11.34);assert.equal(mixed.total,176.76);
});

test('R33 la retención nunca se calcula sobre el IVA',()=>{
 const c=FC.compute({lines:[line('A',1,1000)],vat:21,retention:15});
 assert.equal(c.retention,150);assert.equal(c.total,1060);assert.equal(c.totalBruto,1210);
});

test('R33 errores claros y límites',()=>{
 assert.throws(()=>FC.compute({lines:[line('A',1,1)],vat:31}),/IVA fuera de rango/);
 assert.throws(()=>FC.compute({lines:[line('A',1,1)],vat:21,retention:51}),/Retención de IRPF fuera de rango/);
 assert.throws(()=>FC.compute({lines:[line('',1,1)],vat:21}),/nombre y una cantidad válida/);
 assert.throws(()=>FC.compute({lines:[line('A',0,1)],vat:21}),/nombre y una cantidad válida/);
 assert.throws(()=>FC.compute({lines:[line('A',1,-1)],vat:21}),/precio de venta/);
 assert.throws(()=>FC.compute({lines:[line('A',1,1)],vat:21,discount:101}),/descuento/);
 assert.throws(()=>FC.compute({lines:Array.from({length:71},(_,i)=>line('L'+i,1,1))}),/Máximo de 70 líneas/);
 assert.doesNotThrow(()=>FC.compute({lines:[line('',0,5)]},{requireNames:false}));
});

test('R33 extras solo añade campos cuando se usan funciones nuevas',()=>{
 assert.deepEqual(FC.extras(FC.compute({lines:[line('A',1,100)],vat:21})),{});
 const mixed=FC.extras(FC.compute({lines:[line('A',1,100,{ivaPorcentaje:21}),line('B',1,50,{ivaPorcentaje:10})],vat:21}));
 assert.deepEqual(mixed.ivaDesglose,[{tipo:21,base:100,cuota:21},{tipo:10,base:50,cuota:5}]);
 const withRetention=FC.extras(FC.compute({lines:[line('A',1,100)],vat:21,retention:15,labor:0,laborVat:10}));
 assert.equal(withRetention.retencionPorcentaje,15);assert.equal(withRetention.retencion,15);assert.equal(withRetention.manoObraIva,10);
});

test('R33 registros antiguos: grupos de IVA, fusión y margen sin IVA',()=>{
 assert.deepEqual(FC.groupsOf({base:100,iva:21,ivaPorcentaje:21}),[{tipo:21,base:100,cuota:21}]);
 assert.deepEqual(FC.groupsOf({}),[]);
 assert.deepEqual(FC.groupsOf({ivaDesglose:[{tipo:'10',base:'50',cuota:'5'}]}),[{tipo:10,base:50,cuota:5}]);
 assert.deepEqual(FC.mergeGroups([[{tipo:21,base:100,cuota:21}],[{tipo:21,base:50,cuota:10.5},{tipo:10,base:20,cuota:2}]]),[{tipo:21,base:150,cuota:31.5},{tipo:10,base:20,cuota:2}]);
 const legacy={importePrevisto:150,material:50,cobrado:20};
 const figures=FC.incomeFigures(legacy);assert.equal(figures.base,150);assert.equal(figures.iva,0);assert.equal(figures.cost,50);
 const income={materialesDetalle:[line('Artículo',2,30,{costeReal:12})],manoObra:50,ivaPorcentaje:21,material:24,importePrevisto:133.1};
 const margin=FC.incomeMargin(income);assert.equal(margin.base,110);assert.equal(margin.cost,24);assert.equal(margin.margin,86);assert.equal(margin.marginPct,78.18);
});

test('R33 beneficio: no cuenta el IVA cobrado y suma la retención como anticipo de IRPF',()=>{
 const income={materialesDetalle:[line('Artículo',2,30,{costeReal:12})],manoObra:50,ivaPorcentaje:21,material:24,importePrevisto:133.1};
 assert.equal(FC.incomeProfit(income,133.1),86);
 assert.equal(FC.incomeProfit(income,66.55),31);
 assert.equal(FC.incomeProfit(income,0),-24);
 const withRetention={materialesDetalle:[line('Servicio',1,100)],ivaPorcentaje:21,retencionPorcentaje:15,material:0,importePrevisto:106};
 assert.equal(FC.incomeProfit(withRetention,106),100);
 assert.equal(FC.profitFrom({iva:21,retention:15,cost:0,total:106},106),100);
});

test('R33 estado visible de un presupuesto: caduca solo si sigue abierto',()=>{
 assert.equal(FC.quoteDisplayState({estado:'borrador',validoHasta:'2026-12-01'},'2026-12-15'),'caducado');
 assert.equal(FC.quoteDisplayState({estado:'enviado',validoHasta:'2026-12-14'},'2026-12-15'),'caducado');
 assert.equal(FC.quoteDisplayState({estado:'enviado',validoHasta:'2026-12-15'},'2026-12-15'),'enviado');
 for(const state of ['aceptado','rechazado','facturado'])assert.equal(FC.quoteDisplayState({estado:state,validoHasta:'2020-01-01'},'2026-12-15'),state);
 assert.equal(FC.quoteDisplayState({estado:'raro'},'2026-12-15'),'borrador');
 assert.equal(FC.quoteDisplayState({estado:'enviado',validoHasta:'sin fecha'},'2026-12-15'),'enviado');
});

test('R33 fechas: sumar días y trimestres',()=>{
 assert.equal(FC.addDays('2026-12-15',30),'2027-01-14');assert.equal(FC.addDays('2028-02-28',1),'2028-02-29');
 assert.equal(FC.addDays('2026-01-31',1),'2026-02-01');assert.equal(FC.addDays('nada',1),'');
 assert.deepEqual({...FC.quarterOf('2026-03-31')},{year:2026,quarter:1});assert.deepEqual({...FC.quarterOf('2026-04-01T10:00:00Z')},{year:2026,quarter:2});
 assert.deepEqual({...FC.quarterOf('2026-12-31')},{year:2026,quarter:4});assert.equal(FC.quarterOf(''),null);assert.equal(FC.quarterOf('no es fecha'),null);
 assert.equal(FC.inPeriod('2026-05-01',2026,1,2),true);assert.equal(FC.inPeriod('2026-07-01',2026,1,2),false);assert.equal(FC.inPeriod('2025-05-01',2026,1,4),false);
});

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
const income={materialesDetalle:[line('Artículo',2,30,{costeReal:12})],manoObra:50,ivaPorcentaje:21,material:24,importePrevisto:133.1,fecha:'2026-04-10'};

test('R33 resumen trimestral: IVA del trimestre e IRPF acumulado, sin borradores ni otros años',()=>{
 const r=FC.quarterReport({year:2026,quarter:2,invoices,purchases,incomes:[income],options:{previousPayments:30}});
 assert.deepEqual(r.counts,{facturas:2,compras:1,ingresos:0});
 assert.deepEqual(r.iva.devengado,[{tipo:21,base:200,cuota:42},{tipo:10,base:500,cuota:50}]);
 assert.equal(r.iva.devengadoBase,700);assert.equal(r.iva.devengadoCuota,92);
 assert.deepEqual(r.iva.soportado,[{tipo:10,base:100,cuota:10}]);assert.equal(r.iva.resultado,82);
 assert.equal(r.irpf.ingresosAcumulados,1700);assert.equal(r.irpf.gastosAcumulados,400);assert.equal(r.irpf.rendimientoNeto,1300);
 assert.equal(r.irpf.pagoBruto,260);assert.equal(r.irpf.retenciones,75);assert.equal(r.irpf.pagosAnteriores,30);assert.equal(r.irpf.resultado,155);
 assert.deepEqual({...r.irpf.trimestre},{ingresos:700,gastos:100});
});

test('R33 resumen trimestral: los ingresos independientes solo entran si se piden',()=>{
 const r=FC.quarterReport({year:2026,quarter:2,invoices,purchases,incomes:[income],options:{previousPayments:30,includeIncomes:true}});
 assert.equal(r.counts.ingresos,1);
 assert.deepEqual(r.iva.devengado,[{tipo:21,base:310,cuota:65.1},{tipo:10,base:500,cuota:50}]);assert.equal(r.iva.resultado,105.1);
 assert.equal(r.irpf.ingresosAcumulados,1810);assert.equal(r.irpf.gastosAcumulados,424);assert.equal(r.irpf.rendimientoNeto,1386);
 assert.equal(r.irpf.pagoBruto,277.2);assert.equal(r.irpf.resultado,172.2);
});

test('R33 resumen trimestral: el primer trimestre solo usa el primer trimestre y un rendimiento negativo no genera pago',()=>{
 const q1=FC.quarterReport({year:2026,quarter:1,invoices,purchases});
 assert.equal(q1.iva.devengadoCuota,210);assert.equal(q1.iva.soportadoCuota,63);assert.equal(q1.iva.resultado,147);
 assert.equal(q1.irpf.ingresosAcumulados,1000);assert.equal(q1.irpf.gastosAcumulados,300);assert.equal(q1.irpf.pagoBruto,140);
 const loss=FC.quarterReport({year:2026,quarter:1,invoices:[],purchases});
 assert.equal(loss.irpf.rendimientoNeto,-300);assert.equal(loss.irpf.pagoBruto,0);assert.equal(loss.irpf.resultado,0);
 // Retención (75 €) mayor que el 20 % del rendimiento neto (200 € → 40 €): resultado negativo, no hay pago.
 const withheld=FC.quarterReport({year:2026,quarter:2,invoices:[invoices[1]],purchases:[purchases[0]]});
 assert.equal(withheld.irpf.rendimientoNeto,200);assert.equal(withheld.irpf.pagoBruto,40);assert.equal(withheld.irpf.resultado,-35);
});

test('R33 resumen trimestral: entradas inválidas se rechazan y los datos raros no rompen el cálculo',()=>{
 assert.throws(()=>FC.quarterReport({year:2026,quarter:5}),/año y un trimestre válidos/);
 assert.throws(()=>FC.quarterReport({year:'x',quarter:1}),/año y un trimestre válidos/);
 assert.throws(()=>FC.quarterReport({year:2026,quarter:1,options:{previousPayments:-5}}),/pagos fraccionados anteriores/);
 const odd=FC.quarterReport({year:2026,quarter:1,invoices:[null,{tipo:'Facturación',fecha:'basura',base:'x',iva:undefined}],purchases:[undefined,{tipo:'Compra'}]});
 assert.equal(odd.iva.resultado,0);assert.equal(odd.irpf.resultado,0);
});

test('R33 isIssuedInvoice distingue emitidas, antiguas, borradores y compras',()=>{
 assert.equal(FC.isIssuedInvoice({tipo:'Facturación',emitida:true}),true);
 assert.equal(FC.isIssuedInvoice({tipo:'Facturado'}),true);
 assert.equal(FC.isIssuedInvoice({tipo:'Facturación'}),true);
 assert.equal(FC.isIssuedInvoice({tipo:'Borrador'}),false);
 assert.equal(FC.isIssuedInvoice({tipo:'Facturación',estado:'BORRADOR'}),false);
 assert.equal(FC.isIssuedInvoice({tipo:'Compra'}),false);assert.equal(FC.isIssuedInvoice(null),false);
});
