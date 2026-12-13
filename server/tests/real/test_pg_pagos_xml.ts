import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import AdmZip from 'adm-zip';
import { db } from '../../config/database';
import { tesoreriaService } from '../../services/tesoreriaService';
import { xmlImportService } from '../../services/xmlImportService';
import { auditoriaRepository } from '../../repositories/auditoriaRepository';

export async function probarPagosXml(empresaId: string, usuarioId: string, periodoId: string, documentoId: string) {
  const cuentaId = randomUUID();
  await db.query(`INSERT INTO cuentas_financieras
    (id, empresa_id, tipo, banco, numero, moneda, cuenta_contable_codigo, saldo_inicial, saldo_actual)
    VALUES ($1,$2,'BANCO','BANCO PRUEBA','REGRESION','PEN','1041',1000,1000)`, [cuentaId, empresaId]);
  const entrada = { periodoId, cuentaFinancieraId: cuentaId, fecha: '2026-03-22', tipo: 'EGRESO' as const,
    medioPago: 'TRANSFERENCIA', importe: 100, glosa: 'Prueba atomicidad', cuentaContrapartidaCodigo: '4212',
    aplicaciones: [{ documentoId, importeAplicado: 100 }] };
  const foto = async () => (await db.query(`SELECT
    (SELECT saldo FROM cuentas_por_pagar WHERE id=$1 AND empresa_id=$2)::text AS documento,
    (SELECT saldo_actual FROM cuentas_financieras WHERE id=$3 AND empresa_id=$2)::text AS banco,
    (SELECT count(*) FROM asientos WHERE empresa_id=$2)::text AS asientos,
    (SELECT count(*) FROM movimientos_tesoreria WHERE empresa_id=$2)::text AS movimientos,
    (SELECT count(*) FROM aplicaciones_pago WHERE empresa_id=$2)::text AS aplicaciones`,
    [documentoId, empresaId, cuentaId])).rows[0];
  const inicial = await foto();
  await assert.rejects(tesoreriaService.registrarMovimiento(empresaId,
    { ...entrada, importe: 50, aplicaciones: [{ documentoId, importeAplicado: 80 }] }, usuarioId), /IMPORTE_INSUFICIENTE/);
  assert.deepEqual(await foto(), inicial, 'Un pago rechazado no reduce el documento');
  await assert.rejects(tesoreriaService.registrarMovimiento(empresaId,
    { ...entrada, importe: 11801, aplicaciones: [{ documentoId, importeAplicado: 11800 }, { documentoId, importeAplicado: 1 }] },
    usuarioId), /DOCUMENTO_YA_CANCELADO/);
  assert.deepEqual(await foto(), inicial, 'Un error en la segunda aplicación revierte la primera');

  const registrarAuditoria = auditoriaRepository.registrar;
  let falloPosterior = false;
  try {
    auditoriaRepository.registrar = async (registro, client) => {
      if (registro.tabla === 'movimientos_tesoreria') {
        falloPosterior = true;
        assert.ok(client, 'La auditoría comparte la conexión del pago');
        const datos = (await client.query(`SELECT
          (SELECT saldo FROM cuentas_por_pagar WHERE id=$1) AS saldo,
          (SELECT count(*) FROM movimientos_tesoreria WHERE empresa_id=$2) AS movimientos`, [documentoId, empresaId])).rows[0];
        assert.equal(Number(datos.saldo), Number(inicial.documento) - 100);
        assert.equal(Number(datos.movimientos), Number(inicial.movimientos) + 1);
        throw new Error('FALLO_POSTERIOR_PRUEBA');
      }
      return registrarAuditoria.call(auditoriaRepository, registro, client);
    };
    await assert.rejects(tesoreriaService.registrarMovimiento(empresaId, entrada, usuarioId), /FALLO_POSTERIOR_PRUEBA/);
  } finally { auditoriaRepository.registrar = registrarAuditoria; }
  assert.equal(falloPosterior, true, 'Se alcanzó el fallo después de escribir asiento, movimiento y aplicación');
  assert.deepEqual(await foto(), inicial, 'El fallo posterior revierte toda la operación');
  await assert.rejects(tesoreriaService.registrarMovimiento(empresaId,{...entrada,moneda:'USD'},usuarioId),/MONEDA_CUENTA_INCOMPATIBLE/);
  const { probarPanelesTesoreria } = await import('./test_pg_tesoreria_paneles');
  await probarPanelesTesoreria(empresaId,usuarioId,periodoId,cuentaId);
  // Los movimientos extornados conservan su cuenta como evidencia histórica.
  await db.query('UPDATE cuentas_financieras SET activa=false WHERE id=$1 AND empresa_id=$2', [cuentaId, empresaId]);
  const antesXml=await foto();

  const xml = Buffer.from(`<?xml version="1.0"?><Invoice xmlns:cbc="urn:cbc" xmlns:cac="urn:cac">
    <cbc:ID>F001-001234</cbc:ID><cbc:IssueDate>2026-03-22</cbc:IssueDate><cbc:InvoiceTypeCode>01</cbc:InvoiceTypeCode>
    <cbc:DocumentCurrencyCode>PEN</cbc:DocumentCurrencyCode><cac:AccountingSupplierParty><cac:Party>
    <cac:PartyIdentification><cbc:ID>20999000011</cbc:ID></cac:PartyIdentification>
    <cac:PartyLegalEntity><cbc:RegistrationName>PROVEEDOR PRUEBA</cbc:RegistrationName></cac:PartyLegalEntity>
    </cac:Party></cac:AccountingSupplierParty><cac:TaxTotal><cbc:TaxAmount>18</cbc:TaxAmount>
    <cac:TaxSubtotal><cbc:TaxableAmount>100</cbc:TaxableAmount></cac:TaxSubtotal></cac:TaxTotal>
    <cac:LegalMonetaryTotal><cbc:PayableAmount>118</cbc:PayableAmount></cac:LegalMonetaryTotal></Invoice>`);
  const archivo = { nombre: 'factura.xml', buffer: xml };
  const resultado = await xmlImportService.importarLote(empresaId, [archivo], usuarioId);
  assert.equal(resultado.exitosos, 1);
  const original = resultado.detalles[0].comprobante!;
  assert.equal(original.estadoValidezSunat, undefined, 'Importar XML no inventa aceptación SUNAT');
  const filas = await xmlImportService.listarComprobantes(empresaId);
  const guardado = filas.find(x => x.id === original.id)!;
  assert.equal(guardado.baseGravada, 100);
  assert.equal(guardado.igv, 18);
  assert.equal(guardado.razonSocialEmisor, 'PROVEEDOR PRUEBA');
  assert.equal(guardado.estadoProcesamiento, 'IMPORTADO');
  assert.equal((await db.query('SELECT contenido_base64 FROM comprobantes_xml WHERE id=$1 AND empresa_id=$2',
    [original.id, empresaId])).rows[0].contenido_base64, xml.toString('base64'));
  const duplicado = await xmlImportService.importarLote(empresaId, [archivo], usuarioId);
  assert.equal(duplicado.exitosos, 0);
  assert.match(duplicado.detalles[0].error!, /XML_DUPLICADO/);
  assert.equal((await xmlImportService.listarComprobantes(randomUUID())).length, 0, 'Otra empresa no comparte los XML');
  const zip = new AdmZip();
  zip.addFile('segunda.xml', Buffer.from(xml.toString().replace('001234', '001235')));
  assert.equal((await xmlImportService.importarLote(empresaId, [{ nombre: 'lote.zip', buffer: zip.toBuffer() }], usuarioId)).exitosos, 1);

  try {
    auditoriaRepository.registrar = async (registro, client) => {
      if (registro.tablaAfectada === 'comprobantes_xml') throw new Error('FALLO_PERSISTENCIA_PRUEBA');
      return registrarAuditoria.call(auditoriaRepository, registro, client);
    };
    const fallido = await xmlImportService.importarLote(empresaId,
      [{ ...archivo, buffer: Buffer.from(xml.toString().replace('001234', '001236')) }], usuarioId);
    assert.equal(fallido.exitosos, 0);
    assert.equal(fallido.fallidos, 1);
    assert.equal((await xmlImportService.listarComprobantes(empresaId)).length, filas.length + 1, 'La inserción XML se revierte si falla su auditoría');
  } finally { auditoriaRepository.registrar = registrarAuditoria; }
  assert.deepEqual(await foto(), antesXml, 'Importar XML no contabiliza ni altera los extornos del ensayo de caja chica');
  console.log('✅ Pagos atómicos y XML persistente: rechazo, rollback, ZIP, duplicados y aislamiento.');
}
