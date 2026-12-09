import type { DetalleInput } from './asientoService';

export type DetalleDiarioExterno = Omit<DetalleInput, 'cuentaId'> & { cuentaCodigo: string };
export interface AsientoDiarioExterno {
  cuo: string;
  fecha: string;
  glosa: string;
  moneda: 'PEN' | 'USD';
  tipoCambio: number;
  subdiarioOrigen?: string;
  estadoOrigen?: string;
  detalles: DetalleDiarioExterno[];
}

export function importeEnCentimos(valor: string): bigint {
  const partes = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(valor);
  if (!partes) throw new Error('Importe inválido en el archivo de origen.');
  return BigInt(partes[1]) * 100n + BigInt((partes[2] ?? '').padEnd(2, '0'));
}

export function formatoCentimos(centimos: bigint) {
  return `${centimos / 100n}.${(centimos % 100n).toString().padStart(2, '0')}`;
}

export function fechaDiario(valor: string) {
  const peruana = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  const iso = peruana ? `${peruana[3]}-${peruana[2]}-${peruana[1]}` : valor;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error('Fecha inválida.');
  const fecha = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(fecha.valueOf()) || fecha.toISOString().slice(0, 10) !== iso) throw new Error('Fecha inválida.');
  return iso;
}

export function leerDiario51(nombre: string, texto: string, ruc: string) {
  if (!/\.txt$/i.test(nombre)) throw new Error('Seleccione un TXT del Libro Diario 5.1.');
  const oficial = /^LE(\d{11})(\d{8})(\d{6})\d+\.txt$/i.exec(nombre);
  if (/^LE\d/i.test(nombre) && oficial?.[3] !== '050100') throw new Error('El nombre del archivo debe corresponder al Libro Diario 5.1.');
  if (oficial && oficial[1] !== ruc) throw new Error('El RUC del archivo difiere del de la empresa.');

  const filas = texto.replace(/^\uFEFF/, '').split(/\r?\n/);
  const asientos = new Map<string, AsientoDiarioExterno & { secuencias: Set<string>; debe: bigint; haber: bigint }>();
  let periodo = '';
  let totalDebe = 0n;
  let totalHaber = 0n;
  if (filas.length > 16001) throw new Error('El TXT supera el máximo de 16.000 líneas.');
  for (const [i, fila] of filas.entries()) {
    if (!fila.trim()) continue;
    try {
      const campos = (fila.endsWith('|') ? fila.slice(0, -1) : fila).split('|').map(campo => campo.trim());
      if (campos.length !== 21 || campos.some(campo => /[\u0000-\u001f]/.test(campo))) throw new Error('Se esperaban 21 columnas de texto.');
      const [mes, cuo, secuencia, cuentaCodigo, unidadOperacion, centroCostoCodigo, moneda,
        anexoTipoDoc, anexoNumero, docTipo, docSerie, docNumero, fecha, vencimiento, emision,
        glosa, glosaLinea, debeTexto, haberTexto, referencia, estado] = campos;
      if (!/^\d{4}(?:0[1-9]|1[0-2])00$/.test(mes) || (oficial && oficial[2] !== mes)) throw new Error('Período inválido.');
      const mesFila = `${mes.slice(0, 4)}-${mes.slice(4, 6)}`;
      if (periodo && periodo !== mesFila) throw new Error('Use un archivo por período.');
      periodo = mesFila;
      if (estado !== '1') throw new Error('Estado de anotación incompleto o de rectificación.');
      if (moneda !== 'PEN') throw new Error('Esta importación TXT admite movimientos en soles.');
      if (!/^M[A-Z0-9]{1,9}$/i.test(secuencia)) throw new Error('El correlativo debe identificar un movimiento del mes.');
      if (!cuo || cuo.length > 40 || !cuentaCodigo || cuentaCodigo.length > 10 || referencia) {
        throw new Error('CUO, cuenta o referencia del libro fuera del alcance del formato de importación.');
      }
      if (unidadOperacion.length > 20 || centroCostoCodigo.length > 20 || anexoTipoDoc.length > 1 || anexoNumero.length > 20 ||
        (docTipo && !/^[A-Z0-9]{2}$/i.test(docTipo)) || docSerie.length > 10 || docNumero.length > 20 || glosa.length > 255 || glosaLinea.length > 200) {
        throw new Error('Un campo supera la longitud admitida por el ERP.');
      }
      const fechaContable = fechaDiario(fecha);
      if (!fechaContable.startsWith(periodo)) throw new Error('La fecha contable debe estar en el período del archivo.');
      const debe = importeEnCentimos(debeTexto || '0');
      const haber = importeEnCentimos(haberTexto || '0');
      if (debe && haber) throw new Error('Una línea tiene importe en ambos lados.');
      let asiento = asientos.get(cuo);
      if (!asiento) {
        asiento = { cuo, fecha: fechaContable, glosa, moneda, tipoCambio: 1, detalles: [], secuencias: new Set(), debe: 0n, haber: 0n };
        asientos.set(cuo, asiento);
      }
      if (asiento.fecha !== fechaContable || asiento.glosa !== glosa) throw new Error('El CUO tiene datos de cabecera distintos.');
      if (asiento.secuencias.has(secuencia)) throw new Error('El correlativo está repetido para el CUO.');
      asiento.secuencias.add(secuencia);
      asiento.debe += debe;
      asiento.haber += haber;
      totalDebe += debe;
      totalHaber += haber;
      asiento.detalles.push({ linea: asiento.detalles.length + 1, cuentaCodigo, unidadOperacion, centroCostoCodigo, anexoTipoDoc, anexoNumero,
        docTipo, docSerie, docNumero, fechaEmision: emision ? fechaDiario(emision) : null,
        fechaVencimiento: vencimiento ? fechaDiario(vencimiento) : null, glosaLinea, correlativoPle: secuencia,
        debe: Number(debe) / 100, haber: Number(haber) / 100 });
    } catch (error) {
      throw new Error(`Línea ${i + 1}. ${(error as Error).message}`);
    }
  }
  if (!asientos.size) throw new Error('El archivo está vacío.');
  const resultado = Array.from(asientos.values(), ({ debe, haber, secuencias, ...asiento }) => {
    if (!debe || debe !== haber) throw new Error(`Asiento ${asiento.cuo} descuadrado o sin importe.`);
    return asiento;
  });
  return { periodo, asientos: resultado, totalDebe: formatoCentimos(totalDebe), totalHaber: formatoCentimos(totalHaber) };
}
