import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer, request } from 'node:http';
import express from 'express';
import { configuracionServidorAdministrado, protegerServidorAdministrado, esWeb } from '../services/accesoWeb';

const origen = 'https://erp.example.test';
const config = { NODE_ENV: 'production', HOST: '127.0.0.1', ATLOB_PILOTO_WEB: '1', ATLOB_SERVIDOR_ADMINISTRADO: '1', WEB_ORIGEN: origen };
test('El servicio administrado requiere configuración explícita y origen HTTPS exacto', () => {
  assert.equal(configuracionServidorAdministrado({}), undefined);
  assert.equal(configuracionServidorAdministrado(config), origen);
  for (const cambio of [{ WEB_ORIGEN: 'http://erp.example.test' }, { WEB_ORIGEN: origen + '/' },
    { WEB_ORIGEN: origen + '/ruta' }, { WEB_ORIGEN: 'https://usuario:clave@erp.example.test' },
    { HOST: '0.0.0.0' }, { HOST: '::' }, { NODE_ENV: 'development' }, { ATLOB_PILOTO_WEB: '0' }])
    assert.throws(() => configuracionServidorAdministrado({ ...config, ...cambio }), /CONFIGURACION_INVALIDA/);
});
test('La configuración administrada conserva el perfil central y selecciona el transporte correcto', () => {
  const anteriores = [process.env.ATLOB_PILOTO_WEB, process.env.ATLOB_SERVIDOR_ADMINISTRADO];
  try {
    process.env.ATLOB_PILOTO_WEB = '1'; process.env.ATLOB_SERVIDOR_ADMINISTRADO = '1';
    assert.equal(esWeb(), false);
    process.env.ATLOB_SERVIDOR_ADMINISTRADO = '0'; assert.equal(esWeb(), true);
  } finally {
    for (const [i, nombre] of ['ATLOB_PILOTO_WEB', 'ATLOB_SERVIDOR_ADMINISTRADO'].entries()) {
      if (anteriores[i] === undefined) delete process.env[nombre]; else process.env[nombre] = anteriores[i];
    }
  }
});
test('La entrada administrada rechaza una conexión que no sea local', () => {
  let estado = 0, siguiente = false;
  const req = { socket: { remoteAddress: '192.0.2.8' }, headers: { host: 'erp.example.test' }, method: 'GET', path: '/' };
  protegerServidorAdministrado(origen)(req as never, { sendStatus: (n: number) => { estado = n; } } as never, () => { siguiente = true; });
  assert.equal(estado, 403); assert.equal(siguiente, false);
});
test('Entrada HTTP local real: origen, host, cabeceras y conservación del control de sesión', async () => {
  const app = express();
  app.use(protegerServidorAdministrado(origen));
  app.get('/api/health', (_req, res) => res.json({ estado: 'UP' }));
  app.all('/api/datos', (req, res) => {
    if (req.headers.authorization !== 'Bearer sesion-de-prueba') return void res.sendStatus(401);
    res.json({ ip: req.headers['x-forwarded-for'] || null, cf: req.headers['cf-connecting-ip'] || null });
  });
  const servidor = createServer(app);
  await new Promise<void>(r => servidor.listen(0, '127.0.0.1', r));
  try {
    const direccion = servidor.address(); assert(direccion && typeof direccion !== 'string');
    const enviar = (ruta: string, headers: Record<string, string> = {}, method = 'GET') => new Promise<{ estado: number; cuerpo: string; cache?: string }>((ok, fail) => {
      const req = request({ hostname: '127.0.0.1', port: direccion.port, path: ruta, method, headers: { host: 'erp.example.test', ...headers } }, res => {
        let cuerpo = ''; res.on('data', b => { cuerpo += b; });
        res.on('end', () => ok({ estado: res.statusCode!, cuerpo, cache: res.headers['cache-control'] }));
      }); req.on('error', fail); req.end();
    });
    assert.equal((await enviar('/api/datos')).estado, 401);
    const sesion = { authorization: 'Bearer sesion-de-prueba', origin: origen };
    assert.equal((await enviar('/api/datos', sesion, 'POST')).estado, 200);
    const rechazadas: Record<string, string>[] = [{ host: 'otro.example.test' }, { origin: 'https://otro.example.test' }, { origin: 'null' }];
    for (const headers of rechazadas)
      assert.equal((await enviar('/api/datos', { ...sesion, ...headers }, 'POST')).estado, 403);
    assert.equal((await enviar('/api/health', { host: '127.0.0.1:' + direccion.port })).estado, 200);
    assert.equal((await enviar('/api/datos', { ...sesion, host: '127.0.0.1:' + direccion.port })).estado, 403);
    const limpia = await enviar('/api/datos', { ...sesion, 'x-forwarded-for': '203.0.113.7', 'cf-connecting-ip': 'invalida' });
    assert.equal(limpia.cache, 'private, no-store'); assert.deepEqual(JSON.parse(limpia.cuerpo), { ip: null, cf: null });
    const valida = await enviar('/api/datos', { ...sesion, 'x-forwarded-for': '203.0.113.7', 'cf-connecting-ip': '192.0.2.4' });
    assert.deepEqual(JSON.parse(valida.cuerpo), { ip: '192.0.2.4', cf: null });
  } finally { await new Promise<void>(r => servidor.close(() => r())); }
});
