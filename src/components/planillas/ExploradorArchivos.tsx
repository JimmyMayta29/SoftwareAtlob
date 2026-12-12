import React from 'react';
import {Download,FileCode2,Files} from 'lucide-react';
import type {ArchivoExportado} from './archivosPlame';
interface Props {archivos:ArchivoExportado[];seleccionado:string;onSeleccionar:(nombre:string)=>void;onDescargar:(archivo:ArchivoExportado)=>void}
export function ExploradorArchivos({archivos,seleccionado,onSeleccionar,onDescargar}:Props) {
 const activo=archivos.find(a=>a.nombre===seleccionado) ?? archivos[0];
 if(!activo) return <div className="plame-vacio"><Files size={28}/><p>Los archivos aparecerán después de validar y generar la planilla guardada.</p></div>;
 return <div className="plame-explorador">
  <section className="plame-catalogo" aria-label="Archivos generados">
   <h3>Archivos generados <span>({archivos.length})</span></h3>
   <ul>{archivos.map(archivo=><li key={archivo.nombre} className={activo.nombre===archivo.nombre?'plame-archivo-activo':''}>
    <button type="button" className="plame-seleccionar" aria-pressed={activo.nombre===archivo.nombre} onClick={()=>onSeleccionar(archivo.nombre)}><strong>{archivo.nombre}</strong><span>{archivo.estructura} · {archivo.descripcion} ({archivo.filas} filas)</span></button>
    <button type="button" className="plame-descarga" aria-label={`Descargar ${archivo.nombre}`} onClick={()=>onDescargar(archivo)}><Download size={15}/></button>
   </li>)}</ul>
  </section>
  <section className="plame-visor" aria-label="Contenido del archivo seleccionado">
   <header><FileCode2 size={19}/><div><h3>{activo.nombre}</h3><p>{activo.estructura} · {activo.descripcion} · {activo.filas} filas</p></div><button type="button" onClick={()=>onDescargar(activo)}><Download size={14}/> Descargar</button></header>
   {activo.contenido?<pre tabIndex={0} aria-label={`Contenido de ${activo.nombre}`}>{activo.contenido}</pre>:<div className="plame-sin-filas">Este archivo no contiene filas para el período seleccionado.</div>}
  </section>
 </div>;
}
