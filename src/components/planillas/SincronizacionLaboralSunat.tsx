import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { demoraSincronizacionLaboral } from './estadoSincronizacionLaboral';
import type { RegistroLaboralSunat } from './registrosLaborales';
export type { RegistroLaboralSunat } from './registrosLaborales';

export function useSincronizacionLaboralSunat(empresaId: string,tipo:'TREGISTRO'|'HONORARIOS',periodo='') {
 const qc=useQueryClient();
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
 useEffect(()=>{setUltimoIntento(0);sync.reset();},[empresaId,tipo,periodo]);
 useEffect(()=>{
  if (!consulta.isSuccess || sync.isPending) return;
  const demora=demoraSincronizacionLaboral(consulta.data?.consulta,consulta.dataUpdatedAt,ultimoIntento,Date.now());
  if(demora===null) return;
  const siguiente=Date.now()+demora;
  const revisar=()=>{if(document.visibilityState==='visible' && Date.now()>=siguiente) sync.mutate();};
  const timer=setTimeout(revisar,demora);
  document.addEventListener('visibilitychange',revisar);
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',revisar);};
 },[consulta.data,consulta.dataUpdatedAt,consulta.isSuccess,sync.isPending,ultimoIntento]);
 const mensaje=(sync.error || consulta.error) as Error | null;
 const estado=consulta.data?.consulta;
 const estados:Record<string,string>={
  REPORTE_TREGISTRO_NO_DISPONIBLE:'SUNAT prepara el reporte.',
  TREGISTRO_OPCION_NO_DISPONIBLE:'No se encontró la opción de descarga en el menú SOL. Revise los permisos de T-Registro del usuario configurado.',
  TREGISTRO_CONTROLES_NO_DISPONIBLES:'No se encontró el formulario de reportes de T-Registro.',
  CAPTCHA_REQUERIDO:'SUNAT solicita CAPTCHA. Ingrese al portal SOL manualmente y vuelva a intentar después de la pausa de seguridad.',
  CREDENCIALES_RECHAZADAS:'SUNAT rechazó las credenciales SOL. Revise la conexión de esta empresa.',
  NAVEGADOR_NO_ENCONTRADO:'La última consulta no encontró Chrome o Edge. Se reintentará automáticamente con la configuración actualizada.'
 };
 const enCurso=sync.isPending || ['CONSULTANDO','APLICANDO'].includes(estado?.estado) && Number(estado?.esperar_ms)>0;
 const aviso=mensaje?.message || (!enCurso && estado && !['COMPLETADO','CONSULTANDO','APLICANDO','SIN_CONSULTA'].includes(estado.estado)
  ? estados[estado.estado] || 'No se completó la descarga. Reintente la sincronización.' : '');
 return {registros:consulta.data?.registros || [],cargando:consulta.isLoading,enCurso,mensaje:aviso,sincronizar:()=>sync.mutate()};
}

export function BotonSincronizarSunat({sincronizacion}:{sincronizacion:ReturnType<typeof useSincronizacionLaboralSunat>}) {
 return <button type="button" disabled={sincronizacion.enCurso} onClick={sincronizacion.sincronizar}
  title="Sincronización automática cada cinco minutos mientras la vista esté visible"
  className="px-3 py-1.5 border border-black/10 rounded-md text-[12px] hover:bg-black/[0.04] disabled:opacity-40 inline-flex items-center gap-2">
  <RefreshCw size={14} className={sincronizacion.enCurso?'animate-spin':''}/>
  {sincronizacion.enCurso?'Consultando SUNAT…':'Sincronizar desde SUNAT'}
 </button>;
}

export function PaginacionLaboral({total,pagina,onChange}:{total:number;pagina:number;onChange:(pagina:number)=>void}) {
 if(total<=50) return null;
 const paginas=Math.ceil(total/50);
 const btn='px-3 py-1 border border-black/10 rounded-md disabled:opacity-40';
 return <nav aria-label="Páginas de registros" className="flex justify-end items-center gap-3 py-2 text-[12px]">
  <button type="button" className={btn} disabled={pagina===0} onClick={()=>onChange(pagina-1)}>Anterior</button>
  <span>{pagina+1} / {paginas}</span>
  <button type="button" className={btn} disabled={pagina+1>=paginas} onClick={()=>onChange(pagina+1)}>Siguiente</button>
 </nav>;
}
