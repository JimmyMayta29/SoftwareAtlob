import assert from 'node:assert/strict';
import { centroPorGasto, centrosDelPadron } from './centroCostoGasto';

assert.equal(centroPorGasto('6391','Mantenimiento de cuenta'), 'ADMINISTRACION');
assert.equal(centroPorGasto('6321','Asesoría legal'), 'ADMINISTRACION');
assert.equal(centroPorGasto('6321','Gestión de empadronamiento'), 'PRODUCCION');
assert.equal(centroPorGasto('6211','Secretaria, comercial'), 'VENTAS');
assert.equal(centroPorGasto('6321','Publicidad y asesoría legal'), 'PENDIENTE');
assert.equal(centroPorGasto('6321','Según contrato'), 'PENDIENTE');
assert.equal(centroPorGasto('4111','Personal de ventas'), null);
const ficha={tipo:'1',doc:'00000001',cargo:'Supervisor de campo',ingreso:'2026-02-11',cese:'2026-04-12'};
assert.equal(centrosDelPadron([ficha],'2026-01').size,0);
assert.equal(centrosDelPadron([ficha],'2026-03').get('01:00000001'),'PRODUCCION');
assert.equal(centrosDelPadron([ficha],'2026-05').size,0);
assert.equal(centrosDelPadron([ficha,{...ficha,cargo:'Gerente general'}],'2026-03').get('01:00000001'),'PENDIENTE');

assert.equal(centroPorGasto('6321','Supervisión de gestión de cobranza en distritos'), 'COBRANZAS');
assert.equal(centroPorGasto('6211','Cobrador, facturas'), 'COBRANZAS');
