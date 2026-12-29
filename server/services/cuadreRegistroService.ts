import {db} from '../config/database';
import {ASIENTO_CONTABILIZADO_SQL} from '../utils/asientoContabilizadoSql';

export async function leerTotalesDiarioRegistro(empresaId:string,periodo:string,tipo:'COMPRAS'|'VENTAS') {
 const compra=tipo==='COMPRAS';
 const {rows:[r]}=await db.query(`SELECT
  COALESCE(sum(CASE WHEN pc.codigo LIKE '40111%' THEN ${compra?'ad.debe-ad.haber':'ad.haber-ad.debe'} ELSE 0 END),0)::text igv,
  COALESCE(sum(CASE WHEN pc.codigo LIKE '1673%' THEN ad.debe-ad.haber ELSE 0 END),0)::text pendiente,
  COALESCE(sum(CASE WHEN (pc.codigo LIKE '122%' OR pc.codigo='1211' OR pc.codigo='1699')
    AND EXISTS (SELECT 1 FROM comprobantes_venta v WHERE v.empresa_id=a.empresa_id AND v.asiento_id=a.id AND v.estado='REGISTRADO')
    THEN ad.haber-ad.debe ELSE 0 END),0)::text otras_ventas,
  COALESCE(sum(CASE WHEN pc.codigo LIKE '70%' THEN ad.haber-ad.debe ELSE 0 END),0)::text base
  FROM asiento_detalle ad JOIN asientos a ON a.id=ad.asiento_id AND a.empresa_id=ad.empresa_id
  JOIN periodos p ON p.id=a.periodo_id AND p.empresa_id=a.empresa_id
  JOIN subdiarios s ON s.id=a.subdiario_id AND s.empresa_id=a.empresa_id
  JOIN plan_cuentas pc ON pc.id=ad.cuenta_id AND pc.empresa_id=ad.empresa_id
  WHERE a.empresa_id=$1 AND (p.codigo_periodo=$2 OR p.id::text=$2) AND s.codigo=$3 AND ${ASIENTO_CONTABILIZADO_SQL}`,
  [empresaId,periodo,compra?'01':'02']);
 return {igv:Number(r.igv),base:Number(r.base),pendiente:Number(r.pendiente),otrasVentas:Number(r.otras_ventas)};
}
