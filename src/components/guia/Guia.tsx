import React,{createContext,useContext,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ArrowRight, RefreshCw, Link2, CircleCheck} from 'lucide-react';
import {apiClient} from '../../api/client';
import {ConfiguracionSunatEmpresa} from '../sire/ConfiguracionSunatEmpresa';
import {VentanaModal} from '../ui/VentanaModal';
import type {EmpresaCliente} from '../../types';

export const Guia=createContext({guiada:true,destino:'',ir:(_id:string,_destino='')=>{},laboral:false});
export const useGuia=()=>useContext(Guia);
type Opcion=[string,string,string?];
const compras:Opcion[]=[['reg-compras','Traer compras de SUNAT','IMPORTAR'],['sire-prop-compras','Revisar propuesta RCE'],['centro-reportes','Ver registro de compras','COMPRAS']];
const ventas:Opcion[]=[['reg-ventas','Traer ventas de SUNAT','IMPORTAR'],['sire-prop-ventas','Revisar propuesta RVIE'],['centro-reportes','Ver registro de ventas','VENTAS']];
const trabajadores:Opcion[]=[['trabajadores','Traer trabajadores de SUNAT o importar constancia'],['t-registro','Preparar archivos de T-Registro']];
const planillas:Opcion[]=[['planilla-mensual','Consultar PLAME presentada','PLAME'],['planilla-mensual','Preparar planilla mensual'],['exportar-plame','Preparar PLAME para declarar']];
const cierre:Opcion[]=[['consolidar-mes','Registrar consolidación en el Diario'],['cierre-mensual','Cerrar y bloquear período']];
const flujos:Record<string,Opcion[]>={'trabajadores':trabajadores,'t-registro':trabajadores,'planilla-mensual':planillas,'exportar-plame':planillas,
 'sire-prop-compras':compras,'sire-prop-ventas':ventas,'consolidar-mes':cierre,'cierre-mensual':cierre};

export function Enlaces({items,actual=''}:{items:Opcion[];actual?:string}){
 const {ir,laboral}=useGuia();
 return <div className="guia-links">{items.map(([id,texto,op])=>id===actual||op==='PLAME'&&!laboral?null:
  <button type="button" key={id+op} onClick={()=>ir(id,op)}>{texto}<ArrowRight size={13}/></button>)}</div>;
}
export function RutaTarea({id}:{id:string}){
 const items=flujos[id];
 if(!items)return null;
 return <div className="guia-ruta">
 {items===cierre?<span>Consolidar registra un asiento en el Diario. Cerrar bloquea modificaciones del mes.</span>:
 items===planillas?<span>Consultar trae declaraciones de SOL sin crear asientos. Exportar prepara archivos para el PDT.</span>:
 items===trabajadores?<span>Traer actualiza el padrón para revisión en Trabajadores. Preparar genera archivos para cargar en T-Registro.</span>:
 <span>Descargar, revisar y contabilizar son pasos distintos. El reemplazo se usa para corregir una propuesta.</span>}
 <Enlaces items={items} actual={id}/></div>;
}
export function PasosSire({venta}:{venta:boolean}){
 return <Enlaces items={(venta?ventas:compras).slice(1).concat([['sire-conciliador','Conciliar con SIRE']])}/>;
}
type Resumen={
 empresa:string;periodo:string;configurada:boolean;laboral:boolean;cierre:string|null;planilla:string|null;asientos_planilla:number;
 operaciones:Record<string,{registros:number;contabilizados:number}>|null;
 fuentes:Record<string,{estado:string;fecha:string|null;total:number}>|null;
};
const fecha=(f:string)=>new Date(f).toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'});
export function InicioMes({empresa,periodo,centro,conectado,alternar,admin,tc}:{empresa:EmpresaCliente;periodo:string;centro:boolean;conectado:boolean;alternar:()=>void;admin:boolean;tc:string}){
 const {guiada,ir,laboral}=useGuia();
 const [configurar,abrir]=useState(false);
 const mensual=/^20\d\d-(0[1-9]|1[0-2])$/.test(periodo);
 const q=useQuery<Resumen>({queryKey:['inicio-mes',empresa.id,periodo,laboral],enabled:conectado&&mensual&&(guiada||centro),
   queryFn:async()=>{
    const r=(await apiClient.get('/empresas/'+empresa.id+'/resumen-mes',{params:{periodo}})).data;
    if(r?.empresa!==empresa.id||r?.periodo!==periodo)throw Error('Resumen no disponible');
    return r;
   },staleTime:0,retry:false,refetchOnWindowFocus:false,gcTime:0});
 const r=q.isError||q.isFetching?undefined:q.data;
 if(!guiada&&!centro)return <div className="guia-prof"><button onClick={()=>ir('centro-sunat')}>Centro SUNAT</button><button onClick={alternar}>Activar inicio guiado</button></div>;
 const datos=(k:string)=>{
  if(!r)return '—';
  const a=r.operaciones?.[k];
  return !a?'Sin registros':a.contabilizados+' de '+a.registros+' con asiento contabilizado · '+(a.registros-a.contabilizados)+' por revisar';
 };
 const fuente=(k:string)=>{
  if(!r)return '—';
  const f=r.fuentes?.[k];
  if(!f)return 'Sin consulta guardada';
  const activo=['GUARDADA','COMPLETADO'].includes(f.estado);
  return (activo?f.total+(k==='PLAME'?' órdenes del año':' registros'):(f.estado==='CONSULTANDO'?'En consulta':'Revisar consulta'))+(f.fecha?' · '+fecha(f.fecha):'');
 };
 const filas:[string,string,string,Opcion[]][]=[
  ['Compras',datos('COMPRAS'),fuente('COMPRAS'),compras],
  ['Ventas',datos('VENTAS'),fuente('VENTAS'),ventas]
 ];
 if(laboral&&(!r||r.laboral))filas.push(
  ['Honorarios',datos('HONORARIOS'),fuente('HONORARIOS'),[['recibos-honorarios','Consultar recibos'],['centro-reportes','Ver registro','HONORARIOS']]],
  ['T-Registro','Padrón de la empresa',fuente('TREGISTRO'),trabajadores],
  ['Planillas',r?(r.planilla||'Sin cálculo local')+' · '+r.asientos_planilla+(r.asientos_planilla===1?' asiento de planilla':' asientos de planilla'):'—',fuente('PLAME'),planillas]);
 filas.push(['Tipo de cambio',tc,'Cotización del día',[['tbl-tipo-cambio','Consultar tipos de cambio']]]);
 return <section className="guia-inicio" aria-label="Resumen de trabajo">
 <div className="guia-inner">
 <header><div><small>{periodo} · {empresa.razonSocial}</small><h1>{centro?'Centro de sincronización SUNAT':'Trabajo del mes'}</h1></div>
 <div className="guia-links">{!centro&&<button onClick={alternar}>Usar modo profesional</button>}
 <button disabled={!mensual||q.isFetching||!conectado} onClick={()=>q.refetch()}><RefreshCw size={14}/>Actualizar</button></div></header>
 {!mensual?<p>Selecciona un mes para consultar su avance.</p>:!conectado?<p>Vista local. Los indicadores requieren conexión al estudio.</p>:q.isError?<p role="alert">No se pudo consultar este período. Usa Actualizar para reintentar.</p>:q.isFetching?<p role="status">Consultando registros…</p>:null}
 <div className="guia-config">{r?.configurada?<CircleCheck size={17}/>:<Link2 size={17}/>}
 <strong>{!r?'Conexión SUNAT':r.configurada?'Conexión real configurada':'Configuración SUNAT pendiente'}</strong>
 {admin&&<button onClick={()=>abrir(true)}>{r?.configurada?'Revisar configuración':'Continuar configuración'}</button>}
 <button onClick={()=>ir('estado-conexion-sunat')}>Estado de conexión</button>
 {!centro&&<button onClick={()=>ir('centro-sunat')}>Abrir Centro SUNAT</button>}</div>
 <p>{centro?'Elige una tarea y confirma la consulta en su pantalla. Las propuestas guardadas pueden proceder de un ZIP o de SUNAT.':'Abre una tarea para continuar. La columna del ERP incluye los documentos vigentes del mes, sin anulados.'}</p>
 <div className="guia-list"><div className="guia-row guia-head"><span>Tarea</span><span>En el ERP</span><span>Última información guardada</span><span>Acciones</span></div>
 {filas.map(([nombre,estado,consulta,items])=><div key={nombre} className="guia-row"><strong>{nombre}</strong><span>{estado}</span><span>{consulta}</span><Enlaces items={items}/></div>)}</div>
 {!centro&&<div className="guia-fin"><strong>Período {r?.cierre?.toLowerCase()||periodo}</strong>
 <Enlaces items={[[ 'control-calidad','Revisar pendientes'],['conciliacion-bancaria','Conciliar bancos'],['estado-situacion','Estados financieros'],['cierre-mensual','Comprobar cierre']]}/></div>}
 {configurar&&admin&&<VentanaModal isOpen onClose={()=>abrir(false)} titulo="Conexión SUNAT de la empresa"><ConfiguracionSunatEmpresa empresa={empresa} onGuardado={()=>{abrir(false);void q.refetch();}}/></VentanaModal>}
 </div></section>;
}
