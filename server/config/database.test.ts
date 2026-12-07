import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
const { conContextoEmpresa, establecerContextoEmpresa } = await import('./database');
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
assert.ok(!consultas[2].sql.includes('app.usuario_id'));
console.log('Contexto SQL: empresa y actor parametrizados, locales a la transacción y sin cruces.');
