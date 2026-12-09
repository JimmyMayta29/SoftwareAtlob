import assert from 'node:assert/strict';
import test from 'node:test';
import { leerDiario51 } from './leerDiario51';

const nombre = 'LE2012345678920261100050100001111.txt';
const ruc = '20123456789';
function linea(correlativo: string, cuenta: string, debe: string, haber: string, cambios: Record<number, string> = {}) {
  const campos = ['20261100', 'ORIGEN11', correlativo, cuenta, '', '', 'PEN', '', '', '', '', '',
    '09/11/2026', '', '', 'Migración de prueba', '', debe, haber, '', '1'];
  for (const [i, valor] of Object.entries(cambios)) campos[Number(i)] = valor;
  return campos.join('|') + '|';
}
const primera = linea('M1', '1011', '10.05', '0');
const segunda = linea('M2', '5011', '0', '10.05');

test('agrupa por CUO y conserva las columnas contabilizables del Diario 5.1', () => {
  const resultado = leerDiario51(nombre, `\uFEFF${primera}\r\n${segunda}\r\n`, ruc);
  assert.equal(resultado.periodo, '2026-11');
  assert.equal(resultado.totalDebe, '10.05');
  assert.equal(resultado.totalHaber, '10.05');
  assert.equal(resultado.asientos[0].cuo, 'ORIGEN11');
  assert.equal(resultado.asientos[0].fecha, '2026-11-09');
  assert.deepEqual(resultado.asientos[0].detalles.map(d => [d.cuentaCodigo, d.debe, d.haber, d.correlativoPle]),
    [['1011', 10.05, 0, 'M1'], ['5011', 0, 10.05, 'M2']]);
});

test('rechaza archivos ajenos a la empresa o al Libro Diario 5.1', () => {
  assert.throws(() => leerDiario51(nombre, `${primera}\n${segunda}`, '20987654321'), /RUC/);
  assert.throws(() => leerDiario51('empresa.backup', `${primera}\n${segunda}`, ruc), /TXT/);
  assert.throws(() => leerDiario51(nombre.replace('050100','050200'), `${primera}\n${segunda}`, ruc), /5\.1/);
});

test('rechaza líneas repetidas, descuadre, fechas inválidas y datos que requieren otro flujo', () => {
  assert.throws(() => leerDiario51(nombre, `${primera}\n${primera}`, ruc), /correlativo/i);
  assert.throws(() => leerDiario51(nombre, `${primera}\n${linea('M2','5011','0','10.04')}`, ruc), /descuadrado/i);
  assert.throws(() => leerDiario51(nombre, linea('M1','1011','10.05','0',{12:'31/11/2026'}), ruc), /fecha/i);
  assert.throws(() => leerDiario51(nombre, linea('M1','1011','10.05','0',{6:'USD'}), ruc), /soles/i);
  assert.throws(() => leerDiario51(nombre, linea('C1','1011','10.05','0'), ruc), /movimiento/i);
  assert.throws(() => leerDiario51(nombre, linea('M1','1011','10.05','0',{20:'9'}), ruc), /estado/i);
});
