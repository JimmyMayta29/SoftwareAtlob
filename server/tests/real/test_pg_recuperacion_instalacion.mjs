import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { chmodSync, closeSync, cpSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as esperar } from 'node:timers/promises';
import { Client } from 'pg';

const esWindows = process.platform === 'win32';
const bin = process.env.PG_BIN || (esWindows ? 'C:/Program Files/PostgreSQL/18/bin' : '/usr/lib/postgresql/18/bin');
const ejecutablePg = nombre => join(bin, nombre + (esWindows ? '.exe' : ''));
const repo = resolve('.');
const raiz = mkdtempSync(join(tmpdir(), 'atlob-recuperacion-demo-'));
const secretos = Object.fromEntries(['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SUNAT_ENCRYPTION_KEY', 'MFA_SEED_SECRET', 'BACKUP_ENCRYPTION_KEY'].map(n => [n, hex()]));
const admin = 'recuperacion_admin';
const app = 'recuperacion_app';
const tecnico = 'recuperacion_tecnico';
const baseControl = 'recuperacion_control';
const claveAdmin = hex();
const claveApp = hex();
const claveTecnico = hex();
const claveResponsable = `Rv9!${hex()}`;
const claveColaborador = `Ca8!${hex()}`;
const periodo = '2026-11';
const bitacoras = [];
const pgIniciados = new Set();
const erpIniciados = new Set();
const hash = datos => createHash('sha256').update(datos).digest('hex');
function hex() { return randomBytes(32).toString('hex'); }

async function reservarPuerto() {
  const servidor = createServer().listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const { port } = servidor.address();
  await new Promise(done => servidor.close(done));
  return port;
}

function binario(nombre, args, opciones = {}) {
  const resultado = spawnSync(ejecutablePg(nombre), args, {
    encoding: 'utf8', windowsHide: true, timeout: 180000, ...opciones
  });
  if (resultado.status !== 0) throw Error(`${nombre}: ${resultado.error?.code ?? resultado.status}. ${String(resultado.stderr ?? '').trim().slice(-650)}`);
  return resultado.stdout;
}

function iniciar(nombre, cmd, args, entorno, cwd) {
  const log = join(raiz, `${nombre}.log`);
  bitacoras.push(log);
  const fd = openSync(log, 'a');
  try { return spawn(cmd, args, { env: entorno, cwd, windowsHide: true, stdio: ['ignore', fd, fd] }); }
  finally { closeSync(fd); }
}

function url(rol, clave, puerto, base) { return `postgresql://${rol}:${clave}@127.0.0.1:${puerto}/${base}`; }
async function consulta(conexion, accion) {
  const cliente = new Client({ connectionString: conexion, connectionTimeoutMillis: 1000 });
  try { await cliente.connect(); return await accion(cliente); }
  finally { await cliente.end().catch(() => {}); }
}

async function iniciarPg(carpeta, puerto, nombre) {
  const proceso = iniciar(`postgres-${nombre}`, ejecutablePg('postgres'), ['-D', carpeta, '-h', '127.0.0.1', '-p', String(puerto),
    ...(esWindows ? [] : ['-k', carpeta])], process.env);
  pgIniciados.add(carpeta);
  for (const limite = Date.now() + 300000; Date.now() < limite;) {
    assert.equal(proceso.exitCode, null, `PostgreSQL ${nombre} terminó durante el arranque.`);
    try { await consulta(url(admin, claveAdmin, puerto, 'postgres'), cliente => cliente.query('SELECT 1')); return; }
    catch { await esperar(1500); }
  }
  throw Error(`PostgreSQL ${nombre} no disponible.`);
}

function pararPg(carpeta) {
  if (!pgIniciados.has(carpeta)) return;
  binario('pg_ctl', ['-D', carpeta, 'stop', '-m', 'fast', '-w', '-t', '30']);
  pgIniciados.delete(carpeta);
}

async function iniciarErp(puertoPg, archivos, nombre) {
  const puerto = await reservarPuerto();
  const entorno = {
    ...process.env, ...secretos,
    DATABASE_URL: url(app, claveApp, puertoPg, baseControl),
    EMPRESA_DATABASE_PROVISION_URL: url(tecnico, claveTecnico, puertoPg, 'postgres'),
    NODE_ENV: 'production', DOTENV_CONFIG_PATH: '', HOST: '127.0.0.1', PORT: String(puerto),
    HTTPS_ENABLED: '0', ATLOB_DESKTOP: '0', ALLOW_WEB_UI: '1', ATLOB_BLOQUEAR_MEMORIA: '1', EMPRESA_STORAGE_ROOT: archivos
  };
  delete entorno.EMPRESA_DATABASE_CONFIG;
  const tsx = pathToFileURL(join(repo, 'node_modules/tsx/dist/loader.mjs')).href;
  const proceso = iniciar(`erp-${nombre}`, process.execPath, ['--import', tsx, join(repo, 'server.ts')], entorno, raiz);
  erpIniciados.add(proceso);
  const enlace = `http://127.0.0.1:${puerto}`;
  for (let i = 0; i < 290; i++) {
    assert.equal(proceso.exitCode, null, `El ERP ${nombre} terminó durante el arranque.`);
    try { if ((await fetch(`${enlace}/api/health`, { signal: AbortSignal.timeout(800) })).ok) return { enlace, proceso }; }
    catch {}
    await esperar(400);
  }
  throw Error(`El ERP ${nombre} no disponible.`);
}

async function pararErp(servidor) {
  const proceso = servidor?.proceso ?? servidor;
  if (!proceso) return;
  if (proceso.exitCode === null && proceso.signalCode === null) {
    const fin = once(proceso, 'exit');
    proceso.kill();
    await fin;
  }
  erpIniciados.delete(proceso);
}

async function api(servidor, ruta, cuerpo, token, codigos = [200, 201]) {
  const response = await fetch(`${servidor.enlace}/api${ruta}`, {
    method: cuerpo ? 'POST' : 'GET', body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    headers: { 'Content-Type': 'application/json', Connection: 'close', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(90000)
  });
  const contenido = await response.json();
  assert.ok(codigos.includes(response.status), `${ruta} HTTP ${response.status}: ${contenido.error ?? contenido.message ?? ''}`);
  return contenido.data ?? contenido;
}

async function login(servidor, usuario, password) {
  const { accessToken } = await api(servidor, '/auth/login', { usuario, password });
  assert.ok(accessToken);
  return accessToken;
}

async function datosInstalacion(servidor, puertoPg, archivos, empresas) {
  const token = await login(servidor, 'responsable.demo', claveResponsable);
  const segundo = await login(servidor, 'contable.demo', claveColaborador);
  await api(servidor, '/auth/seleccionar-empresa', { empresaId: empresas[0].id }, segundo);
  await api(servidor, '/auth/seleccionar-empresa', { empresaId: empresas[1].id }, segundo, [403]);
  const usuarios = await consulta(url(admin, claveAdmin, puertoPg, baseControl), cliente => cliente.query(
    "SELECT id, rol_global, is_active FROM usuarios_estudio WHERE is_active ORDER BY id"));
  assert.equal(usuarios.rowCount, 2);
  const resultado = { usuarios: usuarios.rows, empresas: [] };
  for (const empresa of empresas) {
    const { accessToken } = await api(servidor, '/auth/seleccionar-empresa', { empresaId: empresa.id }, token);
    const ruta = `/empresas/${empresa.id}`;
    const diario = await api(servidor, `${ruta}/libro-diario?periodo=${periodo}`, undefined, accessToken);
    const pagar = await api(servidor, `${ruta}/cuentas-por-pagar?estado=TODOS`, undefined, accessToken);
    const cobrar = await api(servidor, `${ruta}/cuentas-por-cobrar?estado=TODOS`, undefined, accessToken);
    assert.equal(pagar.length, 1);
    assert.equal(cobrar.length, 1);
    assert.equal(pagar[0].saldo, empresa.pagar);
    assert.equal(cobrar[0].saldo, empresa.cobrar);
    const indice = empresa.id.replaceAll('-', '');
    const rol = `atlob_r_${indice}`;
    const base = `atlob_e_${indice}`;
    const clave = createHmac('sha256', Buffer.from(secretos.BACKUP_ENCRYPTION_KEY, 'hex')).update(`atlob/postgresql/v1/${rol}`).digest('base64url');
    const rolBase = await consulta(url(rol, clave, puertoPg, base), cliente => cliente.query(`SELECT current_database() AS base, current_user AS rol,
      NOT has_database_privilege(current_user, $1, 'CONNECT') AS sin_control,
      NOT has_database_privilege(current_user, $2, 'CONNECT') AS sin_acceso_ajeno`,
      [baseControl, `atlob_e_${empresas.find(e => e.id !== empresa.id).id.replaceAll('-', '')}`]));
    assert.deepEqual(rolBase.rows[0], { base, rol, sin_control: true, sin_acceso_ajeno: true });
    const huella = hash(readFileSync(join(archivos, empresa.id, 'adjuntos', 'prueba.bin')));
    assert.equal(huella, empresa.huella);
    const asientos = (await consulta(url(admin, claveAdmin, puertoPg, base), cliente => cliente.query(
      "SELECT id, to_char(fecha,'YYYY-MM-DD') AS fecha, numero, estado FROM asientos WHERE estado = 'CONTABILIZADO' ORDER BY id"))).rows;
    assert.equal(asientos.length, 2);
    assert.equal(Object.keys(diario).length > 0, true);
    resultado.empresas.push({ id: empresa.id, pagar: pagar[0].saldo, cobrar: cobrar[0].saldo, asientos, huella,
      diario: hash(JSON.stringify(diario)), aislamiento: rolBase.rows[0].sin_acceso_ajeno });
  }
  return resultado;
}

try {
  const origen = join(raiz, 'postgres-origen');
  const destino = join(raiz, 'postgres-destino');
  const respaldo = join(raiz, 'respaldo', 'postgres');
  const archivosOrigen = join(raiz, 'archivos-origen');
  const archivosRespaldo = join(raiz, 'respaldo', 'adjuntos');
  const archivosDestino = join(raiz, 'archivos-destino');
  mkdirSync(archivosOrigen);
  const pwfile = join(raiz, 'setup.txt');
  writeFileSync(pwfile, `${claveAdmin}\n`, { flag: 'wx' });
  try { binario('initdb', ['-D', origen, '-U', admin, '--auth=scram-sha-256', '--pwfile', pwfile, '--encoding=UTF8', '--locale=C']); }
  finally { rmSync(pwfile, { force: true }); }
  const puertoOrigen = await reservarPuerto();
  await iniciarPg(origen, puertoOrigen, 'origen');
  console.log('Origen PostgreSQL 18 descartable iniciado.');
  await consulta(url(admin, claveAdmin, puertoOrigen, 'postgres'), async cliente => {
    await cliente.query(`CREATE ROLE ${app} LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOBYPASSRLS PASSWORD '${claveApp}'`);
    await cliente.query(`CREATE ROLE ${tecnico} LOGIN NOSUPERUSER CREATEROLE CREATEDB NOBYPASSRLS PASSWORD '${claveTecnico}'`);
    await cliente.query(`CREATE DATABASE ${baseControl} OWNER ${app}`);
    await cliente.query(`REVOKE CONNECT ON DATABASE ${baseControl} FROM PUBLIC`);
  });
  const servidorOrigen = await iniciarErp(puertoOrigen, archivosOrigen, 'origen');
  await api(servidorOrigen, '/setup/inicializar', { nombreEstudio: 'Ensayo de recuperación demo', adminNombre: 'Responsable demo',
    usuario: 'responsable.demo', adminPassword: claveResponsable, adminPasswordConfirm: claveResponsable, mfaRequerido: false });
  const token = await login(servidorOrigen, 'responsable.demo', claveResponsable);
  const empresas = [];
  for (const [i, ruc] of ['20123456786', '20605467807'].entries()) {
    const e = await api(servidorOrigen, '/empresas', { codigoEmpresa: `REC-DEMO-${i + 1}`, ruc,
      razonSocial: `EMPRESA FICTICIA ${i + 1}`, regimenTributario: 'REGIMEN_GENERAL', domicilioFiscal: 'Dirección de demo',
      ejercicio: 2026, metodoInventario: 'PERMANENTE' }, token);
    console.log(`Empresa ${i + 1} aprovisionada.`);
    const { accessToken } = await api(servidorOrigen, '/auth/seleccionar-empresa', { empresaId: e.id }, token);
    const ruta = `/empresas/${e.id}`;
    const anexo = await api(servidorOrigen, `${ruta}/anexos`, { tipoDocumento: '1', numeroDocumento: '99772288',
      razonSocial: 'Anexo ficticio de prueba', tipoEntidad: 'AMBOS' }, accessToken);
    const datos = { periodoId: periodo, fechaEmision: `${periodo}-15`, fechaContable: `${periodo}-15`, fechaVencimiento: `${periodo}-30`,
      tipoComprobante: '01', serie: 'FA91', formaPago: 'CREDITO' };
    const compra = await api(servidorOrigen, `${ruta}/compras`, { ...datos, numero: '1', proveedorId: anexo.id,
      baseGravada: 100 + i * 100, igv: 18 + i * 18, total: 118 + i * 118 }, accessToken);
    const venta = await api(servidorOrigen, `${ruta}/ventas`, { ...datos, numero: '2', clienteId: anexo.id,
      baseGravada: 200 + i * 100, igv: 36 + i * 18, total: 236 + i * 118 }, accessToken);
    const adjunto = randomBytes(i === 0 ? 24 * 1024 * 1024 : 512);
    const rutaAdjunto = join(archivosOrigen, e.id, 'adjuntos', 'prueba.bin');
    mkdirSync(dirname(rutaAdjunto), { recursive: true });
    writeFileSync(rutaAdjunto, adjunto);
    empresas.push({ id: e.id, pagar: compra.total, cobrar: venta.total, huella: hash(adjunto) });
  }
  await api(servidorOrigen, '/usuarios', { nombre: 'Contable demo', usuario: 'contable.demo',
    password: claveColaborador, rolGlobal: 'ASISTENTE_CONTABLE', empresaIds: [empresas[0].id] }, token);
  const anterior = await datosInstalacion(servidorOrigen, puertoOrigen, archivosOrigen, empresas);

  // Se detienen las escrituras del ERP antes de respaldar la base y los adjuntos.
  await pararErp(servidorOrigen);
  const comienzo = Date.now();
  mkdirSync(dirname(respaldo));
  binario('pg_basebackup', ['-h', '127.0.0.1', '-p', String(puertoOrigen), '-U', admin, '-D', respaldo, '-Ft', '-X', 'stream', '--checkpoint=fast', '-w'],
    { env: { ...process.env, PGPASSWORD: claveAdmin } });
  binario('pg_verifybackup', ['-Ft', '-n', respaldo]);
  cpSync(archivosOrigen, archivosRespaldo, { recursive: true, errorOnExist: true });
  console.log(`Respaldo coordinado de clúster y adjuntos verificado en ${Date.now() - comienzo} ms.`);
  await pararPg(origen);

  const inicioRecuperacion = Date.now();
  mkdirSync(destino);
  const extraer = (archivo, carpeta) => {
    const extraccion = spawnSync(esWindows ? 'tar.exe' : 'tar', ['-xf', archivo, '-C', carpeta], { windowsHide: true, timeout: 180000, encoding: 'utf8' });
    assert.equal(extraccion.status, 0, extraccion.stderr);
  };
  extraer(join(respaldo, 'base.tar'), destino);
  if (!esWindows) chmodSync(destino, 0o700);
  const carpetaWal = join(destino, 'pg_wal');
  mkdirSync(carpetaWal, { recursive: true });
  extraer(join(respaldo, 'pg_wal.tar'), carpetaWal);
  binario('pg_verifybackup', ['-m', join(respaldo, 'backup_manifest'), destino]);
  cpSync(archivosRespaldo, archivosDestino, { recursive: true, errorOnExist: true });
  const puertoDestino = await reservarPuerto();
  assert.notEqual(puertoDestino, puertoOrigen);
  await iniciarPg(destino, puertoDestino, 'destino');
  const servidorDestino = await iniciarErp(puertoDestino, archivosDestino, 'destino');
  const restaurado = await datosInstalacion(servidorDestino, puertoDestino, archivosDestino, empresas);
  assert.deepEqual(restaurado, anterior);
  const recuperacionMs = Date.now() - inicioRecuperacion;
  await pararErp(servidorDestino);
  await pararPg(destino);
  await iniciarPg(destino, puertoDestino, 'destino-reinicio');
  const reinicio = await iniciarErp(puertoDestino, archivosDestino, 'destino-reinicio');
  assert.deepEqual(await datosInstalacion(reinicio, puertoDestino, archivosDestino, empresas), anterior);
  console.log(JSON.stringify({ verificado: true, contexto: process.env.GITHUB_ACTIONS === 'true' ? 'máquina virtual de CI, dos clústeres aislados' : 'dos clústeres aislados en el equipo local', recuperacionMs,
    usuarios: anterior.usuarios.length, basesEmpresa: anterior.empresas.length, baseControl: true,
    datos: anterior.empresas.map(({ pagar, cobrar, asientos, huella, diario, aislamiento }) =>
      ({ pagar, cobrar, asientos: asientos.length, huella, diario, aislamiento })), reinicio: true }));
} catch (error) {
  console.error(error.message);
  for (const log of bitacoras.filter(nombre => /[\\/]erp-/.test(nombre))) {
    console.error(relative(raiz, log), readFileSync(log, 'utf8').split('\n').slice(-8).join('\n'));
  }
  for (const log of bitacoras.filter(nombre => /[\\/]postgres-destino/.test(nombre))) {
    const lineas = readFileSync(log, 'utf8').split('\n');
    console.error(relative(raiz, log), [...lineas.slice(0, 16), ...lineas.slice(-10)].join('\n'));
  }
  process.exitCode = 1;
} finally {
  for (const proceso of erpIniciados) await pararErp(proceso);
  for (const carpeta of pgIniciados) try { await pararPg(carpeta); } catch { process.exitCode = 1; }
  if (!pgIniciados.size && dirname(raiz) === resolve(tmpdir()) && /^atlob-recuperacion-demo-/.test(relative(tmpdir(), raiz))) {
    rmSync(raiz, { recursive: true, force: true, maxRetries: 2 });
  }
}
