import { Money } from '../utils/decimal';

export type CategoriaConstruccion = 'OPERARIO' | 'OFICIAL' | 'PEON';
export interface DatosConstruccion {
  categoria: CategoriaConstruccion;
  regimenGenericoAfp?: boolean;
  sctrSaludProveedor?: 'ESSALUD' | 'EPS';
  sctrPensionProveedor?: 'ONP' | 'SEGURO';
  hijosEscolaridad?: number;
  sctrSaludPct?: number;
  sctrPensionPct?: number;
}
export interface JornadaConstruccion {
  diasLaborados: number;
  diasDescanso?: number;
  diasFeriados?: number;
  horasExtras25?: number;
  horasExtras35?: number;
  pagarBeneficiosCc?: boolean;
}

// RM 197-2025-TR y tabla salarial 2026 de la federación firmante del convenio.
export const JORNALES_CONSTRUCCION_2026 = { OPERARIO: 89.30, OFICIAL: 69.75, PEON: 62.80 } as const;
const importe = (valor: number) => Money.toNumber(Money.round(Money.create(valor)));

export function calcularConstruccionCivil(mes: string, jornal: number, datos: DatosConstruccion, jornada: JornadaConstruccion, diasVinculo = 30, tasaBonificacionExtra = 0.09) {
  if (!/^2026-(0[1-9]|1[0-2])$/.test(mes)) throw new Error('CONVENIO_CC_NO_CONFIGURADO: El convenio disponible corresponde a 2026.');
  if (!datos?.categoria || !(datos.categoria in JORNALES_CONSTRUCCION_2026)) throw new Error('CATEGORIA_CC_REQUERIDA');
  if (!Number.isFinite(jornal) || jornal < JORNALES_CONSTRUCCION_2026[datos.categoria]) throw new Error('JORNAL_CC_INFERIOR_CONVENIO');
  for (const valor of [jornada.diasLaborados, jornada.diasDescanso ?? 0, jornada.diasFeriados ?? 0, jornada.horasExtras25 ?? 0, jornada.horasExtras35 ?? 0]) {
    if (!Number.isFinite(valor) || valor < 0) throw new Error('JORNADA_CC_INVALIDA');
  }
  for (const tasa of [datos.sctrSaludPct ?? 0, datos.sctrPensionPct ?? 0]) {
    if (!Number.isFinite(tasa) || tasa < 0 || tasa > 100) throw new Error('TASA_SCTR_INVALIDA');
  }
  const dias = jornada.diasLaborados;
  const feriados = jornada.diasFeriados ?? 0;
  const descansos = jornada.diasDescanso ?? Math.min(dias / 6, Math.max(0, diasVinculo - dias - feriados));
  if (dias + descansos + feriados > diasVinculo + 0.001) throw new Error('JORNADA_CC_EXCEDE_VINCULO');
  const basico = importe(jornal * dias);
  const dominical = importe(jornal * (descansos + feriados));
  const buc = importe(basico * (datos.categoria === 'OPERARIO' ? 0.32 : 0.30));
  const movilidad = importe(8.60 * dias);
  const he60 = importe(jornal / 8 * 1.60 * (jornada.horasExtras25 ?? 0));
  const he100 = importe(jornal / 8 * 2 * (jornada.horasExtras35 ?? 0));
  const escolaridad = importe(jornal * 30 / 12 * (datos.hijosEscolaridad || 0) * Math.min(30, dias + descansos + feriados) / 30);
  // Los beneficios se pagan solo cuando el usuario los incluye expresamente en el período.
  const vacaciones = jornada.pagarBeneficiosCc ? importe(basico * 0.10) : 0;
  const baseIndemnizacion = basico + jornal / 8 * ((jornada.horasExtras25 ?? 0) + (jornada.horasExtras35 ?? 0));
  const cts = jornada.pagarBeneficiosCc ? importe(baseIndemnizacion * 0.12) : 0;
  const utilidades = jornada.pagarBeneficiosCc ? importe(baseIndemnizacion * 0.03) : 0;
  const divisorGratificacion = Number(mes.slice(5)) <= 7 ? 210 : 150;
  const gratificacion = jornada.pagarBeneficiosCc ? importe(40 * jornal * (dias + descansos + feriados) / divisorGratificacion) : 0;
  const bonificacionExtra = importe(gratificacion * tasaBonificacionExtra);
  const conafovicer = importe((basico + dominical) * 0.02);
  const baseAportes = importe(basico + dominical + buc + he60 + he100 + vacaciones);
  const sctrSalud = importe(baseAportes * (datos.sctrSaludPct || 0) / 100);
  const sctrPension = importe(baseAportes * (datos.sctrPensionPct || 0) / 100);
  const fondoCapacitacion = importe(basico * 0.0045);
  return { basico, dominical, buc, movilidad, he60, he100, escolaridad, vacaciones, cts, utilidades, gratificacion, bonificacionExtra, conafovicer, baseAportes, sctrSalud, sctrPension, fondoCapacitacion, afpComplementarioTrabajador: 0, afpComplementarioEmpleador: 0, codigoSctrSalud: datos.sctrSaludProveedor === 'EPS' ? 810 : 806, codigoSctrPension: datos.sctrPensionProveedor === 'SEGURO' ? 814 : 813, diasDescanso: descansos, diasFeriados: feriados };
}
