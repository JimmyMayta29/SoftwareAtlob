import Decimal from 'decimal.js';
export interface DocumentoCartera {
 id:string;anexoId:string;anexoRuc:string;anexoNombre:string;serie:string;numero:string;
 fechaEmision:string;fechaVencimiento:string;moneda:'PEN'|'USD';importeOriginal:number;saldo:number;tipoComprobante?:string;
}
export interface FiltroCartera {
 moneda:'PEN'|'USD';estado:string;busqueda:string;anexoId:string;desde:string;hasta:string;
 vencimiento:string;orden:string;fechaReferencia:string;
}
export const fechaCartera=(v:string)=>String(v||'').slice(0,10);
export function diasVencidos(d:DocumentoCartera,fecha:string){return d.fechaVencimiento?Math.max(0,Math.floor((Date.parse(fecha)-Date.parse(fechaCartera(d.fechaVencimiento)))/86400000)):0;}
export function filtrarCartera(datos:DocumentoCartera[],f:FiltroCartera){
 const texto=f.busqueda.trim().toLocaleLowerCase('es-PE');
 return datos.filter(d=>{
  const pendiente=new Decimal(d.saldo).gt(0),parcial=pendiente&&new Decimal(d.saldo).lt(d.importeOriginal);
  if(d.moneda!==f.moneda||f.anexoId&&d.anexoId!==f.anexoId)return false;
  if(f.estado==='PENDIENTES'&&!pendiente||f.estado==='PARCIALES'&&!parcial||f.estado==='CANCELADOS'&&pendiente)return false;
  const fecha=fechaCartera(d.fechaEmision),venc=fechaCartera(d.fechaVencimiento);
  if(f.desde&&fecha<f.desde||f.hasta&&fecha>f.hasta)return false;
  if(f.vencimiento==='VENCIDOS'&&(!pendiente||!venc||venc>=f.fechaReferencia))return false;
  if(f.vencimiento==='POR_VENCER'&&(!pendiente||!venc||venc<f.fechaReferencia))return false;
  if(f.vencimiento==='SIN_FECHA'&&venc)return false;
  if(['0_30','31_60','61_90','MAS_90'].includes(f.vencimiento)){
   if(!pendiente||!venc||venc>=f.fechaReferencia)return false;
   const dias=diasVencidos(d,f.fechaReferencia);
   if(f.vencimiento==='0_30'&&dias>30||f.vencimiento==='31_60'&&(dias<31||dias>60)||f.vencimiento==='61_90'&&(dias<61||dias>90)||f.vencimiento==='MAS_90'&&dias<=90)return false;
  }
  return !texto||`${d.anexoRuc} ${d.anexoNombre} ${d.serie}-${d.numero}`.toLocaleLowerCase('es-PE').includes(texto);
 }).sort((a,b)=>{
  const orden=f.orden==='SALDO'?new Decimal(b.saldo).minus(a.saldo).toNumber():f.orden==='CLIENTE'?a.anexoNombre.localeCompare(b.anexoNombre,'es'):f.orden==='EMISION'?fechaCartera(a.fechaEmision).localeCompare(fechaCartera(b.fechaEmision)):fechaCartera(a.fechaVencimiento||'9999-12-31').localeCompare(fechaCartera(b.fechaVencimiento||'9999-12-31'));
  return orden||a.serie.localeCompare(b.serie)||a.numero.localeCompare(b.numero,undefined,{numeric:true})||a.id.localeCompare(b.id);
 });
}
export function resumirCartera(datos:DocumentoCartera[],fecha:string){
 const suma=(clave:'saldo'|'importeOriginal',filas=datos)=>filas.reduce((s,d)=>s.plus(d[clave]),new Decimal(0)).toNumber();
 return {documentos:datos.length,importeOriginal:suma('importeOriginal'),saldo:suma('saldo'),vencido:suma('saldo',datos.filter(d=>d.saldo>0&&d.fechaVencimiento&&fechaCartera(d.fechaVencimiento)<fecha)),aplicado:datos.reduce((s,d)=>s.plus(d.importeOriginal).minus(d.saldo),new Decimal(0)).toNumber()};
}
