import type { PoolClient } from 'pg';
import { db } from '../config/database';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { asientoService } from './asientoService';

export async function anularComprobantePersistido<T extends { periodoId: string; estado: string; asientoId?: string | null; version: number; updatedAt: string }>(
  tipo: 'compra' | 'venta', empresaId: string, id: string, motivo: string, usuarioId: string,
  cargarComprobante: (client: PoolClient) => Promise<T | null>
): Promise<T> {
  return db.withTenantAndEmpresa(usuarioId, empresaId, async client => {
    const comprobante = await cargarComprobante(client);
    if (!comprobante) throw new Error('COMPROBANTE_NO_ENCONTRADO: El comprobante no existe.');
    if (comprobante.estado === 'ANULADO') throw new Error('COMPROBANTE_YA_ANULADO: El comprobante ya está anulado.');

    const { rows: [periodo] } = await client.query(`SELECT estado FROM periodos
      WHERE empresa_id = $1 AND id = $2 FOR SHARE`, [empresaId, comprobante.periodoId]);
    if (!periodo) throw new Error('PERIODO_NO_ENCONTRADO: El período del comprobante no existe.');
    if (periodo.estado !== 'ABIERTO') throw new Error('PERIODO_CERRADO: No se pueden anular comprobantes en un período bloqueado.');

    const esCompra = tipo === 'compra';
    const tabla = esCompra ? 'comprobantes_compra' : 'comprobantes_venta';
    const cartera = esCompra ? 'cuentas_por_pagar' : 'cuentas_por_cobrar';
    const aplicaciones = esCompra ? 'aplicaciones_pago' : 'aplicaciones_cobranza';
    const cuenta = esCompra ? 'cuenta_por_pagar_id' : 'cuenta_por_cobrar_id';
    const params = [empresaId, id];

    const vinculado=await client.query(`SELECT 1 FROM ${tabla} d JOIN movimientos_kardex m ON m.empresa_id=d.empresa_id
      AND m.tipo_operacion_sunat=$3 AND m.tipo_comprobante_sunat=trim(d.tipo_comprobante)
      AND upper(m.serie_comprobante)=upper(d.serie) AND ltrim(m.numero_comprobante,'0')=ltrim(d.numero,'0')
      JOIN anexos a ON a.empresa_id=d.empresa_id AND a.id=d.${esCompra?'proveedor_id':'cliente_id'}
      WHERE d.empresa_id=$1 AND d.id=$2 AND NOT (m.datos ? 'anulado')
      AND ($3='01' OR m.datos->>'tercero' IS NULL OR m.datos->>'tercero'=a.numero_documento) LIMIT 1`,[empresaId,id,esCompra?'02':'01']);
    if(vinculado.rowCount) throw new Error('Anule primero los movimientos vinculados en el Kardex.');

    // El registro de pagos y cobros toma este mismo bloqueo de cartera.
    const { rows: [saldo] } = await client.query(`SELECT id FROM ${cartera}
      WHERE empresa_id = $1 AND comprobante_id = $2 FOR UPDATE`, params);
    if (saldo) {
      const { rowCount } = await client.query(`SELECT 1 FROM ${aplicaciones} app
        LEFT JOIN movimientos_tesoreria m ON m.empresa_id = app.empresa_id AND m.id = app.movimiento_tesoreria_id
        LEFT JOIN asientos a ON a.empresa_id = app.empresa_id AND a.id = app.asiento_id
        WHERE app.empresa_id = $1 AND app.${cuenta} = $2 AND COALESCE(m.estado, a.estado, 'REGISTRADO') <> 'ANULADO'
        LIMIT 1`, [empresaId, saldo.id]);
      if (rowCount) throw new Error('COMPROBANTE_CON_APLICACIONES: Anule primero los pagos o cobros aplicados.');
    }

    if (esCompra) {
      const { rows } = await client.query(`SELECT estado FROM detracciones
        WHERE empresa_id = $1 AND comprobante_id = $2 AND tipo_operacion = 'COMPRA' FOR UPDATE`, params);
      if (rows.some(fila => fila.estado === 'DEPOSITADA')) {
        throw new Error('DETRACCION_DEPOSITADA: Revise el depósito de detracción antes de anular el comprobante.');
      }
      await client.query(`UPDATE detracciones SET estado = 'NO_APLICA', updated_at = NOW()
        WHERE empresa_id = $1 AND comprobante_id = $2 AND tipo_operacion = 'COMPRA'`, params);
    }

    if (comprobante.asientoId) {
      await asientoService.anularAsiento(empresaId, comprobante.asientoId, motivo, usuarioId, client);
    }
    await client.query(`UPDATE ${cartera} SET estado = 'CANCELADO', saldo = 0, updated_at = NOW()
      WHERE empresa_id = $1 AND comprobante_id = $2`, params);
    const { rows: [actualizado] } = await client.query(`UPDATE ${tabla}
      SET estado = 'ANULADO', version = version + 1, updated_at = NOW(), updated_by = $3
      WHERE empresa_id = $1 AND id = $2 RETURNING version, updated_at`, [...params, usuarioId]);

    const resultado: T = { ...comprobante, estado: 'ANULADO', version: actualizado.version,
      updatedAt: actualizado.updated_at.toISOString() };
    await auditoriaRepository.registrar({ empresaId, usuarioId, tablaAfectada: tabla, registroId: id, accion: 'ANULAR',
      datosAnteriores: comprobante, datosNuevos: resultado }, client);
    return resultado;
  });
}
