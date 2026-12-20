import assert from 'node:assert/strict';
import { apiClient } from './client';
import { tipoCambioApi, consultarIndicador } from './tipoCambioApi';
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
const original = apiClient.defaults.adapter;
const cotizacion = { fecha: '2026-12-10', compra: 3.501, venta: 3.512, fuente: 'SUNAT' };
let consultaEmitida: any;
try {
  apiClient.defaults.adapter = async config => {
    consultaEmitida = config;
    return { status: 200, statusText: 'OK', headers: {}, config,
      data: { success: true, data: config.url === '/tipo-cambio' && !config.params?.fecha && config.method === 'get' ? [cotizacion] : cotizacion } };
  };
  assert.deepEqual(await tipoCambioApi.obtenerPorFecha('2026-12-10'), cotizacion, 'El cliente lee el sobre real de respuesta del servidor');
  assert.deepEqual(await tipoCambioApi.obtenerVigente('2026-12-10'), cotizacion);
  assert.deepEqual(await tipoCambioApi.listar(), [cotizacion]);
  assert.deepEqual(await tipoCambioApi.guardar(cotizacion as any), cotizacion);
  assert.deepEqual(await tipoCambioApi.consultar('2026-12-10', 'SUNAT'), cotizacion);
  assert.equal(consultaEmitida.url, '/tipo-cambio/consultar');
  assert.deepEqual(consultaEmitida.params, { fecha: '2026-12-10', fuente: 'SUNAT' });
  assert.equal(consultaEmitida.method, 'get', 'Consultar no implica guardar');
  const actual = { ...cotizacion, fuente: 'SUNAT' as const };
  assert.deepEqual(await consultarIndicador(actual.fecha, async () => assert.fail('No repetir consulta del día')), actual);
  const siguiente = { ...actual, fecha: '2026-12-11' };
  assert.deepEqual(await consultarIndicador(siguiente.fecha, async () => siguiente), siguiente);
  await assert.rejects(consultarIndicador(siguiente.fecha, async () => actual), /RESPUESTA_INVALIDA/);
  await assert.rejects(consultarIndicador(siguiente.fecha, async () => { throw Error('CONSULTA_TC_CUOTA'); }), /CUOTA/);
  assert.deepEqual(await consultarIndicador(siguiente.fecha, async () => { throw Error('CONSULTA_TC_NO_ENCONTRADO'); }), actual);
  apiClient.defaults.adapter = async config => ({
    status: 200, statusText: 'OK', headers: {}, config,
    data: { success: true, data: config.url === '/tipo-cambio/vigente' ? null : siguiente },
  });
  assert.deepEqual(await consultarIndicador(siguiente.fecha), siguiente);
  console.log('Cliente TC: contrato HTTP y consulta informativa verificados.');
} finally { apiClient.defaults.adapter = original; }
