import assert from 'node:assert/strict';
import test from 'node:test';
import AdmZip from 'adm-zip';
import { leerRespaldoDiario } from './leerRespaldoDiario';

function tabla(campos: Array<[string, number]>, filas: string[][], eliminadas: number[] = []) {
  const cabecera = 33 + 32 * campos.length;
  const registro = campos.reduce((total, [, longitud]) => total + longitud, 1);
  const buffer = Buffer.alloc(cabecera + registro * filas.length + 1);
  buffer[0] = 3;
  buffer.writeUInt32LE(filas.length, 4);
  buffer.writeUInt16LE(cabecera, 8);
  buffer.writeUInt16LE(registro, 10);
  for (const [i, [campo, longitud]] of campos.entries()) {
    const offset = 32 + i * 32;
    buffer.write(campo, offset, 'ascii');
    buffer[offset + 11] = 67;
    buffer[offset + 16] = longitud;
  }
  buffer[cabecera - 1] = 13;
  for (const [i, fila] of filas.entries()) {
    let offset = cabecera + i * registro;
    buffer[offset++] = eliminadas.includes(i) ? 42 : 32;
    for (const [j, [, longitud]] of campos.entries()) {
      buffer.write((fila[j] ?? '').padEnd(longitud, ' '), offset, longitud, 'latin1');
      offset += longitud;
    }
  }
  buffer[buffer.length - 1] = 26;
  return buffer;
}

function respaldoDetalle(importe = '10.05') {
  const zip = new AdmZip();
  zip.addFile('CCC0324.DBF', tabla([['CSUBDIA',2],['CCOMPRO',6],['CFECCOM2',8],['CGLOSA',40],['CCODMON',2],['CTIPCAM',11],['CSITUA',1]],
    [['07','010001','20240109','PAGO DEMO','MN','1','F'], ['07','020006','20240211','OTRO MES','MN','1','F'],
      ['07','010099','20240131','SIN IMPORTE','MN','1','F'], ['07','010098','20240131','BORRADO','MN','1','F']], [3]));
  zip.addFile('CCD0324.DBF', tabla([['DSUBDIA',2],['DCOMPRO',6],['DSECUE',4],['DFECCOM2',8],['DCUENTA',8],['DDH',1],['DMNIMPOR',14],['DUSIMPOR',14]],
    [['07','010001','0001','20240109','1011','D','10.05','0'], ['07','010001','0002','20240109','5011','H',importe,'0'],
      ['07','010099','0001','20240131','1011','D','0','0'], ['07','010099','0002','20240131','5011','H','0','0'],
      ['07','010098','0001','20240131','1011','D','100','0']], [4]));
  zip.addFile('CCM0324.DBF', Buffer.from('tabla auxiliar no usada'));
  return zip.toBuffer();
}

test('relaciona cabeceras y detalle principal, conserva importes y muestra meses incompletos', () => {
  const resultado = leerRespaldoDiario([respaldoDetalle()]);
  assert.deepEqual(resultado.periodos, [
    { periodo: '2024-01', cabeceras: 2, conDetalle: 2, sinImporte: 1, observados: 0, importables: 1 },
    { periodo: '2024-02', cabeceras: 1, conDetalle: 0, sinImporte: 0, observados: 0, importables: 0 },
  ]);
  assert.equal(resultado.asientos[0].subdiarioOrigen, '07');
  assert.equal(resultado.asientos[0].detalles[0].debe, 10.05);
});

test('muestra el descuadre y rechaza juegos de ZIP ambiguos', () => {
  const conError = leerRespaldoDiario([respaldoDetalle('10.02')]);
  assert.equal(conError.periodos[0].observados, 1);
  assert.equal(conError.asientos.length, 0);
  assert.throws(() => leerRespaldoDiario([respaldoDetalle(), respaldoDetalle()]), /duplicada/i);
});

test('identifica un respaldo Access y orienta al formato de intercambio', () => {
  const zip = new AdmZip();
  zip.addFile('empresa-demo.mdb', Buffer.from('muestra sintética'));
  assert.throws(() => leerRespaldoDiario([zip.toBuffer()]), /Access.+Libro Diario 5\.1/i);
});
