import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { Pool } from 'pg';

test('El programador selecciona solo el respaldo vencido mas antiguo y respeta la exclusion', async t => {
  const url = process.env.TEST_DATABASE_URL || parse(readFileSync('.env')).TEST_DATABASE_URL;
  assert(url && /^\/atlob_test(?:_[a-z0-9]+)*$/.test(new URL(url).pathname));
  assert(['127.0.0.1', 'localhost'].includes(new URL(url).hostname));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = url;
  const { db } = await import('../../config/database');
  const { ejecutarRespaldosProgramados } = await import('../../services/respaldoProgramadoService');
  const { authJwtService } = await import('../../services/authJwtService');
  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  const segundo = await pool.connect();
  const anterior = process.env.ATLOB_PILOTO_WEB;
  try {
    await client.query(`CREATE TEMP TABLE respaldo_programacion (
      empresa_id text, usuario_id text, proxima timestamptz, reintentar_desde timestamptz,
      ultima_ejecucion timestamptz, ultimo_resultado text
    )`);
    await client.query(`INSERT INTO pg_temp.respaldo_programacion VALUES
      ('a', 'uno', now()-interval '9 minutes'), ('b', 'dos', now()-interval '6 minutes'),
      ('c', 'tres', now()+interval '1 hour')`);
    process.env.ATLOB_PILOTO_WEB = '1';
    t.mock.method(db, 'isPostgresConnected', () => true);
    t.mock.method(db, 'getControlClient', async () => ({
      query: client.query.bind(client), release() {}
    }));
    // La denegacion evita construir un archivo y permite verificar el reintento.
    t.mock.method(authJwtService, 'obtenerMembresias', async () => []);
    const resultados = async () => (await client.query(
      'SELECT empresa_id FROM pg_temp.respaldo_programacion WHERE ultimo_resultado IS NOT NULL ORDER BY empresa_id'
    )).rows.map(r => r.empresa_id);
    await segundo.query('SELECT pg_advisory_lock(868139413)');
    await ejecutarRespaldosProgramados();
    assert.deepEqual(await resultados(), []);
    await segundo.query('SELECT pg_advisory_unlock(868139413)');
    await ejecutarRespaldosProgramados();
    assert.deepEqual(await resultados(), ['a']);
    await ejecutarRespaldosProgramados();
    assert.deepEqual(await resultados(), ['a', 'b']);
  } finally {
    if (anterior === undefined) delete process.env.ATLOB_PILOTO_WEB;
    else process.env.ATLOB_PILOTO_WEB = anterior;
    client.release(true);
    segundo.release(true);
    await pool.end();
  }
});
