import type {EmpresaCliente} from '../../../types';
import {COMPONENTES_PATRIMONIO,type EstadoCambiosPatrimonio,type ImportesPatrimonio} from '../../../types/patrimonio';
import type {EstandarReportDefinition} from './formatoEstandarEngine';
export function definirReportePatrimonio(empresa:EmpresaCliente,estado:EstadoCambiosPatrimonio):EstandarReportDefinition{
 const resultado=Object.fromEntries(COMPONENTES_PATRIMONIO.map(c=>[c.id,c.id==='resultado'?estado.resultadoDelEjercicio:0])) as ImportesPatrimonio;resultado.total=estado.resultadoDelEjercicio;
 const filas=[{concepto:'SALDO INICIAL / APERTURAS REGISTRADAS',...estado.saldoInicial},{concepto:'Resultado del ejercicio',...resultado},...estado.movimientos.map(m=>({concepto:[m.fecha,m.cuo,m.glosa].filter(Boolean).join(' · '),...m.importes})),{concepto:'SALDO FINAL',...estado.saldoFinal}];
 return {titulo:'Estado de Cambios en el Patrimonio Neto',orientacion:'landscape',moneda:'SOLES',empresa:{razonSocial:empresa.razonSocial,ruc:empresa.ruc,direccion:empresa.direccionFiscal||'',periodo:estado.periodo},columnas:[{id:'concepto',label:'Concepto / operación',cellWidthPdf:60},...COMPONENTES_PATRIMONIO.map(c=>({id:c.id,label:c.nombre,isNumeric:true,align:'right' as const})),{id:'total',label:'Total patrimonio',isNumeric:true,align:'right'}],grupos:[{grupoId:'patrimonio',tituloGrupo:'',filas,totalesGrupo:{}}],totalesGenerales:{}};
}
