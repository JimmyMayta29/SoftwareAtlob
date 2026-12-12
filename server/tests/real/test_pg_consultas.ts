import assert from 'node:assert/strict';
import { randomUUID, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { Pool } from 'pg';
const conexion = process.env.TEST_DATABASE_URL || parse(readFileSync('.env')).TEST_DATABASE_URL;
assert(conexion, 'TEST_DATABASE_URL_REQUERIDA');
const destino = new URL(conexion);
assert(['localhost', '127.0.0.1', '[::1]'].includes(destino.hostname));
assert.equal(destino.pathname, '/atlob_test'); assert.equal(destino.username, 'contabilidad_app');
process.env.NODE_ENV = 'test'; process.env.DATABASE_URL = ''; process.env.DOTENV_CONFIG_PATH = '';
process.env.APISPERU_TOKEN = 'credencial-fixture-pg';
const { db, setPostgresPool, conContextoEmpresa } = await import('../../config/database');
const { empresaRepository } = await import('../../repositories/empresaRepository');
const { SunatConsultaRucService } = await import('../../services/sunatConsultaRucService');
const { tipoCambioService } = await import('../../services/tipoCambioService');
const pool = new Pool({ connectionString: conexion, connectionTimeoutMillis: 5000 });
const cliente = await pool.connect();
const originalFetch = globalThis.fetch;
try {
  const identidad = (await cliente.query('SELECT current_database() AS base, current_user AS rol, version() AS version')).rows[0];
  assert.equal(identidad.base, 'atlob_test'); assert.equal(identidad.rol, 'contabilidad_app'); assert.match(identidad.version, /^PostgreSQL /);
  await cliente.query('BEGIN');
  const puntos: string[] = [];
  setPostgresPool({ query: cliente.query.bind(cliente), connect: async () => ({
    query: async (sql: string, params?: unknown[]) => {
      if (sql === 'BEGIN') { const punto = `consulta_${puntos.length}`; await cliente.query(`SAVEPOINT ${punto}`); puntos.push(punto); }
      else if (sql === 'COMMIT' || sql === 'ROLLBACK') { const punto = puntos.pop(); if (sql === 'ROLLBACK') await cliente.query(`ROLLBACK TO SAVEPOINT ${punto}`); await cliente.query(`RELEASE SAVEPOINT ${punto}`); }
      else return cliente.query(sql, params);
    }, release() {},
  }) } as any);
  const usuarioId = randomUUID(), tenantId = randomUUID();
  await cliente.query("INSERT INTO tenants(id,nombre) VALUES ($1,'Prueba consultas')", [tenantId]);
  await cliente.query("INSERT INTO usuarios_estudio(id,email,password_hash,nombre,rol_global) VALUES ($1,$2,'fixture','Prueba consultas','ADMINISTRADOR')", [usuarioId, `${usuarioId}@example.invalid`]);
  const crearEmpresa = () => empresaRepository.crear({ tenantId, usuarioId, codigoEmpresa: randomUUID().slice(0, 8), ruc: `20${String(randomInt(1000000000)).padStart(9, '0')}`,
    razonSocial: 'Empresa de prueba consultas', regimenTributario: 'REGIMEN_GENERAL', domicilioFiscal: 'Prueba', monedaPrincipal: 'PEN', ejercicio: 2026, metodoInventario: 'PERIODICO' });
  const empresaA = await crearEmpresa(), empresaB = await crearEmpresa();
  let razonSocial = 'TERCERO CONSULTADO EN PRUEBA';
  let estado: string | undefined = 'ACTIVO', condicion: string | undefined = 'HABIDO';
  globalThis.fetch = async () => Response.json({ ruc: '20131312955', razonSocial, estado, condicion, direccion: 'DOMICILIO PRUEBA' });
  const consultar = (empresa: typeof empresaA, rol: 'CLIENTE' | 'PROVEEDOR', forzar: boolean, guardar: boolean) => conContextoEmpresa(empresa.id, usuarioId,
    () => SunatConsultaRucService.consultarRuc(empresa.id, '20131312955', rol, forzar, guardar));
  const contar = (empresa: typeof empresaA) => conContextoEmpresa(empresa.id, usuarioId, async () => Number((await db.query('SELECT count(*) AS total FROM anexos WHERE empresa_id=$1', [empresa.id])).rows[0].total));
  assert.equal((await consultar(empresaA, 'CLIENTE', true, false)).anexoId, undefined);
  assert.equal(await contar(empresaA), 0);
  const guardado = await consultar(empresaA, 'CLIENTE', true, true);
  assert.ok(guardado.anexoId); assert.equal(await contar(empresaA), 1);
  assert.equal((await consultar(empresaA, 'PROVEEDOR', false, true)).anexoId, guardado.anexoId);
  await conContextoEmpresa(empresaA.id, usuarioId, async () => {
    const fila = (await db.query('SELECT tipo_entidad FROM anexos WHERE id=$1 AND empresa_id=$2', [guardado.anexoId, empresaA.id])).rows[0];
    assert.equal(fila.tipo_entidad, 'AMBOS');
  });
  razonSocial = 'RESPUESTA PARA OTRA EMPRESA';
  assert.equal((await consultar(empresaB, 'CLIENTE', false, false)).razonSocial, 'RESPUESTA PARA OTRA EMPRESA');
  assert.equal(await contar(empresaB), 0); assert.equal(await contar(empresaA), 1);
  estado = undefined; condicion = undefined;
  const desconocido = await consultar(empresaA, 'CLIENTE', true, true);
  assert.equal(desconocido.estado, 'DESCONOCIDO');
  assert.equal((await consultar(empresaA, 'CLIENTE', false, false)).condicion, 'DESCONOCIDO');
  const tc = await tipoCambioService.guardar({ fecha: '1986-11-29', compra: 3.4012, venta: 3.4156, fuente: 'SUNAT' });
  assert.ok(tc.id); assert.equal((await tipoCambioService.obtenerPorFecha('1986-11-29'))?.venta, 3.4156);
  await cliente.query('SET CONSTRAINTS ALL IMMEDIATE');
  console.log('PostgreSQL real: consulta sin escrituras, roles de anexo, aislamiento, estados desconocidos y TC persistente verificados.');
} finally {
  globalThis.fetch = originalFetch;
  await cliente.query('ROLLBACK'); cliente.release(); setPostgresPool(null, false); await pool.end();
  delete process.env.APISPERU_TOKEN;
  console.log('Fixtures revertidos mediante ROLLBACK.');
}
