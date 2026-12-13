import React,{useState} from 'react';
import type {DetalleNotaEstado} from '../../types/notasEstados';
import {agruparDetalleNotas} from '../../services/reports/formato_estandar/notasDetalle';
const monto=(n:number)=>n.toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
function Linea({texto,actual,anterior}:{texto:string;actual:number;anterior:number}){return <span className="inline-grid grid-cols-[minmax(200px,1fr)_110px_110px] w-[calc(100%-20px)] gap-3 py-1"><span>{texto}</span><span className="text-right tabular-nums">{monto(actual)}</span><span className="text-right tabular-nums">{monto(anterior)}</span></span>;}
function Desplegable({texto,actual,anterior,children}:{texto:string;actual:number;anterior:number;children:React.ReactNode}){
 const [abierto,setAbierto]=useState(false);return <details onToggle={e=>setAbierto(e.currentTarget.open)}><summary className="cursor-pointer"><Linea texto={texto} actual={actual} anterior={anterior}/></summary>{abierto&&<div className="pl-4">{children}</div>}</details>;
}
export function DetalleNota({detalle,periodo}:{detalle:DetalleNotaEstado[];periodo:string}){
 const [abierto,setAbierto]=useState(false);if(!detalle.length)return null;
 return <details className="mt-3" onToggle={e=>setAbierto(e.currentTarget.open)}><summary className="cursor-pointer text-[12px]">Detalle contable</summary>{abierto&&<div className="overflow-x-auto mt-2"><div className="min-w-[520px] text-[12px]">
  <div className="grid grid-cols-[minmax(200px,1fr)_110px_110px] gap-3 px-2 py-1 border border-black text-center font-medium"><span>Cuenta / tercero / documento</span><span>{periodo.slice(0,4)} · S/</span><span>{Number(periodo.slice(0,4))-1} · S/</span></div>
  {agruparDetalleNotas(detalle).map(g=>{
   const terceros=g.terceros.some(t=>t.nombre||t.documento||t.documentos.some(d=>d.documento));
   return <div key={g.codigo} className="py-1">{terceros?<Desplegable texto={g.codigo+' · '+g.nombre} actual={g.actual} anterior={g.anterior}>{g.terceros.map(t=>{
    const docs=t.documentos.some(d=>d.documento);return docs?<Desplegable key={t.documento+t.nombre} texto={[t.documento,t.nombre].filter(Boolean).join(' · ')||'Sin tercero asignado'} actual={t.actual} anterior={t.anterior}>{t.documentos.map((d,i)=><div key={i}><Linea texto={[d.fecha,d.documento||'Sin documento'].filter(Boolean).join(' · ')} actual={d.importeActual} anterior={d.importeAnterior}/></div>)}</Desplegable>:<div key={t.documento+t.nombre}><Linea texto={[t.documento,t.nombre].filter(Boolean).join(' · ')||'Sin tercero asignado'} actual={t.actual} anterior={t.anterior}/></div>;
   })}</Desplegable>:<Linea texto={g.codigo+' · '+g.nombre} actual={g.actual} anterior={g.anterior}/>}</div>;
  })}
 </div></div>}</details>;
}
