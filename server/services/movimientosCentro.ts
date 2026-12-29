import type {PoolClient} from 'pg';
import {ASIENTO_CONTABILIZADO_SQL} from '../utils/asientoContabilizadoSql';

// Los importes proceden del origen. El destino se consulta como referencia del voucher completo.
export async function movimientosCentro(c:PoolClient, empresa:string, anio:string, centro:string|null, offset:number) {
  const {rows:[r]}=await c.query(`
    WITH origen AS MATERIALIZED (
      SELECT d.id,d.asiento_id,d.linea,p.codigo_periodo periodo,a.numero,a.fecha,d.debe,d.haber,
        pc.codigo cuenta,pc.nombre,coalesce(d.glosa_linea,a.glosa) glosa,
        coalesce(cc.codigo_visible,cc.codigo) area,d.centro_costo_id area_id,
        coalesce(revertido.origen,a.origen) clase,pc.cuenta_destino_debe,pc.cuenta_destino_haber
      FROM asientos a JOIN periodos p ON p.empresa_id=a.empresa_id AND p.id=a.periodo_id
      JOIN asiento_detalle d ON d.empresa_id=a.empresa_id AND d.asiento_id=a.id
      JOIN plan_cuentas pc ON pc.empresa_id=d.empresa_id AND pc.id=d.cuenta_id
      LEFT JOIN centros_costo cc ON cc.empresa_id=d.empresa_id AND cc.id=d.centro_costo_id
      LEFT JOIN asientos revertido ON revertido.empresa_id=a.empresa_id AND revertido.asiento_extorno_id=a.id
      WHERE a.empresa_id=$1 AND p.codigo_periodo BETWEEN $2||'-01' AND $2||'-12'
        AND pc.codigo ~ '^6[2-8]' AND ${ASIENTO_CONTABILIZADO_SQL}
    ), reglas AS MATERIALIZED (
      SELECT k.*,s.id centro_id,s.codigo subcodigo,s.descripcion,cc.superior_id
      FROM (SELECT DISTINCT cuenta,clase FROM origen) k
      LEFT JOIN LATERAL subcodigo_gasto($1,k.cuenta,k.clase) s ON true
      LEFT JOIN centros_costo cc ON cc.empresa_id=$1 AND cc.id=s.id
    ), elegidas AS MATERIALIZED (
      SELECT o.*,r.subcodigo,r.descripcion,r.centro_id FROM origen o JOIN reglas r USING(cuenta,clase)
      WHERE $3::uuid IS NULL OR $3 IN (r.centro_id,r.superior_id,o.area_id)
    ), pagina AS MATERIALIZED (
      SELECT * FROM elegidas ORDER BY periodo,fecha,numero,asiento_id,linea LIMIT 100 OFFSET $4
    ), asociados AS (
      SELECT DISTINCT asiento_id origen,asiento_id ref FROM pagina
      UNION
      SELECT DISTINCT p.asiento_id,a.id FROM pagina p JOIN asientos a ON a.empresa_id=$1 AND a.origen='DESTINO'
        AND a.origen_id=p.asiento_id::text AND ${ASIENTO_CONTABILIZADO_SQL}
    ), amarres AS (
      SELECT DISTINCT v.origen,a.numero,pc.codigo,CASE WHEN d.debe>0 THEN 'D' ELSE 'H' END lado
      FROM asociados v JOIN asientos a ON a.empresa_id=$1 AND a.id=v.ref
      JOIN asiento_detalle d ON d.empresa_id=$1 AND d.asiento_id=v.ref
      JOIN plan_cuentas pc ON pc.empresa_id=$1 AND pc.id=d.cuenta_id
      WHERE pc.codigo ~ '^(9|79)' AND (d.debe>0 OR d.haber>0)
    ), detalle AS (
      SELECT p.*, (SELECT string_agg(lado||' '||codigo||' · '||numero,', ' ORDER BY numero,lado,codigo)
        FROM amarres WHERE origen=p.asiento_id) amarre FROM pagina p
    )
    SELECT (SELECT count(*)::int FROM elegidas) cantidad,
      (SELECT coalesce(sum(debe-haber),0) FROM elegidas) neto,
      (SELECT count(*)::int FROM elegidas WHERE centro_id IS NULL) sin_regla,
      coalesce((SELECT json_agg(d ORDER BY periodo,fecha,numero,asiento_id,linea) FROM detalle d),'[]') movimientos
  `,[empresa,anio,centro,offset]);
  return r;
}
