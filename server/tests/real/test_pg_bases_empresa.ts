import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { generateKeyPairSync, createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import express from 'express';

const periodo = '2026-11';
const fecha = `${periodo}-15`;
const clavePrueba = () => `M5#p_${randomBytes(18).toString('hex')}`;
const rucs = ['2099909038', '2099909039', '2099909040'].map(base => {
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = pesos.reduce((total, peso, i) => total + peso * Number(base[i]), 0);
  return `${base}${(11 - suma % 11) % 10}`;
});

async function levantarApi() {
  const { apiRoutes } = await import('../../routes');
  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.use('/api', apiRoutes);
  const servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const direccion = servidor.address();
  assert(direccion && typeof direccion !== 'string');
  const puerto = direccion.port;

  async function pedir(ruta: string, token?: string, body?: object, estado?: number) {
    const multipart = body instanceof FormData;
    const respuesta = await fetch(`http://127.0.0.1:${puerto}/api${ruta}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Connection: 'close', ...(multipart ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    }).catch((error: unknown) => { throw new Error(`Error de transporte en ${ruta}`, { cause: error }); });
    const json = await respuesta.json();
    if (estado) assert.equal(respuesta.status, estado, `${ruta}: ${json.error || ''}`);
    else assert(respuesta.ok, `${ruta}: HTTP ${respuesta.status} ${json.error || ''}`);
    return json.data ?? json;
  }

  return { pedir, cerrar: () => new Promise<void>((terminar, rechazar) => {
    servidor.close(error => error ? rechazar(error) : terminar());
  }) };
}

type Api = Awaited<ReturnType<typeof levantarApi>>['pedir'];
type DocumentoCartera = { id: string; comprobanteId: string; saldo: number; estado: string };
type DiarioFila = { asientoNumero: string; fecha: string; glosa: string; items: Array<{ codigoCuenta: string; debe: number; haber: number }> };

function formularioRespaldo(archivo: Buffer, campos: Record<string, string>) {
  const formulario = new FormData();
  formulario.set('archivo', new Blob([new Uint8Array(archivo)], { type: 'application/zip' }), 'respaldo-demo.zip');
  for (const [campo, valor] of Object.entries(campos)) formulario.set(campo, valor);
  return formulario;
}

async function iniciarEstudio(api: Api, nombre: string, usuario: string) {
  const password = clavePrueba();
  await api('/setup/inicializar', undefined, {
    nombreEstudio: nombre, adminNombre: 'Responsable de prueba', usuario,
    adminPassword: password, adminPasswordConfirm: password, mfaRequerido: false,
  }, 201);
  const sesion = await api('/auth/login', undefined, { usuario, password });
  assert(sesion.usuario?.id && sesion.accessToken);
  if (usuario === 'responsable-origen') {
    const { licenciaService } = await import('../../services/licenciaService');
    const { emitirLicencia } = await import('../../services/licenciaFirmada');
    const licencia = await licenciaService.obtenerLicencia();
    assert(licencia);
    const claves = generateKeyPairSync('ed25519');
    const directorio = await mkdtemp(join(tmpdir(), 'atlob-puestos-'));
    try {
      process.env.LICENCIA_ARCHIVO = join(directorio, 'prueba.lic');
      process.env.LICENCIA_CLAVE_PUBLICA = join(directorio, 'publica.pem');
      await writeFile(process.env.LICENCIA_ARCHIVO, emitirLicencia({
        instalacion: licencia.id, plan: 'ANUAL', modalidad: 'CENTRAL', maxUsuarios: 5,
      }, claves.privateKey));
      await writeFile(process.env.LICENCIA_CLAVE_PUBLICA, claves.publicKey.export({ type: 'spki', format: 'pem' }));
      const entrar = (numero: number, estado = 200) => api('/auth/login', undefined, { usuario, password, numero }, estado);
      const primera = await entrar(5);
      await entrar(6, 400);
      await api('/auth/perfil', primera.accessToken);
      const segunda = await entrar(5);
      await api('/auth/perfil', primera.accessToken, undefined, 401);
      await api('/auth/refresh', undefined, { refreshToken: primera.refreshToken }, 401);
      const renovada = { ...segunda, ...await api('/auth/refresh', undefined, { refreshToken: segunda.refreshToken }) };
      await api('/auth/perfil', renovada.accessToken);
      const tercera = await entrar(1);
      await api('/auth/perfil', renovada.accessToken);
      const paralelas = await Promise.all([2,3,4].map(numero => entrar(numero)));
      await Promise.all([tercera, ...paralelas, renovada].map(sesion => api('/auth/perfil', sesion.accessToken)));
      await api('/auth/logout', tercera.accessToken, { refreshToken: tercera.refreshToken });
      await api('/auth/perfil', tercera.accessToken, undefined, 401);
      await Promise.all([...paralelas, renovada].map(async sesion => {
        await api('/auth/perfil', sesion.accessToken);
        await api('/auth/logout', sesion.accessToken, {refreshToken: sesion.refreshToken});
      }));
      console.log('Licencia firmada: límite, reemplazo, renovación y cierre verificados.');
    } finally {
      delete process.env.LICENCIA_ARCHIVO;
      delete process.env.LICENCIA_CLAVE_PUBLICA;
      await rm(directorio, { recursive: true });
    }
  }
  return { actor: sesion.usuario.id as string, token: sesion.accessToken as string };
}

async function poblarEmpresa(api: Api, token: string, indice: number) {
  const ruc = rucs[indice];
  const empresa = await api('/empresas', token, {
    codigoEmpresa: `DEMO-B2-${indice}`, ruc, razonSocial: `Empresa Demo ${indice + 1}`,
    regimenTributario: 'MYPE_TRIBUTARIO', domicilioFiscal: 'Av. Demo 100, Lima',
    metodoInventario: 'PERMANENTE', ejercicio: 2026,
  }, 201);
  const credencial = (await api('/auth/seleccionar-empresa', token, { empresaId: empresa.id })).accessToken;
  const ruta = `/empresas/${empresa.id}`;
  const banco = await api(`${ruta}/cuentas-financieras`, credencial, {
    tipo: 'BANCO', banco: 'Banco Demo', numero: `B-00${indice}`, moneda: 'PEN', saldoInicial: 1000, cuentaContableCodigo: '1041',
  });
  const anexo = await api(`${ruta}/anexos`, credencial, {
    tipoDocumento: '1', numeroDocumento: `9990793${indice}`, razonSocial: `Contraparte ${indice + 1}`, tipoEntidad: 'AMBOS',
  });
  const comprobante = {
    periodoId: periodo, fechaEmision: fecha, fechaContable: fecha, fechaVencimiento: `${periodo}-30`,
    tipoComprobante: '01', serie: 'FZ22', numero: `10${indice}`, formaPago: 'CREDITO',
  };
  const multiplicador = indice + 1;
  const compra = await api(`${ruta}/compras`, credencial, {
    ...comprobante, proveedorId: anexo.id, baseGravada: 100 * multiplicador, igv: 18 * multiplicador, total: 118 * multiplicador,
  });
  const venta = await api(`${ruta}/ventas`, credencial, {
    ...comprobante, clienteId: anexo.id, baseGravada: 200 * multiplicador, igv: 36 * multiplicador, total: 236 * multiplicador,
  });
  const porPagar = (await api(`${ruta}/cuentas-por-pagar?estado=TODOS`, credencial)).find((d: DocumentoCartera) => d.comprobanteId === compra.id);
  const porCobrar = (await api(`${ruta}/cuentas-por-cobrar?estado=TODOS`, credencial)).find((d: DocumentoCartera) => d.comprobanteId === venta.id);
  assert(porPagar?.id && porCobrar?.id);
  await api(`${ruta}/aplicaciones-pago`, credencial, {
    fechaPago: fecha, cuentaFinancieraId: banco.id,
    aplicaciones: [{ cuentaPorPagarId: porPagar.id, importe: 118 * multiplicador }],
  });
  await api(`${ruta}/movimientos-tesoreria`, credencial, {
    periodoId: periodo, fecha, cuentaFinancieraId: banco.id, tipo: 'INGRESO', medioPago: '003', anexoId: anexo.id,
    moneda: 'PEN', importe: 60 * multiplicador, glosa: `Cobro parcial de prueba ${indice}`,
    aplicaciones: [{ documentoId: porCobrar.id, importeAplicado: 60 * multiplicador }],
  }, 201);
  const { db } = await import('../../config/database');
  const { archivosEmpresaService } = await import('../../storage/archivosEmpresa');
  await db.withEmpresaTransaction(empresa.id, async client => {
    const { rows: [mes] } = await client.query('SELECT id FROM periodos WHERE empresa_id = $1 AND codigo_periodo = $2', [empresa.id, periodo]);
    assert(mes?.id);
    const { rows: [trabajador] } = await client.query(`INSERT INTO trabajadores (empresa_id,tipo_documento,numero_documento,nombres,apellidos,
      fecha_ingreso,cargo,regimen_laboral,sueldo_base,sistema_pensiones) VALUES ($1,'1',$2,'Trabajo','Prueba','2026-01-01','Asistente','GENERAL',1500,'ONP')
      RETURNING id`, [empresa.id, `9990500${indice}`]);
    const { rows: [planilla] } = await client.query(`INSERT INTO planillas (empresa_id,periodo_id,mes,fecha_calculo,total_ingresos,total_descuentos,
      total_aportes_empleador,total_neto,estado) VALUES ($1,$2,$3,$4,1500,195,135,1305,'CALCULADA') RETURNING id`, [empresa.id, mes.id, periodo, fecha]);
    await client.query(`INSERT INTO planilla_lineas (planilla_id,trabajador_id,sueldo_basico,total_remuneracion,total_descuentos,neto_pagar,detalle_calculo_json)
      VALUES ($1,$2,900,1500,195,1305,$3::jsonb)`, [planilla.id, trabajador.id,JSON.stringify({mensual:{version:1,comisiones:600,totalRemunerativos:600,totalSubsidios:0},revisado:true})]);
    await client.query(`INSERT INTO activos_fijos (empresa_id,codigo_activo,descripcion,categoria,fecha_adquisicion,fecha_inicio_uso)
      VALUES ($1,$2,'Equipo ficticio','EQUIPOS_COMPUTO',$3,$3)`, [empresa.id, `DEMO-ACT-${indice}`, fecha]);
    const {rows:[loteArt]}=await client.query(`INSERT INTO lotes_importacion_articulos_kardex(id,empresa_id,insertados)
      VALUES(gen_random_uuid(),$1,1) RETURNING id`,[empresa.id]);
    const { rows: [articulo] } = await client.query(`INSERT INTO articulos_kardex (empresa_id,codigo_producto,descripcion,stock_actual,costo_unitario_actual,costo_total_valorado,lote_importacion_id)
      VALUES ($1,$2,'Producto ficticio',5,20,100,$3) RETURNING id`, [empresa.id, `DEMO-ART-${indice}`,loteArt.id]);
    await client.query(`INSERT INTO movimientos_kardex (empresa_id,producto_id,periodo,fecha,cantidad_entrada,costo_unitario_entrada,
      costo_total_entrada,saldo_cantidad,saldo_costo_unitario,saldo_costo_total) VALUES ($1,$2,$3,$4,5,20,100,5,20,100)`,
    [empresa.id, articulo.id, periodo, fecha]);
    await client.query(`INSERT INTO recibos_honorarios (empresa_id,periodo_id,proveedor_id,serie,numero,fecha_emision,importe_bruto,
      neto_pagar,glosa,estado) VALUES ($1,$2,$3,'E001',$4,$5,140,140,'Honorario ficticio','BORRADOR')`,
    [empresa.id, mes.id, anexo.id, `300${indice}`, fecha]);
    await client.query(`UPDATE periodos SET estado='CERRADO' WHERE empresa_id=$1 AND codigo_periodo='2026-10'`, [empresa.id]);
  });
  const archivos = [
    ['adjuntos','evidencia.txt', `Documento de prueba ${indice}`],
    ['xml','comprobante.xml', `<comprobante><prueba>${indice}</prueba></comprobante>`],
    ['cdr','recepcion.xml', `<recepcion><prueba>${indice}</prueba></recepcion>`],
    ['pdf','boleta.pdf', `%PDF-1.4\n% Evidencia ${indice}\n%%EOF\n`],
    ['txt','libro.txt', `Prueba de exportación ${indice}\r\n`],
  ];
  for (const [carpeta, nombre, contenido] of archivos) {
    archivosEmpresaService.guardarArchivo(empresa.id, carpeta, nombre, Buffer.from(contenido));
  }
  return { id: empresa.id as string, ruc, compra: compra.id as string, credencial };
}

async function leerEmpresa(api: Api, empresaId: string, token: string) {
  const ruta = `/empresas/${empresaId}`;
  const { db, conContextoEmpresa } = await import('../../config/database');
  const { authJwtService } = await import('../../services/authJwtService');
  const { archivosEmpresaService } = await import('../../storage/archivosEmpresa');
  const usuario = authJwtService.verificarAccessToken(token).sub;
  const diario = await api(`${ruta}/libro-diario?periodo=${periodo}`, token);
  const balance = await api(`${ruta}/balance-comprobacion?periodo=${periodo}`, token);
  const porPagar = await api(`${ruta}/cuentas-por-pagar?estado=TODOS`, token);
  const porCobrar = await api(`${ruta}/cuentas-por-cobrar?estado=TODOS`, token);
  const bancos = await api(`${ruta}/cuentas-financieras`, token);
  const persistencia = await conContextoEmpresa(empresaId, usuario, () => db.query(`SELECT current_database() AS base,
      (SELECT estado FROM periodos WHERE empresa_id=$1 AND codigo_periodo='2026-10') AS mes_cerrado,
      (SELECT COUNT(*)::int FROM activos_fijos WHERE empresa_id=$1) AS activos,
      (SELECT SUM(saldo_costo_total)::text FROM movimientos_kardex WHERE empresa_id=$1) AS kardex,
      (SELECT SUM(neto_pagar)::text FROM recibos_honorarios WHERE empresa_id=$1) AS honorarios,
      (SELECT SUM(l.neto_pagar)::text FROM planilla_lineas l JOIN planillas p ON p.id=l.planilla_id WHERE p.empresa_id=$1) AS planilla,
      (SELECT jsonb_agg(l.detalle_calculo_json->'mensual' ORDER BY l.total_remuneracion) FROM planilla_lineas l JOIN planillas p ON p.id=l.planilla_id WHERE p.empresa_id=$1) AS conceptos_mensuales`, [empresaId]));
  const { base, ...datos } = persistencia.rows[0];
  const { empresaId: _empresaBalance, ...balanceContable } = balance;
  const archivos = archivosEmpresaService.listarArchivosExportables(empresaId);
  return { base, datos, balanceContable, diario: {
    totalDebe: diario.totalDebe, totalHaber: diario.totalHaber, cuadra: diario.estaBalanceado,
    asientos: diario.asientos.map((a: DiarioFila) => [a.asientoNumero, a.fecha, a.glosa,
      a.items.map(r => [r.codigoCuenta, r.debe, r.haber])]),
  }, cartera: { porPagar: porPagar.map((r: DocumentoCartera) => [r.saldo, r.estado]), porCobrar: porCobrar.map((r: DocumentoCartera) => [r.saldo, r.estado]),
    bancos: bancos.map((r: { numero: string; saldoActual: number }) => [r.numero, r.saldoActual]) },
  archivos: Object.fromEntries(archivos.map(archivo => [`${archivo.carpeta}/${archivo.nombre}`, archivo.hashSha256])) };
}

function datosEmpresa(evidencia: Awaited<ReturnType<typeof leerEmpresa>>) {
  const { base: _base, archivos, ...datos } = evidencia;
  return { ...datos, archivos: Object.fromEntries(Object.entries(archivos).filter(([nombre]) =>
    ['adjuntos/evidencia.txt', 'xml/comprobante.xml', 'cdr/recepcion.xml', 'pdf/boleta.pdf', 'txt/libro.txt'].includes(nombre))) };
}

async function reinicio() {
  const { initializeDatabase, closeDatabase } = await import('../../config/database');
  const entrada = JSON.parse(readFileSync(0, 'utf8'));
  await initializeDatabase();
  const api = await levantarApi();
  try {
    await api.pedir(`/e/${entrada.empresa}/verificar-acceso`, entrada.token);
    const resultado = await leerEmpresa(api.pedir, entrada.empresa, entrada.token);
    assert.equal(resultado.base, entrada.base);
    assert.deepEqual(datosEmpresa(resultado), entrada.datos);
  } finally {
    await api.cerrar();
    await closeDatabase();
  }
}

async function lectorActivo() {
  const { db, conContextoEmpresa, initializeDatabase, closeDatabase } = await import('../../config/database');
  await initializeDatabase();
  process.stdout.write('LECTOR_LISTO\n');
  try {
    const fragmentos: Buffer[] = [];
    for await (const fragmento of process.stdin) fragmentos.push(fragmento);
    const entrada = JSON.parse(Buffer.concat(fragmentos).toString('utf8'));
    const { rows: [lectura] } = await conContextoEmpresa(entrada.empresa, entrada.usuario, () =>
      db.query('SELECT current_database() AS base, (SELECT count(*)::int FROM comprobantes_compra WHERE empresa_id=$1) AS compras',
        [entrada.empresa]));
    assert.deepEqual(lectura, { base: entrada.base, compras: 1 });
  } finally {
    await closeDatabase();
  }
}

async function interrumpirRestauracion(despuesDelCommit: boolean) {
  const { db, initializeDatabase, closeDatabase } = await import('../../config/database');
  const { archivosEmpresaService } = await import('../../storage/archivosEmpresa');
  const { restaurarEmpresaNueva } = await import('../../services/trasladoEmpresaService');
  const entrada = JSON.parse(readFileSync(0, 'utf8'));
  await initializeDatabase();
  if (despuesDelCommit) {
    const conectarControl = db.getControlClient.bind(db);
    db.getControlClient = async () => {
      const cliente = await conectarControl();
      const consultar = cliente.query;
      cliente.query = ((consulta: unknown, ...args: unknown[]) => {
        if (typeof consulta === 'string' && /^\s*INSERT INTO usuario_empresa\b/i.test(consulta)) process.exit(69);
        return Reflect.apply(consultar, cliente, [consulta, ...args]);
      }) as typeof cliente.query;
      return cliente;
    };
  } else {
    const publicar = archivosEmpresaService.publicarRestauracion;
    archivosEmpresaService.publicarRestauracion = function (empresaId, id) {
      publicar.call(this, empresaId, id);
      process.exit(68);
    };
  }
  try {
    await restaurarEmpresaNueva({ ...entrada, archivo: Buffer.from(entrada.archivo, 'base64') });
    throw new Error('La prueba no alcanzó el punto de interrupción de la restauración');
  } finally {
    await closeDatabase();
  }
}

async function ejecutar() {
  const urlAdmin = process.env.TEST_ADMIN_DATABASE_URL;
  assert(urlAdmin, 'Configure TEST_ADMIN_DATABASE_URL con un clúster PostgreSQL descartable');
  const destino = new URL(urlAdmin);
  assert(['postgresql:', 'postgres:'].includes(destino.protocol) && ['localhost', '127.0.0.1'].includes(destino.hostname) && destino.pathname === '/postgres',
    'La prueba requiere un clúster local de prueba');
  const { closeDatabase, conContextoEmpresa, db, initializeDatabase } = await import('../../config/database');
  const { runMigrations } = await import('../../db/migrate');
  const { backupEmpresaService } = await import('../../services/backupEmpresaService');
  const admin = new Pool({ connectionString: urlAdmin, connectionTimeoutMillis: 5000 });
  delete process.env.EMPRESA_DATABASE_PROVISION_URL;
  const trabajo = await mkdtemp(join(tmpdir(), 'atlob-b2-bases-'));
  const prefijo = `atlob_test_${randomBytes(6).toString('hex')}`;
  const bases = ['control', 'b', 'control_destino', 'restaurada', 'restaurada_interrumpida'].map(sufijo => ({
    nombre: `${prefijo}_${sufijo}`, rol: `${prefijo}_${sufijo}_app`,
    acceso: randomBytes(24).toString('hex'),
  }));
  const creadas: typeof bases = [];
  const automaticas: Array<{ base: string; rol: string; referencia: string }> = [];
  const rolTecnico = `${prefijo}_preparacion`;
  const claveTecnica = randomBytes(24).toString('hex');
  const urlTecnica = new URL(urlAdmin);
  urlTecnica.username = rolTecnico;
  urlTecnica.password = claveTecnica;
  const url = (base: typeof bases[number]) => {
    const conexion = new URL(urlAdmin);
    conexion.username = base.rol;
    conexion.password = base.acceso;
    conexion.pathname = `/${base.nombre}`;
    return conexion.toString();
  };
  delete process.env.EMPRESA_DATABASE_CONFIG;
  const [origen, baseB, receptor, baseNueva, baseInterrumpida] = bases;
  const aliasA = 'AUTOMATICA';
  const aliasB = 'EMPRESA_DATABASE_URL_B2_B';
  const aliasNueva = 'EMPRESA_DATABASE_URL_B2_NUEVA';
  const aliasInterrumpida = 'EMPRESA_DATABASE_URL_B2_INTERRUPCION';
  let servidor: Awaited<ReturnType<typeof levantarApi>> | undefined;
  let lector: ReturnType<typeof arrancarLector> | undefined;
  try {
    await admin.query(`CREATE ROLE ${rolTecnico} LOGIN CREATEDB CREATEROLE NOSUPERUSER NOBYPASSRLS PASSWORD '${claveTecnica}'`);
    for (const base of bases) {
      await admin.query(`CREATE ROLE ${base.rol} LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOBYPASSRLS PASSWORD '${base.acceso}'`);
      creadas.push(base);
      await admin.query(`CREATE DATABASE ${base.nombre} OWNER ${base.rol}`);
      await admin.query(`REVOKE CONNECT ON DATABASE ${base.nombre} FROM PUBLIC`);
      if (base !== baseB) {
        process.env.DATABASE_URL = url(base);
        await initializeDatabase();
        try { await runMigrations(); } finally { await closeDatabase(); }
      }
    }
    process.env[aliasB] = url(baseB);
    process.env[aliasNueva] = url(baseNueva);
    process.env[aliasInterrumpida] = url(baseInterrumpida);
    process.env.DATABASE_URL = url(origen);
    process.env.EMPRESA_STORAGE_ROOT = join(trabajo, 'origen');
    await initializeDatabase();
    servidor = await levantarApi();
    const api = servidor.pedir;
    const original = await iniciarEstudio(api, 'Estudio de origen demo', 'responsable-origen');
    const empresaA = await poblarEmpresa(api, original.token, 0);
    const empresaB = await poblarEmpresa(api, original.token, 1);
    const rutaCsv = `/importacion/empresas/${empresaA.id}`;
    const csvTrabajadores = 'tipo_doc,numero_doc,nombres,apellido_paterno,cargo,regimen_pensionario,sueldo_basico,asignacion_familiar\n' +
      '1,88556677,Persona,Prueba,Contador,AFP_INTEGRA,1650.50,SI\n';
    const csvVista = await api(`${rutaCsv}/analizar`, empresaA.credencial, { tipoMaestro: 'TRABAJADORES', contenidoTexto: csvTrabajadores });
    const csvResultado = await api(`${rutaCsv}/confirmar`, empresaA.credencial, { loteId: csvVista.loteId });
    assert.equal(csvResultado.insertados, 1);
    const trabajadorCsv = await conContextoEmpresa(empresaA.id, original.actor, async () =>
      (await db.query(`SELECT id,nombres,apellidos,sistema_pensiones,afp_administradora,sueldo_base,cargas_familiares
        FROM trabajadores WHERE empresa_id=$1 AND numero_documento='88556677'`, [empresaA.id])).rows[0]);
    assert(trabajadorCsv, 'La confirmación debe crear el trabajador en PostgreSQL.');
    assert.deepEqual({ ...trabajadorCsv, id: undefined }, { id: undefined, nombres: 'Persona', apellidos: 'Prueba',
      sistema_pensiones: 'AFP', afp_administradora: 'INTEGRA', sueldo_base: '1650.50', cargas_familiares: 1 });
    const csvReintento = await api(`${rutaCsv}/confirmar`, empresaA.credencial, { loteId: csvVista.loteId });
    assert.deepEqual(csvReintento, csvResultado);
    const csvOtraEmpresa = await api(`/importacion/empresas/${empresaB.id}/historial`, empresaB.credencial);
    assert.equal(csvOtraEmpresa.length, 1);
    assert.equal(csvOtraEmpresa[0].tipoMaestro, 'ARTICULOS');
    assert.equal(csvOtraEmpresa[0].empresaId, empresaB.id);
    assert.equal(csvOtraEmpresa[0].idsRegistros.length, 1);
    const { identidadBaseAutomatica } = await import('../../config/aprovisionarBaseEmpresa');
    const baseA = identidadBaseAutomatica(empresaA.id);
    automaticas.push(baseA);
    assert.equal((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [baseA.base])).rowCount, 0);
    const passwordCifrado = clavePrueba();
    const respaldoInterrupcion = await conContextoEmpresa(empresaA.id, original.actor, () =>
      backupEmpresaService.generarBackupZip(empresaA.id, 'MANUAL', original.actor, passwordCifrado));
    assert(respaldoInterrupcion.archivoZipBuffer);
    const { archivosEmpresaService } = await import('../../storage/archivosEmpresa');
    const nombreAdjunto = 'evidencia-de-volumen.bin';
    const datoGrande = randomBytes(32 * 1024 * 1024);
    const huellaAdjunto = createHash('sha256').update(datoGrande).digest('hex');
    archivosEmpresaService.guardarArchivo(empresaA.id, 'adjuntos', nombreAdjunto, datoGrande);
    const fotoA = await leerEmpresa(api, empresaA.id, empresaA.credencial);
    const fotoB = await leerEmpresa(api, empresaB.id, empresaB.credencial);
    assert.equal(fotoA.base, origen.nombre);
    assert.equal(fotoB.base, origen.nombre);
    assert.equal(fotoA.diario.cuadra, true);
    assert(fotoA.diario.totalDebe > 0 && fotoA.diario.asientos.length >= 4);
    assert.deepEqual(fotoA.cartera, { porPagar: [[0,'CANCELADO']], porCobrar: [[176,'PARCIAL']], bancos: [['B-000',942]] });
    assert.deepEqual(fotoA.datos, { mes_cerrado: 'CERRADO', activos: 1, kardex: '100.00', honorarios: '140.00', planilla: '1305.00', conceptos_mensuales:[{version:1,comisiones:600,totalRemunerativos:600,totalSubsidios:0}] });
    const respaldo = await conContextoEmpresa(empresaA.id, original.actor, () =>
      backupEmpresaService.generarBackupZip(empresaA.id, 'MANUAL', original.actor, passwordCifrado));
    assert(respaldo.archivoZipBuffer);
    const archivo = respaldo.archivoZipBuffer;
    assert(archivo.length > 30 * 1024 * 1024, 'Debe superar tanto el antiguo límite del cliente como el límite JSON');
    const respaldoB = await conContextoEmpresa(empresaB.id, original.actor, () =>
      backupEmpresaService.generarBackupZip(empresaB.id, 'MANUAL', original.actor, passwordCifrado));
    assert(respaldoB.archivoZipBuffer);
    const manifiesto = backupEmpresaService.verificarIntegridadBackup(archivo, passwordCifrado).manifest;
    assert(manifiesto.archivos['tablas/auditoria_log.ndjson'].lineas > 0, 'La restauración debe preservar evidencia de una cadena real');
    assert(!manifestIncluyeControl(manifiesto.archivos));
    const rutaCopias = `/empresas/${empresaA.id}/backups`;
    const verificadoGrande = await api(`${rutaCopias}/verificar`, empresaA.credencial, formularioRespaldo(archivo, { passwordCifrado }));
    assert(verificadoGrande.valida);
    const reemplazado = await api(`${rutaCopias}/restaurar`, empresaA.credencial,
      formularioRespaldo(archivo, { confirmacionRuc: empresaA.ruc, passwordCifrado }));
    assert(reemplazado.exito);
    assert.deepEqual(datosEmpresa(await leerEmpresa(api, empresaA.id, empresaA.credencial)), datosEmpresa(fotoA));
    console.log('Origen verificado: dos empresas, compras y ventas contabilizadas, cartera, planilla, período y archivos.');

    const { migrarEmpresaABase, recuperarTrasladosEmpresas, restaurarEmpresaNueva } = await import('../../services/trasladoEmpresaService');
    process.env.EMPRESA_DATABASE_PROVISION_URL = urlTecnica.toString();
    const { BLOQUEO_MANTENIMIENTO_EMPRESAS } = await import('../../config/almacenamientoEmpresas');
    const servicioActivo = await db.getControlClient();
    try {
      await servicioActivo.query('SELECT pg_advisory_lock_shared($1)', [BLOQUEO_MANTENIMIENTO_EMPRESAS]);
      await assert.rejects(migrarEmpresaABase({ empresaId: empresaA.id, usuarioId: original.actor, alias: aliasA }), /MIGRACION_REQUIERE_SERVIDOR_DETENIDO/);
    } finally {
      servicioActivo.release(true);
    }
    await assert.rejects(migrarEmpresaABase({ empresaId: empresaA.id, usuarioId: randomUUID(), alias: aliasA }));
    const migracionA = await migrarEmpresaABase({ empresaId: empresaA.id, usuarioId: original.actor, alias: aliasA });
    const compartidaDuranteTransicion = await leerEmpresa(api, empresaB.id, empresaB.credencial);
    assert.equal(compartidaDuranteTransicion.base, origen.nombre, 'Una base nueva no debe cortar el acceso a las empresas aún no trasladadas');
    assert.deepEqual(datosEmpresa(compartidaDuranteTransicion), datosEmpresa(fotoB));
    const migracionB = await migrarEmpresaABase({ empresaId: empresaB.id, usuarioId: original.actor, alias: aliasB });
    assert.equal(migracionA.empresaId, empresaA.id);
    assert.equal(migracionB.empresaId, empresaB.id);
    assert(migracionA.registrosRestaurados > 0 && migracionB.registrosRestaurados > 0);
    await closeDatabase();
    await initializeDatabase();
    const [trasladoA, trasladoB] = await Promise.all([leerEmpresa(api, empresaA.id, empresaA.credencial), leerEmpresa(api, empresaB.id, empresaB.credencial)]);
    assert.equal(trasladoA.base, baseA.base);
    assert.equal(trasladoB.base, baseB.nombre);
    const { rows: [privilegios] } = await admin.query(`SELECT rolcreatedb, rolcreaterole, rolbypassrls, rolsuper,
      has_database_privilege(rolname,$2,'CONNECT') AS acceso_control, has_database_privilege(rolname,$3,'CONNECT') AS acceso_empresa_b
      FROM pg_roles WHERE rolname=$1`, [baseA.rol, origen.nombre, baseB.nombre]);
    assert.deepEqual(privilegios, { rolcreatedb: false, rolcreaterole: false, rolbypassrls: false, rolsuper: false,
      acceso_control: false, acceso_empresa_b: false });
    assert.deepEqual(datosEmpresa(trasladoA), datosEmpresa(fotoA));
    assert.deepEqual(datosEmpresa(trasladoB), datosEmpresa(fotoB));
    await conContextoEmpresa(empresaA.id, original.actor, async () => {
      assert.equal((await db.query('SELECT current_database() AS base')).rows[0].base, baseA.base);
      assert.equal((await db.query('SELECT 1 FROM asientos WHERE empresa_id=$1', [empresaB.id])).rowCount, 0);
      assert.equal((await db.queryControl('SELECT current_database() AS base')).rows[0].base, origen.nombre);
      await assert.rejects(db.getClient(empresaB.id), /CONTEXTO_EMPRESA_INCOMPATIBLE/);
    });
    await assert.rejects(restaurarEmpresaNueva({ archivo, confirmacionRuc: empresaA.ruc, usuarioId: original.actor, alias: aliasNueva, passwordCifrado }),
      /EMPRESA_RUC_YA_EXISTE/);
    await comprobarRechazoConexionCruzada(url(baseB), baseA.base);
    verificarReinicio({ empresa: empresaA.id, token: empresaA.credencial, base: baseA.base, datos: datosEmpresa(fotoA) });
    console.log('Migración verificada: bases separadas, permisos de conexión y datos de origen conservados.');
    const { actualizarEsquemasInstalacion } = await import('../../db/actualizarEsquemas');
    await closeDatabase();
    const baseAnterior = new Pool({ connectionString: url(baseB),max:1 });
    const controlActualizacion = new Pool({ connectionString: url(origen) });
    const bloqueoActualizacion = await controlActualizacion.connect();
    try {
      // Reproducir el esquema inmediatamente anterior a esta entrega, con un historial que sea prefijo válido.
      await baseAnterior.query("SELECT set_config('app.empresa_id',$1,false)",[empresaB.id]);
      assert.equal(Number((await baseAnterior.query("SELECT count(*) total FROM notas_estados_financieros")).rows[0].total),0);
      await baseAnterior.query(`ALTER TABLE activos_fijos DROP COLUMN depreciable,
          DROP COLUMN fecha_corte_depreciacion_inicial,DROP COLUMN version;
        ALTER TABLE centros_costo DROP CONSTRAINT centros_costo_superior_id_fkey,
          ADD CONSTRAINT centros_costo_superior_id_fkey FOREIGN KEY(superior_id) REFERENCES centros_costo(id) ON DELETE RESTRICT;
        ALTER TABLE centros_costo DROP CONSTRAINT centros_costo_empresa_superior_key;
        DELETE FROM schema_migrations WHERE nombre IN ('schema_activos_configuracion.sql','schema_centros_integridad.sql')`);
      await assert.rejects(initializeDatabase(), { code: 'MIGRATIONS_PENDING' });
      await bloqueoActualizacion.query('SELECT pg_advisory_lock_shared($1)', [BLOQUEO_MANTENIMIENTO_EMPRESAS]);
      await assert.rejects(actualizarEsquemasInstalacion(), /MIGRACION_REQUIERE_SERVIDOR_DETENIDO/);
      await bloqueoActualizacion.query('SELECT pg_advisory_unlock_shared($1)', [BLOQUEO_MANTENIMIENTO_EMPRESAS]);
      await baseAnterior.query(`INSERT INTO schema_migrations (nombre,sha256) VALUES ('schema_desconocida.sql',repeat('0',64))`);
      await assert.rejects(actualizarEsquemasInstalacion(), { code: 'MIGRATIONS_INVALID' });
      await baseAnterior.query(`DELETE FROM schema_migrations WHERE nombre='schema_desconocida.sql'`);
      await actualizarEsquemasInstalacion();
    } finally {
      bloqueoActualizacion.release(true);
      await Promise.all([baseAnterior.end(), controlActualizacion.end()]);
    }
    await initializeDatabase();
    assert.deepEqual(datosEmpresa(await leerEmpresa(api, empresaB.id, empresaB.credencial)), datosEmpresa(fotoB));
    console.log('Esquema anterior actualizado bajo mantenimiento exclusivo; datos de la empresa conservados.');

    const nuevaDesdeAlta = await api('/empresas', original.token, {
      codigoEmpresa: 'DEMO-ALTA-AUTO', ruc: rucs[2], razonSocial: 'Empresa nueva en base automática',
      regimenTributario: 'MYPE_TRIBUTARIO', domicilioFiscal: 'Av. Demo 100, Lima', metodoInventario: 'PERMANENTE', ejercicio: 2026,
    }, 201);
    const destinoAlta = identidadBaseAutomatica(nuevaDesdeAlta.id);
    automaticas.push(destinoAlta);
    const credencialAlta = (await api('/auth/seleccionar-empresa', original.token, { empresaId: nuevaDesdeAlta.id })).accessToken;
    await conContextoEmpresa(nuevaDesdeAlta.id, original.actor, async () => {
      const { rows: [resultado] } = await db.query(`SELECT current_database() AS base,
        (SELECT count(*)::int FROM periodos) AS periodos, (SELECT count(*)::int FROM plan_cuentas) AS cuentas`);
      assert.equal(resultado.base, destinoAlta.base);
      assert.equal(resultado.periodos, 14);
      assert(resultado.cuentas > 1000);
    });
    console.log('Alta empresarial aprovisionó su base y dejó disponibles el ejercicio y el plan contable.');

    const subdiariosAlta = await api(`/empresas/${nuevaDesdeAlta.id}/subdiarios`, credencialAlta);
    const subdiarioId = subdiariosAlta.find((subdiario: { codigo: string }) => subdiario.codigo === '10')?.id;
    assert(subdiarioId);
    const rutaDiario = `/empresas/${nuevaDesdeAlta.id}/libro-diario/importacion`;
    const fuenteDiario = (monto: string) => [
      ['M1', '1041', monto, '0.00'], ['M2', '5011', '0.00', monto],
    ].map(([secuencia, cuenta, debe, haber]) => ['20261100', 'CUO-DEMO-EXTERNO', secuencia, cuenta, '', '', 'PEN', '', '', '', '', '',
      '15/11/2026', '', '', 'Migración demostrativa', '', debe, haber, '', '1'].join('|') + '|').join('\r\n');
    const datosDiario = { archivos: [{ nombre: 'diario-demo.txt', base64: Buffer.from(fuenteDiario('50.25')).toString('base64') }],
      periodo, subdiarioId };
    await api(`${rutaDiario}/analizar`, undefined, datosDiario, 401);
    const diagnosticoDiario = await api(`${rutaDiario}/analizar`, credencialAlta, datosDiario);
    assert.equal(diagnosticoDiario.vista.nuevos, 1);
    assert.equal(diagnosticoDiario.vista.bloqueado, false);
    assert.equal(diagnosticoDiario.vista.totalDebe, '50.25');
    await api(`${rutaDiario}/confirmar`, credencialAlta,
      { ...datosDiario, huella: '0'.repeat(64), confirmacionRuc: rucs[2] }, 422);
    const confirmadaDiario = await api(`${rutaDiario}/confirmar`, credencialAlta,
      { ...datosDiario, huella: diagnosticoDiario.vista.huella, confirmacionRuc: rucs[2] });
    assert.equal(confirmadaDiario.guardados, 1);
    const repetidaDiario = await api(`${rutaDiario}/analizar`, credencialAlta, datosDiario);
    assert.equal(repetidaDiario.vista.repetidos, 1);
    const modificadaDiario = await api(`${rutaDiario}/analizar`, credencialAlta, { ...datosDiario,
      archivos: [{ nombre: 'diario-demo.txt', base64: Buffer.from(fuenteDiario('51.25')).toString('base64') }] });
    assert.deepEqual(modificadaDiario.vista.conflictos, ['CUO-DEMO-EXTERNO']);
    await conContextoEmpresa(nuevaDesdeAlta.id, original.actor, async () => {
      const { rows } = await db.query(`SELECT a.estado,a.numero,sum(d.debe)::text AS debe,sum(d.haber)::text AS haber
        FROM asientos a JOIN asiento_detalle d ON d.empresa_id=a.empresa_id AND d.asiento_id=a.id
        WHERE a.empresa_id=$1 AND a.cuo='CUO-DEMO-EXTERNO' GROUP BY a.estado,a.numero`, [nuevaDesdeAlta.id]);
      assert.deepEqual(rows, [{ estado: 'BORRADOR', numero: null, debe: '50.25', haber: '50.25' }]);
    });
    console.log('Diario externo revisado y guardado en su base como borrador sin duplicación ni correlativo consumido.');

    const { ejecutarRespaldosProgramados, leerProgramacionRespaldo, programarRespaldo } = await import('../../services/respaldoProgramadoService');
    const claveProgramada = clavePrueba();
    const programa = { hora: '03:30', zona: 'America/Lima', clave: claveProgramada };
    await assert.rejects(programarRespaldo(empresaA.id, randomUUID(), programa), /PERMISO_INSUFICIENTE/);
    const configurada = await programarRespaldo(empresaA.id, original.actor, programa);
    assert.equal(configurada.hora, programa.hora);
    assert.equal(configurada.zona, programa.zona);
    assert(!JSON.stringify(configurada).includes(claveProgramada) && !('clave_cifrada' in configurada));
    const anteriorB = backupEmpresaService.listarBackupsEmpresa(empresaB.id).map(item => item.id);
    await db.queryControl("UPDATE respaldo_programacion SET proxima=now()-interval '1 minute' WHERE empresa_id=$1", [empresaA.id]);
    await Promise.all([ejecutarRespaldosProgramados(), ejecutarRespaldosProgramados()]);
    const programados = backupEmpresaService.listarBackupsEmpresa(empresaA.id).filter(item => item.origen === 'PROGRAMADO');
    assert.equal(programados.length, 1, 'Dos ejecutores concurrentes deben generar una sola copia');
    const programado = backupEmpresaService.obtenerBackupParaDescarga(empresaA.id, programados[0].id);
    assert(programado?.archivoZipBuffer);
    assert(backupEmpresaService.verificarIntegridadBackup(programado.archivoZipBuffer, claveProgramada).valida);
    assert.deepEqual(backupEmpresaService.listarBackupsEmpresa(empresaB.id).map(item => item.id), anteriorB);
    await closeDatabase();
    await initializeDatabase();
    const persistida = await leerProgramacionRespaldo(empresaA.id);
    assert.equal(persistida.ultimoResultado, 'COMPLETADO');
    assert(persistida.ultimaEjecucion && new Date(persistida.proxima).getTime() > Date.now());
    assert.equal(await leerProgramacionRespaldo(empresaB.id), null);

    await closeDatabase();
    process.env.DATABASE_URL = url(receptor);
    process.env.EMPRESA_STORAGE_ROOT = join(trabajo, 'receptor');
    await initializeDatabase();
    const nuevoEstudio = await iniciarEstudio(api, 'Estudio receptor demo', 'responsable-receptor');
    assert.notEqual(nuevoEstudio.actor, original.actor);
    const datosRestore = { archivo, confirmacionRuc: empresaA.ruc, usuarioId: nuevoEstudio.actor, alias: aliasNueva, passwordCifrado };
    const camposRestauracion = { confirmacionRuc: empresaA.ruc, alias: 'AUTOMATICA', passwordCifrado };
    const previa = await api('/respaldos/empresa-nueva/vista-previa', nuevoEstudio.token, formularioRespaldo(archivo, { passwordCifrado }));
    assert.equal(previa.ruc, empresaA.ruc);
    assert.equal(previa.conflictoRuc, false);
    assert(previa.bases.includes(aliasNueva));
    assert(previa.bases.includes('AUTOMATICA'));
    assert.equal(previa.tablas['tablas/asientos.ndjson'], manifiesto.archivos['tablas/asientos.ndjson'].lineas);
    assert.equal((await db.queryControl('SELECT id FROM empresas')).rowCount, 0);
    assert.equal((await db.withUsuarioTransaction(nuevoEstudio.actor, client =>
      client.query("SELECT 1 FROM auditoria WHERE empresa_id IS NULL AND tabla_afectada='vista_previa_respaldo' AND registro_id=$1", [empresaA.id]))).rowCount, 1);
    const alterado = Buffer.from(archivo);
    alterado[alterado.length - 8] ^= 1;
    await assert.rejects(restaurarEmpresaNueva({ ...datosRestore, archivo: alterado }), /BACKUP_RECHAZADO/);
    await assert.rejects(restaurarEmpresaNueva({ ...datosRestore, archivo: archivo.subarray(0, archivo.length - 24) }), /BACKUP_RECHAZADO/);
    await assert.rejects(restaurarEmpresaNueva({ ...datosRestore, passwordCifrado: 'clave incorrecta' }), /BACKUP_RECHAZADO/);
    await assert.rejects(restaurarEmpresaNueva({ ...datosRestore, confirmacionRuc: empresaB.ruc }), /RUC_CONFIRMACION_INCORRECTA/);
    assert.equal((await db.queryControl('SELECT id FROM empresas')).rowCount, 0);
    const candidato = new Pool({ connectionString: url(baseNueva) });
    try { assert.equal((await candidato.query('SELECT id FROM empresas')).rowCount, 0); } finally { await candidato.end(); }

    const interrumpida = ejecutarProceso('--interrumpir', { ...datosRestore, archivo: respaldoInterrupcion.archivoZipBuffer.toString('base64') });
    assert.ifError(interrumpida.error);
    assert.equal(interrumpida.status, 68, interrumpida.stderr || interrumpida.stdout);
    const pendientes = archivosEmpresaService.restauracionesPendientes();
    assert.equal(pendientes.length, 1);
    assert.equal((await db.queryControl("SELECT id FROM empresas WHERE is_active")).rowCount, 0);
    await closeDatabase();
    await initializeDatabase();
    await recuperarTrasladosEmpresas();
    assert.equal((await db.queryControl('SELECT id FROM empresas')).rowCount, 0);
    assert.equal(archivosEmpresaService.restauracionesPendientes().length, 0);
    assert.equal(archivosEmpresaService.listarArchivosExportables(pendientes[0].empresaId).length, 0);
    console.log('Interrupción tras publicar archivos recuperada; la reserva de empresa se revirtió.');

    lector = arrancarLector();
    await lector.listo;
    const confirmada = ejecutarProceso('--interrumpir-confirmada', {
      archivo: respaldoB.archivoZipBuffer.toString('base64'), confirmacionRuc: empresaB.ruc,
      usuarioId: nuevoEstudio.actor, alias: aliasInterrumpida, passwordCifrado,
    });
    assert.ifError(confirmada.error);
    assert.equal(confirmada.status, 69, confirmada.stderr || confirmada.stdout);
    const { rows: [reserva] } = await db.queryControl(`SELECT e.id, e.is_active, a.estado FROM empresas e
      JOIN almacenamiento_empresas a ON a.empresa_id=e.id WHERE a.variable_entorno=$1`, [aliasInterrumpida]);
    assert(reserva?.id);
    assert.deepEqual([reserva.is_active, reserva.estado], [false, 'PREPARANDO_RESTAURACION']);
    const confirmado = new Pool({ connectionString: url(baseInterrumpida) });
    try {
      assert.equal((await confirmado.query('SELECT 1 FROM empresas WHERE id=$1', [reserva.id])).rowCount, 1);
    } finally {
      await confirmado.end();
    }
    await closeDatabase();
    await initializeDatabase();
    await recuperarTrasladosEmpresas();
    await recuperarTrasladosEmpresas();
    const membresiasRecuperadas = await db.withUsuarioTransaction(nuevoEstudio.actor, client =>
      client.query("SELECT usuario_id FROM usuario_empresa WHERE empresa_id=$1 AND estado='ACTIVO'", [reserva.id]));
    assert.deepEqual(membresiasRecuperadas.rows, [{ usuario_id: nuevoEstudio.actor }]);
    const tokenRecuperado = (await api('/auth/seleccionar-empresa', nuevoEstudio.token, { empresaId: reserva.id })).accessToken;
    const fotoRecuperada = await leerEmpresa(api, reserva.id, tokenRecuperado);
    assert.equal(fotoRecuperada.base, baseInterrumpida.nombre);
    assert.deepEqual(datosEmpresa(fotoRecuperada), datosEmpresa(fotoB));
    console.log('Interrupción tras confirmar PostgreSQL recuperada; la empresa se activó una sola vez.');
    await lector.comprobar({ empresa: reserva.id, usuario: nuevoEstudio.actor, base: baseInterrumpida.nombre });
    lector = undefined;

    const restaurada = await api('/respaldos/empresa-nueva', nuevoEstudio.token, formularioRespaldo(archivo, camposRestauracion), 201);
    assert.notEqual(restaurada.empresaId, empresaA.id);
    const destinoAutomatico = identidadBaseAutomatica(restaurada.empresaId);
    automaticas.push(destinoAutomatico);
    assert(restaurada.registrosRestaurados > 0);
    await closeDatabase();
    await initializeDatabase();
    const empresaNueva = (await db.queryControl('SELECT id,ruc,tenant_id,is_active FROM empresas WHERE id=$1', [restaurada.empresaId])).rows[0];
    assert.equal(empresaNueva.ruc, empresaA.ruc);
    assert.equal(empresaNueva.is_active, true);
    const miembros = await db.withUsuarioTransaction(nuevoEstudio.actor, client => client.query(`SELECT usuario_id,rol_en_empresa FROM usuario_empresa
      WHERE empresa_id=$1 AND estado='ACTIVO'`, [restaurada.empresaId]));
    assert.deepEqual(miembros.rows, [{ usuario_id: nuevoEstudio.actor, rol_en_empresa: 'ADMINISTRADOR' }]);
    assert.equal((await db.queryControl('SELECT id FROM usuarios_estudio WHERE id=$1', [original.actor])).rowCount, 0);
    const nuevoToken = (await api('/auth/seleccionar-empresa', nuevoEstudio.token, { empresaId: restaurada.empresaId })).accessToken;
    const rutaCsvRestaurada = `/importacion/empresas/${restaurada.empresaId}`;
    const csvRestaurado = await api(`${rutaCsvRestaurada}/historial`, nuevoToken);
    assert.equal(csvRestaurado.length, 2);
    const trabajadoresRestaurados=csvRestaurado.find((l:{tipoMaestro:string})=>l.tipoMaestro==='TRABAJADORES');
    const articulosRestaurados=csvRestaurado.find((l:{tipoMaestro:string})=>l.tipoMaestro==='ARTICULOS');
    assert.equal(articulosRestaurados.empresaId,restaurada.empresaId);
    assert.equal(articulosRestaurados.idsRegistros.length,1);
    assert.equal(articulosRestaurados.totalRegistros,1);
    assert.notEqual(trabajadoresRestaurados.loteId, csvVista.loteId);
    assert.notEqual(trabajadoresRestaurados.idsRegistros[0], trabajadorCsv.id);
    assert.equal(trabajadoresRestaurados.totalRegistros, 1);
    await api(`/e/${empresaA.id}/verificar-acceso`, nuevoToken, undefined, 403);
    const fotoNueva = await leerEmpresa(api, restaurada.empresaId, nuevoToken);
    assert.equal(fotoNueva.base, destinoAutomatico.base);
    assert.deepEqual(datosEmpresa(fotoNueva), datosEmpresa(fotoA));
    const archivosNuevos = archivosEmpresaService.listarArchivosExportables(restaurada.empresaId);
    assert.equal(archivosNuevos.find(item => item.nombre === nombreAdjunto)?.hashSha256, huellaAdjunto);
    const evidencia = archivosNuevos.find(item => item.carpeta === 'adjuntos' && /^auditoria-origen-[a-f0-9]{64}\.ndjson$/.test(item.nombre));
    assert(evidencia, 'La cadena de auditoría original debe quedar preservada como archivo');
    const cadena = evidencia.buffer.toString('utf8').split('\n').map(linea => JSON.parse(linea))
      .filter(entrada => entrada.tabla === 'auditoria_log');
    assert.equal(cadena.length, manifiesto.archivos['tablas/auditoria_log.ndjson'].lineas);
    assert(cadena.every(entrada => entrada.fila.empresa_id === empresaA.id && /^[a-f0-9]{64}$/.test(entrada.fila.hash_actual)));
    await conContextoEmpresa(restaurada.empresaId, nuevoEstudio.actor, async () => {
      assert.equal((await db.query('SELECT 1 FROM comprobantes_compra WHERE id=$1', [empresaA.compra])).rowCount, 0, 'La clave primaria debe remapearse');
      assert.equal((await db.query('SELECT 1 FROM sunat_conexiones WHERE empresa_id=$1', [restaurada.empresaId])).rowCount, 0);
    });
    const copiaNueva = await conContextoEmpresa(restaurada.empresaId, nuevoEstudio.actor, () =>
      backupEmpresaService.generarBackupZip(restaurada.empresaId, 'MANUAL', nuevoEstudio.actor, passwordCifrado));
    assert(copiaNueva.archivoZipBuffer);
    const manifiestoNueva = backupEmpresaService.verificarIntegridadBackup(copiaNueva.archivoZipBuffer, passwordCifrado).manifest;
    for (const [nombre, entrada] of Object.entries(manifiesto.archivos)) {
      if (nombre.startsWith('tablas/') && nombre.endsWith('.ndjson') && !['tablas/auditoria.ndjson', 'tablas/auditoria_log.ndjson'].includes(nombre)) {
        assert.equal(manifiestoNueva.archivos[nombre]?.lineas, entrada.lineas, nombre);
      }
    }
    await assert.rejects(restaurarEmpresaNueva(datosRestore), /EMPRESA_RUC_YA_EXISTE/);
    verificarReinicio({ empresa: restaurada.empresaId, token: nuevoToken, base: destinoAutomatico.base, datos: datosEmpresa(fotoA) });

    await api(`${rutaCsvRestaurada}/deshacer/${trabajadoresRestaurados.loteId}`, nuevoToken, {});
    const csvRevertido = await api(`${rutaCsvRestaurada}/historial`, nuevoToken);
    assert.equal(csvRevertido.find((l:{loteId:string})=>l.loteId===trabajadoresRestaurados.loteId).activo,false);
    assert.equal(csvRevertido.find((l:{loteId:string})=>l.loteId===articulosRestaurados.loteId).activo,true);
    await conContextoEmpresa(restaurada.empresaId, nuevoEstudio.actor, async () => {
      assert.equal((await db.query(`SELECT 1 FROM trabajadores WHERE empresa_id=$1 AND numero_documento='88556677'`, [restaurada.empresaId])).rowCount, 0);
    });

    await closeDatabase();
    process.env.DATABASE_URL = url(origen);
    process.env.EMPRESA_STORAGE_ROOT = join(trabajo, 'origen');
    await initializeDatabase();
    assert.deepEqual(datosEmpresa(await leerEmpresa(api, empresaB.id, empresaB.credencial)), datosEmpresa(fotoB));
    await closeDatabase();
    await admin.query(`GRANT CONNECT ON DATABASE ${baseB.nombre} TO ${baseA.rol}`);
    await assert.rejects(initializeDatabase(), /PERMISOS_DE_BASE_INCOMPATIBLES/);
    console.log(`Respaldo binario de ${archivo.length} bytes restaurado con huella del adjunto idéntica.`);
    console.log(`Fase B2 en PostgreSQL real: 2 empresas trasladadas, ${restaurada.registrosRestaurados} registros restaurados en una empresa nueva, cartera, Diario, balance y archivos verificados tras reinicio.`);
  } finally {
    lector?.proceso.kill();
    await servidor?.cerrar();
    await closeDatabase();
    try {
      for (const { base } of automaticas) {
        await admin.query(`DROP DATABASE IF EXISTS ${base} WITH (FORCE)`);
      }
      for (const base of creadas) {
        await admin.query(`DROP DATABASE IF EXISTS ${base.nombre} WITH (FORCE)`);
      }
      for (const { rol } of [...automaticas, ...creadas]) {
        await admin.query(`DROP ROLE IF EXISTS ${rol}`);
      }
      await admin.query(`DROP ROLE IF EXISTS ${rolTecnico}`);
    } finally {
      await admin.end();
      assert(resolve(trabajo).startsWith(resolve(tmpdir()) + sep));
      await rm(trabajo, { recursive: true, force: true });
    }
  }
}

function manifestIncluyeControl(archivos: Record<string, unknown>) {
  return Object.keys(archivos).some(archivo => /^(?:tablas\/)?(usuarios_estudio|usuario_empresa|roles|credenciales_sunat|sunat_conexiones|respaldo_programacion|almacenamiento_empresas)\./.test(archivo));
}

async function comprobarRechazoConexionCruzada(url: string, baseAjena: string) {
  const accesoCruzado = new URL(url);
  accesoCruzado.pathname = `/${baseAjena}`;
  const pool = new Pool({ connectionString: accesoCruzado.toString(), connectionTimeoutMillis: 5000 });
  try { await assert.rejects(pool.connect(), { code: '42501' }); } finally { await pool.end(); }
}

function ejecutarProceso(modo: '--reinicio' | '--interrumpir' | '--interrumpir-confirmada', entrada: object) {
  return spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), modo], {
    env: { ...process.env, TEST_ADMIN_DATABASE_URL: '' }, input: JSON.stringify(entrada), encoding: 'utf8', timeout: 60_000, windowsHide: true,
  });
}

function arrancarLector() {
  const proceso = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--lector-activo'], {
    env: { ...process.env, TEST_ADMIN_DATABASE_URL: '' }, stdio: ['pipe', 'pipe', 'pipe'], timeout: 60_000, windowsHide: true,
  });
  let errores = '';
  proceso.stderr.setEncoding('utf8').on('data', texto => { errores += texto; });
  proceso.stdin.on('error', () => {});
  const termino = once(proceso, 'close');
  const listo = Promise.race([
    once(proceso.stdout, 'data').then(([texto]) => assert.equal(String(texto).trim(), 'LECTOR_LISTO')),
    termino.then(() => { throw new Error(errores || 'El lector terminó antes de abrir PostgreSQL'); }),
  ]);
  return {
    proceso, listo,
    async comprobar(entrada: object) {
      proceso.stdin.end(JSON.stringify(entrada));
      const [codigo] = await termino;
      assert.equal(codigo, 0, errores);
    },
  };
}

function verificarReinicio(entrada: object) {
  const resultado = ejecutarProceso('--reinicio', entrada);
  assert.ifError(resultado.error);
  assert.equal(resultado.status, 0, resultado.stderr || resultado.stdout);
}

const modo = process.argv[2];
process.env.NODE_ENV = 'test';
process.env.DOTENV_CONFIG_PATH = '';
if (!modo) {
  for (const secreto of ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SUNAT_ENCRYPTION_KEY', 'MFA_SEED_SECRET', 'BACKUP_ENCRYPTION_KEY']) {
    process.env[secreto] = randomBytes(32).toString('hex');
  }
}
const tarea = modo === '--reinicio' ? reinicio
  : modo === '--lector-activo' ? lectorActivo
  : modo === '--interrumpir' || modo === '--interrumpir-confirmada' ? () => interrumpirRestauracion(modo === '--interrumpir-confirmada')
  : ejecutar;
tarea().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
