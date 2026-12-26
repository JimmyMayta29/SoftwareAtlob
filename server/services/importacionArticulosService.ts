import { validarArticuloSunat } from '../../shared/catalogoSunat';
import { esIdLoteTrabajadores } from './importacionTrabajadoresService';
import { db } from '../config/database';
import type { LoteImportadoRegistro } from './importacionService';

type ResultadoLote = { insertados: number; actualizados: number; omitidos: number };

function resultadoLote(loteId: string, { insertados, actualizados, omitidos }: ResultadoLote) {
  return {
    loteId,
    insertados,
    actualizados,
    omitidos,
    mensaje: `Lote ${loteId} procesado exitosamente: ${insertados} insertados, ${actualizados} actualizados, ${omitidos} omitidos.`,
  };
}

export async function buscarResultadoArticulos(empresaId: string, loteId: string) {
  if (!esIdLoteTrabajadores(loteId) || !db.isPostgresConnected()) return;
  const lote = await db.withEmpresaTransaction(
    empresaId,
    async (client) =>
      (
        await client.query<ResultadoLote & { revertido_en: Date | null }>(
          `SELECT insertados, actualizados, omitidos, revertido_en FROM lotes_importacion_articulos_kardex WHERE empresa_id=$1 AND id=$2`,
          [empresaId, loteId],
        )
      ).rows[0],
  );
  if (lote?.revertido_en) throw new Error('LOTE_YA_DESHECHO: Este lote ya fue revertido.');
  if (lote) return resultadoLote(loteId, lote);
}

export async function confirmarArticulosCsv(
  empresaId: string,
  loteId: string,
  usuarioId: string,
  filas: Record<string, string>[],
  actualizar: boolean,
) {
  return db.withEmpresaTransaction(empresaId, async (client) => {
    const reservado = await client.query(
      `INSERT INTO lotes_importacion_articulos_kardex (id,empresa_id,usuario_id)
      VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [loteId, empresaId, usuarioId],
    );
    if (!reservado.rowCount) {
      const {
        rows: [lote],
      } = await client.query<ResultadoLote & { revertido_en: Date | null }>(
        `SELECT insertados, actualizados, omitidos, revertido_en FROM lotes_importacion_articulos_kardex WHERE empresa_id=$1 AND id=$2`,
        [empresaId, loteId],
      );
      if (!lote || lote.revertido_en)
        throw new Error('LOTE_NO_DISPONIBLE: El lote ya fue revertido o corresponde a otra empresa.');
      return resultadoLote(loteId, lote);
    }

    let insertados = 0;
    let actualizados = 0;
    let omitidos = 0;

    const cuentas = new Set(
      (
        await client.query(
          `SELECT codigo FROM plan_cuentas WHERE empresa_id=$1
      AND is_active AND NOT coalesce(es_inactiva,false) AND permite_movimiento`,
          [empresaId],
        )
      ).rows.map((r) => r.codigo),
    );
    for (const f of [...filas].sort(
      (a, b) => a.codigo.localeCompare(b.codigo) || a.establecimiento.localeCompare(b.establecimiento),
    )) {
      if (f._repetida) {
        omitidos++;
        continue;
      }
      validarArticuloSunat(f.unidadmedida || 'NIU', f.tipoexistencia || '01');
      if (!cuentas.has(f.cuentainventario || '20111') || !cuentas.has(f.cuentacostoventa || '69111'))
        throw new Error('Revise las cuentas de inventario y costo de ventas del artículo ' + f.codigo);
      const result = await client.query(
        `INSERT INTO articulos_kardex
        (empresa_id,codigo_producto,descripcion,unidad_medida_sunat,tipo_existencia_sunat,cuenta_existencias_pcge,cuenta_costo_ventas_pcge,establecimiento,lote_importacion_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
        [
          empresaId,
          f.codigo,
          f.descripcion,
          f.unidadmedida || 'NIU',
          f.tipoexistencia || '01',
          f.cuentainventario || '20111',
          f.cuentacostoventa || '69111',
          f.establecimiento,
          loteId,
        ],
      );
      if (result.rowCount) insertados++;
      else if (!actualizar) omitidos++;
      else {
        const cambio = await client.query(
          `UPDATE articulos_kardex SET descripcion=$4,updated_at=clock_timestamp()
          WHERE empresa_id=$1 AND codigo_producto=$2 AND COALESCE(establecimiento,'0000')=$3`,
          [empresaId, f.codigo, f.establecimiento, f.descripcion],
        );
        if (!cambio.rowCount) throw new Error('El catálogo cambió. Repita el análisis.');
        actualizados++;
      }
    }
    await client.query(
      `UPDATE lotes_importacion_articulos_kardex SET insertados=$1, actualizados=$2, omitidos=$3
      WHERE empresa_id=$4 AND id=$5`,
      [insertados, actualizados, omitidos, empresaId, loteId],
    );
    return resultadoLote(loteId, { insertados, actualizados, omitidos });
  });
}

export async function listarLotesArticulos(empresaId: string) {
  return db.withEmpresaTransaction(
    empresaId,
    async (client) =>
      (
        await client.query<LoteImportadoRegistro>(
          `
    SELECT lote.id AS "loteId", lote.empresa_id AS "empresaId", 'ARTICULOS' AS "tipoMaestro",
      lote.insertados AS "totalRegistros", lote.creado_en AS "fechaImportacion", lote.usuario_id AS "usuarioId",
      lote.revertido_en IS NULL AS activo,
      ARRAY(SELECT t.id FROM articulos_kardex t WHERE t.empresa_id=lote.empresa_id AND t.lote_importacion_id=lote.id) AS "idsRegistros"
    FROM lotes_importacion_articulos_kardex lote WHERE lote.empresa_id=$1 ORDER BY lote.creado_en DESC`,
          [empresaId],
        )
      ).rows,
  );
}

export async function deshacerArticulosCsv(empresaId: string, loteId: string) {
  return db.withEmpresaTransaction(empresaId, async (client) => {
    const {
      rows: [lote],
    } = await client.query<{ insertados: number; revertido_en: Date | null }>(
      `SELECT insertados,revertido_en FROM lotes_importacion_articulos_kardex WHERE empresa_id=$1 AND id=$2 FOR UPDATE`,
      [empresaId, loteId],
    );
    if (!lote) throw new Error('LOTE_NO_ENCONTRADO: El lote no existe o pertenece a otra empresa.');
    if (lote.revertido_en) throw new Error('LOTE_YA_DESHECHO: Este lote ya fue revertido.');
    if (!lote.insertados) throw new Error('LOTE_SIN_ALTAS: No hay artículos incorporados por este lote.');

    const filas = await client.query(
      `SELECT id,updated_at=created_at AND stock_actual=0 AND costo_total_valorado=0 AS intacto
      FROM articulos_kardex WHERE empresa_id=$1 AND lote_importacion_id=$2 ORDER BY id FOR UPDATE`,
      [empresaId, loteId],
    );
    if (
      filas.rowCount !== lote.insertados ||
      filas.rows.some((r) => !r.intacto) ||
      (
        await client.query(
          'SELECT 1 FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=ANY($2::uuid[]) LIMIT 1',
          [empresaId, filas.rows.map((r) => r.id)],
        )
      ).rowCount
    )
      throw new Error('Hay artículos modificados o con movimientos. No se puede revertir el lote.');
    await client.query('DELETE FROM articulos_kardex WHERE empresa_id=$1 AND lote_importacion_id=$2', [
      empresaId,
      loteId,
    ]);
    await client.query(
      `UPDATE lotes_importacion_articulos_kardex SET revertido_en=CURRENT_TIMESTAMP
      WHERE empresa_id=$1 AND id=$2`,
      [empresaId, loteId],
    );
    return { exito: true, mensaje: `Lote revertido. Se eliminaron ${lote.insertados} artículos incorporados.` };
  });
}
