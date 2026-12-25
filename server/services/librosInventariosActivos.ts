import { PassThrough } from 'node:stream';
import type ExcelJS from 'exceljs';
import Decimal from 'decimal.js';
import { db } from '../config/database';
import { finMes } from './periodoInventario';
import { movimientoDb } from './kardexService';

type Libro = '7.1' | '12.1' | '13.1';
type Identidad = { id: string; ruc: string; razonSocial: string };
const nombres: Record<Libro, string> = {
  '7.1': 'Registro de Activos Fijos',
  '12.1': 'Registro de Inventario Permanente en Unidades Físicas',
  '13.1': 'Registro de Inventario Permanente Valorizado',
};

function formatoHoja(libro: ExcelJS.Workbook, nombre: string, titulo: string, datos: string[], anchos: number[]) {
  const hoja = libro.addWorksheet(nombre, {
    views: [{ state: 'frozen', ySplit: datos.length + 2 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  hoja.columns = anchos.map((width) => ({
    width,
    style: { font: { name: 'Arial', size: 10, color: { argb: 'FF1D1D1F' } } },
  }));
  for (const texto of [titulo, ...datos]) {
    const fila = hoja.addRow([texto]);
    hoja.mergeCells(fila.number, 1, fila.number, anchos.length);
  }
  hoja.getRow(1).font = { name: 'Arial', size: 13, bold: true };
  hoja.getRow(1).height = 23;
  return hoja;
}

function cabecera(hoja: ExcelJS.Worksheet, campos: string[]) {
  const fila = hoja.addRow(campos);
  fila.height = 33;
  fila.eachCell((celda) => {
    celda.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1D1D1F' } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F2F5' } };
    celda.alignment = { vertical: 'middle', wrapText: true };
  });
  if ('rowCount' in hoja) hoja.views = [{ state: 'frozen', ySplit: fila.number }];
  hoja.pageSetup.printTitlesRow = `1:${fila.number}`;
}

const fecha = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '');
const dinero = '#,##0.00;[Red]-#,##0.00';
const cantidad = '#,##0.0000;[Red]-#,##0.0000';

async function registroAnual(libro: ExcelJS.Workbook, empresa: Identidad, anio: string) {
  if (!/^\d{4}$/.test(anio)) throw new Error('Seleccione un ejercicio válido.');
  const { rows } = await db.query(
    `SELECT f.*,f.fecha_adquisicion::text AS adquirido,f.fecha_inicio_uso::text AS inicio,
    COALESCE(d.anterior,0) AS anterior,COALESCE(d.ejercicio,0) AS ejercicio,
    f.depreciacion_acumulada_tributaria - COALESCE(d.registrado,0) AS sin_desglose
    FROM activos_fijos f LEFT JOIN LATERAL (
      SELECT SUM(x.importe_tributario) AS registrado,
        SUM(x.importe_tributario) FILTER(WHERE a.estado='CONTABILIZADO' AND x.periodo<($2 || '-01')) AS anterior,
        SUM(x.importe_tributario) FILTER(WHERE a.estado='CONTABILIZADO' AND LEFT(x.periodo,4)=$2) AS ejercicio
      FROM depreciaciones_activos x JOIN asientos a ON a.id=x.asiento_id AND a.empresa_id=x.empresa_id
      WHERE x.empresa_id=f.empresa_id AND x.activo_id=f.id
    ) d ON true WHERE f.empresa_id=$1 AND f.fecha_adquisicion<=($2 || '-12-31')::date ORDER BY f.codigo_activo`,
    [empresa.id, anio],
  );
  const legado = rows.some((r) => Number(r.sin_desglose) !== 0 || r.estado === 'BAJA');
  const hoja = formatoHoja(
    libro,
    '7.1',
    `Formato 7.1 · ${nombres['7.1']}`,
    [
      `Ejercicio ${anio} · RUC ${empresa.ruc} · ${empresa.razonSocial}`,
      ...(legado
        ? [
            'Revise los activos con baja sin fecha o depreciación histórica sin desglose. Sus importes históricos afectados se dejan en blanco.',
          ]
        : []),
    ],
    [16, 14, 35, 16, 16, 18, 16, 16, 14, 14, 14, 18, 16, 16, 15, 15, 14, 16, 14, 18, 18, 16, 16, 18, 16, 18],
  );
  cabecera(hoja, [
    'Código',
    'Cuenta contable',
    'Descripción',
    'Marca',
    'Modelo',
    'Serie o placa',
    'Saldo inicial',
    'Adquisiciones y adiciones',
    'Mejoras',
    'Retiros o bajas',
    'Otros ajustes',
    'Valor histórico al 31/12',
    'Ajuste por inflación',
    'Valor ajustado al 31/12',
    'Adquisición',
    'Inicio de uso',
    'Método',
    'Autorización',
    'Tasa anual (%)',
    'Depreciación anterior',
    'Depreciación del ejercicio',
    'Depreciación de bajas',
    'Otros ajustes de depreciación',
    'Depreciación acumulada histórica',
    'Ajuste por inflación',
    'Depreciación acumulada ajustada',
  ]);
  const inicio = hoja.rowCount + 1;
  for (const r of rows) {
    const adquirido = r.adquirido.startsWith(anio);
    const valor = Number(r.valor_adquisicion_soles);
    const historicoCompleto = Number(r.sin_desglose) === 0 && r.estado !== 'BAJA';
    hoja.addRow([
      r.codigo_activo,
      r.cuenta_activo_pcge,
      r.descripcion,
      r.marca,
      r.modelo,
      r.serie_placa,
      adquirido ? 0 : valor,
      adquirido ? valor : 0,
      0,
      r.estado === 'BAJA' ? null : 0,
      0,
      r.estado === 'BAJA' ? null : valor,
      null,
      null,
      fecha(r.adquirido),
      fecha(r.inicio),
      'Línea recta',
      '',
      Number(r.tasa_depreciacion_tributaria_anual),
      historicoCompleto ? Number(r.anterior) : null,
      Number(r.ejercicio),
      r.estado === 'BAJA' ? null : 0,
      0,
      historicoCompleto ? new Decimal(r.anterior).plus(r.ejercicio).toNumber() : null,
      null,
      null,
    ]);
  }
  totales(
    hoja,
    inicio,
    [7, 8, 9, 10, 11, 12, 20, 21, 22, 23, 24].filter((col) => !legado || ![10, 12, 20, 22, 24].includes(col)),
  );
  for (const col of [7, 8, 9, 10, 11, 12, 13, 14, 19, 20, 21, 22, 23, 24, 25, 26]) hoja.getColumn(col).numFmt = dinero;
}

function totales(hoja: ExcelJS.Worksheet, inicio: number, columnas: number[]) {
  const fin = hoja.rowCount;
  const total = hoja.addRow(['Totales']);
  total.font = { bold: true };
  for (const col of columnas) {
    const letra = hoja.getColumn(col).letter;
    let resultado = new Decimal(0);
    for (let fila = inicio; fila <= fin; fila++) resultado = resultado.plus(Number(hoja.getCell(fila, col).value || 0));
    total.getCell(col).value =
      fin >= inicio ? { formula: `SUM(${letra}${inicio}:${letra}${fin})`, result: resultado.toNumber() } : 0;
  }
}

async function registroInventario(
  libro: ExcelJS.Workbook,
  empresa: Identidad,
  periodo: string,
  codigo: '12.1' | '13.1',
) {
  finMes(periodo);
  const valorizado = codigo === '13.1';
  await db.withEmpresaTransaction(empresa.id, async (client) => {
    await client.query(
      `DECLARE filas_libro NO SCROLL CURSOR FOR WITH apertura AS (
      SELECT DISTINCT ON (producto_id) * FROM movimientos_kardex WHERE empresa_id=$1 AND NOT (datos ? 'anulado') AND periodo<$2
       ORDER BY producto_id, fecha DESC, created_at DESC, id DESC
    ), movimientos AS (
      SELECT m.*, false AS apertura FROM movimientos_kardex m WHERE empresa_id=$1 AND NOT (datos ? 'anulado') AND periodo=$2
      UNION ALL SELECT a.*, true AS apertura FROM apertura a WHERE saldo_cantidad<>0
    ) SELECT m.*, m.fecha::text AS fecha, p.codigo_producto,p.descripcion,p.establecimiento,
        p.tipo_existencia_sunat,p.unidad_medida_sunat,p.metodo_valuacion
      FROM movimientos m JOIN articulos_kardex p ON p.id=m.producto_id AND p.empresa_id=m.empresa_id
      ORDER BY p.codigo_producto,p.id,m.apertura DESC,m.fecha,m.created_at,m.id`,
      [empresa.id, periodo],
    );
    let id = '',
      hojas = 0;
    let hoja!: ExcelJS.Worksheet;
    let ultima: ReturnType<typeof movimientoDb>;
    const columnas = valorizado ? [6, 8, 9, 11] : [6, 7];
    const sumas = new Map<number, Decimal>();
    function cerrar() {
      const total = hoja.addRow(['Totales']);
      total.font = { bold: true };
      for (const col of columnas) {
        const letra = hoja.getColumn(col).letter;
        total.getCell(col).value = {
          formula: `SUM(${letra}6:${letra}${total.number - 1})`,
          result: sumas.get(col)!.toNumber(),
        };
      }
      total.getCell(valorizado ? 12 : 8).value = ultima.saldoCantidad;
      if (valorizado) {
        total.getCell(13).value = ultima.saldoCostoUnitario;
        total.getCell(14).value = ultima.saldoCostoTotal;
      }
      total.commit();
      hoja.commit();
    }
    while (true) {
      const { rows } = await client.query('FETCH FORWARD 500 FROM filas_libro');
      if (!rows.length) break;
      for (const raw of rows) {
        if (id !== raw.producto_id) {
          if (id) cerrar();
          id = raw.producto_id;
          sumas.clear();
          const p = raw;
          const anchos = valorizado
            ? [14, 11, 12, 15, 13, 15, 15, 15, 15, 15, 15, 15, 15, 15]
            : [14, 11, 12, 15, 13, 16, 16, 16];
          hoja = formatoHoja(
            libro,
            `Existencia ${++hojas}`,
            `Formato ${codigo} · ${nombres[codigo]}`,
            [
              `Período ${periodo} · RUC ${empresa.ruc} · ${empresa.razonSocial}`,
              `Establecimiento ${p.establecimiento || 'por identificar'} · ${p.codigo_producto} · ${p.descripcion}`,
              `Tipo de existencia ${p.tipo_existencia_sunat} · Unidad ${p.unidad_medida_sunat}${valorizado ? ' · ' + p.metodo_valuacion.replaceAll('_', ' ') : ''}`,
            ],
            anchos,
          );
          const campos = ['Fecha', 'Tipo doc.', 'Serie', 'Número', 'Operación'];
          cabecera(
            hoja,
            valorizado
              ? [
                  ...campos,
                  'Entrada cant.',
                  'Entrada costo unit.',
                  'Entrada costo total',
                  'Salida cant.',
                  'Salida costo unit.',
                  'Salida costo total',
                  'Saldo cant.',
                  'Saldo costo unit.',
                  'Saldo costo total',
                ]
              : [...campos, 'Entrada', 'Salida', 'Saldo'],
          );
          for (let col = 6; col <= anchos.length; col++)
            hoja.getColumn(col).numFmt = valorizado && [8, 11, 14].includes(col) ? dinero : cantidad;
        }
        const m = movimientoDb(raw);
        const documento = raw.apertura
          ? [fecha(periodo + '-01'), '', '', '', '16']
          : [
              fecha(m.fecha),
              m.tipoComprobanteSUNAT || '',
              m.serieComprobante || '',
              m.numeroComprobante || '',
              m.tipoOperacionSUNAT,
            ];
        const entradas = raw.apertura
          ? [m.saldoCantidad, m.saldoCostoUnitario, m.saldoCostoTotal]
          : [m.cantidadEntrada, m.costoUnitarioEntrada, m.costoTotalEntrada];
        const salidas = raw.apertura ? [0, 0, 0] : [m.cantidadSalida, m.costoUnitarioSalida, m.costoTotalSalida];
        const fila = hoja.addRow(
          valorizado
            ? [...documento, ...entradas, ...salidas, m.saldoCantidad, m.saldoCostoUnitario, m.saldoCostoTotal]
            : [...documento, entradas[0], salidas[0], m.saldoCantidad],
        );
        for (const col of columnas)
          sumas.set(col, (sumas.get(col) || new Decimal(0)).plus(Number(fila.getCell(col).value)));
        fila.commit();
        ultima = m;
      }
    }
    await client.query('CLOSE filas_libro');
    if (id) cerrar();
    if (!hojas)
      formatoHoja(
        libro,
        'Inventario',
        `Formato ${codigo} · ${nombres[codigo]}`,
        [
          `Período ${periodo} · RUC ${empresa.ruc} · ${empresa.razonSocial}`,
          'Sin existencias ni movimientos en el período.',
        ],
        [24, 24, 24],
      ).commit();
  });
}

export async function generarLibroInventariosActivos(empresa: Identidad, codigo: Libro, periodo: string) {
  if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
  const { Workbook, stream } = (await import('exceljs')).default;
  if (codigo !== '7.1') {
    const salida = new PassThrough();
    const bloques: Buffer[] = [];
    salida.on('data', (bloque: Buffer) => bloques.push(bloque));
    const writer = new stream.xlsx.WorkbookWriter({ stream: salida, useStyles: true, useSharedStrings: false, zip:{zlib:{level:1}} });
    writer.creator = 'ATLOB ERP';
    try {
      await registroInventario(writer as unknown as ExcelJS.Workbook, empresa, periodo, codigo);
      await writer.commit();
      return { contenido: Buffer.concat(bloques), nombre: `Registro-${codigo}-${empresa.ruc}-${periodo}.xlsx` };
    } finally {
      salida.destroy();
    }
  }
  const libro = new Workbook();
  libro.creator = 'ATLOB ERP';
  await registroAnual(libro, empresa, periodo);
  return {
    contenido: Buffer.from(await libro.xlsx.writeBuffer()),
    nombre: `Registro-${codigo}-${empresa.ruc}-${periodo}.xlsx`,
  };
}
