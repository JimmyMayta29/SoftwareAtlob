import { SelectorEmergente } from '../ui/SelectorEmergente';
import React,{useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useEmpresaPeriodo} from '../../context/EmpresaPeriodoContext';
import {useToast} from '../../context/ToastContext';
import {notasEstadosApi} from '../../api/notasEstadosApi';
import type {EntradaNotaEstado,NotaEstadoFinanciero} from '../../types/notasEstados';
import {BarraHerramientasLocal} from '../ui/BarraHerramientasLocal';
import {VentanaModal} from '../ui/VentanaModal';
import {AvisoBanner} from '../ui/AvisoBanner';
import {useExportacionReporte} from '../../hooks/useExportacionReporte';
import {DetalleNota} from '../analisis/DetalleNota';
const control='w-full mt-1 border border-black/15 rounded-md px-2.5 py-2 text-[12px] focus:outline-none focus:ring-1 focus:ring-black/40';
const importe=(n:number|null)=>n===null?'—':n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
export function NotasEstadosFinancierosView(){
 const {empresaId,empresaActiva,periodo,rolEnEmpresa,setIsFormDirty}=useEmpresaPeriodo();
 const {success,error}=useToast();const cliente=useQueryClient();
 const contexto=useRef('');contexto.current=(empresaId||'')+':'+periodo;
 const [borrador,setBorrador]=useState<EntradaNotaEstado|null>(null),[cuentasTexto,setCuentasTexto]=useState('');
 const [guardando,setGuardando]=useState(false),[exportando,setExportando]=useState(false),[errorFormulario,setErrorFormulario]=useState('');
 const [eliminar,setEliminar]=useState<NotaEstadoFinanciero|null>(null);
 const consulta=useQuery({queryKey:['notasEstados',empresaId,periodo],queryFn:()=>notasEstadosApi.listar(empresaId!,periodo),enabled:!!empresaId});
 const exportacion=useExportacionReporte((empresaId||'')+':'+periodo);
 const puedeEditar=rolEnEmpresa!=='AUDITOR';
 useEffect(()=>{setBorrador(null);setEliminar(null);setErrorFormulario('');setIsFormDirty(false);return()=>setIsFormDirty(false);},[empresaId,periodo]);
 const cerrar=()=>{if(guardando)return;setBorrador(null);setErrorFormulario('');setIsFormDirty(false);};
 const abrir=(nota?:NotaEstadoFinanciero)=>{setErrorFormulario('');setBorrador(nota?{...nota}:{periodo,numero:Math.max(0,...(consulta.data||[]).map(n=>n.numero))+1,titulo:'',contenido:'',cuentas:[],naturaleza:'DEUDORA'});setCuentasTexto(nota?.cuentas.join(', ')||'');};
 const cambiar=(campo:keyof EntradaNotaEstado,valor:any)=>{setBorrador(n=>n?{...n,[campo]:valor}:n);setIsFormDirty(true);};
 const guardar=async(e:React.FormEvent)=>{
  e.preventDefault();if(!empresaId||!borrador||guardando)return;const identidad=contexto.current,empresa=empresaId;setGuardando(true);setErrorFormulario('');
  try{await notasEstadosApi.guardar(empresa,{...borrador,cuentas:cuentasTexto.split(/[,;\s]+/).map(c=>c.trim()).filter(Boolean)});await cliente.invalidateQueries({queryKey:['notasEstados',empresa,borrador.periodo]});if(contexto.current===identidad){setBorrador(null);setIsFormDirty(false);success('Nota guardada.');}}
  catch(e:any){if(contexto.current===identidad)setErrorFormulario(e.message||'No se pudo guardar la nota.');}finally{setGuardando(false);}
 };
 const borrar=async()=>{if(!empresaId||!eliminar||guardando)return;const identidad=contexto.current;setGuardando(true);try{await notasEstadosApi.eliminar(empresaId,eliminar.id,eliminar.version);await cliente.invalidateQueries({queryKey:['notasEstados',empresaId,periodo]});if(contexto.current===identidad){setEliminar(null);success('Nota eliminada.');}}catch(e:any){error(e.message);}finally{setGuardando(false);}};
 const exportar=async()=>{if(!empresaId||!empresaActiva||exportando)return;const identidad=contexto.current;setExportando(true);try{const notas=await notasEstadosApi.listar(empresaId,periodo);if(contexto.current!==identidad)return;await exportacion.descargar({tipo:'notas',formato:'pdf',empresa:empresaActiva,periodo,notas},`NOTAS_EEFF_${empresaActiva.ruc}_${periodo}.pdf`);}catch(e:any){if(contexto.current===identidad)error(e.message);}finally{setExportando(false);}};
 return <div className="h-full flex flex-col bg-white">
  {exportacion.error&&<AvisoBanner variante="error">{exportacion.error}</AvisoBanner>}
  {exportacion.generando&&<p role="status" className="p-2">Generando el PDF completo… <button onClick={exportacion.cancelar}>Cancelar generación</button></p>}
  <BarraHerramientasLocal titulo="Notas a los estados financieros" subtitulo={periodo} onNuevo={puedeEditar?()=>abrir():undefined} labelNuevo="Nueva nota" acciones={[{id:'pdf',label:exportando?'Generando…':'Reporte PDF',disabled:consulta.isLoading||consulta.isError||exportando||!consulta.data?.length,onClick:()=>{void exportar();}}]} onRefrescar={()=>{void consulta.refetch();}}/>
  <div className="flex-1 overflow-auto px-4 pb-4">
   {consulta.isLoading?<p className="text-[12px] text-[#6E6E73]">Cargando notas…</p>:consulta.isError?<AvisoBanner variante="error">{consulta.error.message}</AvisoBanner>:!consulta.data?.length?<p className="text-[12px] text-[#6E6E73]">No hay notas guardadas para este período.</p>:consulta.data.map(n=><article key={n.id} className="py-4 border-b border-black/10 text-[12px]">
    <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">Nota {n.numero}. {n.titulo}</h3>{puedeEditar&&<div className="flex shrink-0 gap-3"><button type="button" className="underline underline-offset-2" onClick={()=>abrir(n)}>Editar</button>{!n.generada&&<button type="button" className="text-[#6E6E73] underline underline-offset-2" onClick={()=>setEliminar(n)}>Eliminar</button>}</div>}</div>
    {n.cuentas.length>0&&<div className="flex flex-wrap gap-x-5 gap-y-1 my-2 text-[#6E6E73]"><span>Cuentas: {n.cuentas.join(', ')}</span><span>{periodo.slice(0,4)}: S/ {importe(n.importeActual)}</span><span>{Number(periodo.slice(0,4))-1}: S/ {importe(n.importeAnterior)}</span></div>}
    <p className="whitespace-pre-wrap mt-2 leading-relaxed">{n.contenido}</p>{n.detalle&&<DetalleNota detalle={n.detalle} periodo={periodo}/>}
   </article>)}
  </div>
  <VentanaModal isOpen={!!borrador} onClose={cerrar} titulo={borrador?.id?'Editar nota':'Nueva nota'} ancho="lg">
   {borrador&&<form onSubmit={guardar} className="space-y-3 text-[12px]">
    <div className="grid grid-cols-[90px_1fr] gap-3"><label>Número<input type="number" required min={1} max={9999} value={borrador.numero} onChange={e=>cambiar('numero',Number(e.target.value))} className={control}/></label><label>Título<input required maxLength={160} value={borrador.titulo} onChange={e=>cambiar('titulo',e.target.value)} className={control}/></label></div>
    <label className="block">Contenido<textarea required rows={9} maxLength={30000} value={borrador.contenido} onChange={e=>cambiar('contenido',e.target.value)} className={control}/></label>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label>Cuentas o prefijos (opcional)<input readOnly={borrador.version===0} value={cuentasTexto} onChange={e=>{setCuentasTexto(e.target.value);setIsFormDirty(true);}} placeholder="Ej.: 10, 12, 4212" className={control}/></label><label>Presentación del saldo<SelectorEmergente value={borrador.naturaleza} onChange={e=>cambiar('naturaleza',e.target.value)} className={control}><option value="DEUDORA">Deudor: Debe menos Haber</option><option value="ACREEDORA">Acreedor: Haber menos Debe</option></SelectorEmergente></label></div>
    {errorFormulario&&<AvisoBanner variante="error">{errorFormulario}</AvisoBanner>}
    <div className="flex justify-end gap-2 pt-2"><button type="button" disabled={guardando} onClick={cerrar} className="px-3 py-2 border border-black/15 rounded-md">Cancelar</button><button type="submit" disabled={guardando||!puedeEditar} className="px-3 py-2 bg-[#1D1D1F] text-white rounded-md disabled:opacity-40">{guardando?'Guardando…':'Guardar nota'}</button></div>
   </form>}
  </VentanaModal>
  <VentanaModal isOpen={!!eliminar} onClose={()=>{if(!guardando)setEliminar(null);}} titulo="Eliminar nota" ancho="sm"><p className="text-[12px]">Se eliminará la nota {eliminar?.numero}: {eliminar?.titulo}.</p><div className="flex justify-end gap-2 mt-4 text-[12px]"><button type="button" disabled={guardando} onClick={()=>setEliminar(null)} className="px-3 py-2 border border-black/15 rounded-md">Cancelar</button><button type="button" disabled={guardando} onClick={()=>{void borrar();}} className="px-3 py-2 bg-[#1D1D1F] text-white rounded-md">Eliminar nota</button></div></VentanaModal>
 </div>;
}
