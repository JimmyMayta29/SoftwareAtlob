import originales from './tablasSunat.json';

export type FuenteSunat = 'PLE' | 'RS234';
type TablaOrigen = {
  titulo: string;
  hoja: string;
  grupos: string[];
  notas: string[];
  columnas: string[];
  filas: (string | number)[][];
};
type Anexo = { archivo: string; sha256: string; tablas: Record<number, TablaOrigen> };
export const anexos: Record<FuenteSunat, Anexo> = originales;
export type OpcionSunat = {
  codigo: string;
  descripcion: string;
  fila: number;
  grupo: string;
  detalle: string;
};

const cache = new Map<string, OpcionSunat[]>();
const indices = new Map<string, Set<string>>();
export function tablaSunat(numero: number, fuente: FuenteSunat = 'PLE'): readonly OpcionSunat[] {
  const clave = fuente + '/' + numero;
  const previas = cache.get(clave);
  if (previas) return previas;
  const tabla = anexos[fuente].tablas[numero];
  if (!tabla) throw new Error(`Tabla ${numero} no encontrada en ${fuente}.`);
  const filas = tabla.filas.map(([codigo, descripcion, fila, grupo, ...extras]) => ({
    codigo: String(codigo),
    descripcion: String(descripcion),
    fila: Number(fila),
    grupo: tabla.grupos[Number(grupo)],
    detalle: extras
      .map((v, i) => (v ? [tabla.columnas[i], v].filter(Boolean).join(' · ') : ''))
      .filter(Boolean)
      .join(' · '),
  }));
  cache.set(clave, filas);
  return filas;
}

export function codigoSunatValido(numero: number, codigo: string, fuente: FuenteSunat = 'PLE') {
  const clave = fuente + '/' + numero;
  if (!indices.has(clave)) indices.set(clave, new Set(tablaSunat(numero, fuente).map((t) => t.codigo)));
  return indices.get(clave)!.has(codigo);
}

export const validarArticuloSunat = (unidad: string, existencia: string) => {
  if (!codigoSunatValido(6, unidad)) throw new Error('Unidad de medida inválida para la tabla 6 del PLE.');
  if (!codigoSunatValido(5, existencia)) throw new Error('Tipo de existencia inválido para la tabla 5 del PLE.');
};

// Solo para mostrar y buscar. La transcripción JSON conserva el texto original del XLS.
const paisesLegibles: Record<string, string> = {
  '9028': 'ASCENSIÓN',
  '9147': 'CAMPIONE D’ITALIA',
  '9245': 'ESPAÑA',
};
export function textoTabla(numero: number, fila: OpcionSunat) {
  return numero === 35 ? (paisesLegibles[fila.codigo] ?? fila.descripcion) : fila.descripcion;
}

export const comprobantesNoDomiciliados = ['00', '91', '97', '98'];
export const documentosCreditoNoDomiciliados = ['00', '46', '50', '51', '52', '53'];
export const camposNoDomiciliados = {
  paisResidencia: 35,
  paisBeneficiario: 35,
  vinculoContribuyente: 27,
  tipoRenta: 31,
  convenioDobleImposicion: 25,
  exoneracionAplicada: 33,
  modalidadServicio: 32,
  moneda: 4,
};

export function validarCodigosNoDomiciliados(
  d: Partial<
    Record<
      keyof typeof camposNoDomiciliados | 'tipoComprobante' | 'tipoDocSustentaCredito' | 'serieDocSustentaCredito',
      string
    >
  >,
) {
  if (d.tipoComprobante && !comprobantesNoDomiciliados.includes(d.tipoComprobante))
    throw new Error('Tipo de comprobante no admitido para no domiciliados.');
  if (d.tipoDocSustentaCredito && !documentosCreditoNoDomiciliados.includes(d.tipoDocSustentaCredito))
    throw new Error('Documento de sustento del crédito inválido.');
  if (
    ['50', '52'].includes(d.tipoDocSustentaCredito || '') &&
    !codigoSunatValido(11, d.serieDocSustentaCredito || '')
  )
    throw new Error('Indique una aduana de la tabla 11.');
  for (const [campo, numero] of Object.entries(camposNoDomiciliados)) {
    const valor = d[campo as keyof typeof camposNoDomiciliados];
    if (valor && !codigoSunatValido(numero, valor))
      throw new Error(`Código no incluido en la tabla ${numero} · ${anexos.PLE.tablas[numero].titulo}.`);
  }
}

export function normalizarBusqueda(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

const nombresBancos = new Map(tablaSunat(3).map((f) => [normalizarBusqueda(f.descripcion), f.codigo]));
const nombresMedios = new Map(tablaSunat(1).map((f) => [normalizarBusqueda(f.descripcion), f.codigo]));

export function entidadFinancieraPle(valor?: string | null): string {
  const nombre = normalizarBusqueda(valor || '');
  if (codigoSunatValido(3, nombre)) return nombre;
  const exacto = nombresBancos.get(nombre);
  if (exacto) return exacto;
  // Solo los alias históricos conocidos. No confundir dos entidades de nombre parecido.
  if (/BCP|CREDITO DEL PERU|^CREDITO$/.test(nombre)) return '02';
  if (/INTERBANK|INTERNACIONAL DEL PERU/.test(nombre)) return '03';
  if (/CITIBANK|^CITI$/.test(nombre)) return '07';
  if (/SCOTIA/.test(nombre)) return '09';
  if (/BBVA|CONTINENTAL/.test(nombre)) return '11';
  if (/BANCO DE LA NACION|^NACION$|^BN$|DETRACC/.test(nombre)) return '18';
  if (/PICHINCHA|FINANCIERO DEL PERU/.test(nombre)) return '35';
  if (/BANBIF|INTERAMERICANO DE FINANZAS/.test(nombre)) return '38';
  if (/MI ?BANCO/.test(nombre)) return '49';
  return '99';
}

export function medioPagoPle(valor?: string | null): string {
  const nombre = normalizarBusqueda(valor || '');
  if (codigoSunatValido(1, nombre)) return nombre;
  const exacto = nombresMedios.get(nombre);
  if (exacto) return exacto;
  if (nombre.includes('DEPOSITO')) return '001';
  if (nombre.includes('GIRO')) return '002';
  if (nombre.includes('TRANSFER')) return '003';
  if (nombre.includes('ORDEN DE PAGO')) return '004';
  if (nombre.includes('DEBITO')) return '005';
  if (nombre.includes('CREDITO') || nombre.includes('TARJETA')) return '006';
  if (nombre.includes('CHEQUE')) return '007';
  if (nombre.includes('EFECTIVO') || nombre.includes('CAJA')) return '008';
  return '999';
}
