import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import express from 'express';
import jwt from 'jsonwebtoken';
import { apiRoutes } from '../routes';
import { authJwtService, sembrarUsuariosPrueba, USUARIOS_EMPRESA_MEMORIA } from '../services/authJwtService';
import { EMPRESAS_STORE, DATOS_EMPRESA_DEMO } from '../repositories/empresaRepository';
import { asientoService } from '../services/asientoService';
import { totpService } from '../services/totpService';
import { env } from '../config/env';
import { LIMITE_ARCHIVO_RESPALDO } from '../storage/limiteCargaRespaldo';

async function main() {
  assert.equal(env.NODE_ENV, 'test', 'Esta prueba requiere NODE_ENV=test');
  assert.equal(env.DATABASE_URL, '', 'Esta prueba HTTP usa exclusivamente fixtures aislados');
  const passwordFixture = randomBytes(24).toString('hex');
  sembrarUsuariosPrueba(passwordFixture);
  for (const id of ['emp-01', 'empresa-ajena']) {
    EMPRESAS_STORE.push({ ...DATOS_EMPRESA_DEMO, id, esDemo: false, razonSocial: id });
  }
  const contador = await authJwtService.login('contador@atlob.pe', passwordFixture);
  const auditor = await authJwtService.login('auditor@atlob.pe', passwordFixture);
  const administradorFixture = await authJwtService.obtenerUsuarioPorId('usr-admin-01');
  assert(administradorFixture?.mfaSecret);
  const administrador = await authJwtService.login(administradorFixture.email, passwordFixture, totpService.generarToken(administradorFixture.mfaSecret));
  const app = express();
  app.use(express.json());
  app.use('/api', apiRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  const request = (path: string, token?: string, method = 'GET', body?: object) => fetch(`http://127.0.0.1:${port}/api${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  try {
    assert.equal((await request('/health')).status, 503, 'Sin conexión real no se anuncia disponibilidad.');
    assert.equal((await request('/empresas')).status, 401);
    assert.equal((await request('/empresas/demo/restablecer', undefined, 'POST')).status, 401);
    assert.equal((await request('/empresas/demo/restablecer', contador.accessToken, 'POST')).status, 403);
    for (const ruta of ['/respaldos/empresa-nueva/vista-previa', '/respaldos/empresa-nueva']) {
      assert.equal((await request(ruta, undefined, 'POST', {})).status, 401);
      assert.equal((await request(ruta, contador.accessToken, 'POST', {})).status, 403);
      assert.equal((await request(ruta, auditor.accessToken, 'POST', {})).status, 403);
    }
    const respaldoInvalido = await request('/respaldos/empresa-nueva/vista-previa', administrador.accessToken, 'POST', { archivoBase64: '%archivo' });
    assert.equal(respaldoInvalido.status, 400);
    assert.match((await respaldoInvalido.json()).error, /Seleccione un archivo de respaldo válido/);
    const vistaPrevia = `http://127.0.0.1:${port}/api/respaldos/empresa-nueva/vista-previa`;
    const camposRepetidos = new FormData();
    camposRepetidos.append('passwordCifrado', 'prueba');
    camposRepetidos.append('passwordCifrado', 'repetido');
    camposRepetidos.append('archivo', new Blob(['cifrado de la prueba']), 'respaldo.zip');
    const pedirMultipart = (token?: string) => fetch(vistaPrevia, {
      method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: camposRepetidos,
    });
    assert.equal((await pedirMultipart()).status, 401);
    assert.equal((await pedirMultipart(contador.accessToken)).status, 403);
    const respuestaCampos = await pedirMultipart(administrador.accessToken);
    assert.equal(respuestaCampos.status, 400);
    assert.equal((await respuestaCampos.json()).error, 'La carga contiene campos de respaldo inválidos o repetidos.');
    const respuestaSinLimite = await fetch(vistaPrevia, {
      method: 'POST', headers: { Authorization: `Bearer ${administrador.accessToken}`, 'Content-Type': 'multipart/form-data' }, body: 'prueba',
    });
    assert.equal(respuestaSinLimite.status, 400);
    assert.equal((await respuestaSinLimite.json()).error, 'La carga del respaldo está incompleta o tiene un formato incorrecto.');
    const respuestaExcesiva = await new Promise<{ status?: number; cuerpo: string }>((resolve, reject) => {
      const solicitud = httpRequest(vistaPrevia, { method: 'POST', headers: {
        Authorization: `Bearer ${administrador.accessToken}`, 'Content-Type': 'multipart/form-data; boundary=caso',
        'Content-Length': LIMITE_ARCHIVO_RESPALDO + 1024 * 1024,
      } }, respuesta => {
        let cuerpo = '';
        respuesta.setEncoding('utf8');
        respuesta.on('data', bloque => { cuerpo += bloque; });
        respuesta.on('end', () => resolve({ status: respuesta.statusCode, cuerpo }));
      });
      solicitud.on('error', reject);
      solicitud.setTimeout(5000, () => solicitud.destroy(new Error('La API no rechazó el tamaño anunciado.')));
      solicitud.end();
    });
    assert.equal(respuestaExcesiva.status, 413);
    assert.match(JSON.parse(respuestaExcesiva.cuerpo).error, /257 MiB/);
    assert.equal((await request('/sunat/cpe/estado')).status, 401);
    const estadoCpe = await request('/sunat/cpe/estado', contador.accessToken);
    assert.equal(estadoCpe.status, 200);
    assert.equal((await estadoCpe.json()).data.disponible, false);
    for (const accion of ['emitir', 'validar']) {
      assert.equal((await request(`/sunat/cpe/${accion}`, undefined, 'POST', {})).status, 401);
      const respuestaCpe = await request(`/sunat/cpe/${accion}`, contador.accessToken, 'POST', { empresaId: 'emp-01', serie: 'F001', correlativo: 1 });
      assert.equal(respuestaCpe.status, 501, 'Una función sin conexión SUNAT no anuncia aceptación');
      const resultadoCpe = await respuestaCpe.json();
      assert.match(JSON.stringify(resultadoCpe), /NO_IMPLEMENTADA/);
      assert.equal(resultadoCpe.data, undefined, 'No se fabrica CDR, ticket ni estado tributario');
    }
    assert.equal((await request('/empresas/empresa-ajena', contador.accessToken)).status, 403);
    assert.equal((await request('/empresas/empresa-ajena/movimientos-tesoreria', contador.accessToken)).status, 403);
    assert.equal((await request('/empresas/emp-01/flujo-caja-proyectado')).status,401);
    assert.equal((await request('/empresas/empresa-ajena/flujo-caja-proyectado',contador.accessToken)).status,403);
    const sinPersistencia = await request('/empresas/emp-01/flujo-caja-proyectado',contador.accessToken);
    assert.equal(sinPersistencia.status,400);
    assert.match((await sinPersistencia.json()).error,/DATABASE_NO_DISPONIBLE/);
    for (const [ruta, metodo] of [['comprobantes-xml', 'GET'], ['comprobantes-xml/importar', 'POST']]) {
      assert.equal((await request(`/empresas/emp-01/${ruta}`, undefined, metodo, metodo === 'POST' ? {} : undefined)).status, 401);
      assert.equal((await request(`/empresas/empresa-ajena/${ruta}`, contador.accessToken, metodo, metodo === 'POST' ? {} : undefined)).status, 403);
    }
    assert.equal((await request('/empresas/emp-01/comprobantes-xml', contador.accessToken)).status, 503, 'XML exige persistencia y la ruta existe');
    assert.equal((await request('/empresas/emp-01/comprobantes-xml/importar', contador.accessToken, 'POST', { archivos: [] })).status, 400);
    assert.equal((await request('/empresas/emp-01/comprobantes-xml/importar', auditor.accessToken, 'POST', { archivos: [] })).status, 403);
    const rutasDiario = (empresaId: string) => [
      `/empresas/${empresaId}/reportes/ple-5-1-diario?periodo=2026-09`,
      `/sunat/ple/generar?empresaId=${empresaId}&periodo=2026-09&codigoLibro=050100`
    ];
    for (const ruta of rutasDiario('empresa-ajena')) {
      assert.equal((await request(ruta)).status, 401);
      assert.equal((await request(ruta, contador.accessToken)).status, 403, 'El TXT debe verificar la membresía de la empresa solicitada');
    }
    for (const codigo of ['080100', '060100', '140100']) {
      const respuesta = await request(`/sunat/ple/generar?empresaId=empresa-ajena&codigoLibro=${codigo}`, contador.accessToken);
      assert.equal(respuesta.status, 403, 'Todos los libros requieren membresía de la empresa solicitada');
    }
    for (const ruta of rutasDiario('emp-01')) {
      const respuesta = await request(ruta, contador.accessToken);
      assert.equal(respuesta.status, 503, 'El TXT oficial requiere PostgreSQL');
      assert.match((await respuesta.json()).error, /DATABASE_NO_DISPONIBLE/);
    }
    for (const accion of ['calcular', 'contabilizar', 'extornar']) {
      const ajena = await request(`/consolidacion/${accion}`, contador.accessToken, 'POST', {
        empresaId: 'empresa-ajena', periodoId: '2026-09', motivo: 'Prueba de acceso'
      });
      assert.equal(ajena.status, 403, `Consolidación ${accion} debe verificar la membresía de la empresa solicitada`);
    }
    assert.equal((await request('/empresas/emp-01', contador.accessToken)).status, 200);
    const listado = await (await request('/empresas', contador.accessToken)).json();
    assert(!listado.data.some((e: any) => e.id === 'empresa-ajena'));

    const input = {
      periodoId: 'per-2026-09', subdiarioId: '01', fecha: '2026-09-15', glosa: 'Prueba de autorización HTTP',
      detalles: [{ linea: 1, cuentaId: '1011', debe: 100, haber: 0 }, { linea: 2, cuentaId: '70111', debe: 0, haber: 100 }]
    };
    const propio = await asientoService.crearBorrador('emp-01', input, 'usr-contador-01');
    const ajeno = await asientoService.crearBorrador('empresa-ajena', input, 'otro-usuario');
    assert.equal((await request(`/asientos/${ajeno.id}`, contador.accessToken)).status, 404);
    assert.equal((await request(`/asientos/${ajeno.id}`, contador.accessToken, 'PUT', input)).status, 404);
    assert.equal((await request(`/asientos/${propio.id}/contabilizar`, auditor.accessToken, 'POST', {})).status, 403);
    const aprobacionPropia = await request(`/asientos/${propio.id}/contabilizar`, contador.accessToken, 'POST', {});
    assert.equal(aprobacionPropia.status, 400);
    assert.match((await aprobacionPropia.json()).error, /SEGREGACION_FUNCIONES/);
    const alta = await request('/empresas/emp-01/asientos', contador.accessToken, 'POST', input);
    assert.equal(alta.status, 201, await alta.text());

    const falso = jwt.sign({ sub: 'usr-contador-01' }, env.JWT_SECRET, { algorithm: 'HS256' });
    assert.equal((await request('/empresas', falso)).status, 401);
    assert.equal((await request('/empresas', contador.refreshToken)).status, 401);
    // A2: Pruebas de integración HTTP contra servidor levantado
    // 1. Header x-empresa-id falsificado con token de Empresa A intentando acceder a Empresa B
    const resHeaderFalsificado = await fetch(`http://127.0.0.1:${port}/api/empresas/empresa-ajena/planillas`, {
      headers: {
        Authorization: `Bearer ${contador.accessToken}`,
        'x-empresa-id': 'emp-01',
        'X-Empresa-Id': 'emp-01',
        'Content-Type': 'application/json'
      }
    });
    assert.equal(resHeaderFalsificado.status, 403, 'Header x-empresa-id falsificado no debe eludir la seguridad y debe retornar 403');

    // 2. Token de Empresa A pidiendo datos de Empresa B en rutas de planillas
    assert.equal((await request('/empresas/empresa-ajena/planillas', contador.accessToken)).status, 403);
    assert.equal((await request('/empresas/empresa-ajena/trabajadores', contador.accessToken)).status, 403);
    assert.equal((await request('/empresas/empresa-ajena/gratificaciones', contador.accessToken)).status, 403);
    assert.equal((await request('/empresas/empresa-ajena/cts', contador.accessToken)).status, 403);
    assert.equal((await request('/empresas/empresa-ajena/liquidaciones', contador.accessToken)).status, 403);
    assert.equal((await request('/empresas/empresa-ajena/tregistro', contador.accessToken)).status, 403);

    // 3. Peticiones sin autenticación deben dar 401 sin filtrar datos
    assert.equal((await request('/empresas/emp-01/planillas')).status, 401);
    assert.equal((await request('/empresas/emp-01/trabajadores')).status, 401);

    const membresia = USUARIOS_EMPRESA_MEMORIA.find(m => m.usuarioId === 'usr-contador-01' && m.empresaId === 'emp-01')!;
    membresia.estado = 'REVOCADO';
    assert.equal((await request('/empresas/emp-01', contador.accessToken)).status, 403);
    console.log('Acceso HTTP: identidad, rol, empresa, header falsificado, revocación y segregación verificados.');
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
