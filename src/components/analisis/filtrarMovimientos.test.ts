import assert from 'node:assert/strict';
const ruta='./filtrarMovimientos';const modulo=await import(ruta).catch(()=>({}));
assert.equal(typeof modulo.filtrarMovimientosAnalisis,'function','Falta filtro por saldo real del documento');
const lista=[{lineaId:'cancelada',saldoPen:900,saldoDocumentoPen:0,codigoCuenta:'1212',denominacionCuenta:'Clientes',docTipo:'01',docNumero:'1',anexoRazonSocial:'Cliente',voucherNumero:'1'},
 {lineaId:'pendiente',saldoPen:0,saldoDocumentoPen:50,codigoCuenta:'1212',denominacionCuenta:'Clientes',docTipo:'01',docNumero:'2',anexoRazonSocial:'Cliente',voucherNumero:'2'},
 {lineaId:'sin-referencia',saldoPen:300,saldoDocumentoPen:null,codigoCuenta:'1212',denominacionCuenta:'Clientes',voucherNumero:'3'}];
assert.deepEqual(modulo.filtrarMovimientosAnalisis(lista,'','PENDIENTES','TODOS').map((m:any)=>m.lineaId),['pendiente']);
assert.deepEqual(modulo.filtrarMovimientosAnalisis(lista,'','SALDADOS','TODOS').map((m:any)=>m.lineaId),['cancelada']);
assert.equal(modulo.filtrarMovimientosAnalisis(lista,'cliente','TODOS','01').length,2);
console.log('Análisis: pendientes y saldados usan el documento, sin confundir saldo acumulado ni partidas sin referencia.');
