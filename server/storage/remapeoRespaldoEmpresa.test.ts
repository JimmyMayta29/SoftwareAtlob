import assert from 'node:assert/strict';
import { test } from 'node:test';
import { remapearRespaldoEmpresa } from './remapeoRespaldoEmpresa';

const origen = 'a0000000-0000-4000-8000-000000000001';
const cuenta = 'a0000000-0000-4000-8000-000000000002';
const asiento = 'a0000000-0000-4000-8000-000000000003';
const extorno = 'a0000000-0000-4000-8000-000000000004';
const linea = 'a0000000-0000-4000-8000-000000000005';
const compra = 'a0000000-0000-4000-8000-000000000006';
const periodo = 'a0000000-0000-4000-8000-000000000007';
const destino = {
  empresaId: 'b0000000-0000-4000-8000-000000000001',
  tenantId: 'b0000000-0000-4000-8000-000000000002',
  usuarioId: 'b0000000-0000-4000-8000-000000000003',
  empresaOrigenId: origen,
};

test('remapea claves, autorreferencias y vínculos entre cuentas, asientos y marcas', () => {
  const filas = new Map<string, Record<string, any>[]>([
    ['plan_cuentas', [{ id: cuenta, empresa_id: origen, codigo: '10411' }]],
    ['asientos', [
      { id: asiento, empresa_id: origen, asiento_extorno_id: extorno, origen_id: 'F001-000123', cuo: '0000010' },
      { id: extorno, empresa_id: origen, origen_id: asiento },
    ]],
    ['asiento_detalle', [{ id: linea, empresa_id: origen, asiento_id: asiento, cuenta_id: cuenta, debe: '123.45' }]],
    ['marcas_analisis_cuenta', [{ id: 'marca', empresa_id: origen, asiento_id: asiento, linea_id: linea }]],
  ]);
  const resto = remapearRespaldoEmpresa(filas, destino);
  const [nuevo, nuevoExtorno] = resto.get('asientos')!;
  const [detalle] = resto.get('asiento_detalle')!;
  const [marca] = resto.get('marcas_analisis_cuenta')!;
  assert.notEqual(nuevo.id, asiento);
  assert.notEqual(nuevoExtorno.id, extorno);
  assert.equal(nuevo.empresa_id, destino.empresaId);
  assert.equal(nuevo.asiento_extorno_id, nuevoExtorno.id);
  assert.equal(nuevo.origen_id, 'F001-000123');
  assert.equal(nuevo.cuo, '0000010');
  assert.equal(nuevoExtorno.origen_id, nuevo.id);
  assert.equal(detalle.asiento_id, nuevo.id);
  assert.equal(detalle.cuenta_id, resto.get('plan_cuentas')![0].id);
  assert.equal(detalle.debe, '123.45');
  assert.equal(marca.asiento_id, nuevo.id);
  assert.equal(marca.linea_id, detalle.id);
  assert.equal(filas.get('asiento_detalle')![0].id, linea);
});

test('remapea referencias de comprobantes y consolidación, y conserva evidencia histórica', () => {
  const datosAuditoria = { id: compra, empresa_id: origen };
  const filas = new Map<string, Record<string, any>[]>([
    ['periodos', [{ id: periodo, empresa_id: origen }]],
    ['comprobantes_compra', [{ id: compra, empresa_id: origen, periodo_id: periodo, serie: 'F001' }]],
    ['detracciones', [{ id: 'detraccion', empresa_id: origen, tipo_operacion: 'COMPRA', comprobante_id: compra }]],
    ['consolidaciones_mensuales', [{ id: 'consolidacion', empresa_id: origen, periodo_id: periodo, clave_consolidacion: `CONS-${origen}-${periodo}`, resumen: { asientos: [asiento] } }]],
    ['asientos', [{ id: asiento, empresa_id: origen, origen: 'CONSOLIDACION', origen_id: `CONS-${origen}-${periodo}` }]],
    ['auditoria', [{ id: 'evento', empresa_id: origen, tenant_id: origen, usuario_id: origen, registro_id: compra, datos_nuevos: datosAuditoria }]],
    ['auditoria_log', [{ id: 'evento-cadena', empresa_id: origen, registro_id: compra, hash_actual: 'a'.repeat(64) }]],
  ]);
  const resto = remapearRespaldoEmpresa(filas, destino);
  const nuevoPeriodo = resto.get('periodos')![0].id;
  const consolidacion = resto.get('consolidaciones_mensuales')![0];
  assert.equal(resto.get('detracciones')![0].comprobante_id, resto.get('comprobantes_compra')![0].id);
  assert.equal(consolidacion.periodo_id, nuevoPeriodo);
  assert.equal(consolidacion.clave_consolidacion, `CONS-${destino.empresaId}-${nuevoPeriodo}`);
  assert.equal(resto.get('asientos')![0].origen_id, consolidacion.clave_consolidacion);
  assert.deepEqual(consolidacion.resumen.asientos, [resto.get('asientos')![0].id]);
  assert.equal(resto.get('auditoria')![0].tenant_id, destino.tenantId);
  assert.equal(resto.get('auditoria')![0].usuario_id, null);
  assert.equal(resto.get('auditoria')![0].registro_id, compra);
  assert.deepEqual(resto.get('auditoria')![0].datos_nuevos, datosAuditoria);
  assert.deepEqual(resto.get('auditoria_log'), []);
  assert.equal(filas.get('auditoria_log')![0].hash_actual, 'a'.repeat(64));
});

test('rechaza una referencia obligatoria fuera de la empresa', () => {
  const filas = new Map([['detracciones', [{ id: 'detraccion', empresa_id: origen, tipo_operacion: 'COMPRA', comprobante_id: compra }]]]);
  assert.throws(() => remapearRespaldoEmpresa(filas, destino), /BACKUP_REFERENCIA_INVALIDA/);
});

test('mantiene independientes los identificadores repetidos en tablas distintas', () => {
  const filas = new Map<string, Record<string, any>[]>([
    ['plan_cuentas', [{ id: cuenta, empresa_id: origen }]],
    ['asientos', [{ id: cuenta, empresa_id: origen }]],
    ['asiento_detalle', [{ id: linea, empresa_id: origen, cuenta_id: cuenta, asiento_id: cuenta }]],
  ]);
  const resto = remapearRespaldoEmpresa(filas, destino);
  const detalle = resto.get('asiento_detalle')![0];
  assert.equal(detalle.asiento_id, resto.get('asientos')![0].id);
  assert.equal(detalle.cuenta_id, resto.get('plan_cuentas')![0].id);
  assert.notEqual(detalle.asiento_id, detalle.cuenta_id);
});
