import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { demoraSincronizacionLaboral } from './estadoSincronizacionLaboral';

export interface RegistroLaboralSunat {
 id: string; hash: string; datos: Record<string, any>; revisado: boolean;
 trabajador_id?: string; contabilizado: boolean; presente: boolean;
}
interface Props {
 empresaId: string; tipo: 'TREGISTRO' | 'HONORARIOS'; periodo?: string;
 onRevisar?: (registro: RegistroLaboralSunat) => void;
}
export function SincronizacionLaboralSunat({empresaId,tipo,periodo='',onRevisar}: Props) {
 const qc=useQueryClient();
 const [automatico,setAutomatico]=useState(true);
 const [pagina,setPagina]=useState(0);
 const [busqueda,setBusqueda]=useState('');
 const [ultimoIntento,setUltimoIntento]=useState(0);
 const key=['laboralSunat',empresaId,tipo,periodo];
 const url=`/empresas/${empresaId}/laboral-sunat/${tipo}`;
 const consulta=useQuery({queryKey:key,queryFn:async()=>{
  const r:any=await apiClient.get(url,{params:{periodo}}); return r.data as {registros:RegistroLaboralSunat[];consulta:any};
 },enabled:Boolean(empresaId),retry:false,
 refetchInterval:q=>['CONSULTANDO','APLICANDO'].includes(q.state.data?.consulta?.estado)?2000:false});
 const sync=useMutation({mutationFn:async()=>{
  const r:any=await apiClient.post(url+'/sincronizar',{periodo},{timeout:175000}); return {data:r.data,key};
 },onMutate:()=>setUltimoIntento(Date.now()),onSuccess:resultado=>qc.setQueryData(resultado.key,resultado.data),onSettled:()=>qc.invalidateQueries({queryKey:['laboralSunat']})});
 useEffect(()=>{setPagina(0);setBusqueda('');setUltimoIntento(0);sync.reset();},[empresaId,tipo,periodo]);
 useEffect(()=>{
  if (!automatico || !consulta.isSuccess || sync.isPending) return;
  const demora=demoraSincronizacionLaboral(consulta.data?.consulta,consulta.dataUpdatedAt,ultimoIntento,Date.now());
  if(demora===null) return;
  const siguiente=Date.now()+demora;
  const revisar=()=>{if(document.visibilityState==='visible' && Date.now()>=siguiente) sync.mutate();};
  const timer=setTimeout(revisar,demora);
  document.addEventListener('visibilitychange',revisar);
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',revisar);};
 },[automatico,consulta.data,consulta.dataUpdatedAt,consulta.isSuccess,sync.isPending,ultimoIntento]);
 const registros=consulta.data?.registros || [];
 const filtrados=registros.filter(r=>JSON.stringify(r.datos).toLowerCase().includes(busqueda.toLowerCase()));
 const titulo=tipo==='TREGISTRO' ? 'T-Registro · Padrón SUNAT' : `Honorarios recibidos · SUNAT · ${periodo}`;
 const mensaje=(sync.error || consulta.error) as Error | null;
 const estado=consulta.data?.consulta;
 const estados:Record<string,string>={
  REPORTE_TREGISTRO_NO_DISPONIBLE:'SUNAT todavía no entregó el reporte de T-Registro. Se consultará nuevamente; la constancia de alta PDF está disponible como respaldo.',
  TREGISTRO_OPCION_NO_DISPONIBLE:'No se encontró la opción de descarga en el menú SOL. Revise los permisos de T-Registro del usuario configurado.',
  CAPTCHA_REQUERIDO:'SUNAT solicita CAPTCHA. Ingrese al portal SOL manualmente y vuelva a intentar después de la pausa de seguridad.',
  CREDENCIALES_RECHAZADAS:'SUNAT rechazó las credenciales SOL. Revise la conexión de esta empresa.',
  NAVEGADOR_NO_ENCONTRADO:'La última consulta no encontró Chrome o Edge. Se reintentará automáticamente con la configuración actualizada.'
 };
 const enCurso=['CONSULTANDO','APLICANDO'].includes(estado?.estado) && Number(estado?.esperar_ms)>0;
 const btn='px-3 py-1.5 border border-black/10 rounded-md text-[12px] hover:bg-black/[0.04] disabled:opacity-40';
 return <section className="rounded-lg border border-black/10 bg-white text-[#1D1D1F] p-4 space-y-3" aria-label={titulo}>
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div><h3 className="font-semibold text-[13px]">{titulo}</h3>
    <p className="text-[12px] text-[#6E6E73] mt-1">Descarga real con la conexión SOL de esta empresa. Pendiente de revisión; no genera asientos ni recalcula planillas.</p>
   </div>
   <button className={btn+' inline-flex items-center gap-2'} disabled={sync.isPending || enCurso} onClick={()=>sync.mutate()}>
    <RefreshCw size={14} className={sync.isPending || enCurso?'animate-spin':''}/>{sync.isPending || enCurso?'Consultando SUNAT…':'Sincronizar desde SUNAT'}
   </button>
  </div>
  <div className="flex flex-wrap gap-4 text-[12px] text-[#6E6E73]">
   <label className="flex items-center gap-2"><input type="checkbox" checked={automatico} onChange={e=>setAutomatico(e.target.checked)}/>Actualizar automáticamente cada 5 min mientras esta vista esté visible</label>
   <span>{estado?.consultado_en ? `Última descarga: ${new Date(estado.consultado_en).toLocaleString('es-PE')}` : 'Sin descarga confirmada'}</span>
   {estado?.proxima_consulta && <span>Próxima consulta disponible: {new Date(estado.proxima_consulta).toLocaleTimeString('es-PE')}</span>}
  </div>
  {mensaje && <p role="alert" className="text-[12px] border-l-2 border-amber-500 pl-3">{mensaje.message} {['CAPTCHA_REQUERIDO','CREDENCIALES_RECHAZADAS'].includes(estado?.estado)?'Revise el acceso SOL y vuelva a intentar cuando finalice la pausa de seguridad.':'La actualización automática volverá a intentar en el próximo intervalo disponible.'}</p>}
  {enCurso && <p role="status" className="text-[12px]">Hay una consulta o revisión en curso. Los resultados se actualizarán automáticamente al terminar.</p>}
  {estado && !['COMPLETADO','CONSULTANDO','APLICANDO','SIN_CONSULTA'].includes(estado.estado) && !mensaje && <p role="status" className="text-[12px]">{estados[estado.estado] || 'No se pudo completar la última descarga. Se reintentará automáticamente en el próximo intervalo.'}</p>}
  <div className="flex flex-wrap items-center gap-3"><input aria-label="Buscar en descarga SUNAT" placeholder="Buscar documento o nombre…" value={busqueda} onChange={e=>{setBusqueda(e.target.value);setPagina(0);}} className="border border-black/10 rounded-md px-3 py-1.5 text-[12px] w-full sm:w-72"/><span className="text-[12px] text-[#6E6E73]">{filtrados.length} registros disponibles</span></div>
  <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-[12px] text-left">
   <thead className="bg-black/[0.03] text-[#6E6E73]"><tr>{['Documento','Nombre',tipo==='TREGISTRO'?'Situación / ingreso':'Emisión / importe','Revisión',''].map((h,i)=><th key={i} className="p-2 font-medium">{h}</th>)}</tr></thead>
   <tbody>{filtrados.slice(pagina*25,pagina*25+25).map(r=>{
    const d=r.datos; const anulado=tipo==='HONORARIOS' && (d.es_anulado || !['RH','RHE','RECIBO POR HONORARIOS','02'].includes(d.tipo_doc));
    return <tr key={r.id} className="border-b border-black/[0.06]">
     <td className="p-2 font-mono">{tipo==='TREGISTRO'?d.num_doc:`${d.serie}-${d.numero}`}<div className="text-[11px] text-[#6E6E73]">{d.nro_doc_emisor}</div></td>
     <td className="p-2">{tipo==='TREGISTRO'?`${d.ape_pat} ${d.ape_mat}, ${d.nombres}`:d.razon_emisor}{d.fuente==='CONSTANCIA_PDF' && <div className="text-[11px] text-[#6E6E73]">Respaldo · Constancia de alta PDF</div>}</td>
     <td className="p-2">{tipo==='TREGISTRO'?`${d.estado} · ${d.fecha_ingreso || 'Sin fecha'}`:`${d.fecha_emision} · ${d.moneda} ${d.renta_bruta.toFixed(2)}`}<div className="text-[11px] text-[#6E6E73]">{tipo==='HONORARIOS'?`${d.estado} · Retención ${d.impuesto_renta.toFixed(2)}`:d.regimen_pensionario}</div></td>
     <td className="p-2">{!r.presente?'No confirmado en última descarga':r.contabilizado?'Ya registrado en contabilidad':anulado?'Revisar estado / tipo de documento':r.revisado?'Aplicado al padrón':'Pendiente de revisión'}</td>
     <td className="p-2 text-right">{onRevisar && <button className={btn} disabled={!r.presente || r.contabilizado || anulado} onClick={()=>onRevisar(r)}>Revisar</button>}</td>
    </tr>;
   })}</tbody>
  </table></div>
  {!consulta.isLoading && !registros.length && <p className="text-[12px] text-[#6E6E73]">No hay registros descargados. Consulte el estado de la última descarga.</p>}
  {filtrados.length>25 && <div className="flex justify-end items-center gap-3 text-[12px]"><button className={btn} disabled={pagina===0} onClick={()=>setPagina(p=>p-1)}>Anterior</button><span>Página {pagina+1} de {Math.ceil(filtrados.length/25)}</span><button className={btn} disabled={(pagina+1)*25>=filtrados.length} onClick={()=>setPagina(p=>p+1)}>Siguiente</button></div>}
 </section>;
}
