import assert from 'node:assert/strict';
const ruta='../../src/components/cartera/analisisCartera';
const funciones=await import(ruta).catch(()=>({}));
assert.equal(typeof funciones.filtrarCartera,'function','Falta análisis de cartera con filtros combinados');
const documentos=[
 {id:'parcial',anexoId:'A',anexoRuc:'201',anexoNombre:'Cliente A',serie:'F001',numero:'1',moneda:'PEN',fechaEmision:'2026-08-01',fechaVencimiento:'2026-08-31',importeOriginal:100,saldo:19.3},
 {id:'nuevo',anexoId:'A',anexoRuc:'201',anexoNombre:'Cliente A',serie:'F001',numero:'2',moneda:'PEN',fechaEmision:'2026-09-01',fechaVencimiento:'2026-10-01',importeOriginal:22,saldo:22},
 {id:'pagado',anexoId:'B',anexoRuc:'202',anexoNombre:'Cliente B',serie:'F002',numero:'1',moneda:'PEN',fechaEmision:'2026-07-01',fechaVencimiento:'2026-07-31',importeOriginal:99,saldo:0},
 {id:'usd',anexoId:'B',anexoRuc:'202',anexoNombre:'Cliente B',serie:'F002',numero:'2',moneda:'USD',fechaEmision:'2026-09-01',fechaVencimiento:'2026-09-30',importeOriginal:5,saldo:5}
];
const filtro={moneda:'PEN',estado:'PENDIENTES',busqueda:'',anexoId:'',desde:'',hasta:'',vencimiento:'TODOS',orden:'VENCIMIENTO',fechaReferencia:'2026-09-15'};
assert.deepEqual(funciones.filtrarCartera(documentos,{...filtro,estado:'PARCIALES'}).map((d:any)=>d.id),['parcial']);
assert.deepEqual(funciones.filtrarCartera(documentos,{...filtro,vencimiento:'VENCIDOS'}).map((d:any)=>d.id),['parcial']);
assert.deepEqual(funciones.filtrarCartera(documentos,{...filtro,desde:'2026-09-01',hasta:'2026-09-30',anexoId:'A'}).map((d:any)=>d.id),['nuevo']);
assert.deepEqual(funciones.filtrarCartera(documentos,{...filtro,estado:'CANCELADOS'}).map((d:any)=>d.id),['pagado']);
const resumen=funciones.resumirCartera(funciones.filtrarCartera(documentos,filtro),'2026-09-15');assert.equal(resumen.saldo,41.3);assert.equal(resumen.vencido,19.3);
console.log('Cartera: filtros combinados, moneda, cancelados, parciales y vencimientos con totales coherentes.');
