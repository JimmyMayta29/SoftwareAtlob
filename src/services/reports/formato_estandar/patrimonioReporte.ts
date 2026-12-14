import Decimal from 'decimal.js';
import type {EmpresaCliente} from '../../../types';
import {COMPONENTES_PATRIMONIO,type EstadoCambiosPatrimonio,type ImportesPatrimonio,type MovimientoPatrimonio} from '../../../types/patrimonio';
import type {EstandarReportDefinition} from './formatoEstandarEngine';

const conceptos=[['politicas','Cambios en políticas contables'],['errores','Corrección de errores'],['resultado','Resultado del ejercicio'],['revaluacion','Revaluación de activos'],['conversion','Diferencias de conversión'],['integrales','Otros resultados integrales'],['aportes','Aportes de capital'],['reduccion','Reducción de capital'],['dividendos','Dividendos'],['capitalizacion','Capitalización de resultados'],['acciones','Operaciones con acciones propias'],['reservas','Constitución de reservas'],['liberacion','Liberación de reservas'],['traslado','Traslado del resultado a acumulados'],['combinaciones','Combinaciones de negocios'],['participacion','Cambios de participación'],['pagos','Pagos basados en acciones'],['otras','Otras variaciones del patrimonio']] as const;
const vacio=()=>Object.fromEntries([...COMPONENTES_PATRIMONIO.map(c=>c.id),'total'].map(k=>[k,0]))as ImportesPatrimonio;
const sumar=(a:ImportesPatrimonio,b:ImportesPatrimonio)=>{for(const k of [...COMPONENTES_PATRIMONIO.map(c=>c.id),'total']as const)a[k]=new Decimal(a[k]).plus(b[k]).toDecimalPlaces(2).toNumber()||0;return a;};
function clasificar(m:MovimientoPatrimonio):typeof conceptos[number][0]{
 const g=m.glosa.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),i=m.importes;
 if(/politica.*contable/.test(g))return 'politicas';
 if(/correccion.*error|error.*ejercicio.*anterior/.test(g))return 'errores';
 if(/dividendo/.test(g))return 'dividendos';
 if(/conversion/.test(g))return 'conversion';
 if(/combinacion.*negocio|fusion|escision/.test(g))return 'combinaciones';
 if(/cambio.*participacion/.test(g))return 'participacion';
 if(/pago.*basado.*accion/.test(g))return 'pagos';
 if(/accion.*propi|recompra/.test(g))return 'acciones';
 const solo=(...permitidos:string[])=>COMPONENTES_PATRIMONIO.every(c=>permitidos.includes(c.id)||i[c.id]===0);
 if(i.acumulados!==0&&i.resultado!==0&&i.total===0&&solo('acumulados','resultado'))return 'traslado';
 if(i.reservas!==0&&i.total===0&&solo('reservas','acumulados'))return i.reservas>0?'reservas':'liberacion';
 if(i.capital+i.adicional>0&&i.acumulados<0&&i.total===0&&solo('capital','adicional','acumulados'))return 'capitalizacion';
 if(i.revaluacion!==0&&solo('revaluacion'))return 'revaluacion';
 if(i.noRealizados!==0&&solo('noRealizados'))return 'integrales';
 if(i.capital+i.adicional>0&&i.total>0&&solo('capital','adicional'))return 'aportes';
 if(i.capital+i.adicional<0&&i.total<0&&solo('capital','adicional'))return 'reduccion';
 return 'otras';
}
export function definirReportePatrimonio(empresa:EmpresaCliente,estado:EstadoCambiosPatrimonio):EstandarReportDefinition{
 const importes=new Map<string,ImportesPatrimonio>(conceptos.map(([id])=>[id,vacio()]));
 importes.get('resultado')!.resultado=estado.resultadoDelEjercicio;importes.get('resultado')!.total=estado.resultadoDelEjercicio;
 for(const m of estado.movimientos)sumar(importes.get(clasificar(m))!,m.importes);
 const fila=(concepto:string,importe:ImportesPatrimonio,total=false)=>({concepto,...importe,...(total?{__tipoFila:'total'}:{})});
 const ajustado=sumar(sumar({...estado.saldoInicial},importes.get('politicas')!),importes.get('errores')!);
 const integral=['resultado','revaluacion','conversion','integrales'].reduce((s,id)=>sumar(s,importes.get(id)!),vacio());
 const filas=[fila('SALDO INICIAL / APERTURAS REGISTRADAS',estado.saldoInicial,true)];
 for(const [id,nombre]of conceptos){filas.push(fila(nombre,importes.get(id)!));if(id==='errores')filas.push(fila('Saldo inicial ajustado',ajustado,true));if(id==='integrales')filas.push(fila('TOTAL RESULTADO INTEGRAL',integral,true));}
 filas.push(fila('SALDO FINAL',estado.saldoFinal,true));
 return {titulo:'Estado de Cambios en el Patrimonio Neto',orientacion:'landscape',moneda:'SOLES',empresa:{razonSocial:empresa.razonSocial,ruc:empresa.ruc,direccion:empresa.direccionFiscal||'',periodo:estado.periodo},columnas:[{id:'concepto',label:'Concepto',cellWidthPdf:60},...COMPONENTES_PATRIMONIO.map(c=>({id:c.id,label:c.nombre,isNumeric:true,align:'right' as const})),{id:'total',label:'Total patrimonio',isNumeric:true,align:'right'}],grupos:[{grupoId:'patrimonio',tituloGrupo:'',filas,totalesGrupo:{}}],totalesGenerales:{}};
}
