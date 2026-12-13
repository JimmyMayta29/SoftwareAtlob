import {jsPDF} from '../documentoReporte';
import {formatearImporteEstandar,formatearFechaHoraEmision24h} from './formatoEstandarEngine';
import type {Pdt621ResumenPdfParams,Pdt621CasillasOficiales} from './formatoEstandarEngine';
export function generarPdtPreliminarPdf(params: Pdt621ResumenPdfParams,c:Pdt621CasillasOficiales): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4',fuenteFlexible:true });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const marginX = 10;
  const usableW = pageWidth - marginX * 2; // 190 mm exactos


  const periodoCompacto = params.periodo.replace('-', '');
  const tipoDecl = params.esRectificatoria ? 'Rectificatoria' : 'Original';
  const nroOrden = params.numeroOrden || 'Pendiente';
  const fechaPres = params.fechaPresentacion || 'Pendiente';

  const fmtMonto = (val: number | undefined | null, mostrarCero = false): string => {
    if (val === undefined || val === null || Number.isNaN(val)) return '';
    if (val === 0 && !mostrarCero) return '';
    return formatearImporteEstandar(val);
  };

  const fmtRatio = (val: number | undefined | null): string => {
    if (val === undefined || val === null || Number.isNaN(val)) return '';
    return Number(val).toFixed(4);
  };

  // Helper: Encabezado Oficial SUNAT 0621 (idéntico al sistema)
  const dibujarEncabezadoSunat = (paginaNum: number): number => {
    const y0 = 8;
    const hTotal = 25;
    const wIzq = 44;
    const wDer = 34;
    const wCen = usableW - wIzq - wDer; // 112 mm
    const xCen = marginX + wIzq;
    const xDer = xCen + wCen;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(100, 116, 139); // slate-500 hairline
    doc.setLineWidth(0.25);
    doc.rect(marginX, y0, usableW, hTotal, 'FD');

    // Divisores verticales
    doc.line(xCen, y0, xCen, y0 + hTotal);
    doc.line(xDer, y0, xDer, y0 + hTotal);

    // Columna Izquierda: SUNAT / DECLARACIÓN PAGO / 0621
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('SUNAT', marginX + wIzq / 2, y0 + 6, { align: 'center' });
    doc.setFontSize(6.5);
    doc.setTextColor(51, 65, 85);
    doc.text('DECLARACIÓN PAGO', marginX + wIzq / 2, y0 + 10, { align: 'center' });
    doc.setFont('courier', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(15, 23, 42);
    doc.text('0621', marginX + wIzq / 2, y0 + 21, { align: 'center' });

    // Columna Centro: barra título + metadatos
    doc.setFillColor(248, 250, 252);
    doc.rect(xCen, y0, wCen, 5.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('PDT IGV - RENTA MENSUAL', xCen + wCen / 2, y0 + 3.9, { align: 'center' });

    const mx = xCen + 2.5;
    const valX = xCen + 23;
    const col2LblX = xCen + 62;
    const col2ValX = xCen + 86;

    doc.setFontSize(6.8);
    const pintarMeta = (lbl: string, val: string, xL: number, xV: number, y: number, mono = false, maxW = 86) => {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(lbl, xL, y);
      doc.setFont(mono ? 'courier' : 'helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      const fuenteValor=Math.min(6.8,6.8*maxW/Math.max(.1,doc.getTextWidth(val)));
      doc.setFontSize(fuenteValor);doc.text(val,xV,y);doc.setFontSize(6.8);
    };

    pintarMeta('RUC', params.empresa.ruc, mx, valX, y0 + 9.2, true);
    pintarMeta('Razón Social', params.empresa.razonSocial.toUpperCase(), mx, valX, y0 + 12.8, false);
    pintarMeta('N° de Orden', nroOrden, mx, valX, y0 + 16.4, true, 36);
    pintarMeta('Período', periodoCompacto, col2LblX, col2ValX, y0 + 16.4, true, 24);
    pintarMeta('Declaración', tipoDecl, mx, valX, y0 + 20.0, false, 36);
    pintarMeta('F. Presentación', fechaPres, col2LblX, col2ValX, y0 + 20.0, true, 24);
    pintarMeta('Moneda', 'Soles', mx, valX, y0 + 23.5, false, 36);
    pintarMeta('Estado', `${params.estado} (v${params.version})`, col2LblX, col2ValX, y0 + 23.5, false, 24);

    // Columna Derecha: Copia contribuyente / (Pag. N) / ATLOB ERP
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Copia para el', xDer + wDer / 2, y0 + 5.5, { align: 'center' });
    doc.text('contribuyente', xDer + wDer / 2, y0 + 8.8, { align: 'center' });
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`(Pag. ${paginaNum})`, xDer + wDer / 2, y0 + 15.5, { align: 'center' });
    doc.setFont('courier', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text('ATLOB ERP', xDer + wDer / 2, y0 + 22.8, { align: 'center' });

    return y0 + hTotal;
  };

  // Helper: Celda de Casilla SUNAT [100 | 110,021.16] con borde fino exacto
  const dibujarCeldaCasilla = (
    x: number,
    y: number,
    w: number,
    h: number,
    casilla?: string,
    valorTexto?: string,
    opts?: { negativo?: boolean; destacado?: boolean }
  ) => {
    const padX = 1.2;
    const padY = 0.7;
    const bx = x + padX;
    const by = y + padY;
    const bw = w - padX * 2;
    const bh = h - padY * 2;
    const wNum = 9.5;

    if (!casilla) return;

    // Caja blanca externa
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(186, 198, 212);
    doc.setLineWidth(0.15);
    doc.rect(bx, by, bw, bh, 'FD');

    // Mini-caja de código de casilla en gris suave
    doc.setFillColor(241, 245, 249);
    doc.rect(bx, by, wNum, bh, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(51, 65, 85);
    doc.text(casilla, bx + wNum / 2, by + bh / 2 + 1.1, { align: 'center' });

    if (valorTexto) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(opts?.destacado ? 7.2 : 6.9);
      if (opts?.negativo) {
        doc.setTextColor(190, 18, 60);
      } else {
        doc.setTextColor(15, 23, 42);
      }
      doc.text(valorTexto, bx + bw - 1.4, by + bh / 2 + 1.1, { align: 'right' });
    }
  };

  // Helper: Renderizar tabla de 3 columnas (Pág. 1: CONCEPTO | BASE | TRIBUTO)
  const dibujarSeccionPag1 = (
    yStart: number,
    tituloIzq: string,
    tituloDer: string,
    filas: Array<{
      concepto: string;
      casBase?: string;
      txtBase?: string;
      negBase?: boolean;
      casTrib?: string;
      txtTrib?: string;
      negTrib?: boolean;
      destacado?: boolean;
      sinBanda?: boolean;
    }>,
    bandas?: Array<{ label: string; startIdx: number; count: number }>
  ): number => {
    const hHeader = 5.0;
    const hSub = 4.5;
    const hRow = 5.45;
    const wBanda = 5.5;
    const wBase = 44;
    const wTrib = 44;
    const wConceptoTotal = usableW - wBase - wTrib; // 102 mm
    const xBase = marginX + wConceptoTotal;
    const xTrib = xBase + wBase;
    const hTotal = hHeader + hSub + filas.length * hRow;

    // 1. Barra de título de sección
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.25);
    doc.rect(marginX, yStart, usableW, hHeader, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(15, 23, 42);
    doc.text(tituloIzq, marginX + 2, yStart + 3.5);
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    doc.text(tituloDer, marginX + usableW - 2, yStart + 3.5, { align: 'right' });

    // 2. Subcabecera CONCEPTO | BASE | TRIBUTO
    const ySub = yStart + hHeader;
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, ySub, usableW, hSub, 'FD');
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.18);
    doc.line(xBase, ySub, xBase, ySub + hSub);
    doc.line(xTrib, ySub, xTrib, ySub + hSub);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(30, 41, 59);
    doc.text('CONCEPTO', marginX + 2, ySub + 3.2);
    doc.text('BASE', xBase + wBase / 2, ySub + 3.2, { align: 'center' });
    doc.text('TRIBUTO', xTrib + wTrib / 2, ySub + 3.2, { align: 'center' });

    // 3. Filas
    let y = ySub + hSub;
    const yFilasStart = y;

    filas.forEach((f) => {
      if (f.destacado) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, usableW, hRow, 'F');
      }

      // Líneas divisorias finas de fila y columnas
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.15);
      const xLineaIzq = !f.sinBanda && bandas ? marginX + wBanda : marginX;
      doc.line(xLineaIzq, y + hRow, marginX + usableW, y + hRow);

      doc.setDrawColor(186, 198, 212);
      doc.line(xBase, y, xBase, y + hRow);
      doc.line(xTrib, y, xTrib, y + hRow);

      if (f.destacado) {
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.22);
        doc.line(marginX, y, marginX + usableW, y);
      }

      // Texto concepto
      const xTxt = !f.sinBanda && bandas ? marginX + wBanda + 2 : marginX + 2;
      doc.setFont('helvetica', f.destacado ? 'bold' : 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(15, 23, 42);
      doc.text(f.concepto, xTxt, y + hRow / 2 + 1.1, { maxWidth: xBase - xTxt - 1.5 });

      // Casillas Base y Tributo
      dibujarCeldaCasilla(xBase, y, wBase, hRow, f.casBase, f.txtBase, {
        negativo: f.negBase,
        destacado: f.destacado
      });
      dibujarCeldaCasilla(xTrib, y, wTrib, hRow, f.casTrib, f.txtTrib, {
        negativo: f.negTrib,
        destacado: f.destacado
      });

      y += hRow;
    });

    // 4. Bandas laterales verticales (Gravadas, Exportación, Nacionales, Importadas)
    if (bandas) {
      for (const b of bandas) {
        const by = yFilasStart + b.startIdx * hRow;
        const bh = b.count * hRow;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(186, 198, 212);
        doc.setLineWidth(0.18);
        doc.rect(marginX, by, wBanda, bh, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.4);
        doc.setTextColor(51, 65, 85);
        const tw = doc.getTextWidth(b.label);
        const txtX = marginX + wBanda / 2 + 0.9;
        const txtY = by + (bh + tw) / 2;
        doc.text(b.label, txtX, txtY, { angle: 90 });
      }
    }

    // Marco exterior nítido
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.25);
    doc.rect(marginX, yStart, usableW, hTotal, 'S');

    return yStart + hTotal;
  };

  // =========================================================================
  // PÁGINA 1: BASES, DÉBITO, CRÉDITO, IVAP Y RENTA
  // =========================================================================
  let yCursor = dibujarEncabezadoSunat(1) + 2.8;

  yCursor = dibujarSeccionPag1(
    yCursor,
    'IGV VENTAS',
    'IGV CUENTA PROPIA',
    [
      { concepto: 'Ventas Netas', casBase: '100', txtBase: fmtMonto(c.cas100), casTrib: '101', txtTrib: fmtMonto(c.cas101) },
      { concepto: 'Ventas Netas Gravadas Ley N° 31556 y modificatorias', casBase: '154', txtBase: fmtMonto(c.cas154), casTrib: '155', txtTrib: fmtMonto(c.cas155) },
      { concepto: 'Descuentos Concedidos y/o devoluciones de Ventas', casBase: '102', txtBase: fmtMonto(c.cas102), negBase: c.cas102 > 0, casTrib: '103', txtTrib: fmtMonto(c.cas103), negTrib: c.cas103 > 0 },
      { concepto: 'Ventas de bienes (ley 27037 inc. 11.1, 12.1, 12.3 y 12.4)', casBase: '160', txtBase: fmtMonto(c.cas160), casTrib: '161', txtTrib: fmtMonto(c.cas161) },
      { concepto: 'Descuentos y devoluciones (ley 27037)', casBase: '162', txtBase: fmtMonto(c.cas162), casTrib: '163', txtTrib: fmtMonto(c.cas163) },
      { concepto: 'Facturadas en el período', casBase: '106', txtBase: fmtMonto(c.cas106) },
      { concepto: 'Embarcadas en el período', casBase: '127', txtBase: fmtMonto(c.cas127) },
      { concepto: 'Ventas no Gravadas (Sin Considerar exportaciones)', casBase: '105', txtBase: fmtMonto(c.cas105), sinBanda: true },
      { concepto: 'Ventas no Gravadas (Sin efecto en ratio)', casBase: '109', txtBase: fmtMonto(c.cas109), sinBanda: true },
      { concepto: 'Otras ventas (inciso ii), numeral 6.2 - art. 6 del Reglamento', casBase: '112', txtBase: fmtMonto(c.cas112), sinBanda: true },
      { concepto: 'TOTAL', casTrib: '131', txtTrib: fmtMonto(c.cas131, true), destacado: true, sinBanda: true }
    ],
    [
      { label: 'Gravadas', startIdx: 0, count: 5 },
      { label: 'Exportación', startIdx: 5, count: 2 }
    ]
  ) + 2.8;

  yCursor = dibujarSeccionPag1(
    yCursor,
    'IGV COMPRAS',
    'IGV CUENTA PROPIA',
    [
      { concepto: 'Compras netas destinada a ventas gravadas exclusivamente', casBase: '107', txtBase: fmtMonto(c.cas107), casTrib: '108', txtTrib: fmtMonto(c.cas108) },
      { concepto: 'Compras Netas destinadas a Vtas Gravadas Ley N° 31556 y modificatorias', casBase: '156', txtBase: fmtMonto(c.cas156), casTrib: '157', txtTrib: fmtMonto(c.cas157) },
      { concepto: 'Compras netas destinada a ventas gravadas y no gravadas', casBase: '110', txtBase: fmtMonto(c.cas110), casTrib: '111', txtTrib: fmtMonto(c.cas111) },
      { concepto: 'Compras netas destinada a ventas no gravadas exclusivamente', casBase: '113', txtBase: fmtMonto(c.cas113) },
      { concepto: 'Compras netas destinada a ventas gravadas exclusivamente', casBase: '114', txtBase: fmtMonto(c.cas114), casTrib: '115', txtTrib: fmtMonto(c.cas115) },
      { concepto: 'Compras netas destinada a ventas gravadas y no gravadas', casBase: '116', txtBase: fmtMonto(c.cas116), casTrib: '117', txtTrib: fmtMonto(c.cas117) },
      { concepto: 'Compras netas destinada a ventas no gravadas exclusivamente', casBase: '119', txtBase: fmtMonto(c.cas119) },
      { concepto: 'Compras internas no gravadas', casBase: '120', txtBase: fmtMonto(c.cas120), sinBanda: true },
      { concepto: 'Compras importadas no gravadas', casBase: '122', txtBase: fmtMonto(c.cas122), sinBanda: true },
      { concepto: 'TOTAL', casTrib: '178', txtTrib: fmtMonto(c.cas178, true), destacado: true, sinBanda: true },
      { concepto: 'CRÉDITO FISCAL ESPECIAL', casTrib: '172', txtTrib: fmtMonto(c.cas172), destacado: true, sinBanda: true },
      { concepto: 'COEFICIENTE', casBase: '173', txtBase: fmtRatio(c.cas173), destacado: true, sinBanda: true }
    ],
    [
      { label: 'Nacionales', startIdx: 0, count: 4 },
      { label: 'Importadas', startIdx: 4, count: 3 }
    ]
  ) + 2.8;

  yCursor = dibujarSeccionPag1(yCursor, 'IVAP', 'IVAP', [
    { concepto: 'Ventas Gravadas', casBase: '340', txtBase: fmtMonto(c.cas340), casTrib: '341', txtTrib: fmtMonto(c.cas341), sinBanda: true },
    { concepto: 'Otros Créditos IVAP', casTrib: '182', txtTrib: fmtMonto(c.cas182), sinBanda: true }
  ]) + 2.8;

  dibujarSeccionPag1(yCursor, 'RENTA', 'RENTA', [
    { concepto: 'Ingresos Netos', casBase: '301', txtBase: fmtMonto(c.cas301), casTrib: '312', txtTrib: fmtMonto(c.cas312, true), destacado: true, sinBanda: true },
    { concepto: 'Coeficiente', casBase: '380', txtBase: fmtRatio(c.cas380), sinBanda: true },
    { concepto: 'Porcentaje', casBase: '315', txtBase: fmtMonto(c.cas315, true), sinBanda: true },
    { concepto: 'Coeficiente Calculado (aplicado para el Cálculo de la Cas312)', casBase: '894', txtBase: fmtRatio(c.cas894), sinBanda: true },
    { concepto: 'Pagos a Cuenta en Exceso del Presente Ejercicio', casTrib: '336', txtTrib: fmtMonto(c.cas336), sinBanda: true }
  ]);

  // Pie de página Pág. 1
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Atlob Consultores ERP · PDT 621 PRELIMINAR - Período ${params.periodo}`, marginX, pageHeight - 7);
  doc.text('Pág. 1 de 2', pageWidth - marginX, pageHeight - 7, { align: 'right' });

  // =========================================================================
  // PÁGINA 2: DETERMINACIÓN DE LA DEUDA + RESUMEN EJECUTIVO ATLOB CONSULTORES
  // =========================================================================
  doc.addPage('a4', 'portrait');
  let y2 = dibujarEncabezadoSunat(2) + 4;

  const hBar2 = 5.6;
  const hSub2 = 5.0;
  const hRow2 = 6.4;
  const wColTributo = 36;
  const wColConcepto2 = usableW - wColTributo * 3; // 82 mm
  const xIgv = marginX + wColConcepto2;
  const xIvap = xIgv + wColTributo;
  const xRenta = xIvap + wColTributo;

  const filasDeuda: Array<{
    concepto: string;
    igv?: [string, number];
    ivap?: [string, number];
    renta?: [string, number];
    destacado?: boolean;
    totalFinal?: boolean;
  }> = [
    { concepto: 'Impuesto Resultante o Saldo a Favor', igv: ['140', c.cas140], ivap: ['353', c.cas353], renta: ['302', c.cas302] },
    { concepto: 'Saldo a Favor del Período anterior', igv: ['145', c.cas145], ivap: ['351', c.cas351], renta: ['303', c.cas303] },
    { concepto: 'Tributo a Pagar o Saldo a Favor', igv: ['184', c.cas184], ivap: ['352', c.cas352], renta: ['304', c.cas304], destacado: true },
    { concepto: 'Percepciones declaradas en el período', igv: ['171', c.cas171] },
    { concepto: 'Saldo de percepciones de períodos anteriores', igv: ['168', c.cas168] },
    { concepto: 'Saldo de percepciones no aplicadas', igv: ['164', c.cas164] },
    { concepto: 'Retenciones declaradas en el período', igv: ['179', c.cas179] },
    { concepto: 'Saldo de retenciones de períodos anteriores', igv: ['176', c.cas176] },
    { concepto: 'Saldo de Retenciones no aplicadas', igv: ['165', c.cas165] },
    { concepto: 'Retenciones de tercera declaradas en período', renta: ['326', c.cas326] },
    { concepto: 'Retenciones de tercera declaradas en periodos anteriores', renta: ['327', c.cas327] },
    { concepto: 'Compensación Saldo a Favor del Exportador', igv: ['347', c.cas347], renta: ['305', c.cas305] },
    { concepto: 'Impuesto Temporal a los Activos Netos', renta: ['328', c.cas328] },
    { concepto: 'Sub Total', igv: ['681', c.cas681], ivap: ['683', c.cas683], renta: ['682', c.cas682], destacado: true },
    { concepto: 'Pagos previos', igv: ['185', c.cas185], ivap: ['342', c.cas342], renta: ['317', c.cas317] },
    { concepto: 'Interés moratorio', igv: ['187', c.cas187], ivap: ['343', c.cas343], renta: ['319', c.cas319] },
    { concepto: 'TOTAL DEUDA TRIBUTARIA', igv: ['188', c.cas188], ivap: ['344', c.cas344], renta: ['324', c.cas324], destacado: true, totalFinal: true }
  ];

  const hTabla2 = hBar2 + hSub2 + filasDeuda.length * hRow2;

  // Barra Determinación
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y2, usableW, hBar2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  doc.text('DETERMINACIÓN DE LA DEUDA', marginX + 2.5, y2 + 3.9);
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);
  doc.text('DETERMINACIÓN DE LA DEUDA', marginX + usableW - 2.5, y2 + 3.9, { align: 'right' });

  // Subcabecera CONCEPTO | IGV | IVAP | RENTA
  const ySub2 = y2 + hBar2;
  doc.setFillColor(248, 250, 252);
  doc.rect(marginX, ySub2, usableW, hSub2, 'FD');
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.18);
  doc.line(xIgv, ySub2, xIgv, ySub2 + hSub2);
  doc.line(xIvap, ySub2, xIvap, ySub2 + hSub2);
  doc.line(xRenta, ySub2, xRenta, ySub2 + hSub2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(30, 41, 59);
  doc.text('CONCEPTO', marginX + 2.5, ySub2 + 3.5);
  doc.text('IGV', xIgv + wColTributo / 2, ySub2 + 3.5, { align: 'center' });
  doc.text('IVAP', xIvap + wColTributo / 2, ySub2 + 3.5, { align: 'center' });
  doc.text('RENTA', xRenta + wColTributo / 2, ySub2 + 3.5, { align: 'center' });

  let yFila2 = ySub2 + hSub2;
  for (const fd of filasDeuda) {
    if (fd.totalFinal) {
      doc.setFillColor(241, 245, 249);
      doc.rect(marginX, yFila2, usableW, hRow2, 'F');
    } else if (fd.destacado) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, yFila2, usableW, hRow2, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    doc.line(marginX, yFila2 + hRow2, marginX + usableW, yFila2 + hRow2);
    doc.setDrawColor(186, 198, 212);
    doc.line(xIgv, yFila2, xIgv, yFila2 + hRow2);
    doc.line(xIvap, yFila2, xIvap, yFila2 + hRow2);
    doc.line(xRenta, yFila2, xRenta, yFila2 + hRow2);

    if (fd.totalFinal) {
      doc.setDrawColor(71, 85, 105);
      doc.setLineWidth(0.35);
      doc.line(marginX, yFila2, marginX + usableW, yFila2);
    } else if (fd.destacado) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.2);
      doc.line(marginX, yFila2, marginX + usableW, yFila2);
    }

    doc.setFont('helvetica', fd.destacado || fd.totalFinal ? 'bold' : 'normal');
    doc.setFontSize(fd.totalFinal ? 7.2 : 6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(fd.concepto, marginX + 2.5, yFila2 + hRow2 / 2 + 1.1, { maxWidth: wColConcepto2 - 4 });

    if (fd.igv) {
      dibujarCeldaCasilla(xIgv, yFila2, wColTributo, hRow2, fd.igv[0], fmtMonto(fd.igv[1], !!(fd.destacado || fd.totalFinal)), {
        negativo: fd.igv[1] < 0,
        destacado: fd.destacado || fd.totalFinal
      });
    }
    if (fd.ivap) {
      dibujarCeldaCasilla(xIvap, yFila2, wColTributo, hRow2, fd.ivap[0], fmtMonto(fd.ivap[1], false), {
        negativo: fd.ivap[1] < 0,
        destacado: fd.destacado || fd.totalFinal
      });
    }
    if (fd.renta) {
      dibujarCeldaCasilla(xRenta, yFila2, wColTributo, hRow2, fd.renta[0], fmtMonto(fd.renta[1], !!(fd.destacado || fd.totalFinal)), {
        negativo: fd.renta[1] < 0,
        destacado: fd.destacado || fd.totalFinal
      });
    }

    yFila2 += hRow2;
  }

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y2, usableW, hTabla2, 'S');

  // Tarjeta Resumen Ejecutivo — Atlob Consultores (idéntica al pie del sistema)
  const yExec = y2 + hTabla2 + 6;
  const hExec = 38;
  doc.setFillColor(15, 23, 42); // Slate-900
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.rect(marginX, yExec, usableW, hExec, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('ATLOB CONSULTORES · RESUMEN EJECUTIVO DE OBLIGACIÓN MENSUAL', marginX + 4, yExec + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`IGV Propio (1011): `, marginX + 4, yExec + 12.5);
  doc.setFont('courier', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(`S/ ${formatearImporteEstandar(c.cas188)}`, marginX + 30, yExec + 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Renta 3ra Cat (3031): `, marginX + 64, yExec + 12.5);
  doc.setFont('courier', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(`S/ ${formatearImporteEstandar(c.cas324)}`, marginX + 94, yExec + 12.5);

  if (c.cas344 > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(`IVAP (1021): `, marginX + 4, yExec + 17);
    doc.setFont('courier', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.text(`S/ ${formatearImporteEstandar(c.cas344)}`, marginX + 24, yExec + 17);
  }

  // Total a Pagar SUNAT a la derecha
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(148, 163, 184);
  doc.text('TOTAL A PAGAR SUNAT (GUÍA 1662 / NPS)', marginX + usableW - 4, yExec + 6, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(52, 211, 153); // Emerald-400
  doc.text(`S/ ${formatearImporteEstandar(c.totalDeudaGeneral)}`, marginX + usableW - 4, yExec + 14.5, { align: 'right' });

  // Línea divisoria + 3 sub-tarjetas de créditos/saldos arrastrables
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.2);
  doc.line(marginX + 4, yExec + 20, marginX + usableW - 4, yExec + 20);

  const subW = (usableW - 12) / 3;
  const subY = yExec + 23;
  const subH = 11.5;
  const subTarjetas: Array<{ lbl: string; val: string; rgb: [number, number, number] }> = [
    { lbl: 'Saldo a Favor IGV Próximo Mes:', val: `S/ ${formatearImporteEstandar(c.saldoFavorArrastrable)}`, rgb: [110, 231, 183] },
    { lbl: 'Saldo Percepciones no aplicadas [164]:', val: `S/ ${formatearImporteEstandar(c.cas164)}`, rgb: [147, 197, 253] },
    { lbl: 'Saldo Retenciones no aplicadas [165]:', val: `S/ ${formatearImporteEstandar(c.cas165)}`, rgb: [252, 211, 77] }
  ];

  subTarjetas.forEach((st, i) => {
    const sx = marginX + 4 + i * (subW + 2);
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(71, 85, 105);
    doc.setLineWidth(0.18);
    doc.rect(sx, subY, subW, subH, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(148, 163, 184);
    doc.text(st.lbl, sx + 2.5, subY + 4.3);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(st.rgb[0], st.rgb[1], st.rgb[2]);
    doc.text(st.val, sx + 2.5, subY + 9.2);
  });

  // Nota formal al pie
  const yNota = yExec + hExec + 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.setTextColor(71, 85, 105);
  const infoVoucher = params.asientoNumero ? ` · Voucher Determinación: ${params.asientoNumero}` : '';
  doc.text(
    `Régimen: ${params.empresa.regimenTributario || 'No configurado'}${infoVoucher} · Emitido: ${formatearFechaHoraEmision24h()}`,
    marginX,
    yNota
  );
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Documento de liquidación tributaria generado por Atlob Consultores ERP conforme a la estructura oficial SUNAT PDT 621. No constituye envío telemático directo a SUNAT.',
    marginX,
    yNota + 4.2,
    { maxWidth: usableW }
  );

  // Pie de página Pág. 2
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Atlob Consultores ERP · PDT 621 PRELIMINAR - Período ${params.periodo}`, marginX, pageHeight - 7);
  doc.text('Pág. 2 de 2', pageWidth - marginX, pageHeight - 7, { align: 'right' });

  doc.setProperties({
    title: `PDT 621 PRELIMINAR - ${params.periodo}`,
    subject: 'Declaración Pago 0621 IGV - Renta Mensual',
    author: 'ATLOB ERP'
  });

  return doc;
}
