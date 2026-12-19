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

test('Las lecturas solo se agrupan antes de ejecutar SQL y se separan por contexto', async () => {
  const { agruparLecturas } = await import('../services/lecturasSimultaneas');
  const anterior = process.env.ATLOB_PILOTO_WEB;
  process.env.ATLOB_PILOTO_WEB = '1';
  try {
    const leer = agruparLecturas<number>(5);
    let liberar!: (valor: number) => void;
    let iniciado!: () => void;
    const comienzo = new Promise<void>(resolver => { iniciado = resolver; });
    const primera = leer('u1/a', () => new Promise<number>(resolver => {
      liberar = resolver;
      iniciado();
    }));
    const simultanea = leer('u1/a', async () => 2);
    assert.equal(primera, simultanea);
    await comienzo;
    const nueva = leer('u1/a', async () => 3);
    const otra = leer('u1/b', async () => 4);
    liberar(1);
    assert.deepEqual(await Promise.all([primera, simultanea, nueva, otra]), [1, 1, 3, 4]);
    await assert.rejects(leer('u1/a', async () => { throw new Error('fallo'); }), /fallo/);
    assert.equal(await leer('u1/a', async () => 5), 5);
  } finally {
    if (anterior === undefined) delete process.env.ATLOB_PILOTO_WEB;
    else process.env.ATLOB_PILOTO_WEB = anterior;
  }
});
