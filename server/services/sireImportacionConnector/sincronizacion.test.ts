import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { Writable } from 'node:stream';
import { test, mock } from 'node:test';
import AdmZip from 'adm-zip';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';

const { db } = await import('../../config/database');
const { cryptoService } = await import('../cryptoService');
const { pcgeService } = await import('../pcgeService');
const { anexoService } = await import('../anexoService');
const { compraService } = await import('../compraService');
const { ventaService } = await import('../ventaService');
const { sireImportacionService } = await import('../sireImportacionService');
const { sireImportacionController, analizarSireSchema } = await import('../../controllers/sireImportacionController');

const empresaId = '00000000-0000-0000-0000-000000000001';
const ruc = '20000000001';
const secretos = { UsuarioSOL: 'usuario-fixture', ClaveSOL: 'clave-fixture', ClientID: 'id-fixture', ClientSecret: 'secreto-fixture' };

function archivo(tipo: 'COMPRAS' | 'VENTAS', rucArchivo = ruc, periodo = '202611') {
  const campos = {
    RUC: rucArchivo, 'Razón Social': 'Empresa de prueba', Periodo: periodo, 'CAR SUNAT': 'CAR-FIXTURE',
    'Fecha de emisión': '05/11/2026', 'Tipo CP/Doc.': '01', 'Serie del CDP': 'F001', 'Nro CP': '123',
    'Tipo Doc Identidad': '6', 'Nro Doc Identidad': '20000000002', 'Apellidos Nombres Razón Social': 'Tercero de prueba',
    Moneda: 'PEN', 'Tipo de Cambio': '1',
    ...(tipo === 'COMPRAS' ? { 'BI Gravado DG': '100.00', 'IGV / IPM DG': '18.00', 'Clasif BSS': '1' } : { 'BI Gravada': '100.00', 'IGV / IPM': '18.00' }),
    'Total CP': '118.00'
  };
  const zip = new AdmZip();
  zip.addFile('propuesta.txt', Buffer.from(`${Object.keys(campos).join('|')}\r\n${Object.values(campos).join('|')}\r\n`));
  return zip.toBuffer();
}

test('Sincronización SIRE: mismo procesamiento, aislamiento y revisión previa', async t => {
  let conexion: any;
  let respuestaProceso: any;
  let errorProceso: Error | null = null;
  let llamadasProceso = 0;
  let escrituras = 0;
  let esperaCancelacion = false;
  let existente: any[] = [];
  let ahora = Date.now();
  mock.method(Date, 'now', () => ahora);
  const restablecer = () => {
    conexion = {
      ruc, ruc_empresa: ruc, modo_simulado: false,
      usuario_sol_encrypted: cryptoService.cifrar(secretos.UsuarioSOL),
      clave_sol_encrypted: cryptoService.cifrar(secretos.ClaveSOL),
      client_id_encrypted: cryptoService.cifrar(secretos.ClientID),
      client_secret_encrypted: cryptoService.cifrar(secretos.ClientSecret)
    };
    respuestaProceso = { ruc, tipo: 'COMPRAS', periodo: '202611', nombreArchivo: 'propuesta.zip', archivoBase64: archivo('COMPRAS').toString('base64') };
    errorProceso = null;
    esperaCancelacion = false;
    existente = [];
  };
  mock.method(db, 'isPostgresConnected', () => true);
  mock.method(db, 'query', async (sql: string, parametros: unknown[]) => {
    assert.match(sql, /WHERE c\.empresa_id = \$1/);
    assert.deepEqual(parametros, [empresaId]);
    assert.match(sql, /^\s*SELECT/);
    return { rows: conexion ? [conexion] : [] } as any;
  });
  mock.method(pcgeService, 'obtenerMapaCuentasEmpresa', async () => new Map(['6011', '70121', '40111', '4212', '1212'].map(codigo => [codigo, { codigo, nombre: codigo, permiteMovimiento: true }])) as any);
  mock.method(anexoService, 'listar', async () => []);
  mock.method(compraService, 'listar', async () => ({ items: existente }) as any);
  mock.method(ventaService, 'listar', async () => ({ items: existente }) as any);
  for (const servicio of [compraService, ventaService]) {
    mock.method(servicio, 'registrar', async () => { escrituras++; throw new Error('No debe contabilizar durante el análisis'); });
  }
  mock.method(childProcess, 'execFile', ((ejecutable: string, argumentos: string[], opciones: any, callback: Function) => {
    llamadasProceso++;
    assert.deepEqual(argumentos, []);
    assert.equal(opciones.windowsHide, true);
    assert.equal(opciones.shell, undefined);
    assert.ok(opciones.timeout > 0 && opciones.maxBuffer > 0);
    assert.ok(!Object.values(secretos).some(valor => ejecutable.includes(valor)));
    const proceso = new EventEmitter() as any;
    proceso.stdin = new Writable({
      write(chunk, _encoding, siguiente) {
        const entrada = JSON.parse(chunk.toString());
        assert.equal(entrada.periodo, '202611');
        assert.deepEqual(entrada.credenciales, { RUC: ruc, ...secretos });
        assert.equal(entrada.tipo, respuestaProceso.tipo || 'COMPRAS');
        siguiente();
        if (esperaCancelacion) {
          opciones.signal.addEventListener('abort', () => callback(new Error('AbortError'), '', ''), { once: true });
        } else {
          queueMicrotask(() => callback(errorProceso, JSON.stringify(respuestaProceso), `stderr ${secretos.ClaveSOL}`));
        }
      }
    });
    return proceso;
  }) as any);
  syncBuiltinESMExports();
  try {
    for (const tipo of ['COMPRAS', 'VENTAS'] as const) {
      await t.test(`${tipo}: ZIP descargado y manual producen las mismas filas pendientes`, async () => {
        restablecer();
        const zip = archivo(tipo);
        respuestaProceso = { ...respuestaProceso, tipo, archivoBase64: zip.toString('base64') };
        const manual = await sireImportacionService.analizarArchivoZip(empresaId, tipo, '2026-11', zip, 'propuesta.zip');
        const { archivoBase64, ...sincronizado } = await sireImportacionService.sincronizarDesdeSunat(empresaId, tipo, '2026-11');
        assert.deepEqual(sincronizado, manual);
        assert.deepEqual(Buffer.from(archivoBase64, 'base64'), zip);
        assert.equal(sincronizado.filas[0].estadoValidacion, 'PENDIENTE');
        assert.equal(sincronizado.totalImporte, 118);
        assert.equal(escrituras, 0);
        assert.ok(!Object.values(secretos).some(valor => JSON.stringify(sincronizado).includes(valor)));
      });
    }
    await t.test('La detección de duplicados existente también se aplica a SUNAT', async () => {
      restablecer();
      existente = [{ tipoComprobante: '01', serie: 'F001', numero: '123' }];
      const res = await sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611');
      assert.equal(res.filas[0].estadoValidacion, 'YA_IMPORTADO');
      assert.equal(res.filas[0].incluir, false);
    });
    await t.test('Faltan credenciales, modo simulado y RUC ajeno se rechazan antes de invocar Go', async () => {
      for (const caso of ['ausente', 'simulado', 'otroRuc', 'incompletas', 'cifrado']) {
        restablecer();
        const antes = llamadasProceso;
        if (caso === 'ausente') conexion = null;
        if (caso === 'simulado') conexion.modo_simulado = true;
        if (caso === 'otroRuc') conexion.ruc_empresa = '20000000002';
        if (caso === 'incompletas') conexion.client_id_encrypted = '';
        if (caso === 'cifrado') conexion.clave_sol_encrypted = 'invalido';
        await assert.rejects(sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611'));
        assert.equal(llamadasProceso, antes);
      }
    });
    await t.test('No hay sustitución en memoria si falta PostgreSQL', async () => {
      const original = db.isPostgresConnected;
      db.isPostgresConnected = () => false;
      try {
        await assert.rejects(sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611'), /POSTGRESQL_REQUERIDO/);
      } finally { db.isPostgresConnected = original; }
    });
    await t.test('Rechaza archivo ajeno, período distinto, ZIP inválido y respuesta incompleta', async () => {
      for (const cambio of [
        { ruc: '20000000002' }, { periodo: '202610' }, { archivoBase64: 'bm8tZXMtemlw' },
        { archivoBase64: archivo('COMPRAS', '20000000002').toString('base64') },
        { archivoBase64: archivo('COMPRAS', ruc, '202610').toString('base64') }, { archivoBase64: undefined }
      ]) {
        restablecer();
        Object.assign(respuestaProceso, cambio);
        await assert.rejects(sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611'));
      }
    });
    await t.test('Errores y ausencia de registros no exponen stdout, stderr ni credenciales', async () => {
      for (const codigoError of ['credenciales', 'red', 'sin_registros', 'secreto-fixture']) {
        restablecer();
        respuestaProceso = { codigoError, detalle: secretos.ClaveSOL };
        await assert.rejects(sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611'), (err: Error) => {
          assert.ok(!Object.values(secretos).some(valor => err.message.includes(valor)));
          return true;
        });
        if (codigoError === 'credenciales') {
          const antes = llamadasProceso;
          await assert.rejects(sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611'), /SUNAT_ESPERA_SEGURIDAD/);
          assert.equal(llamadasProceso, antes);
          ahora += 16 * 60 * 1000;
        }
      }
      restablecer();
      errorProceso = new Error(secretos.ClaveSOL);
      await assert.rejects(sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611'), /SUNAT_DESCARGA_FALLIDA/);
    });
    await t.test('La desconexión del cliente cancela el proceso y libera el listener', async () => {
      restablecer();
      esperaCancelacion = true;
      const res = Object.assign(new EventEmitter(), { status() { return this; }, json() { throw new Error('No debe responder a un cliente desconectado'); } });
      const pendiente = sireImportacionController.analizar({ params: { id: empresaId }, body: { origen: 'SUNAT', tipo: 'COMPRAS', periodo: '202611' } } as any, res as any);
      await new Promise(resolve => setImmediate(resolve));
      await assert.rejects(sireImportacionService.sincronizarDesdeSunat(empresaId, 'COMPRAS', '202611'), /SUNAT_DESCARGA_EN_CURSO/);
      res.emit('close');
      await pendiente;
      assert.equal(res.listenerCount('close'), 0);
    });
    await t.test('El controlador conserva la solicitud manual y valida el nuevo origen', async () => {
      restablecer();
      const zip = archivo('COMPRAS');
      const body = { tipo: 'COMPRAS', periodo: '2026-11', nombreArchivo: 'propuesta.zip', archivoBase64: zip.toString('base64') };
      assert.ok(analizarSireSchema.safeParse(body).success);
      assert.ok(!analizarSireSchema.safeParse({ origen: 'SUNAT', tipo: 'COMPRAS', periodo: '202613' }).success);
      assert.ok(!analizarSireSchema.safeParse({ origen: 'OTRO', ...body }).success);
      for (const entrada of [body, { origen: 'SUNAT', tipo: 'COMPRAS', periodo: '2026-11' }]) {
        let respuesta: any;
        const res = Object.assign(new EventEmitter(), { status() { return this; }, json(valor: any) { respuesta = valor; return this; } });
        await sireImportacionController.analizar({ params: { id: empresaId }, body: entrada } as any, res as any);
        assert.equal(respuesta.success, true);
        assert.equal(respuesta.data.filas[0].estadoValidacion, 'PENDIENTE');
      }
      assert.equal(escrituras, 0);
    });
    await t.test('El cliente conserva el ZIP descargado para la revisión y el reanálisis manual', async () => {
      const { apiClient } = await import('../../../src/api/client');
      const { sireImportacionApi } = await import('../../../src/api/sireImportacionApi');
      const zip = archivo('COMPRAS');
      mock.method(apiClient, 'post', async (url: string, body: any) => {
        assert.equal(url, `/empresas/${empresaId}/sire/importar/analizar`);
        assert.deepEqual(body, { origen: 'SUNAT', tipo: 'COMPRAS', periodo: '2026-11' });
        return { data: { nombreArchivo: 'propuesta.zip', filas: [], archivoBase64: zip.toString('base64') } } as any;
      });
      const descarga = await sireImportacionApi.sincronizarDesdeSunat(empresaId, 'COMPRAS', '2026-11');
      assert.equal(descarga.archivo.name, 'propuesta.zip');
      assert.deepEqual(Buffer.from(await descarga.archivo.arrayBuffer()), zip);
      assert.ok(!('archivoBase64' in descarga.resultado));
    });
    await t.test('La pantalla ofrece sincronización y carga manual sin iniciar descargas al abrir', async () => {
      const { createElement } = await import('react');
      const { renderToStaticMarkup } = await import('react-dom/server');
      const { ToastProvider } = await import('../../../src/context/ToastContext');
      const { ImportadorSireView } = await import('../../../src/components/sire/ImportadorSireView');
      const antes = llamadasProceso;
      for (const tipo of ['COMPRAS', 'VENTAS'] as const) {
        const html = renderToStaticMarkup(createElement(ToastProvider, null,
          createElement(ImportadorSireView, { empresa: { id: empresaId } as any, tipo, periodo: '2026-11' })
        ));
        assert.match(html, /Sincronizar desde SUNAT/);
        assert.match(html, /Examinar archivo ZIP/);
        assert.match(html, /antes de contabilizarlos/);
      }
      assert.equal(llamadasProceso, antes);
    });
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
});
