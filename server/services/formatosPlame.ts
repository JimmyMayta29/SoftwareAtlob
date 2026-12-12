import { Money } from '../utils/decimal';
type Recibo={proveedorRuc?:string;serie:string;numero:string;importeBruto:number;moneda:'PEN'|'USD';tipoCambio:number;retencion:number;fechaEmision:string;fechaPago?:string};
function fechaValida(fecha:string|undefined):fecha is string {
 if(!fecha||!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
 const valor=new Date(fecha+'T00:00:00Z');
 return Number.isFinite(valor.getTime())&&valor.toISOString().slice(0,10)===fecha;
}
const fechaTexto=(fecha:string)=>fecha.slice(8,10)+'/'+fecha.slice(5,7)+'/'+fecha.slice(0,4);
export function construirRegistroCuarta(h:Recibo,periodo:string):string {
 if(!/^\d{11}$/.test(h.proveedorRuc || '')||!/^[A-Za-z0-9]{1,4}$/.test(h.serie)||!/^\d{1,8}$/.test(h.numero)||
  !fechaValida(h.fechaEmision)||!fechaValida(h.fechaPago)||h.fechaPago<h.fechaEmision||!h.fechaPago.startsWith(periodo+'-')||
  !Number.isFinite(h.importeBruto)||h.importeBruto<=0||!Number.isFinite(h.retencion)||h.retencion<0||
  !['PEN','USD'].includes(h.moneda)||(h.moneda==='USD'&&(!Number.isFinite(h.tipoCambio)||h.tipoCambio<=0))) {
  throw new Error('PLAME_HONORARIO_INVALIDO: Revise documento, serie, número, importes y fechas de pago del recibo.');
 }
 const total=Money.round(Money.create(h.importeBruto).times(h.moneda==='USD'?h.tipoCambio:1));
 if(total.gt('999999999999.99')) throw new Error('PLAME_HONORARIO_INVALIDO: El importe supera la longitud de la estructura 20.');
 // E20 vigente: nueve campos de recibo y dos de régimen pensionario; 3 = no aplica, importe vacío.
 return ['06',h.proveedorRuc,'1',h.serie,h.numero,total.toFixed(2),fechaTexto(h.fechaEmision),fechaTexto(h.fechaPago),h.retencion>0?'1':'0','3',''].join('|')+'|\r\n';
}
export function construirRegistroOtrasCondiciones(tipoDocumento:string,documento:string):string {
 if(!/^\d{2}$/.test(tipoDocumento)||!/^[A-Za-z0-9]{1,15}$/.test(documento)) throw new Error('PLAME_DOCUMENTO_INVALIDO: Revise la identificación del trabajador.');
 // E26: sin Asegura tu Pensión, sin +Vida ni FDSA; domiciliado es el valor predeterminado del PDT.
 return `${tipoDocumento}|${documento}|0|0|0|1|\r\n`;
}
export function desglosarDescuentoJornada(linea:{descuentoFaltasTardanzas?:number;minutosTardanza?:number;diasFaltas?:number;diasSuspensionPerfecta?:number;detalleCalculo?:{mensual?:{descuentoJornadaDesglosado?:number;descuentoInasistencias?:number;descuentoTardanzas?:number}}}) {
 const total=Money.create(linea.descuentoFaltasTardanzas || 0);
 if(total.isZero()) return {inasistencias:0,tardanzas:0};
 const mensual=linea.detalleCalculo?.mensual;
 if(mensual?.descuentoJornadaDesglosado===1) {
  const inasistencias=mensual.descuentoInasistencias ?? 0,tardanzas=mensual.descuentoTardanzas ?? 0;
  if(Number.isFinite(inasistencias)&&Number.isFinite(tardanzas)&&inasistencias>=0&&tardanzas>=0&&Money.add(inasistencias,tardanzas).eq(total)) return {inasistencias,tardanzas};
 }
 const faltas=(linea.diasFaltas || 0)+(linea.diasSuspensionPerfecta || 0);
 if((linea.minutosTardanza || 0)>0&&faltas===0) return {inasistencias:0,tardanzas:total.toNumber()};
 if(!(linea.minutosTardanza || 0)) return {inasistencias:total.toNumber(),tardanzas:0};
 throw new Error('PLAME_JORNADA_SIN_DESGLOSE: Recalcule y revise la planilla para separar faltas y tardanzas.');
}
