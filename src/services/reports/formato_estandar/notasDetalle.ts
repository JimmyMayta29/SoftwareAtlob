import Decimal from 'decimal.js';
import type {DetalleNotaEstado} from '../../../types/notasEstados';
export interface TerceroNota {documento:string;nombre:string;actual:number;anterior:number;documentos:DetalleNotaEstado[]}
export interface SubcuentaNota {codigo:string;nombre:string;actual:number;anterior:number;terceros:TerceroNota[]}
export function agruparDetalleNotas(detalle:DetalleNotaEstado[]):SubcuentaNota[]{
 const grupos=new Map<string,SubcuentaNota>();
 const mas=(a:number,b:number)=>new Decimal(a).plus(b).toDecimalPlaces(2).toNumber();
 for(const d of detalle){let g=grupos.get(d.codigoCuenta);if(!g){g={codigo:d.codigoCuenta,nombre:d.nombreCuenta,actual:0,anterior:0,terceros:[]};grupos.set(d.codigoCuenta,g);}g.actual=mas(g.actual,d.importeActual);g.anterior=mas(g.anterior,d.importeAnterior);
  let t=g.terceros.find(t=>t.documento===d.anexoDocumento&&t.nombre===d.anexoNombre);if(!t){t={documento:d.anexoDocumento,nombre:d.anexoNombre,actual:0,anterior:0,documentos:[]};g.terceros.push(t);}t.actual=mas(t.actual,d.importeActual);t.anterior=mas(t.anterior,d.importeAnterior);t.documentos.push(d);
 }
 return [...grupos.values()].sort((a,b)=>a.codigo.localeCompare(b.codigo)).map(g=>({...g,terceros:g.terceros.sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')||a.documento.localeCompare(b.documento)).map(t=>({...t,documentos:t.documentos.sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.documento.localeCompare(b.documento,'es',{numeric:true}))}))}));
}
