import {Money} from '../../../../server/utils/decimal';
import {generarPdtPreliminarPdf} from './pdtPreliminarPdf';
import {generarTablaReportePdf,definirEstadoFinancieroVertical} from './tablaReportePdf';
import {importeComprobanteSoles} from '../../../utils/importesComprobante';
import { jsPDF } from '../documentoReporte';
import autoTable from 'jspdf-autotable';
import { EmpresaCliente, Comprobante } from '../../../types';
import { compararCodigoPcge } from '../../../../server/utils/pcgeOrden';
import {
  descargarReporteEstandarExcel,
  generarReporteEstandarExcelBuffer,
  generarPdt621ExcelBuffer,
  descargarPdt621Excel,
  resolverCasillasOficialesPdt621
} from './excelEstandarEngine';
import {
  agruparEstadoSituacionFinanciera,
  construirEstructuraEstadoResultados,
  construirEstructuraFlujoEfectivo,
  formatearCortePeriodoFinanciero,
  formatearMontoFinanciero,
  type EstructuraEsfFinanciera,
  type EstructuraErFinanciera,
  type EstructuraFeFinanciera
} from './estadosFinancierosHelper';

export {
  generarReporteEstandarExcelBuffer,
  generarPdt621ExcelBuffer,
  descargarPdt621Excel
};

export interface ColumnaReporteEstandar {
  id: string;
  label: string;
  subLabel?: string;
  align?: 'left' | 'center' | 'right';
  cellWidthPdf?: number;
  isNumeric?: boolean;
  sumar?: boolean;
}

export interface SuperHeaderColumna {
  label: string;
  colSpan: number;
}

export interface FilaGrupoReporteEstandar {
  grupoId: string;
  tituloGrupo: string; // ej: "Tipo Doc.: 01  FACTURA"
  filas: Array<Record<string, any>>;
  totalesGrupo: Record<string, number>;
}

export interface FormatoFinancieroMetadata {
  tipo: 'ESF' | 'ER' | 'EFE';
  subtituloPeriodo: string;
  subtituloMoneda: string;
  anioActual: string;
  anioAnterior: string;
  esf?: EstructuraEsfFinanciera;
  er?: EstructuraErFinanciera;
  efe?: EstructuraFeFinanciera;
}

export interface EstandarReportDefinition {
  titulo: string;
  orientacion: 'landscape' | 'portrait';
  empresa: {
    razonSocial: string;
    ruc: string;
    direccion: string;
    periodo: string;
  };
  moneda: string; // "SOLES"
  superHeaders?: SuperHeaderColumna[];
  columnas: ColumnaReporteEstandar[];
  grupos: FilaGrupoReporteEstandar[];
  totalesGenerales: Record<string, number>;
  mostrarFechaHoraImpresion?: boolean;
  formatoFinanciero?: FormatoFinancieroMetadata;
}

/**
 * Formatea importes en formato estándar:
 * - Coma para miles, punto para decimales (2 decimales fijos)
 * - Muestra 0.00 cuando es cero
 * - Negativos con signo menos (-150.00)
 */
export function formatearImporteEstandar(num: number | undefined | null): string {
  const val = typeof num === 'number' && !isNaN(num) ? num : 0;
  return val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Formatea fechas a formato d/mm/aaaa (día sin cero inicial)
 */
export function formatearFechaEstandar(fechaStr: string | undefined | null): string {
  if (!fechaStr) return '';
  const clean = fechaStr.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const anio = parts[0];
    const mes = parts[1].padStart(2, '0');
    const dia = parts[2].padStart(2, '0');
    return `${dia}/${mes}/${anio}`;
  }
  return fechaStr;
}

/**
 * Formatea fecha y hora de emisión estricta en 24 horas: DD/MM/AAAA HH:mm:ss
 */
export function formatearFechaHoraEmision24h(fecha: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const dia = pad(fecha.getDate());
  const mes = pad(fecha.getMonth() + 1);
  const anio = fecha.getFullYear();
  const horas = pad(fecha.getHours());
  const minutos = pad(fecha.getMinutes());
  const segundos = pad(fecha.getSeconds());
  return `${dia}/${mes}/${anio} ${horas}:${minutos}:${segundos}`;
}

const DESCRIPCION_TIPO_COMPROBANTE: Record<string, string> = {
  '01': 'FACTURA',
  '02': 'RECIBO POR HONORARIOS',
  '03': 'BOLETA DE VENTA',
  '07': 'NOTA DE CRÉDITO',
  '08': 'NOTA DE DÉBITO',
  '12': 'TICKET O CINTA EMITIDO POR MÁQUINA REGISTRADORA',
  '14': 'RECIBO POR SERVICIOS PÚBLICOS',
  '50': 'DECLARACIÓN ÚNICA DE ADUANAS (DUA)',
  '52': 'DESPACHO SIMPLIFICADO DE IMPORTACIÓN',
  '00': 'OTROS DOCUMENTOS'
};

/**
 * Convierte el periodo YYYY-MM en nombre del mes en mayúsculas
 */
function obtenerNombreMesPeriodo(periodo: string): string {
  const meses = [
    'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
    'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
  ];
  if (periodo && periodo.includes('-')) {
    const mesNum = parseInt(periodo.split('-')[1], 10);
    if (mesNum >= 1 && mesNum <= 12) {
      return meses[mesNum - 1];
    }
  }
  return 'DEL EJERCICIO';
}

/**
 * Construye la definición tabular de 22 columnas para el REGISTRO DE COMPRAS
 */
export function construirDefinicionRegistroComprasEstandar(
  empresa: EmpresaCliente,
  compras: any[],
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';

  // 29 columnas del reporte calibradas exactamente a A4 Horizontal (287 mm útiles, margen 5 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'orden', label: 'O', align: 'center', cellWidthPdf: 5 },
    { id: 'voucher', label: 'N° VOU', align: 'center', cellWidthPdf: 11 },
    { id: 'fechaEmision', label: 'F. Emis.', align: 'center', cellWidthPdf: 11.5 },
    { id: 'fechaVenc', label: 'F. Venc.', align: 'center', cellWidthPdf: 11.5 },
    // Documento
    { id: 'docTipo', label: 'T/D', subLabel: 'Doc', align: 'center', cellWidthPdf: 4.5 },
    { id: 'docSerie', label: 'Serie', subLabel: 'Doc', align: 'center', cellWidthPdf: 7.5 },
    { id: 'docNumero', label: 'Número', subLabel: 'Doc', align: 'left', cellWidthPdf: 11 },
    // Referencia
    { id: 'refFecha', label: 'Fecha', subLabel: 'Ref', align: 'center', cellWidthPdf: 10 },
    { id: 'refTipo', label: 'T/D', subLabel: 'Ref', align: 'center', cellWidthPdf: 4.5 },
    { id: 'refSerie', label: 'Serie', subLabel: 'Ref', align: 'center', cellWidthPdf: 6.5 },
    { id: 'refNumero', label: 'Número', subLabel: 'Ref', align: 'left', cellWidthPdf: 9.5 },
    // Proveedor
    { id: 'provTipoDoc', label: 'Doc', subLabel: 'Prov', align: 'center', cellWidthPdf: 4.5 },
    { id: 'provNumero', label: 'Número', subLabel: 'Prov', align: 'left', cellWidthPdf: 14 },
    { id: 'provRazon', label: 'Razón Social', subLabel: 'Prov', align: 'left', cellWidthPdf: 29 },
    // Bases e Impuestos
    { id: 'baseA', label: 'Base A 18%', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 12.5 },
    { id: 'baseB', label: 'Base B Pror.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 10.5 },
    { id: 'baseC', label: 'Base C S/C', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 10.5 },
    { id: 'adqNoGrav', label: 'Adq. No Gr.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 10.5 },
    { id: 'isc', label: 'I.S.C.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 8.5 },
    { id: 'igvA', label: 'IGV 18%', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 11.5 },
    { id: 'igv10', label: 'IGV 10%', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 9.5 },
    { id: 'igvB', label: 'IGV B', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 9 },
    { id: 'igvC', label: 'IGV C', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 9 },
    { id: 'icbper', label: 'ICBPER', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 8.5 },
    { id: 'otrosTrib', label: 'Otros Trib.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 9 },
    { id: 'total', label: 'Total', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 13 },
    { id: 'tipoCambio', label: 'T/C', align: 'right', isNumeric: true, cellWidthPdf: 7 },
    // Spot
    { id: 'spotFecha', label: 'Fecha', subLabel: 'Spot', align: 'center', cellWidthPdf: 10 },
    { id: 'spotNumero', label: 'Número', subLabel: 'Spot', align: 'left', cellWidthPdf: 8 }
  ];

  // Super-headers agrupados
  const superHeaders: SuperHeaderColumna[] = [
    { label: '', colSpan: 4 },
    { label: 'Documento', colSpan: 3 },
    { label: 'Referencia del Documento', colSpan: 4 },
    { label: 'Datos del Proveedor', colSpan: 3 },
    { label: 'Base Imponible y Crédito Fiscal', colSpan: 4 },
    { label: 'Tributos y Gravámenes', colSpan: 7 },
    { label: '', colSpan: 2 },
    { label: 'Constancia Detracción SPOT', colSpan: 2 }
  ];

  // Agrupar compras por tipo de comprobante
  const gruposMap = new Map<string, any[]>();
  compras.forEach((c) => {
    const tipo = c.tipoComprobante || c.tipoDoc || '01';
    if (!gruposMap.has(tipo)) {
      gruposMap.set(tipo, []);
    }
    gruposMap.get(tipo)!.push(c);
  });

  const tiposOrdenados = Array.from(gruposMap.keys()).sort();

  let correlativoGlobal = 0;
  const totalesGenerales: Record<string, number> = {
    baseA: 0,
    baseB: 0,
    baseC: 0,
    adqNoGrav: 0,
    isc: 0,
    igvA: 0,
    igv10: 0,
    igvB: 0,
    igvC: 0,
    icbper: 0,
    otrosTrib: 0,
    total: 0
  };

  const grupos: FilaGrupoReporteEstandar[] = tiposOrdenados.map((tipo) => {
    const comprasTipo = gruposMap.get(tipo)!;
    const descTipo = DESCRIPCION_TIPO_COMPROBANTE[tipo] || `TIPO ${tipo}`;
    const tituloGrupo = `Tipo Doc.: ${tipo}  ${descTipo}`;

    const totalesGrupo: Record<string, number> = {
      baseA: 0,
      baseB: 0,
      baseC: 0,
      adqNoGrav: 0,
      isc: 0,
      igvA: 0,
      igv10: 0,
      igvB: 0,
      igvC: 0,
      icbper: 0,
      otrosTrib: 0,
      total: 0
    };

    const filas = comprasTipo.map((c) => {
      correlativoGlobal++;

      // Extraer campos normalizados compatibles tanto con Comprobante (legacy) como CompraModel (API)
      const baseOrigen=Number(c.baseGravada ?? c.baseImponibleGravada ?? 0),destino=String(c.tipoAdquisicion||'1');
      const baseA = importeComprobanteSoles(c,destino==='1'?baseOrigen:0);
      const baseB = importeComprobanteSoles(c,Number(c.baseMixta ?? (destino==='2'?baseOrigen:0)));
      const baseC = importeComprobanteSoles(c,Number(c.baseSinCredito ?? (destino==='3'?baseOrigen:0)));
      const adqNoGrav = importeComprobanteSoles(c,Number(c.baseNoGravada ?? c.adquisicionesNoGravadas ?? c.exonerado ?? 0));
      const isc = importeComprobanteSoles(c,Number(c.isc ?? 0));
      const igvA = importeComprobanteSoles(c,Number(destino==='1'?c.igv:0));
      const igv10 = importeComprobanteSoles(c,Number(c.igv10 ?? 0));
      const igvB = importeComprobanteSoles(c,Number(c.igvB ?? (destino==='2'?c.igv:0)));
      const igvC = importeComprobanteSoles(c,Number(c.igvC ?? (destino==='3'?c.igv:0)));
      const icbper = importeComprobanteSoles(c,Number(c.icbper ?? 0));
      const otrosTrib = importeComprobanteSoles(c,Number(c.otrosTributos ?? 0));
      const total = importeComprobanteSoles(c,Number(c.total ?? 0));

      // Acumular en grupo
      totalesGrupo.baseA = Money.toNumber(Money.add(totalesGrupo.baseA,baseA));
      totalesGrupo.baseB = Money.toNumber(Money.add(totalesGrupo.baseB,baseB));
      totalesGrupo.baseC = Money.toNumber(Money.add(totalesGrupo.baseC,baseC));
      totalesGrupo.adqNoGrav = Money.toNumber(Money.add(totalesGrupo.adqNoGrav,adqNoGrav));
      totalesGrupo.isc = Money.toNumber(Money.add(totalesGrupo.isc,isc));
      totalesGrupo.igvA = Money.toNumber(Money.add(totalesGrupo.igvA,igvA));
      totalesGrupo.igv10 = Money.toNumber(Money.add(totalesGrupo.igv10,igv10));
      totalesGrupo.igvB = Money.toNumber(Money.add(totalesGrupo.igvB,igvB));
      totalesGrupo.igvC = Money.toNumber(Money.add(totalesGrupo.igvC,igvC));
      totalesGrupo.icbper = Money.toNumber(Money.add(totalesGrupo.icbper,icbper));
      totalesGrupo.otrosTrib = Money.toNumber(Money.add(totalesGrupo.otrosTrib,otrosTrib));
      totalesGrupo.total = Money.toNumber(Money.add(totalesGrupo.total,total));

      // Acumular en totales generales
      totalesGenerales.baseA = Money.toNumber(Money.add(totalesGenerales.baseA,baseA));
      totalesGenerales.baseB = Money.toNumber(Money.add(totalesGenerales.baseB,baseB));
      totalesGenerales.baseC = Money.toNumber(Money.add(totalesGenerales.baseC,baseC));
      totalesGenerales.adqNoGrav = Money.toNumber(Money.add(totalesGenerales.adqNoGrav,adqNoGrav));
      totalesGenerales.isc = Money.toNumber(Money.add(totalesGenerales.isc,isc));
      totalesGenerales.igvA = Money.toNumber(Money.add(totalesGenerales.igvA,igvA));
      totalesGenerales.igv10 = Money.toNumber(Money.add(totalesGenerales.igv10,igv10));
      totalesGenerales.igvB = Money.toNumber(Money.add(totalesGenerales.igvB,igvB));
      totalesGenerales.igvC = Money.toNumber(Money.add(totalesGenerales.igvC,igvC));
      totalesGenerales.icbper = Money.toNumber(Money.add(totalesGenerales.icbper,icbper));
      totalesGenerales.otrosTrib = Money.toNumber(Money.add(totalesGenerales.otrosTrib,otrosTrib));
      totalesGenerales.total = Money.toNumber(Money.add(totalesGenerales.total,total));

      const tc = Number(c.tipoCambio || 1.0);
      const voucherStr = c.asientoNumero || c.asientoGeneradoNumero || (c.asientoId ? c.asientoId.slice(-6) : `01${String(correlativoGlobal).padStart(4, '0')}`);

      return {
        orden: String(correlativoGlobal),
        voucher: voucherStr,
        fechaEmision: formatearFechaEstandar(c.fechaEmision),
        fechaVenc: formatearFechaEstandar(c.fechaVencimiento || c.fechaVenc),
        docTipo: c.tipoComprobante || c.tipoDoc || '01',
        docSerie: c.serie || '',
        docNumero: c.numero || '',
        refFecha: formatearFechaEstandar(c.docModificaFecha),
        refTipo: c.docModificaTipo || '',
        refSerie: c.docModificaSerie || '',
        refNumero: c.docModificaNumero || '',
        provTipoDoc: c.proveedorTipoDoc || '6',
        provNumero: c.proveedorRuc || c.rucEmisor || '',
        provRazon: (c.proveedorNombre || c.razonSocialEmisor || '').trim(),
        baseA,
        baseB,
        baseC,
        adqNoGrav,
        isc,
        igvA,
        igv10,
        igvB,
        igvC,
        icbper,
        otrosTrib,
        total,
        tipoCambio: tc > 1 ? tc.toFixed(3) : '',
        spotFecha: formatearFechaEstandar(c.detraccionFecha || c.spotFecha),
        spotNumero: c.detraccionNumero || c.spotNumero || ''
      };
    });

    return {
      grupoId: tipo,
      tituloGrupo,
      filas,
      totalesGrupo
    };
  });

  return {
    titulo: `REGISTRO DE COMPRAS DEL MES DE ${mesNombre}`,
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `${anio} - ${mesNombre}`
    },
    moneda: 'SOLES',
    superHeaders,
    columnas,
    grupos,
    totalesGenerales,
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
  };
}

/**
 * Exporta el reporte a PDF cumpliendo con la especificación visual del formato estándar:
 * - Negro sobre blanco puro (#000000 sobre #FFFFFF)
 * - Sin colores de fondo, sin sombreado, sin degradados
 * - Tipografía fina (peso 300)
 * - Membrete legal formal a la izquierda y título centrado entre asteriscos
 * - Cabecera enmarcada repetida en cada página
 * - Filas sin bordes intermedios
 * - Cada grupo con subtítulo, línea fina y TOTALES:
 * - TOTAL GENERAL con línea superior y doble subrayado contable
 * - Pie de página centrado "Pag. N"
 */

/**
 * Construye la definición tabular para el REGISTRO DE VENTAS E INGRESOS (Formato 14.1 PLE)
 */
export function construirDefinicionRegistroVentasEstandar(
  empresa: EmpresaCliente,
  ventas: any[],
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';

  // 25 columnas calibradas exactamente a A4 Horizontal (287 mm útiles, margen 5 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'orden', label: 'O', align: 'center', cellWidthPdf: 5 },
    { id: 'voucher', label: 'N° VOU', align: 'center', cellWidthPdf: 11 },
    { id: 'fechaEmision', label: 'F. Emis.', align: 'center', cellWidthPdf: 12 },
    { id: 'fechaVenc', label: 'F. Venc.', align: 'center', cellWidthPdf: 12 },
    { id: 'docTipo', label: 'T/D', subLabel: 'Doc', align: 'center', cellWidthPdf: 5 },
    { id: 'docSerie', label: 'Serie', subLabel: 'Doc', align: 'center', cellWidthPdf: 8 },
    { id: 'docNumero', label: 'Número', subLabel: 'Doc', align: 'left', cellWidthPdf: 12 },
    { id: 'refFecha', label: 'Fecha', subLabel: 'Ref', align: 'center', cellWidthPdf: 11 },
    { id: 'refTipo', label: 'T/D', subLabel: 'Ref', align: 'center', cellWidthPdf: 5 },
    { id: 'refSerie', label: 'Serie', subLabel: 'Ref', align: 'center', cellWidthPdf: 7.5 },
    { id: 'refNumero', label: 'Número', subLabel: 'Ref', align: 'left', cellWidthPdf: 10.5 },
    { id: 'cliTipoDoc', label: 'Doc', subLabel: 'Cli', align: 'center', cellWidthPdf: 5 },
    { id: 'cliNumero', label: 'Número', subLabel: 'Cli', align: 'left', cellWidthPdf: 15 },
    { id: 'cliRazon', label: 'Cliente / Razón Social', subLabel: 'Cli', align: 'left', cellWidthPdf: 36 },
    { id: 'valExp', label: 'Export.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 12.5 },
    { id: 'baseGrav', label: 'Base 18%', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 14 },
    { id: 'exonerado', label: 'Exoner.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 11.5 },
    { id: 'inafecto', label: 'Inafecta', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 11.5 },
    { id: 'isc', label: 'I.S.C.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 10 },
    { id: 'igv', label: 'IGV 18%', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 13.5 },
    { id: 'igv10', label: 'IGV 10%', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 11 },
    { id: 'icbper', label: 'ICBPER', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 10 },
    { id: 'otrosTrib', label: 'Otros', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 11 },
    { id: 'total', label: 'Total', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 16 },
    { id: 'tipoCambio', label: 'T/C', align: 'right', isNumeric: true, cellWidthPdf: 11 }
  ];

  const superHeaders: SuperHeaderColumna[] = [
    { label: '', colSpan: 4 },
    { label: 'Comprobante de Pago', colSpan: 3 },
    { label: 'Referencia Comprobante Modificado', colSpan: 4 },
    { label: 'Información del Cliente', colSpan: 3 },
    { label: 'Bases Imponibles y Operaciones Gravadas / Exoneradas', colSpan: 4 },
    { label: 'Tributos y Gravámenes', colSpan: 5 },
    { label: '', colSpan: 2 }
  ];

  const gruposMap = new Map<string, any[]>();
  ventas.forEach((v) => {
    const tipo = v.tipoComprobante || v.tipoDoc || '01';
    if (!gruposMap.has(tipo)) gruposMap.set(tipo, []);
    gruposMap.get(tipo)!.push(v);
  });

  const tiposOrdenados = Array.from(gruposMap.keys()).sort();
  let correlativoGlobal = 0;
  const totalesGenerales: Record<string, number> = {
    valExp: 0,
    baseGrav: 0,
    exonerado: 0,
    inafecto: 0,
    isc: 0,
    igv: 0,
    igv10: 0,
    icbper: 0,
    otrosTrib: 0,
    total: 0
  };

  const grupos: FilaGrupoReporteEstandar[] = tiposOrdenados.map((tipo) => {
    const ventasTipo = gruposMap.get(tipo)!;
    const descTipo = DESCRIPCION_TIPO_COMPROBANTE[tipo] || `TIPO ${tipo}`;
    const tituloGrupo = `Tipo Doc.: ${tipo}  ${descTipo}`;

    const totalesGrupo: Record<string, number> = {
      valExp: 0,
      baseGrav: 0,
      exonerado: 0,
      inafecto: 0,
      isc: 0,
      igv: 0,
      igv10: 0,
      icbper: 0,
      otrosTrib: 0,
      total: 0
    };

    const filas = ventasTipo.map((v) => {
      correlativoGlobal++;
      const valExp = importeComprobanteSoles(v,Number(v.valorExportacion ?? 0));
      const baseGrav = importeComprobanteSoles(v,Number(v.baseGravada ?? v.baseImponibleGravada ?? 0));
      const exonerado = importeComprobanteSoles(v,Number(v.exonerado ?? 0));
      const inafecto = importeComprobanteSoles(v,Number(v.inafecto ?? 0));
      const isc = importeComprobanteSoles(v,Number(v.isc ?? 0));
      const igv = importeComprobanteSoles(v,Number(v.igv ?? 0));
      const igv10 = importeComprobanteSoles(v,Number(v.igv10 ?? 0));
      const icbper = importeComprobanteSoles(v,Number(v.icbper ?? 0));
      const otrosTrib = importeComprobanteSoles(v,Number(v.otrosTributos ?? 0));
      const total = importeComprobanteSoles(v,Number(v.total ?? 0));

      totalesGrupo.valExp = Money.toNumber(Money.add(totalesGrupo.valExp,valExp));
      totalesGrupo.baseGrav = Money.toNumber(Money.add(totalesGrupo.baseGrav,baseGrav));
      totalesGrupo.exonerado = Money.toNumber(Money.add(totalesGrupo.exonerado,exonerado));
      totalesGrupo.inafecto = Money.toNumber(Money.add(totalesGrupo.inafecto,inafecto));
      totalesGrupo.isc = Money.toNumber(Money.add(totalesGrupo.isc,isc));
      totalesGrupo.igv = Money.toNumber(Money.add(totalesGrupo.igv,igv));
      totalesGrupo.igv10 = Money.toNumber(Money.add(totalesGrupo.igv10,igv10));
      totalesGrupo.icbper = Money.toNumber(Money.add(totalesGrupo.icbper,icbper));
      totalesGrupo.otrosTrib = Money.toNumber(Money.add(totalesGrupo.otrosTrib,otrosTrib));
      totalesGrupo.total = Money.toNumber(Money.add(totalesGrupo.total,total));

      totalesGenerales.valExp = Money.toNumber(Money.add(totalesGenerales.valExp,valExp));
      totalesGenerales.baseGrav = Money.toNumber(Money.add(totalesGenerales.baseGrav,baseGrav));
      totalesGenerales.exonerado = Money.toNumber(Money.add(totalesGenerales.exonerado,exonerado));
      totalesGenerales.inafecto = Money.toNumber(Money.add(totalesGenerales.inafecto,inafecto));
      totalesGenerales.isc = Money.toNumber(Money.add(totalesGenerales.isc,isc));
      totalesGenerales.igv = Money.toNumber(Money.add(totalesGenerales.igv,igv));
      totalesGenerales.igv10 = Money.toNumber(Money.add(totalesGenerales.igv10,igv10));
      totalesGenerales.icbper = Money.toNumber(Money.add(totalesGenerales.icbper,icbper));
      totalesGenerales.otrosTrib = Money.toNumber(Money.add(totalesGenerales.otrosTrib,otrosTrib));
      totalesGenerales.total = Money.toNumber(Money.add(totalesGenerales.total,total));

      const tc = Number(v.tipoCambio || 1.0);
      const voucherStr = v.asientoNumero || v.asientoGeneradoNumero || `02${String(correlativoGlobal).padStart(4, '0')}`;

      return {
        orden: String(correlativoGlobal),
        voucher: voucherStr,
        fechaEmision: formatearFechaEstandar(v.fechaEmision),
        fechaVenc: formatearFechaEstandar(v.fechaVencimiento || v.fechaVenc),
        docTipo: v.tipoComprobante || v.tipoDoc || '01',
        docSerie: v.serie || '',
        docNumero: v.numero || '',
        refFecha: formatearFechaEstandar(v.docModificaFecha),
        refTipo: v.docModificaTipo || '',
        refSerie: v.docModificaSerie || '',
        refNumero: v.docModificaNumero || '',
        cliTipoDoc: v.clienteTipoDoc || '6',
        cliNumero: v.clienteRuc || v.rucReceptor || '',
        cliRazon: (v.clienteNombre || v.razonSocialReceptor || '').trim(),
        valExp,
        baseGrav,
        exonerado,
        inafecto,
        isc,
        igv,
        igv10,
        icbper,
        otrosTrib,
        total,
        tipoCambio: tc > 1 ? tc.toFixed(3) : ''
      };
    });

    return {
      grupoId: tipo,
      tituloGrupo,
      filas,
      totalesGrupo
    };
  });

  return {
    titulo: `REGISTRO DE VENTAS E INGRESOS DEL MES DE ${mesNombre}`,
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `${anio} - ${mesNombre}`
    },
    moneda: 'SOLES',
    superHeaders,
    columnas,
    grupos,
    totalesGenerales,
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
  };
}

/**
 * Construye la definición tabular para el LIBRO DIARIO (Formato 5.1 PLE)
 */
export function construirDefinicionLibroDiarioEstandar(
  empresa: EmpresaCliente,
  asientos: any[],
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';

  // 10 columnas calibradas exactamente a A4 Vertical (198 mm útiles, margen 6 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'cuo', label: 'CUO', align: 'center', cellWidthPdf: 15 },
    { id: 'fecha', label: 'Fecha', align: 'center', cellWidthPdf: 13.5 },
    { id: 'glosa', label: 'Glosa / Descripción', align: 'left', cellWidthPdf: 37.5 },
    { id: 'codLibro', label: 'Libro', align: 'center', cellWidthPdf: 10 },
    { id: 'voucher', label: 'N° VOU', align: 'center', cellWidthPdf: 13.5 },
    { id: 'docSustentatorio', label: 'Doc. Sust.', align: 'left', cellWidthPdf: 18 },
    { id: 'cuentaCodigo', label: 'Cuenta', align: 'center', cellWidthPdf: 12.5 },
    { id: 'cuentaDenominacion', label: 'Denominación de la Cuenta', align: 'left', cellWidthPdf: 40 },
    { id: 'debe', label: 'Debe (S/)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 19 },
    { id: 'haber', label: 'Haber (S/)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 19 }
  ];

  const superHeaders: SuperHeaderColumna[] = [
    { label: 'Operación Contable', colSpan: 3 },
    { label: 'Referencia', colSpan: 3 },
    { label: 'Cuenta Contable Asociada (PCGE)', colSpan: 2 },
    { label: 'Movimiento (Soles)', colSpan: 2 }
  ];

  const subdiariosNombres: Record<string, string> = {
    '00': 'APERTURA',
    '01': 'COMPRAS',
    '02': 'VENTAS',
    '03': 'COBRANZAS Y CAJA',
    '04': 'PAGOS A PROVEEDORES',
    '05': 'CUENTAS CORRIENTES',
    '06': 'HONORARIOS',
    '07': 'PLANILLA DE REMUNERACIONES',
    '08': 'AJUSTES',
    '09': 'CIERRE'
  };

  const gruposMap = new Map<string, any[]>();
  asientos.forEach((a) => {
    const sub = a.subdiario || a.subdiarioId || '05';
    if (!gruposMap.has(sub)) gruposMap.set(sub, []);
    gruposMap.get(sub)!.push(a);
  });

  const subsOrdenados = Array.from(gruposMap.keys()).sort();
  const totalesGenerales: Record<string, number> = { debe: 0, haber: 0 };

  const grupos: FilaGrupoReporteEstandar[] = subsOrdenados.map((sub) => {
    const asientosSub = gruposMap.get(sub)!;
    const descSub = asientosSub[0]?.subdiarioNombre || subdiariosNombres[sub] || `SUBDIARIO ${sub}`;
    const tituloGrupo = `SUBDIARIO: ${sub} - ${descSub}`;

    const totalesGrupo: Record<string, number> = { debe: 0, haber: 0 };
    const filas: any[] = [];

    asientosSub.forEach((a) => {
      const cuoVal = a.cuo || a.numeroAsiento || a.numero || 'AST-0001';
      const fechaVal = formatearFechaEstandar(a.fechaContable || a.fecha);
      const glosaGen = a.glosa || a.glosaGeneral || 'Asiento contable';
      const codLibro = a.codigoLibro || (sub === '01' ? '080100' : sub === '02' ? '140100' : '050100');
      const vouVal = a.numeroAsiento || a.numeroVoucher || a.numero || cuoVal;

      const lineas = a.items || a.lineas || a.detalles || [];
      lineas.forEach((l: any) => {
        const d = Number(l.debe || 0);
        const h = Number(l.haber || 0);
        totalesGrupo.debe = Money.toNumber(Money.add(totalesGrupo.debe,d));
        totalesGrupo.haber = Money.toNumber(Money.add(totalesGrupo.haber,h));
        totalesGenerales.debe = Money.toNumber(Money.add(totalesGenerales.debe,d));
        totalesGenerales.haber = Money.toNumber(Money.add(totalesGenerales.haber,h));

        const docRef = l.docSerie && l.docNumero 
          ? `${l.docSerie}-${l.docNumero}` 
          : l.numeroComprobante || (a.documentoReferencia || '-');

        filas.push({
          cuo: cuoVal,
          fecha: fechaVal,
          glosa: l.glosa || glosaGen,
          codLibro,
          voucher: vouVal,
          docSustentatorio: docRef,
          cuentaCodigo: l.codigoCuenta || l.cuentaCodigo || l.codigo || l.cuentaId || '1011',
          cuentaDenominacion: l.denominacionCuenta || l.cuentaDenominacion || l.denominacion || 'Cuenta PCGE',
          debe: d,
          haber: h
        });
      });
    });

    return {
      grupoId: sub,
      tituloGrupo,
      filas,
      totalesGrupo
    };
  });

  return {
    titulo: `LIBRO DIARIO DEL MES DE ${mesNombre}`,
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `${anio} - ${mesNombre}`
    },
    moneda: 'SOLES',
    superHeaders,
    columnas,
    grupos,
    totalesGenerales,
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
  };
}

/**
 * Construye la definición tabular para el LIBRO MAYOR (Formato 6.1 PLE)
 */
export function construirDefinicionLibroMayorEstandar(
  empresa: EmpresaCliente,
  asientosOFuente: any,
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';

  // 8 columnas calibradas exactamente a A4 Vertical (198 mm útiles, margen 6 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'fecha', label: 'Fecha', align: 'center', cellWidthPdf: 14.5 },
    { id: 'cuo', label: 'CUO / Asiento', align: 'center', cellWidthPdf: 18 },
    { id: 'voucher', label: 'N° VOU', align: 'center', cellWidthPdf: 15.5 },
    { id: 'glosa', label: 'Glosa de la Operación', align: 'left', cellWidthPdf: 66 },
    { id: 'debe', label: 'Debe (S/)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'haber', label: 'Haber (S/)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'saldoDeudor', label: 'Saldo Deudor', align: 'right', isNumeric: true, cellWidthPdf: 21 },
    { id: 'saldoAcreedor', label: 'Saldo Acreedor', align: 'right', isNumeric: true, cellWidthPdf: 21 }
  ];

  const superHeaders: SuperHeaderColumna[] = [
    { label: 'Datos de la Operación Contable', colSpan: 4 },
    { label: 'Movimientos del Período', colSpan: 2 },
    { label: 'Saldos Acumulados', colSpan: 2 }
  ];

  const movimientosPorCuenta = new Map<string, { denominacion: string; lineas: any[] }>();

  if (asientosOFuente && !Array.isArray(asientosOFuente) && Array.isArray(asientosOFuente.cuentas)) {
    (asientosOFuente.cuentas as any[]).forEach((c) => {
      const cta = String(c.codigoCuenta || '1011');
      const nom = c.nombreCuenta || 'Cuenta PCGE';
      movimientosPorCuenta.set(cta, {
        denominacion: nom,
        lineas: (c.movimientos || []).map((m: any) => ({
          fecha: formatearFechaEstandar(m.fecha),
          cuo: m.asientoNumero || m.asientoId || 'AST-0001',
          voucher: m.asientoNumero || 'AST-0001',
          glosa: m.glosa || 'Operación contable',
          debe: Number(m.debe || 0),
          haber: Number(m.haber || 0)
        }))
      });
    });
  } else {
    const asientos = Array.isArray(asientosOFuente) ? asientosOFuente : [];
    asientos.forEach((a) => {
      const cuo = a.cuo || a.numeroAsiento || a.numero || 'AST-0001';
      const vou = a.numeroAsiento || a.numeroVoucher || a.numero || cuo;
      const fecha = formatearFechaEstandar(a.fechaContable || a.fecha);
      const glosaGen = a.glosa || a.glosaGeneral || 'Operación contable';

      const lineas = a.items || a.lineas || a.detalles || [];
      lineas.forEach((l: any) => {
        const cta = String(l.codigoCuenta || l.cuentaCodigo || l.codigo || l.cuentaId || '1011');
        const nom = l.denominacionCuenta || l.cuentaDenominacion || l.denominacion || 'Cuenta PCGE';

        if (!movimientosPorCuenta.has(cta)) {
          movimientosPorCuenta.set(cta, { denominacion: nom, lineas: [] });
        }
        movimientosPorCuenta.get(cta)!.lineas.push({
          fecha,
          cuo,
          voucher: vou,
          glosa: l.glosa || glosaGen,
          debe: Number(l.debe || 0),
          haber: Number(l.haber || 0)
        });
      });
    });
  }

  const cuentasOrdenadas = Array.from(movimientosPorCuenta.keys()).sort(compararCodigoPcge);
  const totalesGenerales: Record<string, number> = { debe: 0, haber: 0 };

  const grupos: FilaGrupoReporteEstandar[] = cuentasOrdenadas.map((cta) => {
    const cuentaData = movimientosPorCuenta.get(cta)!;
    const tituloGrupo = `CUENTA: ${cta} - ${cuentaData.denominacion.toUpperCase()}`;

    const totalesGrupo: Record<string, number> = { debe: 0, haber: 0 };
    let saldoAcum = 0;

    const filas = cuentaData.lineas.map((l) => {
      totalesGrupo.debe = Money.toNumber(Money.add(totalesGrupo.debe,l.debe));
      totalesGrupo.haber = Money.toNumber(Money.add(totalesGrupo.haber,l.haber));
      totalesGenerales.debe = Money.toNumber(Money.add(totalesGenerales.debe,l.debe));
      totalesGenerales.haber = Money.toNumber(Money.add(totalesGenerales.haber,l.haber));

      saldoAcum += (l.debe - l.haber);

      return {
        fecha: l.fecha,
        cuo: l.cuo,
        voucher: l.voucher,
        glosa: l.glosa,
        debe: l.debe,
        haber: l.haber,
        saldoDeudor: saldoAcum >= 0 ? saldoAcum : 0,
        saldoAcreedor: saldoAcum < 0 ? Math.abs(saldoAcum) : 0
      };
    });

    return {
      grupoId: cta,
      tituloGrupo,
      filas,
      totalesGrupo
    };
  });

  return {
    titulo: `LIBRO MAYOR DEL MES DE ${mesNombre}`,
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `${anio} - ${mesNombre}`
    },
    moneda: 'SOLES',
    superHeaders,
    columnas,
    grupos,
    totalesGenerales,
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
  };
}

/**
 * Construye la definición tabular para el BALANCE DE COMPROBACIÓN (Hoja de Trabajo 10 Columnas)
 */
export function construirDefinicionHojaTrabajo10ColEstandar(empresa:EmpresaCliente,datos:any,periodo:string,opciones?:{mostrarFechaHora?:boolean}):EstandarReportDefinition{
  const def=construirHojaTrabajoBase(empresa,datos,periodo,opciones);
  const filas=def.grupos.flatMap(g=>g.filas);
  const cuentas=filas.filter(f=>/^\d/.test(String(f.codigo))).sort((a,b)=>compararCodigoPcge(String(a.codigo),String(b.codigo)));
  return {...def,grupos:[{grupoId:'CUENTAS',tituloGrupo:'',filas:[...cuentas,...filas.filter(f=>!/^\d/.test(String(f.codigo)))],totalesGrupo:{}}]};
}
function construirHojaTrabajoBase(
  empresa: EmpresaCliente,
  asientosOReporte: any,
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';

  // Si recibe directamente el HojaTrabajo10ColumnasReporte calculado desde PostgreSQL:
  if (asientosOReporte && !Array.isArray(asientosOReporte) && Array.isArray(asientosOReporte.filas)) {
    const rep = asientosOReporte;
    // 12 columnas calibradas exactamente a A4 Horizontal (283 mm útiles, margen 7 mm)
    const columnas: ColumnaReporteEstandar[] = [
      { id: 'codigo', label: 'Cuenta', align: 'center', cellWidthPdf: 15 },
      { id: 'denominacion', label: 'Denominación de la Cuenta', align: 'left', cellWidthPdf: 58 },
      { id: 'montosDebe', label: 'Débito', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'montosHaber', label: 'Crédito', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'saldoDeudor', label: 'Deudor', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'saldoAcreedor', label: 'Acreedor', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'inventarioActivo', label: 'Activo', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'inventarioPasivo', label: 'Pasivo', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'naturalezaPerdida', label: 'Pérdida', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'naturalezaGanancia', label: 'Ganancia', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'funcionPerdida', label: 'Pérdida', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
      { id: 'funcionGanancia', label: 'Ganancia', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 }
    ];

    const superHeaders: SuperHeaderColumna[] = [
      { label: 'Cuenta PCGE', colSpan: 2 },
      { label: 'Montos', colSpan: 2 },
      { label: 'Saldo', colSpan: 2 },
      { label: 'Inventario', colSpan: 2 },
      { label: 'Naturaleza', colSpan: 2 },
      { label: 'Función', colSpan: 2 }
    ];

    const elementosMap = new Map<string, any[]>();
    const nombresElementos: Record<string, string> = {
      '1': 'ELEMENTO 1 - ACTIVO DISPONIBLE Y EXIGIBLE',
      '2': 'ELEMENTO 2 - ACTIVO REALIZABLE',
      '3': 'ELEMENTO 3 - ACTIVO INMOVILIZADO',
      '4': 'ELEMENTO 4 - PASIVO',
      '5': 'ELEMENTO 5 - PATRIMONIO NETO',
      '6': 'ELEMENTO 6 - GASTOS POR NATURALEZA',
      '7': 'ELEMENTO 7 - INGRESOS',
      '8': 'ELEMENTO 8 - SALDOS INTERMEDIARIOS DE GESTIÓN',
      '9': 'ELEMENTO 9 - CUENTAS ANALÍTICAS DE EXPLOTACIÓN'
    };

    for (const f of rep.filas) {
      const elem = String(f.elemento || String(f.codigoCuenta).charAt(0) || '1');
      if (!elementosMap.has(elem)) elementosMap.set(elem, []);
      elementosMap.get(elem)!.push({
        codigo: f.codigoCuenta,
        denominacion: f.nombreCuenta,
        montosDebe: Number(f.montosDebe || 0),
        montosHaber: Number(f.montosHaber || 0),
        saldoDeudor: Number(f.saldoDeudor || 0),
        saldoAcreedor: Number(f.saldoAcreedor || 0),
        inventarioActivo: Number(f.inventarioActivo || 0),
        inventarioPasivo: Number(f.inventarioPasivo || 0),
        naturalezaPerdida: Number(f.naturalezaPerdida || 0),
        naturalezaGanancia: Number(f.naturalezaGanancia || 0),
        funcionPerdida: Number(f.funcionPerdida || 0),
        funcionGanancia: Number(f.funcionGanancia || 0)
      });
    }

    const keysNum = [
      'montosDebe', 'montosHaber', 'saldoDeudor', 'saldoAcreedor',
      'inventarioActivo', 'inventarioPasivo', 'naturalezaPerdida', 'naturalezaGanancia',
      'funcionPerdida', 'funcionGanancia'
    ];

    const grupos: FilaGrupoReporteEstandar[] = Array.from(elementosMap.keys()).sort().map((elem) => {
      const filas = elementosMap.get(elem)!;
      const totalesGrupo: Record<string, number> = {};
      keysNum.forEach(k => { totalesGrupo[k] = 0; });
      filas.forEach(f => keysNum.forEach(k => { totalesGrupo[k] += Number(f[k] || 0); }));
      return {
        grupoId: elem,
        tituloGrupo: nombresElementos[elem] || `ELEMENTO ${elem}`,
        filas,
        totalesGrupo
      };
    });

    if (rep.filaResultado && rep.filas.length > 0) {
      const fr = rep.filaResultado;
      const filaEq: Record<string, any> = {
        codigo: 'RES',
        denominacion: fr.etiqueta || 'RESULTADO DEL EJERCICIO',
        montosDebe: 0,
        montosHaber: 0,
        saldoDeudor: 0,
        saldoAcreedor: 0,
        inventarioActivo: Number(fr.inventarioActivo || 0),
        inventarioPasivo: Number(fr.inventarioPasivo || 0),
        naturalezaPerdida: Number(fr.naturalezaPerdida || 0),
        naturalezaGanancia: Number(fr.naturalezaGanancia || 0),
        funcionPerdida: Number(fr.funcionPerdida || 0),
        funcionGanancia: Number(fr.funcionGanancia || 0)
      };
      const totalesGrupoEq: Record<string, number> = {};
      keysNum.forEach(k => { totalesGrupoEq[k] = Number(filaEq[k] || 0); });
      grupos.push({
        grupoId: 'RESULTADO',
        tituloGrupo: 'RESULTADO DEL EJERCICIO (EQUILIBRIO)',
        filas: [filaEq],
        totalesGrupo: totalesGrupoEq
      });
    }

    const sumas = rep.sumasIguales || rep.totales || {};
    const totalesGenerales: Record<string, number> = {};
    keysNum.forEach(k => { totalesGenerales[k] = Number(sumas[k] || 0); });

    return {
      titulo: rep.titulo || `HOJA DE TRABAJO 10 COLUMNAS AL MES DE ${mesNombre} DEL ${anio}`,
      orientacion: 'landscape',
      empresa: {
        razonSocial: rep.razonSocial || empresa.razonSocial || 'EMPRESA CONTABLE',
        ruc: rep.ruc || empresa.ruc || '20000000001',
        direccion: rep.direccion || empresa.direccionFiscal || 'LIMA - PERÚ',
        periodo: `${anio} - ${mesNombre}`
      },
      moneda: 'SOLES',
      superHeaders,
      columnas,
      grupos,
      totalesGenerales,
      mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
    };
  }

  const asientos = Array.isArray(asientosOReporte) ? asientosOReporte : [];

  // 12 columnas calibradas exactamente a A4 Horizontal (283 mm útiles, margen 7 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'codigo', label: 'Cuenta', align: 'center', cellWidthPdf: 15 },
    { id: 'denominacion', label: 'Denominación de la Cuenta', align: 'left', cellWidthPdf: 58 },
    { id: 'debeMayor', label: 'Debe', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'haberMayor', label: 'Haber', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'saldoDeudor', label: 'Deudor', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'saldoAcreedor', label: 'Acreedor', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'ajusteDebe', label: 'Debe', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'ajusteHaber', label: 'Haber', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'balanceActivo', label: 'Activo', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'balancePasivo', label: 'Pasivo/Pat.', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'resultadoPerdida', label: 'Pérdidas', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 },
    { id: 'resultadoGanancia', label: 'Ganancias', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 21 }
  ];

  const superHeaders: SuperHeaderColumna[] = [
    { label: 'Cuenta PCGE', colSpan: 2 },
    { label: 'Sumas del Mayor', colSpan: 2 },
    { label: 'Saldos del Período', colSpan: 2 },
    { label: 'Ajustes / Transf.', colSpan: 2 },
    { label: 'Balance de Situación', colSpan: 2 },
    { label: 'Resultados del Ejercicio', colSpan: 2 }
  ];

  const cuentasMap = new Map<string, { denominacion: string; debe: number; haber: number }>();

  asientos.forEach((a) => {
    const lineas = a.items || a.lineas || a.detalles || [];
    lineas.forEach((l: any) => {
      const cta = String(l.codigoCuenta || l.cuentaCodigo || l.codigo || l.cuentaId || '1011');
      const nom = l.denominacionCuenta || l.cuentaDenominacion || l.denominacion || 'Cuenta contable';
      const d = Number(l.debe || 0);
      const h = Number(l.haber || 0);

      if (!cuentasMap.has(cta)) {
        cuentasMap.set(cta, { denominacion: nom, debe: 0, haber: 0 });
      }
      const item = cuentasMap.get(cta)!;
      item.debe += d;
      item.haber += h;
    });
  });

  const totalesGenerales: Record<string, number> = {
    debeMayor: 0,
    haberMayor: 0,
    saldoDeudor: 0,
    saldoAcreedor: 0,
    ajusteDebe: 0,
    ajusteHaber: 0,
    balanceActivo: 0,
    balancePasivo: 0,
    resultadoPerdida: 0,
    resultadoGanancia: 0
  };

  const elementosMap = new Map<string, any[]>();
  const nombresElementos: Record<string, string> = {
    '1': 'ELEMENTO 1 - ACTIVO DISPONIBLE Y EXIGIBLE',
    '2': 'ELEMENTO 2 - ACTIVO REALIZABLE',
    '3': 'ELEMENTO 3 - ACTIVO INMOVILIZADO',
    '4': 'ELEMENTO 4 - PASIVO',
    '5': 'ELEMENTO 5 - PATRIMONIO NETO',
    '6': 'ELEMENTO 6 - GASTOS POR NATURALEZA',
    '7': 'ELEMENTO 7 - INGRESOS',
    '8': 'ELEMENTO 8 - SALDOS INTERMEDIARIOS DE GESTIÓN',
    '9': 'ELEMENTO 9 - CUENTAS ANALÍTICAS DE EXPLOTACIÓN'
  };

  Array.from(cuentasMap.keys()).sort(compararCodigoPcge).forEach((cta) => {
    const elem = cta.charAt(0);
    if (!elementosMap.has(elem)) elementosMap.set(elem, []);

    const c = cuentasMap.get(cta)!;
    const diff = c.debe - c.haber;
    const deudor = diff > 0 ? diff : 0;
    const acreedor = diff < 0 ? Math.abs(diff) : 0;

    let ajusteD = 0;
    let ajusteH = 0;
    let balActivo = 0;
    let balPasivo = 0;
    let resPerdida = 0;
    let resGanancia = 0;

    if (elem === '6' && (cta.startsWith('69') || cta.startsWith('61'))) {
      ajusteD = deudor;
      ajusteH = acreedor;
    } else if (elem === '9' || cta.startsWith('79')) {
      ajusteD = deudor;
      ajusteH = acreedor;
    }

    if (['1', '2', '3'].includes(elem)) {
      balActivo = deudor;
      balPasivo = acreedor;
    } else if (['4', '5'].includes(elem)) {
      balActivo = deudor;
      balPasivo = acreedor;
    } else if (['6', '9'].includes(elem)) {
      resPerdida = deudor;
      resGanancia = acreedor;
    } else if (['7'].includes(elem)) {
      resPerdida = deudor;
      resGanancia = acreedor;
    }

    elementosMap.get(elem)!.push({
      codigo: cta,
      denominacion: c.denominacion,
      debeMayor: c.debe,
      haberMayor: c.haber,
      saldoDeudor: deudor,
      saldoAcreedor: acreedor,
      ajusteDebe: ajusteD,
      ajusteHaber: ajusteH,
      balanceActivo: balActivo,
      balancePasivo: balPasivo,
      resultadoPerdida: resPerdida,
      resultadoGanancia: resGanancia
    });
  });

  const grupos: FilaGrupoReporteEstandar[] = Array.from(elementosMap.keys()).sort().map((elem) => {
    const filas = elementosMap.get(elem)!;
    const tituloGrupo = nombresElementos[elem] || `ELEMENTO ${elem}`;

    const totalesGrupo: Record<string, number> = {
      debeMayor: 0,
      haberMayor: 0,
      saldoDeudor: 0,
      saldoAcreedor: 0,
      ajusteDebe: 0,
      ajusteHaber: 0,
      balanceActivo: 0,
      balancePasivo: 0,
      resultadoPerdida: 0,
      resultadoGanancia: 0
    };

    filas.forEach((f) => {
      Object.keys(totalesGrupo).forEach((k) => {
        totalesGrupo[k] += (f[k] || 0);
        totalesGenerales[k] += (f[k] || 0);
      });
    });

    return {
      grupoId: elem,
      tituloGrupo,
      filas,
      totalesGrupo
    };
  });

  return {
    titulo: `BALANCE DE COMPROBACIÓN — HOJA DE TRABAJO (10 COLUMNAS) ${anio}`,
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `EJERCICIO ${anio}`
    },
    moneda: 'SOLES',
    superHeaders,
    columnas,
    grupos,
    totalesGenerales,
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
  };
}

/**
 * Construye la definición tabular para el ESTADO DE SITUACIÓN FINANCIERA (Formato 3.1 / NIC 1)
 */
export function construirDefinicionEstadoSituacionFinancieraEstandar(
  empresa: EmpresaCliente,
  dataEEFF: any,
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean; dataComparativa?: any; acumulado?: boolean }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';
  const esf = agruparEstadoSituacionFinanciera(dataEEFF, opciones?.dataComparativa, periodo);
  const subtituloPeriodo = formatearCortePeriodoFinanciero(periodo, opciones?.acumulado ?? true);

  // 7 columnas calibradas exactamente a A4 Vertical (190 mm útiles, margen 10 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'activoRubro', label: 'Activo', align: 'left', cellWidthPdf: 53 },
    { id: 'importe', label: esf.anioActual, align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 20 },
    { id: 'activoAnterior', label: esf.anioAnterior, align: 'right', isNumeric: true, cellWidthPdf: 19 },
    { id: 'separador', label: '', align: 'center', cellWidthPdf: 6 },
    { id: 'pasivoRubro', label: 'Pasivo y Patrimonio', align: 'left', cellWidthPdf: 53 },
    { id: 'pasivoActual', label: esf.anioActual, align: 'right', isNumeric: true, cellWidthPdf: 20 },
    { id: 'pasivoAnterior', label: esf.anioAnterior, align: 'right', isNumeric: true, cellWidthPdf: 19 }
  ];

  const mapearRubros = (rubros: typeof esf.activoCorriente) =>
    rubros.map((r) => ({
      activoRubro: r.nombre,
      importe: r.actual,
      activoAnterior: r.anterior
    }));

  const mapearPasivoRubros = (rubros: typeof esf.pasivoCorriente) =>
    rubros.map((r) => ({
      pasivoRubro: r.nombre,
      pasivoActual: r.actual,
      pasivoAnterior: r.anterior
    }));

  const grupos: FilaGrupoReporteEstandar[] = [
    {
      grupoId: 'ACT_CTE',
      tituloGrupo: 'Activo Corriente',
      filas: mapearRubros(esf.activoCorriente),
      totalesGrupo: { importe: esf.totalActivoCorrienteActual }
    },
    {
      grupoId: 'ACT_NO_CTE',
      tituloGrupo: 'Activo no corriente',
      filas: mapearRubros(esf.activoNoCorriente),
      totalesGrupo: { importe: esf.totalActivoNoCorrienteActual }
    },
    {
      grupoId: 'PAS_CTE',
      tituloGrupo: 'Pasivo Corriente',
      filas: mapearPasivoRubros(esf.pasivoCorriente),
      totalesGrupo: { importe: esf.totalPasivoCorrienteActual }
    },
    {
      grupoId: 'PAS_NO_CTE',
      tituloGrupo: 'Pasivo no corriente',
      filas: mapearPasivoRubros(esf.pasivoNoCorriente),
      totalesGrupo: { importe: esf.totalPasivoNoCorrienteActual }
    },
    {
      grupoId: 'PAT_NETO',
      tituloGrupo: 'Patrimonio',
      filas: mapearPasivoRubros(esf.patrimonio),
      totalesGrupo: { importe: esf.totalPatrimonioActual }
    }
  ];

  return {
    titulo: 'ESTADO DE SITUACIÓN FINANCIERA',
    orientacion: 'portrait',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `${anio} - ${mesNombre}`
    },
    moneda: 'SOLES',
    columnas,
    grupos,
    totalesGenerales: { importe: Number(esf.totalActivoActual || 0) },
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora,
    formatoFinanciero: {
      tipo: 'ESF',
      subtituloPeriodo,
      subtituloMoneda: '(En Soles)',
      anioActual: esf.anioActual,
      anioAnterior: esf.anioAnterior,
      esf
    }
  };
}

/**
 * Construye la definición tabular para el ESTADO DE RESULTADOS (Formato 3.20 / NIC 1)
 */
export function construirDefinicionEstadoResultadosEstandar(
  empresa: EmpresaCliente,
  dataEEFF: any,
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean; dataComparativa?: any; acumulado?: boolean; modo?: 'funcion' | 'naturaleza' }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';
  const er = construirEstructuraEstadoResultados(
    dataEEFF,
    opciones?.dataComparativa,
    periodo,
    opciones?.modo ?? 'funcion'
  );
  const subtituloPeriodo = formatearCortePeriodoFinanciero(periodo, opciones?.acumulado ?? true);

  // 3 columnas calibradas exactamente a A4 Vertical (190 mm útiles, margen 10 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'rubro', label: 'Concepto', align: 'left', cellWidthPdf: 122 },
    { id: 'porFuncion', label: er.anioActual, align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 34 },
    { id: 'comparativo', label: er.anioAnterior, align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 34 }
  ];

  const grupos: FilaGrupoReporteEstandar[] = [
    {
      grupoId: 'ER_INTEGRAL',
      tituloGrupo: er.modo === 'funcion' ? 'Operaciones continuas:' : 'Resultados por Naturaleza:',
      filas: er.lineas
        .filter((l) => l.tipo !== 'seccion')
        .map((l) => ({
          rubro: l.concepto,
          __tipoFila:l.tipo,
          porFuncion: l.actual,
          comparativo: l.anterior
        })),
      totalesGrupo: {
        porFuncion: er.utilidadNetaActual,
        comparativo: er.utilidadNetaAnterior
      }
    }
  ];

  return {
    titulo: 'ESTADO DE RESULTADOS INTEGRALES',
    orientacion: 'portrait',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `${anio} - ${mesNombre}`
    },
    moneda: 'SOLES',
    columnas,
    grupos,
    totalesGenerales: {
      porFuncion: Number(er.utilidadNetaActual || 0),
      comparativo: Number(er.utilidadNetaAnterior || 0)
    },
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora,
    formatoFinanciero: {
      tipo: 'ER',
      subtituloPeriodo,
      subtituloMoneda: '(En Soles)',
      anioActual: er.anioActual,
      anioAnterior: er.anioAnterior,
      er
    }
  };
}

/**
 * Construye la definición tabular para el ESTADO DE FLUJOS DE EFECTIVO (Formato 3.18 / NIC 7)
 */
export function construirDefinicionFlujoEfectivoEstandar(
  empresa: EmpresaCliente,
  dataEEFF: any,
  periodo: string,
  opciones?: { mostrarFechaHora?: boolean; dataComparativa?: any; acumulado?: boolean }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';
  const efe = construirEstructuraFlujoEfectivo(dataEEFF, opciones?.dataComparativa, periodo);
  const subtituloPeriodo = formatearCortePeriodoFinanciero(periodo, opciones?.acumulado ?? true);

  // 3 columnas calibradas exactamente a A4 Vertical (190 mm útiles, margen 10 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'rubro', label: 'Concepto', align: 'left', cellWidthPdf: 122 },
    { id: 'importe', label: efe.anioActual, align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 34 },
    { id: 'comparativo', label: efe.anioAnterior, align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 34 }
  ];

  const op = dataEEFF?.actividadesOperacion || {};
  const inv = dataEEFF?.actividadesInversion || {};
  const fin = dataEEFF?.actividadesFinanciamiento || {};

  const grupos: FilaGrupoReporteEstandar[] = [
    {
      grupoId: 'FLUJO_OP',
      tituloGrupo: 'Actividades de Operación',
      filas: efe.lineas.slice(1, 5).map((l) => ({ rubro: l.concepto, importe: l.actual, comparativo: l.anterior })),
      totalesGrupo: { importe: Number(op.netoOperacion || 0) }
    },
    {
      grupoId: 'FLUJO_INV',
      tituloGrupo: 'Actividades de Inversión',
      filas: efe.lineas.slice(7, 8).map((l) => ({ rubro: l.concepto, importe: l.actual, comparativo: l.anterior })),
      totalesGrupo: { importe: Number(inv.netoInversion || 0) }
    },
    {
      grupoId: 'FLUJO_FIN',
      tituloGrupo: 'Actividades de Financiamiento',
      filas: efe.lineas.slice(10, 12).map((l) => ({ rubro: l.concepto, importe: l.actual, comparativo: l.anterior })),
      totalesGrupo: { importe: Number(fin.netoFinanciamiento || 0) }
    }
  ];

  return {
    titulo: 'ESTADO DE FLUJOS DE EFECTIVO',
    orientacion: 'portrait',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `${anio} - ${mesNombre}`
    },
    moneda: 'SOLES',
    columnas,
    grupos,
    totalesGenerales: {
      importe: Number(efe.saldoFinalActual || 0),
      comparativo: Number(efe.saldoFinalAnterior || 0)
    },
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora,
    formatoFinanciero: {
      tipo: 'EFE',
      subtituloPeriodo,
      subtituloMoneda: '(En Soles)',
      anioActual: efe.anioActual,
      anioAnterior: efe.anioAnterior,
      efe
    }
  };
}

/**
 * Construye la definición tabular para LIBRO CAJA Y BANCOS (Formatos 1.1 y 1.2)
 */
export function construirDefinicionCajaBancosEstandar(
  empresa: EmpresaCliente,
  movimientos: any[],
  periodo: string,
  formato: '1.1' | '1.2' = '1.2',
  opciones?: {
    mostrarFechaHora?: boolean;
    nombreCuenta?: string;
    moneda?: string;
    etiquetaPeriodo?: string;
  }
): EstandarReportDefinition {
  const mesNombre = obtenerNombreMesPeriodo(periodo);
  const anio = periodo ? periodo.split('-')[0] : '2026';
  const esCtaCte = formato === '1.2';
  const etiquetaPeriodo = opciones?.etiquetaPeriodo || `${anio} - ${mesNombre}`;
  const monedaEtiqueta = opciones?.moneda || 'SOLES';
  const simboloMoneda = monedaEtiqueta.toUpperCase().includes('DÓLAR') || monedaEtiqueta.toUpperCase().includes('USD') ? 'US$' : 'S/';

  // 9 columnas calibradas exactamente a A4 Horizontal (283 mm útiles, margen 7 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'correlativo', label: 'N° Corr', align: 'center', cellWidthPdf: 15 },
    { id: 'fecha', label: 'Fecha Oper.', align: 'center', cellWidthPdf: 16 },
    { id: 'medioPago', label: 'Medio Pago', align: 'center', cellWidthPdf: 22 },
    { id: 'glosa', label: 'Descripción / Glosa de la Operación', align: 'left', cellWidthPdf: 76 },
    { id: 'cuentaCodigo', label: 'Cta PCGE', align: 'center', cellWidthPdf: 16 },
    { id: 'cuentaDenominacion', label: 'Denominación de la Cuenta', align: 'left', cellWidthPdf: 60 },
    { id: 'debe', label: esCtaCte ? 'Depósitos (Debe)' : 'Entradas (Debe)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 26 },
    { id: 'haber', label: esCtaCte ? 'Giros (Haber)' : 'Salidas (Haber)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 26 },
    { id: 'saldo', label: `Saldo (${simboloMoneda})`, align: 'right', isNumeric: true, cellWidthPdf: 26 }
  ];

  const superHeaders: SuperHeaderColumna[] = [
    { label: 'Operación Bancaria / Caja', colSpan: 4 },
    { label: 'Cuenta Contable Asociada', colSpan: 2 },
    { label: `Movimientos y Saldos (${monedaEtiqueta})`, colSpan: 3 }
  ];

  let saldo = 0;
  const totalesGenerales: Record<string, number> = { debe: 0, haber: 0 };
  const filas = (movimientos || []).map((m, idx) => {
    const montoBase = Number(m.monto ?? m.importe ?? 0);
    const debe = m.tipo === 'INGRESO' || Number(m.debe || 0) > 0 ? Number(m.debe || montoBase || 0) : 0;
    const haber =
      m.tipo === 'EGRESO' ||
      m.tipo === 'COMISION' ||
      m.tipo === 'ITF' ||
      m.tipo === 'DEPOSITO_DETRACCION' ||
      Number(m.haber || 0) > 0
        ? Number(m.haber || montoBase || 0)
        : 0;
    totalesGenerales.debe = Money.toNumber(Money.add(totalesGenerales.debe,debe));
    totalesGenerales.haber = Money.toNumber(Money.add(totalesGenerales.haber,haber));
    saldo += (debe - haber);

    return {
      correlativo: m.correlativo || String(idx + 1).padStart(4, '0'),
      fecha: formatearFechaEstandar(m.fecha),
      medioPago: m.medioPago || (esCtaCte ? '003 - TRANSF' : '008 - EFECTIVO'),
      glosa: m.glosa || m.descripcion || 'Operación de fondos',
      cuentaCodigo: m.cuentaContable || (debe > 0 ? '1212' : '4212'),
      cuentaDenominacion: m.denominacion || (debe > 0 ? 'Cobranza comercial' : 'Pago a proveedor'),
      debe,
      haber,
      saldo
    };
  });

  const tituloGrupo = opciones?.nombreCuenta
    ? opciones.nombreCuenta
    : esCtaCte
    ? 'CUENTA CORRIENTE BCP SOLES N° 193-4819283-0-21'
    : 'MOVIMIENTOS DE CAJA EFECTIVO (FONDO FIJO)';

  const grupos: FilaGrupoReporteEstandar[] = [
    {
      grupoId: 'MOVIMIENTOS',
      tituloGrupo,
      filas,
      totalesGrupo: { ...totalesGenerales }
    }
  ];

  return {
    titulo: esCtaCte
      ? `LIBRO CAJA Y BANCOS — CTA. CTE. (FORMATO 1.2) — ${etiquetaPeriodo}`
      : `LIBRO CAJA Y BANCOS — EFECTIVO (FORMATO 1.1) — ${etiquetaPeriodo}`,
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: etiquetaPeriodo
    },
    moneda: monedaEtiqueta,
    superHeaders,
    columnas,
    grupos,
    totalesGenerales,
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
  };
}

/**
 * Construye la definición tabular para el VOUCHER CONTABLE INDIVIDUAL (Comprobante de Diario)
 */
export function construirDefinicionVoucherContableEstandar(
  empresa: EmpresaCliente,
  asiento: any,
  opciones?: { mostrarFechaHora?: boolean }
): EstandarReportDefinition {
  const vouNumero = asiento.numeroAsiento || asiento.numeroVoucher || asiento.numero || 'AST-0001';
  const subdiario = asiento.subdiario || asiento.subdiarioId || '05';
  const fecha = formatearFechaEstandar(asiento.fechaContable || asiento.fecha);
  const periodo = asiento.periodo || '2026-09';
  const glosa = asiento.glosa || asiento.glosaGeneral || 'Asiento contable de diario';

  // 9 columnas calibradas exactamente a A4 Horizontal (283 mm útiles, margen 7 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'linea', label: 'Nº', align: 'center', cellWidthPdf: 9 },
    { id: 'codigoCuenta', label: 'Cuenta PCGE', align: 'center', cellWidthPdf: 18 },
    { id: 'denominacion', label: 'Denominación de la Cuenta', align: 'left', cellWidthPdf: 68 },
    { id: 'centroCosto', label: 'C.Costo', align: 'center', cellWidthPdf: 16 },
    { id: 'docRef', label: 'Doc. Referencia', align: 'center', cellWidthPdf: 26 },
    { id: 'anexo', label: 'Anexo (RUC/DNI)', align: 'left', cellWidthPdf: 28 },
    { id: 'glosaLinea', label: 'Glosa de la Línea', align: 'left', cellWidthPdf: 66 },
    { id: 'debe', label: 'Debe (S/)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 26 },
    { id: 'haber', label: 'Haber (S/)', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 26 }
  ];

  const superHeaders: SuperHeaderColumna[] = [
    { label: 'Imputación Contable', colSpan: 4 },
    { label: 'Documentación y Referencia', colSpan: 3 },
    { label: 'Movimientos (Soles)', colSpan: 2 }
  ];

  const lineas = asiento.lineas || asiento.detalles || [];
  const totalesGenerales: Record<string, number> = { debe: 0, haber: 0 };

  const filas = lineas.map((l: any, idx: number) => {
    const d = Number(l.debe || 0);
    const h = Number(l.haber || 0);
    totalesGenerales.debe = Money.toNumber(Money.add(totalesGenerales.debe,d));
    totalesGenerales.haber = Money.toNumber(Money.add(totalesGenerales.haber,h));

    const docStr = l.docSerie && l.docNumero 
      ? `${l.docSerie}-${l.docNumero}` 
      : l.numeroComprobante || (asiento.documentoReferencia || '-');

    return {
      linea: l.linea || String(idx + 1),
      codigoCuenta: l.codigoCuenta || l.cuentaCodigo || l.codigo || l.cuentaId || '1011',
      denominacion: l.denominacionCuenta || l.cuentaDenominacion || l.denominacion || 'Cuenta PCGE',
      centroCosto: l.centroCosto || '-',
      docRef: docStr,
      anexo: l.anexoNumDoc || l.anexoNumero || l.anexoId || '-',
      glosaLinea: l.glosa || glosa,
      debe: d,
      haber: h
    };
  });

  const grupos: FilaGrupoReporteEstandar[] = [
    {
      grupoId: 'DETALLE_VOUCHER',
      tituloGrupo: `VOUCHER N° ${vouNumero} | SUBDIARIO: ${subdiario} | FECHA: ${fecha} | GLOSA: ${glosa}`,
      filas,
      totalesGrupo: { ...totalesGenerales }
    }
  ];

  return {
    titulo: `COMPROBANTE DE DIARIO (VOUCHER CONTABLE) N° ${vouNumero}`,
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial || 'EMPRESA CONTABLE',
      ruc: empresa.ruc || '20000000001',
      direccion: empresa.direccionFiscal || 'LIMA - PERÚ',
      periodo: `PERIODO ${periodo}`
    },
    moneda: 'SOLES',
    superHeaders,
    columnas,
    grupos,
    totalesGenerales,
    mostrarFechaHoraImpresion: !!opciones?.mostrarFechaHora
  };
}


function generarEstadoFinancieroPdfDoc(
  def: EstandarReportDefinition,
  estilo: 'estandar' | 'actual'
): jsPDF {
  const ff = def.formatoFinanciero!;
  const tituloLimpio = def.titulo.replace(/\*/g, '').trim().toUpperCase();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableWidth = Number((pageWidth - marginX * 2).toFixed(2)); // 190 mm
  const primaryRgb: [number, number, number] = estilo === 'actual' ? [15, 23, 42] : [0, 0, 0];
  const mutedRgb: [number, number, number] = [71, 85, 105];

  type CeldaRegla = { top?: boolean; bottom?: boolean; doubleBottom?: boolean };
  const reglasPorCelda = new Map<string, CeldaRegla>();
  const marcarRegla = (rowIdx: number, colIdx: number, regla: CeldaRegla) => {
    reglasPorCelda.set(`${rowIdx}:${colIdx}`, regla);
  };

  let bodyRows: any[] = [];
  let columnStyles: Record<number, any> = {};

  if (ff.tipo === 'ESF' && ff.esf) {
    const esf = ff.esf;
    type LadoFila = {
      txt: string;
      act: string;
      ant: string;
      bold?: boolean;
      reglaTop?: boolean;
      reglaBottom?: boolean;
      reglaDoble?: boolean;
    };

    const izq: LadoFila[] = [
      { txt: 'Activo', act: esf.anioActual, ant: esf.anioAnterior, bold: true },
      { txt: 'Activo Corriente', act: '', ant: '', bold: true },
      ...esf.activoCorriente.map((r) => ({
        txt: r.nombre,
        act: formatearMontoFinanciero(r.actual),
        ant: formatearMontoFinanciero(r.anterior)
      })),
      {
        txt: 'Total activos corrientes',
        act: formatearMontoFinanciero(esf.totalActivoCorrienteActual, { esTotal: true }),
        ant: formatearMontoFinanciero(esf.totalActivoCorrienteAnterior, { guionEnCero: true }),
        bold: true,
        reglaTop: true,
        reglaBottom: true
      },
      { txt: '', act: '', ant: '' },
      { txt: 'Activo no corriente', act: '', ant: '', bold: true },
      ...esf.activoNoCorriente.map((r) => ({
        txt: r.nombre,
        act: formatearMontoFinanciero(r.actual),
        ant: formatearMontoFinanciero(r.anterior)
      })),
      {
        txt: 'Total activo no corriente',
        act: formatearMontoFinanciero(esf.totalActivoNoCorrienteActual, { esTotal: true }),
        ant: formatearMontoFinanciero(esf.totalActivoNoCorrienteAnterior, { guionEnCero: true }),
        bold: true,
        reglaTop: true,
        reglaBottom: true
      }
    ];

    const der: LadoFila[] = [
      { txt: 'Pasivo y Patrimonio', act: esf.anioActual, ant: esf.anioAnterior, bold: true },
      { txt: 'Pasivo Corriente', act: '', ant: '', bold: true },
      ...esf.pasivoCorriente.map((r) => ({
        txt: r.nombre,
        act: formatearMontoFinanciero(r.actual),
        ant: formatearMontoFinanciero(r.anterior)
      })),
      {
        txt: 'Total pasivo corriente',
        act: formatearMontoFinanciero(esf.totalPasivoCorrienteActual, { esTotal: true }),
        ant: formatearMontoFinanciero(esf.totalPasivoCorrienteAnterior, { guionEnCero: true }),
        bold: true,
        reglaTop: true,
        reglaBottom: true
      },
      { txt: '', act: '', ant: '' },
      { txt: 'Pasivo no corriente', act: '', ant: '', bold: true },
      ...esf.pasivoNoCorriente.map((r) => ({
        txt: r.nombre,
        act: formatearMontoFinanciero(r.actual),
        ant: formatearMontoFinanciero(r.anterior)
      })),
      {
        txt: 'Total pasivo no corriente',
        act: formatearMontoFinanciero(esf.totalPasivoNoCorrienteActual, { esTotal: true }),
        ant: formatearMontoFinanciero(esf.totalPasivoNoCorrienteAnterior, { guionEnCero: true }),
        bold: true,
        reglaTop: true,
        reglaBottom: true
      },
      {
        txt: 'Total pasivo',
        act: formatearMontoFinanciero(esf.totalPasivoActual, { esTotal: true }),
        ant: formatearMontoFinanciero(esf.totalPasivoAnterior, { guionEnCero: true }),
        bold: true,
        reglaBottom: true
      },
      { txt: '', act: '', ant: '' },
      { txt: 'Patrimonio', act: '', ant: '', bold: true },
      ...esf.patrimonio.map((r) => ({
        txt: r.nombre,
        act: formatearMontoFinanciero(r.actual),
        ant: formatearMontoFinanciero(r.anterior)
      })),
      {
        txt: 'Total Patrimonio',
        act: formatearMontoFinanciero(esf.totalPatrimonioActual, { esTotal: true }),
        ant: formatearMontoFinanciero(esf.totalPatrimonioAnterior, { guionEnCero: true }),
        bold: true,
        reglaTop: true,
        reglaBottom: true
      }
    ];

    const maxLen = Math.max(izq.length, der.length);
    while (izq.length < maxLen) izq.push({ txt: '', act: '', ant: '' });
    while (der.length < maxLen) der.push({ txt: '', act: '', ant: '' });

    izq.push({
      txt: 'Total activo',
      act: formatearMontoFinanciero(esf.totalActivoActual, { esTotal: true }),
      ant: formatearMontoFinanciero(esf.totalActivoAnterior, { guionEnCero: true }),
      bold: true,
      reglaTop: true,
      reglaDoble: true
    });
    der.push({
      txt: 'Total pasivo y patrimonio',
      act: formatearMontoFinanciero(esf.totalPasivoYPatrimonioActual, { esTotal: true }),
      ant: formatearMontoFinanciero(esf.totalPasivoYPatrimonioAnterior, { guionEnCero: true }),
      bold: true,
      reglaTop: true,
      reglaDoble: true
    });

    bodyRows = izq.map((l, rowIdx) => {
      const r = der[rowIdx];
      if (l.reglaTop || l.reglaBottom || l.reglaDoble) {
        marcarRegla(rowIdx, 1, { top: l.reglaTop, bottom: l.reglaBottom, doubleBottom: l.reglaDoble });
        marcarRegla(rowIdx, 2, { top: l.reglaTop, bottom: l.reglaBottom, doubleBottom: l.reglaDoble });
      }
      if (r.reglaTop || r.reglaBottom || r.reglaDoble) {
        marcarRegla(rowIdx, 5, { top: r.reglaTop, bottom: r.reglaBottom, doubleBottom: r.reglaDoble });
        marcarRegla(rowIdx, 6, { top: r.reglaTop, bottom: r.reglaBottom, doubleBottom: r.reglaDoble });
      }
      return [
        { content: l.txt, styles: { fontStyle: l.bold ? 'bold' : 'normal', halign: 'left' } },
        { content: l.act, styles: { fontStyle: l.bold ? 'bold' : 'normal', halign: 'right' } },
        { content: l.ant, styles: { fontStyle: l.bold ? 'bold' : 'normal', halign: 'right' } },
        { content: '', styles: { halign: 'center' } },
        { content: r.txt, styles: { fontStyle: r.bold ? 'bold' : 'normal', halign: 'left' } },
        { content: r.act, styles: { fontStyle: r.bold ? 'bold' : 'normal', halign: 'right' } },
        { content: r.ant, styles: { fontStyle: r.bold ? 'bold' : 'normal', halign: 'right' } }
      ];
    });

    const w = [53, 20, 19, 6, 53, 20, 19];
    w.forEach((cw, idx) => {
      columnStyles[idx] = { cellWidth: cw, overflow: idx === 0 || idx === 4 ? 'linebreak' : 'ellipsize' };
    });
  } else {
    const lineas = ff.er?.lineas || ff.efe?.lineas || [];
    marcarRegla(0, 1, { top: true, bottom: true });
    marcarRegla(0, 2, { top: true, bottom: true });

    bodyRows.push([
      { content: '', styles: { halign: 'left' } },
      { content: ff.anioActual, styles: { fontStyle: 'bold', halign: 'right' } },
      { content: ff.anioAnterior, styles: { fontStyle: 'bold', halign: 'right' } }
    ]);

    lineas.forEach((l, idx) => {
      const rowIdx = idx + 1;
      const esBold = l.tipo === 'seccion' || l.tipo === 'subtotal' || l.tipo === 'total';
      const esTotalOStd = l.tipo === 'subtotal' || l.tipo === 'total';
      const txtAct = l.tipo === 'seccion' ? '' : formatearMontoFinanciero(l.actual, { esTotal: esTotalOStd });
      const txtAnt = l.tipo === 'seccion' ? '' : formatearMontoFinanciero(l.anterior, { esTotal: esTotalOStd });

      if (l.lineaInferior) {
        marcarRegla(rowIdx, 1, { bottom: true });
        marcarRegla(rowIdx, 2, { bottom: true });
      }
      if (l.tipo === 'subtotal') {
        marcarRegla(rowIdx, 1, { top: Boolean(l.lineaSuperior), bottom: Boolean(l.lineaInferior) });
        marcarRegla(rowIdx, 2, { top: Boolean(l.lineaSuperior), bottom: Boolean(l.lineaInferior) });
      }
      if (l.tipo === 'total') {
        marcarRegla(rowIdx, 1, { top: true, doubleBottom: true });
        marcarRegla(rowIdx, 2, { top: true, doubleBottom: true });
      }

      bodyRows.push([
        { content: l.concepto, styles: { fontStyle: esBold ? 'bold' : 'normal', halign: 'left' } },
        { content: txtAct, styles: { fontStyle: esBold ? 'bold' : 'normal', halign: 'right' } },
        { content: txtAnt, styles: { fontStyle: esBold ? 'bold' : 'normal', halign: 'right' } }
      ]);
    });

    columnStyles = {
      0: { cellWidth: 122, overflow: 'linebreak' },
      1: { cellWidth: 34, overflow: 'ellipsize' },
      2: { cellWidth: 34, overflow: 'ellipsize' }
    };
  }

  autoTable(doc, {
    body: bodyRows,
    tableWidth: usableWidth,
    showHead: 'never',
    rowPageBreak: 'avoid',
    startY: 31,
    margin: { top: 31, bottom: 13, left: marginX, right: marginX },
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontStyle: 'normal',
      fontSize: ff.tipo === 'ESF' ? 6.8 : 7.8,
      cellPadding: ff.tipo === 'ESF' ? { top: 0.9, bottom: 0.9, left: 0.5, right: 0.5 } : { top: 1.2, bottom: 1.2, left: 0.8, right: 0.8 },
      textColor: primaryRgb,
      fillColor: [255, 255, 255],
      lineWidth: 0,
      valign: 'middle'
    },
    columnStyles,
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      const regla = reglasPorCelda.get(`${data.row.index}:${data.column.index}`);
      if (!regla) return;
      const { x, y, width, height } = data.cell;
      doc.setDrawColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      doc.setLineWidth(0.22);
      if (regla.top) {
        doc.line(x + 0.6, y + 0.15, x + width - 0.3, y + 0.15);
      }
      if (regla.bottom) {
        doc.line(x + 0.6, y + height - 0.15, x + width - 0.3, y + height - 0.15);
      }
      if (regla.doubleBottom) {
        doc.line(x + 0.6, y + height - 0.85, x + width - 0.3, y + height - 0.85);
        doc.line(x + 0.6, y + height - 0.15, x + width - 0.3, y + height - 0.15);
      }
    },
    didDrawPage: () => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
      doc.text(`${def.empresa.razonSocial.toUpperCase()}  ·  R.U.C.: ${def.empresa.ruc}`, marginX, 9.5);

      if (def.mostrarFechaHoraImpresion) {
        doc.setFontSize(6.3);
        doc.text(`Emitido: ${formatearFechaHoraEmision24h()}`, pageWidth - marginX, 9.5, { align: 'right' });
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      doc.text(tituloLimpio, marginX, 15.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.text(ff.subtituloPeriodo, marginX, 20.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text(ff.subtituloMoneda, marginX, 25);
    }
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(mutedRgb[0], mutedRgb[1], mutedRgb[2]);
    doc.text(`Pág. ${i} de ${totalPages}`, pageWidth / 2, pageHeight - 5, { align: 'center' });
  }

  doc.setProperties({
    title: tituloLimpio,
    subject: estilo === 'actual' ? 'Formato actual' : 'Formato estandar',
    author: 'ATLOB ERP'
  });

  return doc;
}

export function generarReporteEstandarPdfDoc(def:EstandarReportDefinition,_estilo:'estandar'|'actual'='estandar'):jsPDF {
 return generarTablaReportePdf(definirEstadoFinancieroVertical(def));
}

export function exportarReporteEstandarPdf(
  def: EstandarReportDefinition,
  estilo: 'estandar' | 'actual' = 'estandar'
): void {
  const doc = generarReporteEstandarPdfDoc(def, estilo);
  const tituloArchivo = def.titulo.replace(/\*/g, '').trim().replace(/\s+/g, '_');
  const nombreArchivo = `${tituloArchivo}_${def.empresa.ruc}_${def.empresa.periodo.replace(/[^0-9]/g, '')}.pdf`;
  doc.save(nombreArchivo);
}

/**
 * Exporta el reporte a Excel (.xlsx) real con exactamente la misma estructura,
 * encabezados combinados, bordes finos, formatos numéricos y página A4 que el PDF.
 */
export async function exportarReporteEstandarHojaCalculo(
  def: EstandarReportDefinition,
  estilo: 'estandar' | 'actual' = 'estandar'
): Promise<void> {
  await descargarReporteEstandarExcel(def, estilo);
}

export interface Pdt621CasillasOficiales {
  cas100: number; cas101: number;
  cas154: number; cas155: number;
  cas102: number; cas103: number;
  cas160: number; cas161: number;
  cas162: number; cas163: number;
  cas106: number; cas127: number;
  cas105: number; cas109: number; cas112: number;
  cas131: number;
  cas107: number; cas108: number;
  cas156: number; cas157: number;
  cas110: number; cas111: number; cas113: number;
  cas114: number; cas115: number;
  cas116: number; cas117: number; cas119: number;
  cas120: number; cas122: number;
  cas178: number; cas172: number; cas173: number;
  cas340: number; cas341: number; cas182: number;
  cas301: number; cas312: number;
  cas380: number; cas315: number; cas894: number; cas336: number;
  cas140: number; cas353: number; cas302: number;
  cas145: number; cas351: number; cas303: number;
  cas184: number; cas352: number; cas304: number;
  cas171: number; cas168: number; cas164: number;
  cas179: number; cas176: number; cas165: number;
  cas326: number; cas327: number;
  cas347: number; cas305: number;
  cas328: number;
  cas681: number; cas683: number; cas682: number;
  cas185: number; cas342: number; cas317: number;
  cas187: number; cas343: number; cas319: number;
  cas188: number; cas344: number; cas324: number;
  saldoFavorArrastrable: number;
  totalDeudaGeneral: number;
}

export interface Pdt621ResumenPdfParams {
  empresa: {
    razonSocial: string;
    ruc: string;
    direccion?: string;
    regimenTributario?: string;
  };
  periodo: string;
  estado: string;
  version: number;
  esRectificatoria?: boolean;
  numeroOrden?: string | null;
  fechaPresentacion?: string | null;
  asientoNumero?: string | null;
  filasCasillas: Array<{
    seccion: string;
    casillaBase?: string;
    montoBase?: number | null;
    casillaTributo: string;
    concepto: string;
    montoTributo: number;
    enteroSunat: number;
  }>;
  totalDeudaIgv: number;
  nuevoSaldoFavorIgv: number;
  pagoCuentaRenta: number;
  totalPagarSunat: number;
  casillasOficiales?: Pdt621CasillasOficiales;
}

/**
 * Genera el documento jsPDF de la Declaración Mensual IGV-Renta (PDT 621)
 * replicando 1:1 el diseño oficial SUNAT 0621 de 2 páginas A4 Verticales
 * exactamente igual a la vista del sistema, con bordes finos y tarjeta ejecutiva Atlob Consultores.
 */
export function generarResumenPdt621OficialPdfDoc(params:Pdt621ResumenPdfParams):jsPDF {
 return generarPdtPreliminarPdf(params,resolverCasillasOficialesPdt621(params));
}

export function exportarResumenPdt621EstandarPdf(params: Pdt621ResumenPdfParams): void {
  const doc = generarResumenPdt621OficialPdfDoc(params);
  const nombreArchivo = `PDT621_${params.empresa.ruc}_${params.periodo.replace('-', '')}_V${params.version}.pdf`;
  doc.save(nombreArchivo);
}

/**
 * 6. BOLETA DE PAGO DE REMUNERACIONES (D.S. N° 009-2011-TR / R.M. N° 020-2008-TR)
 * En Formato estándar Atlob (monocromo / corporativo limpio).
 */
export interface BoletaPagoPdfItem {
  tipoDocumento?: string;
  situacionLaboral?: string;
  diasSubsidiados?: number;
  diasSuspensionPerfecta?: number;
  otrosEmpleadoresQuinta?: boolean;
  domiciliado?: boolean;
  detalleConstruccion?: Record<string, number>;
  detalleMensual?: Record<string, number>;
  diasVacaciones?: number;
  otrosDescuentos?: number;
  trabajadorNombre: string;
  trabajadorDocumento: string;
  cargo?: string;
  regimenLaboral?: string;
  fechaIngreso?: string;
  cuspp?: string;
  sistemaPensiones: 'ONP' | 'AFP';
  afpAdministradora?: string;
  afpTipoComision?: string;
  centroCosto?: string;
  bancoSueldo?: string;
  cuentaBancoSueldo?: string;
  diasTrabajados: number;
  diasFaltas?: number;
  horasOrdinarias: number;
  horasExtras25?: number;
  horasExtras35?: number;
  sueldoBasico: number;
  asignacionFamiliar: number;
  montoHorasExtras25?: number;
  montoHorasExtras35?: number;
  horasExtrasSinDesglose?:number;
  bonificacionesGravadas?: number;
  conceptosNoGravados?: number;
  totalRemuneracion: number;
  aporteObligatorioPension: number;
  comisionAfp: number;
  primaSeguroAfp: number;
  retencionQuintaCategoria: number;
  descuentoFaltasTardanzas?: number;
  adelantosPrestamos?: number;
  totalDescuentos: number;
  aporteEssalud: number;
  netoPagar: number;
}

export function totalAportesBoleta(boleta: BoletaPagoPdfItem): number {
  const cc=boleta.detalleConstruccion;
  return boleta.aporteEssalud + (cc ? cc.sctrSalud + cc.sctrPension + cc.fondoCapacitacion + (cc.afpComplementarioEmpleador || 0) : 0);
}

export function obtenerJornadaBoleta(b:BoletaPagoPdfItem) {
  const m=b.detalleMensual,vacaciones=b.diasVacaciones ?? m?.diasVacaciones;
  const motivos=[b.diasFaltas?`07 - Inasistencias (${b.diasFaltas} días)`:'',b.diasSuspensionPerfecta?`05 - Suspensión perfecta (${b.diasSuspensionPerfecta} días)`:'',vacaciones?`23 - Vacaciones (${vacaciones} días)`:'',m?.diasSubsidioEnfermedad?`21 - Incapacidad temporal (${m.diasSubsidioEnfermedad} días)`:'',m?.diasSubsidioMaternidad?`22 - Maternidad (${m.diasSubsidioMaternidad} días)`:''].filter(Boolean);
  return {motivos,diasNoLaborados:vacaciones===undefined?null:(b.diasFaltas || 0)+(b.diasSuspensionPerfecta || 0)+vacaciones,diasSubsidiados:b.diasSubsidiados ?? (m?(m.diasSubsidioEnfermedad || 0)+(m.diasSubsidioMaternidad || 0):null),sinMotivos:m?'Sin suspensiones registradas':'Sin desglose de suspensiones'};
}
export function construirConceptosBoleta(boleta: BoletaPagoPdfItem): string[][] {
  // Construcción de filas de Conceptos PLAME
  const filasConceptos: string[][] = [];
  const mensual=boleta.detalleMensual;
  for (const [campo,codigo,nombre] of [
    ['comisiones','0103','COMISIONES O DESTAJO'],['comisionesEventuales','0104','COMISIONES EVENTUALES'],
    ['montoFeriadosTrabajados','0107','TRABAJO EN FERIADO O DESCANSO'],['remuneracionVacacional','0118','REMUNERACIÓN VACACIONAL'],
    ['subsidioMaternidad','0915','SUBSIDIO POR MATERNIDAD'],['subsidioEnfermedad','0916','SUBSIDIO POR INCAPACIDAD'],
  ]) {
    if ((mensual?.[campo] || 0) > 0) filasConceptos.push([codigo,nombre,formatearImporteEstandar(mensual![campo]),'','']);
  }
  filasConceptos.push([
    '0121',
    'REMUNERACIÓN O JORNAL BÁSICO',
    formatearImporteEstandar(boleta.sueldoBasico),
    '',
    ''
  ]);
  if (boleta.asignacionFamiliar > 0) {
    filasConceptos.push([
      '0201',
      'ASIGNACIÓN FAMILIAR (LEY N° 25129 - 10% RMV)',
      formatearImporteEstandar(boleta.asignacionFamiliar),
      '',
      ''
    ]);
  }
  if((boleta.horasExtrasSinDesglose || 0)>0) filasConceptos.push(['','HORAS EXTRAS (SIN DESGLOSE)',formatearImporteEstandar(boleta.horasExtrasSinDesglose || 0),'','']);
  if ((boleta.montoHorasExtras25 || 0) > 0) {
    filasConceptos.push([
      '0105',
      `TRABAJO EN SOBRETIEMPO (HORAS EXTRAS ${boleta.regimenLaboral === 'CONSTRUCCION' ? '60%' : '25%'} — ${boleta.horasExtras25} HRS)`,
      formatearImporteEstandar(boleta.montoHorasExtras25 || 0),
      '',
      ''
    ]);
  }
  if ((boleta.montoHorasExtras35 || 0) > 0) {
    filasConceptos.push([
      '0106',
      `TRABAJO EN SOBRETIEMPO (HORAS EXTRAS ${boleta.regimenLaboral === 'CONSTRUCCION' ? '100%' : '35%'} — ${boleta.horasExtras35} HRS)`,
      formatearImporteEstandar(boleta.montoHorasExtras35 || 0),
      '',
      ''
    ]);
  }
  const cc = boleta.detalleConstruccion;
  const bonosAdicionales = (boleta.bonificacionesGravadas || 0) - (cc ? cc.dominical + cc.buc + cc.vacaciones : 0);
  const otrosNoRemunerativos = (boleta.conceptosNoGravados || 0) - (cc ? cc.movilidad + cc.escolaridad + cc.cts + (cc.utilidades || 0) + cc.gratificacion + cc.bonificacionExtra : 0);
  if (bonosAdicionales > 0) {
    filasConceptos.push([
      '0306',
      'BONIFICACIONES REGULARES GRAVADAS',
      formatearImporteEstandar(bonosAdicionales),
      '',
      ''
    ]);
  }
  if (otrosNoRemunerativos > 0) {
    filasConceptos.push([
      '0909',
      'CONCEPTOS NO REMUNERATIVOS / MOVILIDAD SUPEDITADA',
      formatearImporteEstandar(otrosNoRemunerativos),
      '',
      ''
    ]);
  }

  if (cc) {
    const conceptos: Array<[string, string, number, 'INGRESO' | 'DESCUENTO' | 'APORTE']> = [
      ['0115', 'DOMINICAL Y FERIADOS', cc.dominical, 'INGRESO'], ['0311', 'BONIFICACIÓN UNIFICADA DE CONSTRUCCIÓN', cc.buc, 'INGRESO'],
      ['0211', 'ESCOLARIDAD ACREDITADA', cc.escolaridad, 'INGRESO'], ['0909', 'MOVILIDAD CONSTRUCCIÓN CIVIL', cc.movilidad, 'INGRESO'],
      ['0114', 'VACACIONES TRUNCAS', cc.vacaciones, 'INGRESO'], ['0904', 'COMPENSACIÓN POR TIEMPO DE SERVICIOS', cc.cts, 'INGRESO'],
      ['0910', 'ASIGNACIÓN SUSTITUTORIA DE UTILIDADES', cc.utilidades || 0, 'INGRESO'],
      ['0406', 'GRATIFICACIÓN PROPORCIONAL', cc.gratificacion, 'INGRESO'], ['0312', 'BONIFICACIÓN EXTRAORDINARIA', cc.bonificacionExtra, 'INGRESO'],
      ['0602', 'CONAFOVICER', cc.conafovicer, 'DESCUENTO'], ['0611', 'AFP COMPLEMENTARIO LEY 27252 - TRABAJADOR', cc.afpComplementarioTrabajador || 0, 'DESCUENTO'], ['0809', 'AFP COMPLEMENTARIO LEY 27252 - EMPLEADOR', cc.afpComplementarioEmpleador || 0, 'APORTE'], [String(cc.codigoSctrSalud || 806).padStart(4, '0'), 'SCTR SALUD', cc.sctrSalud, 'APORTE'],
      [String(cc.codigoSctrPension || 813).padStart(4, '0'), 'SCTR PENSIÓN', cc.sctrPension, 'APORTE'], ['', 'FONDO DE CAPACITACIÓN', cc.fondoCapacitacion, 'APORTE']
    ];
    for (const [codigo, nombre, valor, grupo] of conceptos) if (valor > 0) filasConceptos.push([codigo, nombre,
      grupo === 'INGRESO' ? formatearImporteEstandar(valor) : '', grupo === 'DESCUENTO' ? formatearImporteEstandar(valor) : '', grupo === 'APORTE' ? formatearImporteEstandar(valor) : '']);
  }
  // Descuentos del trabajador
  if (boleta.sistemaPensiones === 'ONP' && boleta.aporteObligatorioPension > 0) {
    filasConceptos.push([
      '0607',
      'SISTEMA NACIONAL DE PENSIONES - D.L. 19990 (ONP 13%)',
      '',
      formatearImporteEstandar(boleta.aporteObligatorioPension),
      ''
    ]);
  }
  if (boleta.sistemaPensiones === 'AFP') {
    if (boleta.aporteObligatorioPension > 0) {
      filasConceptos.push([
        '0608',
        `SPP - APORTE OBLIGATORIO AFP (10%) - ${boleta.afpAdministradora || ''}`,
        '',
        formatearImporteEstandar(boleta.aporteObligatorioPension),
        ''
      ]);
    }
    if (boleta.comisionAfp > 0) {
      filasConceptos.push([
        '0601',
        `SPP - COMISIÓN PORCENTUAL AFP (${boleta.afpTipoComision || 'FLUJO'})`,
        '',
        formatearImporteEstandar(boleta.comisionAfp),
        ''
      ]);
    }
    if (boleta.primaSeguroAfp > 0) {
      filasConceptos.push([
        '0606',
        'SPP - PRIMA DE SEGURO DE INVALIDEZ Y SOBREVIVENCIA AFP',
        '',
        formatearImporteEstandar(boleta.primaSeguroAfp),
        ''
      ]);
    }
  }
  if (boleta.retencionQuintaCategoria > 0) {
    filasConceptos.push([
      '0605',
      'RENTA DE QUINTA CATEGORÍA RETENCIONES (ART. 75° LIR)',
      '',
      formatearImporteEstandar(boleta.retencionQuintaCategoria),
      ''
    ]);
  }
  if ((boleta.descuentoFaltasTardanzas || 0) > 0) {
    filasConceptos.push([
      '0705',
      'INASISTENCIAS Y TARDANZAS DEDUCIBLES',
      '',
      formatearImporteEstandar(boleta.descuentoFaltasTardanzas || 0),
      ''
    ]);
  }
  if ((boleta.adelantosPrestamos || 0) > 0) {
    filasConceptos.push([
      '0701',
      'ADELANTOS DE REMUNERACIONES / PRÉSTAMOS AL PERSONAL',
      '',
      formatearImporteEstandar(boleta.adelantosPrestamos || 0),
      ''
    ]);
  }

  const descuentoAdicional = (boleta.otrosDescuentos || 0) - (boleta.adelantosPrestamos || 0) - (cc?.conafovicer || 0) - (cc?.afpComplementarioTrabajador || 0);
  if (descuentoAdicional >= 0.005) filasConceptos.push(['0706', 'OTROS DESCUENTOS', '', formatearImporteEstandar(descuentoAdicional), '']);

  // Aportes del empleador
  if (boleta.aporteEssalud > 0) {
    filasConceptos.push([
      '0804',
      'ESSALUD SEGURO REGULAR TRABAJADOR (9% EMPLEADOR)',
      '',
      '',
      formatearImporteEstandar(boleta.aporteEssalud)
    ]);
  }

  return filasConceptos;
}

function renderizarBoletaEnPagina(
  doc: jsPDF,
  empresa: { ruc: string; razonSocial: string; regimenTributario?: string },
  periodo: string,
  boleta: BoletaPagoPdfItem,
  offsetY: number = 10
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;

  const ancho = pageWidth - marginX * 2;
  doc.setTextColor(29,29,31);
  doc.setFont('helvetica','bold'); doc.setFontSize(10);
  const nombre = doc.splitTextToSize(empresa.razonSocial.toUpperCase(), ancho - 45);
  doc.text(nombre,marginX,offsetY);
  doc.setFont('helvetica','normal'); doc.setFontSize(8);
  const y = offsetY + nombre.length * 4;
  doc.text(`RUC ${empresa.ruc}`,marginX,y);
  doc.text(`PERÍODO: ${periodo.slice(5,7)}/${periodo.slice(0,4)}`,pageWidth-marginX,offsetY,{align:'right'});
  doc.text('MONEDA: SOLES (S/)',pageWidth-marginX,offsetY+5,{align:'right'});
  doc.setFont('helvetica','bold'); doc.setFontSize(9);
  doc.text('R08: TRABAJADOR - DATOS DE BOLETA DE PAGO',pageWidth/2,y+9,{align:'center'});
  doc.setFont('helvetica','normal'); doc.setFontSize(7);
  doc.text('PDT PLAME 0601 · Formato estándar ATLOB',pageWidth/2,y+13,{align:'center'});
  const pension = boleta.sistemaPensiones==='AFP' ? `AFP ${boleta.afpAdministradora || ''}` : 'ONP - D.L. 19990';
  const horasMinutos=(horas:number) => { const m=Math.round(horas*60); return [`${Math.floor(m/60)} h`,`${m%60} m`]; };
  const jornada=horasMinutos(boleta.horasOrdinarias),sobretiempo=horasMinutos((boleta.horasExtras25 || 0)+(boleta.horasExtras35 || 0));
  const jornadaDetalle=obtenerJornadaBoleta(boleta),motivos=jornadaDetalle.motivos;
  const documento=({'1':'DNI','01':'DNI','4':'CE','04':'CE','7':'PAS','07':'PAS'} as Record<string,string>)[boleta.tipoDocumento || ''] || 'DOC.';
  const cab = (text: string, span=1) => ({content:text,colSpan:span,styles:{fillColor:[244,244,245] as [number,number,number],fontStyle:'bold' as const}});
  const valor = (text: string, span=1) => ({content:text,colSpan:span});
  autoTable(doc,{
    startY:y+17,margin:{left:marginX,right:marginX},theme:'grid',
    styles:{fontSize:7,cellPadding:1.3,textColor:[29,29,31],lineColor:[190,190,193],lineWidth:0.15},
    columnStyles:Object.fromEntries(Array.from({length:8},(_,i)=>[i,{cellWidth:ancho/8}])),
    body:[
      [cab('DOCUMENTO DE IDENTIDAD',2),cab('APELLIDOS Y NOMBRES',4),cab('SITUACIÓN',2)],
      [valor(`${documento} ${boleta.trabajadorDocumento}`,2),valor(boleta.trabajadorNombre.toUpperCase(),4),valor(boleta.situacionLaboral || 'No consignada',2)],
      [cab('FECHA DE INGRESO',2),cab('TIPO / RÉGIMEN LABORAL',2),cab('RÉGIMEN PENSIONARIO',2),cab('CUSPP',2)],
      [valor(boleta.fechaIngreso || '-',2),valor(boleta.regimenLaboral || '-',2),valor(pension,2),valor(boleta.cuspp || '-',2)],
      [cab('DÍAS LAB.'),cab('DÍAS NO LAB.'),cab('DÍAS SUBS.'),cab('CONDICIÓN'),cab('JORNADA ORDINARIA\n(HRS / MIN)',2),cab('SOBRETIEMPO\n(HRS / MIN)',2)],
      [valor(String(boleta.diasTrabajados)),valor(jornadaDetalle.diasNoLaborados===null?'-':String(jornadaDetalle.diasNoLaborados)),valor(jornadaDetalle.diasSubsidiados===null?'-':String(jornadaDetalle.diasSubsidiados)),valor(boleta.domiciliado===undefined?'-':boleta.domiciliado?'Domiciliado':'No domiciliado'),valor(jornada[0]),valor(jornada[1]),valor(sobretiempo[0]),valor(sobretiempo[1])],
      [cab('MOTIVO DE SUSPENSIÓN DE LABORES (TIPO / MOTIVO / N.º DÍAS)',6),cab('OTROS EMPLEADORES 5TA',2)],
      [valor(motivos.join(' · ') || jornadaDetalle.sinMotivos,6),valor(boleta.otrosEmpleadoresQuinta===undefined?'-':boleta.otrosEmpleadoresQuinta?'Sí tiene':'No tiene',2)],
    ]
  });
  const yDatos = (doc as any).lastAutoTable.finalY;

  const filasConceptos=construirConceptosBoleta(boleta);
  const ingresos=filasConceptos.filter(f=>f[2]);
  const aportesTrabajador=filasConceptos.filter(f=>f[3] && ['0601','0606','0607','0608','0611'].includes(f[0]));
  const descuentos=filasConceptos.filter(f=>f[3] && !aportesTrabajador.includes(f));
  const empleador=filasConceptos.filter(f=>f[4]);
  const bloque=(texto:string)=>[{content:texto,colSpan:5,styles:{fontStyle:'bold' as const,fillColor:[244,244,245] as [number,number,number]}}];
  const estilos={font:'helvetica',fontSize:7,cellPadding:1.1,textColor:[29,29,31] as [number,number,number],lineColor:[190,190,193] as [number,number,number],lineWidth:0.12};
  autoTable(doc, {
    startY:yDatos+4,margin:{left:marginX,right:marginX,bottom:20},theme:'grid',styles:estilos,
    head:[['Código','Conceptos','Ingresos S/.','Descuentos S/.','Neto S/.']],
    headStyles:{fontStyle:'bold',fillColor:[29,29,31],textColor:[255,255,255]},
    body:[bloque('Ingresos'),...ingresos.map(f=>[f[0],f[1],f[2],'','']),
      bloque('Descuentos'),...descuentos.map(f=>[f[0],f[1],'',f[3],'']),
      bloque('Aportes del trabajador'),...aportesTrabajador.map(f=>[f[0],f[1],'',f[3],''])],
    foot:[['','NETO A PAGAR',formatearImporteEstandar(boleta.totalRemuneracion),formatearImporteEstandar(boleta.totalDescuentos),formatearImporteEstandar(boleta.netoPagar)]],
    footStyles:{fillColor:[244,244,245],textColor:[29,29,31],fontStyle:'bold'},showFoot:'lastPage',
    columnStyles:{0:{cellWidth:16,halign:'center'},1:{cellWidth:92},2:{cellWidth:26,halign:'right'},3:{cellWidth:26,halign:'right'},4:{cellWidth:26,halign:'right'}}
  });
  autoTable(doc,{
    startY:(doc as any).lastAutoTable.finalY+4,margin:{left:marginX,right:marginX,bottom:20},theme:'grid',styles:estilos,
    head:[['Código','Aportes del empleador','Importe S/.']],headStyles:{fillColor:[244,244,245],textColor:[29,29,31]},
    body:empleador.map(f=>[f[0],f[1],f[4]]),
    foot:[['','TOTAL APORTES DEL EMPLEADOR',formatearImporteEstandar(totalAportesBoleta(boleta))]],
    footStyles:{fillColor:[244,244,245],textColor:[29,29,31]},showFoot:'lastPage',
    columnStyles:{0:{cellWidth:16,halign:'center'},1:{cellWidth:144},2:{cellWidth:26,halign:'right'}}
  });
  let finalY = (doc as any).lastAutoTable.finalY;
  if(finalY+34>doc.internal.pageSize.getHeight()-12){doc.addPage();finalY=12;}

  // Líneas de firma Empleador / Trabajador
  const yFirma = finalY + 24;
  doc.setLineWidth(0.2);
  doc.line(marginX + 18, yFirma, marginX + 75, yFirma);
  doc.line(pageWidth - marginX - 75, yFirma, pageWidth - marginX - 18, yFirma);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text('FIRMA Y SELLO DEL EMPLEADOR', marginX + 46.5, yFirma + 4, { align: 'center' });
  doc.text('RECIBÍ CONFORME (FIRMA DEL TRABAJADOR)', pageWidth - marginX - 46.5, yFirma + 4, { align: 'center' });
  doc.text(`DNI: ${boleta.trabajadorDocumento}`, pageWidth - marginX - 46.5, yFirma + 8, { align: 'center' });
}

export function exportarBoletaPagoEstandarPdf(params: {
  empresa: { ruc: string; razonSocial: string; regimenTributario?: string };
  periodo: string;
  boleta: BoletaPagoPdfItem;
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderizarBoletaEnPagina(doc, params.empresa, params.periodo, params.boleta, 12);
  const nombreArchivo = `BOLETA_${params.empresa.ruc}_${params.periodo.replace('-', '')}_${params.boleta.trabajadorDocumento}.pdf`;
  doc.save(nombreArchivo);
}

export function exportarLoteBoletasPagoEstandarPdf(params: {
  empresa: { ruc: string; razonSocial: string; regimenTributario?: string };
  periodo: string;
  boletas: BoletaPagoPdfItem[];
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  params.boletas.forEach((b, idx) => {
    if (idx > 0) doc.addPage();
    renderizarBoletaEnPagina(doc, params.empresa, params.periodo, b, 12);
  });
  const nombreArchivo = `BOLETAS_PAGO_${params.empresa.ruc}_${params.periodo.replace('-', '')}_LOTE.pdf`;
  doc.save(nombreArchivo);
}

export function generarBoletaPagoPdfBuffer(params: {
  empresa: { ruc: string; razonSocial: string; regimenTributario?: string };
  periodo: string;
  boleta: BoletaPagoPdfItem;
}): Buffer {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderizarBoletaEnPagina(doc, params.empresa, params.periodo, params.boleta, 12);
  return Buffer.from(doc.output('arraybuffer'));
}

export function generarLoteBoletasPagoPdfBuffer(params: {
  empresa: { ruc: string; razonSocial: string; regimenTributario?: string };
  periodo: string;
  boletas: BoletaPagoPdfItem[];
}): Buffer {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  params.boletas.forEach((b, idx) => {
    if (idx > 0) doc.addPage();
    renderizarBoletaEnPagina(doc, params.empresa, params.periodo, b, 12);
  });
  return Buffer.from(doc.output('arraybuffer'));
}

/**
 * 7. LIQUIDACIÓN DE BENEFICIOS SOCIALES (LBS) EN FORMATO ESTÁNDAR ATLOB
 */
export function exportarLiquidacionBeneficiosEstandarPdf(params: {
  empresa: { ruc: string; razonSocial: string };
  liquidacion: {
    trabajadorNombre: string;
    trabajadorDocumento: string;
    regimenLaboral: string;
    fechaIngreso: string;
    fechaCese: string;
    motivoCese: string;
    sueldoBasico: number;
    asignacionFamiliar: number;
    remuneracionComputable: number;
    ctsTrunca: number;
    vacacionesTruncas: number;
    gratificacionTrunca: number;
    bonificacionExtraTrunca: number;
    remuneracionMensualPendiente: number;
    totalBrutoBeneficios: number;
    descuentoPensiones: number;
    descuentoQuinta: number;
    aporteEssalud: number;
    netoLiquidacion: number;
  };
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const liq = params.liquidacion;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(params.empresa.razonSocial.toUpperCase(), marginX, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`R.U.C.: ${params.empresa.ruc}`, marginX, 18);
  doc.text('Formato estándar Atlob (SOLES)', pageWidth - marginX, 14, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('LIQUIDACIÓN DE BENEFICIOS SOCIALES', pageWidth / 2, 24, { align: 'center' });
  doc.setLineWidth(0.3);
  doc.line(marginX, 27, pageWidth - marginX, 27);

  doc.setFontSize(8);
  doc.text(`TRABAJADOR: ${liq.trabajadorNombre.toUpperCase()}`, marginX, 33);
  doc.text(`DOC. IDENTIDAD: ${liq.trabajadorDocumento}`, pageWidth / 2 + 10, 33);
  doc.setFont('helvetica', 'normal');
  doc.text(`RÉGIMEN LABORAL: ${liq.regimenLaboral}`, marginX, 38);
  doc.text(`MOTIVO DE CESE: ${liq.motivoCese}`, pageWidth / 2 + 10, 38);
  doc.text(`FECHA DE INGRESO: ${liq.fechaIngreso}`, marginX, 43);
  doc.text(`FECHA DE CESE: ${liq.fechaCese}`, pageWidth / 2 + 10, 43);
  doc.text(`REMUNERACIÓN COMPUTABLE: S/ ${formatearImporteEstandar(liq.remuneracionComputable)}`, marginX, 48);

  autoTable(doc, {
    startY: 53,
    margin: { left: marginX, right: marginX },
    head: [['CONCEPTO DE LIQUIDACIÓN DE BENEFICIOS SOCIALES', 'BASE LEGAL', 'IMPORTE (S/)']],
    body: [
      ['1. Remuneración proporcional por días trabajados en el mes de cese', 'D.S. 003-97-TR', formatearImporteEstandar(liq.remuneracionMensualPendiente)],
      ['2. Compensación por Tiempo de Servicios — CTS Trunca', 'D.S. 001-97-TR', formatearImporteEstandar(liq.ctsTrunca)],
      ['3. Vacaciones Truncas / Pendientes de Goce', 'D. Leg. N° 713', formatearImporteEstandar(liq.vacacionesTruncas)],
      ['4. Gratificación Legal Trunca', 'Ley N° 27735', formatearImporteEstandar(liq.gratificacionTrunca)],
      ['5. Bonificación Extraordinaria Temporal (9% / 6.75%)', 'Ley N° 29351 / 30334', formatearImporteEstandar(liq.bonificacionExtraTrunca)],
      ['TOTAL INGRESOS Y BENEFICIOS BRUTOS', '', formatearImporteEstandar(liq.totalBrutoBeneficios)],
      ['(-) Retención Sistema de Pensiones (ONP / AFP sobre conceptos afectos)', 'D.L. 19990 / SPP', `- ${formatearImporteEstandar(liq.descuentoPensiones)}`],
      ['(-) Retención Impuesto a la Renta 5ta Categoría', 'Art. 75° LIR', `- ${formatearImporteEstandar(liq.descuentoQuinta)}`],
      ['(+) Aporte Empleador EsSalud (Informativo)', 'Ley N° 26790', formatearImporteEstandar(liq.aporteEssalud)]
    ],
    foot: [['NETO A PAGAR POR LIQUIDACIÓN DE BENEFICIOS SOCIALES', '', `S/ ${formatearImporteEstandar(liq.netoLiquidacion)}`]],
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, lineColor: [180, 180, 180], lineWidth: 0.1 },
    headStyles: { fontStyle: 'bold', fillColor: [235, 238, 242], textColor: [0, 0, 0], lineWidth: 0.25 },
    footStyles: { fontStyle: 'bold', fillColor: [235, 238, 242], textColor: [0, 0, 0], lineWidth: 0.25 },
    columnStyles: {
      0: { cellWidth: 112 },
      1: { cellWidth: 38, halign: 'center' },
      2: { cellWidth: 32, halign: 'right', fontStyle: 'bold' }
    }
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 25;
  doc.setLineWidth(0.2);
  doc.line(marginX + 15, finalY, marginX + 75, finalY);
  doc.line(pageWidth - marginX - 75, finalY, pageWidth - marginX - 15, finalY);
  doc.setFontSize(7.5);
  doc.text('FIRMA Y SELLO DEL EMPLEADOR', marginX + 45, finalY + 5, { align: 'center' });
  doc.text('CONSTANCIA DE RECEPCIÓN DEL TRABAJADOR', pageWidth - marginX - 45, finalY + 5, { align: 'center' });

  doc.save(`LIQUIDACION_BENEFICIOS_${params.empresa.ruc}_${liq.trabajadorDocumento}.pdf`);
}

/**
 * Definición estándar para ANÁLISIS DE CUENTAS POR ANEXO Y COMPROBANTE (Formatos 3.3 a 3.14)
 */
export function construirDefinicionAnalisisCuentasEstandar(
  empresa: EmpresaCliente,
  periodo: string,
  cuenta: string,
  movimientos: any[],
  totales: {
    saldoInicialPen: number;
    totalDebePen: number;
    totalHaberPen: number;
    saldoFinalPen: number;
  },
  opciones?: { mostrarFechaHora?: boolean }
): EstandarReportDefinition {
  // 10 columnas calibradas exactamente a A4 Horizontal (283 mm útiles, margen 7 mm)
  const columnas: ColumnaReporteEstandar[] = [
    { id: 'fecha', label: 'Fecha', align: 'center', cellWidthPdf: 17 },
    { id: 'voucher', label: 'N° Asiento', align: 'center', cellWidthPdf: 20 },
    { id: 'cuenta', label: 'Cuenta', align: 'center', cellWidthPdf: 16 },
    { id: 'anexo', label: 'RUC/DNI', align: 'center', cellWidthPdf: 23 },
    { id: 'razonSocial', label: 'Denominación del Anexo', align: 'left', cellWidthPdf: 57 },
    { id: 'docRef', label: 'Doc. Referencia', align: 'center', cellWidthPdf: 25 },
    { id: 'glosa', label: 'Glosa del Asiento', align: 'left', cellWidthPdf: 57 },
    { id: 'debe', label: 'Cargos S/', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 22 },
    { id: 'haber', label: 'Abonos S/', align: 'right', isNumeric: true, sumar: true, cellWidthPdf: 22 },
    { id: 'saldo', label: 'Saldo S/', align: 'right', isNumeric: true, cellWidthPdf: 24 }
  ];

  const filas = movimientos.map((m) => ({
    fecha: formatearFechaEstandar(m.fechaContable),
    voucher: m.voucherNumero,
    cuenta: m.codigoCuenta,
    anexo: m.anexoNumeroDoc || '-',
    razonSocial: m.anexoRazonSocial || '-',
    docRef: m.docNumero ? `${m.docTipo || '01'}-${m.docSerie || ''}-${m.docNumero}` : '-',
    glosa: m.glosaLinea || m.glosaAsiento || '-',
    debe: m.debePen,
    haber: m.haberPen,
    saldo: m.saldoPen
  }));

  const grupos: FilaGrupoReporteEstandar[] = [
    {
      grupoId: 'analisis_cuentas_general',
      tituloGrupo: `CUENTA ANALIZADA: ${cuenta || 'TODAS'}`,
      filas,
      totalesGrupo: {
        debe: totales.totalDebePen,
        haber: totales.totalHaberPen,
        saldo: totales.saldoFinalPen
      }
    }
  ];

  return {
    titulo: 'ANÁLISIS DE CUENTAS POR ANEXO Y COMPROBANTE DE REFERENCIA',
    orientacion: 'landscape',
    empresa: {
      razonSocial: empresa.razonSocial,
      ruc: empresa.ruc,
      direccion: (empresa as any).domicilioFiscal || (empresa as any).direccion || 'Av. Principal 123',
      periodo: `${periodo} — CUENTA: ${cuenta || 'TODAS'}`
    },
    moneda: 'SOLES',
    columnas,
    grupos,
    totalesGenerales: {
      debe: totales.totalDebePen,
      haber: totales.totalHaberPen,
      saldo: totales.saldoFinalPen
    },
    mostrarFechaHoraImpresion: opciones?.mostrarFechaHora ?? true
  };
}


