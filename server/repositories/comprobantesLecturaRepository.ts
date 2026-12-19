import {db} from '../config/database';

/** Lectura completa para libros y conciliaciones; independiente de la paginación de pantalla. */
export async function leerComprobantesPeriodo(empresaId:string,tipo:'COMPRAS'|'VENTAS',periodo?:string, ids?:string[]):Promise<any[]> {
 if(!db.isPostgresConnected())throw new Error('DATABASE_NO_DISPONIBLE');
 const compra=tipo==='COMPRAS',tabla=compra?'comprobantes_compra':'comprobantes_venta',anexo=compra?'proveedor_id':'cliente_id';
 const {rows}=await db.query(`SELECT c.*,p.codigo_periodo AS periodo_codigo,
   a.numero_documento AS contraparte_documento,a.razon_social AS contraparte_nombre,
   a.condicion_sunat,a.estado_sunat,ast.numero AS asiento_numero
   FROM ${tabla} c JOIN periodos p ON p.id=c.periodo_id AND p.empresa_id=c.empresa_id
   JOIN anexos a ON a.id=c.${anexo} AND a.empresa_id=c.empresa_id
   LEFT JOIN asientos ast ON ast.id=c.asiento_id AND ast.empresa_id=c.empresa_id
   WHERE c.empresa_id=$1 AND ($2::text IS NULL OR p.codigo_periodo=$2 OR p.id::text=$2)
   ${ids ? 'AND c.id=ANY($3::uuid[])' : ''}
   ORDER BY c.fecha_contable,c.serie,c.numero,c.id`,ids?[empresaId,periodo||null,ids]:[empresaId,periodo||null]);
 const fecha=(v:any)=>v instanceof Date?v.toISOString().slice(0,10):v?String(v).slice(0,10):null;
 return rows.map(r=>({...r,id:r.id,empresaId:r.empresa_id,periodoId:r.periodo_id,periodoCodigo:r.periodo_codigo,
  fechaEmision:fecha(r.fecha_emision),fechaContable:fecha(r.fecha_contable),fechaVencimiento:fecha(r.fecha_vencimiento),
  tipoComprobante:r.tipo_comprobante,tipoCambio:Number(r.tipo_cambio),baseGravada:Number(r.base_gravada),
  igv:Number(r.igv),total:Number(r.total),baseNoGravada:Number(r.base_no_gravada||0),exonerado:Number(r.exonerado||0),
  isc:Number(r.isc||0),icbper:Number(r.icbper||0),otrosTributos:Number(r.otros_tributos||0),
  tipoAdquisicion:r.tipo_adquisicion||'1',formaPago:r.forma_pago,diasCredito:r.dias_credito,
  tieneDetraccion:Boolean(r.tiene_detraccion),tieneRetencion:Boolean(r.tiene_retencion),
  asientoId:r.asiento_id,asientoNumero:r.asiento_numero,asientoGenerado:Boolean(r.asiento_id),
  documentoModificadoId:r.documento_modificado_id,motivoNcNd:r.motivo_nc_nd,
  ...(compra?{proveedorId:r.proveedor_id,proveedorNombre:r.contraparte_nombre,proveedorRuc:r.contraparte_documento}:
   {clienteId:r.cliente_id,clienteNombre:r.contraparte_nombre,clienteRuc:r.contraparte_documento})}));
}

export async function listarComprobantesCompletos(empresaId:string,tipo:'COMPRAS'|'VENTAS',filtros:any){
 let items=await leerComprobantesPeriodo(empresaId,tipo,filtros.periodoId);
 items=items.filter(c=>(!filtros.estado||c.estado===filtros.estado)&&(!filtros.tipoComprobante||c.tipoComprobante===filtros.tipoComprobante)&&(!filtros.proveedorId||c.proveedorId===filtros.proveedorId)&&(!filtros.clienteId||c.clienteId===filtros.clienteId)&&(!filtros.fechaDesde||c.fechaContable>=filtros.fechaDesde)&&(!filtros.fechaHasta||c.fechaContable<=filtros.fechaHasta)&&(!filtros.search||[c.serie,c.numero,c.proveedorNombre,c.proveedorRuc,c.clienteNombre,c.clienteRuc].some(v=>String(v||'').toLowerCase().includes(String(filtros.search).toLowerCase()))));
 return {items,total:items.length,page:1,limit:items.length,totalPages:items.length?1:0};
}
