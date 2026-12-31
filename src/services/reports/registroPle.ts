import { anual, columnasPle, libroPle, type ReportePle } from '../../../shared/registroPle';

export function estructura(r: ReportePle) {
  const libro = libroPle(r.codigo);
  const campos = columnasPle(
    libro,
    r.filas.reduce((n, f) => Math.max(n, f.length), 0),
  );
  const nombres = campos.map(([nombre], i) => i + 1 + '. ' + nombre);
  const titulo = libro.numero + ' ' + libro.titulo;
  const empresa = r.ruc + ' · ' + r.empresa + ' · ' + (anual(r.codigo) ? r.periodo.slice(0, 4) : r.periodo);
  const estado = r.totalErrores
    ? r.totalErrores + ' observaciones'
    : r.filas.length
      ? 'Revisión interna'
      : 'Sin registros';
  const control = r.fuente + ' · ' + r.filas.length + (r.filas.length === 1 ? ' fila · ' : ' filas · ') + estado;
  return { campos, nombres, titulo, empresa, control };
}

export async function excelPle(r: ReportePle) {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  const { campos, nombres, titulo, empresa, control } = estructura(r);
  const hoja = libro.addWorksheet('Registro', { views: [{ state: 'frozen', ySplit: 4, xSplit: 1 }] });
  function banda(fila: ReturnType<typeof hoja.addRow>) {
    fila.eachCell((c) => {
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF203B57' } };
      c.alignment = { vertical: 'middle', wrapText: true };
    });
  }
  for (const texto of [titulo, empresa, control]) {
    const linea = hoja.addRow([texto]);
    hoja.mergeCells(linea.number, 1, linea.number, Math.min(6, nombres.length));
    linea.height = 30;
    linea.font = { bold: true, size: 11 };
    linea.alignment = { wrapText: true, vertical: 'middle' };
  }
  const cabecera = hoja.addRow(nombres.map((n) => (n.length > 100 ? n.slice(0, 97) + '…' : n)));
  cabecera.height = 88;
  banda(cabecera);
  campos.forEach(([nombre, longitud], i) => {
    const columna = hoja.getColumn(i + 1);
    columna.width = nombre === 'Contenido' ? 100 : Math.max(20, Math.min(42, nombre.length + 4));
    if (longitud.includes('decimal')) {
      const d = Number(longitud.match(/(\d+) decimal/)?.[1] ?? 2);
      columna.numFmt = '#,##0.' + '0'.repeat(Math.min(2, d)) + '#'.repeat(Math.max(0, d - 2));
    }
  });
  hoja.autoFilter = { from: 'A4', to: { row: 4, column: nombres.length } };
  for (const fila of r.filas) {
    const registro = hoja.addRow(
      fila.map((v, i) =>
        campos[i][1].includes('decimal') && /^-?\d+(?:\.\d+)?$/.test(v) && v.replace(/\D/g, '').length <= 15
          ? Number(v)
          : v,
      ),
    );
    registro.alignment = { vertical: 'top', wrapText: true };
    registro.height = Math.min(
      405,
      Math.max(20, ...fila.map((v, i) => 15 * Math.ceil(v.length / (hoja.getColumn(i + 1).width! - 3)))),
    );
  }
  const revision = libro.addWorksheet('Verificación');
  banda(revision.addRow(['Fila', 'Campo', 'Descripción', 'Revisión interna']));
  [12, 12, 52, 84].forEach((n, i) => (revision.getColumn(i + 1).width = n));
  for (const aviso of r.avisos) revision.addRow(['', '', 'Aviso', aviso]);
  for (const e of r.errores) revision.addRow([e.linea, e.columna, e.nombreCampo, e.mensaje]);
  revision.addRow(['', '', 'Total', control]);
  revision.eachRow((row) => {
    row.alignment = { wrapText: true, vertical: 'top' };
  });
  if (r.totalErrores > r.errores.length)
    revision.addRow(['', '', 'Detalle', 'Se muestran las primeras ' + r.errores.length + ' incidencias.']);
  if (r.rubros && Object.keys(r.rubros).length) {
    const rubros = libro.addWorksheet('Rubros');
    banda(rubros.addRow(['Código', 'Descripción']));
    rubros.getColumn(1).width = 16;
    rubros.getColumn(2).width = 100;
    for (const par of Object.entries(r.rubros)) rubros.addRow(par);
  }
  if (r.codigo !== '032300') {
    const guia = libro.addWorksheet('Estructura', { views: [{ state: 'frozen', ySplit: 1 }] });
    banda(guia.addRow(['Campo', 'Descripción', 'Longitud', 'Tipo', 'Obligatorio', 'Clave', 'Observaciones']));
    [10, 51, 26, 18, 16, 12, 86].forEach((n, i) => (guia.getColumn(i + 1).width = n));
    campos.forEach(([n, l, t, o, k, a], i) => {
      const fila = guia.addRow([i + 1, n, l, t, o ? 'Sí' : 'No', k ? 'Sí' : 'No', a]);
      fila.alignment = { wrapText: true, vertical: 'top' };
      fila.height = Math.min(405, 16 * Math.ceil(Math.max(3, n.length / 44, a.length / 75)));
    });
  }
  return libro.xlsx.writeBuffer();
}

export async function pdfPle(r: ReportePle) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const { nombres, titulo, empresa, control, campos } = estructura(r);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const ancho = pdf.internal.pageSize.width - 56;
  const avisos = [
    ...r.avisos,
    ...r.errores.map((e) => 'Fila ' + e.linea + ' · Campo ' + e.columna + ' · ' + e.mensaje),
  ];
  const rubros = Object.entries(r.rubros ?? {});
  function tabla(seccion: string, head: string[], body: string[][], numeros: number[] = [], notas = false) {
    if (seccion !== 'Registro') pdf.addPage();
    pdf.setFontSize(11);
    const tituloLineas = pdf.splitTextToSize(titulo, ancho);
    pdf.setFontSize(9);
    const empresaLineas = pdf.splitTextToSize(empresa, ancho);
    const alto = 42 + tituloLineas.length * 13 + empresaLineas.length * 11;
    autoTable(pdf, {
      head: [head],
      body,
      margin: { left: 28, right: 28, top: alto, bottom: 32 },
      theme: 'striped',
      styles: {
        fontSize: 8,
        cellPadding: 4,
        overflow: 'linebreak',
        cellWidth: notas ? 'auto' : ancho / head.length,
      },
      columnStyles: notas
        ? { 0: { cellWidth: 42 }, 1: { cellWidth: 155 }, 2: { cellWidth: ancho - 292 }, 3: { cellWidth: 95 } }
        : {},
      headStyles: { fillColor: [32, 59, 87] },
      rowPageBreak: 'avoid',
      didParseCell: (d) => {
        if (d.section === 'body' && numeros.includes(d.column.index)) d.cell.styles.halign = 'right';
      },
      didDrawPage: () => {
        pdf.setTextColor(30, 45, 65).setFontSize(11).text(tituloLineas, 28, 25);
        pdf.setFontSize(9).text(empresaLineas, 28, 25 + tituloLineas.length * 13);
        pdf.text(control + ' · ' + seccion, 28, alto - 7);
        pdf.text('Página ' + pdf.getNumberOfPages(), 28, 578);
      },
    });
  }
  const notas = r.codigo === '032300';
  for (let i = 0; i < nombres.length; i += 7) {
    const camposGrupo = nombres.slice(i, i + 7).map((n) => (n.length > 95 ? n.slice(0, 92) + '…' : n));
    const numeros = campos.slice(i, i + 7).flatMap((c, j) => (c[1].includes('decimal') ? [j + 1] : []));
    const filas = r.filas.map((f, j) =>
      notas ? f : [String(j + 1), ...camposGrupo.map((_, k) => f[i + k] ?? '')],
    );
    tabla(
      i ? 'Campos ' + (i + 1) + ' a ' + (i + camposGrupo.length) : 'Registro',
      notas ? nombres : ['Fila', ...camposGrupo],
      filas,
      numeros,
      notas,
    );
  }
  if (rubros.length) tabla('Catálogo propio', ['Código', 'Rubro'], rubros);
  if (avisos.length)
    tabla(
      'Verificación',
      ['Observaciones · hasta 100 incidencias'],
      avisos.map((a) => [a]),
    );
  return pdf.output('arraybuffer');
}

export async function descargarPle(r: ReportePle, tipo: 'PDF' | 'Excel') {
  const contenido = tipo === 'PDF' ? await pdfPle(r) : await excelPle(r);
  const blob = new Blob([contenido as ArrayBuffer], {
    type: tipo === 'PDF' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Reporte_' + r.nombre.slice(0, -4) + (tipo === 'PDF' ? '.pdf' : '.xlsx');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
