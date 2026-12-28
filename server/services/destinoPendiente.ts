import type { PoolClient } from 'pg';

export const nombrePendiente = 'Gastos de operación pendientes de distribución';

// Solo para la inicialización de una empresa. No sustituir reglas específicas.
export async function inicializarDestinos(client: PoolClient, empresa: string) {
  await client.query(`
    INSERT INTO plan_cuentas (empresa_id,codigo,nombre,nivel,tipo_cuenta,permite_movimiento,es_registro)
    VALUES ($1,'911',$2,2,'FUNCION',true,true),
           ($1,'791','Cargas imputables a cuentas de costos y gastos',2,'INGRESO',true,true)
    ON CONFLICT (empresa_id,codigo) DO NOTHING`, [empresa, nombrePendiente]);
  await client.query(`
    UPDATE plan_cuentas SET cuenta_destino_debe='911', cuenta_destino_haber='791'
    WHERE empresa_id=$1 AND codigo ~ '^6[234]' AND permite_movimiento
      AND cuenta_destino_debe IS NULL AND cuenta_destino_haber IS NULL`, [empresa]);
}

// El asiento está bloqueado y sigue en borrador. Los destinos explícitos tienen prioridad.
// Se conserva el signo de las notas de crédito y la moneda original.
export async function completarDestino(client: PoolClient, empresa: string, asiento: string) {
  const {rows:[r]} = await client.query({name:'destino_pendiente_v1', text:`
    WITH lineas AS MATERIALIZED (
      SELECT d.linea,c.codigo,d.debe-d.haber AS saldo,coalesce(d.debe_me,0)-coalesce(d.haber_me,0) AS me,
        c.cuenta_destino_debe='911' AND c.cuenta_destino_haber='791' AS pendiente
      FROM asiento_detalle d JOIN plan_cuentas c ON c.empresa_id=d.empresa_id AND c.id=d.cuenta_id
      WHERE d.empresa_id=$1 AND d.asiento_id=$2
    ), totales AS (
      SELECT max(linea) ultima,
        sum(saldo) FILTER (WHERE codigo ~ '^6[234]' AND pendiente) gasto,
        sum(me) FILTER (WHERE codigo ~ '^6[234]' AND pendiente) gasto_me,
        coalesce(sum(saldo) FILTER (WHERE codigo LIKE '9%'),0) asignado,
        coalesce(sum(me) FILTER (WHERE codigo LIKE '9%'),0) asignado_me,
        coalesce(sum(-saldo) FILTER (WHERE codigo LIKE '79%'),0) enlace,
        bool_or(codigo ~ '^6[234]' AND NOT coalesce(pendiente,false)) AS mixto
      FROM lineas
    ), faltante AS (
      SELECT *,gasto-asignado AS monto,gasto_me-asignado_me AS moneda
      FROM totales WHERE gasto<>0
    ), pares AS (
      SELECT f.*,d.id destino,h.id contra
      FROM faltante f
      JOIN plan_cuentas d ON d.empresa_id=$1 AND d.codigo='911'
      JOIN plan_cuentas h ON h.empresa_id=$1 AND h.codigo='791'
      WHERE d.is_active AND h.is_active AND d.permite_movimiento AND h.permite_movimiento
        AND NOT coalesce(d.es_inactiva,false) AND NOT coalesce(h.es_inactiva,false)
        AND d.nombre=$3 AND monto<>0 AND asignado=enlace
        AND (asignado=0 OR (NOT mixto AND sign(monto)=sign(gasto) AND sign(asignado)=sign(gasto)))
    ), nuevas AS (
      INSERT INTO asiento_detalle (empresa_id,asiento_id,linea,cuenta_id,debe,haber,debe_me,haber_me,glosa_linea)
      SELECT $1,$2,ultima+i,CASE WHEN i=1 THEN destino ELSE contra END,
        greatest(0,monto*s),greatest(0,-monto*s),greatest(0,moneda*s),greatest(0,-moneda*s),
        'OBS: Gasto pendiente de distribución por función (911 / 791)'
      FROM pares CROSS JOIN (VALUES (1,1),(2,-1)) v(i,s)
      RETURNING linea
    )
    SELECT (SELECT count(*) FROM nuevas) agregadas,
      (SELECT count(*) FROM faltante WHERE monto<>0 OR asignado<>enlace) revisar
  `, values:[empresa,asiento,nombrePendiente]});
  if (Number(r.revisar) && Number(r.agregadas)!==2) {
    throw new Error('DESTINO_INCOMPLETO: Revise el reparto del gasto y las cuentas 911 y 791.');
  }
}

export async function centroSinAsignar(client: PoolClient, empresa: string) {
  const r = await client.query(`SELECT 1 FROM plan_cuentas WHERE empresa_id=$1
    AND codigo='911' AND nombre=$2 AND permite_movimiento AND is_active AND NOT coalesce(es_inactiva,false)`,
    [empresa, nombrePendiente]);
  return r.rowCount ? 'PENDIENTE' : 'ADMINISTRACION';
}
