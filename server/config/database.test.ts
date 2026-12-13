import assert from 'node:assert/strict';
import { AsyncResource } from 'node:async_hooks';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
const { conContextoEmpresa, establecerContextoEmpresa, establecerContextoUsuario, db, setPostgresPool } = await import('./database');
const consultas: Array<{ sql: string; parametros: string[] }> = [];
const client = { query: async (sql: string, parametros: string[]) => { consultas.push({ sql, parametros }); } } as any;

await conContextoEmpresa('empresa-a', 'usuario-a', () => establecerContextoEmpresa(client, 'empresa-a'));
assert.equal(consultas.length, 1);
assert.deepEqual(consultas[0].parametros, ['empresa-a', 'usuario-a']);
for (const nombre of ['app.current_empresa_id', 'app.empresa_id', 'app.current_user_id', 'app.usuario_id']) {
  assert.ok(consultas[0].sql.includes(`set_config('${nombre}'`));
}
assert.equal((consultas[0].sql.match(/, true\)/g) || []).length, 4);
assert.ok(!consultas[0].sql.includes('usuario-a') && !consultas[0].sql.includes('empresa-a'));

await assert.rejects(conContextoEmpresa('empresa-a', 'usuario-a', () => establecerContextoEmpresa(client, 'empresa-b')), /CONTEXTO_EMPRESA_INCOMPATIBLE/);
await assert.rejects(conContextoEmpresa('empresa-a', 'usuario-a', () => establecerContextoEmpresa(client, 'empresa-a', 'usuario-b')), /CONTEXTO_EMPRESA_INCOMPATIBLE/);
assert.equal(consultas.length, 1, 'Un contexto ajeno se rechaza antes de consultar PostgreSQL');

await establecerContextoEmpresa(client, 'empresa-b', 'usuario-b');
assert.deepEqual(consultas[1].parametros, ['empresa-b', 'usuario-b']);
await establecerContextoEmpresa(client, 'empresa-c');
assert.deepEqual(consultas[2].parametros, ['empresa-c']);
assert.ok(consultas[2].sql.includes("set_config('app.usuario_id', '', true)"));
await establecerContextoUsuario(client, 'usuario-b');
assert.ok(consultas[3].sql.includes("set_config('app.empresa_id', '', true)"));
assert.ok(consultas[3].sql.includes("set_config('app.current_empresa_id', '', true)"));

const eventos: Array<[number, string]> = [];
let conexiones = 0;
setPostgresPool({
  connect: async () => {
    const id = ++conexiones;
    return {
      query: async (sql: string) => { eventos.push([id, sql]); return { rows: [{ id }] }; },
      release: () => eventos.push([id, 'release']),
    };
  },
});
try {
  let consultaDiferida!: () => ReturnType<typeof db.query>;
  await conContextoEmpresa('empresa-a', 'usuario-a', () => db.withTenantAndEmpresa('usuario-a', 'empresa-a', async () => {
    assert.equal((await db.query('SELECT validacion')).rows[0].id, 1);
    assert.equal((await db.query('SELECT catalogo')).rows[0].id, 1);
    await assert.rejects(async () => conContextoEmpresa('empresa-b', 'usuario-a', () => db.query('SELECT ajeno')), /CONTEXTO_EMPRESA_INCOMPATIBLE/);
    await db.withTenantAndEmpresa('usuario-a', 'empresa-a', async otro => {
      await otro.query('SELECT transaccion_compartida');
    });
    assert.equal((await db.query('SELECT finalizar')).rows[0].id, 1);
    consultaDiferida = AsyncResource.bind(() => db.query('SELECT despues_del_commit'));
  }, { reutilizarConsultas: true }));
  await assert.rejects(consultaDiferida(), /TRANSACCION_FINALIZADA/);
  assert.equal(conexiones, 1);
  assert.equal(eventos.filter(([, sql]) => sql === 'COMMIT').length, 1);
  assert.equal(eventos.some(([, sql]) => sql === 'SELECT ajeno'), false);
  await assert.rejects(db.withTenantAndEmpresa('usuario-a', 'empresa-a', async () => {
    await db.query('SELECT fallido');
    throw new Error('FALLO_PRUEBA');
  }, { reutilizarConsultas: true }), /FALLO_PRUEBA/);
  assert.deepEqual(eventos.slice(-3), [[2, 'SELECT fallido'], [2, 'ROLLBACK'], [2, 'release']]);
  await assert.rejects(db.withTenantAndEmpresa('usuario-a','empresa-a',async()=>{
    try{await db.withTenantAndEmpresa('usuario-a','empresa-a',async()=>{await db.query('SELECT hijo');throw new Error('FALLO_HIJO');});}catch{}
    await db.query('SELECT padre');
  },{reutilizarConsultas:true}),/FALLO_HIJO/);
  assert.equal(eventos.filter(([id,sql])=>id===3&&sql==='COMMIT').length,0);
  assert.equal(eventos.filter(([id,sql])=>id===3&&sql==='ROLLBACK').length,1);
} finally { setPostgresPool(null); }
console.log('Contexto SQL: empresa y actor parametrizados, locales a la transacción y sin cruces.');
