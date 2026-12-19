import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import express from 'express';
import { turnoSunat } from '../services/turnoSunat';
import { comprimirLecturas } from '../middlewares/comprimirLecturas';

test('Los conectores respetan el orden y liberan el turno tras fallo o cancelacion', async () => {
  const orden: number[] = [];
  const cancelar = new AbortController();
  let liberar!: () => void;
  const primero = turnoSunat(async () => {
    await new Promise<void>(resolve => { liberar = resolve; });
    orden.push(1);
    throw new Error('fallo');
  });
  const segundo = turnoSunat(async () => orden.push(2), cancelar.signal);
  const tercero = turnoSunat(async () => orden.push(3));
  cancelar.abort();
  await assert.rejects(segundo);
  assert.deepEqual(orden, []);
  liberar();
  await assert.rejects(primero, /fallo/);
  await tercero;
  assert.deepEqual(orden, [1, 3]);
});

test('La compresion conserva los datos y excluye respuestas privadas de autenticacion', async () => {
  const app = express();
  const datos = { filas: '0123456789'.repeat(1000) };
  app.use(comprimirLecturas, (_req, res) => { res.json(datos); });
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const addr = server.address();
    assert(addr && typeof addr !== 'string');
    for (const ruta of ['/empresas/1/libro-diario', '/auth/login']) {
      for (const encoding of ['gzip', 'identity']) {
        const r: Response = await fetch('http://127.0.0.1:' + addr.port + ruta, { headers: { 'Accept-Encoding': encoding } });
        assert.equal(r.headers.get('content-encoding'), ruta.startsWith('/empresas') && encoding === 'gzip' ? 'gzip' : null);
        assert.deepEqual(await r.json(), datos);
      }
    }
  } finally {
    server.close();
  }
});
