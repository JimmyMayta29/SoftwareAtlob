import type {PlanillaApi} from '../../../api/tesoreriaPlanillaApi';
import {columnasPlanilla,sumarColumnasPlanilla} from '../../../components/planillas/columnasPlanilla';
import type {EstandarReportDefinition} from './formatoEstandarEngine';
import {generarTablaReportePdf} from './tablaReportePdf';
import {generarReporteEstandarExcelBuffer} from './excelEstandarEngine';

export function definirReportePlanilla(empresa:{ruc:string;razonSocial:string},planilla:PlanillaApi,completo:boolean):EstandarReportDefinition{
 if(!planilla?.id||!Array.isArray(planilla.lineas))throw new Error('PLANILLA_GUARDADA_REQUERIDA');
 const columnas=columnasPlanilla.filter(c=>completo||planilla.lineas.some(l=>{const v=c.valor(l);if(v!==null&&!Number.isFinite(v))throw new Error('IMPORTE_PLANILLA_INVALIDO');return v!==null&&v!==0;}));
 const totales=sumarColumnasPlanilla(planilla.lineas);
 return {titulo:`Planilla mensual · ${planilla.estado} · Versión ${planilla.version??1}`,orientacion:'landscape',moneda:'SOLES',empresa:{...empresa,direccion:'',periodo:planilla.mes},
  columnas:[{id:'orden',label:'N.º',cellWidthPdf:8},{id:'documento',label:'Documento',cellWidthPdf:23},{id:'nombre',label:'Apellidos y nombres',cellWidthPdf:45},
   ...(completo?[{id:'regimen',label:'Régimen laboral'},{id:'pension',label:'Pensión'},{id:'cuspp',label:'CUSPP'},{id:'centro',label:'Centro de costo'},{id:'revision',label:'Revisada'},{id:'manual',label:'Ajuste manual'}]:[]),
   ...columnas.map(c=>({id:c.id,label:[c.codigo,c.titulo,c.unidad==='S/'||c.titulo.toLowerCase().includes(c.unidad)?'':`(${c.unidad})`].filter(Boolean).join(' '),subLabel:({JORNADA:'Jornada laboral',INGRESOS:'Ingresos',DESCUENTOS:'Descuentos',NETO:'Neto',EMPLEADOR:'Aportes del empleador'} as const)[c.grupo],isNumeric:true,sumar:true}))],
  grupos:[{grupoId:planilla.id,tituloGrupo:'',filas:planilla.lineas.map((l,i)=>({orden:i+1,documento:l.trabajadorDocumento,nombre:l.trabajadorNombre,regimen:l.regimenLaboral,pension:[l.sistemaPensiones,l.afpAdministradora].filter(Boolean).join(' '),cuspp:l.cuspp,centro:l.centroCosto||'',revision:l.detalleCalculo?.revisado?'Sí':'No',manual:l.detalleCalculo?.camposManuales?.length?'Sí':'No',...Object.fromEntries(columnas.map(c=>[c.id,c.valor(l)]))})),totalesGrupo:{}}],
  totalesGenerales:Object.fromEntries(columnas.map(c=>[c.id,totales[c.id]??0]))};
}
export function generarPlanillaMensualPdf(empresa:{ruc:string;razonSocial:string},planilla:PlanillaApi){return generarTablaReportePdf(definirReportePlanilla(empresa,planilla,false));}
export async function generarPlanillaMensualExcel(empresa:{ruc:string;razonSocial:string},planilla:PlanillaApi){return generarReporteEstandarExcelBuffer(definirReportePlanilla(empresa,planilla,true),'estandar');}
