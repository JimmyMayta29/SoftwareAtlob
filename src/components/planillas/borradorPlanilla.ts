import Decimal from 'decimal.js';
import type { LineaPlanilla } from './columnasPlanilla';
type Borrador=LineaPlanilla & {_extraOtrosDesc?:number;_otrosGravados?:number};
const importe=(n:number)=>Number(new Decimal(n).toDecimalPlaces(2,Decimal.ROUND_HALF_UP).toString());
const positivo=(n:number|undefined)=>Math.max(0,n??0);
export function prepararBorradorPlanilla(l:LineaPlanilla):Borrador {
 const cc=l.detalleCalculo?.construccion;
 return recalcularBorradorPlanilla({...l,
  _otrosGravados:importe(positivo(l.otrosIngresos)-positivo(l.bonificacionesGravadas)),
  _extraOtrosDesc:importe(Math.max(0,l.otrosDescuentos-positivo(l.adelantosPrestamos)-(cc?.conafovicer || 0)-(cc?.afpComplementarioTrabajador || 0))),
 });
}
export function recalcularBorradorPlanilla(l:Borrador):Borrador {
 const m25=positivo(l.montoHorasExtras25 ?? (l.montoHorasExtras35===undefined?l.horasExtras:0));
 const m35=positivo(l.montoHorasExtras35);
 const he=importe(m25+m35),bonos=positivo(l.bonificacionesGravadas),otros=positivo(l._otrosGravados);
 const mensual=l.detalleCalculo?.mensual,cc=l.detalleCalculo?.construccion;
 const gravados=positivo(l.sueldoBasico)+positivo(l.asignacionFamiliar)+he+bonos+otros+(mensual?.totalRemunerativos || 0);
 const totalRemuneracion=importe(Math.max(0,gravados-positivo(l.descuentoFaltasTardanzas))+positivo(l.conceptosNoGravados)+(mensual?.totalSubsidios || 0));
 const otrosDescuentos=importe(positivo(l.adelantosPrestamos)+positivo(l._extraOtrosDesc)+(cc?.conafovicer || 0)+(cc?.afpComplementarioTrabajador || 0));
 const totalDescuentos=importe(positivo(l.aporteObligatorioPension)+positivo(l.comisionAfp)+positivo(l.primaSeguroAfp)+positivo(l.retencionQuinta)+otrosDescuentos);
 return {...l,montoHorasExtras25:m25,montoHorasExtras35:m35,horasExtras:he,bonificacionesGravadas:bonos,
  otrosIngresos:importe(bonos+otros),otrosDescuentos,totalRemuneracion,totalDescuentos,netoPagar:importe(totalRemuneracion-totalDescuentos)};
}
