import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const esReinicio = process.argv.includes('--reinicio');
const soloDemo = process.argv.includes('--solo-demo');
const real = process.argv.includes('--postgres') || soloDemo || esReinicio;
let administrador: Pool | undefined;
let baseTemporal: string | undefined;
process.env.NODE_ENV = 'test';
if (real) {
  if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL_REQUERIDA: use una base PostgreSQL real descartable.');
  const target = new URL(process.env.TEST_DATABASE_URL);
  if (!target.pathname.endsWith('_test')) throw new Error('La base descartable debe terminar en _test.');
  if (!esReinicio && process.env.ATLOB_PRECREATED_DB !== '1') {
    administrador = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    baseTemporal = `auth_${crypto.randomUUID().replaceAll('-', '')}_test`;
    await administrador.query(`CREATE DATABASE "${baseTemporal}"`);
    target.pathname = `/${baseTemporal}`;
    process.env.TEST_DATABASE_URL = target.toString();
  }
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  process.env.DATABASE_URL = '';
}

const { db, initializeDatabase, closeDatabase } = await import('../config/database');
const { authJwtService, USUARIOS_ESTUDIO_MEMORIA, USUARIOS_EMPRESA_MEMORIA, REFRESH_TOKENS_MEMORIA } = await import('../services/authJwtService');
const { setupService } = await import('../services/setupService');
const { empresaRepository } = await import('../repositories/empresaRepository');
const { totpService } = await import('../services/totpService');

async function limpiarBase() {
  await closeDatabase();
  if (administrador && baseTemporal) {
    try {
      await administrador.query(`DROP DATABASE "${baseTemporal}" WITH (FORCE)`);
    } finally {
      await administrador.end();
    }
  }
}

if (real) {
  try {
    await initializeDatabase();
    assert.match((await db.query('SELECT version() AS version')).rows[0].version, /^PostgreSQL /);
    if (!esReinicio) await (await import('../db/migrate')).runMigrations();
  } catch (err) {
    await limpiarBase();
    throw err;
  }
}

if (esReinicio) {
  try {
    const input = JSON.parse(fs.readFileSync(0, 'utf8'));
    assert.equal((await setupService.obtenerEstadoSetup()).estudio?.nombreEstudio, input.nombreEstudio);
    const login = await authJwtService.login(input.email, input.password, totpService.generarToken(input.secret));
    assert.equal(login.usuario.id, input.usuarioId);
    if (input.revocado) {
      await assert.rejects(() => authJwtService.refreshAccessToken(input.refreshToken), /revocada/);
    } else {
      assert.ok((await authJwtService.refreshAccessToken(input.refreshToken)).accessToken);
    }
    process.stdout.write('AUTH_REINICIO_OK\n');
  } finally {
    await closeDatabase();
  }
} else await verificarConfiguracion();

async function verificarConfiguracion() {
  try {
    assert.equal(await setupService.estaConfigurado(), false, 'La prueba requiere un estudio vacío.');
    const mfa = setupService.generarMfaSecret('admin@prueba.local');
    assert.equal(totpService.decodeBase32(mfa.secret).length, 20);
    const input = {
      nombreEstudio: 'Estudio de verificación', rucEstudio: '20000000001',
      emailContacto: 'contacto@prueba.local', telefonoContacto: '999123456',
      adminNombre: 'Administrador de prueba', adminEmail: 'admin@prueba.local', adminPassword: 'PruebaSegura2026!',
      mfaSecret: mfa.secret, mfaCodigoVerificacion: totpService.generarToken(mfa.secret)
    };
    const antes = real ? (await db.query('SELECT (SELECT count(*) FROM tenants) AS tenants, (SELECT count(*) FROM usuarios_estudio) AS usuarios')).rows[0] : null;
    const emitirSesion = authJwtService.emitirSesion;
    authJwtService.emitirSesion = async () => { throw new Error('FALLO_SESION_INYECTADO'); };
    try {
      await assert.rejects(() => setupService.inicializarEstudio(input), /FALLO_SESION_INYECTADO/);
    } finally {
      authJwtService.emitirSesion = emitirSesion;
    }
    assert.equal(await setupService.estaConfigurado(), false, 'Un fallo al emitir sesión no deja un administrador creado.');
    assert.equal((await setupService.obtenerEstadoSetup()).estudio, null);
    if (real) {
      assert.deepEqual((await db.query('SELECT (SELECT count(*) FROM tenants) AS tenants, (SELECT count(*) FROM usuarios_estudio) AS usuarios')).rows[0], antes);
      assert.equal(Number((await db.query('SELECT count(*) FROM refresh_tokens')).rows[0].count), 0);
      const { auditoriaRepository } = await import('../repositories/auditoriaRepository');
      const registrar = auditoriaRepository.registrar;
      auditoriaRepository.registrar = async () => { throw new Error('FALLO_AUDITORIA_INYECTADO'); };
      try {
        input.mfaCodigoVerificacion = totpService.generarToken(mfa.secret);
        await assert.rejects(() => setupService.inicializarEstudio(input), /FALLO_AUDITORIA_INYECTADO/);
      } finally {
        auditoriaRepository.registrar = registrar;
      }
      assert.equal(await setupService.estaConfigurado(), false, 'Un fallo al registrar el alta revierte la configuración.');
      assert.equal((await setupService.obtenerEstadoSetup()).estudio, null);
    }

    input.mfaCodigoVerificacion = totpService.generarToken(mfa.secret);
    const carreras = await Promise.allSettled([setupService.inicializarEstudio(input), setupService.inicializarEstudio(input)]);
    assert.equal(carreras.filter(r => r.status === 'fulfilled').length, 1, 'Solo una configuración concurrente se confirma.');
    const sesion = carreras.find(r => r.status === 'fulfilled');
    assert.ok(sesion?.status === 'fulfilled');
    const inicial = sesion.value;
    assert.equal(inicial.empresaActivaId, '');
    assert.deepEqual(inicial.empresasPermitidas, []);
    assert.equal(inicial.usuario.rolGlobal, 'ADMINISTRADOR');
    assert.ok(inicial.estudio.tenantId);
    if (real) {
      const { rows } = await db.withUsuarioTransaction(inicial.usuario.id, client => client.query(
        `SELECT tenant_id, usuario_id, empresa_id, registro_id, accion, datos_nuevos FROM auditoria
         WHERE tabla_afectada = 'estudio_configuracion' AND registro_id = $1`, [inicial.estudio.tenantId]
      ));
      assert.deepEqual(rows, [{
        tenant_id: inicial.estudio.tenantId,
        usuario_id: inicial.usuario.id,
        empresa_id: null,
        registro_id: inicial.estudio.tenantId,
        accion: 'INSERT',
        datos_nuevos: { nombreEstudio: input.nombreEstudio, rucEstudio: input.rucEstudio, mfaRequerido: true },
      }], 'Debe quedar un único evento de alta del estudio, sin credenciales');
    }
    assert.equal(authJwtService.verificarAccessToken(inicial.accessToken).mfaVerificado, true);
    assert.throws(() => authJwtService.verificarAccessToken(inicial.refreshToken), /TOKEN_INVALIDO/);
    await assert.rejects(() => authJwtService.login(input.adminEmail, 'equivocada'), /CREDENCIALES_INVALIDAS/);
    await assert.rejects(() => authJwtService.login(input.adminEmail, input.adminPassword), /MFA_REQUERIDO/);

    if (real) {
      const express = (await import('express')).default;
      const { apiRoutes } = await import('../routes');
      const servidor = express().use(express.json()).use('/api', apiRoutes).listen(0, '127.0.0.1');
      await new Promise<void>((resolve, reject) => {
        servidor.once('listening', resolve);
        servidor.once('error', reject);
      });
      try {
        const base = `http://127.0.0.1:${(servidor.address() as { port: number }).port}/api`;
        const headers = { Authorization: `Bearer ${inicial.accessToken}` };
        const login = (password: string) => fetch(`${base}/auth/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: input.adminEmail, password, totpCode: totpService.generarToken(mfa.secret) })
        });
        assert.equal((await login(input.adminPassword)).status, 200);
        assert.equal((await login('password-incorrecto')).status, 401);
        const { rows: ingresos } = await db.withUsuarioTransaction(inicial.usuario.id, client => client.query(
          `SELECT tenant_id, usuario_id, datos_nuevos FROM auditoria
           WHERE empresa_id IS NULL AND tabla_afectada = 'usuarios_estudio' AND accion = 'LOGIN' ORDER BY created_at`
        ));
        assert.deepEqual(ingresos, [
          { tenant_id: inicial.estudio.tenantId, usuario_id: inicial.usuario.id, datos_nuevos: { resultado: 'EXITO', rolGlobal: 'ADMINISTRADOR' } },
          { tenant_id: inicial.estudio.tenantId, usuario_id: null, datos_nuevos: { resultado: 'FALLIDO', razon: 'CREDENCIALES_INVALIDAS' } },
        ]);
        const sinContexto = await db.query('SELECT count(*)::int AS total FROM auditoria WHERE tenant_id = $1', [inicial.estudio.tenantId]);
        assert.equal(sinContexto.rows[0].total, 0, 'Sin sesión no se pueden consultar eventos de control.');
        await assert.rejects(db.query(`INSERT INTO auditoria (tenant_id, tabla_afectada, registro_id, accion, datos_nuevos)
          VALUES ($1, 'usuarios_estudio', 'prueba', 'INSERT', '{"resultado":"FALLIDO"}')`, [inicial.estudio.tenantId]), { code: '42501' });
        console.log('AUDITORIA_ALTA_POSTGRES_OK: alta única, primer ingreso, intento rechazado y lectura protegida.');
        const inicializar = () => fetch(`${base}/empresas/demo/restablecer`, { method: 'POST', headers });
        assert.equal((await fetch(`${base}/empresas/demo/restablecer`, { method: 'POST' })).status, 401);
        const [creacion, recarga] = await Promise.all([inicializar(), inicializar()]);
        assert.equal(creacion.status, 200, creacion.ok ? undefined : await creacion.text());
        const demo = (await creacion.json()).data;
        assert.match(demo.empresa.id, /^[\da-f-]{36}$/i);
        const listado = await fetch(`${base}/empresas`, { headers });
        assert((await listado.json()).data.some((empresa: any) => empresa.id === demo.empresa.id && empresa.esDemo));
        assert.equal(recarga.status, 200, recarga.ok ? undefined : await recarga.text());
        assert.equal((await recarga.json()).data.empresa.id, demo.empresa.id);
        assert.deepEqual([demo.comprasCount, demo.ventasCount, demo.trabajadoresCount], [20, 15, 3]);
        const { rows: [asientos] } = await db.withTenantAndEmpresa(inicial.usuario.id, demo.empresa.id, client => client.query(
          `SELECT count(DISTINCT a.id)::int AS cantidad, SUM(d.debe) = SUM(d.haber) AS cuadrado
           FROM asientos a JOIN asiento_detalle d ON d.empresa_id = a.empresa_id AND d.asiento_id = a.id
           WHERE a.empresa_id = $1 AND a.estado = 'CONTABILIZADO'`, [demo.empresa.id]
        ));
        assert.deepEqual(asientos, { cantidad: demo.asientosCount, cuadrado: true });
        assert.equal(asientos.cantidad, 37);
        const rutaDemo = `${base}/empresas/${demo.empresa.id}`;
        const meses = await fetch(`${rutaDemo}/periodos?anio=2026`, { headers });
        assert.equal(meses.status, 200);
        assert.deepEqual((await meses.json()).data.map((p: any) => p.codigoPeriodo), ['2026-09']);
        assert.equal((await fetch(`${rutaDemo}/libro-diario?periodo=2026-09`, { headers })).status, 200);
        assert.equal((await fetch(`${rutaDemo}/periodos?anio=2027`, { headers })).status, 403);
        assert.equal((await fetch(`${rutaDemo}/libro-diario?periodo=2026-08`, { headers })).status, 403);
        assert.equal((await fetch(`${rutaDemo}/compras`, {
          method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ periodoId: '2026-10', fechaContable: '2026-10-01' })
        })).status, 403);
        const registros = await db.withTenantAndEmpresa(inicial.usuario.id, demo.empresa.id, client =>
          client.query('SELECT codigo_periodo AS codigo FROM periodos WHERE empresa_id = $1', [demo.empresa.id]));
        assert.deepEqual(registros.rows, [{ codigo: '2026-09' }]);
        assert.equal((await fetch(`${base}/empresas/${demo.empresa.id}/credenciales-sunat`, {
          method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ usuarioSol: 'ficticio', claveSol: 'ficticia' })
        })).status, 403);
        console.log('EMPRESA_DEMO_POSTGRES_OK: alta inicial, segunda carga, asientos cuadrados y bloqueo de credenciales.');
      } finally {
        await new Promise<void>(resolve => servidor.close(() => resolve()));
      }
    }
    if (soloDemo) return;

    const nueva = await empresaRepository.crear({
      tenantId: inicial.estudio.tenantId, usuarioId: inicial.usuario.id, codigoEmpresa: 'PRUEBA01',
      ruc: '20100000019', razonSocial: 'Empresa de verificación', regimenTributario: 'MYPE_TRIBUTARIO',
      domicilioFiscal: 'Dirección de prueba 123', monedaPrincipal: 'PEN'
    });
    assert((await authJwtService.obtenerMembresias(inicial.usuario.id)).some(membresia => membresia.empresaId === nueva.id));
    const seleccion = await authJwtService.cambiarEmpresaActiva(inicial.usuario.id, nueva.id, true);
    assert.equal(seleccion.empresaActivaId, nueva.id);
    assert.equal(authJwtService.verificarAccessToken((await authJwtService.refreshAccessToken(seleccion.refreshToken)).accessToken).empresaId, nueva.id);
    await assert.rejects(() => authJwtService.cambiarEmpresaActiva(inicial.usuario.id, crypto.randomUUID()), /ACCESO_DENEGADO_EMPRESA/);
    if (real) await db.query('DELETE FROM usuario_empresa WHERE usuario_id = $1 AND empresa_id = $2', [inicial.usuario.id, nueva.id]);
    else USUARIOS_EMPRESA_MEMORIA.splice(USUARIOS_EMPRESA_MEMORIA.findIndex(m => m.usuarioId === inicial.usuario.id && m.empresaId === nueva.id), 1);
    assert.equal((await authJwtService.cambiarEmpresaActiva(inicial.usuario.id, nueva.id, true)).empresaActivaId, nueva.id,
      'El administrador del estudio puede seleccionar una empresa activa sin asignación individual.');

    const contadorId = crypto.randomUUID();
    const administradorActual = (await authJwtService.obtenerUsuarioPorId(inicial.usuario.id))!;
    if (real) {
      await db.query(`INSERT INTO usuarios_estudio (id, email, password_hash, nombre, rol_global)
        VALUES ($1, 'contador@prueba.local', $2, 'Contador de prueba', 'CONTADOR_SENIOR')`, [contadorId, administradorActual.passwordHash]);
    } else {
      USUARIOS_ESTUDIO_MEMORIA.push({ ...administradorActual, id: contadorId, email: 'contador@prueba.local', rolGlobal: 'CONTADOR_SENIOR', mfaActivado: false, mfaSecret: undefined });
    }
    assert.deepEqual(await empresaRepository.listarPorUsuario(contadorId), [], 'Sin membresías no se filtra información de otras empresas.');
    if (real) {
      await db.query(`INSERT INTO usuario_empresa (usuario_id, empresa_id, rol_en_empresa) VALUES ($1, $2, 'CONTADOR_SENIOR')`, [contadorId, nueva.id]);
    } else {
      USUARIOS_EMPRESA_MEMORIA.push({ id: crypto.randomUUID(), usuarioId: contadorId, empresaId: nueva.id, rolEnEmpresa: 'CONTADOR_SENIOR', estado: 'ACTIVO', createdAt: new Date().toISOString() });
    }
    assert.deepEqual((await empresaRepository.listarPorUsuario(contadorId)).map(e => e.id), [nueva.id]);
    if (real) {
      const empresaAjena = await empresaRepository.crear({
        tenantId: inicial.estudio.tenantId, usuarioId: inicial.usuario.id, codigoEmpresa: 'PRUEBA02',
        ruc: '20100047218', razonSocial: 'Empresa ajena al contador', regimenTributario: 'MYPE_TRIBUTARIO',
        domicilioFiscal: 'Dirección de otra empresa 456', monedaPrincipal: 'PEN'
      });
      const contador = await authJwtService.login('contador@prueba.local', input.adminPassword);
      const express = (await import('express')).default;
      const { apiRoutes } = await import('../routes');
      const app = express();
      app.use(express.json());
      app.use('/api', apiRoutes);
      const servidor = app.listen(0, '127.0.0.1');
      await new Promise<void>((resolve, reject) => {
        servidor.once('listening', resolve);
        servidor.once('error', reject);
      });
      try {
        const direccion = servidor.address();
        assert.ok(direccion && typeof direccion !== 'string');
        const base = `http://127.0.0.1:${direccion.port}/api`;
        const bootstrap = await fetch(`${base}/auth/perfil`, { headers: { authorization: `Bearer ${inicial.accessToken}` } });
        assert.equal(bootstrap.status, 200, 'La sesión administrativa sin empresa puede consultar su perfil.');
        assert.equal((await bootstrap.json()).data.empresaActivaId, '');
        const autorizada = await fetch(`${base}/empresas/${nueva.id}`, { headers: { authorization: `Bearer ${contador.accessToken}` } });
        assert.equal(autorizada.status, 200);
        await autorizada.arrayBuffer();
        const ajena = await fetch(`${base}/empresas/${empresaAjena.id}`, { headers: { authorization: `Bearer ${contador.accessToken}` } });
        assert.equal(ajena.status, 403, 'El middleware real impide usar el token de A para leer B.');
        await ajena.arrayBuffer();
        const refreshComoAccess = await fetch(`${base}/auth/perfil`, { headers: { authorization: `Bearer ${contador.refreshToken}` } });
        assert.equal(refreshComoAccess.status, 401);
        await refreshComoAccess.arrayBuffer();
        const accessComoRefresh = await fetch(`${base}/auth/refresh`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: contador.accessToken })
        });
        assert.equal(accessComoRefresh.status, 401);
        await accessComoRefresh.arrayBuffer();
        await db.query("UPDATE usuario_empresa SET estado = 'REVOCADO' WHERE usuario_id = $1", [contadorId]);
        const revocada = await fetch(`${base}/empresas/${nueva.id}`, { headers: { authorization: `Bearer ${contador.accessToken}` } });
        assert.equal(revocada.status, 403, 'Revocar la membresía bloquea inmediatamente el acceso HTTP de la sesión vigente.');
        await revocada.arrayBuffer();
        console.log('AUTH_HTTP_POSTGRES_OK: perfil bootstrap 200, acceso ajeno y revocado 403, tipos de token 401.');
      } finally {
        servidor.closeAllConnections();
        await new Promise<void>((resolve, reject) => servidor.close(err => err ? reject(err) : resolve()));
      }
    } else USUARIOS_EMPRESA_MEMORIA.find(m => m.usuarioId === contadorId)!.estado = 'REVOCADO';
    assert.deepEqual(await empresaRepository.listarPorUsuario(contadorId), [], 'Revocar la membresía elimina el acceso del listado.');

    if (real) {
      USUARIOS_ESTUDIO_MEMORIA.length = 0;
      USUARIOS_EMPRESA_MEMORIA.length = 0;
      REFRESH_TOKENS_MEMORIA.length = 0;
      await closeDatabase();
      const restartInput = {
        nombreEstudio: input.nombreEstudio, email: input.adminEmail, password: input.adminPassword,
        secret: input.mfaSecret, usuarioId: inicial.usuario.id, refreshToken: seleccion.refreshToken, revocado: false
      };
      const reiniciar = () => {
        const child = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--reinicio'], {
          cwd: process.cwd(), env: process.env, input: JSON.stringify(restartInput), encoding: 'utf8', timeout: 20000
        });
        assert.equal(child.status, 0, child.stderr);
        assert.match(child.stdout, /AUTH_REINICIO_OK/);
      };
      reiniciar();
      await initializeDatabase();
      await authJwtService.revocarRefreshToken(seleccion.refreshToken, inicial.usuario.id);
      await closeDatabase();
      restartInput.revocado = true;
      reiniciar();
    } else {
      await authJwtService.revocarRefreshToken(seleccion.refreshToken, inicial.usuario.id);
      await assert.rejects(() => authJwtService.refreshAccessToken(seleccion.refreshToken), /revocada/);
    }

    // -------------------------------------------------------------------------
    // Verificación adicional: Inicio simplificado de 1 pantalla (mfa_requerido=false),
    // catálogos automáticos, licencia EVALUACION (max_usuarios=3) y 2FA opcional HTTP
    // -------------------------------------------------------------------------
    const { establecerMfaRequeridoMemoria } = await import('../services/authJwtService');
    const { establecerLicenciaMemoria, licenciaService } = await import('../services/licenciaService');
    let baseSimple: string | undefined;
    try {
      if (real && administrador) {
        await closeDatabase();
        baseSimple = `auth_simple_${crypto.randomUUID().replaceAll('-', '')}_test`;
        await administrador.query(`CREATE DATABASE "${baseSimple}"`);
        const urlSimple = new URL(process.env.TEST_DATABASE_URL!);
        urlSimple.pathname = `/${baseSimple}`;
        process.env.TEST_DATABASE_URL = urlSimple.toString();
        process.env.DATABASE_URL = urlSimple.toString();
        await initializeDatabase();
        await (await import('../db/migrate')).runMigrations();
      } else if (real && process.env.TEST_DATABASE_URL_SIMPLE) {
        await closeDatabase();
        const urlSimple = new URL(process.env.TEST_DATABASE_URL_SIMPLE);
        if (!urlSimple.pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL_SIMPLE debe terminar en _test.');
        process.env.TEST_DATABASE_URL = urlSimple.toString();
        process.env.DATABASE_URL = urlSimple.toString();
        await initializeDatabase();
        await (await import('../db/migrate')).runMigrations();
      } else {
        USUARIOS_ESTUDIO_MEMORIA.length = 0;
        USUARIOS_EMPRESA_MEMORIA.length = 0;
        REFRESH_TOKENS_MEMORIA.length = 0;
        establecerMfaRequeridoMemoria(null);
        establecerLicenciaMemoria(null);
      }

      assert.equal(await setupService.estaConfigurado(), false, 'El entorno simplificado inicia sin administrador.');
      await assert.rejects(
        () =>
          setupService.inicializarEstudio({
            nombreEstudio: 'Estudio Rápido',
            adminNombre: 'Titular Prueba',
            usuario: 'titular_pc',
            adminPassword: 'password12'
          }),
        /PASSWORD_INSEGURA/
      );

      const inicioSimple = await setupService.inicializarEstudio({
        nombreEstudio: 'Estudio Inicio Simple',
        adminNombre: 'Titular Principal PC',
        usuario: 'titular_pc',
        adminPassword: 'ClaveTitular2026#Segura',
        adminPasswordConfirm: 'ClaveTitular2026#Segura'
      });
      assert.equal(inicioSimple.usuario.rolGlobal, 'ADMINISTRADOR');
      assert.equal(inicioSimple.estudio.mfaRequerido, false);
      assert.equal(inicioSimple.estudio.rucEstudio, null);
      assert.equal(inicioSimple.licencia.tipo, 'EVALUACION');
      assert.equal(inicioSimple.licencia.maxUsuarios, 3);
      assert.equal(authJwtService.verificarAccessToken(inicioSimple.accessToken).mfaVerificado, false);

      if (real) {
        const conteoSemillas = (
          await db.query(`
            SELECT (SELECT count(*)::int FROM plantilla_pcge) AS pcge,
                   (SELECT count(*)::int FROM catalogos_sunat) AS catalogos,
                   (SELECT count(*)::int FROM parametros_tributarios) AS parametros,
                   (SELECT count(*)::int FROM licencia) AS licencias
          `)
        ).rows[0];
        assert.ok(conteoSemillas.pcge > 0 && conteoSemillas.catalogos > 0 && conteoSemillas.parametros > 0, 'Los catálogos y semillas se cargaron en la misma transacción.');
        assert.equal(conteoSemillas.licencias, 1);
      }

      const sesionSimple = await authJwtService.login('titular_pc', 'ClaveTitular2026#Segura');
      assert.equal(sesionSimple.usuario.id, inicioSimple.usuario.id, 'Login directo sin TOTP cuando mfa_requerido=false');
      assert.equal(await licenciaService.usuariosActivos(), 1);

      const express = (await import('express')).default;
      const { apiRoutes } = await import('../routes');
      const appSimple = express();
      appSimple.use(express.json());
      appSimple.use('/api', apiRoutes);
      const srvSimple = appSimple.listen(0, '127.0.0.1');
      await new Promise<void>((resolve, reject) => {
        srvSimple.once('listening', resolve);
        srvSimple.once('error', reject);
      });
      try {
        const addr = srvSimple.address();
        assert.ok(addr && typeof addr !== 'string');
        const apiBase = `http://127.0.0.1:${addr.port}/api`;
        const cabeceras = {
          authorization: `Bearer ${sesionSimple.accessToken}`,
          'content-type': 'application/json'
        };

        const resLic = await fetch(`${apiBase}/licencia/resumen`, { headers: cabeceras });
        assert.equal(resLic.status, 200);
        const bodyLic = (await resLic.json()).data;
        assert.equal(bodyLic.tipo, 'EVALUACION');
        assert.equal(bodyLic.maxUsuarios, 3);
        assert.equal(bodyLic.usuariosActivos, 1);

        const c1 = await fetch(`${apiBase}/usuarios`, {
          method: 'POST',
          headers: cabeceras,
          body: JSON.stringify({
            nombre: 'Colaborador Uno',
            usuario: 'colab_uno',
            password: 'ClaveColab2026#Uno',
            rolGlobal: 'CONTADOR_SENIOR'
          })
        });
        assert.equal(c1.status, 201);
        const c1Data = (await c1.json()).data;

        const c2 = await fetch(`${apiBase}/usuarios`, {
          method: 'POST',
          headers: cabeceras,
          body: JSON.stringify({
            nombre: 'Colaborador Dos',
            usuario: 'colab_dos_http',
            password: 'ClaveColab2026#Dos',
            rolGlobal: 'ASISTENTE_CONTABLE'
          })
        });
        assert.equal(c2.status, 201);
        assert.equal((await c2.json()).data.licencia.usuariosActivos, 3);

        // Intento de crear un 4to usuario: debe ser rechazado en el servidor con 403
        const c3Exceso = await fetch(`${apiBase}/usuarios`, {
          method: 'POST',
          headers: cabeceras,
          body: JSON.stringify({
            nombre: 'Colaborador Exceso',
            usuario: 'colab_exceso',
            password: 'ClaveColab2026#Tres',
            rolGlobal: 'AUDITOR_REVISOR'
          })
        });
        assert.equal(c3Exceso.status, 403);
        assert.match((await c3Exceso.json()).error, /LIMITE_LICENCIA_ALCANZADO/);

        // Desactivar c1 libera cupo (2/3), crear c3 llena cupo (3/3), reactivar c1 debe fallar con 403
        const bajaC1 = await fetch(`${apiBase}/usuarios/${c1Data.usuario.id}/estado`, {
          method: 'PATCH',
          headers: cabeceras,
          body: JSON.stringify({ activo: false })
        });
        assert.equal(bajaC1.status, 200);
        assert.equal((await bajaC1.json()).data.licencia.usuariosActivos, 2);

        const c3Valido = await fetch(`${apiBase}/usuarios`, {
          method: 'POST',
          headers: cabeceras,
          body: JSON.stringify({
            nombre: 'Colaborador Reemplazo',
            usuario: 'colab_reemplazo',
            password: 'ClaveColab2026#Reemp',
            rolGlobal: 'AUDITOR_REVISOR'
          })
        });
        assert.equal(c3Valido.status, 201);

        const reactivarExceso = await fetch(`${apiBase}/usuarios/${c1Data.usuario.id}/estado`, {
          method: 'PATCH',
          headers: cabeceras,
          body: JSON.stringify({ activo: true })
        });
        assert.equal(reactivarExceso.status, 403);
        assert.match((await reactivarExceso.json()).error, /LIMITE_LICENCIA_ALCANZADO/);

        // Enrolamiento, activación y desactivación de 2FA vía HTTP + auditoría sin semilla
        const resEnrol = await fetch(`${apiBase}/usuarios/mfa/enrolar`, { method: 'POST', headers: cabeceras, body: '{}' });
        assert.equal(resEnrol.status, 200);
        const secretEfimero = (await resEnrol.json()).data.secret;

        const resActivar = await fetch(`${apiBase}/usuarios/mfa/activar`, {
          method: 'POST',
          headers: cabeceras,
          body: JSON.stringify({ codigo: totpService.generarToken(secretEfimero) })
        });
        assert.equal(resActivar.status, 200);
        await resActivar.arrayBuffer();
        await assert.rejects(() => authJwtService.login('titular_pc', 'ClaveTitular2026#Segura'), /MFA_REQUERIDO/);

        const resDesactivar = await fetch(`${apiBase}/usuarios/mfa/desactivar`, { method: 'POST', headers: cabeceras, body: '{}' });
        assert.equal(resDesactivar.status, 200);
        await resDesactivar.arrayBuffer();
        assert.equal((await authJwtService.login('titular_pc', 'ClaveTitular2026#Segura')).usuario.id, inicioSimple.usuario.id);

        if (real) {
          const audRows = (
            await db.query(`SELECT accion, datos_nuevos::text AS datos FROM auditoria WHERE accion IN ('MFA_ACTIVADO', 'MFA_DESACTIVADO')`)
          ).rows;
          assert.equal(audRows.length, 2);
          assert.ok(!JSON.stringify(audRows).includes(secretEfimero), 'La semilla TOTP nunca se almacena en auditoria.');
        }
      } finally {
        srvSimple.closeAllConnections();
        await new Promise<void>((resolve, reject) => srvSimple.close(err => (err ? reject(err) : resolve())));
      }
    } finally {
      if (real && administrador && baseSimple) {
        await closeDatabase();
        await administrador.query(`DROP DATABASE "${baseSimple}" WITH (FORCE)`);
      }
    }

    console.log(real ? 'AUTH_SETUP_POSTGRES_OK: transacción, concurrencia y persistencia tras reinicio verificadas.' : 'AUTH_SETUP_MEMORIA_OK: configuración inicial, MFA, alta y selección de empresa verificadas.');
  } finally {
    await limpiarBase();
  }
}
