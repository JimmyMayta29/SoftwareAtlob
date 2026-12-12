import Decimal from 'decimal.js';
import type { PlanillaApi } from '../../api/tesoreriaPlanillaApi';
export type LineaPlanilla=PlanillaApi['lineas'][number];
export type GrupoPlanilla='JORNADA'|'INGRESOS'|'DESCUENTOS'|'NETO'|'EMPLEADOR';
export interface ColumnaPlanilla {
  id:string; grupo:GrupoPlanilla; titulo:string; codigo?:string; unidad:'días'|'horas'|'min'|'S/';
  valor:(l:LineaPlanilla)=>number|null; campo?:string; admiteEdicion?:(l:LineaPlanilla)=>boolean;
}
export const gruposPlanilla:Array<{id:GrupoPlanilla;titulo:string}>=[
  {id:'JORNADA',titulo:'Jornada laboral'}, {id:'INGRESOS',titulo:'Ingresos · S/'},
  {id:'DESCUENTOS',titulo:'Descuentos · S/'}, {id:'NETO',titulo:'Neto · S/'}, {id:'EMPLEADOR',titulo:'Aportes del empleador · S/'},
];
const n=(v:number|undefined)=>v ?? 0;
const cc=(l:LineaPlanilla,campo:string)=>l.detalleCalculo?.construccion?.[campo] ?? 0;
const mostrarCc=(l:LineaPlanilla,campo:string)=>l.regimenLaboral==='CONSTRUCCION' ? l.detalleCalculo?.construccion?.[campo] ?? null : null;
const mensual=(l:LineaPlanilla,campo:string)=>l.detalleCalculo?.mensual?.[campo] ?? null;
const general=(l:LineaPlanilla)=>l.regimenLaboral!=='CONSTRUCCION';
const pension=(l:LineaPlanilla,tipo:string)=>l.sistemaPensiones===tipo ? l.aporteObligatorioPension : null;
const sumaCcIngresos=(l:LineaPlanilla)=>cc(l,'dominical')+cc(l,'buc')+cc(l,'vacaciones');
const sumaCcNoGrav=(l:LineaPlanilla)=>cc(l,'movilidad')+cc(l,'escolaridad')+cc(l,'cts')+cc(l,'utilidades')+cc(l,'gratificacion')+cc(l,'bonificacionExtra');
const sumaCcAportes=(l:LineaPlanilla)=>cc(l,'sctrSalud')+cc(l,'sctrPension')+cc(l,'afpComplementarioEmpleador')+cc(l,'fondoCapacitacion');
const dinero=(id:string,grupo:GrupoPlanilla,titulo:string,valor:ColumnaPlanilla['valor'],codigo?:string,campo?:string,admiteEdicion=general):ColumnaPlanilla=>({id,grupo,titulo,valor,codigo,campo,admiteEdicion,unidad:'S/'});
const jornada=(id:string,titulo:string,valor:ColumnaPlanilla['valor'],unidad:'días'|'horas'|'min'='días'):ColumnaPlanilla=>({id,grupo:'JORNADA',titulo,valor,unidad});
export const columnasPlanilla:ColumnaPlanilla[]=[
  jornada('diasBase','Días base',l=>mensual(l,'diasBase')),
  {...jornada('diasLaborados','Días laborados',l=>l.diasLaborados),campo:'diasLaborados',admiteEdicion:general},
  jornada('faltasDias','Faltas',l=>n(l.diasFaltas)),
  jornada('licenciaDias','Licencia sin goce',l=>n(l.diasSuspensionPerfecta)),
  jornada('vacacionesDias','Vacaciones',l=>mensual(l,'diasVacaciones')),
  jornada('subsidioEnfermedadDias','Subsidio incap.',l=>mensual(l,'diasSubsidioEnfermedad')),
  jornada('subsidioMaternidadDias','Subsidio matern.',l=>mensual(l,'diasSubsidioMaternidad')),
  jornada('descansoDias','Descansos CC',l=>l.regimenLaboral==='CONSTRUCCION' ? l.detalleCalculo?.novedades?.diasDescanso ?? null : null),
  jornada('feriadosDias','Feriados CC',l=>l.regimenLaboral==='CONSTRUCCION' ? l.detalleCalculo?.novedades?.diasFeriados ?? null : null),
  jornada('horasOrdinarias','Horas ordinarias',l=>l.horasOrdinarias ?? mensual(l,'horasOrdinarias'),'horas'),
  jornada('horas25','H.E. 25% / 60%',l=>n(l.horasExtras25),'horas'),
  jornada('horas35','H.E. 35% / 100%',l=>n(l.horasExtras35),'horas'),
  jornada('tardanzas','Tardanza',l=>n(l.minutosTardanza),'min'),
  dinero('basico','INGRESOS','Básico / jornal',l=>l.sueldoBasico,'0121','sueldoBasico'),
  dinero('dominical','INGRESOS','Descanso / dominical',l=>mostrarCc(l,'dominical'),'0115'),
  dinero('asignacion','INGRESOS','Asig. familiar',l=>l.asignacionFamiliar,'0201','asignacionFamiliar'),
  dinero('comisiones','INGRESOS','Comisiones',l=>mensual(l,'comisiones'),'0103'),
  dinero('comisionesEventuales','INGRESOS','Comis. eventuales',l=>mensual(l,'comisionesEventuales'),'0104'),
  dinero('he25','INGRESOS','H.E. 25% / 60%',l=>n(l.montoHorasExtras25),'0105','montoHorasExtras25'),
  dinero('he35','INGRESOS','H.E. 35% / 100%',l=>n(l.montoHorasExtras35),'0106','montoHorasExtras35'),
  dinero('feriadoTrabajado','INGRESOS','Feriado trabajado',l=>mensual(l,'montoFeriadosTrabajados'),'0107'),
  dinero('vacaciones','INGRESOS','Remun. vacacional',l=>mensual(l,'remuneracionVacacional'),'0118'),
  dinero('vacacionesTruncas','INGRESOS','Vac. truncas CC',l=>mostrarCc(l,'vacaciones'),'0114'),
  dinero('buc','INGRESOS','BUC',l=>mostrarCc(l,'buc'),'0311'),
  dinero('escolaridad','INGRESOS','Escolaridad CC',l=>mostrarCc(l,'escolaridad'),'0211'),
  dinero('movilidad','INGRESOS','Movilidad CC',l=>mostrarCc(l,'movilidad'),'0909'),
  dinero('cts','INGRESOS','CTS CC',l=>mostrarCc(l,'cts'),'0904'),
  dinero('utilidades','INGRESOS','Utilidades CC',l=>mostrarCc(l,'utilidades'),'0910'),
  dinero('gratificacion','INGRESOS','Gratificación CC',l=>mostrarCc(l,'gratificacion'),'0406'),
  dinero('bonificacionExtra','INGRESOS','Bonif. extra CC',l=>mostrarCc(l,'bonificacionExtra'),'0312'),
  dinero('bonos','INGRESOS','Bonos adicionales',l=>n(l.bonificacionesGravadas)-sumaCcIngresos(l),'0306','bonificacionesGravadas'),
  dinero('otrosGravados','INGRESOS','Otros gravados',l=>n(l.otrosIngresos)-n(l.bonificacionesGravadas)),
  dinero('noGravados','INGRESOS','Otros no gravados',l=>n(l.conceptosNoGravados)-sumaCcNoGrav(l),undefined,'conceptosNoGravados'),
  dinero('subsidioEnfermedad','INGRESOS','Subsidio incapacidad',l=>mensual(l,'subsidioEnfermedad'),'0916'),
  dinero('subsidioMaternidad','INGRESOS','Subsidio maternidad',l=>mensual(l,'subsidioMaternidad'),'0915'),
  dinero('ingresos','INGRESOS','Total ingresos',l=>l.totalRemuneracion),
  dinero('onp','DESCUENTOS','ONP',l=>pension(l,'ONP'),'0607','aporteObligatorioPension',l=>general(l)&&l.sistemaPensiones==='ONP'),
  dinero('afp','DESCUENTOS','Fondo AFP',l=>pension(l,'AFP'),'0608','aporteObligatorioPension',l=>general(l)&&l.sistemaPensiones==='AFP'),
  dinero('comisionAfp','DESCUENTOS','Comisión AFP',l=>l.sistemaPensiones==='AFP'?l.comisionAfp:null,'0601','comisionAfp',l=>general(l)&&l.sistemaPensiones==='AFP'),
  dinero('seguroAfp','DESCUENTOS','Prima AFP',l=>l.sistemaPensiones==='AFP'?l.primaSeguroAfp:null,'0606','primaSeguroAfp',l=>general(l)&&l.sistemaPensiones==='AFP'),
  dinero('quinta','DESCUENTOS','Quinta categoría',l=>l.retencionQuinta,'0605','retencionQuinta',()=>true),
  dinero('conafovicer','DESCUENTOS','CONAFOVICER',l=>mostrarCc(l,'conafovicer'),'0602'),
  dinero('afpComplementaria','DESCUENTOS','AFP complementario',l=>l.sistemaPensiones==='AFP'?mostrarCc(l,'afpComplementarioTrabajador'):null,'0611'),
  dinero('faltasImporte','DESCUENTOS','Faltas / tardanza¹',l=>n(l.descuentoFaltasTardanzas),undefined,'descuentoFaltasTardanzas'),
  dinero('adelantos','DESCUENTOS','Adelantos / préstamos',l=>n(l.adelantosPrestamos),undefined,'adelantosPrestamos',()=>true),
  dinero('otrosDescuentos','DESCUENTOS','Otros descuentos',l=>l.otrosDescuentos-n(l.adelantosPrestamos)-cc(l,'conafovicer')-cc(l,'afpComplementarioTrabajador'),undefined,'_extraOtrosDesc',()=>true),
  dinero('descuentos','DESCUENTOS','Total descuentos',l=>l.totalDescuentos),
  dinero('neto','NETO','Neto a pagar',l=>l.netoPagar),
  dinero('essalud','EMPLEADOR','EsSalud',l=>l.aporteEssalud,'0804','aporteEssalud'),
  dinero('sctrSalud','EMPLEADOR','SCTR salud',l=>mostrarCc(l,'sctrSalud')),
  dinero('sctrPension','EMPLEADOR','SCTR pensión',l=>mostrarCc(l,'sctrPension')),
  dinero('afpComplementariaEmpleador','EMPLEADOR','AFP complementario',l=>l.sistemaPensiones==='AFP'?mostrarCc(l,'afpComplementarioEmpleador'):null),
  dinero('capacitacion','EMPLEADOR','Fondo capacitación',l=>mostrarCc(l,'fondoCapacitacion')),
  dinero('otrosAportes','EMPLEADOR','Otros aportes',l=>n(l.otrosAportesEmpleador)-sumaCcAportes(l)),
  dinero('aportes','EMPLEADOR','Total aportes',l=>l.aporteEssalud+n(l.otrosAportesEmpleador)),
];
export function sumarColumnasPlanilla(lineas:LineaPlanilla[]):Record<string,number|null> {
  return Object.fromEntries(columnasPlanilla.map(c=>{
    const valores=lineas.map(c.valor).filter((v):v is number=>v!==null);
    if(valores.some(v=>!Number.isFinite(v))) throw new Error(`DATO_PLANILLA_INVALIDO: ${c.titulo}`);
    return [c.id,valores.length ? Number(valores.reduce((s,v)=>s.plus(v),new Decimal(0)).toDecimalPlaces(2).toString()) : null];
  }));
}
