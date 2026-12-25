import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import ZipStream from 'zip-stream';
import Decimal from 'decimal.js';

// Los NUMERIC del cursor llegan como texto. Se suman con Decimal antes de escribir la fila de totales.
export interface MovimientoInventarioExcel {
  apertura: boolean;
  producto_id: string;
  fecha: string;
  tipo_comprobante_sunat: string | null;
  serie_comprobante: string | null;
  numero_comprobante: string | null;
  tipo_operacion_sunat: string;
  cantidad_entrada: string;
  costo_unitario_entrada: string;
  costo_total_entrada: string;
  cantidad_salida: string;
  costo_unitario_salida: string;
  costo_total_salida: string;
  saldo_cantidad: string;
  saldo_costo_unitario: string;
  saldo_costo_total: string;
  codigo_producto: string;
  descripcion: string;
  establecimiento: string | null;
  tipo_existencia_sunat: string;
  unidad_medida_sunat: string;
  metodo_valuacion: string;
}

const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg = 'http://schemas.openxmlformats.org/package/2006';
const letras = 'ABCDEFGHIJKLMN';
const estilos = `<styleSheet xmlns="${ns}">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.0000;[Red]-#,##0.0000"/><numFmt numFmtId="165" formatCode="#,##0.00;[Red]-#,##0.00"/></numFmts>
<fonts count="3">${[10, 13, 10].map((s, i) => `<font>${i ? '<b/>' : ''}<color rgb="FF1D1D1F"/><sz val="${s}"/><name val="Arial"/></font>`).join('')}</fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F2F5"/></patternFill></fill></fills>
<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">${[0, 0, 0, 0, 164, 165, 164, 165].map((fmt, i) => `<xf xfId="0" fontId="${[0, 1, 2, 2, 0, 0, 2, 2][i]}" numFmtId="${fmt}" borderId="0" fillId="${i === 2 ? 2 : 0}" applyFont="1" applyFill="1" applyNumberFormat="1"${i === 2 ? ' applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' : '/>'}`).join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function texto(ref: string, valor: string | null, estilo = 0) {
  const seguro = (valor ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return `<c r="${ref}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${seguro}</t></is></c>`;
}
function numero(ref: string, valor: string | number, estilo: number, formula = '') {
  const n = Number(valor);
  if (!Number.isFinite(n)) throw new Error('Importe de inventario inválido');
  return `<c r="${ref}" s="${estilo}">${formula}<v>${n}</v></c>`;
}
function encabezado(titulos: string[], anchos: number[], campos: string[]) {
  const f = titulos.length + 1;
  return `<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="${f}" topLeftCell="A${f + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
 <cols>${anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('')}</cols><sheetData>${titulos.map((t, i) => `<row r="${i + 1}"${i ? '' : ' ht="23" customHeight="1"'}>${texto('A' + (i + 1), t, i ? 0 : 1)}</row>`).join('')}${campos.length ? `<row r="${f}" ht="33" customHeight="1">${campos.map((t, i) => texto(letras[i] + f, t, 2)).join('')}</row>` : ''}`;
}
function pie(fin: string, n: number) {
  return `</sheetData><mergeCells count="${n}">${Array.from({ length: n }, (_, i) => `<mergeCell ref="A${i + 1}:${fin}${i + 1}"/>`).join('')}</mergeCells><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

// Cada hoja consume el cursor hasta el cambio de producto. Solo se conserva el lote actual y la salida comprimida.
export async function crearExcelInventario(
  lotes: AsyncIterable<MovimientoInventarioExcel[]>,
  titulo: string,
  identidad: string,
  periodo: string,
  valorizado: boolean,
) {
  const cursor = lotes[Symbol.asyncIterator]();
  let lote: MovimientoInventarioExcel[] = [],
    pos = 0;
  async function avanzar() {
    const siguiente = await cursor.next();
    lote = siguiente.done ? [] : siguiente.value;
    pos = 0;
  }
  const campos = [
    'Fecha',
    'Tipo doc.',
    'Serie',
    'Número',
    'Operación',
    ...(valorizado
      ? [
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
      : ['Entrada', 'Salida', 'Saldo']),
  ];
  const anchos = valorizado
    ? [14, 11, 12, 15, 13, 15, 15, 15, 15, 15, 15, 15, 15, 15]
    : [14, 11, 12, 15, 13, 16, 16, 16];
  const columnas = valorizado ? [0, 2, 3, 5] : [0, 1];
  const estilo = (i: number) => (valorizado && i % 3 === 2 ? 5 : 4);
  async function* hoja(p: MovimientoInventarioExcel) {
    yield encabezado(
      [
        titulo,
        identidad,
        `Establecimiento ${p.establecimiento || 'por identificar'} · ${p.codigo_producto} · ${p.descripcion}`,
        `Tipo de existencia ${p.tipo_existencia_sunat} · Unidad ${p.unidad_medida_sunat}${valorizado ? ' · ' + p.metodo_valuacion.replaceAll('_', ' ') : ''}`,
      ],
      anchos,
      campos,
    );
    const sumas = columnas.map(() => new Decimal(0));
    let fila = 5,
      saldo: string[] = [];
    while (lote[pos]?.producto_id === p.producto_id) {
      let xml = '';
      while (pos < lote.length && lote[pos].producto_id === p.producto_id) {
        const m = lote[pos++];
        if (++fila >= 1048576) throw new Error('El producto supera el límite de filas de Excel');
        const doc: [string, ...(string | null)[]] = m.apertura
          ? [periodo + '-01', '', '', '', '16']
          : [m.fecha, m.tipo_comprobante_sunat, m.serie_comprobante, m.numero_comprobante, m.tipo_operacion_sunat];
        doc[0] = doc[0].split('-').reverse().join('/');
        saldo = valorizado ? [m.saldo_cantidad, m.saldo_costo_unitario, m.saldo_costo_total] : [m.saldo_cantidad];
        const valores = m.apertura
          ? [...saldo, ...saldo.map(() => '0'), ...saldo]
          : valorizado
            ? [
                m.cantidad_entrada,
                m.costo_unitario_entrada,
                m.costo_total_entrada,
                m.cantidad_salida,
                m.costo_unitario_salida,
                m.costo_total_salida,
                ...saldo,
              ]
            : [m.cantidad_entrada, m.cantidad_salida, ...saldo];
        xml += `<row r="${fila}">`;
        for (let i = 0; i < 5; i++) xml += texto(letras[i] + fila, doc[i]);
        for (let i = 0; i < valores.length; i++) xml += numero(letras[i + 5] + fila, valores[i], estilo(i));
        xml += '</row>';
        for (let i = 0; i < columnas.length; i++) sumas[i] = sumas[i].plus(valores[columnas[i]]);
      }
      yield xml;
      if (pos === lote.length) await avanzar();
    }
    const total = fila + 1;
    let xml = `<row r="${total}">` + texto('A' + total, 'Totales', 3);
    columnas.forEach((j, i) => {
      const c = letras[5 + j];
      xml += numero(c + total, sumas[i].toNumber(), estilo(j) + 2, `<f>SUM(${c}6:${c}${fila})</f>`);
    });
    saldo.forEach((s, i) => {
      xml += numero(letras[campos.length - saldo.length + i] + total, s, estilo(i) + 2);
    });
    yield xml + '</row>' + pie(valorizado ? 'N' : 'H', 4);
  }

  const zip = new ZipStream({ zlib: { level: 1 } });
  const bloques: Buffer[] = [];
  zip.on('data', (b: Buffer) => bloques.push(b));
  const fin = finished(zip);
  const entrada = async (name: string, source: string | Readable) => {
    try {
      await Promise.race([
        fin,
        new Promise<void>((ok, fail) => {
          if (source instanceof Readable) source.once('error', fail);
          zip.entry(typeof source === 'string' ? Buffer.from(source) : source, { name }, (err) =>
            err ? fail(err) : ok(),
          );
        }),
      ]);
    } finally {
      if (source instanceof Readable) source.destroy();
    }
  };
  try {
    await avanzar();
    const hojas: string[] = [];
    while (lote[pos]) {
      hojas.push('Existencia ' + (hojas.length + 1));
      await entrada(
        `xl/worksheets/sheet${hojas.length}.xml`,
        Readable.from(hoja(lote[pos]), { objectMode: false }),
      );
    }
    if (!hojas.length) {
      hojas.push('Inventario');
      await entrada(
        'xl/worksheets/sheet1.xml',
        encabezado([titulo, identidad, 'Sin existencias ni movimientos en el período.'], [24, 24, 24], []) +
          pie('C', 3),
      );
    }
    const porHoja = (fn: (n: number, nombre: string) => string) =>
      hojas.map((nombre, i) => fn(i + 1, nombre)).join('');
    const tipo = (ruta: string, nombre: string) =>
      `<Override PartName="/xl/${ruta}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${nombre}+xml"/>`;
    const relacion = (id: number, ruta: string, tipo: string) =>
      `<Relationship Id="rId${id}" Type="${rel}/${tipo}" Target="${ruta}.xml"/>`;
    await entrada(
      '[Content_Types].xml',
      `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${tipo('workbook', 'sheet.main')}${tipo('styles', 'styles')}${porHoja((n) => tipo('worksheets/sheet' + n, 'worksheet'))}</Types>`,
    );
    await entrada(
      '_rels/.rels',
      `<Relationships xmlns="${pkg}/relationships">${relacion(1, 'xl/workbook', 'officeDocument')}</Relationships>`,
    );
    await entrada(
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="${pkg}/relationships">${relacion(0, 'styles', 'styles')}${porHoja((n) => relacion(n, 'worksheets/sheet' + n, 'worksheet'))}</Relationships>`,
    );
    await entrada(
      'xl/workbook.xml',
      `<workbook xmlns="${ns}" xmlns:r="${rel}"><bookViews><workbookView/></bookViews><sheets>${porHoja((n, nombre) => `<sheet name="${nombre}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets><definedNames>${porHoja((n, nombre) => `<definedName name="_xlnm.Print_Titles" localSheetId="${n - 1}">'${nombre}'!$1:$${nombre === 'Inventario' ? 3 : 5}</definedName>`)}</definedNames></workbook>`,
    );
    await entrada('xl/styles.xml', estilos);
    zip.finalize();
    await fin;
    return Buffer.concat(bloques);
  } finally {
    zip.destroy();
    await fin.catch(() => {});
    await cursor.return?.();
  }
}
