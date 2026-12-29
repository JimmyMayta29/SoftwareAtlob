import {useGuia} from '../guia/Guia';
import React,{useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {Download,RefreshCw,ArrowLeft} from 'lucide-react';
import {apiClient} from '../../api/client';
import {VentanaModal} from '../ui/VentanaModal';
import './plameSol.css';

type Totales={ingresos:number;descuentos:number;neto:number;aportes:number};
type Orden={periodo:string;fecha:string;orden:string;personas:number;totales:Totales;vigente:boolean;ambigua:boolean;asiento?:string;local:boolean;conciliar:boolean};
type Resumen={consulta:null|{estado:string;consultado_en?:string;espera:number;mensaje?:string};declaraciones:Orden[]};
type Persona=Totales & {documento:string;nombre?:string;lineas:{codigo:string;devengado:number;pagado:number;base:number;importe:number}[]};
const dinero=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const importe=(n:number)=>dinero.format(n/100);
const fecha=(f:string)=>f.split('-').reverse().join('/');
const campos=['ingresos','descuentos','neto','aportes'] as const;
const montos=(obj:Totales)=>campos.map(k=><td key={k}>{importe(obj[k])}</td>);
const cabeceras=<><th>Ingresos</th><th>Descuentos</th><th>Neto</th><th>Aportes</th></>;

export function usePlameSol(empresa:string,mes:string,activo:boolean){
 const anio=mes.slice(0,4);
 const url='/empresas/'+empresa+'/plame-sol/'+anio;
 const historial=useQuery<Resumen>({
   queryKey:['plameSol',empresa,anio],enabled:activo&&/^20\d\d$/.test(anio),
   queryFn:async()=>(await apiClient.get(url)).data,retry:false,
   refetchInterval:q=>q.state.data?.consulta?.estado==='CONSULTANDO'?3000:false
 });
 const actual=historial.data?.declaraciones.find(d=>d.periodo===mes&&d.vigente);
 return {historial,url,actual,anio,mes,empresaId:empresa};
}

type Propuesta={
 periodo:string;orden:string;fecha:string;total:number;neto:number;revision:string;avisos:string[];
 totalDestino:number;destino:Propuesta['lineas'];
 lineas:{cuenta:string;denominacion:string;detalle:string;debe:number;haber:number}[];
};

export function PlanillaDeclarada({url,fila}:{url:string;fila:Orden}){
 const detalle=useQuery<{trabajadores:Persona[]}>({queryKey:['detallePlame',url,fila.orden],
   queryFn:async()=>(await apiClient.get(url+'/'+fila.orden)).data,retry:false,gcTime:0});
 return <section className="plame-sol plame-mes">
     <strong>PLAME presentada · {fila.periodo} · Orden {fila.orden} · Solo lectura</strong>
     {detalle.isLoading&&<p>Verificando el anexo…</p>}
     {detalle.isError&&<p role="alert">No se pudo validar el detalle de esta orden.</p>}
     {detalle.data&&<div className="plame-tabla"><table>
      <thead><tr><th>Trabajador y documento</th>{cabeceras}</tr></thead>
      <tbody>{detalle.data.trabajadores.map(t=><tr key={t.documento}>
       <td><details><summary>{t.nombre||'Sin ficha'} · {t.documento}</summary>
       <table><thead><tr><th>Código</th><th>Devengado</th><th>Pagado</th><th>Base</th><th>Importe</th></tr></thead>
       <tbody>{t.lineas.map(l=><tr key={l.codigo}><td>{l.codigo}</td><td>{importe(l.devengado)}</td><td>{importe(l.pagado)}</td><td>{importe(l.base)}</td><td>{importe(l.importe)}</td></tr>)}</tbody></table>
       </details></td>{montos(t)}</tr>)}</tbody>
       <tfoot><tr><th>Total del mes</th>{montos(fila.totales)}</tr></tfoot>
     </table></div>}
 </section>;
}

function VistaAsiento({datos}:{datos:Propuesta}){
 return <>
   <p>Subdiario 07 · {fecha(datos.fecha)} · Neto por pagar S/ {importe(datos.neto)}</p>
   {datos.avisos.map(a=><p className="plame-observacion" key={a}>{a}</p>)}
   {[{filas:datos.lineas,total:datos.total,titulo:'Planilla · 07'},{filas:datos.destino,total:datos.totalDestino,titulo:'Destino · 10'}].map(({filas,total,titulo})=>filas?.length>0&&<section key={titulo}>
   <strong>{titulo}</strong>
   <div className="plame-tabla"><table className="plame-detalle">
    <thead><tr><th>Cuenta</th><th>Denominación</th><th>Concepto o trabajador</th><th>Debe</th><th>Haber</th></tr></thead>
    <tbody>{filas.map((l,i)=><tr key={i}>
     <td>{l.cuenta}</td><td>{l.denominacion}</td><td>{l.detalle}</td>
     <td>{l.debe?importe(l.debe):'—'}</td><td>{l.haber?importe(l.haber):'—'}</td>
    </tr>)}</tbody>
    <tfoot><tr><th colSpan={3}>Total S/</th><th>{importe(total)}</th><th>{importe(total)}</th></tr></tfoot>
   </table></div></section>)}
 </>;
}

export function PlameSol({datos,empresa}:{datos:ReturnType<typeof usePlameSol>;empresa:string}){
 const {historial,url,anio,actual,mes}=datos;
 const {destino}=useGuia();
 const [abierto,abrir]=useState(destino==='PLAME');
 const [fila,elegir]=useState<Orden>();
 const [aviso,mensaje]=useState('');
 const estado=historial.data?.consulta;
 const filas=historial.data?.declaraciones;
 const vigentes=filas?.filter(r=>r.vigente);
 const sync=useMutation({
   mutationFn:async()=>{mensaje('');return (await apiClient.post(url+'/sincronizar',{})).data;},
   onSuccess:async data=>{
     const r=await historial.refetch();
     if(!data.iniciado && r.data?.consulta?.estado!=='CONSULTANDO')mensaje('Hay otra consulta o una pausa de seguridad. Vuelva a intentarlo más tarde.');
   },
   onError:()=>mensaje('No se pudo iniciar la sincronización. Revise la conexión.')
 });
 const [propuesta,verPropuesta]=useState<Orden>();
 const [comprobante,mostrarComprobante]=useState('');
 const cache=useQueryClient();
 const asiento=useQuery<Propuesta>({
   queryKey:['asientoPlame',url,propuesta?.orden],enabled:abierto&&!!propuesta,
   queryFn:async()=>(await apiClient.get(url+'/'+propuesta!.orden+'/asiento')).data,
   retry:false,gcTime:0,refetchOnWindowFocus:false,refetchOnReconnect:false
 });
 const publicar=useMutation({
   mutationFn:async(p:Propuesta)=>(await apiClient.post(url+'/'+p.orden+'/contabilizar',{revision:p.revision})).data,
   retry:false,
   onSuccess:r=>{
     mostrarComprobante(r.periodo+' · Asiento '+r.numero+' contabilizado'+(r.destinoNumero?' · Destino '+r.destinoNumero:'')+(r.cuo?' · '+r.cuo:''));
     verPropuesta(undefined);
     void historial.refetch();
     void cache.invalidateQueries({predicate:q=>q.queryKey.includes(datos.empresaId)&&q.queryKey[0]!=='plameSol'});
   },
   onError:(e:Error)=>{mensaje(e.message);void historial.refetch();}
 });
 function volver(){
   if(publicar.isPending)return;
   verPropuesta(undefined);elegir(undefined);mensaje('');mostrarComprobante('');
 }
 const ocupado=sync.isPending||estado?.estado==='CONSULTANDO';
 async function descargar(r:Orden){
   try{
     const zip=await apiClient.get(url+'/'+r.orden+'?zip=1',{responseType:'blob'}) as unknown as Blob;
     if(!(zip instanceof Blob))throw Error();
     const a=document.createElement('a');
     a.href=URL.createObjectURL(zip);a.download='0601-'+r.periodo+'-'+r.orden+'.zip';a.click();
     setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   }catch{mensaje('No se pudo descargar el ZIP validado.');}
 }
 return <>
   <button type="button" className="plame-abrir" onClick={()=>abrir(true)}>PLAME SUNAT {ocupado?'· Consultando…':actual?.asiento?'· Asiento '+actual.asiento:actual?'· '+mes:''}</button>
   <VentanaModal abierto={abierto} onCerrar={()=>{if(!publicar.isPending){volver();abrir(false);}}} ancho="2xl"
    titulo={'Planilla electrónica · Formulario 0601 · '+anio} subtitulo={empresa}>
    <section className="plame-sol">
     <div className="plame-barra">
      {propuesta?<><button disabled={publicar.isPending} onClick={volver}><ArrowLeft size={15}/> Historial</button>
      <strong>Asiento de planilla · {propuesta.periodo} · Orden {propuesta.orden}</strong></>:
      fila?<><button onClick={volver}><ArrowLeft size={15}/> Historial</button>
      <strong>{fila.periodo} · Orden {fila.orden} · {fecha(fila.fecha)}</strong>
      <button onClick={()=>descargar(fila)}><Download size={15}/> ZIP original</button></>:
      <><button className="plame-accion" disabled={ocupado||historial.isError||historial.isLoading} onClick={()=>sync.mutate()}>
        <RefreshCw size={15}/>{ocupado?'Consultando SOL…':'Sincronizar '+anio+' desde SUNAT'}</button>
       <button disabled={historial.isFetching} onClick={()=>historial.refetch()}>Actualizar vista</button>
       {estado?.consultado_en&&<span>Última consulta válida · {new Date(estado.consultado_en).toLocaleString('es-PE',{timeZone:'America/Lima'})}</span>}</>}
     </div>
     <div role="status">
      {comprobante&&<p className="plame-exito">{comprobante}</p>}
      {ocupado&&<p>Puede cerrar esta ventana. Se están descargando y conciliando las declaraciones del ejercicio.</p>}
      {historial.isError&&<p role="alert">No se pudo leer el historial. Compruebe el acceso a esta empresa.</p>}
      {(aviso||estado?.mensaje)&&<p role="alert">{aviso||estado?.mensaje}</p>}
     </div>
     {propuesta?<div>
      {asiento.isLoading&&<p>Verificando el ZIP…</p>}
      {asiento.error&&<p role="alert">{asiento.error.message}</p>}
      {asiento.data&&<>
       <VistaAsiento datos={asiento.data}/>
       <div className="plame-confirmar">
        <button disabled={publicar.isPending} onClick={volver}>Cancelar</button>
        <button className="plame-accion" disabled={ocupado||publicar.isPending||!!aviso||asiento.isFetching||asiento.isError}
          onClick={()=>publicar.mutate(asiento.data)}>
          {publicar.isPending?'Registrando…':'Contabilizar '+propuesta.periodo}
        </button>
       </div>
      </>}
     </div>:!fila?<><p>Seleccione la orden para ver la planilla. Importes en soles.</p>
     {historial.isLoading&&<p>Cargando historial…</p>}
     {filas?.length===0&&!ocupado&&<p>{estado?.estado==='COMPLETADO'?'SUNAT no devolvió declaraciones para este ejercicio.':'Sin declaraciones guardadas para este ejercicio.'}</p>}
     {!!filas?.length&&<div className="plame-tabla"><table className="plame-historial">
       <thead><tr><th>Período</th><th>Presentación</th><th>Orden</th><th>Personas</th>{cabeceras}<th>Estado</th><th>Acciones</th></tr></thead>
       <tbody>{filas.map(r=><tr key={r.orden} data-actual={r.periodo===mes&&r.vigente}>
        <td>{r.periodo}</td><td>{fecha(r.fecha)}</td><td><button onClick={()=>elegir(r)} aria-label={'Ver detalle de la orden '+r.orden}>{r.orden}</button></td>
        <td>{r.personas}</td>{montos(r.totales)}
        <td>{r.ambigua?'Revisar fecha':!r.vigente?'Anterior':r.asiento?'Asiento '+r.asiento:r.conciliar?'Conciliar':r.local?'Planilla local':'Pendiente'}</td>
        <td><button onClick={()=>descargar(r)} aria-label={'Descargar ZIP '+r.orden}>ZIP</button>
         {r.vigente&&!r.asiento&&!r.conciliar&&!r.local&&<button className="plame-accion" disabled={ocupado||historial.isFetching}
          aria-label={'Generar asiento '+r.periodo} onClick={()=>{volver();verPropuesta(r);}}>Generar asiento</button>}
        </td>
       </tr>)}</tbody>
       <tfoot><tr><th colSpan={4}>{vigentes?.length} períodos incluidos</th>{campos.map(k=><th key={k}>{importe(vigentes!.reduce((a,r)=>a+r.totales[k],0))}</th>)}<th colSpan={2}/></tr></tfoot>
     </table></div>}
     </>:<>
     <PlanillaDeclarada url={url} fila={fila}/>
     </>}
    </section>
   </VentanaModal>
 </>;
}
