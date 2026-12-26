import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';
import { DATOS_EMPRESA_DEMO } from '../repositories/empresaRepository';
import { sireImportacionService as sire } from '../services/sireImportacionService';
import { periodoService } from '../services/periodoService';

process.env.NODE_ENV = 'test';
const { id, ruc } = DATOS_EMPRESA_DEMO;
const columnas = [
  'RUC', 'Razón Social', 'Período', 'CAR SUNAT', 'Fecha de emisión', 'Tipo CP/Doc',
  'Serie del CDP', 'Nro CP', 'Tipo Doc Identidad', 'Nro Doc Identidad',
  'Apellidos Nombres Razón Social', 'Moneda', 'BI Gravado DG', 'IGV/IPM DG', 'Clasif Bss', 'Total CP',
];
function fila(numero: number, empresa = ruc, periodo = '202611', clase = '4') {
  return [
    empresa, 'ENSAYO', periodo, '2099999999901FZ01' + String(numero).padStart(10, '0'),
    '15/11/2026', '01', 'FZ01', numero, '6', '20999999999', 'PROVEEDOR', 'PEN', 100, 18, clase, 118,
  ];
}
function analizar(filas: ReturnType<typeof fila>[], mes = '2026-11', cabecera = columnas) {
  const zip = new AdmZip();
  zip.addFile('propuesta.txt', Buffer.from([cabecera, ...filas].map(f => f.join('|')).join('\r\n')));
  return sire.analizarArchivoZip(id, 'COMPRAS', mes, zip.toBuffer(), 'propuesta.zip');
}

const valido = await analizar([fila(1), fila(2, ruc, '2026-11')], '202611');
assert.equal(valido.totalRegistros, 2);
const original = valido.filas[0];
assert.equal(original.rucEmpresa, ruc);
assert.equal(original.tipoRegistro, 'COMPRAS');
assert.equal(original.clasificacionBssSss, '4');
assert.equal(original.total, 118);
await assert.rejects(analizar([fila(1, '20111111111')]), /SIRE_RUC_INCOMPATIBLE/);
await assert.rejects(analizar([fila(1), fila(2, '20111111111')]), /SIRE_RUC_INCOMPATIBLE: Fila 3/);
await assert.rejects(analizar([fila(1), fila(2, ruc, '202610')]), /SIRE_PERIODO_INCOMPATIBLE/);
await assert.rejects(analizar([fila(1, ruc, '')]), /SIRE_PERIODO_INCOMPATIBLE/);
await assert.rejects(analizar([fila(1)], '2026-13'), /SIRE_PERIODO_INVALIDO/);
await assert.rejects(analizar([fila(1, ruc, '202611', '9')]), /SIRE_CLASIFICACION_INVALIDA/);
await assert.rejects(analizar([fila(1)], '202611', columnas.map(c => c === 'Período' ? 'Otro' : c)), /COLUMNA_FALTANTE/);

// Una fila incompatible al final debe detener la operación antes de procesar la primera.
const resolver = periodoService.obtenerPorCodigo;
let consultas = 0;
try {
  periodoService.obtenerPorCodigo = async () => {
    consultas++;
    throw new Error('El lote inválido alcanzó la contabilización');
  };
  for (const [cambio, error] of [
    [{ rucEmpresa: '20111111111' }, /SIRE_RUC_INCOMPATIBLE/],
    [{ periodo: '202612' }, /SIRE_PERIODO_INCOMPATIBLE/],
    [{ tipoRegistro: 'VENTAS' }, /SIRE_ORIGEN_INVALIDO/],
    [{ clasificacionBssSss: '0' }, /SIRE_CLASIFICACION_INVALIDA/],
  ] as const) {
    await assert.rejects(
      sire.contabilizarFilasSeleccionadas(id, 'COMPRAS', '2026-11', [original, { ...original, ...cambio }], 'qa'),
      error,
    );
  }
  assert.equal(consultas, 0);
} finally {
  periodoService.obtenerPorCodigo = resolver;
}
console.log('SIRE · RUC, período, tipo de registro y clasificación comprobados en lectura y contabilización.');
