import { SelectorEmergente } from '../ui/SelectorEmergente';
import Decimal from 'decimal.js';
import React,{useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {apiClient} from '../../api/client';
import {useEmpresaPeriodo} from '../../context/EmpresaPeriodoContext';
import {useToast} from '../../context/ToastContext';
import {BarraHerramientasLocal} from '../ui/BarraHerramientasLocal';
import {AvisoBanner} from '../ui/AvisoBanner';
import {useExportacionReporte} from '../../hooks/useExportacionReporte';
import {VistaRentaAnual} from '../reports/VistaRentaAnual';
import {VentanaModal} from '../ui/VentanaModal';
import type {EstadosRentaAnual,CasillaEstadoAnual} from '../../types/rentaAnual';
import type {CalculoDjAnualRenta,ParametrosCalculoDjAnual} from '../../types/djRentaAnual';
import {casillasDeterminacionAnual} from '../../services/reports/formato_estandar/rentaAnualReporte';
const moneda=(n:number,d=2)=>n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const control='border border-black/15 rounded px-2 py-1.5 text-[12px] bg-white';
type Consulta={estados:EstadosRentaAnual;declaracion:CalculoDjAnualRenta|null};
export function DeclaracionRentaAnualView(){const c=useEmpresaPeriodo();return <RentaAnual key={c.empresaId+':'+c.periodo.slice(0,4)}/>;}
function RentaAnual(){
 const {empresaId,empresaActiva,periodo,rolEnEmpresa,setIsFormDirty}=useEmpresaPeriodo(),toast=useToast(),cliente=useQueryClient();
 const [anio,setAnio]=useState(Number(periodo.slice(0,4))),[tab,setTab]=useState('situacion'),[cambios,setCambios]=useState(false),[guardando,setGuardando]=useState(false),[vistaAbierta,setVistaAbierta]=useState(false);
 const inicial=():ParametrosCalculoDjAnual=>({regimen:empresaActiva?.regimenTributario==='MYPE_TRIBUTARIO'?'MYPE_TRIBUTARIO':'REGIMEN_GENERAL',sistemaCompensacionPerdidas:'SISTEMA_A',perdidaArrastrableDeclarada:0,saldoAFavorAnterior:0,itanPagado:0,adicionesManuales:[],deduccionesManuales:[]});
 const [params,setParams]=useState<ParametrosCalculoDjAnual>(inicial);
 const vigente=useRef(true);useEffect(()=>{vigente.current=true;return()=>{vigente.current=false;setIsFormDirty(false);};},[]);
 useEffect(()=>{setIsFormDirty(cambios);},[cambios]);
 const q=useQuery<Consulta>({queryKey:['rentaAnualReporte',empresaId,anio],queryFn:async()=>{const r:any=await apiClient.get('/tributos/renta-anual/reporte',{params:{anio}});return r.data;},enabled:!!empresaId&&Number.isInteger(anio)&&anio>=2000&&anio<=2100});
 const dj=q.data?.declaracion,estados=q.data?.estados;
 useEffect(()=>{if(cambios)return;if(dj)setParams({regimen:dj.regimenTributario,sistemaCompensacionPerdidas:dj.sistemaCompensacionPerdidas,perdidaArrastrableDeclarada:dj.perdidaArrastrableDeclarada,saldoAFavorAnterior:dj.creditosDetalle.saldoAFavorAnterior,itanPagado:dj.creditosDetalle.itanPagado,pagosACuentaMensualesOverride:dj.creditosDetalle.pagosACuentaMensuales,adicionesManuales:dj.adicionesDetalle,deduccionesManuales:dj.deduccionesDetalle});},[dj,cambios]);
 const puedeEditar=rolEnEmpresa!=='AUDITOR'&&['MYPE_TRIBUTARIO','REGIMEN_GENERAL'].includes(empresaActiva?.regimenTributario||'');
 const cambiar=(p:Partial<ParametrosCalculoDjAnual>)=>{setParams(s=>({...s,...p}));setCambios(true);};
 const calcular=async()=>{if(guardando||!puedeEditar||!estados)return;setGuardando(true);try{await apiClient.post('/tributos/renta-anual/calcular',{anio,...params,reemplazarAdicionesBase:true,reemplazarDeduccionesBase:true});if(!vigente.current)return;setCambios(false);await cliente.invalidateQueries({queryKey:['rentaAnualReporte',empresaId,anio]});toast.success('Cálculo anual guardado.');}catch(e:any){if(vigente.current)toast.error(e.message);}finally{if(vigente.current)setGuardando(false);}};
 const exportacion=useExportacionReporte((empresaId||'')+':'+anio+':'+vistaAbierta);
 const abrirReporte=()=>{if(empresaActiva&&estados)setVistaAbierta(true);};
 const exportar=(formato:'pdf'|'xlsx')=>{if(empresaActiva&&estados)void exportacion.descargar({tipo:'anual',formato,empresa:empresaActiva,estados,declaracion:dj||null},`RENTA_ANUAL_${empresaActiva.ruc}_${anio}.${formato}`);};
 const tabla=(filas:CasillaEstadoAnual[])=> <table className="w-full text-[12px] border-collapse"><thead><tr>{['Concepto','Casilla','S/ enteros'].map(t=><th key={t} className="border border-black/25 text-center px-2 py-2">{t}</th>)}</tr></thead><tbody>{filas.map(f=><tr key={f.casilla} className={f.total?'font-semibold bg-black/[.02]':''}><td className="px-2 py-1.5">{f.concepto}</td><td className="px-2 text-center text-slate-500">{f.casilla}</td><td title={'Contable S/ '+moneda(f.importeContable)} className="px-2 text-right tabular-nums font-mono">{moneda(f.importeDeclaracion,0)}</td></tr>)}</tbody></table>;
 const reparos=(tipo:'adicionesManuales'|'deduccionesManuales',titulo:string)=> <div className="space-y-2"><div className="flex justify-between items-center"><h3 className="font-semibold">{titulo}</h3>{puedeEditar&&<button disabled={guardando} className={control} onClick={()=>cambiar({[tipo]:[...(params[tipo]||[]),{id:crypto.randomUUID(),codigo:tipo==='adicionesManuales'?'AD':'DD',descripcion:'',baseLegal:'',monto:0}]})}>Agregar concepto</button>}</div>{(params[tipo]||[]).length===0?<p className="text-slate-500">Sin conceptos registrados.</p>:(params[tipo]||[]).map((r,i)=><div key={r.id} className="grid grid-cols-[1fr_160px_120px_30px] gap-2"><input aria-label={`${titulo} descripción ${i+1}`} disabled={!puedeEditar||guardando} className={control} value={r.descripcion} placeholder="Concepto" onChange={e=>cambiar({[tipo]:(params[tipo]||[]).map((v,j)=>i===j?{...v,descripcion:e.target.value}:v)})}/><input aria-label={`${titulo} sustento ${i+1}`} disabled={!puedeEditar||guardando} className={control} placeholder="Sustento / base legal" value={r.baseLegal} onChange={e=>cambiar({[tipo]:(params[tipo]||[]).map((v,j)=>i===j?{...v,baseLegal:e.target.value}:v)})}/><input aria-label={`${titulo} monto ${i+1}`} disabled={!puedeEditar||guardando} type="number" min="0" step="0.01" className={control+' text-right'} value={r.monto} onChange={e=>cambiar({[tipo]:(params[tipo]||[]).map((v,j)=>i===j?{...v,monto:Number(e.target.value)}:v)})}/>{puedeEditar&&<button disabled={guardando} aria-label={`Quitar ${titulo.toLowerCase()} ${i+1}`} onClick={()=>cambiar({[tipo]:(params[tipo]||[]).filter((_,j)=>i!==j)})}>×</button>}</div>)}</div>;
 return <div className="h-full flex flex-col bg-white text-[12px]">
  <BarraHerramientasLocal titulo="Renta anual 710" acciones={[{id:'calcular',label:guardando?'Guardando…':'Calcular y guardar',primario:true,disabled:guardando||q.isFetching||q.isError||!estados||!puedeEditar,onClick:()=>{void calcular();}},{id:'reporte',label:'Reporte',disabled:!estados||q.isFetching||q.isError||cambios,onClick:abrirReporte}]} onRefrescar={()=>{void q.refetch();}} derecha={<label>Ejercicio <input aria-label="Ejercicio anual" type="number" min="2000" max="2100" className={control+' w-24'} value={anio} disabled={guardando||cambios} onChange={e=>{setAnio(Number(e.target.value));setParams(inicial());}}/></label>}/>
  <div className="flex-1 overflow-auto p-4 space-y-4">
   {q.isError&&<AvisoBanner variante="error">{q.error.message}</AvisoBanner>}
   {q.isLoading&&<p>Cargando estados del Diario…</p>}
   {estados&&!q.isError&&<>
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><span className="font-semibold">PRELIMINAR · {anio}</span><span>{dj?'Cálculo guardado '+new Date(dj.updatedAt).toLocaleString('es-PE'):'Sin determinación guardada'}</span>{cambios&&<span className="text-amber-700">Cambios sin guardar</span>}</div>
    {(estados.controles.diferenciaBalance!==0||estados.controles.cuentasSinClasificar.length>0)&&<AvisoBanner variante="error">Diferencia del balance S/ {moneda(estados.controles.diferenciaBalance)}.{estados.controles.cuentasSinClasificar.length>0&&' Revisar clasificación de cuentas: '+estados.controles.cuentasSinClasificar.join(', ')+'.'}</AvisoBanner>}
    {!!estados.controles.gastosPorRevisar&&<AvisoBanner variante="info">Gastos diversos por S/ {moneda(estados.controles.gastosPorRevisar)} requieren revisar su distribución y tratamiento tributario.</AvisoBanner>}
    {dj&&dj.utilidadContableAntesImpuestos!==estados.utilidadAntesImpuestos&&<AvisoBanner variante="aviso">El resultado del Diario cambió respecto al cálculo guardado. Recalcula la determinación antes de presentar.</AvisoBanner>}
    <nav aria-label="Secciones de renta anual" className="flex border-b gap-1">{[['situacion','Situación financiera'],['resultados','Resultados'],['determinacion','Determinación'],['conciliacion','Conciliación tributaria']].map(([id,nombre])=><button key={id} aria-current={tab===id?'page':undefined} className={'px-4 py-2 border-b-2 '+(tab===id?'border-slate-900 font-semibold':'border-transparent text-slate-500')} onClick={()=>setTab(id)}>{nombre}</button>)}</nav>
    {tab==='situacion'&&<div className="grid grid-cols-1 xl:grid-cols-2 gap-5">{tabla(estados.situacion.filter(f=>f.seccion==='ACTIVO'))}{tabla(estados.situacion.filter(f=>f.seccion!=='ACTIVO'))}</div>}
    {tab==='resultados'&&<div className="max-w-4xl mx-auto">{tabla(estados.resultados)}</div>}
    {tab==='determinacion'&&(dj?<div className="max-w-4xl mx-auto">{tabla(casillasDeterminacionAnual(dj).map(f=>({...f,seccion:'RESULTADOS',importeContable:f.importe,importeDeclaracion:new Decimal(f.importe).toDecimalPlaces(0,Decimal.ROUND_HALF_UP).toNumber(),total:['113','138','139'].includes(f.casilla)})))}</div>:<AvisoBanner variante="info">Revisa la conciliación y calcula para guardar la determinación anual.</AvisoBanner>)}
    {tab==='conciliacion'&&<div className="space-y-5">
     <p>Resultado antes de impuestos del Diario: <strong>S/ {moneda(estados.utilidadAntesImpuestos)}</strong>. Los créditos mensuales se obtienen de declaraciones preliquidadas o presentadas; verifica su pago y aplicación.</p>
     <fieldset disabled={!puedeEditar||guardando} className="grid grid-cols-2 lg:grid-cols-3 gap-3"><label>Régimen<SelectorEmergente className={control+' block w-full mt-1'} value={params.regimen} onChange={e=>cambiar({regimen:e.target.value as any})}><option value="MYPE_TRIBUTARIO">MYPE Tributario</option><option value="REGIMEN_GENERAL">General</option></SelectorEmergente></label><label>Sistema de pérdidas<SelectorEmergente className={control+' block w-full mt-1'} value={params.sistemaCompensacionPerdidas} onChange={e=>cambiar({sistemaCompensacionPerdidas:e.target.value as any})}><option value="SISTEMA_A">Sistema A</option><option value="SISTEMA_B">Sistema B</option></SelectorEmergente></label>{([['perdidaArrastrableDeclarada','Pérdidas arrastrables'],['saldoAFavorAnterior','Saldo a favor anterior'],['itanPagado','ITAN aplicable'],['pagosACuentaMensualesOverride','Pagos a cuenta verificados']] as const).map(([k,n])=><label key={k}>{n}<input aria-label={n} type="number" min="0" step="0.01" className={control+' block w-full text-right mt-1'} placeholder={k==='pagosACuentaMensualesOverride'?'Automático desde PDT 621':''} value={params[k]??''} onChange={e=>cambiar({[k]:e.target.value===''?undefined:Number(e.target.value)})}/></label>)}</fieldset>
     {reparos('adicionesManuales','Adiciones')}{reparos('deduccionesManuales','Deducciones')}
    </div>}
   </>}
  </div>
  {vistaAbierta&&estados&&empresaActiva&&<VentanaModal abierto titulo={`Renta anual ${anio} · Preliminar`} ancho="2xl" onCerrar={()=>setVistaAbierta(false)} footer={<div className="flex gap-2"><button className={control} disabled={exportacion.generando} onClick={()=>exportar('pdf')}>Descargar PDF</button><button disabled={exportacion.generando} className={control} onClick={()=>exportar('xlsx')}>Descargar Excel completo</button></div>}>{exportacion.generando&&<p role="status" className="mb-2 flex justify-between">Generando el archivo completo… <button onClick={exportacion.cancelar}>Cancelar generación</button></p>}{exportacion.error&&<p role="alert" className="text-red-700 mb-2">{exportacion.error}</p>}<VistaRentaAnual empresa={empresaActiva} estados={estados} declaracion={dj||null}/></VentanaModal>}
 </div>;
}
