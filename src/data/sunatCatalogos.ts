import { tablaSunat } from '../../shared/catalogoSunat';

/**
 * Atlob Consultores ERP — Catálogos Normativos SUNAT PLE 5.x / PCGE 2019
 * Fuentes normativas oficiales:
 * - R.S. N° 286-2009/SUNAT y modificatorias (PLE Anexo 3: Tablas 2, 4 y 10)
 * - R.S. N° 112-2021/SUNAT y modif. R.S. N° 000190-2022/SUNAT (SIRE RCE / RVIE)
 * - Resolución CNC N° 002-2019-EF/30 (PCGE 2019 Modificado)
 */

export interface CatalogoItem {
  codigo: string;
  descripcion: string;
  abreviatura?: string;
  estado?: 'CONFIRMADO' | 'PENDIENTE_VALIDAR';
  observacion?: string;
}

/**
 * TABLA 2: Tipo de Documento de Identidad (Anexo 3 PLE 5.x)
 */
export const TABLA_2_TIPO_DOC_IDENTIDAD: CatalogoItem[] = [
  { codigo: '0', descripcion: 'OTROS TIPOS DE DOCUMENTOS', abreviatura: 'S/D', estado: 'CONFIRMADO' },
  { codigo: '1', descripcion: 'DOCUMENTO NACIONAL DE IDENTIDAD (DNI)', abreviatura: 'DNI', estado: 'CONFIRMADO' },
  { codigo: '4', descripcion: 'CARNET DE EXTRANJERÍA', abreviatura: 'C/E', estado: 'CONFIRMADO' },
  { codigo: '6', descripcion: 'REGISTRO ÚNICO DE CONTRIBUYENTES (RUC)', abreviatura: 'RUC', estado: 'CONFIRMADO' },
  { codigo: '7', descripcion: 'PASAPORTE', abreviatura: 'PAS', estado: 'CONFIRMADO' },
  { codigo: 'A', descripcion: 'CÉDULA DIPLOMÁTICA DE IDENTIDAD', abreviatura: 'CDI', estado: 'CONFIRMADO' },
  { codigo: 'B', descripcion: 'DOCUMENTO IDENTIDAD PAÍS RESIDENCIA-NO.D', abreviatura: 'EXT', estado: 'CONFIRMADO' },
  { codigo: 'C', descripcion: 'TAX IDENTIFICATION NUMBER (TIN - PERSONA NATURAL)', abreviatura: 'TIN', estado: 'CONFIRMADO' },
  { codigo: 'D', descripcion: 'IDENTIFICATION NUMBER (IN - PERSONA JURÍDICA)', abreviatura: 'IN', estado: 'CONFIRMADO' },
  { codigo: 'E', descripcion: 'TAM - TARJETA ANDINA DE MIGRACIÓN', abreviatura: 'TAM', estado: 'PENDIENTE_VALIDAR', observacion: 'Uso facultativo en regímenes de frontera' },
];

/**
 * TABLA 4: Tipo de Moneda (ISO 4217 / Anexo 3 PLE)
 */
export const TABLA_4_TIPO_MONEDA: CatalogoItem[] = tablaSunat(4).map(({codigo, descripcion}) => ({
  codigo, descripcion, abreviatura: codigo, estado: 'CONFIRMADO'
}));

/**
 * TABLA 10: Tipo de Comprobante de Pago o Documento (Anexo 3 PLE 5.x)
 */
const abreviaturas: Record<string, string> = {'00': 'OTROS', '01': 'FAC', '02': 'RxH', '03': 'BOL', '04': 'LIQ', '07': 'NC', '08': 'ND', '09': 'GRR', '12': 'TKT', '13': 'DOC_BCO', '14': 'REC_SERV', '18': 'DOC_AUT', '20': 'RET', '22': 'NOHAB', '31': 'GRT', '40': 'PERC', '50': 'DUA', '52': 'DSI', '91': 'NO_DOM', '97': 'NC_NDOM', '98': 'ND_NDOM'};

export const TABLA_10_TIPO_COMPROBANTE: CatalogoItem[] = [
  ...tablaSunat(10).map(({ codigo, descripcion }) => ({
    codigo, descripcion, abreviatura: abreviaturas[codigo], estado: 'CONFIRMADO' as const
  })),
  { codigo: '64', descripcion: 'SERVICIOS ADICIONALES AL TRANSPORTE AÉREO REGULAR', estado: 'CONFIRMADO' as const, observacion: 'RVIE' },
  { codigo: '99', descripcion: 'DOCUMENTO INTERNO / PLANILLA O VOUCHER', abreviatura: 'DOC_INT', estado: 'PENDIENTE_VALIDAR' as const, observacion: 'Auxiliar interno. No corresponde a la tabla 10 del PLE.' },
].sort((a,b)=>a.codigo.localeCompare(b.codigo));

/**
 * TABLA 8: Catálogo de Libros y Registros Electrónicos PLE (Anexo 2 PLE 5.x)
 */
export const TABLA_8_LIBROS_PLE: CatalogoItem[] = [
  { codigo: '010100', descripcion: 'LIBRO CAJA Y BANCOS - DETALLE DE LOS MOVIMIENTOS DEL EFECTIVO (1.1)', estado: 'CONFIRMADO' },
  { codigo: '010200', descripcion: 'LIBRO CAJA Y BANCOS - DETALLE DE LOS MOVIMIENTOS DE LA CUENTA CORRIENTE (1.2)', estado: 'CONFIRMADO' },
  { codigo: '030100', descripcion: 'LIBRO DE INVENTARIOS Y BALANCES - BALANCE GENERAL (3.1)', estado: 'CONFIRMADO' },
  { codigo: '030200', descripcion: 'LIBRO DE INVENTARIOS Y BALANCES - DETALLE DEL SALDO DE LA CUENTA 10 (3.2)', estado: 'CONFIRMADO' },
  { codigo: '031800', descripcion: 'LIBRO DE INVENTARIOS Y BALANCES - ESTADO DE FLUJOS DE EFECTIVO (3.18)', estado: 'CONFIRMADO' },
  { codigo: '032000', descripcion: 'LIBRO DE INVENTARIOS Y BALANCES - ESTADO DE RESULTADOS (3.20)', estado: 'CONFIRMADO' },
  { codigo: '050100', descripcion: 'LIBRO DIARIO (5.1)', estado: 'CONFIRMADO' },
  { codigo: '050400', descripcion: 'DETALLE DEL PLAN CONTABLE UTILIZADO DEL DIARIO SIMPLIFICADO (5.4)', estado: 'CONFIRMADO' },
  { codigo: '050200', descripcion: 'LIBRO DIARIO DE FORMATO SIMPLIFICADO (5.2)', estado: 'CONFIRMADO' },
  { codigo: '060100', descripcion: 'LIBRO MAYOR (6.1)', estado: 'CONFIRMADO' },
  { codigo: '080100', descripcion: 'REGISTRO DE COMPRAS (8.1)', estado: 'CONFIRMADO' },
  { codigo: '080200', descripcion: 'REGISTRO DE COMPRAS - INFORMACIÓN PARA SUJETOS NO DOMICILIADOS (8.2)', estado: 'CONFIRMADO' },
  { codigo: '140100', descripcion: 'REGISTRO DE VENTAS E INGRESOS (14.1)', estado: 'CONFIRMADO' },
];

/**
 * Indicador de Estado de la Operación en PLE 5.x
 */
export const ESTADOS_OPERACION_PLE: CatalogoItem[] = [
  { codigo: '1', descripcion: 'Operación anotada en el período correspondiente', estado: 'CONFIRMADO' },
  { codigo: '8', descripcion: 'Operación omitida en un período anterior y regularizada en el actual', estado: 'CONFIRMADO' },
  { codigo: '9', descripcion: 'Ajuste o rectificación de operación anotada en período anterior', estado: 'CONFIRMADO' },
];

/**
 * Subdiarios estándar del sistema contable (Códigos '00' a '09')
 */
export const SUBDIARIOS_SISTEMA = [
  { codigo: '00', descripcion: '00 - Apertura e Inventario Inicial' },
  { codigo: '01', descripcion: '01 - Registro de Compras' },
  { codigo: '02', descripcion: '02 - Registro de Ventas' },
  { codigo: '03', descripcion: '03 - Planilla de Remuneraciones' },
  { codigo: '04', descripcion: '04 - Caja y Bancos' },
  { codigo: '05', descripcion: '05 - Diario General' },
  { codigo: '06', descripcion: '06 - Recibos por Honorarios' },
  { codigo: '07', descripcion: '07 - Provisiones del Ejercicio' },
  { codigo: '08', descripcion: '08 - Ajustes y Cierre' },
  { codigo: '09', descripcion: '09 - Cierre del Ejercicio' }
];

export const SUBDIARIOS_NORMATIVOS: CatalogoItem[] = [
  { codigo: '00', descripcion: '00 - Apertura e Inventario Inicial', abreviatura: 'APE', estado: 'CONFIRMADO' },
  { codigo: '01', descripcion: '01 - Registro de Compras (RCE / PLE 8.1)', abreviatura: 'CMP', estado: 'CONFIRMADO' },
  { codigo: '02', descripcion: '02 - Registro de Ventas (RVIE / PLE 14.1)', abreviatura: 'VNT', estado: 'CONFIRMADO' },
  { codigo: '03', descripcion: '03 - Ingreso de Caja / Cobranzas', abreviatura: 'CJ_ING', estado: 'CONFIRMADO' },
  { codigo: '04', descripcion: '04 - Egreso de Caja / Pagos Efectivo', abreviatura: 'CJ_EGR', estado: 'CONFIRMADO' },
  { codigo: '05', descripcion: '05 - Movimientos de Bancos y Cuentas Corrientes', abreviatura: 'BCO', estado: 'CONFIRMADO' },
  { codigo: '06', descripcion: '06 - Recibos por Honorarios (4ta Categoría)', abreviatura: 'RxH', estado: 'CONFIRMADO' },
  { codigo: '07', descripcion: '07 - Planilla de Remuneraciones y Beneficios', abreviatura: 'PLA', estado: 'CONFIRMADO' },
  { codigo: '08', descripcion: '08 - Destino y Transferencia Automática (Clase 9 / 79 / 20 / 61)', abreviatura: 'DST', estado: 'CONFIRMADO' },
  { codigo: '09', descripcion: '09 - Ajuste por Diferencia de Cambio y Cierre', abreviatura: 'CIE', estado: 'CONFIRMADO' },
];

/**
 * Lista consolidada de códigos con advertencia normativa "Pendiente de validar"
 */
export const CODIGOS_PENDIENTES_DE_VALIDAR = [
  { catalogo: 'Tabla 2 PLE', codigo: 'E', descripcion: 'TAM - Tarjeta Andina de Migración', motivo: 'Uso facultativo en regímenes especiales fronterizos; requiere resolución específica para PLE 5.x general.' },
  { catalogo: 'Tabla 10 PLE', codigo: '99', descripcion: 'Documento interno de planilla o voucher contable', motivo: 'Código de uso práctico interno del sistema contable; no admitido en compras ni ventas PLE.' },
  { catalogo: 'Libro PLE 6.1', codigo: '060100 (Variante 16 vs 21 campos)', descripcion: 'Estructura de campos de Libro Mayor 6.1', motivo: 'La especificación base del validador PLE 5.2 admite 16 campos consolidados (validado en archivoValidadorService.ts) y variante extendida de 21 campos para enlace con comprobante.' }
];

export function buscarTipoComprobanteSunat(codigo: string): CatalogoItem | undefined {
  if (codigo === 'R01') return TABLA_10_TIPO_COMPROBANTE.find(c => c.codigo === '02');
  return TABLA_10_TIPO_COMPROBANTE.find(c => c.codigo === codigo);
}

export function buscarTipoDocIdentidadSunat(codigo: string): CatalogoItem | undefined {
  return TABLA_2_TIPO_DOC_IDENTIDAD.find(c => c.codigo === codigo);
}
