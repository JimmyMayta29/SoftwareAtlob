import { validarArticuloSunat, codigoSunatValido } from '../../shared/catalogoSunat';
import crypto from 'crypto';
import type { PoolClient } from 'pg';
import Decimal from 'decimal.js';
import { bloquearPeriodoInventario, finMes } from './periodoInventario';
import { db, contexto } from '../config/database';
import { Money } from '../utils/decimal';
import { asientoService, ASIENTOS_MEMORIA } from './asientoService';

export interface FichaInventario {
  barras?: string;
  familia?: string;
  minimo?: number;
  maximo?: number;
  control?: 'LIBRE' | 'LOTE' | 'SERIE';
  presentacion?: string;
  factor?: number;
  proveedor?: string;
  codigoExterno?: string;
}

export interface ProductoKardexModel {
  ficha?: FichaInventario;
  id: string;
  empresaId: string;
  codigoProducto: string;
  descripcion: string;
  unidadMedidaSUNAT: string; // NIU (Unidades), KGM (Kilos), LTR (Litros), etc. Tabla 6 SUNAT
  tipoExistenciaSUNAT: string; // 01=Mercaderías, 02=Productos terminados, 03=Materias primas
  metodoValuacion: 'PROMEDIO_PONDERADO' | 'PEPS';
  cuentaExistenciasPCGE: string; // Ej: 20111
  cuentaCostoVentasPCGE: string; // Ej: 69111
  cuentaVariacionPCGE: string; // Ej: 6111
  establecimiento?: string;
  stockActual: number;
  costoUnitarioActual: number;
  costoTotalValorado: number;
  createdAt: string;
  updatedAt: string;
}

export interface MovimientoKardexModel {
  folio?: string;
  datos?: { traza?: string; vence?: string; origen?: string; usuario?: string; documento?: string; linea?: number };
  id: string;
  empresaId: string;
  productoId: string;
  periodo: string;
  fecha: string;
  tipoComprobanteSUNAT?: string; // 01=Factura, 03=Boleta, 09=Guía de remisión
  serieComprobante?: string;
  numeroComprobante?: string;
  tipoOperacionSUNAT: string; // 01=Venta, 02=Compra, 05=Devolución, 16=Saldo Inicial
  // ENTRADAS
  cantidadEntrada: number;
  costoUnitarioEntrada: number;
  costoTotalEntrada: number;
  // SALIDAS
  cantidadSalida: number;
  costoUnitarioSalida: number;
  costoTotalSalida: number;
  // SALDOS FINALES
  saldoCantidad: number;
  saldoCostoUnitario: number;
  saldoCostoTotal: number;
  glosa?: string;
  createdAt: string;
}

export const PRODUCTOS_KARDEX_MEMORIA: ProductoKardexModel[] = [];
export const ARTICULOS_MEMORIA = PRODUCTOS_KARDEX_MEMORIA;
export type ArticuloKardexModel = ProductoKardexModel;
export const MOVIMIENTOS_KARDEX_MEMORIA: MovimientoKardexModel[] = [];

function productoDb(r: any): ProductoKardexModel {
  return {
    id: r.id,
    empresaId: r.empresa_id,
    codigoProducto: r.codigo_producto,
    descripcion: r.descripcion,
    unidadMedidaSUNAT: r.unidad_medida_sunat,
    tipoExistenciaSUNAT: r.tipo_existencia_sunat,
    metodoValuacion: r.metodo_valuacion,
    cuentaExistenciasPCGE: r.cuenta_existencias_pcge,
    cuentaCostoVentasPCGE: r.cuenta_costo_ventas_pcge,
    cuentaVariacionPCGE: r.cuenta_variacion_pcge,
    ficha: r.ficha,
    establecimiento: r.establecimiento || '0000',
    stockActual: Number(r.stock_actual),
    costoUnitarioActual: Number(r.costo_unitario_actual),
    costoTotalValorado: Number(r.costo_total_valorado),
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export function movimientoDb(m: any): MovimientoKardexModel {
  return {
    folio: m.folio,
    datos: m.datos,
    id: m.id,
    empresaId: m.empresa_id,
    productoId: m.producto_id,
    periodo: m.periodo,
    fecha: m.fecha,
    tipoComprobanteSUNAT: m.tipo_comprobante_sunat,
    serieComprobante: m.serie_comprobante,
    numeroComprobante: m.numero_comprobante,
    tipoOperacionSUNAT: m.tipo_operacion_sunat,
    cantidadEntrada: Number(m.cantidad_entrada),
    costoUnitarioEntrada: Number(m.costo_unitario_entrada),
    costoTotalEntrada: Number(m.costo_total_entrada),
    cantidadSalida: Number(m.cantidad_salida),
    costoUnitarioSalida: Number(m.costo_unitario_salida),
    costoTotalSalida: Number(m.costo_total_salida),
    saldoCantidad: Number(m.saldo_cantidad),
    saldoCostoUnitario: Number(m.saldo_costo_unitario),
    saldoCostoTotal: Number(m.saldo_costo_total),
    glosa: m.glosa,
    createdAt: new Date(m.created_at).toISOString(),
  };
}

export function bloquearCosteoKardex(client: PoolClient, empresaId: string, periodo: string) {
  return client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`kardex:${empresaId}:${periodo}`]);
}

export async function estadoCosteoKardex(client: PoolClient, empresaId: string, periodo: string, periodoId: string) {
  const {
    rows: [estado],
  } = await client.query<{ costoContabilizado: boolean; consolidado: boolean }>(
    `
    SELECT EXISTS (
      SELECT 1 FROM asientos WHERE empresa_id=$1 AND periodo_id=$2 AND estado='CONTABILIZADO'
      AND (origen_id='KARDEX_COSTO' OR glosa LIKE 'Asiento mensual de Costo de Ventas según Kardex Valorado%')
    ) AS "costoContabilizado", EXISTS (
      SELECT 1 FROM consolidaciones_mensuales WHERE empresa_id=$1 AND periodo_id IN ($3, $4) AND estado='CONTABILIZADO'
    ) AS consolidado`,
    [empresaId, periodoId, periodo, `per-${periodo}`],
  );
  return estado;
}

export async function importesValorizadosKardex(
  client: PoolClient,
  empresaId: string,
  periodo: string,
  periodoId: string,
) {
  const { rows } = await client.query<{
    inventario: string;
    costo: string;
    variacion: string;
    compras: string;
    ventas: string;
  }>(
    `
    SELECT p.cuenta_existencias_pcge AS inventario, p.cuenta_costo_ventas_pcge AS costo,
      p.cuenta_variacion_pcge AS variacion,
      SUM(CASE m.tipo_operacion_sunat WHEN '02' THEN m.costo_total_entrada WHEN '06' THEN -m.costo_total_salida ELSE 0 END) AS compras,
      SUM(CASE m.tipo_operacion_sunat WHEN '01' THEN m.costo_total_salida WHEN '05' THEN -m.costo_total_entrada ELSE 0 END) AS ventas
    FROM movimientos_kardex m JOIN articulos_kardex p ON p.id=m.producto_id AND p.empresa_id=m.empresa_id
    WHERE m.empresa_id=$1 AND m.periodo=$2 AND NOT (m.datos ? 'anulado') AND m.tipo_operacion_sunat IN ('01','02','05','06')
    AND (m.tipo_operacion_sunat IN ('02','06') OR NOT EXISTS (
      SELECT 1 FROM comprobantes_venta v
      JOIN asientos a ON a.id=v.asiento_id AND a.empresa_id=v.empresa_id AND a.estado='CONTABILIZADO'
      JOIN asiento_detalle d ON d.asiento_id=a.id AND d.empresa_id=a.empresa_id
      JOIN plan_cuentas c ON c.id=d.cuenta_id AND c.empresa_id=d.empresa_id
      WHERE v.empresa_id=m.empresa_id AND v.periodo_id=$3 AND v.estado='REGISTRADO'
        AND btrim(v.tipo_comprobante)=m.tipo_comprobante_sunat AND v.serie=m.serie_comprobante
        AND ltrim(v.numero,'0')=ltrim(m.numero_comprobante,'0') AND c.codigo LIKE '69%'
        AND ((m.tipo_operacion_sunat='01' AND d.debe>0) OR (m.tipo_operacion_sunat='05' AND d.haber>0))
    ))
    GROUP BY 1,2,3 ORDER BY 1,2,3`,
    [empresaId, periodo, periodoId],
  );
  return rows;
}

export function apuntesValorizados(debe: string, haber: string, importe: string) {
  const monto = Money.toNumber(importe);
  return [
    { codigoCuenta: debe, debe: Math.max(monto, 0), haber: Math.max(-monto, 0) },
    { codigoCuenta: haber, debe: Math.max(-monto, 0), haber: Math.max(monto, 0) },
  ];
}

export const kardexService = {
  /**
   * Registra un nuevo producto en el catálogo de inventarios
   */
  async registrarProducto(
    empresaId: string,
    input: {
      ficha?: FichaInventario;
      codigoProducto: string;
      descripcion: string;
      unidadMedidaSUNAT?: string;
      tipoExistenciaSUNAT?: string;
      metodoValuacion?: 'PROMEDIO_PONDERADO' | 'PEPS';
      establecimiento?: string;
      cuentaExistenciasPCGE?: string;
      cuentaCostoVentasPCGE?: string;
    },
  ): Promise<ProductoKardexModel> {
    validarArticuloSunat(input.unidadMedidaSUNAT || 'NIU', input.tipoExistenciaSUNAT || '01');
    const rawId = `prod-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    if (input.metodoValuacion === 'PEPS')
      throw new Error('El registro de movimientos admite promedio ponderado móvil.');
    const finalId = rawId;
    if (db.isPostgresConnected()) {
      const res = await db.query(
        `INSERT INTO articulos_kardex (empresa_id, codigo_producto, descripcion, unidad_medida_sunat,
          tipo_existencia_sunat, cuenta_existencias_pcge, cuenta_costo_ventas_pcge, establecimiento,ficha)
         SELECT $1,$2,$3,$4,$5,$6::text,$7::text,$8,$9 WHERE
          (SELECT count(DISTINCT codigo) FROM plan_cuentas WHERE empresa_id=$1::uuid AND codigo IN ($6,$7)
           AND is_active AND NOT coalesce(es_inactiva,false) AND permite_movimiento)=2 RETURNING *`,
        [
          empresaId,
          input.codigoProducto,
          input.descripcion,
          input.unidadMedidaSUNAT || 'NIU',
          input.tipoExistenciaSUNAT || '01',
          input.cuentaExistenciasPCGE || '20111',
          input.cuentaCostoVentasPCGE || '69111',
          input.establecimiento || '0000',
          input.ficha || {},
        ],
      );
      if (!res.rows.length)
        throw new Error(
          'Revise las cuentas de inventario y costo de ventas. Deben estar activas y admitir movimientos.',
        );
      return productoDb(res.rows[0]);
    }
    const nuevo: ProductoKardexModel = {
      id: finalId,
      empresaId,
      codigoProducto: input.codigoProducto,
      descripcion: input.descripcion,
      unidadMedidaSUNAT: input.unidadMedidaSUNAT || 'NIU',
      tipoExistenciaSUNAT: input.tipoExistenciaSUNAT || '01',
      metodoValuacion: input.metodoValuacion || 'PROMEDIO_PONDERADO',
      cuentaExistenciasPCGE: input.cuentaExistenciasPCGE || '20111',
      cuentaCostoVentasPCGE: input.cuentaCostoVentasPCGE || '69111',
      cuentaVariacionPCGE: '6111',
      establecimiento: input.establecimiento,
      stockActual: 0,
      costoUnitarioActual: 0,
      costoTotalValorado: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (!db.isPostgresConnected()) PRODUCTOS_KARDEX_MEMORIA.push(nuevo);
    return nuevo;
  },

  /**
   * Lista los productos del catálogo de inventarios
   */
  async listarProductos(empresaId: string): Promise<ProductoKardexModel[]> {
    if (db.isPostgresConnected()) {
      const res = await db.query(
        'SELECT * FROM articulos_kardex WHERE empresa_id=$1 ORDER BY codigo_producto,establecimiento',
        [empresaId],
      );
      return res.rows.map(productoDb);
    }
    return PRODUCTOS_KARDEX_MEMORIA.filter((p) => p.empresaId === empresaId);
  },

  /**
   * Registra un movimiento de entrada o salida aplicando el método de valuación
   */
  async registrarMovimiento(
    empresaId: string,
    input: {
      productoId: string;
      periodo: string;
      fecha: string;
      tipoOperacionSUNAT: string; // 01=Venta, 02=Compra, 16=Saldo Inicial
      tipoComprobanteSUNAT?: string;
      serieComprobante?: string;
      numeroComprobante?: string;
      cantidad: number;
      costoUnitario?: number; // Requerido para entradas
      glosa?: string;
      sentidoAjuste?: 'ENTRADA' | 'SALIDA';
      origen?: string;
      linea?: number;
      tercero?: string;
      solicitud?: string;
      traza?: string;
      vence?: string;
      paquetes?: boolean;
      flete?: number;
      ingreso?: number;
      contado?: number;
      esperado?: number;
    },
    userId?: string,
    tx?: PoolClient,
    valorExacto?: number,
  ): Promise<MovimientoKardexModel> {
    input = {
      ...input,
      serieComprobante: input.serieComprobante?.trim().toUpperCase(),
      numeroComprobante: input.numeroComprobante?.trim().replace(/^0+(?=\d)/, ''),
    };
    const { solicitud, ...contenido } = input;
    const huella = crypto
      .createHash('sha256')
      .update(JSON.stringify(contenido, Object.keys(contenido).sort()))
      .digest('hex');
    const devolucion = ['05', '06'].includes(input.tipoOperacionSUNAT);
    if (devolucion && !input.origen) throw new Error('Seleccione el movimiento original de la devolución.');
    if (devolucion && input.costoUnitario !== undefined)
      throw new Error('El costo se obtiene del movimiento original.');
    if (input.flete && (input.tipoOperacionSUNAT !== '02' || input.flete < 0))
      throw new Error('El flete corresponde a una compra.');
    let exacto = valorExacto;
    let clave: string | undefined;
    let documento: string | undefined;
    if (!Number.isFinite(input.cantidad) || input.cantidad <= 0 || new Decimal(input.cantidad).decimalPlaces() > 4) {
      throw new Error('Ingrese una cantidad positiva con hasta cuatro decimales.');
    }
    const fechaFin = finMes(input.periodo);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(input.fecha) ||
      !input.fecha.startsWith(input.periodo + '-') ||
      input.fecha.endsWith('-00') ||
      input.fecha > fechaFin
    )
      throw new Error('La fecha debe pertenecer al período seleccionado.');
    const operacion = input.tipoOperacionSUNAT;
    if (input.tipoComprobanteSUNAT && !codigoSunatValido(10, input.tipoComprobanteSUNAT))
      throw new Error('Tipo de comprobante inválido para la tabla 10 del PLE.');
    if (
      !['01', '02', '05', '06', '10', '16', '28', ...(tx ? ['11', '21'] : [])].includes(operacion) ||
      (operacion === '28' && !input.sentidoAjuste)
    ) {
      throw new Error('Seleccione una operación de inventario válida.');
    }
    const esEntrada =
      ['02', '16', '05', '21'].includes(operacion) || (operacion === '28' && input.sentidoAjuste === 'ENTRADA');
    if (
      esEntrada &&
      !devolucion &&
      exacto === undefined &&
      (!Number.isFinite(input.costoUnitario) ||
        input.costoUnitario! < 0 ||
        new Decimal(input.costoUnitario!).decimalPlaces() > 4)
    ) {
      throw new Error('Ingrese un costo unitario con hasta cuatro decimales.');
    }

    const registrar = async (client?: PoolClient): Promise<MovimientoKardexModel> => {
      let producto: ProductoKardexModel | undefined;
      if (client) {
        const periodoId = await bloquearPeriodoInventario(client, empresaId, input.periodo);
        await bloquearCosteoKardex(client, empresaId, input.periodo);
        const estado = await estadoCosteoKardex(client, empresaId, input.periodo, periodoId);
        if (estado.consolidado || (estado.costoContabilizado && ['01', '05'].includes(operacion))) {
          throw new Error('El costo de ventas del mes ya fue contabilizado.');
        }
        const byId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(input.productoId);
        const { rows } = await client.query(
          `SELECT * FROM articulos_kardex
          WHERE empresa_id=$1 AND ${byId ? 'id' : 'codigo_producto'}=$2 ORDER BY id LIMIT 2 FOR UPDATE`,
          [empresaId, input.productoId],
        );
        if (rows.length > 1) throw new Error('Seleccione el almacén del artículo.');
        if (rows[0]) {
          producto = productoDb(rows[0]);
          if (input.serieComprobante && input.numeroComprobante && ['01', '02', '05', '06'].includes(operacion)) {
            documento = JSON.stringify([
              operacion,
              input.tipoComprobanteSUNAT,
              input.serieComprobante,
              input.numeroComprobante,
              ['02', '06'].includes(operacion) ? input.tercero || '' : '',
            ]);
            clave = JSON.stringify([documento, producto.codigoProducto, producto.establecimiento, input.linea || 1]);
          } else if (solicitud) clave = operacion + ':' + solicitud;
          if (clave) {
            const prev = (
              await client.query(
                `SELECT *,fecha::text AS fecha FROM movimientos_kardex
              WHERE empresa_id=$1 AND clave=$2`,
                [empresaId, clave],
              )
            ).rows[0];
            if (
              !prev &&
              documento &&
              (
                await client.query(
                  `SELECT 1 FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=$2
              AND tipo_operacion_sunat=$3 AND tipo_comprobante_sunat=$4 AND upper(serie_comprobante)=$5
              AND ltrim(numero_comprobante,'0')=ltrim($6,'0') AND clave IS NULL AND NOT (datos ? 'anulado') LIMIT 1`,
                  [
                    empresaId,
                    producto.id,
                    operacion,
                    input.tipoComprobanteSUNAT,
                    input.serieComprobante,
                    input.numeroComprobante,
                  ],
                )
              ).rowCount
            )
              throw new Error('El documento ya figura en el historial anterior. Revise el movimiento original.');
            if (prev) {
              if (prev.datos.huella !== huella || prev.producto_id !== producto.id)
                throw new Error('Documento o solicitud ya registrado con otros datos. Revise la línea.');
              return movimientoDb(prev);
            }
          }
          if (
            input.contado !== undefined &&
            (input.esperado !== producto.stockActual ||
              !new Decimal(input.contado)
                .minus(producto.stockActual)
                .eq(new Decimal(input.cantidad).times(esEntrada ? 1 : -1)))
          )
            throw new Error('El saldo cambió. Actualice y repita el conteo.');
          if (input.paquetes) {
            if (!producto.ficha?.factor || !producto.ficha.presentacion)
              throw new Error('Falta configurar la presentación.');
            input.cantidad = new Decimal(input.cantidad).times(producto.ficha.factor).toNumber();
            if (new Decimal(input.cantidad).dp() > 4) throw new Error('Conversión con más de cuatro decimales.');
            if (operacion === '02')
              exacto = Money.round(new Decimal(contenido.cantidad).times(input.costoUnitario!)).toNumber();
            else if (operacion !== '01') throw new Error('Use la unidad base para esta operación.');
          }
          if (devolucion) {
            const original = (
              await client.query(
                `SELECT * FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=$2
              AND folio=$3 AND tipo_operacion_sunat=$4 AND NOT (datos ? 'anulado')`,
                [empresaId, producto.id, input.origen, operacion === '05' ? '01' : '02'],
              )
            ).rows[0];
            if (
              !original ||
              original.datos.traza !== input.traza ||
              (operacion === '06' && original.datos.tercero !== input.tercero)
            )
              throw new Error('El movimiento original no corresponde a la devolución.');
            const dev = (
              await client.query(
                `SELECT coalesce(sum(cantidad_entrada+cantidad_salida),0) AS unidades,
              coalesce(sum(costo_total_entrada+costo_total_salida),0) AS valor FROM movimientos_kardex
              WHERE empresa_id=$1 AND datos->>'origen'=$2 AND NOT (datos ? 'anulado')`,
                [empresaId, input.origen],
              )
            ).rows[0];
            const unidades = new Decimal(original.cantidad_entrada).plus(original.cantidad_salida);
            const importe = new Decimal(original.costo_total_entrada).plus(original.costo_total_salida);
            const acumulado = new Decimal(dev.unidades).plus(input.cantidad);
            if (acumulado.gt(unidades)) throw new Error('La devolución supera la cantidad pendiente.');
            exacto = Money.round(importe.times(acumulado).div(unidades)).minus(dev.valor).toNumber();
            input.vence = original.datos.vence;
          }
          const control = producto.ficha?.control || 'LIBRE';
          if (control !== 'LIBRE') {
            if (!input.traza || (control === 'SERIE' && input.cantidad !== 1))
              throw new Error('Indique el lote o una serie por unidad.');
            const t = (
              await client.query(
                `SELECT coalesce(sum(cantidad_entrada-cantidad_salida),0) AS saldo,
              max(datos->>'vence') AS vence FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=$2
              AND datos->>'traza'=$3 AND NOT (datos ? 'anulado')`,
                [empresaId, producto.id, input.traza],
              )
            ).rows[0];
            if (!esEntrada && new Decimal(t.saldo).lt(input.cantidad))
              throw new Error('Saldo insuficiente del lote o serie.');
            if (control === 'SERIE' && esEntrada) {
              await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
                JSON.stringify([empresaId, producto.codigoProducto, input.traza]),
              ]);
              const vigente = await client.query(
                `SELECT 1 FROM movimientos_kardex m JOIN articulos_kardex p
                ON p.id=m.producto_id AND p.empresa_id=m.empresa_id WHERE m.empresa_id=$1 AND p.codigo_producto=$2
                AND datos->>'traza'=$3 AND NOT (datos ? 'anulado') GROUP BY producto_id HAVING sum(cantidad_entrada-cantidad_salida)>0`,
                [empresaId, producto.codigoProducto, input.traza],
              );
              if (vigente.rowCount) throw new Error('La serie ya está en stock.');
            }
            if (t.vence && input.vence && t.vence !== input.vence) throw new Error('El vencimiento difiere del lote.');
            input.vence = t.vence || input.vence;
            if (input.vence && input.vence < input.fecha && operacion === '01')
              throw new Error('No se puede vender un lote vencido.');
          } else if (input.traza || input.vence) throw new Error('Configure el control de lote o serie del producto.');
          const {
            rows: [ultimo],
          } = await client.query(
            `SELECT fecha::text FROM movimientos_kardex
            WHERE empresa_id=$1 AND producto_id=$2 AND NOT (datos ? 'anulado') ORDER BY fecha DESC LIMIT 1`,
            [empresaId, producto.id],
          );
          if (ultimo && input.fecha < ultimo.fecha)
            throw new Error('La fecha es anterior al último movimiento. Revise el orden del Kardex.');
          if (ultimo && operacion === '16')
            throw new Error('El saldo de apertura solo puede ser el primer movimiento.');
        }
      } else {
        producto = PRODUCTOS_KARDEX_MEMORIA.find(
          (p) => p.empresaId === empresaId && (p.id === input.productoId || p.codigoProducto === input.productoId),
        );
      }
      if (!producto) throw new Error('Producto no encontrado.');
      if (producto.metodoValuacion !== 'PROMEDIO_PONDERADO')
        throw new Error('Este producto tiene PEPS. Revise su historial antes de registrar movimientos.');
      const cantidad = new Decimal(input.cantidad);
      const stock = new Decimal(producto.stockActual);
      const valor = new Decimal(producto.costoTotalValorado);
      if (!esEntrada && cantidad.gt(stock)) throw new Error(`Stock insuficiente. Disponible: ${stock}.`);
      const nuevoStock = esEntrada ? stock.plus(cantidad) : stock.minus(cantidad);
      if (devolucion && exacto === undefined) throw new Error('La devolución requiere PostgreSQL.');
      const base =
        exacto !== undefined
          ? new Decimal(exacto).div(cantidad)
          : esEntrada
            ? new Decimal(input.costoUnitario!)
            : valor.div(stock);
      const total = Money.round(
        (exacto !== undefined ? new Decimal(exacto) : cantidad.times(base)).plus(input.flete || 0),
      );
      const costo = exacto !== undefined || input.flete ? total.div(cantidad) : base;
      const nuevoValor = esEntrada ? valor.plus(total) : valor.minus(total);

      if (nuevoValor.lt(0) || (nuevoStock.isZero() && !nuevoValor.isZero()))
        throw new Error('El valor residual no concuerda con el stock. Revise la devolución.');
      const datos = {
        huella,
        documento,
        usuario: userId || contexto.getStore()?.userId,
        tercero: input.tercero,
        origen: input.origen,
        linea: input.linea || 1,
        traza: input.traza,
        vence: input.vence,
        flete: input.flete,
        ingreso: input.ingreso,
        contado: input.contado,
        esperado: input.esperado,
        solicitud,
      };
      const mov: MovimientoKardexModel = {
        folio: crypto.randomUUID(),
        datos,
        id: crypto.randomUUID(),
        empresaId,
        productoId: producto.id,
        periodo: input.periodo,
        fecha: input.fecha,
        tipoOperacionSUNAT: operacion,
        tipoComprobanteSUNAT: input.tipoComprobanteSUNAT,
        serieComprobante: input.serieComprobante,
        numeroComprobante: input.numeroComprobante,
        cantidadEntrada: esEntrada ? cantidad.toNumber() : 0,
        costoUnitarioEntrada: esEntrada ? costo.toDecimalPlaces(4).toNumber() : 0,
        costoTotalEntrada: esEntrada ? total.toNumber() : 0,
        cantidadSalida: esEntrada ? 0 : cantidad.toNumber(),
        costoUnitarioSalida: esEntrada ? 0 : costo.toDecimalPlaces(4).toNumber(),
        costoTotalSalida: esEntrada ? 0 : total.toNumber(),
        saldoCantidad: nuevoStock.toNumber(),
        saldoCostoUnitario: nuevoStock.gt(0) ? nuevoValor.div(nuevoStock).toDecimalPlaces(4).toNumber() : 0,
        saldoCostoTotal: nuevoValor.toNumber(),
        glosa: input.glosa,
        createdAt: new Date().toISOString(),
      };

      if (client) {
        await client.query(
          `INSERT INTO movimientos_kardex (id,empresa_id,producto_id,periodo,fecha,tipo_operacion_sunat,
          tipo_comprobante_sunat,serie_comprobante,numero_comprobante,cantidad_entrada,costo_unitario_entrada,costo_total_entrada,
          cantidad_salida,costo_unitario_salida,costo_total_salida,saldo_cantidad,saldo_costo_unitario,saldo_costo_total,glosa,created_at,folio,clave,datos)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,clock_timestamp(),$20,$21,$22)`,
          [
            mov.id,
            empresaId,
            producto.id,
            mov.periodo,
            mov.fecha,
            operacion,
            mov.tipoComprobanteSUNAT,
            mov.serieComprobante,
            mov.numeroComprobante,
            mov.cantidadEntrada,
            mov.costoUnitarioEntrada,
            mov.costoTotalEntrada,
            mov.cantidadSalida,
            mov.costoUnitarioSalida,
            mov.costoTotalSalida,
            mov.saldoCantidad,
            mov.saldoCostoUnitario,
            mov.saldoCostoTotal,
            mov.glosa,
            mov.folio,
            clave,
            datos,
          ],
        );
        await client.query(
          `UPDATE articulos_kardex SET stock_actual=$1,costo_unitario_actual=$2,costo_total_valorado=$3,
          updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$4 AND id=$5`,
          [mov.saldoCantidad, mov.saldoCostoUnitario, mov.saldoCostoTotal, empresaId, producto.id],
        );
      } else {
        Object.assign(producto, {
          stockActual: mov.saldoCantidad,
          costoUnitarioActual: mov.saldoCostoUnitario,
          costoTotalValorado: mov.saldoCostoTotal,
        });
        MOVIMIENTOS_KARDEX_MEMORIA.push(mov);
      }
      return mov;
    };
    if (tx) return registrar(tx);
    return db.isPostgresConnected()
      ? db.withTenantAndEmpresa(userId || contexto.getStore()?.userId || '', empresaId, registrar)
      : registrar();
  },

  /**
   * Obtiene la tarjeta de Kardex valorado de un producto
   */
  async obtenerKardexProducto(
    empresaId: string,
    productoId: string,
    periodo?: string,
    pagina = 1,
  ): Promise<{
    totalFilas?: number;
    apertura?: number;
    inicial?: number;
    final?: number;
    producto: ProductoKardexModel;
    movimientos: MovimientoKardexModel[];
    totalEntradasValoradas: number;
    totalSalidasValoradas: number;
    saldoFinalValorado: number;
  }> {
    const prod = db.isPostgresConnected()
      ? (
          await db.query('SELECT * FROM articulos_kardex WHERE empresa_id=$1 AND id=$2', [empresaId, productoId])
        ).rows.map(productoDb)[0]
      : (await this.listarProductos(empresaId)).find((p) => p.id === productoId);
    if (!prod) throw new Error('Producto no encontrado.');
    if (periodo && db.isPostgresConnected()) {
      finMes(periodo);
      const {
        rows: [r],
      } = await db.query(
        `WITH mes AS (SELECT *, fecha::text AS dia FROM movimientos_kardex
         WHERE empresa_id=$1 AND producto_id=$2 AND periodo=$3 AND NOT (datos ? 'anulado'))
        SELECT count(*) n,coalesce(sum(costo_total_entrada),0) entradas,coalesce(sum(costo_total_salida),0) salidas,
        coalesce((SELECT saldo_cantidad FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=$2 AND periodo<$3
          AND NOT (datos ? 'anulado') ORDER BY fecha DESC,created_at DESC,id DESC LIMIT 1),0) inicial,
        coalesce(sum(cantidad_entrada-cantidad_salida),0) neto,
        coalesce((SELECT saldo_costo_total FROM movimientos_kardex WHERE empresa_id=$1 AND producto_id=$2 AND periodo<$3
          AND NOT (datos ? 'anulado') ORDER BY fecha DESC,created_at DESC,id DESC LIMIT 1),0) apertura,
        (SELECT json_agg(p) FROM (SELECT * FROM mes ORDER BY fecha,created_at,id LIMIT 100 OFFSET $4) p) filas FROM mes`,
        [empresaId, productoId, periodo, (pagina - 1) * 100],
      );
      return {
        producto: prod,
        inicial: Number(r.inicial),
        final: new Decimal(r.inicial).plus(r.neto).toNumber(),
        totalFilas: Number(r.n),
        apertura: Number(r.apertura),
        movimientos: (r.filas || []).map(movimientoDb),
        totalEntradasValoradas: Number(r.entradas),
        totalSalidasValoradas: Number(r.salidas),
        saldoFinalValorado: new Decimal(r.apertura).plus(r.entradas).minus(r.salidas).toNumber(),
      };
    }
    const movimientos = db.isPostgresConnected()
      ? (
          await db.query(
            `SELECT m.*, m.fecha::text AS fecha FROM movimientos_kardex m WHERE empresa_id=$1 AND producto_id=$2 AND NOT (datos ? 'anulado')
          ORDER BY m.fecha, m.created_at, m.id`,
            [empresaId, productoId],
          )
        ).rows.map(movimientoDb)
      : MOVIMIENTOS_KARDEX_MEMORIA.filter((m) => m.productoId === productoId && m.empresaId === empresaId);
    const totalEntradas = movimientos.reduce((acc, m) => acc + m.costoTotalEntrada, 0);
    const totalSalidas = movimientos.reduce((acc, m) => acc + m.costoTotalSalida, 0);

    return {
      producto: prod,
      movimientos,
      totalEntradasValoradas: totalEntradas,
      totalSalidasValoradas: totalSalidas,
      saldoFinalValorado: prod.costoTotalValorado,
    };
  },

  /**
   * Genera el asiento contable de Costo de Ventas para el periodo
   * Cargo: 69111 Costo de ventas
   * Abono: 20111 Mercaderías manufacturadas
   */
  async generarAsientoCostoVentas(
    empresaId: string,
    periodo: string,
    userId?: string,
    propuesta?: string,
  ): Promise<{
    asientoId: string;
    numeroAsiento: string;
    costoVentasTotal: number;
    mensaje: string;
  }> {
    if (db.isPostgresConnected()) {
      return db.withTenantAndEmpresa(userId || contexto.getStore()?.userId || '', empresaId, async (client) => {
        const periodoId = await bloquearPeriodoInventario(client, empresaId, periodo);
        await bloquearCosteoKardex(client, empresaId, periodo);
        const estado = await estadoCosteoKardex(client, empresaId, periodo, periodoId);
        if (estado.costoContabilizado || estado.consolidado)
          throw new Error('El costo de ventas del mes ya fue contabilizado.');
        const rows = (await importesValorizadosKardex(client, empresaId, periodo, periodoId)).filter(
          (r) => !Money.isEqual(r.ventas, 0),
        );
        if (!rows.length) throw new Error('No hay ventas valorizadas en el período.');
        if (propuesta && propuesta !== JSON.stringify(rows))
          throw new Error('Las ventas cambiaron. Actualice el importe antes de contabilizar.');
        const lineas = rows.flatMap((r) => apuntesValorizados(r.costo, r.inventario, r.ventas));
        const asiento = await asientoService.crearAsiento(
          empresaId,
          {
            periodoId,
            subdiario: '11',
            fecha: finMes(periodo),
            glosa: `Costo de ventas de Kardex ${periodo}`,
            origen: 'AJUSTE',
            origenId: 'KARDEX_COSTO',
            prohibirAutoCreacionCuentas: true,
            lineas,
          },
          userId!,
          client,
        );
        return {
          asientoId: asiento.id,
          numeroAsiento: asiento.numero,
          costoVentasTotal: Money.toNumber(rows.reduce((n, r) => Money.add(n, r.ventas), Money.create(0))),
          mensaje: `Asiento ${asiento.numero} contabilizado.`,
        };
      });
    }
    const totalCostoVentas = MOVIMIENTOS_KARDEX_MEMORIA.filter(
      (m) => m.empresaId === empresaId && m.periodo === periodo && m.tipoOperacionSUNAT === '01',
    ).reduce((acc, m) => acc + m.costoTotalSalida, 0);
    if (totalCostoVentas <= 0) throw new Error('No hay ventas valorizadas en el período.');

    const fechaAsiento = `${periodo}-28`;
    const numAsiento = `11${periodo.replace('-', '').slice(2)}0001`;

    const lineas = [
      {
        linea: 1,
        codigoCuenta: '69111',
        denominacionCuenta: 'Mercaderías manufacturadas - Terceros (Costo de ventas)',
        debe: totalCostoVentas,
        haber: 0,
        glosa: `Reconocimiento del costo de ventas del período ${periodo}`,
      },
      {
        linea: 2,
        codigoCuenta: '20111',
        denominacionCuenta: 'Mercaderías manufacturadas - Almacén Central',
        debe: 0,
        haber: totalCostoVentas,
        glosa: `Descargo de inventarios por ventas realizadas ${periodo}`,
      },
    ];

    const asientoId = `asiento-cv-${empresaId}-${periodo}`;
    const numAsientoFinal = numAsiento;

    const asiento = {
      id: asientoId,
      empresaId,
      subdiarioId: '11',
      subdiario: '11',
      numeroAsiento: numAsientoFinal,
      periodoId: periodo,
      periodo,
      fecha: fechaAsiento,
      moneda: 'PEN',
      tipoCambio: 3.75,
      tipoOperacion: 'AJUSTE',
      glosa: `Asiento mensual de Costo de Ventas según Kardex Valorado ${periodo}`,
      detalles: lineas,
      totalDebe: totalCostoVentas,
      totalHaber: totalCostoVentas,
      cuadrado: true,
      estado: 'CONTABILIZADO',
      origenAutomatico: true,
    };

    ASIENTOS_MEMORIA.unshift(asiento);

    return {
      asientoId: asiento.id,
      numeroAsiento: numAsientoFinal,
      costoVentasTotal: totalCostoVentas,
      mensaje: `Asiento de Costo de Ventas ${numAsientoFinal} generado con éxito en el Subdiario 11 por S/ ${totalCostoVentas.toFixed(2)}.`,
    };
  },

  /**
   * Genera el archivo plano oficial PLE Libro 13.1 (Registro de Inventario Permanente Valorado)
   * Nomenclatura: LE{RUC}{AAAA}{MM}00130100001111.txt
   */
  async exportarPleLibro131(
    empresaId: string,
    periodo: string,
    ruc: string = '20100000001',
  ): Promise<{
    nombreArchivo: string;
    contenidoTxt: string;
    totalLineas: number;
  }> {
    const anio = periodo.split('-')[0];
    const mes = periodo.split('-')[1];

    if (db.isPostgresConnected())
      throw new Error('Use el Registro de Inventario Permanente Valorizado en formato 13.1.');
    const movs = MOVIMIENTOS_KARDEX_MEMORIA.filter((m) => m.empresaId === empresaId && m.periodo === periodo);

    const lineas = movs.map((m) => {
      const prod = PRODUCTOS_KARDEX_MEMORIA.find((p) => p.id === m.productoId);
      return (
        [
          `${anio}${mes}00`, // Período
          m.id.slice(0, 10), // Correlativo
          'M001', // Código establecimiento
          prod?.tipoExistenciaSUNAT || '01', // Tipo existencia
          prod?.codigoProducto || 'PROD', // Código de producto
          prod?.descripcion.replace(/\|/g, ' ') || '',
          prod?.unidadMedidaSUNAT || 'NIU',
          m.tipoOperacionSUNAT,
          m.tipoComprobanteSUNAT || '01',
          m.serieComprobante || 'F001',
          m.numeroComprobante || '00000001',
          m.cantidadEntrada.toFixed(2),
          m.costoUnitarioEntrada.toFixed(4),
          m.costoTotalEntrada.toFixed(2),
          m.cantidadSalida.toFixed(2),
          m.costoUnitarioSalida.toFixed(4),
          m.costoTotalSalida.toFixed(2),
          m.saldoCantidad.toFixed(2),
          m.saldoCostoUnitario.toFixed(4),
          m.saldoCostoTotal.toFixed(2),
          '1', // Estado de la anotación
        ].join('|') + '|'
      );
    });

    const nombreArchivo = `LE${ruc}${anio}${mes}00130100001111.txt`;
    const contenidoTxt = lineas.join('\r\n');

    return {
      nombreArchivo,
      contenidoTxt,
      totalLineas: movs.length,
    };
  },
};
