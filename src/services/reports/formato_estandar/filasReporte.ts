import type {EstandarReportDefinition} from './formatoEstandarEngine';
export function esFilaTotal(fila:Record<string,any>):boolean {
 if(fila.__tipoFila)return fila.__tipoFila==='total'||fila.__tipoFila==='subtotal';
 if(fila.tipo==='total'||fila.tipo==='subtotal')return true;
 return Object.entries(fila).some(([k,v])=>['concepto','rubro','denominacion','descripcionCuenta'].includes(k)&&typeof v==='string'&&/^(?:TOTAL(?:ES)?\b|SUBTOTAL\b|SALDO FINAL\b)/i.test(v.trim()));
}
export function paginarReporte(def:EstandarReportDefinition,pagina:number,tamano=100){
 const cantidad=def.grupos.reduce((n,g)=>n+g.filas.length,0),paginas=Math.max(1,Math.ceil(cantidad/tamano)),actual=Math.min(Math.max(1,pagina),paginas),desde=(actual-1)*tamano,hasta=desde+tamano;
 let posicion=0;
 const grupos=def.grupos.flatMap(g=>{const inicio=posicion;posicion+=g.filas.length;const a=Math.max(0,desde-inicio),b=Math.min(g.filas.length,hasta-inicio);if(a>=b)return [];return [{...g,filas:g.filas.slice(a,b),totalesGrupo:b===g.filas.length?g.totalesGrupo:{}}];});
 return {cantidad,paginas,pagina:actual,desde:cantidad?desde+1:0,hasta:Math.min(hasta,cantidad),definicion:{...def,grupos,totalesGenerales:actual===paginas?def.totalesGenerales:{}}};
}
