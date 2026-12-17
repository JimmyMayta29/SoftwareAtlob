const { servidorAdministrado } = require('./desktop-config.cjs');
const assert = require('node:assert/strict');
const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { mkdtemp, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const {
  construirUrl,
  entornoServidor,
  esCargaRespaldo,
  esperaSolicitudBackend,
  guardarConfiguracion,
  leerConfiguracion,
  normalizarUrlServidorHttps,
  nuevosSecretos,
  validarCertificadoCaPem,
  validarServidorRemoto,
} = require('./desktop-config.cjs');

const conexion = { host: '::1', puerto: '5432', base: 'prueba', usuario: 'rol@local', contrasena: 'prueba:/@%#' };

test('permite completar descargas laborales sin cambiar la espera de otras operaciones',()=>{
  const empresa='11111111-1111-4111-8111-111111111111';
  for(const tipo of ['TREGISTRO','HONORARIOS']) assert.equal(esperaSolicitudBackend('POST',`/api/empresas/${empresa}/laboral-sunat/${tipo}/sincronizar`),180000);
  assert.equal(esperaSolicitudBackend('GET',`/api/empresas/${empresa}/laboral-sunat/TREGISTRO`),20000);
  assert.equal(esperaSolicitudBackend('POST',`/api/empresas/${empresa}/compras`),20000);
});

test('reenvía respaldos binarios por flujo y respeta el tiempo de restauración', () => {
  const ruta = '/api/respaldos/empresa-nueva/vista-previa';
  assert.equal(esCargaRespaldo('POST', ruta, 'multipart/form-data; boundary=prueba'), true);
  assert.equal(esCargaRespaldo('POST', '/api/respaldos/empresa-nueva', 'multipart/form-data; boundary=prueba'), true);
  assert.equal(esCargaRespaldo('POST', ruta, 'application/json'), false);
  assert.equal(esCargaRespaldo('POST', '/api/otro', 'multipart/form-data; boundary=prueba'), false);
  assert.equal(esCargaRespaldo('GET', ruta, 'multipart/form-data; boundary=prueba'), false);
  assert.equal(esperaSolicitudBackend('POST', ruta), 300000);
  assert.deepEqual(entornoServidor({ EMPRESA_DATABASE_PROVISION_URL: 'valor-solo-servidor', DATABASE_URL: 'ignorar' }),
    { EMPRESA_DATABASE_PROVISION_URL: 'valor-solo-servidor' });
  assert.deepEqual(entornoServidor({ LICENCIA_ARCHIVO: 'erp.lic', LICENCIA_CLAVE_PUBLICA: 'publica.pem', LICENCIA_CLAVE_PRIVADA: 'privada.pem' }),
    { LICENCIA_ARCHIVO: 'erp.lic', LICENCIA_CLAVE_PUBLICA: 'publica.pem' });
});

test('amplía la espera solo al confirmar un período de movimientos externos', () => {
  const ruta = '/api/empresas/11111111-1111-4111-8111-111111111111/libro-diario/importacion';
  assert.equal(esperaSolicitudBackend('POST', `${ruta}/confirmar`), 300000);
  assert.equal(esperaSolicitudBackend('POST', `${ruta}/analizar`), 20000);
});

test('transmite rutas de navegadores sin heredar secretos del entorno',()=>{
  const env={Path:'bin',ProgramFiles:'C:/Program Files','ProgramFiles(x86)':'C:/Program Files (x86)',LOCALAPPDATA:'C:/Perfil',CHROME_PATH:'C:/Chrome/chrome.exe',JWT_SECRET:'no-transmitir',DATABASE_URL:'no-transmitir',ELECTRON_RUN_AS_NODE:'1'};
  assert.deepEqual(entornoServidor(env),{Path:env.Path,ProgramFiles:env.ProgramFiles,'ProgramFiles(x86)':env['ProgramFiles(x86)'],LOCALAPPDATA:env.LOCALAPPDATA,CHROME_PATH:env.CHROME_PATH});
});

test('restringe el destino a PostgreSQL local y codifica la cadena de conexión', () => {
  const url = new URL(construirUrl(conexion));
  assert.equal(url.hostname, '[::1]');
  assert.equal(decodeURIComponent(url.username), conexion.usuario);
  assert.equal(decodeURIComponent(url.password), conexion.contrasena);
  assert.throws(() => construirUrl({ ...conexion, host: 'example.invalid' }), /HOST_NO_LOCAL/);
  assert.throws(() => construirUrl({ ...conexion, puerto: '65536' }), /PUERTO_INVALIDO/);
  assert.throws(() => construirUrl({ ...conexion, base: '..' }), /CONEXION_INVALIDA/);
  assert.throws(() => construirUrl({ ...conexion, contrasena: '' }), /CONTRASENA_REQUERIDA/);
  const porDefecto = new URL(construirUrl({ base: 'sistema_contable', usuario: 'contabilidad_app', contrasena: 'prueba:/@%#' }));
  assert.equal(porDefecto.hostname, 'localhost');
  assert.equal(porDefecto.port, '5432');
});

test('guarda solo bytes cifrados y conserva la configuración si falla el cifrado', async () => {
  const claveDePrueba = randomBytes(32);
  const proveedor = {
    isAsyncEncryptionAvailable: async () => true,
    async encryptStringAsync(plano) {
      const iv = randomBytes(12);
      const cifrador = createCipheriv('aes-256-gcm', claveDePrueba, iv);
      const datos = Buffer.concat([cifrador.update(plano), cifrador.final()]);
      return Buffer.concat([iv, cifrador.getAuthTag(), datos]);
    },
    async decryptStringAsync(cifrado) {
      const descifrador = createDecipheriv('aes-256-gcm', claveDePrueba, cifrado.subarray(0, 12));
      descifrador.setAuthTag(cifrado.subarray(12, 28));
      return { result: Buffer.concat([descifrador.update(cifrado.subarray(28)), descifrador.final()]).toString() };
    },
  };
  const directorio = await mkdtemp(join(tmpdir(), 'atlob-config-'));
  const archivo = join(directorio, 'instalacion.bin');
  try {
    assert.equal(await leerConfiguracion(archivo, proveedor), null);
    const secretos = nuevosSecretos();
    assert.equal(new Set(Object.values(secretos)).size, 5);
    assert.ok(Object.values(secretos).every(valor => /^[a-f0-9]{64}$/.test(valor)));
    const datos = { version: 1, conexion, secretos };
    await guardarConfiguracion(archivo, datos, proveedor);
    const bytes = await readFile(archivo);
    for (const valor of [conexion.contrasena, ...Object.values(secretos)]) assert.ok(!bytes.includes(valor));
    assert.deepEqual(await leerConfiguracion(archivo, proveedor), datos);
    await assert.rejects(guardarConfiguracion(archivo, datos, {
      ...proveedor, encryptStringAsync: async () => { throw new Error('simulación'); },
    }), /CONFIGURACION_NO_GUARDADA/);
    assert.deepEqual(await readFile(archivo), bytes);
    assert.deepEqual(await readdir(directorio), ['instalacion.bin']);
    await assert.rejects(leerConfiguracion(archivo, { isAsyncEncryptionAvailable: async () => false }), /DPAPI_NO_DISPONIBLE/);
  } finally {
    await rm(directorio, { recursive: true, force: true });
  }
});

test('normaliza URL HTTPS LAN privada, rechaza HTTP o IP pública y valida certificado CA', async () => {
  assert.deepEqual(normalizarUrlServidorHttps('192.168.1.34'), {
    servidorUrl: 'https://192.168.1.34:3443',
    host: '192.168.1.34',
    puerto: '3443',
  });
  assert.deepEqual(normalizarUrlServidorHttps('https://10.0.0.15:8443/'), {
    servidorUrl: 'https://10.0.0.15:8443',
    host: '10.0.0.15',
    puerto: '8443',
  });
  assert.deepEqual(normalizarUrlServidorHttps('https://josephmc.local:443'), {
    servidorUrl: 'https://josephmc.local:443',
    host: 'josephmc.local',
    puerto: '443',
  });

  assert.throws(() => normalizarUrlServidorHttps('http://192.168.1.34:3000'), /PROTOCOLO_HTTPS_REQUERIDO/);
  assert.throws(() => normalizarUrlServidorHttps('https://8.8.8.8:3443'), /HOST_NO_PRIVADO/);
  assert.throws(() => normalizarUrlServidorHttps('https://ejemplo.com:3443'), /HOST_NO_PRIVADO/);
  assert.throws(() => normalizarUrlServidorHttps('https://user:pass@192.168.1.34:3443'), /SERVIDOR_URL_INVALIDA/);
  assert.throws(() => validarCertificadoCaPem('-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----'), /CERTIFICADO_CA_INVALIDO/);
  assert.throws(() => validarCertificadoCaPem('texto-no-x509'), /CERTIFICADO_CA_INVALIDO/);

  const caRuta = join(process.cwd(), 'storage', 'certs', 'cliente-lan', 'atlob-lan-ca.crt');
  const caPem = existsSync(caRuta) ? readFileSync(caRuta, 'utf8') : '';
  const remoto = validarServidorRemoto({ servidorUrl: '192.168.1.34:3443', caPem });
  assert.equal(remoto.servidorUrl, 'https://192.168.1.34:3443');
  if (caPem) {
    assert.ok(remoto.huellaSha256 && remoto.huellaSha256.length > 20);
  }

  const claveDePrueba = randomBytes(32);
  const proveedor = {
    isAsyncEncryptionAvailable: async () => true,
    async encryptStringAsync(plano) {
      const iv = randomBytes(12);
      const cifrador = createCipheriv('aes-256-gcm', claveDePrueba, iv);
      const datos = Buffer.concat([cifrador.update(plano), cifrador.final()]);
      return Buffer.concat([iv, cifrador.getAuthTag(), datos]);
    },
    async decryptStringAsync(cifrado) {
      const descifrador = createDecipheriv('aes-256-gcm', claveDePrueba, cifrado.subarray(0, 12));
      descifrador.setAuthTag(cifrado.subarray(12, 28));
      return { result: Buffer.concat([descifrador.update(cifrado.subarray(28)), descifrador.final()]).toString() };
    },
  };
  const directorio = await mkdtemp(join(tmpdir(), 'atlob-cliente-'));
  const archivo = join(directorio, 'instalacion.bin');
  try {
    const configCliente = { version: 1, modo: 'cliente', remoto };
    await guardarConfiguracion(archivo, configCliente, proveedor);
    const leida = await leerConfiguracion(archivo, proveedor);
    assert.deepEqual(leida, configCliente);
  } finally {
    await rm(directorio, { recursive: true, force: true });
  }
});

test('entrega las credenciales de consulta solo al servidor local', () => {
  assert.deepEqual(entornoServidor({ APISPERU_TOKEN: 'ruc-prueba', TIPO_CAMBIO_API_TOKEN: 'tc-prueba', VITE_APISPERU_TOKEN: 'no-transmitir', OTRO_TOKEN: 'no-transmitir' }),
    { APISPERU_TOKEN: 'ruc-prueba', TIPO_CAMBIO_API_TOKEN: 'tc-prueba' });
});

test('conserva las credenciales de consulta cifradas y separadas de la conexión', async () => {
  const { guardarConsultasCifradas, leerConsultasCifradas } = require('./desktop-config.cjs');
  assert.equal(typeof guardarConsultasCifradas, 'function', 'La configuración de consulta debe guardarse mediante DPAPI');
  const clave = randomBytes(32);
  const proveedor = {
    isAsyncEncryptionAvailable: async () => true,
    async encryptStringAsync(plano) { const iv=randomBytes(12); const c=createCipheriv('aes-256-gcm',clave,iv); return Buffer.concat([iv,c.update(plano),c.final(),c.getAuthTag()]); },
    async decryptStringAsync(bytes) { const d=createDecipheriv('aes-256-gcm',clave,bytes.subarray(0,12));d.setAuthTag(bytes.subarray(-16));return { result: Buffer.concat([d.update(bytes.subarray(12,-16)),d.final()]).toString() }; },
  };
  const carpeta = await mkdtemp(join(tmpdir(), 'consultas-cifradas-'));
  const archivo = join(carpeta, 'consultas.bin');
  try {
    assert.deepEqual(await leerConsultasCifradas(archivo, proveedor), {});
    await guardarConsultasCifradas(archivo, { APISPERU_TOKEN:'ruc-fixture', TIPO_CAMBIO_API_TOKEN:'tc-fixture', DATABASE_URL:'no-copiar' }, proveedor);
    const bytes = await readFile(archivo);
    for (const valor of ['ruc-fixture','tc-fixture','no-copiar']) assert.equal(bytes.includes(valor), false);
    assert.deepEqual(await leerConsultasCifradas(archivo, proveedor), { APISPERU_TOKEN:'ruc-fixture', TIPO_CAMBIO_API_TOKEN:'tc-fixture' });
    await assert.rejects(guardarConsultasCifradas(archivo, { APISPERU_TOKEN:'valor\nno-valido' }, proveedor), /CONSULTAS_CONFIGURACION_INVALIDA/);
    assert.deepEqual(await readFile(archivo), bytes);
    await assert.rejects(leerConsultasCifradas(archivo, { ...proveedor, decryptStringAsync: async () => { throw new Error('no mostrar ruc-fixture'); } }), /CONSULTAS_NO_LEGIBLES/);
    const { importarConsultasCifradas } = require('./desktop-config.cjs');
    assert.equal(typeof importarConsultasCifradas, 'function', 'La importación debe poder recuperar una configuración ilegible');
    assert.deepEqual(await importarConsultasCifradas(archivo, { APISPERU_TOKEN:'ruc-renovado' }, proveedor), { APISPERU_TOKEN:'ruc-renovado', TIPO_CAMBIO_API_TOKEN:'tc-fixture' });
    await writeFile(archivo, 'archivo-alterado');
    assert.deepEqual(await importarConsultasCifradas(archivo, { APISPERU_TOKEN:'ruc-recuperado' }, proveedor), { APISPERU_TOKEN:'ruc-recuperado' });
    const recuperado = await readFile(archivo);
    await assert.rejects(importarConsultasCifradas(archivo, {}, proveedor), /CONSULTAS_CONFIGURACION_INVALIDA/);
    assert.deepEqual(await readFile(archivo), recuperado);

  } finally { await rm(carpeta, { recursive:true,force:true }); }
});

test('El destino administrado acepta solo un origen HTTPS sin credenciales ni rutas', () => {
  assert.equal(servidorAdministrado('https://estudio.example.org').puerto, '443');
  for (const url of ['http://estudio.example.org', 'https://a:b@estudio.example.org', 'https://estudio.example.org/api']) {
    assert.throws(() => servidorAdministrado(url));
  }
});
