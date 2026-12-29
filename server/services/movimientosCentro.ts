import type {PoolClient} from 'pg';
import {ASIENTO_CONTABILIZADO_SQL} from '../utils/asientoContabilizadoSql';

// Los importes proceden del origen. El destino se consulta como referencia del voucher completo.
export async function movimientosCentro(c:PoolClient, empresa:string, anio:string, centro:string|null, offset:number, opciones:{mes?:string; area?:string; grupo?:string}={}) {
  const {rows:[r]}=await c.query(`
    WITH origen AS MATERIALIZED (
      SELECT d.id,d.asiento_id,d.linea,p.codigo_periodo periodo,a.numero,a.fecha,d.debe,d.haber,
        pc.codigo cuenta,pc.nombre,coalesce(d.glosa_linea,a.glosa) glosa,
        coalesce(cc.codigo_visible,cc.codigo,pend.codigo_visible,pend.codigo,'90') area,
        coalesce(cc.descripcion,pend.descripcion,'Pendiente de distribución') area_nombre,coalesce(d.centro_costo_id,pend.id) area_id,
        coalesce(revertido.origen,a.origen) clase,pc.cuenta_destino_debe,pc.cuenta_destino_haber
      FROM asientos a JOIN periodos p ON p.empresa_id=a.empresa_id AND p.id=a.periodo_id
      JOIN asiento_detalle d ON d.empresa_id=a.empresa_id AND d.asiento_id=a.id
      JOIN plan_cuentas pc ON pc.empresa_id=d.empresa_id AND pc.id=d.cuenta_id
      LEFT JOIN centros_costo cc ON cc.empresa_id=d.empresa_id AND cc.id=d.centro_costo_id
      LEFT JOIN centros_costo pend ON pend.empresa_id=a.empresa_id AND pend.codigo='PENDIENTE'
      LEFT JOIN asientos revertido ON revertido.empresa_id=a.empresa_id AND revertido.asiento_extorno_id=a.id
      WHERE a.empresa_id=$1 AND p.codigo_periodo BETWEEN $2||'-01' AND $2||'-12'
        AND ($5::text IS NULL OR p.codigo_periodo=$5) AND pc.codigo ~ '^6[2-8]' AND ${ASIENTO_CONTABILIZADO_SQL}
    ), reglas AS MATERIALIZED (
      SELECT k.*,s.id centro_id,s.codigo subcodigo,s.descripcion,cc.superior_id,coalesce(g.codigo_visible,g.codigo) grupo_codigo,g.descripcion grupo_nombre
      FROM (SELECT DISTINCT cuenta,clase FROM origen) k
      LEFT JOIN LATERAL subcodigo_gasto($1,k.cuenta,k.clase) s ON true
      LEFT JOIN centros_costo cc ON cc.empresa_id=$1 AND cc.id=s.id
      LEFT JOIN centros_costo g ON g.empresa_id=$1 AND g.id=cc.superior_id
    ), elegidas AS MATERIALIZED (
      SELECT o.*,r.subcodigo,r.descripcion,r.centro_id,r.grupo_codigo,r.grupo_nombre FROM origen o JOIN reglas r USING(cuenta,clase)
      WHERE ($3::uuid IS NULL OR $3 IN (r.centro_id,r.superior_id,o.area_id))
        AND ($6::text IS NULL OR o.area=$6) AND ($7::text IS NULL OR coalesce(r.grupo_codigo,'—')=$7)
    ), resumen AS (
      SELECT area,area_nombre,coalesce(grupo_codigo,'—') grupo,coalesce(grupo_nombre,'Sin regla de gasto') nombre,
        count(*)::int cantidad,sum(debe) debe,sum(haber) haber,sum(debe-haber) neto
      FROM elegidas GROUP BY area,area_nombre,grupo_codigo,grupo_nombre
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
    SELECT coalesce((SELECT json_agg(r ORDER BY area,grupo) FROM resumen r),'[]') resumen,
      (SELECT count(*)::int FROM elegidas) cantidad,
      (SELECT coalesce(sum(debe-haber),0) FROM elegidas) neto,
      (SELECT count(*)::int FROM elegidas WHERE centro_id IS NULL) sin_regla,
      coalesce((SELECT json_agg(d ORDER BY periodo,fecha,numero,asiento_id,linea) FROM detalle d),'[]') movimientos
  `,[empresa,anio,centro,offset,opciones.mes?anio+'-'+opciones.mes:null,opciones.area||null,opciones.grupo||null]);
  return r;
}
