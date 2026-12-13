import React,{useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useEmpresaPeriodo} from '../../context/EmpresaPeriodoContext';
import {reportesApi} from '../../api/reportesApi';
import {COMPONENTES_PATRIMONIO,type EstadoCambiosPatrimonio} from '../../types/patrimonio';
import {definirReportePatrimonio} from '../../services/reports/formato_estandar/patrimonioReporte';
import {BarraHerramientasLocal} from '../ui/BarraHerramientasLocal';
import {TablaDensa} from '../ui/TablaDensa';import {AvisoBanner} from '../ui/AvisoBanner';import {VisorReporteModal} from '../modals/VisorReporteModal';
const monto=(n:number)=>n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
export function CambiosPatrimonioView(){
 const {empresaId,empresaActiva,periodo}=useEmpresaPeriodo(),[reporte,setReporte]=useState<string|null>(null),contexto=(empresaId||'')+':'+periodo;
 const consulta=useQuery<EstadoCambiosPatrimonio>({queryKey:['reportes',empresaId,'cambios-patrimonio',periodo],queryFn:()=>reportesApi.getCambiosPatrimonio(empresaId!,periodo),enabled:!!empresaId,staleTime:0});
 const definicion=consulta.data&&empresaActiva?definirReportePatrimonio(empresaActiva,consulta.data):null;
 const filas=definicion?.grupos[0].filas||[];
 return <div className="h-full flex flex-col bg-white"><BarraHerramientasLocal titulo="Estado de Cambios en el Patrimonio Neto" subtitulo={periodo} acciones={[{id:'reporte',label:'Reporte',primario:true,onClick:()=>setReporte(contexto),disabled:!definicion||consulta.isFetching||consulta.isError}]} onRefrescar={()=>{void consulta.refetch();}}/>
  <div className="flex-1 overflow-auto p-4 space-y-3">
   {!empresaId?<AvisoBanner variante="info">Selecciona una empresa.</AvisoBanner>:consulta.isError?<AvisoBanner variante="error">{consulta.error.message}</AvisoBanner>:<>
    {consulta.data&&consulta.data.diferenciaConciliacion!==0&&<AvisoBanner variante="error">Diferencia con el Diario: S/ {monto(consulta.data.diferenciaConciliacion)}.</AvisoBanner>}
    {consulta.data&&<div className="flex flex-wrap gap-x-8 gap-y-2 text-[12px]"><span>Saldo inicial: <strong>S/ {monto(consulta.data.saldoInicial.total)}</strong></span><span>Resultado del ejercicio: <strong>S/ {monto(consulta.data.resultadoDelEjercicio)}</strong></span><span>Patrimonio final: <strong>S/ {monto(consulta.data.saldoFinal.total)}</strong></span></div>}
    <TablaDensa datos={filas} rowKey={(_r:any,i:number)=>String(i)} cargando={consulta.isLoading} columnas={[{key:'concepto',header:'Concepto / operación',render:(r:any)=><span className="block min-w-[260px] max-w-[440px] whitespace-normal">{r.concepto}</span>},...COMPONENTES_PATRIMONIO.map(c=>({key:c.id,header:c.nombre,numeric:true,render:(r:any)=>monto(r[c.id])})),{key:'total',header:'Total patrimonio',numeric:true,render:(r:any)=><strong>{monto(r.total)}</strong>}]}/>
   </>}
  </div>{definicion&&reporte===contexto&&<VisorReporteModal isOpen onClose={()=>setReporte(null)} definicion={definicion}/>}
 </div>;
}
