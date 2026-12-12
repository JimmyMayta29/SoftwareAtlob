import React, {useEffect,useRef,useState} from 'react';
import {Download,ShieldCheck,ArrowLeft,RefreshCw} from 'lucide-react';
import {useEmpresaPeriodo} from '../../context/EmpresaPeriodoContext';
import {useToast} from '../../context/ToastContext';
import {usePlanillas} from '../../hooks/useTesoreriaPlanilla';
import {tesoreriaPlanillaApi} from '../../api/tesoreriaPlanillaApi';
import {ExploradorArchivos} from '../planillas/ExploradorArchivos';
import {normalizarArchivosExportacion,bytesArchivo,type ArchivoExportado} from '../planillas/archivosPlame';
import {generarPlanillaGuardada} from '../planillas/generarPlanillaGuardada';
import '../planillas/exportadorPlame.css';
interface Props {onVolverPlanilla?:(periodo:string)=>void}
export const ExportarPlameView:React.FC<Props>=({onVolverPlanilla})=>{
 const {empresaActiva,periodo,setPeriodo}=useEmpresaPeriodo();
 const empresaId=empresaActiva?.id || '';
 const consulta=usePlanillas(empresaId,periodo);
 const planilla=consulta.data?.find(p=>p.empresaId===empresaId&&p.mes===periodo);
 const clave=[empresaId,periodo,planilla?.id,planilla?.version].join(':');
 const contextoRef=useRef(clave);contextoRef.current=clave;
 const secuencia=useRef(0);
 const [ocupado,setOcupado]=useState(false);
 const [validacion,setValidacion]=useState<any>(null);
 const [resultado,setResultado]=useState<{clave:string;exportacion:any;archivos:ArchivoExportado[]}|null>(null);
 const [seleccionado,setSeleccionado]=useState('');
 const [fallo,setFallo]=useState('');
 const {success,error}=useToast();
 useEffect(()=>{secuencia.current++;setOcupado(false);setValidacion(null);setResultado(null);setSeleccionado('');setFallo('');},[clave]);
 useEffect(()=>()=>{secuencia.current++;},[]);
 const generar=async()=>{
  if(!planilla||!empresaId||ocupado) return;
  const solicitud=++secuencia.current,origen=clave;
  const vigente=()=>contextoRef.current===origen&&secuencia.current===solicitud;
  setOcupado(true);setResultado(null);setValidacion(null);setFallo('');
  try {
   const generado=await generarPlanillaGuardada(tesoreriaPlanillaApi,{empresaId,mes:periodo,planillaId:planilla.id,version:planilla.version || 1},vigente);
   if(!vigente()) return;
   setValidacion({clave:origen,datos:generado.validacion});
   if(!generado.exportacion) return;
   const archivos=normalizarArchivosExportacion(generado.exportacion);
   setResultado({clave:origen,exportacion:generado.exportacion,archivos});setSeleccionado(archivos[0].nombre);
   success(`${archivos.length} archivos generados desde la planilla guardada.`,'PLAME');
  } catch(err:any) {
   if(!vigente()) return;
   const mensaje=err?.response?.data?.error || err.message || 'No se pudo generar el paquete PLAME.';
   setFallo(mensaje);error(mensaje,'Exportación PLAME');
   if(String(mensaje).includes('PLANILLA_ACTUALIZADA')) void consulta.refetch();
  } finally {if(vigente()) setOcupado(false);}
 };
 const actual=resultado?.clave===clave?resultado:null;
 const revision=planilla?.lineas.filter(l=>l.detalleCalculo?.revisado===true).length || 0;
 const val=validacion?.clave===clave?validacion.datos:null;
 const descargar=(nombre:string,bytes:Uint8Array<ArrayBuffer>,tipo:string)=>{
  const url=URL.createObjectURL(new Blob([bytes],{type:tipo}));
  const enlace=document.createElement('a');enlace.href=url;enlace.download=nombre;document.body.appendChild(enlace);enlace.click();enlace.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const descargarIndividual=(archivo:ArchivoExportado)=>{if(actual&&!ocupado) descargar(archivo.nombre,bytesArchivo(archivo),'text/plain');};
 return <div className="plame-pagina"><div className="plame-contenido">
  <div className="plame-contexto"><div>
   <p>{empresaActiva?`${empresaActiva.razonSocial} · RUC ${empresaActiva.ruc}`:'Seleccione una empresa'}</p>
   <h2>Exportar planilla a PLAME</h2><p>Valida la planilla guardada y prepara los archivos de importación del PDT 0601.</p>
  </div><div className="plame-acciones">
   {onVolverPlanilla&&<button type="button" onClick={()=>onVolverPlanilla(periodo)}><ArrowLeft size={14}/> Volver a planilla</button>}
   <button type="button" className="plame-generar" disabled={!planilla||consulta.isError||ocupado||consulta.isFetching} onClick={generar}><ShieldCheck size={15}/>{ocupado?'Validando y generando…':'Validar y generar'}</button>
   <button type="button" disabled={!actual||ocupado} onClick={()=>actual&&descargar(actual.exportacion.nombreArchivoZip,bytesArchivo({base64:actual.exportacion.zipBase64}),'application/zip')}><Download size={15}/> Descargar ZIP</button>
  </div></div>
  <div className="plame-estado"><label>Período <input aria-label="Período de exportación" type="month" value={periodo} onChange={e=>{if(e.target.value) setPeriodo(e.target.value);}}/></label>
   {consulta.isLoading?<span>Cargando planilla guardada…</span>:planilla?<><strong>{planilla.estado}</strong><span>{planilla.lineas.length} trabajadores</span><span>{revision}/{planilla.lineas.length} filas revisadas</span></>:<span>No hay una planilla guardada en este período.</span>}
   <button type="button" aria-label="Actualizar planilla guardada" disabled={ocupado||consulta.isFetching} onClick={()=>consulta.refetch()}><RefreshCw size={14}/></button>
  </div>
  {consulta.isError&&<div role="alert" className="plame-error">No se pudo leer la planilla guardada. Actualice la consulta antes de generar.</div>}
  {fallo&&<div role="alert" className="plame-error">{fallo}</div>}
  {val&&!val.valido&&<div role="alert" className="plame-error"><strong>Corrija la planilla antes de generar.</strong><ul>{(val.items || []).filter((i:any)=>i.severidad==='ERROR').map((i:any,n:number)=><li key={n}>{i.mensaje}</li>)}</ul></div>}
  {val?.totalAdvertencias>0&&<div className="plame-aviso">{(val.advertencias || []).join(' ')}</div>}
  {actual&&<p className="text-[11px] text-slate-500">Archivos del período {periodo}, generados desde los importes y la revisión guardados. Los archivos sin filas se conservan cuando la estructura corresponde.</p>}
  <ExploradorArchivos archivos={actual?.archivos || []} seleccionado={seleccionado} onSeleccionar={setSeleccionado} onDescargar={descargarIndividual}/>
  <p className="text-[11px] text-slate-500">Se generan .jor, .snl, .rem y .toc; .4ta se incluye cuando hay recibos pagados. El paquete de T-Registro se prepara en su módulo.</p>
 </div></div>;
};
