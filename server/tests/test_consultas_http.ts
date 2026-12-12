import assert from 'node:assert/strict';
import express from 'express';
process.env.NODE_ENV = 'test'; process.env.DATABASE_URL = ''; process.env.DOTENV_CONFIG_PATH = '';
process.env.APISPERU_TOKEN = 'credencial-consulta-http-prueba';
const { operacionesRoutes } = await import('../routes/operacionesRoutes');
const { empresaRoutes } = await import('../routes/empresaRoutes');
const { USUARIOS_EMPRESA_MEMORIA } = await import('../services/authJwtService');
USUARIOS_EMPRESA_MEMORIA.push(...['ADMINISTRADOR', 'AUDITOR_REVISOR'].map(rol => ({
  id: rol, usuarioId: rol, empresaId: 'empresa-consulta', rolEnEmpresa: rol as any, estado: 'ACTIVO' as const, createdAt: new Date().toISOString(),
})));
const app = express(); app.use(express.json());
app.use((req, _res, next) => {
  const rol = req.headers['x-usuario-prueba'];
  if (rol === 'ADMINISTRADOR' || rol === 'AUDITOR_REVISOR') req.user = { id: rol, email: 'prueba@example.invalid', rolGlobal: rol };
  next();
});
app.use('/api/empresas', empresaRoutes); app.use('/api', operacionesRoutes);
const server = app.listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${(server.address() as any).port}`;
const originalFetch = globalThis.fetch;
let consultasExternas = 0;
globalThis.fetch = async (url, opciones) => {
  if (String(url).startsWith('https://dniruc.apisperu.com/')) { consultasExternas++; return Response.json({ ruc: '20131312955', razonSocial: 'ENTIDAD PRUEBA', estado: 'ACTIVO', condicion: 'HABIDO' }); }
  return originalFetch(url, opciones);
};
const ruta = '/api/empresas/empresa-consulta/sunat/consulta-ruc/20131312955?forzar=true';
const solicitar = (ruta: string, rol?: string, method = 'GET') => fetch(base + ruta, { method, headers: rol ? { 'x-usuario-prueba': rol } : {} });
try {
  assert.equal((await solicitar(ruta)).status, 401);
  assert.equal((await solicitar(ruta.replace('empresa-consulta', 'empresa-ajena'), 'ADMINISTRADOR')).status, 403);
  const ficha = await solicitar(ruta, 'AUDITOR_REVISOR');
  assert.equal(ficha.status, 200);
  assert.equal((await ficha.json()).data.anexoId, undefined, 'El GET informativo no escribe anexos');
  const antes = consultasExternas;
  assert.equal((await solicitar(ruta, 'AUDITOR_REVISOR', 'POST')).status, 403);
  assert.equal(consultasExternas, antes, 'Una consulta sin permisos de escritura no consume el proveedor ni guarda');
  const noPersistente = await solicitar(ruta, 'ADMINISTRADOR', 'POST');
  assert.equal(noPersistente.status, 400);
  assert.match((await noPersistente.json()).error, /DATABASE_NO_DISPONIBLE/);
  const rutaAlta = '/api/empresas/consulta-ruc/20131312955';
  assert.equal((await solicitar(rutaAlta)).status, 401);
  assert.equal((await solicitar(rutaAlta, 'AUDITOR_REVISOR')).status, 403);
  const alta = await solicitar(rutaAlta, 'ADMINISTRADOR');
  assert.equal(alta.status, 200);
  assert.equal((await alta.json()).data.razonSocial, 'ENTIDAD PRUEBA');
  const guardarAnexo = (razonSocial: string, tipoEntidad: string, direccion = 'DOMICILIO ANTERIOR') => fetch(base + '/api/empresas/empresa-consulta/anexos', {
    method: 'POST', headers: { 'x-usuario-prueba': 'ADMINISTRADOR', 'Content-Type': 'application/json' },
    body: JSON.stringify({ tipoDocumento: '6', numeroDocumento: '20131312955', razonSocial, tipoEntidad, direccion, estadoSunat: 'DESCONOCIDO', condicionSunat: 'DESCONOCIDO' }),
  });
  const inicial = await (await guardarAnexo('NOMBRE INICIAL', 'CLIENTE')).json();
  const revisado = await (await guardarAnexo('NOMBRE REVISADO', 'PROVEEDOR')).json();
  assert.equal(revisado.data.id, inicial.data.id);
  assert.equal(revisado.data.razonSocial, 'NOMBRE REVISADO', 'Guardar persiste la edición explícita del formulario');
  assert.equal(revisado.data.tipoEntidad, 'AMBOS');
  const sinDireccion = await (await guardarAnexo('NOMBRE REVISADO', 'PROVEEDOR', '')).json();
  assert.equal(sinDireccion.data.direccion, '', 'Guardar permite borrar una dirección opcional de forma explícita');
  console.log('HTTP consultas: sesión, membresía, permisos de alta y lectura sin escrituras verificados.');
} finally {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  delete process.env.APISPERU_TOKEN;
}
