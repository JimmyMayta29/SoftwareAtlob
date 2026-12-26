import assert from 'node:assert/strict';
import {
  anexos,
  tablaSunat,
  codigoSunatValido,
  entidadFinancieraPle,
  medioPagoPle,
  validarArticuloSunat,
  validarCodigosNoDomiciliados,
} from '../../shared/catalogoSunat';
import { TABLA_10_TIPO_COMPROBANTE, TABLA_4_TIPO_MONEDA } from '../../src/data/sunatCatalogos';
import { tiposCompra, tiposVenta } from '../../src/data/comprobantesRegistro';
import { archivoValidadorService } from '../services/archivoValidadorService';

const cantidades = {
  PLE: [22, 6, 38, 178, 19, 62, 61, 30, 47, 3, 6, 11, 4, 8, 2, 3, 3, 5, 9, 10, 13, 39, 5, 44, 3, 6, 1628, 273],
  RS234: [20, 5, 33, 3, 6, 16, 3, 31, 35, 48, 30, 17],
};
for (const fuente of ['PLE', 'RS234'] as const) {
  const tablas = Object.keys(anexos[fuente].tablas).map(Number);
  assert.deepEqual(
    tablas.map((n) => tablaSunat(n, fuente).length),
    cantidades[fuente],
  );
  for (const numero of tablas) {
    const entradas = tablaSunat(numero, fuente);
    assert(
      entradas.every(
        (t) => t.descripcion && t.codigo && t.fila > 1 && codigoSunatValido(numero, t.codigo, fuente),
      ),
    );
    assert.equal(new Set(entradas.map((t) => t.fila)).size, entradas.length);
    if (numero !== 34) assert.equal(new Set(entradas.map((t) => t.codigo)).size, entradas.length);
  }
}
assert.equal(new Set(tablaSunat(34).map((t) => t.grupo.split(' · ')[0])).size, 8);
assert.equal(new Set(tablaSunat(34).map((t) => t.codigo)).size, 1486);
assert.equal(tablaSunat(3)[0].codigo, '01');
assert.equal(tablaSunat(1)[0].codigo, '001');
assert.equal(tablaSunat(11)[0].codigo, '019');
assert(
  tablaSunat(10, 'RS234')
    .find((t) => t.codigo === '11')!
    .descripcion.includes('operaciones realizadas'),
);
assert.match(tablaSunat(6, 'RS234').find((t) => t.codigo === '06')!.descripcion, /GRAMOS/);
assert.equal(tablaSunat(6, 'RS234').find((t) => t.codigo === '08')!.descripcion, 'LITROS');
assert.equal(tablaSunat(6).find((t) => t.codigo === 'LTR')!.descripcion, 'LITRO');
assert.equal(TABLA_4_TIPO_MONEDA.length, 178);
for (const t of tablaSunat(10))
  assert(TABLA_10_TIPO_COMPROBANTE.some((v) => v.codigo === t.codigo && v.descripcion === t.descripcion));
assert(codigoSunatValido(10, '89') && codigoSunatValido(10, '96'));
assert(!codigoSunatValido(10, '99') && codigoSunatValido(10, '99', 'RS234'));
assert(!codigoSunatValido(10, '64') && tiposVenta.includes('64'));
assert.equal(tiposCompra.length, 36);
assert.equal(tiposVenta.length, 40);
for (const t of tablaSunat(3)) {
  assert.equal(entidadFinancieraPle(t.codigo), t.codigo);
  assert.equal(entidadFinancieraPle(t.descripcion), t.codigo);
}
for (const t of tablaSunat(1)) {
  assert.equal(medioPagoPle(t.codigo), t.codigo);
  assert.equal(medioPagoPle(t.descripcion), t.codigo);
}
assert.equal(entidadFinancieraPle('BCP'), '02');
assert.equal(medioPagoPle('TRANSFERENCIA'), '003');
validarArticuloSunat('C62', '98');
assert.throws(() => validarArticuloSunat('08', '01'), /tabla 6/);
assert.throws(() => validarArticuloSunat('NIU', '90'), /tabla 5/);
assert.match(tablaSunat(31).find((o) => o.codigo === '18')!.descripcion, /servicios digitales/i);
assert.match(tablaSunat(31).find((o) => o.codigo === '19')!.descripcion, /asistencia técnica/i);
assert.equal(tablaSunat(35).find((o) => o.codigo === '9586')!.descripcion, 'PARAGUAY');
validarCodigosNoDomiciliados({
  paisResidencia: '9211',
  tipoRenta: '19',
  tipoDocSustentaCredito: '50',
  serieDocSustentaCredito: '019',
});
assert.throws(() => validarCodigosNoDomiciliados({ paisResidencia: '9158' }), /tabla 35/);
assert.throws(
  () => validarCodigosNoDomiciliados({ tipoDocSustentaCredito: '50', serieDocSustentaCredito: 'ABC' }),
  /tabla 11/,
);

const nd = [
  '20261200',
  '',
  '',
  '12/12/2026',
  '91',
  'INV',
  '100',
  '100.00',
  '0.00',
  '100.00',
  '',
  '',
  '',
  '',
  '0.00',
  'USD',
  '3.700',
  '9211',
  'EMPRESA DE PRUEBA',
  '',
  'TEST-1',
  '',
  '',
  '',
  '00',
  '100.00',
  '0.00',
  '100.00',
  '0.00',
  '0.00',
  '02',
  '',
  '18',
  '3',
  '',
  '0',
];
const revisar = (campos: string[]) => archivoValidadorService.validarArchivoTxt(campos.join('|') + '|', '080200');
assert.deepEqual(revisar(nd).errores, []);
for (const columna of [5, 11, 16, 18, 21, 24, 25, 31, 32, 33, 34, 36]) {
  const copia = nd.slice();
  copia[columna - 1] = columna === 21 ? '' : 'XXX';
  assert(revisar(copia).errores.some((e) => e.columna === columna));
}
const banco = '20261200|CUO1|M1|56|1234|01/12/2026|108|Pago|6|20123456789|PRUEBA|12|0.00|1.00|1|';
assert(archivoValidadorService.validarArchivoTxt(banco, '010200').esValido);
assert(!archivoValidadorService.validarArchivoTxt(banco.replace('|108|', '|888|'), '010200').esValido);
console.log('40 tablas SUNAT verificadas, 2 785 filas de referencia, validación PLE y separación entre anexos.');
