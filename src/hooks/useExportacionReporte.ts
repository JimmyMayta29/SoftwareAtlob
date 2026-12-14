import {useEffect,useRef,useState} from 'react';
import {crearTrabajoExportacion,type PeticionExportacion} from '../services/reports/exportacionAsincrona';
export function useExportacionReporte(contexto:string){
 const trabajo=useRef<ReturnType<typeof crearTrabajoExportacion>|null>(null),[generando,setGenerando]=useState(false),[error,setError]=useState('');
 const cancelar=()=>{trabajo.current?.cancelar();trabajo.current=null;setGenerando(false);};
 useEffect(()=>{setError('');setGenerando(false);return()=>{trabajo.current?.cancelar();trabajo.current=null;};},[contexto]);
 const descargar=async(peticion:PeticionExportacion,nombre:string)=>{
  if(trabajo.current)return;setError('');setGenerando(true);
  let actual:ReturnType<typeof crearTrabajoExportacion>|null=null;
  try{
   actual=crearTrabajoExportacion(peticion);trabajo.current=actual;const r=await actual.promesa;
   if(trabajo.current!==actual)return;
   const url=URL.createObjectURL(new Blob([r.buffer],{type:r.mime})),a=document.createElement('a');a.href=url;a.download=nombre;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e:any){if(actual===trabajo.current&&e.name!=='AbortError')setError(e.message||'No se pudo generar el reporte.');}
  finally{if(trabajo.current===actual){trabajo.current=null;setGenerando(false);}}
 };
 return {generando,error,descargar,cancelar};
}
