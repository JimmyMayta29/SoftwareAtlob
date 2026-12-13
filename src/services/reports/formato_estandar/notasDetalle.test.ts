import assert from 'node:assert/strict';
const {agruparDetalleNotas}=await import('./notasDetalle');
const base={codigoCuenta:'1212',nombreCuenta:'Facturas por cobrar',anexoDocumento:'20991213010',anexoNombre:'Cliente de prueba',fecha:'2026-09-01',importeAnterior:0};
const grupos=agruparDetalleNotas([{...base,documento:'01-F001-1',importeActual:118},{...base,documento:'01-F001-2',importeActual:222},{...base,codigoCuenta:'1213',nombreCuenta:'Cobranza',documento:'01-F001-3',importeActual:15.3}]);
assert.deepEqual(grupos.map(g=>[g.codigo,g.actual,g.anterior]),[['1212',340,0],['1213',15.3,0]]);
assert.equal(grupos[0].terceros.length,1);assert.equal(grupos[0].terceros[0].actual,340);assert.equal(grupos[0].terceros[0].documentos.length,2);
assert.equal(grupos.reduce((s,g)=>s+g.actual,0),355.3,'Los niveles de presentación no deben duplicar importes');
console.log('Notas: una cuenta principal con subcuentas, terceros y documentos conserva los importes.');
