import type {MovimientoAnalisisCuenta} from '../../api/analisisCuentasApi';
export function filtrarMovimientosAnalisis(movimientos:MovimientoAnalisisCuenta[],texto:string,estado:string,tipoDoc:string){
 const q=texto.trim().toLocaleLowerCase('es-PE');
 return movimientos.filter(m=>{
  if(estado!=='TODOS'){
   if(m.saldoDocumentoPen==null)return false;
   const pendiente=Math.abs(m.saldoDocumentoPen)>=0.005;
   if(estado==='PENDIENTES'&&!pendiente||estado==='SALDADOS'&&pendiente)return false;
  }
  return (tipoDoc==='TODOS'||m.docTipo===tipoDoc)&&(!q||[m.codigoCuenta,m.denominacionCuenta,m.anexoNumeroDoc,m.anexoRazonSocial,m.docSerie,m.docNumero,m.glosaLinea,m.glosaAsiento,m.voucherNumero].some(v=>String(v||'').toLocaleLowerCase('es-PE').includes(q)));
 });
}
