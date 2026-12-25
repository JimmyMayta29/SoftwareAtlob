import { ASIENTO_CONTABILIZADO_SQL } from '../utils/asientoContabilizadoSql';
import Decimal from 'decimal.js';
import type { PoolClient } from 'pg';
import { db } from '../config/database';
import {
  bloquearCosteoKardex,
  estadoCosteoKardex,
  importesValorizadosKardex,
  kardexService,
  type FichaInventario,
} from './kardexService';
import { bloquearPeriodoInventario, finMes } from './periodoInventario';

async function bloquear(c: PoolClient, e: string, mes: string) {
  const id = await bloquearPeriodoInventario(c, e, mes);
  await bloquearCosteoKardex(c, e, mes);
  const estado = await estadoCosteoKardex(c, e, mes, id);
  if (estado.consolidado || estado.costoContabilizado) throw new Error('El mes ya fue contabilizado.');
}

export async function configurarFicha(e: string, u: string, id: string, ficha: FichaInventario) {
  return db.withTenantAndEmpresa(u, e, async (c) => {
    const p = (await c.query('SELECT ficha FROM articulos_kardex WHERE empresa_id=$1 AND id=$2 FOR UPDATE', [e, id]))
      .rows[0];
    if (!p) throw new Error('Producto no encontrado.');
    if (
      (p.ficha.control || 'LIBRE') !== (ficha.control || 'LIBRE') &&
      (await c.query('SELECT 1 FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=$2 LIMIT 1', [e, id]))
        .rowCount
    )
      throw new Error('El tipo de control no se puede cambiar con historial.');
    await c.query('UPDATE articulos_kardex SET ficha=$3,updated_at=clock_timestamp() WHERE empresa_id=$1 AND id=$2', [
      e,
      id,
      ficha,
    ]);
    return { mensaje: 'Ficha actualizada.' };
  });
}

type Operacion = {
  productoId: string;
  periodo: string;
  fecha: string;
  solicitud: string;
  glosa: string;
  traza?: string;
};
export function transferir(e: string, u: string, d: Operacion & { destino: string; cantidad: number }) {
  return db.withTenantAndEmpresa(u, e, async (c) => {
    await bloquear(c, e, d.periodo);
    const { rows } = await c.query(
      `SELECT * FROM articulos_kardex WHERE empresa_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE`,
      [e, [d.productoId, d.destino]],
    );
    const [a, b] = rows;
    if (
      !b ||
      a.codigo_producto !== b.codigo_producto ||
      a.unidad_medida_sunat !== b.unidad_medida_sunat ||
      a.cuenta_existencias_pcge !== b.cuenta_existencias_pcge ||
      (a.ficha.control || 'LIBRE') !== (b.ficha.control || 'LIBRE')
    )
      throw new Error('Seleccione el mismo código, unidad, control y cuenta en otro establecimiento.');
    const salida = await kardexService.registrarMovimiento(e, { ...d, tipoOperacionSUNAT: '11' }, u, c);
    const entrada = await kardexService.registrarMovimiento(
      e,
      { ...d, productoId: d.destino, tipoOperacionSUNAT: '21', vence: salida.datos?.vence },
      u,
      c,
      salida.costoTotalSalida,
    );
    return { salida, entrada, mensaje: 'Traslado registrado en los dos almacenes.' };
  });
}

export function contar(
  e: string,
  u: string,
  d: Operacion & { contado: number; esperado: number; costoUnitario?: number; vence?: string },
) {
  const dif = new Decimal(d.contado).minus(d.esperado);
  if (dif.isZero()) throw new Error('El saldo coincide. No corresponde generar un ajuste.');
  return kardexService.registrarMovimiento(
    e,
    { ...d, tipoOperacionSUNAT: '28', sentidoAjuste: dif.gt(0) ? 'ENTRADA' : 'SALIDA', cantidad: dif.abs().toNumber() },
    u,
  );
}

// Solo se reconstruye el saldo del catálogo. Los asientos y el historial contabilizado son inmutables.
export function reconstruir(e: string, u: string, id: string, mes: string, motivo: string, folio?: string) {
  return db.withTenantAndEmpresa(u, e, async (c) => {
    await bloquear(c, e, mes);
    const p = (await c.query('SELECT * FROM articulos_kardex WHERE empresa_id=$1 AND id=$2 FOR UPDATE', [e, id]))
      .rows[0];
    if (!p) throw new Error('Producto no encontrado.');
    const ultimo = (
      await c.query(
        `SELECT * FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=$2
      AND NOT (datos ? 'anulado') ORDER BY fecha DESC,created_at DESC,id DESC LIMIT 1 FOR UPDATE`,
        [e, id],
      )
    ).rows[0];
    if (!ultimo || ultimo.periodo !== mes || (folio && ultimo.folio !== folio))
      throw new Error('Seleccione el último movimiento en su período abierto.');
    const auditoria = {
      motivo,
      usuario: u,
      fecha: new Date().toISOString(),
      stock: p.stock_actual,
      valor: p.costo_total_valorado,
    };
    if (folio) {
      if (['11', '21'].includes(ultimo.tipo_operacion_sunat))
        throw new Error('Registre un traslado inverso para conservar la trazabilidad.');
      await c.query(
        `UPDATE movimientos_kardex SET datos=datos||jsonb_build_object('anulado',$3::jsonb),clave=NULL
        WHERE empresa_id=$1 AND folio=$2`,
        [e, folio, auditoria],
      );
      if (['01', '02'].includes(ultimo.tipo_operacion_sunat)) {
        const tabla = ultimo.tipo_operacion_sunat === '01' ? 'comprobantes_venta' : 'comprobantes_compra';
        await c.query(
          `UPDATE ${tabla} SET revision_inventario=NULL WHERE empresa_id=$1 AND revision_inventario->'folios' ? $2`,
          [e, folio],
        );
      }
    } else {
      await c.query(
        `UPDATE movimientos_kardex SET datos=jsonb_set(datos,'{recalculos}',coalesce(datos->'recalculos','[]')||$3::jsonb)
        WHERE empresa_id=$1 AND folio=$2`,
        [e, ultimo.folio, JSON.stringify([auditoria])],
      );
    }
    const {
      rows: [saldo],
    } = await c.query(
      `WITH lista AS (SELECT *,
      sum(cantidad_entrada-cantidad_salida) OVER w AS unidades,
      sum(costo_total_entrada-costo_total_salida) OVER w AS valor FROM movimientos_kardex
      WHERE empresa_id=$1 AND producto_id=$2 AND NOT (datos ? 'anulado')
      WINDOW w AS (ORDER BY fecha,created_at,id ROWS UNBOUNDED PRECEDING))
      SELECT unidades,valor,bool_and(unidades=saldo_cantidad AND valor=saldo_costo_total) OVER () AS valido
        FROM lista ORDER BY fecha DESC,created_at DESC,id DESC LIMIT 1`,
      [e, id],
    );
    if (saldo && !saldo.valido)
      throw new Error('El historial difiere del saldo acumulado. Revise el primer descuadre antes de continuar.');
    await c.query(
      `UPDATE articulos_kardex SET stock_actual=$3,costo_total_valorado=$4,
      costo_unitario_actual=coalesce(round($4::numeric/nullif($3::numeric,0),4),0),updated_at=clock_timestamp()
      WHERE empresa_id=$1 AND id=$2`,
      [e, id, saldo?.unidades || 0, saldo?.valor || 0],
    );
    return { mensaje: folio ? 'Movimiento anulado y saldo reconstruido.' : 'Saldo reconstruido.' };
  });
}

export function indicadores(e: string, u: string, mes: string) {
  const fin = finMes(mes);
  return db.withTenantAndEmpresa(u, e, async (c) => {
    const periodo = (await c.query('SELECT id FROM periodos WHERE empresa_id=$1 AND codigo_periodo=$2', [e, mes]))
      .rows[0];
    if (!periodo) throw new Error('No existe el período seleccionado.');
    const costos = await importesValorizadosKardex(c, e, mes, periodo.id);
    const estado = await estadoCosteoKardex(c, e, mes, periodo.id);
    const { rows: productos } = await c.query(
      `WITH mes AS (
      SELECT producto_id,sum(cantidad_salida) FILTER(WHERE tipo_operacion_sunat='01') AS vendidas,
      sum(costo_total_salida) FILTER(WHERE tipo_operacion_sunat='01') AS costo,
      CASE WHEN bool_and(datos ? 'ingreso') FILTER(WHERE tipo_operacion_sunat='01')
        AND NOT bool_or(tipo_operacion_sunat='05')
        THEN sum((datos->>'ingreso')::numeric-costo_total_salida) FILTER(WHERE tipo_operacion_sunat='01') END AS margen
      FROM movimientos_kardex WHERE empresa_id=$1 AND periodo=$2 AND NOT (datos ? 'anulado') GROUP BY producto_id)
      SELECT p.id,p.codigo_producto codigo,coalesce(p.establecimiento,'0000') almacen,p.descripcion,p.ficha,
        coalesce(f.saldo_cantidad,0) stock,coalesce(f.saldo_costo_total,0) valor,
        CASE WHEN f.saldo_cantidad>0 THEN $3::date-antiguedad.primera END antiguedad,
        $3::date-f.fecha dias,coalesce(m.vendidas,0) vendidas,m.margen,
        round(m.costo*2/nullif(coalesce(i.saldo_costo_total,0)+coalesce(f.saldo_costo_total,0),0),2) rotacion,
        CASE WHEN coalesce(f.saldo_cantidad,0)<(ficha->>'minimo')::numeric THEN 'Reponer'
          WHEN f.saldo_cantidad>(ficha->>'maximo')::numeric THEN 'Exceso' ELSE '' END alerta
      FROM articulos_kardex p LEFT JOIN mes m ON m.producto_id=p.id
      LEFT JOIN LATERAL (SELECT * FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=p.id AND periodo<=$2
        AND NOT (datos ? 'anulado') ORDER BY fecha DESC,created_at DESC,id DESC LIMIT 1) f ON true
      LEFT JOIN LATERAL (SELECT saldo_costo_total FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=p.id AND periodo<$2
        AND NOT (datos ? 'anulado') ORDER BY fecha DESC,created_at DESC,id DESC LIMIT 1) i ON true
      LEFT JOIN LATERAL (SELECT min(fecha) primera FROM (
        SELECT fecha,coalesce(sum(cantidad_entrada) OVER (ORDER BY fecha DESC,created_at DESC,id DESC ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0) nuevas
        FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=p.id AND periodo<=$2 AND cantidad_entrada>0 AND NOT (datos ? 'anulado')
        ) capas WHERE nuevas<f.saldo_cantidad) antiguedad ON true
      WHERE p.empresa_id=$1 ORDER BY codigo,almacen`,
      [e, mes, fin],
    );
    const { rows: cuentas } = await c.query(
      `WITH inventario AS (
      SELECT p.cuenta_existencias_pcge codigo,coalesce(sum(m.saldo_costo_total),0) valor
      FROM articulos_kardex p LEFT JOIN LATERAL (SELECT saldo_costo_total FROM movimientos_kardex
        WHERE empresa_id=$1 AND producto_id=p.id AND periodo<=$2 AND NOT (datos ? 'anulado')
        ORDER BY fecha DESC,created_at DESC,id DESC LIMIT 1) m ON true WHERE p.empresa_id=$1 GROUP BY 1),
      mayor AS (SELECT pc.codigo,sum(d.debe-d.haber) saldo FROM asiento_detalle d
        JOIN asientos a ON a.empresa_id=d.empresa_id AND a.id=d.asiento_id
        JOIN periodos pe ON pe.empresa_id=a.empresa_id AND pe.id=a.periodo_id
        JOIN plan_cuentas pc ON pc.empresa_id=d.empresa_id AND pc.id=d.cuenta_id
        WHERE d.empresa_id=$1 AND ${ASIENTO_CONTABILIZADO_SQL} AND pe.codigo_periodo BETWEEN left($2,4)||'-00' AND $2
        AND pc.codigo LIKE '2%' GROUP BY 1)
      SELECT codigo,coalesce(valor,0) valor,coalesce(saldo,0) saldo,coalesce(valor,0)-coalesce(saldo,0) diferencia
      FROM inventario FULL JOIN mayor USING(codigo) ORDER BY codigo`,
      [e, mes],
    );
    const { rows: lotes } = await c.query(
      `SELECT codigo_producto codigo,coalesce(establecimiento,'0000') almacen,
      datos->>'traza' traza,max(datos->>'vence') vence,sum(cantidad_entrada-cantidad_salida) stock
      FROM movimientos_kardex m JOIN articulos_kardex p ON p.empresa_id=m.empresa_id AND p.id=m.producto_id
      WHERE m.empresa_id=$1 AND periodo<=$2 AND datos ? 'traza' AND NOT (datos ? 'anulado')
      GROUP BY 1,2,3 HAVING sum(cantidad_entrada-cantidad_salida)>0 ORDER BY vence,codigo`,
      [e, mes],
    );
    const { rows: observaciones } = await c.query(
      `SELECT p.codigo_producto codigo,coalesce(p.establecimiento,'0000') almacen,
      fecha::text fecha,tipo_operacion_sunat operacion,concat_ws('-',serie_comprobante,numero_comprobante) documento,
      CASE WHEN datos ? 'anulado' THEN 'Anulado · '|| (datos->'anulado'->>'motivo') ELSE 'Falta sustento' END motivo
      FROM movimientos_kardex m JOIN articulos_kardex p ON p.id=m.producto_id AND p.empresa_id=m.empresa_id
      WHERE m.empresa_id=$1 AND m.periodo=$2 AND (datos ? 'anulado' OR
        CASE WHEN tipo_operacion_sunat IN ('01','02','05','06') THEN nullif(serie_comprobante,'') IS NULL
            OR nullif(numero_comprobante,'') IS NULL OR tipo_comprobante_sunat IS NULL
          ELSE nullif(trim(glosa),'') IS NULL END) ORDER BY m.fecha,m.created_at`,
      [e, mes],
    );
    return {
      productos,
      cuentas,
      costos,
      estado,
      lotes,
      observaciones,
      propuesta: JSON.stringify(costos.filter((r) => !new Decimal(r.ventas).isZero())),
      total: costos.reduce((t, r) => t.plus(r.ventas), new Decimal(0)).toFixed(2),
    };
  });
}

export async function detalleMayor(e: string, mes: string, cuenta: string, pagina: number) {
  return (
    await db.query(
      `SELECT pe.codigo_periodo periodo,a.numero asiento,a.glosa,d.debe,d.haber,
    coalesce(compra.serie||'-'||compra.numero,venta.serie||'-'||venta.numero,'') documento
    FROM asiento_detalle d JOIN asientos a ON a.empresa_id=d.empresa_id AND a.id=d.asiento_id
    JOIN periodos pe ON pe.empresa_id=a.empresa_id AND pe.id=a.periodo_id
    JOIN plan_cuentas pc ON pc.empresa_id=d.empresa_id AND pc.id=d.cuenta_id
    LEFT JOIN comprobantes_compra compra ON compra.empresa_id=a.empresa_id AND compra.asiento_id=a.id
    LEFT JOIN comprobantes_venta venta ON venta.empresa_id=a.empresa_id AND venta.asiento_id=a.id
    WHERE d.empresa_id=$1 AND ${ASIENTO_CONTABILIZADO_SQL} AND pe.codigo_periodo BETWEEN left($2,4)||'-00' AND $2
    AND pc.codigo=$3 ORDER BY pe.codigo_periodo DESC,a.numero DESC,d.id LIMIT 101 OFFSET $4`,
      [e, mes, cuenta, (pagina - 1) * 100],
    )
  ).rows;
}
