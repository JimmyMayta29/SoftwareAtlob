import { crearCentrosBase } from './centroCostoGasto';
import type { PoolClient } from 'pg';

export const nombrePendiente = 'Gastos de operación pendientes de distribución';

// Solo para la inicialización de una empresa. No sustituir reglas específicas.
export async function inicializarDestinos(client: PoolClient, empresa: string) {
  await crearCentrosBase(client, empresa);
  await client.query('SELECT inicializar_estructura_centros($1)', [empresa]);
  await client.query('SELECT numerar_centros_por_area($1)', [empresa]);
  await client.query(`
    INSERT INTO plan_cuentas (empresa_id,codigo,nombre,nivel,tipo_cuenta,permite_movimiento,es_registro)
    VALUES ($1,'911',$2,2,'FUNCION',true,true),
           ($1,'791','Cargas imputables a cuentas de costos y gastos',2,'INGRESO',true,true)
    ON CONFLICT (empresa_id,codigo) DO NOTHING`, [empresa, nombrePendiente]);
  await client.query(`
    UPDATE plan_cuentas SET cuenta_destino_debe='911', cuenta_destino_haber='791'
    WHERE empresa_id=$1 AND codigo ~ '^6[2345]' AND permite_movimiento
      AND cuenta_destino_debe IS NULL AND cuenta_destino_haber IS NULL`, [empresa]);
}

// El asiento está bloqueado y sigue en borrador. Los destinos explícitos tienen prioridad.
// Se conserva el signo de las notas de crédito y la moneda original.
export async function completarDestino(client: PoolClient, empresa: string, asiento: string) {
  const {rows:[r]} = await client.query({name:'destino_pendiente_v3', text:`
    WITH lineas AS MATERIALIZED (
      SELECT d.linea,d.centro_costo_id,c.codigo,d.debe-d.haber AS saldo,coalesce(d.debe_me,0)-coalesce(d.haber_me,0) AS me,
        c.cuenta_destino_debe='911' AND c.cuenta_destino_haber='791' AS pendiente
      FROM asiento_detalle d JOIN plan_cuentas c ON c.empresa_id=d.empresa_id AND c.id=d.cuenta_id
      WHERE d.empresa_id=$1 AND d.asiento_id=$2
    ), totales AS (
      SELECT max(linea) ultima,
        sum(saldo) FILTER (WHERE codigo ~ '^6[2345]' AND pendiente) gasto,
        sum(me) FILTER (WHERE codigo ~ '^6[2345]' AND pendiente) gasto_me,
        coalesce(sum(saldo) FILTER (WHERE codigo LIKE '9%'),0) asignado,
        coalesce(sum(me) FILTER (WHERE codigo LIKE '9%'),0) asignado_me,
        coalesce(sum(-saldo) FILTER (WHERE codigo LIKE '79%'),0) enlace,
        bool_or(codigo ~ '^6[2345]' AND NOT coalesce(pendiente,false)) AS mixto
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
    ), por_centro AS (
      SELECT centro_costo_id, sum(saldo) monto, sum(me) moneda
      FROM lineas WHERE pendiente AND codigo ~ '^6[2345]' GROUP BY centro_costo_id
    ), distribucion AS (
      SELECT p.ultima,p.destino,p.contra,c.monto,c.moneda,c.centro_costo_id
      FROM pares p CROSS JOIN por_centro c
      WHERE p.asignado=0 AND NOT EXISTS (SELECT 1 FROM lineas WHERE codigo LIKE '9%') AND c.monto<>0
      UNION ALL
      SELECT p.ultima,p.destino,p.contra,p.monto,p.moneda,cc.id
      FROM pares p LEFT JOIN centros_costo cc ON cc.empresa_id=$1 AND cc.codigo='PENDIENTE' AND cc.is_active
      WHERE p.asignado<>0 OR EXISTS (SELECT 1 FROM lineas WHERE codigo LIKE '9%')
    ), nuevas AS (
      INSERT INTO asiento_detalle (empresa_id,asiento_id,linea,cuenta_id,debe,haber,debe_me,haber_me,centro_costo_id,glosa_linea)
      SELECT $1,$2,ultima+row_number() OVER (ORDER BY centro_costo_id,i),CASE WHEN i=1 THEN destino ELSE contra END,
        greatest(0,monto*s),greatest(0,-monto*s),greatest(0,moneda*s),greatest(0,-moneda*s),
        CASE WHEN i=1 THEN centro_costo_id END, 'OBS: Gasto pendiente de distribución por función (911 / 791)'
      FROM distribucion CROSS JOIN (VALUES (1,1),(2,-1)) v(i,s)
      RETURNING linea
    )
    SELECT (SELECT count(*) FROM nuevas) agregadas,
      (SELECT count(*) FROM faltante WHERE monto<>0 OR asignado<>enlace) revisar
  `, values:[empresa,asiento,nombrePendiente]});
  if (Number(r.revisar) && Number(r.agregadas)===0) {
    throw new Error('DESTINO_INCOMPLETO: Revise el reparto del gasto y las cuentas 911 y 791.');
  }
}

export async function centroSinAsignar(client: PoolClient, empresa: string) {
  const r = await client.query(`SELECT 1 FROM plan_cuentas WHERE empresa_id=$1
    AND codigo='911' AND nombre=$2 AND permite_movimiento AND is_active AND NOT coalesce(es_inactiva,false)`,
    [empresa, nombrePendiente]);
  return r.rowCount ? 'PENDIENTE' : 'ADMINISTRACION';
}

// Reordenar únicamente borradores bloqueados. La numeración temporal evita colisiones
// con la clave (asiento_id, linea) sin borrar detalles ni cambiar sus identificadores.
export async function organizarBorrador(c:PoolClient, empresa:string, asiento:string, usuario:string, separar:boolean) {
  const {rows}=await c.query(`SELECT d.id,d.linea,p.codigo,d.debe>0 cargo,
      ((d.debe-d.haber)*100)::bigint saldo
    FROM asiento_detalle d JOIN plan_cuentas p ON p.empresa_id=d.empresa_id AND p.id=d.cuenta_id
    WHERE d.empresa_id=$1 AND d.asiento_id=$2 ORDER BY d.linea`,[empresa,asiento]);
  const familia=(prefijo:RegExp)=>rows.filter(r=>prefijo.test(r.codigo));
  const ids=new Set<string>();
  function agrupar(a:RegExp,b:RegExp,origen:RegExp){
    if(!separar||!familia(origen).length)return;
    const izq=familia(a),der=familia(b);
    if(!izq.length||!der.length)return;
    const par=[...izq,...der];
    if(par.length===rows.length)return;
    if(par.reduce((n,r)=>n+BigInt(r.saldo),0n)!==0n)
      throw Error('DESTINO_INCOMPLETO: El destino debe cuadrar por separado.');
    for(const r of par)ids.add(r.id);
  }
  agrupar(/^9/,/^79/,/^6[2-8]/);
  agrupar(/^2/,/^61/,/^60/);
  const ordenar=(destino:boolean)=>rows.filter(r=>ids.has(r.id)===destino)
    .sort((a,b)=>Number(b.cargo)-Number(a.cargo)||b.codigo.localeCompare(a.codigo));
  const origen=ordenar(false), destino=ordenar(true);
  if(!destino.length && origen.every((r,i)=>r.linea===i+1))return;
  if(rows.some(r=>r.linea<=0))throw Error('LINEA_INVALIDA: Revise la numeración del borrador.');
  if(origen.length<2)throw Error('DESTINO_INCOMPLETO: Faltan líneas de origen.');
  let destinoId:string|undefined;
  if(destino.length){
    const {rows:[creado]}=await c.query(`
      INSERT INTO asientos(empresa_id,periodo_id,subdiario_id,fecha,numero,glosa,moneda,tipo_cambio,estado,origen,origen_id,created_by)
      SELECT a.empresa_id,a.periodo_id,s.id,a.fecha,'D-'||left(a.id::text,16),
        'Destino pendiente de numeración',a.moneda,a.tipo_cambio,'BORRADOR','DESTINO',a.id::text,$3
      FROM asientos a JOIN subdiarios s ON s.empresa_id=a.empresa_id AND s.codigo='10' AND s.activo
      WHERE a.empresa_id=$1 AND a.id=$2 AND a.estado='BORRADOR' RETURNING id`,[empresa,asiento,usuario]);
    if(!creado)throw Error('DESTINO_SIN_DIARIO: Habilite el subdiario 10 para registrar el destino.');
    destinoId=creado.id;
  }
  await c.query('UPDATE asiento_detalle SET linea=-linea WHERE empresa_id=$1 AND asiento_id=$2',[empresa,asiento]);
  const result=await c.query(`UPDATE asiento_detalle d
    SET linea=CASE WHEN n.pos>$4 THEN n.pos-$4 ELSE n.pos END,
        asiento_id=CASE WHEN n.pos>$4 THEN $5::uuid ELSE d.asiento_id END
    FROM unnest($3::uuid[]) WITH ORDINALITY n(id,pos)
    WHERE d.empresa_id=$1 AND d.asiento_id=$2 AND d.id=n.id`,
    [empresa,asiento,[...origen,...destino].map(r=>r.id),origen.length,destinoId||null]);
  if(result.rowCount!==rows.length)throw Error('DETALLE_INCOMPLETO');
  return destinoId;
}
