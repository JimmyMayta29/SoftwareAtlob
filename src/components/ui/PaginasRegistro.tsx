import React, { useState } from 'react';

export function usePaginaRegistro(total:number, clave:string, cantidad=100) {
  const [seleccion, elegir] = useState({ clave, indice:0 });
  const paginas=Math.max(1,Math.ceil(total/cantidad));
  const indice=seleccion.clave===clave?Math.min(seleccion.indice,paginas-1):0;
  const desde=indice*cantidad;
  const hasta=Math.min(total,desde+cantidad);
  const ir=(pagina:number)=>elegir({clave,indice:pagina});
  const controles=paginas>1?<nav aria-label="Páginas del registro" className="flex flex-wrap shrink-0 gap-3 text-xs items-center px-3 py-2 print:hidden">
    <span>{desde+1}–{hasta} de {total}</span>
    <button type="button" disabled={!indice} onClick={()=>ir(0)}>Primera</button>
    <button type="button" disabled={!indice} onClick={()=>ir(indice-1)}>Anterior</button>
    <span aria-live="polite">{indice+1} / {paginas}</span>
    <button type="button" disabled={indice===paginas-1} onClick={()=>ir(indice+1)}>Siguiente</button>
    <button type="button" disabled={indice===paginas-1} onClick={()=>ir(paginas-1)}>Última</button>
  </nav>:null;
  return {desde,hasta,controles};
}
