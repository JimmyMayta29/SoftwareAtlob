import { Money } from '../utils/decimal';

export interface NovedadesMensualesAdicionales {
  diasVacaciones?: number;
  diasSubsidioEnfermedad?: number;
  diasSubsidioMaternidad?: number;
  comisiones?: number;
  comisionesEventuales?: number;
  montoFeriadosTrabajados?: number;
  remuneracionVacacional?: number;
  subsidioEnfermedad?: number;
  subsidioMaternidad?: number;
  horasOrdinarias?: number;
}
export interface ContextoDesgloseMensual {
  regimenLaboral: string;
  mes: string;
  sueldoPeriodo: number;
  diasBase: number;
  diasCalendarioVinculo: number;
  diasFaltas: number;
  diasSuspensionPerfecta: number;
}
const dias = ['diasVacaciones','diasSubsidioEnfermedad','diasSubsidioMaternidad'] as const;
const importes = ['comisiones','comisionesEventuales','montoFeriadosTrabajados','remuneracionVacacional','subsidioEnfermedad','subsidioMaternidad'] as const;
function invalida(campo: string): never { throw new Error(`NOVEDAD_MENSUAL_INVALIDA: Revise ${campo}.`); }

export function normalizarNovedadesMensuales(entrada: NovedadesMensualesAdicionales, contexto: ContextoDesgloseMensual): NovedadesMensualesAdicionales {
  const salida: NovedadesMensualesAdicionales = {};
  for (const campo of [...dias,...importes,'horasOrdinarias'] as const) {
    const valor = entrada[campo];
    if (valor === undefined) continue;
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) invalida(campo);
    if ((dias as readonly string[]).includes(campo) && !Number.isInteger(valor)) invalida(campo);
    salida[campo] = (importes as readonly string[]).includes(campo) ? Money.toNumber(valor) : valor;
  }
  if (contexto.regimenLaboral === 'CONSTRUCCION' && Object.values(salida).some(v => v > 0)) {
    throw new Error('NOVEDAD_MENSUAL_NO_COMPATIBLE: Construcción conserva su jornada y sus beneficios propios.');
  }
  const noOrdinarios = dias.reduce((s,c) => s + (salida[c] || 0),0);
  if (noOrdinarios + contexto.diasFaltas + contexto.diasSuspensionPerfecta > contexto.diasCalendarioVinculo) invalida('días del período');
  for (const [cantidad,importe] of [['diasVacaciones','remuneracionVacacional'],['diasSubsidioEnfermedad','subsidioEnfermedad'],['diasSubsidioMaternidad','subsidioMaternidad']] as const) {
    if ((salida[cantidad] || 0) > 0 && salida[importe] === undefined) invalida(`importe de ${cantidad}`);
    if (!(salida[cantidad] || 0) && (salida[importe] || 0) > 0) invalida(`días de ${importe}`);
  }
  if ((salida.horasOrdinarias || 0) > 360) invalida('horas ordinarias');
  return salida;
}

export function calcularDesgloseMensual(contexto: ContextoDesgloseMensual, novedad: NovedadesMensualesAdicionales) {
  const nov = normalizarNovedadesMensuales(novedad,contexto);
  const [diasVacaciones,diasSubsidioEnfermedad,diasSubsidioMaternidad] = dias.map(c => nov[c] || 0);
  const noOrdinarios = diasVacaciones + diasSubsidioEnfermedad + diasSubsidioMaternidad;
  const sinJornada = noOrdinarios + contexto.diasFaltas + contexto.diasSuspensionPerfecta >= contexto.diasCalendarioVinculo;
  const diasOrdinarios = sinJornada ? 0 : Math.max(0, contexto.diasBase - noOrdinarios - contexto.diasFaltas - contexto.diasSuspensionPerfecta);
  if(diasOrdinarios===0&&(nov.horasOrdinarias || 0)>0) throw new Error('NOVEDAD_MENSUAL_INVALIDA: No puede informar horas ordinarias sin días ordinarios.');
  const reduccion = contexto.diasBase > 0 ? Money.create(contexto.sueldoPeriodo).times(noOrdinarios).dividedBy(contexto.diasBase) : Money.create(0);
  const ordinario = sinJornada && contexto.diasBase > 0
    ? Money.create(contexto.sueldoPeriodo).times(contexto.diasFaltas + contexto.diasSuspensionPerfecta).dividedBy(contexto.diasBase)
    : Money.create(contexto.sueldoPeriodo).minus(reduccion);
  const basicoOrdinario = noOrdinarios >= contexto.diasCalendarioVinculo || ordinario.isNegative() ? 0 : Money.toNumber(ordinario);
  const comisiones=nov.comisiones || 0, comisionesEventuales=nov.comisionesEventuales || 0, montoFeriadosTrabajados=nov.montoFeriadosTrabajados || 0;
  const remuneracionVacacional=nov.remuneracionVacacional || 0, subsidioEnfermedad=nov.subsidioEnfermedad || 0, subsidioMaternidad=nov.subsidioMaternidad || 0;
  return {
    version: 1 as const, diasBase:contexto.diasBase, diasCalendario:contexto.diasCalendarioVinculo,
    diasVacaciones,diasSubsidioEnfermedad,diasSubsidioMaternidad,diasOrdinarios,
    horasOrdinarias:nov.horasOrdinarias ?? diasOrdinarios * 8,basicoOrdinario,
    comisiones,comisionesEventuales,montoFeriadosTrabajados,remuneracionVacacional,subsidioEnfermedad,subsidioMaternidad,
    totalRemunerativos:Money.toNumber(Money.create(comisiones).plus(comisionesEventuales).plus(montoFeriadosTrabajados).plus(remuneracionVacacional)),
    totalSubsidios:Money.toNumber(Money.add(subsidioEnfermedad,subsidioMaternidad)),
  };
}
export type DesgloseMensual = ReturnType<typeof calcularDesgloseMensual> & {descuentoJornadaDesglosado?:number;descuentoInasistencias?:number;descuentoTardanzas?:number};

export function diasCalendarioDeVinculo(mes: string, ingreso: string, cese?: string): number {
  const [anio,numeroMes]=mes.split('-').map(Number);
  const ultimo=new Date(Date.UTC(anio,numeroMes,0)).getUTCDate();
  const inicio=ingreso.startsWith(mes) ? Number(ingreso.slice(8,10)) : 1;
  const fin=cese?.startsWith(mes) ? Number(cese.slice(8,10)) : ultimo;
  return Math.max(0,Math.min(ultimo,fin)-Math.max(1,inicio)+1);
}
