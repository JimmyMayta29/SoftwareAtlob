import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { db, conContextoEmpresa } from '../config/database';
import { generarLibroInventariosActivos } from '../services/librosInventariosActivos';

// Aísla la serialización de la latencia SQL. El escenario con PostgreSQL real vive en test_pg_kardex_operativo.
const empresa = { id: 'ensayo', ruc: '20999999991', razonSocial: 'A & B <Lima> ñ' };
const formato = '2026-11';
const filas = Array.from({ length: 2000 }, (_, i) => ({
  producto_id: 'a',
  fecha: '2026-11-15',
  created_at: '2026-11-15T10:00:00Z',
  tipo_operacion_sunat: '02',
  tipo_comprobante_sunat: '01',
  serie_comprobante: 'F&01',
  numero_comprobante: '00' + i,
  cantidad_entrada: '1.0000',
  costo_unitario_entrada: '2.1000',
  costo_total_entrada: '2.10',
  cantidad_salida: '0',
  costo_unitario_salida: '0',
  costo_total_salida: '0',
  saldo_cantidad: String(i + 1),
  saldo_costo_unitario: '2.1000',
  saldo_costo_total: ((i + 1) * 2.1).toFixed(2),
  establecimiento: '0001',
  codigo_producto: 'ITEM',
  descripcion: 'A < B & C',
  tipo_existencia_sunat: '01',
  unidad_medida_sunat: 'NIU',
  metodo_valuacion: 'PROMEDIO_PONDERADO',
  apertura: false,
}));
const original = { ...db };
let fallo = false;
let consultas = 0;
const piloto = process.env.ATLOB_PILOTO_WEB;
const leer = async (i: number) => generarLibroInventariosActivos(empresa, i % 2 ? '13.1' : '12.1', formato);
try {
  db.isPostgresConnected = () => true;
  db.withEmpresaTransaction = async (_, tarea) => {
    consultas++;
    let cursor = 0;
    return tarea({
      query: async (sql: string) => {
        if (!sql.startsWith('FETCH')) return { rows: [] };
        if (fallo && cursor > 0) throw new Error('Fallo de lectura');
        const rows = filas.slice(cursor, cursor + 500);
        cursor += rows.length;
        return { rows };
      },
    } as any);
  };
  const inicio = performance.now();
  const libros = await Promise.all(Array.from({ length: 16 }, (_, i) => leer(i)));
  const ms = performance.now() - inicio;
  for (const i of [0, 1]) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(libros[i].contenido as any);
    const hoja = wb.worksheets[0];
    assert.equal(hoja.rowCount, 2006);
    assert.equal(hoja.views[0].state, 'frozen');
    assert.match(String(hoja.getCell('A2').value), /A & B <Lima> ñ/);
    assert.match(String(hoja.getCell('A3').value), /A < B & C/);
    assert.equal(hoja.getCell('C6').value, 'F&01');
    assert.equal(hoja.getCell('D6').value, '000');
    assert.equal(hoja.getCell('D506').value, '00500');
    assert.equal(hoja.getCell('F2006').formula, 'SUM(F6:F2005)');
    assert.equal(hoja.getCell('F2006').result, 2000);
    assert.equal(hoja.getCell(i ? 'L2006' : 'H2006').value, 2000);
    assert.equal(hoja.getCell('F6').numFmt, '#,##0.0000;[Red]-#,##0.0000');
    if (i) {
      assert.equal(hoja.getCell('N2006').value, 4200);
      assert.equal(hoja.getCell('H2006').result, 4200);
      assert.equal(hoja.getCell('H6').numFmt, '#,##0.00;[Red]-#,##0.00');
    } else assert.equal(hoja.columnCount, 8);
  }
  console.log('16 Excel de 2000 movimientos en ms', Math.round(ms));
  assert(ms <= 2500, 'La generación simultánea excede 2,5 s');
  process.env.ATLOB_PILOTO_WEB = '1';
  const descargar = (id: string, usuario: string, i: number) =>
    conContextoEmpresa(id, usuario, () =>
      generarLibroInventariosActivos({ ...empresa, id }, i ? '13.1' : '12.1', formato),
    );
  consultas = 0;
  const grupo = await Promise.all([
    descargar('a', 'uno', 0),
    descargar('a', 'dos', 0),
    descargar('a', 'tres', 1),
    descargar('b', 'cuatro', 0),
  ]);
  assert.equal(consultas, 3, 'Agrupar solo libros idénticos de la misma empresa');
  assert.equal(grupo[0].contenido, grupo[1].contenido);
  assert.notEqual(grupo[0].contenido, grupo[3].contenido);
  await descargar('a', 'dos', 0);
  assert.equal(consultas, 4, 'No conservar archivos entre lecturas');
  fallo = true;
  await assert.rejects(leer(1), /Fallo de lectura/);
  fallo = false;
  filas.splice(1);
  filas[0].apertura = true;
  filas.push({
    ...filas[0],
    apertura: false,
    producto_id: 'b',
    serie_comprobante: '=1+2',
    cantidad_entrada: '0.0025',
    costo_total_entrada: '0.01',
    saldo_cantidad: '0.0025',
    saldo_costo_total: '0.01',
  });
  const apertura = new ExcelJS.Workbook();
  await apertura.xlsx.load((await leer(1)).contenido as any);
  assert.equal(apertura.worksheets[0].getCell('A6').value, '01/11/2026');
  assert.equal(apertura.worksheets[0].getCell('E6').value, '16');
  assert.equal(apertura.worksheets[0].getCell('H7').result, 2.1);
  const segunda = apertura.worksheets[1];
  assert.equal(segunda.getCell('C6').value, '=1+2');
  assert.equal(segunda.getCell('C6').formula, undefined);
  assert.equal(segunda.getCell('F7').result, 0.0025);
  assert.equal(segunda.getCell('H7').result, 0.01);
  assert.equal(segunda.getCell('N7').value, 0.01);
  assert.equal(segunda.pageSetup.orientation, 'landscape');
  assert.equal(segunda.pageSetup.printTitlesRow, '1:5');
  filas.length = 0;
  const vacio = new ExcelJS.Workbook();
  await vacio.xlsx.load((await leer(0)).contenido as any);
  assert.match(String(vacio.worksheets[0].getCell('A3').value), /Sin existencias/);
} finally {
  if (piloto === undefined) delete process.env.ATLOB_PILOTO_WEB;
  else process.env.ATLOB_PILOTO_WEB = piloto;
  Object.assign(db, original);
}
