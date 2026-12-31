import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { librosPle } from '../../../shared/estructuraPle';
import { fechaLibro, nombrePle, libroPle, verificarPle, type ReportePle } from '../../../shared/registroPle';
import { excelPle, pdfPle } from './registroPle';

assert.equal(new Set(librosPle.map((l) => l.codigo)).size, 47);
assert.equal(fechaLibro('030100', '2024-02'), '20240229');
assert.equal(fechaLibro('100200', '2026-03'), '20260000');
assert.equal(verificarPle(libroPle('032300'), [['1', 'Nota', '', '']]).totalErrores, 1);
const costo = libroPle('100100');
const correcta = ['20260000', '10.00', '20.00', '2.00', '0.00', '1'];
assert.equal(verificarPle(costo, [correcta], '2026-12').totalErrores, 0);
assert.equal(verificarPle(costo, [correcta, correcta], '2026-12').errores[0].linea, 2);
assert(verificarPle(costo, [correcta], '2025-12').totalErrores);
assert(verificarPle(costo, [correcta.slice(1)]).totalErrores);
assert(verificarPle(costo, [[...correcta, 'a'.repeat(201)]]).totalErrores);
for (const l of librosPle) {
  const notas = l.codigo === '032300';
  const fila = notas
    ? ['1', 'Resumen', 'Efectivo y equivalentes', '10']
    : l.campos.map(([, longitud], i) => (longitud.includes('decimal') ? '-27.10' : i === 0 ? '20260900' : '001'));
  const r: ReportePle = {
    codigo: l.codigo,
    periodo: '2026-09',
    empresa: 'Empresa de prueba',
    ruc: '20123456789',
    nombre: nombrePle('20123456789', '2026-09', l.codigo, true),
    fuente: 'Prueba',
    filas: [fila],
    avisos: [],
    errores: [],
    totalErrores: 0,
  };
  assert.equal(r.nombre.length, 37);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await excelPle(r));
  const registro = wb.worksheets[0];
  assert.equal(registro.columnCount, fila.length);
  assert.equal(registro.getRow(5).getCell(1).value, fila[0]);
  if (!notas) assert.equal(wb.getWorksheet('Estructura')?.rowCount, fila.length + 1);
  if (l.codigo === '050100') {
    assert.equal(registro.getRow(5).getCell(4).value, '001');
    assert.equal(registro.getRow(5).getCell(18).value, -27.1);
    r.filas = Array.from({ length: 75 }, () => fila);
  }
  const pdf = Buffer.from(await pdfPle(r)).toString('latin1');
  assert(pdf.startsWith('%PDF-'));
  assert(pdf.includes('%%EOF'));
  assert((pdf.match(/\/Type \/Page\b/g)?.length ?? 0) >= Math.ceil(fila.length / 7));
}
console.log('47 formatos · validación, Excel reabierto y PDF paginado.');
