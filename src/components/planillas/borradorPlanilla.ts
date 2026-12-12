import Decimal from 'decimal.js';
import type { LineaPlanilla } from './columnasPlanilla';
type Borrador=LineaPlanilla & {_extraOtrosDesc?:number;_otrosGravados?:number;_horasExtrasSinDesglose?:number};
const importe=(n:number)=>Number(new Decimal(n).toDecimalPlaces(2,Decimal.ROUND_HALF_UP).toString());
const positivo=(n:number|undefined)=>Math.max(0,n??0);
export function prepararBorradorPlanilla(l:LineaPlanilla):Borrador {
 const cc=l.detalleCalculo?.construccion;
 return recalcularBorradorPlanilla({...l,
  _horasExtrasSinDesglose:!(l.montoHorasExtras25 || l.montoHorasExtras35)?l.horasExtras:0,
  _otrosGravados:importe(positivo(l.otrosIngresos)-positivo(l.bonificacionesGravadas)),
  _extraOtrosDesc:importe(Math.max(0,l.otrosDescuentos-positivo(l.adelantosPrestamos)-(cc?.conafovicer || 0)-(cc?.afpComplementarioTrabajador || 0))),
 });
}
export function recalcularBorradorPlanilla(l:Borrador):Borrador {
 const m25=positivo(l.montoHorasExtras25);
 const m35=positivo(l.montoHorasExtras35);
 const he=importe(m25+m35 || l._horasExtrasSinDesglose || 0),bonos=positivo(l.bonificacionesGravadas),otros=positivo(l._otrosGravados);
 const mensual=l.detalleCalculo?.mensual,cc=l.detalleCalculo?.construccion;
 const gravados=positivo(l.sueldoBasico)+positivo(l.asignacionFamiliar)+he+bonos+otros+(mensual?.totalRemunerativos || 0);
 const totalRemuneracion=importe(Math.max(0,gravados-positivo(l.descuentoFaltasTardanzas))+positivo(l.conceptosNoGravados)+(mensual?.totalSubsidios || 0));
 const otrosDescuentos=importe(positivo(l.adelantosPrestamos)+positivo(l._extraOtrosDesc)+(cc?.conafovicer || 0)+(cc?.afpComplementarioTrabajador || 0));
 const totalDescuentos=importe(positivo(l.aporteObligatorioPension)+positivo(l.comisionAfp)+positivo(l.primaSeguroAfp)+positivo(l.retencionQuinta)+otrosDescuentos);
 return {...l,montoHorasExtras25:m25,montoHorasExtras35:m35,horasExtras:he,bonificacionesGravadas:bonos,
  otrosIngresos:importe(bonos+otros),otrosDescuentos,totalRemuneracion,totalDescuentos,netoPagar:importe(totalRemuneracion-totalDescuentos)};
}
export function actualizarCampoBorradorPlanilla(l:Borrador,campo:string,valor:number|string,original:LineaPlanilla):Borrador {
 const actualizado={...l,[campo]:valor};
 if(campo==='diasLaborados') {
  const dias=Number(valor);
  const restituyeOriginal=dias===original.diasLaborados;
  actualizado.diasLaborados=dias;
  actualizado.diasTrabajados=restituyeOriginal?original.diasTrabajados:dias;
  actualizado.horasOrdinarias=restituyeOriginal?original.horasOrdinarias:dias*8;
  if(l.detalleCalculo?.mensual) {
   const mensual={...l.detalleCalculo.mensual,diasOrdinarios:dias,horasOrdinarias:dias*8};
   if(restituyeOriginal)for(const clave of ['diasOrdinarios','horasOrdinarias'] as const) {
    const valorOriginal=original.detalleCalculo?.mensual?.[clave];
    if(valorOriginal===undefined)delete mensual[clave];else mensual[clave]=valorOriginal;
   }
   actualizado.detalleCalculo={...l.detalleCalculo,mensual};
  }
 }
 return recalcularBorradorPlanilla(actualizado);
}
export function construirCambiosPlanilla(borrador:LineaPlanilla[],originales:LineaPlanilla[]) {
 const numericos=['diasLaborados','sueldoBasico','asignacionFamiliar','montoHorasExtras25','montoHorasExtras35','bonificacionesGravadas','otrosIngresos','conceptosNoGravados','descuentoFaltasTardanzas','aporteObligatorioPension','comisionAfp','primaSeguroAfp','retencionQuinta','adelantosPrestamos','otrosDescuentos','aporteEssalud'] as const;
 return borrador.flatMap(l=>{
  const original=originales.find(o=>o.id===l.id);
  if(!original) throw new Error('PLANILLA_ACTUALIZADA: Falta la fila original del borrador.');
  const cambios:Record<string,number|string>={id:l.id};
  for(const campo of numericos) if(Number(l[campo]??0)!==Number(original[campo]??0)) cambios[campo]=Number(l[campo]??0);
  if(l.centroCosto!==original.centroCosto) cambios.centroCosto=l.centroCosto;
  return Object.keys(cambios).length>1?[cambios]:[];
 });
}
