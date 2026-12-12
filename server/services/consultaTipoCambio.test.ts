import assert from 'node:assert/strict';
process.env.NODE_ENV = 'development';
process.env.DATABASE_URL = '';
process.env.DOTENV_CONFIG_PATH = '';
const { tipoCambioService } = await import('./tipoCambioService');
const { db } = await import('../config/database');
const conectadoOriginal = db.isPostgresConnected;
const queryOriginal = db.query;
const fetchOriginal = globalThis.fetch;
try {
  db.isPostgresConnected = () => false;
  await assert.rejects(tipoCambioService.obtenerPorFecha('2026-09-01'), /DATABASE_NO_DISPONIBLE/, 'Sin PostgreSQL no se entregan tasas de demostración');
  await assert.rejects(tipoCambioService.guardar({ fecha: '2026-12-10', compra: 3.5, venta: 3.6 }), /DATABASE_NO_DISPONIBLE/);
  db.isPostgresConnected = () => true;
  db.query = async () => { throw new Error('FALLO_LECTURA_TC'); };
  await assert.rejects(tipoCambioService.obtenerPorFecha('2026-12-10'), /FALLO_LECTURA_TC/);
  await assert.rejects(tipoCambioService.obtenerVigente('2026-12-10'), /FALLO_LECTURA_TC/);
  await assert.rejects(tipoCambioService.listar(), /FALLO_LECTURA_TC/);
  await assert.rejects(tipoCambioService.guardar({ fecha: '2026-12-10', compra: 3.5, venta: 3.6 }), /FALLO_LECTURA_TC/);
  await assert.rejects(tipoCambioService.guardar({ fecha: '2026-02-31', compra: 3.5, venta: 3.6 }), /FECHA_INVALIDA/);
  await assert.rejects(tipoCambioService.guardar({ fecha: '2026-12-10', compra: Infinity, venta: 3.6 }), /COMPRA_INVALIDO/);
  const { consultarTipoCambio } = await import('./consultaTipoCambio');
  process.env.TIPO_CAMBIO_API_TOKEN = 'credencial-tc-prueba';
  let datos: any = { success: true, date: '2026-12-10', source: 'SUNAT', rates: { USD: { buy: '3.501', sell: '3.512' } } };
  let urlEmitida = '';
  let options: RequestInit | undefined;
  globalThis.fetch = async (url, input) => { urlEmitida = String(url); options = input; return Response.json(datos); };
  const resultado = await consultarTipoCambio('2026-12-10', 'SUNAT');
  assert.deepEqual(resultado, { fecha: '2026-12-10', fuente: 'SUNAT', compra: 3.501, venta: 3.512 });
  assert.equal(urlEmitida, 'https://tipocambio.apisperu.com/api/v1/sunat?date=2026-12-10');
  assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer credencial-tc-prueba');
  assert.equal(options?.redirect, 'error');
  for (const otro of [
    { ...datos, date: '2026-12-09' }, { ...datos, source: 'SBS' }, { ...datos, success: false },
    { ...datos, rates: { USD: { buy: 'NaN', sell: '3.5' } } },
    { ...datos, rates: { USD: { buy: true, sell: '3.5' } } },
    { ...datos, rates: { EUR: { buy: '3.4', sell: '3.5' } } },
  ]) { const original = datos; datos = otro; await assert.rejects(consultarTipoCambio('2026-12-10', 'SUNAT'), /RESPUESTA_INVALIDA/); datos = original; }
  await assert.rejects(consultarTipoCambio('2026-02-31', 'SUNAT'), /FECHA_INVALIDA/);
  await assert.rejects(consultarTipoCambio('2026-12-10', 'MANUAL' as any), /FUENTE_INVALIDA/);
  delete process.env.TIPO_CAMBIO_API_TOKEN;
  process.env.APISPERU_TOKEN = 'no-reutilizar-token-ruc';
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SUNAT'), /NO_CONFIGURADA/);
  process.env.TIPO_CAMBIO_API_TOKEN = 'credencial-tc-prueba';
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SUNAT'), /CREDENCIAL/);
  globalThis.fetch = async () => { throw new Error('credencial-tc-prueba'); };
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SUNAT'), (err: Error) => !err.message.includes('credencial-tc-prueba') && /NO_DISPONIBLE/.test(err.message));
  console.log('TC: contrato, credencial separada, fechas, valores y persistencia estricta verificados.');
} finally {
  db.isPostgresConnected = conectadoOriginal; db.query = queryOriginal; globalThis.fetch = fetchOriginal;
  delete process.env.TIPO_CAMBIO_API_TOKEN; delete process.env.APISPERU_TOKEN;
}
