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
  const publica = {fecha:'2026-12-10', origen:'SUNAT', moneda:'USD', compra:3.4, venta:3.41};
  globalThis.fetch = async (url, opciones) => {
    assert.equal(String(url), 'https://api.apis.net.pe/v1/tipo-cambio-sunat?fecha=2026-12-10');
    assert.equal(new Headers(opciones?.headers).has('Authorization'), false);
    return Response.json(publica);
  };
  assert.equal((await consultarTipoCambio('2026-12-10', 'SUNAT')).venta, 3.41);
  publica.fecha = '2026-12-09';
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SUNAT'), /RESPUESTA_INVALIDA/);
  process.env.TIPO_CAMBIO_API_TOKEN = 'credencial-tc-prueba';
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SUNAT'), /CREDENCIAL/);
  globalThis.fetch = async () => { throw new Error('credencial-tc-prueba'); };
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SUNAT'), (err: Error) => !err.message.includes('credencial-tc-prueba') && /NO_DISPONIBLE/.test(err.message));
  delete process.env.TIPO_CAMBIO_API_TOKEN;
  let oficial: any = { config: { series: [
    { name: 'Tipo de cambio - TC Sistema bancario SBS (S/ por US$) - Compra' },
    { name: 'Tipo de cambio - TC Sistema bancario SBS (S/ por US$) - Venta' },
  ] }, periods: [{ name: '10.Dic.26', values: ['3.501', '3.512'] }] };
  globalThis.fetch = async (url, input) => { urlEmitida=String(url);options=input;return Response.json(oficial); };
  assert.deepEqual(await consultarTipoCambio('2026-12-10', 'SBS'), { fecha:'2026-12-10',compra:3.501,venta:3.512,fuente:'SBS' });
  assert.equal(urlEmitida, 'https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04639PD-PD04640PD/json/2026-12-10/2026-12-10/esp');
  assert.equal(new Headers(options?.headers).get('Authorization'), null, 'La fuente oficial nunca recibe tokens de otros servicios');
  globalThis.fetch = async () => new Response(JSON.stringify(oficial) + '<br /><font><table class="xdebug-error xe-notice">Notice del servidor</table></font>');
  assert.equal((await consultarTipoCambio('2026-12-10', 'SBS')).venta, 3.512, 'Una advertencia HTML posterior no cambia la cotización JSON validada');
  globalThis.fetch = async () => new Response('<html>Request Rejected</html>');
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SBS'), /RESPUESTA_INVALIDA/);
  globalThis.fetch = async () => new Response(JSON.stringify(oficial) + '{"otro":true}');
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SBS'), /RESPUESTA_INVALIDA/);
  globalThis.fetch = async () => Response.json(oficial);
  oficial = { ...oficial, periods: [{ name:'02.Set.24', values:['3.753','3.768'] }] };
  assert.deepEqual(await consultarTipoCambio('2024-09-02', 'SBS'), { fecha:'2024-09-02', compra:3.753, venta:3.768, fuente:'SBS' }, 'La fuente oficial usa Set para septiembre');
  oficial = { ...oficial, periods: [{ name:'10.Dic.26', values:['3.501','3.512'] }] };
  const valido = oficial;
  oficial = { ...valido, periods: [{ name:'09.Dic.26',values:['3.1','3.2'] }] };
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SBS'), /RESPUESTA_INVALIDA/);
  oficial = { ...valido, periods: [{ name:'10.Dic.26',values:['n.d.','n.d.'] }] };
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SBS'), /NO_ENCONTRADO/);
  oficial = { ...valido, config: { series: [...valido.config.series].reverse() } };
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SBS'), /RESPUESTA_INVALIDA/);
  oficial = { ...valido, periods: [{ name:'10.Dic.26',values:[true,'3.2'] }] };
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SBS'), /RESPUESTA_INVALIDA/);
  oficial = { ...valido, periods: [] };
  await assert.rejects(consultarTipoCambio('2026-12-10', 'SBS'), /NO_ENCONTRADO/);
  console.log('TC: contrato, credencial separada, fechas, valores y persistencia estricta verificados.');
} finally {
  db.isPostgresConnected = conectadoOriginal; db.query = queryOriginal; globalThis.fetch = fetchOriginal;
  delete process.env.TIPO_CAMBIO_API_TOKEN; delete process.env.APISPERU_TOKEN;
}
