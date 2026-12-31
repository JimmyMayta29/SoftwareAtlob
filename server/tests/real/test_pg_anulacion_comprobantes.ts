import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { db } from '../../config/database';
import { operacionesController } from '../../controllers/operacionesController';
import { auditoriaRepository } from '../../repositories/auditoriaRepository';
import { librosEEFFService } from '../../services/librosEEFFService';
import { asientoService } from '../../services/asientoService';

export async function probarAnulacionComprobantes(empresaId: string, usuarioId: string, periodo: string,
  documentos: { tipo: 'compra' | 'venta'; id: string; asientoId: string; saldo: number }[]) {
  const motivo = 'Anulación de comprobante de prueba';
  for (const documento of documentos) {
    const tabla = `comprobantes_${documento.tipo}`;
    const cartera = documento.tipo === 'compra' ? 'cuentas_por_pagar' : 'cuentas_por_cobrar';
    await db.query(`UPDATE ${tabla} SET asiento_id = $3 WHERE empresa_id = $1 AND id = $2`,
      [empresaId, documento.id, documento.asientoId]);

    const leer = async () => (await db.query(`SELECT d.estado, c.estado AS cartera, c.saldo::float8 AS saldo,
      a.estado AS asiento, a.asiento_extorno_id AS extorno, e.fecha::text AS fecha_extorno, a.fecha::text AS fecha_original
      FROM ${tabla} d JOIN ${cartera} c ON c.comprobante_id = d.id AND c.empresa_id = d.empresa_id
      JOIN asientos a ON a.id = d.asiento_id AND a.empresa_id = d.empresa_id
      LEFT JOIN asientos e ON e.id = a.asiento_extorno_id AND e.empresa_id = a.empresa_id
      WHERE d.empresa_id = $1 AND d.id = $2`, [empresaId, documento.id])).rows[0];
    const original = await leer();
    assert.equal(original.saldo, documento.saldo);

    const controlador = documento.tipo === 'compra' ? operacionesController.anularCompra : operacionesController.anularVenta;
    const anular = async () => {
      let estado = 0;
      let datos: { error?: string } = {};
      await controlador({ empresaId, user: { id: usuarioId }, params: { id: documento.id }, body: { motivo } } as unknown as Request,
        { status(codigo: number) { estado = codigo; return this; }, json(cuerpo: typeof datos) { datos = cuerpo; } } as unknown as Response);
      return { estado, error: datos.error };
    };

    const registrar = auditoriaRepository.registrar;
    try {
      auditoriaRepository.registrar = async (evento, client) => {
        if (evento.tablaAfectada === tabla && evento.accion === 'ANULAR') {
          assert.ok(client, 'La auditoría debe participar en la anulación');
          throw new Error('FALLO_COMPROBANTE_PRUEBA');
        }
        return registrar.call(auditoriaRepository, evento, client);
      };
      assert.match((await anular()).error ?? '', /FALLO_COMPROBANTE_PRUEBA/);
    } finally {
      auditoriaRepository.registrar = registrar;
    }
    assert.deepEqual(await leer(), original, 'La anulación incompleta debe revertir cartera, comprobante y asiento');

    const intentos = await Promise.all([anular(), anular()]);
    assert.equal(intentos.filter(r => r.estado === 200).length, 1, JSON.stringify(intentos));
    assert.match(intentos.find(r => r.estado !== 200)?.error ?? '', /COMPROBANTE_YA_ANULADO/);
    const actual = await leer();
    assert.equal(actual.estado, 'ANULADO');
    assert.equal(actual.asiento, 'ANULADO');
    assert.equal(actual.cartera, 'CANCELADO');
    assert.equal(actual.saldo, 0);
    assert.equal(actual.fecha_extorno, actual.fecha_original, 'La reversión debe conservar la fecha del período');

    const diario = await librosEEFFService.obtenerAsientosContabilizados(empresaId, periodo);
    const primero = diario.find(a => a.id === documento.asientoId);
    const extorno = diario.find(a => a.id === actual.extorno);
    assert.ok(primero && extorno, 'El Diario debe incluir las dos mitades de la reversión');
    // El extorno ordena cargos antes que abonos; se compara el conjunto completo, con sus repeticiones.
    assert.deepEqual(extorno.items.map((l: any) => JSON.stringify([l.codigoCuenta, l.debe, l.haber])).sort(),
      primero.items.map((l: any) => JSON.stringify([l.codigoCuenta, l.haber, l.debe])).sort());
    await assert.rejects(asientoService.anular(actual.extorno, motivo, usuarioId, empresaId), /EXTORNO_INMUTABLE/);
  }
  console.log('✅ Anulación de compras y ventas: cartera, extorno, Diario, concurrencia y rollback verificados.');
}
