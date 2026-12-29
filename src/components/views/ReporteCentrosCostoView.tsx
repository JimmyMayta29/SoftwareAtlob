import React,{useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {apiClient} from '../../api/client';
import {useEmpresaPeriodo} from '../../context/EmpresaPeriodoContext';
import {SelectorEmergente} from '../ui/SelectorEmergente';
import {TablaDensa} from '../ui/TablaDensa';
import {VisorReporteModal} from '../modals/VisorReporteModal';
import type {EstandarReportDefinition} from '../../services/reports/formato_estandar/formatoEstandarEngine';

interface Grupo {area:string;area_nombre:string;grupo:string;nombre:string;cantidad:number;debe:number;haber:number;neto:number}
interface Linea {id:string;periodo:string;numero:string;cuenta:string;nombre:string;glosa:string;debe:number;haber:number;amarre:string|null}
interface Reporte {resumen:Grupo[];movimientos:Linea[];cantidad:number;neto:string}
const dinero=(n:number|string)=>Number(n).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const boton='rounded border border-black/15 px-3 py-1.5 bg-white disabled:opacity-40';
export function ReporteCentrosCostoView(){
 const {empresaId,periodo}=useEmpresaPeriodo();
 return empresaId?<Informe key={empresaId+periodo} empresaId={empresaId} periodo={periodo}/>:null;
}
function Informe({empresaId,periodo}:{empresaId:string;periodo:string}){
 const {empresaActiva}=useEmpresaPeriodo();
 const [mes,cambiarMes]=useState(''),[area,cambiarArea]=useState(''),[grupo,cambiarGrupo]=useState('');
 const [detalle,verDetalle]=useState(false),[offset,paginar]=useState(0),[visor,abrirVisor]=useState(false);
 const anio=periodo.slice(0,4);const params=new URLSearchParams({anio,offset:String(offset)});
 if(mes)params.set('mes',mes);if(area)params.set('area',area);if(grupo)params.set('grupo',grupo);
 const cat=useQuery({queryKey:['centrosCosto',empresaId],queryFn:async()=>(await apiClient.get('/empresas/'+empresaId+'/centros-costo')).data as {codigo:string;tipo:string;descripcion:string}[]});
 const q=useQuery({queryKey:['mayorCentros',empresaId,params.toString()],queryFn:async()=>(await apiClient.get('/empresas/'+empresaId+'/centros-costo/movimientos?'+params)).data as Reporte});
 function seleccionar(a:string,g:string,d:boolean){cambiarArea(a);cambiarGrupo(g);paginar(0);verDetalle(d);abrirVisor(false);}
 const resumen=q.data?.resumen||[],mov=q.data?.movimientos||[];
 const titulo='Reporte por centro de costos';
 const definicion:EstandarReportDefinition={titulo,orientacion:'landscape',empresa:{razonSocial:empresaActiva?.razonSocial||'',ruc:empresaActiva?.ruc||'',direccion:'',periodo:mes?anio+'-'+mes:anio},moneda:'SOLES',
  columnas:[{id:'codigo',label:'Código'},{id:'area_nombre',label:'Grupo general'},{id:'nombre',label:'Tipo de gasto'},{id:'cantidad',label:'Líneas'},{id:'debe',label:'Debe S/',isNumeric:true},{id:'haber',label:'Haber S/',isNumeric:true},{id:'neto',label:'Gasto neto S/',isNumeric:true}],
  grupos:[{grupoId:'centros',tituloGrupo:'',filas:resumen.map(r=>({...r,codigo:r.area+'.'+r.grupo})),totalesGrupo:{}}],
  totalesGenerales:Object.fromEntries(['debe','haber','neto'].map(k=>[k,resumen.reduce((s,r)=>s+Math.round(Number(r[k as 'debe'|'haber'|'neto'])*100),0)/100]))};
 return <section className="space-y-3 bg-white p-3 text-xs text-black"><div className="flex justify-between items-center"><h2 className="font-semibold">{titulo}</h2>
  <button className={boton} disabled={!resumen.length} onClick={()=>abrirVisor(true)}>Imprimir o exportar resumen</button></div>
  <div className="flex flex-wrap items-center gap-2">
   <SelectorEmergente aria-label="Período" className={boton} value={mes} onChange={e=>{cambiarMes(e.target.value);paginar(0);}}>
    <option value="">Ejercicio {anio}</option>{Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')).map(m=><option key={m} value={m}>{anio}-{m}</option>)}</SelectorEmergente>
   <SelectorEmergente aria-label="Grupo general" className={boton} value={area} onChange={e=>seleccionar(e.target.value,'',false)}>
    <option value="">Todos los grupos</option>{cat.data?.filter(c=>c.tipo==='AREA').map(c=><option key={c.codigo} value={c.codigo}>{c.codigo} · {c.descripcion}</option>)}</SelectorEmergente>
   {detalle&&<button className={boton} onClick={()=>seleccionar('','',false)}>Volver al resumen</button>}
   {q.data&&<span>{q.data.cantidad} líneas · Gasto neto S/ {dinero(q.data.neto)}</span>}
  </div>
  {q.isError||cat.isError?<p role="alert">No se pudo leer el reporte. <button className={boton} onClick={()=>{void q.refetch();void cat.refetch();}}>Reintentar</button></p>:detalle?<><TablaDensa datos={mov} cargando={q.isLoading} rowKey={l=>l.id} columnas={[
   {key:'periodo',header:'Período',render:l=>l.periodo},{key:'numero',header:'Asiento',render:l=>l.numero},{key:'cuenta',header:'Cuenta',render:l=>l.cuenta+' · '+l.nombre},{key:'glosa',header:'Glosa',render:l=>l.glosa},
   {key:'debe',header:'Debe S/',align:'right',render:l=>dinero(l.debe)},{key:'haber',header:'Haber S/',align:'right',render:l=>dinero(l.haber)},{key:'amarre',header:'Destino registrado',render:l=>l.amarre||'Sin destino vinculado'}]}/>
   <button className={boton} disabled={!offset} onClick={()=>paginar(offset-100)}>Anterior</button> {1+offset/100} <button className={boton} disabled={!q.data||offset+100>=q.data.cantidad} onClick={()=>paginar(offset+100)}>Siguiente</button></>:<TablaDensa datos={resumen} cargando={q.isLoading} rowKey={r=>r.area+'.'+r.grupo} columnas={[
   {key:'area',header:'Grupo general',render:r=>r.area+' · '+r.area_nombre},{key:'codigo',header:'Subcódigo',render:r=>r.area+'.'+r.grupo},{key:'nombre',header:'Tipo de gasto',render:r=>r.nombre},
   {key:'debe',header:'Debe S/',align:'right',render:r=>dinero(r.debe)},{key:'haber',header:'Haber S/',align:'right',render:r=>dinero(r.haber)},{key:'neto',header:'Gasto neto S/',align:'right',render:r=>dinero(r.neto)},
   {key:'ver',header:'Movimientos',render:r=><button className="underline" onClick={()=>seleccionar(r.area,r.grupo,true)}>Ver {r.cantidad} líneas</button>}]}/>}
  {visor&&<VisorReporteModal isOpen onClose={()=>abrirVisor(false)} definicion={definicion}/>}
 </section>;
}
