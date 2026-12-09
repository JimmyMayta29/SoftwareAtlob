import assert from 'node:assert/strict';
import { xmlImportService } from './xmlImportService';
import { db } from '../config/database';
import { importarXmlSchema } from '../controllers/xmlImportController';

const xml = Buffer.from(`<Invoice xmlns:cbc="urn:cbc" xmlns:cac="urn:cac">
  <cac:Signature><cbc:ID>IDENTIFICADOR-FIRMA</cbc:ID></cac:Signature>
  <cbc:ID>F001-000099999</cbc:ID><cbc:IssueDate>2026-03-22</cbc:IssueDate>
  <cbc:DocumentCurrencyCode>PEN</cbc:DocumentCurrencyCode><cac:AccountingSupplierParty>
  <cac:Party><cac:PartyIdentification><cbc:ID>20999000011</cbc:ID></cac:PartyIdentification></cac:Party>
  </cac:AccountingSupplierParty><cac:LegalMonetaryTotal><cbc:PayableAmount>118</cbc:PayableAmount></cac:LegalMonetaryTotal></Invoice>`);
const parsear = (buffer: Buffer) => xmlImportService.procesarXmlIndividual('empresa', 'factura.xml', buffer);
assert.equal(parsear(xml).numero, '000099999', 'El ID de la firma no reemplaza al del comprobante');
assert.equal(parsear(xml).estadoValidezSunat, undefined, 'El número no fabrica validez SUNAT');
assert.throws(() => parsear(Buffer.from('<Invoice><ID>X</Invoice>')), /XML_MALFORMADO/);
assert.throws(() => parsear(Buffer.from('<Otro/>')), /XML_NO_SOPORTADO/);
assert.throws(() => parsear(Buffer.from(xml.toString().replace('2026-03-22', '2026-02-31'))), /fecha/);
assert.throws(() => importarXmlSchema.parse({ archivos: [{ nombre: '../factura.xml', contenidoBase64: xml.toString('base64') }] }));
assert.throws(() => importarXmlSchema.parse({ archivos: [{ nombre: 'factura.xml', contenidoBase64: '!!!' }] }));
const cdr = xmlImportService.procesarXmlIndividual('empresa', 'R-cdr.xml', Buffer.from(`<ApplicationResponse>
  <IssueDate>2026-03-22</IssueDate><ResponseCode>0</ResponseCode><ReferenceID>F001-000099999</ReferenceID></ApplicationResponse>`));
assert.equal(cdr.serie, 'F001');
assert.equal(cdr.numero, '000099999');
assert.equal(cdr.cdrEstado, 'ACEPTADO');

const conectado = db.isPostgresConnected;
const transaccion = db.withTenantAndEmpresa;
const query = db.query;
try {
  db.isPostgresConnected = () => true;
  db.withTenantAndEmpresa = async (_user, _empresa, action) => action({ query: async () => { throw new Error('FALLO_INSERT_PRUEBA'); } } as any);
  const resultado = await xmlImportService.importarLote('empresa', [{ nombre: 'factura.xml', buffer: xml }], 'usuario');
  assert.equal(resultado.exitosos, 0);
  assert.equal(resultado.fallidos, 1);
  assert.match(resultado.detalles[0].error!, /FALLO_INSERT_PRUEBA/);
  db.query = async () => { throw new Error('FALLO_LECTURA_PRUEBA'); };
  await assert.rejects(xmlImportService.listarComprobantesXml('empresa'), /FALLO_LECTURA_PRUEBA/);
  db.isPostgresConnected = () => false;
  await assert.rejects(xmlImportService.importarLote('empresa', [{ nombre: 'factura.xml', buffer: xml }], 'usuario'), /DATABASE_NO_DISPONIBLE/);
} finally {
  db.isPostgresConnected = conectado;
  db.withTenantAndEmpresa = transaccion;
  db.query = query;
}
console.log('XML: análisis, CDR, entradas inválidas y fallos de persistencia verificados.');
