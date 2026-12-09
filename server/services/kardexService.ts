import crypto from 'crypto';
import type { PoolClient } from 'pg';
import Decimal from 'decimal.js';
import { bloquearPeriodoInventario, finMes } from './periodoInventario';
import { db, contexto } from '../config/database';
import { Money } from '../utils/decimal';
import { asientoService, ASIENTOS_MEMORIA } from './asientoService';

export interface ProductoKardexModel {
  id: string;
  empresaId: string;
  codigoProducto: string;
  descripcion: string;
  unidadMedidaSUNAT: string; // NIU (Unidades), KGM (Kilos), LTR (Litros), etc. Tabla 6 SUNAT
  tipoExistenciaSUNAT: string; // 01=Mercaderías, 02=Materia Prima, 03=Materiales Auxiliares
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
    id:r.id, empresaId:r.empresa_id, codigoProducto:r.codigo_producto, descripcion:r.descripcion,
    unidadMedidaSUNAT:r.unidad_medida_sunat, tipoExistenciaSUNAT:r.tipo_existencia_sunat,
    metodoValuacion:r.metodo_valuacion, cuentaExistenciasPCGE:r.cuenta_existencias_pcge,
    cuentaCostoVentasPCGE:r.cuenta_costo_ventas_pcge, cuentaVariacionPCGE:r.cuenta_variacion_pcge,
    establecimiento:r.establecimiento, stockActual:Number(r.stock_actual), costoUnitarioActual:Number(r.costo_unitario_actual),
    costoTotalValorado:Number(r.costo_total_valorado), createdAt:new Date(r.created_at).toISOString(), updatedAt:new Date(r.updated_at).toISOString()
  };
}

export function movimientoDb(m: any): MovimientoKardexModel {
  return {
    id:m.id, empresaId:m.empresa_id, productoId:m.producto_id, periodo:m.periodo, fecha:m.fecha,
    tipoComprobanteSUNAT:m.tipo_comprobante_sunat, serieComprobante:m.serie_comprobante, numeroComprobante:m.numero_comprobante,
    tipoOperacionSUNAT:m.tipo_operacion_sunat, cantidadEntrada:Number(m.cantidad_entrada), costoUnitarioEntrada:Number(m.costo_unitario_entrada),
    costoTotalEntrada:Number(m.costo_total_entrada), cantidadSalida:Number(m.cantidad_salida), costoUnitarioSalida:Number(m.costo_unitario_salida),
    costoTotalSalida:Number(m.costo_total_salida), saldoCantidad:Number(m.saldo_cantidad), saldoCostoUnitario:Number(m.saldo_costo_unitario),
    saldoCostoTotal:Number(m.saldo_costo_total), glosa:m.glosa, createdAt:new Date(m.created_at).toISOString()
  };
}

export function bloquearCosteoKardex(client: PoolClient, empresaId: string, periodo: string) {
  return client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`kardex:${empresaId}:${periodo}`]);
}

export async function estadoCosteoKardex(client: PoolClient, empresaId: string, periodo: string, periodoId: string) {
  const { rows: [estado] } = await client.query<{ costoContabilizado: boolean; consolidado: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM asientos WHERE empresa_id=$1 AND periodo_id=$2 AND estado='CONTABILIZADO'
      AND (origen_id='KARDEX_COSTO' OR glosa LIKE 'Asiento mensual de Costo de Ventas según Kardex Valorado%')
    ) AS "costoContabilizado", EXISTS (
      SELECT 1 FROM consolidaciones_mensuales WHERE empresa_id=$1 AND periodo_id IN ($3, $4) AND estado='CONTABILIZADO'
    ) AS consolidado`, [empresaId, periodoId, periodo, `per-${periodo}`]);
  return estado;
}

export async function importesValorizadosKardex(client: PoolClient, empresaId: string, periodo: string, periodoId: string) {
  const { rows } = await client.query<{
    inventario: string; costo: string; variacion: string; compras: string; ventas: string;
  }>(`
    SELECT p.cuenta_existencias_pcge AS inventario, p.cuenta_costo_ventas_pcge AS costo,
      p.cuenta_variacion_pcge AS variacion,
      SUM(CASE m.tipo_operacion_sunat WHEN '02' THEN m.costo_total_entrada WHEN '06' THEN -m.costo_total_salida ELSE 0 END) AS compras,
      SUM(CASE m.tipo_operacion_sunat WHEN '01' THEN m.costo_total_salida WHEN '05' THEN -m.costo_total_entrada ELSE 0 END) AS ventas
    FROM movimientos_kardex m JOIN articulos_kardex p ON p.id=m.producto_id AND p.empresa_id=m.empresa_id
    WHERE m.empresa_id=$1 AND m.periodo=$2 AND m.tipo_operacion_sunat IN ('01','02','05','06')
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
    GROUP BY 1,2,3 ORDER BY 1,2,3`, [empresaId, periodo, periodoId]);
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
  async registrarProducto(empresaId: string, input: {
    codigoProducto: string;
    descripcion: string;
    unidadMedidaSUNAT?: string;
    tipoExistenciaSUNAT?: string;
    metodoValuacion?: 'PROMEDIO_PONDERADO' | 'PEPS';
    establecimiento?: string;
    cuentaExistenciasPCGE?: string;
    cuentaCostoVentasPCGE?: string;
  }): Promise<ProductoKardexModel> {
    const rawId = `prod-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    if (input.metodoValuacion === 'PEPS') throw new Error('El registro de movimientos admite promedio ponderado móvil.');
    let finalId = rawId;
    if (db.isPostgresConnected()) {
      const res = await db.query(
        `INSERT INTO articulos_kardex (empresa_id, codigo_producto, descripcion, unidad_medida_sunat,
          tipo_existencia_sunat, cuenta_existencias_pcge, cuenta_costo_ventas_pcge, establecimiento)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [empresaId, input.codigoProducto, input.descripcion, input.unidadMedidaSUNAT || 'NIU',
          input.tipoExistenciaSUNAT || '01', input.cuentaExistenciasPCGE || '20111',
          input.cuentaCostoVentasPCGE || '69111', input.establecimiento || null]
      );
      finalId = res.rows[0].id;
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
      updatedAt: new Date().toISOString()
    };
    if (!db.isPostgresConnected()) PRODUCTOS_KARDEX_MEMORIA.push(nuevo);
    return nuevo;
  },

  /**
   * Lista los productos del catálogo de inventarios
   */
  async listarProductos(empresaId: string): Promise<ProductoKardexModel[]> {
    if (db.isPostgresConnected()) {
      const res = await db.query('SELECT * FROM articulos_kardex WHERE empresa_id=$1 ORDER BY codigo_producto', [empresaId]);
      return res.rows.map(productoDb);
    }
    return PRODUCTOS_KARDEX_MEMORIA.filter(p => p.empresaId === empresaId);
  },

  /**
   * Registra un movimiento de entrada o salida aplicando el método de valuación
   */
  async registrarMovimiento(empresaId: string, input: {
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
  }, userId?: string): Promise<MovimientoKardexModel> {
    if (!Number.isFinite(input.cantidad) || input.cantidad <= 0 || new Decimal(input.cantidad).decimalPlaces() > 4) {
      throw new Error('Ingrese una cantidad positiva con hasta cuatro decimales.');
    }
    const fechaFin = finMes(input.periodo);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fecha) || !input.fecha.startsWith(input.periodo + '-') ||
        input.fecha.endsWith('-00') || input.fecha > fechaFin) throw new Error('La fecha debe pertenecer al período seleccionado.');
    const operacion = input.tipoOperacionSUNAT;
    if (!['01','02','05','06','10','16','28'].includes(operacion) || (operacion === '28' && !input.sentidoAjuste)) {
      throw new Error('Seleccione una operación de inventario válida.');
    }
    const esEntrada = ['02', '16', '05'].includes(operacion) || (operacion === '28' && input.sentidoAjuste === 'ENTRADA');
    if (esEntrada && (!Number.isFinite(input.costoUnitario) || input.costoUnitario! < 0 || new Decimal(input.costoUnitario!).decimalPlaces() > 4)) {
      throw new Error('Ingrese un costo unitario con hasta cuatro decimales.');
    }

    const registrar = async (client?: PoolClient): Promise<MovimientoKardexModel> => {
      let producto: ProductoKardexModel | undefined;
      if (client) {
        const periodoId = await bloquearPeriodoInventario(client, empresaId, input.periodo);
        await bloquearCosteoKardex(client, empresaId, input.periodo);
        const estado = await estadoCosteoKardex(client, empresaId, input.periodo, periodoId);
        if (estado.consolidado || (estado.costoContabilizado && ['01','05'].includes(operacion))) {
          throw new Error('El costo de ventas del mes ya fue contabilizado.');
        }
        const { rows: [fila] } = await client.query(`SELECT * FROM articulos_kardex
          WHERE empresa_id=$1 AND (id::text=$2 OR codigo_producto=$2)
          ORDER BY (id::text=$2) DESC LIMIT 1 FOR UPDATE`, [empresaId,input.productoId]);
        if (fila) {
          producto = productoDb(fila);
          const { rows: [ultimo] } = await client.query(`SELECT fecha::text FROM movimientos_kardex
            WHERE empresa_id=$1 AND producto_id=$2 ORDER BY fecha DESC LIMIT 1`, [empresaId,producto.id]);
          if (ultimo && input.fecha < ultimo.fecha) throw new Error('La fecha es anterior al último movimiento. Revise el orden del Kardex.');
          if (ultimo && operacion === '16') throw new Error('El saldo de apertura solo puede ser el primer movimiento.');
        }
      } else {
        producto = PRODUCTOS_KARDEX_MEMORIA.find(p => p.empresaId === empresaId && (p.id === input.productoId || p.codigoProducto === input.productoId));
      }
      if (!producto) throw new Error('Producto no encontrado.');
      if (producto.metodoValuacion !== 'PROMEDIO_PONDERADO') throw new Error('Este producto tiene PEPS. Revise su historial antes de registrar movimientos.');
      const cantidad = new Decimal(input.cantidad);
      const stock = new Decimal(producto.stockActual);
      const valor = new Decimal(producto.costoTotalValorado);
      if (!esEntrada && cantidad.gt(stock)) throw new Error(`Stock insuficiente. Disponible: ${stock}.`);
      const nuevoStock = esEntrada ? stock.plus(cantidad) : stock.minus(cantidad);
      const costo = esEntrada ? new Decimal(input.costoUnitario!) : valor.div(stock);
      const total = Money.round(cantidad.times(costo));
      const nuevoValor = esEntrada ? valor.plus(total) : valor.minus(total);

      const mov: MovimientoKardexModel = {
        id: crypto.randomUUID(), empresaId, productoId: producto.id, periodo: input.periodo, fecha: input.fecha,
        tipoOperacionSUNAT: operacion, tipoComprobanteSUNAT: input.tipoComprobanteSUNAT,
        serieComprobante: input.serieComprobante, numeroComprobante: input.numeroComprobante,
        cantidadEntrada: esEntrada ? cantidad.toNumber() : 0,
        costoUnitarioEntrada: esEntrada ? costo.toDecimalPlaces(4).toNumber() : 0,
        costoTotalEntrada: esEntrada ? total.toNumber() : 0,
        cantidadSalida: esEntrada ? 0 : cantidad.toNumber(),
        costoUnitarioSalida: esEntrada ? 0 : costo.toDecimalPlaces(4).toNumber(),
        costoTotalSalida: esEntrada ? 0 : total.toNumber(),
        saldoCantidad: nuevoStock.toNumber(),
        saldoCostoUnitario: nuevoStock.gt(0) ? nuevoValor.div(nuevoStock).toDecimalPlaces(4).toNumber() : 0,
        saldoCostoTotal: nuevoValor.toNumber(), glosa: input.glosa, createdAt: new Date().toISOString()
      };

      if (client) {
        await client.query(`INSERT INTO movimientos_kardex (id,empresa_id,producto_id,periodo,fecha,tipo_operacion_sunat,
          tipo_comprobante_sunat,serie_comprobante,numero_comprobante,cantidad_entrada,costo_unitario_entrada,costo_total_entrada,
          cantidad_salida,costo_unitario_salida,costo_total_salida,saldo_cantidad,saldo_costo_unitario,saldo_costo_total,glosa,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,clock_timestamp())`,
          [mov.id,empresaId,producto.id,mov.periodo,mov.fecha,operacion,mov.tipoComprobanteSUNAT,mov.serieComprobante,mov.numeroComprobante,
            mov.cantidadEntrada,mov.costoUnitarioEntrada,mov.costoTotalEntrada,mov.cantidadSalida,mov.costoUnitarioSalida,mov.costoTotalSalida,
            mov.saldoCantidad,mov.saldoCostoUnitario,mov.saldoCostoTotal,mov.glosa]);
        await client.query(`UPDATE articulos_kardex SET stock_actual=$1,costo_unitario_actual=$2,costo_total_valorado=$3,
          updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$4 AND id=$5`,
          [mov.saldoCantidad,mov.saldoCostoUnitario,mov.saldoCostoTotal,empresaId,producto.id]);
      } else {
        Object.assign(producto, { stockActual: mov.saldoCantidad, costoUnitarioActual: mov.saldoCostoUnitario, costoTotalValorado: mov.saldoCostoTotal });
        MOVIMIENTOS_KARDEX_MEMORIA.push(mov);
      }
      return mov;
    };
    return db.isPostgresConnected()
      ? db.withTenantAndEmpresa(userId || contexto.getStore()?.userId || '', empresaId, registrar)
      : registrar();
  },

  /**
   * Obtiene la tarjeta de Kardex valorado de un producto
   */
  async obtenerKardexProducto(empresaId: string, productoId: string): Promise<{
    producto: ProductoKardexModel;
    movimientos: MovimientoKardexModel[];
    totalEntradasValoradas: number;
    totalSalidasValoradas: number;
    saldoFinalValorado: number;
  }> {
    const prod = (await this.listarProductos(empresaId)).find(p => p.id === productoId);
    if (!prod) throw new Error('Producto no encontrado.');
    const movimientos = db.isPostgresConnected()
      ? (await db.query(`SELECT m.*, m.fecha::text AS fecha FROM movimientos_kardex m WHERE empresa_id=$1 AND producto_id=$2
          ORDER BY m.fecha, m.created_at, m.id`, [empresaId, productoId])).rows.map(movimientoDb)
      : MOVIMIENTOS_KARDEX_MEMORIA.filter(m => m.productoId === productoId && m.empresaId === empresaId);
    const totalEntradas = movimientos.reduce((acc, m) => acc + m.costoTotalEntrada, 0);
    const totalSalidas = movimientos.reduce((acc, m) => acc + m.costoTotalSalida, 0);

    return {
      producto: prod,
      movimientos,
      totalEntradasValoradas: totalEntradas,
      totalSalidasValoradas: totalSalidas,
      saldoFinalValorado: prod.costoTotalValorado
    };
  },

  /**
   * Genera el asiento contable de Costo de Ventas para el periodo
   * Cargo: 69111 Costo de ventas
   * Abono: 20111 Mercaderías manufacturadas
   */
  async generarAsientoCostoVentas(empresaId: string, periodo: string, userId?: string): Promise<{
    asientoId: string;
    numeroAsiento: string;
    costoVentasTotal: number;
    mensaje: string;
  }> {
    if (db.isPostgresConnected()) {
      return db.withTenantAndEmpresa(userId || contexto.getStore()?.userId || '', empresaId, async client => {
        const periodoId = await bloquearPeriodoInventario(client, empresaId, periodo);
        await bloquearCosteoKardex(client, empresaId, periodo);
        const estado = await estadoCosteoKardex(client, empresaId, periodo, periodoId);
        if (estado.costoContabilizado || estado.consolidado) throw new Error('El costo de ventas del mes ya fue contabilizado.');
        const rows = (await importesValorizadosKardex(client, empresaId, periodo, periodoId)).filter(r => !Money.isEqual(r.ventas, 0));
        if (!rows.length) throw new Error('No hay ventas valorizadas en el período.');
        const lineas = rows.flatMap(r => apuntesValorizados(r.costo, r.inventario, r.ventas));
        const asiento = await asientoService.crearAsiento(empresaId, {
          periodoId, subdiario:'11', fecha:finMes(periodo), glosa:`Costo de ventas de Kardex ${periodo}`,
          origen:'AJUSTE', origenId:'KARDEX_COSTO', prohibirAutoCreacionCuentas:true, lineas
        }, userId!, client);
        return { asientoId:asiento.id, numeroAsiento:asiento.numero, costoVentasTotal:Money.toNumber(rows.reduce((n,r)=>Money.add(n,r.ventas),Money.create(0))), mensaje:`Asiento ${asiento.numero} contabilizado.` };
      });
    }
    const totalCostoVentas = MOVIMIENTOS_KARDEX_MEMORIA.filter(m => m.empresaId === empresaId && m.periodo === periodo && m.tipoOperacionSUNAT === '01')
      .reduce((acc, m) => acc + m.costoTotalSalida, 0);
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
        glosa: `Reconocimiento del costo de ventas del período ${periodo}`
      },
      {
        linea: 2,
        codigoCuenta: '20111',
        denominacionCuenta: 'Mercaderías manufacturadas - Almacén Central',
        debe: 0,
        haber: totalCostoVentas,
        glosa: `Descargo de inventarios por ventas realizadas ${periodo}`
      }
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
      origenAutomatico: true
    };

    ASIENTOS_MEMORIA.unshift(asiento);

    return {
      asientoId: asiento.id,
      numeroAsiento: numAsientoFinal,
      costoVentasTotal: totalCostoVentas,
      mensaje: `Asiento de Costo de Ventas ${numAsientoFinal} generado con éxito en el Subdiario 11 por S/ ${totalCostoVentas.toFixed(2)}.`
    };
  },

  /**
   * Genera el archivo plano oficial PLE Libro 13.1 (Registro de Inventario Permanente Valorado)
   * Nomenclatura: LE{RUC}{AAAA}{MM}00130100001111.txt
   */
  async exportarPleLibro131(empresaId: string, periodo: string, ruc: string = '20100000001'): Promise<{
    nombreArchivo: string;
    contenidoTxt: string;
    totalLineas: number;
  }> {
    const anio = periodo.split('-')[0];
    const mes = periodo.split('-')[1];

    if (db.isPostgresConnected()) throw new Error('Use el Registro de Inventario Permanente Valorizado en formato 13.1.');
    const movs = MOVIMIENTOS_KARDEX_MEMORIA.filter(m => m.empresaId === empresaId && m.periodo === periodo);

    const lineas = movs.map(m => {
      const prod = PRODUCTOS_KARDEX_MEMORIA.find(p => p.id === m.productoId);
      return [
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
        '1' // Estado de la anotación
      ].join('|') + '|';
    });

    const nombreArchivo = `LE${ruc}${anio}${mes}00130100001111.txt`;
    const contenidoTxt = lineas.join('\r\n');

    return {
      nombreArchivo,
      contenidoTxt,
      totalLineas: movs.length
    };
  }
};
