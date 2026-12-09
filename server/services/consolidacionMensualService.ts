import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { db } from '../config/database';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { Money } from '../utils/decimal';
import { asientoService } from './asientoService';
import { apuntesValorizados, bloquearCosteoKardex, estadoCosteoKardex, importesValorizadosKardex } from './kardexService';
import { bloquearPeriodoInventario, finMes } from './periodoInventario';

type MetodoInventario = 'PERIODICO' | 'PERMANENTE';

interface ResumenContabilizado {
  totalComprasNetas?: number;
  totalVentasNetas?: number;
  totalCostoVentas?: number;
  asientosIds?: string[];
  asientos?: string[];
}

interface ConsolidacionMensualModel {
  id: string;
  empresaId: string;
  periodoId: string;
  metodoInventario: MetodoInventario;
  estado: 'CONTABILIZADO' | 'EXTORNADO';
  totalAsientos: number;
  resumen: ResumenContabilizado;
  claveConsolidacion: string;
  usuarioId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface PeriodoConsolidacion {
  client: PoolClient;
  empresaId: string;
  codigo: string;
  periodoId: string;
  fecha: string;
}

async function enPeriodo<T>(
  empresaId: string, periodo: string, userId: string, ejecutar: (contexto: PeriodoConsolidacion) => Promise<T>,
) {
  if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
  if (typeof periodo !== 'string') throw new Error('Seleccione un mes contable válido.');
  return db.withTenantAndEmpresa(userId, empresaId, async client => {
    let codigo = periodo.replace(/^per-/, '');
    if (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(codigo)) {
      const { rows: [mes] } = await client.query<{ codigo_periodo: string }>(
        'SELECT codigo_periodo FROM periodos WHERE empresa_id=$1 AND id=$2', [empresaId, codigo],
      );
      if (!mes) throw new Error('El período contable no existe.');
      codigo = mes.codigo_periodo;
    }
    const fecha = finMes(codigo);
    const periodoId = await bloquearPeriodoInventario(client, empresaId, codigo);
    await bloquearCosteoKardex(client, empresaId, codigo);
    return ejecutar({ client, empresaId, periodoId, codigo, fecha });
  });
}

async function obtenerActiva({ client, empresaId, codigo }: PeriodoConsolidacion): Promise<ConsolidacionMensualModel | undefined> {
  const { rows: [consolidacion] } = await client.query<ConsolidacionMensualModel>(`
    SELECT id, empresa_id AS "empresaId", periodo_id AS "periodoId", metodo_inventario AS "metodoInventario", estado,
      total_asientos AS "totalAsientos", resumen, clave_consolidacion AS "claveConsolidacion", usuario_id AS "usuarioId",
      created_at AS "createdAt", updated_at AS "updatedAt"
    FROM consolidaciones_mensuales WHERE empresa_id=$1 AND periodo_id IN ($2,$3) AND estado='CONTABILIZADO'
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [empresaId, codigo, 'per-' + codigo]);
  return consolidacion;
}

async function prepararPropuesta({ client, empresaId, periodoId, codigo }: PeriodoConsolidacion, previa?: ConsolidacionMensualModel) {
  const metodoInventario = previa?.metodoInventario ?? (await client.query<{ metodo_inventario: MetodoInventario | null }>(
    'SELECT metodo_inventario FROM empresas WHERE id=$1', [empresaId],
  )).rows[0]?.metodo_inventario;
  if (!metodoInventario) throw new Error('Configure el método de inventario de la empresa.');

  const { rows: [totales] } = await client.query<{ compras: string; ventas: string }>(`
    SELECT
      (SELECT COALESCE(SUM((base_gravada + base_no_gravada + exonerado) * CASE WHEN moneda='USD' THEN tipo_cambio ELSE 1 END *
        CASE WHEN tipo_comprobante='07' THEN -1 ELSE 1 END),0)
        FROM comprobantes_compra WHERE empresa_id=$1 AND periodo_id=$2 AND estado='REGISTRADO') AS compras,
      (SELECT COALESCE(SUM((base_gravada + base_no_gravada + exonerado) * CASE WHEN moneda='USD' THEN tipo_cambio ELSE 1 END *
        CASE WHEN tipo_comprobante='07' THEN -1 ELSE 1 END),0)
        FROM comprobantes_venta WHERE empresa_id=$1 AND periodo_id=$2 AND estado='REGISTRADO') AS ventas`, [empresaId, periodoId]);

  const estado = await estadoCosteoKardex(client, empresaId, codigo, periodoId);
  const importes = previa ? [] : await importesValorizadosKardex(client, empresaId, codigo, periodoId);
  const traslado = metodoInventario === 'PERIODICO'
    ? importes.filter(item => !Money.isEqual(item.compras, 0)).flatMap(item => apuntesValorizados(item.inventario, item.variacion, item.compras))
    : [];
  const costo = estado.costoContabilizado
    ? []
    : importes.filter(item => !Money.isEqual(item.ventas, 0)).flatMap(item => apuntesValorizados(item.costo, item.inventario, item.ventas));

  const codigos = [...new Set([...traslado, ...costo].map(apunte => apunte.codigoCuenta))];
  const { rows: cuentas } = codigos.length ? await client.query<{ codigo: string; nombre: string }>(
    'SELECT codigo, nombre FROM plan_cuentas WHERE empresa_id=$1 AND codigo=ANY($2::text[])', [empresaId, codigos],
  ) : { rows: [] };
  const nombres = new Map(cuentas.map(cuenta => [cuenta.codigo, cuenta.nombre]));

  function proponer(tipo: 'TRASLADO_ALMACEN' | 'COSTO_VENTAS', glosa: string, apuntes: typeof costo) {
    const total = sumar(apuntes.map(apunte => apunte.debe));
    return {
      tipo, subdiarioId: '11', glosa,
      lineas: apuntes.map(({ codigoCuenta, debe, haber }, i) => ({
        linea: i + 1, cuentaCodigo: codigoCuenta, denominacionCuenta: nombres.get(codigoCuenta) ?? codigoCuenta,
        debe, haber, glosaLinea: glosa,
      })),
      totalDebe: total, totalHaber: total, cuadrado: true,
    };
  }

  const asientos = [];
  if (traslado.length) asientos.push(proponer('TRASLADO_ALMACEN', 'Traslado de compras valorizadas a inventario ' + codigo, traslado));
  if (costo.length) asientos.push(proponer('COSTO_VENTAS', 'Costo de ventas según Kardex valorizado ' + codigo, costo));
  const totalDebeGeneral = sumar(asientos.map(asiento => asiento.totalDebe));
  const propuesta = {
    empresaId, periodoId: codigo, metodoInventario, asientos, totalDebeGeneral,
    totalHaberGeneral: totalDebeGeneral, cuadradoGeneral: true, yaContabilizada: Boolean(previa),
    resumen: {
      totalCompras: previa?.resumen.totalComprasNetas ?? Money.toNumber(totales.compras),
      totalVentas: previa?.resumen.totalVentasNetas ?? Money.toNumber(totales.ventas),
      costoVentasCalculado: previa?.resumen.totalCostoVentas
        ?? (estado.costoContabilizado ? 0 : sumar(importes.map(item => item.ventas))),
    },
  };
  return { ...propuesta, huella: createHash('sha256').update(JSON.stringify(propuesta)).digest('hex') };
}

function sumar(importes: (string | number)[]) {
  return Money.toNumber(importes.reduce((saldo, importe) => Money.add(saldo, importe), Money.create(0)));
}

export const consolidacionMensualService = {
  async calcular(empresaId: string, periodo: string, userId: string) {
    return enPeriodo(empresaId, periodo, userId, async contexto => prepararPropuesta(contexto, await obtenerActiva(contexto)));
  },

  async contabilizar(empresaId: string, periodo: string, userId: string, huella?: string) {
    return enPeriodo(empresaId, periodo, userId, async contexto => {
      const { client, periodoId, codigo, fecha } = contexto;
      const existente = await obtenerActiva(contexto);
      if (existente) return { consolidacion: existente, asientosGenerados: [], yaExistia: true };

      const calculo = await prepararPropuesta(contexto);
      if (huella !== undefined && huella !== calculo.huella) throw new Error('La propuesta cambió. Calcule de nuevo antes de contabilizar.');
      if (!calculo.asientos.length) throw new Error('No hay movimientos valorizados pendientes de contabilizar en este mes.');

      const id = randomUUID();
      const clave = 'CONS-' + empresaId + '-' + codigo + '-' + id;
      const asientosGenerados = [];
      for (const propuesta of calculo.asientos) {
        asientosGenerados.push(await asientoService.crearAsiento(empresaId, {
          periodoId, subdiario: propuesta.subdiarioId, fecha, glosa: propuesta.glosa,
          origen: 'AJUSTE', origenId: id, prohibirAutoCreacionCuentas: true,
          lineas: propuesta.lineas.map(linea => ({ ...linea, codigoCuenta: linea.cuentaCodigo })),
        }, userId, client));
      }

      const resumen: ResumenContabilizado = {
        totalComprasNetas: calculo.resumen.totalCompras, totalVentasNetas: calculo.resumen.totalVentas,
        totalCostoVentas: calculo.resumen.costoVentasCalculado, asientosIds: asientosGenerados.map(asiento => asiento.id),
      };
      const { rows: [consolidacion] } = await client.query<ConsolidacionMensualModel>(`
        INSERT INTO consolidaciones_mensuales
          (id, empresa_id, periodo_id, metodo_inventario, total_asientos, resumen, clave_consolidacion, usuario_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        RETURNING id, empresa_id AS "empresaId", periodo_id AS "periodoId", metodo_inventario AS "metodoInventario", estado,
          total_asientos AS "totalAsientos", resumen, clave_consolidacion AS "claveConsolidacion", usuario_id AS "usuarioId",
          created_at AS "createdAt", updated_at AS "updatedAt"`,
      [id, empresaId, codigo, calculo.metodoInventario, asientosGenerados.length, resumen, clave, userId]);
      await auditoriaRepository.registrar({
        empresaId, usuarioId: userId, tablaAfectada: 'consolidaciones_mensuales', registroId: id,
        accion: 'INSERT', datosNuevos: consolidacion,
      }, client);
      return { consolidacion, asientosGenerados, yaExistia: false };
    });
  },

  async extornar(empresaId: string, periodo: string, userId: string, motivo: string) {
    if (typeof motivo !== 'string' || motivo.trim().length < 5 || motivo.trim().length > 150) {
      throw new Error('Ingrese un motivo de extorno de 5 a 150 caracteres.');
    }
    return enPeriodo(empresaId, periodo, userId, async contexto => {
      const { client, periodoId, fecha } = contexto;
      const consolidacion = await obtenerActiva(contexto);
      if (!consolidacion) throw new Error('No existe una consolidación mensual activa para este período.');
      const ids = consolidacion.resumen.asientosIds ?? consolidacion.resumen.asientos ?? [];
      const { rows: originales } = await client.query<{ id: string; estado: string; asiento_extorno_id: string | null }>(`
        SELECT id, estado, asiento_extorno_id FROM asientos WHERE empresa_id=$1 AND periodo_id=$2
          AND (id=ANY($3::uuid[]) OR origen_id IN ($4,$5)) ORDER BY id FOR UPDATE`,
      [empresaId, periodoId, ids, consolidacion.id, consolidacion.claveConsolidacion]);
      if (!originales.length || originales.length !== consolidacion.totalAsientos) {
        throw new Error('La consolidación no coincide con sus asientos en el Libro Diario.');
      }

      const extornosGenerados = [];
      for (const asiento of originales) {
        const extornoId = asiento.estado === 'ANULADO' && asiento.asiento_extorno_id
          ? asiento.asiento_extorno_id
          : (await asientoService.anular(asiento.id, motivo.trim(), userId, empresaId, client, fecha)).extornoId;
        extornosGenerados.push(await asientoService.obtenerPorId(extornoId, client));
      }
      const { rows: [resultado] } = await client.query<{ updated_at: Date }>(`
        UPDATE consolidaciones_mensuales SET estado='EXTORNADO', updated_at=CURRENT_TIMESTAMP
        WHERE empresa_id=$1 AND id=$2 RETURNING updated_at`, [empresaId, consolidacion.id]);
      await auditoriaRepository.registrar({
        empresaId, usuarioId: userId, tablaAfectada: 'consolidaciones_mensuales', registroId: consolidacion.id,
        accion: 'UPDATE', datosNuevos: { estado: 'EXTORNADO', motivo: motivo.trim(), extornosGenerados: extornosGenerados.map(asiento => asiento.id) },
      }, client);
      return {
        consolidacionExtornada: { ...consolidacion, estado: 'EXTORNADO' as const, updatedAt: resultado.updated_at },
        extornosGenerados,
      };
    });
  },
};
