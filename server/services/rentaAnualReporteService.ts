import Decimal from 'decimal.js';
import {db} from '../config/database';
import {librosEEFFService} from './librosEEFFService';
import type {CasillaEstadoAnual,EstadosRentaAnual} from '../../src/types/rentaAnual';

const numero=(v:Decimal.Value)=>{const r=new Decimal(v).toDecimalPlaces(2).toNumber();return r===0?0:r;};
export function validarAnioRenta(anio:number){if(!Number.isInteger(anio)||anio<2000||anio>2100)throw Error('EJERCICIO_INVALIDO');}
const activos:[string,string,string[]][]=[
 ['359','Efectivo y equivalentes de efectivo',['10']],['360','Inversiones financieras',['11']],
 ['361','Cuentas por cobrar comerciales - terceros',['12']],['362','Cuentas por cobrar comerciales - relacionadas',['13']],
 ['363','Cuentas por cobrar al personal, socios y directores',['14']],['364','Cuentas por cobrar diversas - terceros',['16']],['365','Cuentas por cobrar diversas - relacionadas',['17']],
 ['366','Servicios y otros contratados por anticipado',['18']],['367','Estimación de cuentas de cobranza dudosa',['19']],
 ['368','Mercaderías',['20']],['369','Productos terminados',['21']],['370','Subproductos, desechos y desperdicios',['22']],['371','Productos en proceso',['23']],
 ['372','Materias primas',['24']],['373','Materiales auxiliares, suministros y repuestos',['25']],['374','Envases y embalajes',['26']],['375','Inventarios por recibir',['28']],
 ['376','Desvalorización de inventarios',['29']],['377','Activos no corrientes mantenidos para la venta',['27']],['378','Otros activos corrientes',[]],
 ['379','Inversiones mobiliarias',['30']],['380','Propiedades de inversión',['31']],['381','Activos por derecho de uso',['32']],['382','Propiedades, planta y equipo',['33']],
 ['383','Depreciación de propiedades y equipo',[]],['384','Intangibles',['34']],['385','Activos biológicos',['35']],['386','Depreciación biológica y amortización acumulada',[]],
 ['387','Desvalorización de activo inmovilizado',['36']],['388','Activo diferido',['37']],['389','Otros activos no corrientes',['38']]
];
const pasivos:[string,string,string[]][]=[['401','Sobregiros bancarios',[]],['402','Tributos y aportes por pagar',['40']],['403','Remuneraciones y participaciones por pagar',['41']],['404','Cuentas por pagar comerciales - terceros',['42']],['405','Cuentas por pagar comerciales - relacionadas',['43']],['406','Cuentas por pagar a socios y directores',['44']],['407','Cuentas por pagar diversas - terceros',['46']],['408','Cuentas por pagar diversas - relacionadas',['47']],['409','Obligaciones financieras',['45']],['410','Provisiones',['48']],['411','Pasivo diferido',['49']]];
const patrimonio:[string,string][]=[['414','Capital'],['415','Acciones de inversión'],['416','Capital adicional positivo'],['417','Capital adicional negativo'],['418','Resultados no realizados'],['419','Excedente de revaluación'],['420','Reservas'],['421','Resultados acumulados positivos'],['422','Resultados acumulados negativos'],['423','Utilidad del ejercicio'],['424','Pérdida del ejercicio']];
const resultados:[string,string][]=[['461','Ventas o ingresos por servicios'],['462','Descuentos, rebajas y bonificaciones concedidas'],['463','Ventas netas'],['464','Costo de ventas'],['466','Utilidad bruta'],['467','Pérdida bruta'],['468','Gastos de ventas'],['469','Gastos de administración'],['470','Utilidad de operación'],['471','Pérdida de operación'],['472','Gastos financieros'],['473','Ingresos financieros'],['475','Otros ingresos'],['476','Otros ingresos no gravados'],['477','Enajenación de activos inmovilizados'],['478','Costo de enajenación de activos'],['480','Gastos diversos'],['481','Resultado por exposición a la inflación'],['484','Resultado antes de participaciones - utilidad'],['485','Resultado antes de participaciones - pérdida'],['486','Distribución legal de la renta'],['487','Resultado antes del impuesto - utilidad'],['489','Resultado antes del impuesto - pérdida'],['490','Impuesto a la renta'],['492','Resultado del ejercicio - utilidad'],['493','Resultado del ejercicio - pérdida']];

/** Casillas de preparación: importes del Diario; los reparos tributarios se revisan por separado. */
export function construirEstadosRentaAnual(empresaId:string,anio:number,asientos:any[]):EstadosRentaAnual{
 validarAnioRenta(anio);
 const saldos=new Map<string,Decimal>(),operativos=new Map<string,Decimal>();let consultados=0;
 for(const a of asientos){
  let detalles=a.items||a.detalles||[];
  if(a.origen==='CIERRE'){
   const codigo=(d:any)=>String(d.codigoCuenta||d.cuentaCodigo||'');
   if(!detalles.some((d:any)=>/^(87|88)/.test(codigo(d))))continue;
   // El cierre puede reunir provisión y traslado en el mismo asiento: conservar
   // sus cuentas de balance y reconstruir la contrapartida de gasto, sin las
   // cancelaciones entre cuentas de resultados que ya se presentan antes del cierre.
   const balance=detalles.filter((d:any)=>/^[1-4]/.test(codigo(d)));
   if(!balance.length)continue;
   const distribucion=balance.filter((d:any)=>codigo(d).startsWith('41')).reduce((s:Decimal,d:any)=>s.plus(d.haber||0).minus(d.debe||0),new Decimal(0));
   const impuesto=balance.reduce((s:Decimal,d:any)=>s.plus(d.haber||0).minus(d.debe||0),new Decimal(0)).minus(distribucion);
   detalles=[...balance,{codigoCuenta:'88',debe:impuesto.toNumber(),haber:0},{codigoCuenta:'87',debe:distribucion.toNumber(),haber:0}];
  }
  consultados++;
  const apertura=a.origen==='APERTURA'||a.subdiario==='00'||String(a.periodo||'').endsWith('-00');
  for(const d of detalles){const c=String(d.codigoCuenta||d.cuentaCodigo||'');if(!/^\d{2,10}$/.test(c))throw Error('CUENTA_CONTABLE_INVALIDA');const v=new Decimal(d.debe||0).minus(d.haber||0);saldos.set(c,(saldos.get(c)||new Decimal(0)).plus(v));if(!apertura)operativos.set(c,(operativos.get(c)||new Decimal(0)).plus(v));}
 }
 const suma=(map:Map<string,Decimal>,prefijos:string[],factor=1)=>Array.from(map).reduce((s,[c,v])=>prefijos.some(p=>c.startsWith(p))?s.plus(v.times(factor)):s,new Decimal(0));
 const valores=new Map<string,Decimal>();const poner=(c:string,v:Decimal.Value)=>valores.set(c,new Decimal(v));
 const sinClasificar:string[]=[];
 for(const [casilla,,cuentas]of activos)poner(casilla,suma(saldos,cuentas));
 for(const [casilla,,cuentas]of pasivos)poner(casilla,suma(saldos,cuentas,-1));
 let sobregiros=new Decimal(0),activosTributos=new Decimal(0),pasivosTributos=new Decimal(0);
 for(const[c,v]of saldos){if(c.startsWith('104')&&v.isNegative())sobregiros=sobregiros.minus(v);if(c.startsWith('40')){if(v.isPositive())activosTributos=activosTributos.plus(v);else pasivosTributos=pasivosTributos.minus(v);}if(/^(15|53|54|55)/.test(c)&&!v.isZero())sinClasificar.push(c);}
 poner('359',valores.get('359')!.plus(sobregiros));poner('401',sobregiros);poner('378',activosTributos);poner('402',pasivosTributos);
 poner('383',suma(saldos,['39']).minus(suma(saldos,['398','396','397'])));poner('386',suma(saldos,['398','396','397']));
 const resultado=suma(operativos,['6','7','8','9'],-1),ir=suma(operativos,['88']),participacion=suma(operativos,['87']);
 const positiva=(v:Decimal)=>Decimal.max(0,v),negativa=(v:Decimal)=>Decimal.min(0,v);
 poner('414',suma(saldos,['50'],-1));poner('415',suma(saldos,['51'],-1));const adicional=suma(saldos,['52'],-1),acumulados=suma(saldos,['59'],-1);
 poner('416',positiva(adicional));poner('417',negativa(adicional));poner('418',suma(saldos,['56'],-1));poner('419',suma(saldos,['57'],-1));poner('420',suma(saldos,['58'],-1));poner('421',positiva(acumulados));poner('422',negativa(acumulados));poner('423',positiva(resultado));poner('424',negativa(resultado));
 const total=(cs:string[])=>cs.reduce((s,c)=>s.plus(valores.get(c)||0),new Decimal(0));
 poner('390',total(activos.map(a=>a[0])));poner('412',total(pasivos.map(a=>a[0])));poner('425',total(patrimonio.map(a=>a[0])));poner('426',total(['412','425']));
 const netas=suma(operativos,['70'],-1),descuentos=suma(operativos,['74'],-1),costo=suma(operativos,['69'],-1),bruto=netas.plus(descuentos).plus(costo);
 const ventas=suma(operativos,['95'],-1),admin=suma(operativos,['94'],-1),financiero=suma(operativos,['97'],-1),ingFin=suma(operativos,['77'],-1),otros=suma(operativos,['75','76'],-1);
 const operacion=bruto.plus(ventas).plus(admin),antesParticipacion=resultado.plus(ir).plus(participacion);
 const gastosRevisar=antesParticipacion.minus(operacion).minus(financiero).minus(ingFin).minus(otros);
 for(const[c]of resultados)poner(c,0);
 for(const[c,v]of [['461',netas],['462',descuentos],['463',netas.plus(descuentos)],['464',costo],['466',positiva(bruto)],['467',negativa(bruto)],['468',ventas],['469',admin],['470',positiva(operacion)],['471',negativa(operacion)],['472',financiero],['473',ingFin],['475',otros],['480',gastosRevisar],['484',positiva(antesParticipacion)],['485',negativa(antesParticipacion)],['486',participacion.negated()],['487',positiva(resultado.plus(ir))],['489',negativa(resultado.plus(ir))],['490',ir.negated()],['492',positiva(resultado)],['493',negativa(resultado)]] as [string,Decimal][])poner(c,v);
 const fila=(casilla:string,concepto:string,seccion:CasillaEstadoAnual['seccion'],total=false):CasillaEstadoAnual=>({casilla,concepto,seccion,importeContable:numero(valores.get(casilla)||0),importeDeclaracion:(valores.get(casilla)||new Decimal(0)).toDecimalPlaces(0,Decimal.ROUND_HALF_UP).toNumber()||0,total});
 const situacion=[...activos.map(([c,t])=>fila(c,t,'ACTIVO')),fila('390','TOTAL ACTIVO NETO','ACTIVO',true),...pasivos.map(([c,t])=>fila(c,t,'PASIVO')),fila('412','TOTAL PASIVO','PASIVO',true),...patrimonio.map(([c,t])=>fila(c,t,'PATRIMONIO')),fila('425','TOTAL PATRIMONIO','PATRIMONIO',true),fila('426','TOTAL PASIVO Y PATRIMONIO','PATRIMONIO',true)];
 const brutoIngresos=numero(netas.plus(descuentos).plus(ingFin).plus(otros));
 return {empresaId,anio,situacion,resultados:resultados.map(([c,t])=>fila(c,t,'RESULTADOS',['463','466','467','470','471','484','485','487','489','492','493'].includes(c))),ingresosBrutos:brutoIngresos,costosGastos:numero(new Decimal(brutoIngresos).minus(resultado).minus(ir)),utilidadAntesImpuestos:numero(resultado.plus(ir)),controles:{diferenciaBalance:numero(total(['390']).minus(total(['426']))),diferenciaRedondeo:(situacion.find(f=>f.casilla==='390')!.importeDeclaracion-situacion.find(f=>f.casilla==='426')!.importeDeclaracion)||0,cuentasSinClasificar:sinClasificar,gastosPorRevisar:numero(gastosRevisar),asientosConsultados:consultados}};
}
export const rentaAnualReporteService={async generar(empresa:string,anio:number):Promise<EstadosRentaAnual>{validarAnioRenta(anio);if(!db.isPostgresConnected())throw Error('DATABASE_NO_DISPONIBLE');return construirEstadosRentaAnual(empresa,anio,await librosEEFFService.obtenerAsientosContabilizados(empresa,`${anio}-13`,true));}};
