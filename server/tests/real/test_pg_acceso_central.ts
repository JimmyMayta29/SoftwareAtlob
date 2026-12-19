import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'dotenv';
import { Pool } from 'pg';

test('Control central comprueba licencia, puesto, titular y estado en cada solicitud', async t => {
  const url = process.env.TEST_DATABASE_URL || parse(readFileSync('.env')).TEST_DATABASE_URL;
  assert(url && /^\/atlob_test(?:_[a-z0-9]+)*$/.test(new URL(url).pathname));
  assert(['127.0.0.1', 'localhost'].includes(new URL(url).hostname));
  const temporal = mkdtempSync(join(tmpdir(), 'atlob-acceso-'));
  const env = { ...process.env };
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = url;
    process.env.ATLOB_PILOTO_WEB = '1';
    delete process.env.ATLOB_DESKTOP;
    const { emitirLicencia } = await import('../../services/licenciaFirmada');
    const { db } = await import('../../config/database');
    const { leerAccesoCentral } = await import('../../services/sesionLicencia');
    const instalacion = randomUUID(), usuario = randomUUID(), otro = randomUUID();
    const puesto = { numero: 4, id: randomUUID() };
    const claves = generateKeyPairSync('ed25519');
    process.env.LICENCIA_ARCHIVO = join(temporal, 'prueba.lic');
    process.env.LICENCIA_CLAVE_PUBLICA = join(temporal, 'prueba.pem');
    writeFileSync(process.env.LICENCIA_CLAVE_PUBLICA, claves.publicKey.export({ type: 'spki', format: 'pem' }));
    writeFileSync(process.env.LICENCIA_ARCHIVO, emitirLicencia({
      instalacion, modalidad: 'CENTRAL', plan: 'DEMO', maxUsuarios: 4
    }, claves.privateKey));
    const client = await pool.connect();
    try {
      await client.query(`CREATE TEMP TABLE licencia (id uuid, sesiones jsonb, creada_en timestamptz,
        tipo text, max_usuarios int, vigente_hasta timestamptz);
        CREATE TEMP TABLE usuarios_estudio (id uuid, email text, nombre text,
          rol_global text, is_active boolean, mfa_activado boolean)`);
      const sesion = { usuario, id: puesto.id };
      await client.query("INSERT INTO pg_temp.licencia VALUES ($1,$2,now(),'EVALUACION',8,null)",
        [instalacion, { 4: sesion, 5: sesion }]);
      await client.query('INSERT INTO pg_temp.usuarios_estudio(id,is_active) VALUES ($1,true),($2,true)', [usuario,otro]);
      t.mock.method(db, 'isPostgresConnected', () => true);
      const consultas = t.mock.method(db, 'queryControl', client.query.bind(client));
      const [acceso] = await Promise.all([
        leerAccesoCentral(puesto, usuario),
        assert.rejects(leerAccesoCentral({ ...puesto, id: randomUUID() }, usuario), /SESION_REEMPLAZADA/)
      ]);
      assert.equal(consultas.mock.callCount(), 1);
      assert.equal(acceso?.activos, 2);
      assert.equal(acceso?.licencia.maxUsuarios, 4);
      assert.equal(acceso?.usuario.id, usuario);
      await assert.rejects(leerAccesoCentral(puesto, otro), /SESION_REEMPLAZADA/);
      await assert.rejects(leerAccesoCentral({ ...puesto, numero: 5 }, usuario), /NUMERO_INVALIDO/);
      await client.query('UPDATE pg_temp.usuarios_estudio SET is_active=false WHERE id=$1', [usuario]);
      await assert.rejects(leerAccesoCentral(puesto, usuario), /SESION_REEMPLAZADA/);
      await client.query('UPDATE pg_temp.usuarios_estudio SET is_active=true');
      await client.query('UPDATE pg_temp.licencia SET sesiones=$1', [{ 4: { usuario, id: randomUUID() } }]);
      await assert.rejects(leerAccesoCentral(puesto, usuario), /SESION_REEMPLAZADA/);
    } finally {
      client.release(true);
    }
  } finally {
    await pool.end();
    for (const clave of ['NODE_ENV', 'DATABASE_URL', 'ATLOB_PILOTO_WEB', 'ATLOB_DESKTOP', 'LICENCIA_ARCHIVO', 'LICENCIA_CLAVE_PUBLICA']) {
      if (env[clave] === undefined) delete process.env[clave];
      else process.env[clave] = env[clave];
    }
    rmSync(temporal, { recursive: true, force: true });
  }
});
