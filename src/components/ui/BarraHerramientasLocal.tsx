import React from 'react';
import { Plus, Edit3, Ban, Printer, Download, RefreshCw } from 'lucide-react';
import { MenuAccionesDropdown, ItemMenuAccion } from './MenuAccionesDropdown';

export interface AccionBarraLocal {
  id: string;
  label: string;
  icono?: React.ComponentType<any>;
  primario?: boolean;
  secundaria?: boolean;
  destructor?: boolean;
  separadorAntes?: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}

export interface BarraHerramientasLocalProps {
  tituloModulo?: string;
  titulo?: string;
  subtitulo?: string;
  onNuevo?: () => void;
  labelNuevo?: string;
  onEditar?: () => void;
  onAnular?: () => void;
  onImprimir?: () => void;
  onExportar?: () => void;
  labelExportar?: string;
  onRefrescar?: () => void;
  deshabilitarEscritura?: boolean;
  motivoDeshabilitado?: string;
  accionesExtra?: React.ReactNode;
  derecha?: React.ReactNode;
  acciones?: AccionBarraLocal[];
  accionesSecundarias?: ItemMenuAccion[];
}

export function organizarAccionesBarra({acciones=[],accionesSecundarias=[],onNuevo,labelNuevo='Nuevo',onEditar,onAnular,onImprimir,onExportar,labelExportar='Exportar',onRefrescar,deshabilitarEscritura=false,motivoDeshabilitado='No disponible para el rol o estado del período actual'}:BarraHerramientasLocalProps):{visibles:AccionBarraLocal[];menu:ItemMenuAccion[]} {
  const ids=new Set<string>(),manejadores=new Set<()=>void>();
  const unica=(a:{id:string;onClick:()=>void})=>{
    if(ids.has(a.id)||manejadores.has(a.onClick))return false;
    ids.add(a.id);manejadores.add(a.onClick);return true;
  };
  const genericas:AccionBarraLocal[]=[];
  const escritura={disabled:deshabilitarEscritura,title:deshabilitarEscritura?motivoDeshabilitado:undefined};
  if(onNuevo)genericas.push({id:'nuevo',label:labelNuevo,icono:Plus,primario:!acciones.some(a=>a.primario),onClick:onNuevo,...escritura});
  if(onEditar)genericas.push({id:'editar',label:'Editar',icono:Edit3,onClick:onEditar,...escritura});
  if(onAnular)genericas.push({id:'anular',label:'Anular',icono:Ban,onClick:onAnular,destructor:true,...escritura});
  if(onImprimir)genericas.push({id:'imprimir',label:'Imprimir',icono:Printer,onClick:onImprimir,title:'Imprimir / Vista previa PDF'});
  if(onExportar)genericas.push({id:'exportar',label:labelExportar,icono:Download,onClick:onExportar});
  if(onRefrescar)genericas.push({id:'refrescar',label:'Actualizar',icono:RefreshCw,onClick:onRefrescar});
  const todas=[...acciones.map(a=>({...a,disabled:Boolean(a.disabled||(a.primario&&deshabilitarEscritura))})),...genericas].filter(unica);
  const candidatas=todas.filter(a=>!a.secundaria&&!a.destructor);
  const principal=candidatas.find(a=>a.primario);
  const elegidas=(principal?[principal,...candidatas.filter(a=>a!==principal)]:candidatas).slice(0,3);
  const elegidos=new Set(elegidas.map(a=>a.id));
  return {
    visibles:elegidas.map(a=>({...a,primario:a===principal})),
    menu:[...todas.filter(a=>!elegidos.has(a.id)),...accionesSecundarias.filter(unica)],
  };
}

export const BarraHerramientasLocal:React.FC<BarraHerramientasLocalProps>=(props)=>{
  const {tituloModulo,titulo,subtitulo,accionesExtra,derecha}=props;
  const tituloMostrar=tituloModulo||titulo||'';
  const {visibles,menu}=organizarAccionesBarra(props);
  return <section className="px-4 py-3 bg-white border-b border-black/[0.08] mb-3 min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="text-[14px] font-medium tracking-[-0.01em] text-[#1D1D1F] break-words">{tituloMostrar}</h2>
        {subtitulo&&<p className="text-[11.5px] text-[#6E6E73] mt-0.5">{subtitulo}</p>}
      </div>
      <div role="toolbar" aria-label={`Acciones de ${tituloMostrar||'este módulo'}`} className="flex flex-wrap items-center gap-2">
        {visibles.map(a=>{
          const Icono=a.icono;
          return <button key={a.id} type="button" disabled={a.disabled} title={a.title||a.label} onClick={a.onClick}
            className={`py-2 px-3 text-[12px] inline-flex items-center gap-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${a.primario?'bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium border border-transparent':'bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] font-normal border border-black/[0.10]'}`}>
            {Icono&&<Icono className="w-3.5 h-3.5 opacity-80 shrink-0" strokeWidth={1.6}/>}{a.label}
          </button>;
        })}
        {menu.length>0&&<MenuAccionesDropdown items={menu}/>}
      </div>
    </div>
    {(derecha||accionesExtra)&&<div role="group" aria-label="Filtros y contexto del módulo" className="mt-3 pt-2 border-t border-black/[0.06] flex flex-wrap items-center justify-end gap-3 text-[12px] min-w-0">{derecha}{accionesExtra}</div>}
  </section>;
};
