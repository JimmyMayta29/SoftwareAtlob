import { db } from '../config/database';
import type { PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { Money } from '../utils/decimal';
import { contabilizacionService } from './contabilizacionService';
import { asientoService } from './asientoService';
import { periodoService } from './periodoService';
import { anexoService } from './anexoService';
import { subdiarioService } from './subdiarioService';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { buscarDetraccionPorCodigo } from '../data/catalogos/detraccionesCatalogo';

export interface VentaInput {
  periodoId: string;
  fechaEmision: string;
  fechaVencimiento?: string | null;
  fechaContable: string;
  tipoComprobante: string; // '01', '03', '07', '08'
  serie: string;
  numero: string;
  clienteId: string;
  moneda?: 'PEN' | 'USD';
  tipoCambio?: number;
  baseGravada: number;
  igv: number;
  tasaIgv?: number;
  baseNoGravada?: number;
  exonerado?: number;
  baseExportacion?: number;
  isc?: number;
  icbper?: number;
  otrosTributos?: number;
  total: number;
  tipoOperacion?: string;
  formaPago?: 'CONTADO' | 'CREDITO';
  diasCredito?: number;
  tieneDetraccion?: boolean;
  codigoBienDetraccion?: string;
  porcentajeDetraccion?: number;
  montoDetraccion?: number;
  justificacionTasaDetraccion?: string;
  tienePercepcion?: boolean;
  porcentajePercepcion?: number;
  montoPercepcion?: number;
  tieneRetencion?: boolean;
  montoRetencion?: number;
  anticipoDeducido?: number;
  esAnticipo?: boolean;
  esGratuito?: boolean;
  descuentoGlobal?: number;
  descuentoFueraFactura?: number;
  costoVenta?: number;
  cuentaVenta?: string;
  cuentaCosto?: string;
  motivoNota?: string;
  hashCpe?: string;
  glosa?: string;
  version?: number;
}

export interface VentaModel {
  id: string;
  empresaId: string;
  periodoId: string;
  fechaEmision: string;
  fechaVencimiento: string | null;
  fechaContable: string;
  tipoComprobante: string;
  serie: string;
  numero: string;
  clienteId: string;
  clienteNombre?: string;
  clienteRuc?: string;
  moneda: 'PEN' | 'USD';
  tipoCambio: number;
  baseGravada: number;
  igv: number;
  baseNoGravada: number;
  exonerado: number;
  isc: number;
  icbper: number;
  otrosTributos: number;
  total: number;
  tipoOperacion: string;
  formaPago: 'CONTADO' | 'CREDITO';
  diasCredito: number;
  tieneDetraccion: boolean;
  tienePercepcion: boolean;
  estado: 'BORRADOR' | 'REGISTRADO' | 'ANULADO';
  asientoId?: string | null;
  asientoNumero?: string | null;
  asientoGenerado?: boolean;
  hashCpe?: string;
  version: number;
  advertencias?: string[];
  createdAt: string;
  updatedAt: string;
}

export const VENTAS_MEMORIA: VentaModel[] = [];
export type CuentaPorCobrarModel = any;
export const CXC_MEMORIA: any[] = [];
const VENTA_LOCKS = new Set<string>();

export const ventaService = {
  validarCoherencia(input: VentaInput) {
    const esNotaCredito = input.tipoComprobante === '07';

    // 1. Incompatibilidad de Regímenes: Bloqueo de Retención + Percepción en el mismo comprobante
    const tieneRet = Boolean(input.tieneRetencion || (input.montoRetencion && input.montoRetencion > 0));
    const tienePerc = Boolean(input.tienePercepcion || (input.montoPercepcion && input.montoPercepcion > 0));
    if (tieneRet && tienePerc) {
      throw new Error('COMBINACION_TRIBUTARIA_BLOQUEADA: Un comprobante no puede estar sujeto simultáneamente al Régimen de Percepciones y al Régimen de Retenciones del IGV (RS 037-2002/SUNAT y Ley 28053). [SUPUESTO A VALIDAR con contador]');
    }

    // 2. Operación gratuita: el retiro de bienes no genera cobranza al cliente
    if (input.esGratuito) {
      return;
    }

    const total = Money.create(input.total);
    const baseGravada = Money.create(input.baseGravada || 0);
    const igv = Money.create(input.igv || 0);
    const noGravada = Money.create(input.baseNoGravada || 0);
    const exonerado = Money.create(input.exonerado || 0);
    const exportacion = Money.create(input.baseExportacion || 0);
    const isc = Money.create(input.isc || 0);
    const icbper = Money.create(input.icbper || 0);
    const otros = Money.create(input.otrosTributos || 0);
    const percepcion = (tienePerc && input.montoPercepcion) ? Money.create(input.montoPercepcion) : Money.create(0);
    const anticipo = input.anticipoDeducido ? Money.create(input.anticipoDeducido) : Money.create(0);
    const descGlobal = Money.create(input.descuentoGlobal || 0);

    let sumaComponentes = Money.add(
      baseGravada,
      Money.add(igv, Money.add(noGravada, Money.add(exonerado, Money.add(exportacion, Money.add(isc, Money.add(icbper, Money.add(otros, percepcion)))))))
    );
    if (anticipo.greaterThan(0)) {
      sumaComponentes = Money.sub(sumaComponentes, anticipo);
    }

    if (!Money.isEqual(total, sumaComponentes)) {
      throw new Error(`COHERENCIA_SUMAS_INVALIDA: La suma de base + IGV + tributos (S/ ${sumaComponentes}) no coincide con el total (S/ ${total}).`);
    }

    // 3. Verificación de cálculo de IGV con soporte a tasa 18%, 10% y 14%
    if (!baseGravada.isZero()) {
      let tasa = 0.18;
      if (input.tasaIgv === 10 || input.tasaIgv === 0.10) tasa = 0.10;
      else if (input.tasaIgv === 14 || input.tasaIgv === 0.14) tasa = 0.14;
      const baseNeta = descGlobal.greaterThan(0) ? Money.sub(baseGravada, descGlobal) : baseGravada;
      const igvCalculado = Money.round(baseNeta.times(tasa));
      const difIgv = Money.sub(igv, igvCalculado).abs();
      if (difIgv.greaterThan(0.05)) {
        throw new Error(`IGV_INCOHERENTE: El IGV de venta (S/ ${igv}) difiere del ${(tasa * 100).toFixed(0)}% calculado (S/ ${igvCalculado}).`);
      }
    }

    // 4. Validación de Detracción en Ventas según catálogo oficial SUNAT
    if (input.tieneDetraccion) {
      const codigoBien = input.codigoBienDetraccion || '022';
      const itemDetraccion = buscarDetraccionPorCodigo(codigoBien);
      if (itemDetraccion) {
        const pctIngresado = input.porcentajeDetraccion !== undefined ? input.porcentajeDetraccion : itemDetraccion.porcentaje;
        if (pctIngresado !== itemDetraccion.porcentaje) {
          const justificacion = input.justificacionTasaDetraccion;
          if (!justificacion || typeof justificacion !== 'string' || justificacion.trim().length < 5) {
            throw new Error(`TASA_DETRACCION_REQUIERE_JUSTIFICACION: La tasa ingresada (${pctIngresado}%) difiere de la tasa oficial (${itemDetraccion.porcentaje}%) del concepto ${itemDetraccion.codigo} (${itemDetraccion.descripcion}). Debe ingresar una justificación técnica o legal visible.`);
          }
        }
      }
      const montoDet = input.montoDetraccion || 0;
      if (montoDet > input.total && !esNotaCredito) {
        throw new Error(`DETRACCION_EXCEDE_TOTAL: El monto de detracción (S/ ${montoDet}) no puede ser mayor al total del comprobante (S/ ${input.total}).`);
      }
    }
  },

  async verificarDuplicado(empresaId: string, tipo: string, serie: string, numero: string, ignorarId?: string) {
    if (db.isPostgresConnected()) {
      const sql = `
        SELECT id FROM comprobantes_venta
        WHERE empresa_id = $1 AND tipo_comprobante = $2 AND serie = $3 AND numero = $4
          ${ignorarId ? 'AND id != $5' : ''}
          AND estado != 'ANULADO'
      `;
      const params = ignorarId ? [empresaId, tipo, serie, numero, ignorarId] : [empresaId, tipo, serie, numero];
      const res = await db.query(sql, params);
      if (res.rows.length > 0) {
        throw new Error(`COMPROBANTE_DUPLICADO: Ya existe un comprobante de venta emitido con tipo ${tipo} ${serie}-${numero}.`);
      }
    } else {
      const existe = VENTAS_MEMORIA.find(v => 
        v.empresaId === empresaId &&
        v.tipoComprobante === tipo &&
        v.serie.toUpperCase() === serie.toUpperCase() &&
        v.numero === numero &&
        v.estado !== 'ANULADO' &&
        (!ignorarId || v.id !== ignorarId)
      );
      if (existe) {
        throw new Error(`COMPROBANTE_DUPLICADO: Ya existe un comprobante de venta emitido con tipo ${tipo} ${serie}-${numero}.`);
      }
    }
  },

  async crearBorrador(empresaId: string, input: VentaInput, userId: string): Promise<VentaModel> {
    const periodo = await periodoService.obtenerPorCodigo(empresaId, input.periodoId);
    if (periodo && periodo.estado === 'CERRADO') {
      throw new Error('PERIODO_CERRADO: No se pueden crear comprobantes en un período contable cerrado.');
    }

    this.validarCoherencia(input);
    await this.verificarDuplicado(empresaId, input.tipoComprobante, input.serie, input.numero);

    const id = db.isPostgresConnected() ? randomUUID() : `vent-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const now = new Date().toISOString();

    const borrador: VentaModel = {
      id,
      empresaId,
      periodoId: (db.isPostgresConnected() && periodo?.id) ? periodo.id : input.periodoId,
      fechaEmision: input.fechaEmision,
      fechaVencimiento: input.fechaVencimiento || null,
      fechaContable: input.fechaContable,
      tipoComprobante: input.tipoComprobante,
      serie: input.serie.toUpperCase(),
      numero: input.numero,
      clienteId: input.clienteId,
      moneda: input.moneda || 'PEN',
      tipoCambio: input.tipoCambio || 1.0,
      baseGravada: input.baseGravada,
      igv: input.igv,
      baseNoGravada: input.baseNoGravada || 0,
      exonerado: input.exonerado || 0,
      isc: input.isc || 0,
      icbper: input.icbper || 0,
      otrosTributos: input.otrosTributos || 0,
      total: input.total,
      tipoOperacion: input.tipoOperacion || 'VENTA_INTERNA',
      formaPago: input.formaPago || 'CONTADO',
      diasCredito: input.diasCredito || 0,
      tieneDetraccion: !!input.tieneDetraccion,
      tienePercepcion: !!input.tienePercepcion,
      estado: 'BORRADOR',
      asientoId: null,
      asientoNumero: null,
      hashCpe: input.hashCpe,
      version: 1,
      createdAt: now,
      updatedAt: now
    };

    if (db.isPostgresConnected()) {
      await db.query(`
        INSERT INTO comprobantes_venta (
          id, empresa_id, periodo_id, fecha_emision, fecha_vencimiento, fecha_contable,
          tipo_comprobante, serie, numero, cliente_id, moneda, tipo_cambio,
          base_gravada, igv, base_no_gravada, exonerado, isc, icbper, otros_tributos,
          total, tipo_operacion, forma_pago, dias_credito, tiene_detraccion, tiene_percepcion,
          estado, version, created_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25,
          'BORRADOR', 1, $26
        )
      `, [
        borrador.id, empresaId, borrador.periodoId, borrador.fechaEmision, borrador.fechaVencimiento, borrador.fechaContable,
        borrador.tipoComprobante, borrador.serie, borrador.numero, borrador.clienteId, borrador.moneda, borrador.tipoCambio,
        borrador.baseGravada, borrador.igv, borrador.baseNoGravada, borrador.exonerado, borrador.isc, borrador.icbper, borrador.otrosTributos,
        borrador.total, borrador.tipoOperacion, borrador.formaPago, borrador.diasCredito, borrador.tieneDetraccion, borrador.tienePercepcion,
        userId
      ]);
    } else {
      VENTAS_MEMORIA.unshift(borrador);
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'comprobantes_venta',
      registroId: id,
      accion: 'INSERT',
      datosNuevos: borrador
    });

    return borrador;
  },

  async actualizarBorrador(empresaId: string, id: string, input: VentaInput, userId: string, expectedVersion: number): Promise<VentaModel> {
    const actual = await this.obtenerPorId(empresaId, id);
    if (!actual) throw new Error('COMPROBANTE_NO_ENCONTRADO: El comprobante de venta no existe.');
    if (actual.estado !== 'BORRADOR') throw new Error(`COMPROBANTE_NO_EDITABLE: El comprobante está en estado ${actual.estado} y no puede modificarse.`);
    if (actual.version !== expectedVersion) throw new Error(`VERSION_DESACTUALIZADA: El comprobante ha sido modificado por otro usuario.`);

    const periodo = await periodoService.obtenerPorCodigo(empresaId, input.periodoId || actual.periodoId);
    if (periodo && periodo.estado === 'CERRADO') throw new Error('PERIODO_CERRADO: No se pueden modificar comprobantes en un período contable cerrado.');

    this.validarCoherencia(input);
    await this.verificarDuplicado(empresaId, input.tipoComprobante, input.serie, input.numero, id);

    const nuevaVersion = actual.version + 1;
    const now = new Date().toISOString();

    const actualizado: VentaModel = {
      ...actual,
      periodoId: (db.isPostgresConnected() && periodo?.id) ? periodo.id : input.periodoId,
      fechaEmision: input.fechaEmision,
      fechaVencimiento: input.fechaVencimiento || null,
      fechaContable: input.fechaContable,
      tipoComprobante: input.tipoComprobante,
      serie: input.serie.toUpperCase(),
      numero: input.numero,
      clienteId: input.clienteId,
      moneda: input.moneda || 'PEN',
      tipoCambio: input.tipoCambio || 1.0,
      baseGravada: input.baseGravada,
      igv: input.igv,
      baseNoGravada: input.baseNoGravada || 0,
      exonerado: input.exonerado || 0,
      isc: input.isc || 0,
      icbper: input.icbper || 0,
      otrosTributos: input.otrosTributos || 0,
      total: input.total,
      tipoOperacion: input.tipoOperacion || 'VENTA_INTERNA',
      formaPago: input.formaPago || 'CONTADO',
      diasCredito: input.diasCredito || 0,
      tieneDetraccion: !!input.tieneDetraccion,
      tienePercepcion: !!input.tienePercepcion,
      version: nuevaVersion,
      updatedAt: now
    };

    if (db.isPostgresConnected()) {
      const resultado = await db.query(`
        UPDATE comprobantes_venta
        SET periodo_id = $1, fecha_emision = $2, fecha_vencimiento = $3, fecha_contable = $4,
            tipo_comprobante = $5, serie = $6, numero = $7, cliente_id = $8,
            moneda = $9, tipo_cambio = $10, base_gravada = $11, igv = $12,
            base_no_gravada = $13, exonerado = $14, isc = $15, icbper = $16,
            otros_tributos = $17, total = $18, tipo_operacion = $19, forma_pago = $20,
            dias_credito = $21, tiene_detraccion = $22, tiene_percepcion = $23,
            version = $24, updated_at = NOW(), updated_by = $25
        WHERE id = $26 AND empresa_id = $27 AND version = $28
      `, [
        actualizado.periodoId, actualizado.fechaEmision, actualizado.fechaVencimiento, actualizado.fechaContable,
        actualizado.tipoComprobante, actualizado.serie, actualizado.numero, actualizado.clienteId,
        actualizado.moneda, actualizado.tipoCambio, actualizado.baseGravada, actualizado.igv,
        actualizado.baseNoGravada, actualizado.exonerado, actualizado.isc, actualizado.icbper,
        actualizado.otrosTributos, actualizado.total, actualizado.tipoOperacion, actualizado.formaPago,
        actualizado.diasCredito, actualizado.tieneDetraccion, actualizado.tienePercepcion,
        nuevaVersion, userId, id, empresaId, expectedVersion
      ]);
      if (resultado.rowCount === 0) throw new Error('VERSION_DESACTUALIZADA: El comprobante ha sido modificado por otro usuario.');
    } else {
      const idx = VENTAS_MEMORIA.findIndex(v => v.id === id && v.empresaId === empresaId);
      if (idx !== -1) VENTAS_MEMORIA[idx] = actualizado;
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'comprobantes_venta',
      registroId: id,
      accion: 'UPDATE',
      datosAnteriores: actual,
      datosNuevos: actualizado
    });

    return actualizado;
  },

  async eliminarBorrador(empresaId: string, id: string, userId: string): Promise<boolean> {
    const actual = await this.obtenerPorId(empresaId, id);
    if (!actual) throw new Error('COMPROBANTE_NO_ENCONTRADO: El comprobante no existe.');
    if (actual.estado !== 'BORRADOR') throw new Error('COMPROBANTE_NO_ELIMINABLE: Solo los borradores pueden eliminarse físicamente.');

    if (db.isPostgresConnected()) {
      await db.query(`DELETE FROM comprobantes_venta WHERE id = $1 AND empresa_id = $2 AND estado = 'BORRADOR'`, [id, empresaId]);
    } else {
      const idx = VENTAS_MEMORIA.findIndex(v => v.id === id && v.empresaId === empresaId);
      if (idx !== -1) VENTAS_MEMORIA.splice(idx, 1);
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'comprobantes_venta',
      registroId: id,
      accion: 'DELETE',
      datosAnteriores: actual
    });

    return true;
  },

  async registrarBorradorVenta(id: string, userId: string, empresaId: string): Promise<VentaModel> {
    return this.registrar(empresaId, id, userId);
  },

  async registrar(empresaId: string, inputOrId: VentaInput | string, userId: string, conexion?: PoolClient): Promise<VentaModel> {
    if (db.isPostgresConnected() && !conexion) {
      return db.withTenantAndEmpresa(userId, empresaId,
        client => this.registrar(empresaId, inputOrId, userId, client), { reutilizarConsultas: true });
    }
    let input: VentaInput;
    let existingId: string | null = null;
    let version = 1;

    if (typeof inputOrId === 'string') {
      const borrador = await this.obtenerPorId(empresaId, inputOrId);
      if (!borrador) throw new Error('COMPROBANTE_NO_ENCONTRADO: Borrador no encontrado.');
      if (borrador.estado !== 'BORRADOR') throw new Error('COMPROBANTE_YA_REGISTRADO: El comprobante ya se encuentra registrado.');
      existingId = borrador.id;
      version = borrador.version;
      input = {
        periodoId: borrador.periodoId,
        fechaEmision: borrador.fechaEmision,
        fechaVencimiento: borrador.fechaVencimiento,
        fechaContable: borrador.fechaContable,
        tipoComprobante: borrador.tipoComprobante,
        serie: borrador.serie,
        numero: borrador.numero,
        clienteId: borrador.clienteId,
        moneda: borrador.moneda,
        tipoCambio: borrador.tipoCambio,
        baseGravada: borrador.baseGravada,
        igv: borrador.igv,
        baseNoGravada: borrador.baseNoGravada,
        exonerado: borrador.exonerado,
        isc: borrador.isc,
        icbper: borrador.icbper,
        otrosTributos: borrador.otrosTributos,
        total: borrador.total,
        tipoOperacion: borrador.tipoOperacion,
        formaPago: borrador.formaPago,
        diasCredito: borrador.diasCredito,
        tieneDetraccion: borrador.tieneDetraccion,
        tienePercepcion: borrador.tienePercepcion
      };
    } else {
      input = inputOrId;
      await this.verificarDuplicado(empresaId, input.tipoComprobante, input.serie, input.numero);
    }

    const lockKey = `${empresaId}_${input.tipoComprobante}_${input.serie.toUpperCase()}_${input.numero}`;
    if (VENTA_LOCKS.has(lockKey)) {
      throw new Error(`COMPROBANTE_DUPLICADO: Ya existe una operación concurrente registrando este comprobante.`);
    }
    VENTA_LOCKS.add(lockKey);

    try {
      this.validarCoherencia(input);

    const periodo = await periodoService.obtenerPorCodigo(empresaId, input.periodoId);
    if (periodo && periodo.estado === 'CERRADO') {
      throw new Error('PERIODO_CERRADO: No se pueden registrar ventas en un período contable cerrado.');
    }

    const cliente = await anexoService.obtenerPorId(empresaId, input.clienteId);
    const advertencias: string[] = [];
    if (cliente && cliente.estadoSunat !== 'ACTIVO') {
      advertencias.push(`CLIENTE_NO_ACTIVO_ADVERTENCIA: El cliente figura con estado ${cliente.estadoSunat} en el padrón.`);
    }

    const moneda = input.moneda || 'PEN';
    const tipoCambio = input.tipoCambio || 1.0;
    const formaPago = input.formaPago || 'CONTADO';

    // Generar asiento contable mediante ContabilizacionService y AsientoService evaluando método de inventario
    const prop = await contabilizacionService.generarAsientoVentaAutomatizada(empresaId, {
      clienteId: input.clienteId,
      docTipo: input.tipoComprobante,
      docSerie: input.serie,
      docNumero: input.numero,
      fechaEmision: input.fechaEmision,
      fechaContable: input.fechaContable,
      baseImponible: input.baseGravada,
      tasaIgv: input.tasaIgv,
      baseExonerada: input.exonerado,
      baseInafecta: input.baseNoGravada,
      baseExportacion: input.baseExportacion,
      igv: input.igv,
      isc: input.isc,
      icbper: input.icbper,
      otrosTributos: input.otrosTributos,
      cuentaVenta: input.cuentaVenta,
      cuentaCosto: input.cuentaCosto,
      costoVenta: input.costoVenta,
      moneda,
      tipoCambio,
      tieneDetraccion: input.tieneDetraccion,
      montoDetraccion: input.montoDetraccion,
      porcentajeDetraccion: input.porcentajeDetraccion,
      codigoDetraccion: input.codigoBienDetraccion,
      tienePercepcion: input.tienePercepcion,
      montoPercepcion: input.montoPercepcion,
      porcentajePercepcion: input.porcentajePercepcion,
      tieneRetencion: input.tieneRetencion,
      montoRetencion: input.montoRetencion,
      anticipoDeducido: input.anticipoDeducido,
      esAnticipo: input.esAnticipo,
      esGratuito: input.esGratuito,
      descuentoGlobal: input.descuentoGlobal,
      descuentoFueraFactura: input.descuentoFueraFactura,
      motivoNota: input.motivoNota,
      glosa: input.glosa || `Venta ${input.tipoComprobante} ${input.serie}-${input.numero}`
    });

    const subVenta = await subdiarioService.obtenerPorTipoOperacion(empresaId, 'VENTAS');
    const persistir = async (client?: PoolClient): Promise<VentaModel> => {
    if (client && existingId) {
      const { rows: [actual] } = await client.query(`SELECT estado, version FROM comprobantes_venta
        WHERE empresa_id = $1 AND id = $2 FOR UPDATE`, [empresaId, existingId]);
      if (actual?.estado !== 'BORRADOR' || actual.version !== version) {
        throw new Error('VERSION_DESACTUALIZADA: El comprobante ha sido modificado.');
      }
    }
    const consultar = (sql: string, params: any[]) => client ? client.query(sql, params) : db.query(sql, params);
    const asientoBorrador = await asientoService.crearBorrador(empresaId, {
      periodoId: periodo?.id || input.periodoId,
      subdiarioId: conexion && !subVenta.id.startsWith('sub-') ? subVenta.id : subVenta.codigo,
      fecha: input.fechaContable,
      glosa: prop.glosaGeneral,
      moneda,
      tipoCambio,
      origen: 'AUTOMATICO',
      origenId: `${input.serie}-${input.numero}`,
      detalles: prop.lineas.map((l: any) => ({
        linea: l.linea,
        cuentaId: l.cuentaId || `cta-${l.codigoCuenta}`,
        anexoId: l.anexoId || input.clienteId,
        debe: l.debe,
        haber: l.haber,
        debeMe: l.debeMe,
        haberMe: l.haberMe,
        docTipo: l.docTipo || input.tipoComprobante,
        docSerie: l.docSerie || input.serie,
        docNumero: l.docNumero || input.numero,
        glosaLinea: l.glosaLinea
      }))
    }, userId, client);

    let asientoContabilizado = client ? asientoBorrador : await asientoService.contabilizar(asientoBorrador.id, empresaId, userId);

    const ventaId = existingId || (db.isPostgresConnected() ? randomUUID() : `vent-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
    const resolvedPeriodoId = (db.isPostgresConnected() && periodo?.id) ? periodo.id : input.periodoId;
    const now = new Date().toISOString();

    const ventaRegistrada: VentaModel = {
      id: ventaId,
      empresaId,
      periodoId: resolvedPeriodoId,
      fechaEmision: input.fechaEmision,
      fechaVencimiento: input.fechaVencimiento || null,
      fechaContable: input.fechaContable,
      tipoComprobante: input.tipoComprobante,
      serie: input.serie.toUpperCase(),
      numero: input.numero,
      clienteId: input.clienteId,
      clienteNombre: cliente?.razonSocial,
      clienteRuc: cliente?.numeroDocumento,
      moneda,
      tipoCambio,
      baseGravada: input.baseGravada,
      igv: input.igv,
      baseNoGravada: input.baseNoGravada || 0,
      exonerado: input.exonerado || 0,
      isc: input.isc || 0,
      icbper: input.icbper || 0,
      otrosTributos: input.otrosTributos || 0,
      total: input.total,
      tipoOperacion: input.tipoOperacion || 'VENTA_INTERNA',
      formaPago,
      diasCredito: input.diasCredito || 0,
      tieneDetraccion: !!input.tieneDetraccion,
      tienePercepcion: !!input.tienePercepcion,
      estado: 'REGISTRADO',
      asientoGenerado: true,
      asientoId: asientoContabilizado.id,
      asientoNumero: asientoContabilizado.numero,
      hashCpe: input.hashCpe,
      version: version + 1,
      advertencias,
      createdAt: now,
      updatedAt: now
    };

    if (db.isPostgresConnected()) {
      if (existingId) {
        await consultar(`
          UPDATE comprobantes_venta
          SET estado = 'REGISTRADO', asiento_id = $1, version = version + 1, updated_at = NOW(), updated_by = $2
          WHERE id = $3 AND empresa_id = $4
        `, [asientoContabilizado.id, userId, ventaId, empresaId]);
      } else {
        await consultar(`
          INSERT INTO comprobantes_venta (
            id, empresa_id, periodo_id, fecha_emision, fecha_vencimiento, fecha_contable,
            tipo_comprobante, serie, numero, cliente_id, moneda, tipo_cambio,
            base_gravada, igv, base_no_gravada, exonerado, isc, icbper, otros_tributos,
            total, tipo_operacion, forma_pago, dias_credito, tiene_detraccion, tiene_percepcion,
            estado, origen, hash_cpe, asiento_id, version, created_by
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
            $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25,
            'REGISTRADO', 'MANUAL', $26, $27, 2, $28
          )
        `, [
          ventaId, empresaId, resolvedPeriodoId, input.fechaEmision, input.fechaVencimiento || null, input.fechaContable,
          input.tipoComprobante, input.serie.toUpperCase(), input.numero, input.clienteId, moneda, tipoCambio,
          ventaRegistrada.baseGravada, ventaRegistrada.igv, ventaRegistrada.baseNoGravada, ventaRegistrada.exonerado,
          ventaRegistrada.isc, ventaRegistrada.icbper, ventaRegistrada.otrosTributos, ventaRegistrada.total,
          ventaRegistrada.tipoOperacion, formaPago, ventaRegistrada.diasCredito, ventaRegistrada.tieneDetraccion, ventaRegistrada.tienePercepcion,
          input.hashCpe || null, asientoContabilizado.id, userId
        ]);
      }

      if (formaPago === 'CREDITO') {
        await consultar(`
          INSERT INTO cuentas_por_cobrar (
            empresa_id, comprobante_id, cliente_id, moneda, importe_original,
            saldo, fecha_emision, fecha_vencimiento, estado
          ) VALUES ($1, $2, $3, $4, $5, $5, $6, $7, 'PENDIENTE')
          ON CONFLICT (comprobante_id) DO UPDATE SET saldo = EXCLUDED.saldo, estado = 'PENDIENTE'
        `, [
          empresaId, ventaId, input.clienteId, moneda, ventaRegistrada.total,
          input.fechaEmision, input.fechaVencimiento || input.fechaEmision
        ]);
      }
    } else {
      if (existingId) {
        const idx = VENTAS_MEMORIA.findIndex(v => v.id === existingId && v.empresaId === empresaId);
        if (idx !== -1) VENTAS_MEMORIA[idx] = ventaRegistrada;
      } else {
        VENTAS_MEMORIA.unshift(ventaRegistrada);
      }

      if (formaPago === 'CREDITO') {
        CXC_MEMORIA.unshift({
          id: `cxc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          empresaId,
          comprobanteId: ventaId,
          clienteId: input.clienteId,
          clienteNombre: cliente?.razonSocial || 'CLIENTE',
          clienteRuc: cliente?.numeroDocumento || '20000000002',
          serie: input.serie,
          numero: input.numero,
          tipoComprobante: input.tipoComprobante,
          moneda,
          importeOriginal: ventaRegistrada.total,
          saldo: ventaRegistrada.total,
          fechaEmision: input.fechaEmision,
          fechaVencimiento: input.fechaVencimiento || input.fechaEmision,
          estado: 'PENDIENTE'
        });
      }
    }

    if (client) {
      asientoContabilizado = await asientoService.contabilizar(asientoBorrador.id, empresaId, userId, undefined, client);
      ventaRegistrada.asientoNumero = asientoContabilizado.numero;
    }
    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'comprobantes_venta',
      registroId: ventaId,
      accion: 'INSERT',
      datosNuevos: ventaRegistrada
    }, client);

    return ventaRegistrada;
    };
    return await persistir(conexion);
    } finally {
      VENTA_LOCKS.delete(lockKey);
    }
  },

  async anular(empresaId: string, id: string, motivo: string, userId: string): Promise<VentaModel> {
    const venta = await this.obtenerPorId(empresaId, id);
    if (!venta) throw new Error('COMPROBANTE_NO_ENCONTRADO: El comprobante no existe.');
    if (venta.estado === 'ANULADO') throw new Error('COMPROBANTE_YA_ANULADO: El comprobante ya está anulado.');

    const periodo = await periodoService.obtenerPorCodigo(empresaId, venta.periodoId);
    if (periodo && periodo.estado === 'CERRADO') throw new Error('PERIODO_CERRADO: No se pueden anular comprobantes en un período contable cerrado.');

    if (venta.asientoId) {
      await asientoService.anular(venta.asientoId, empresaId, motivo, userId);
    }

    const ventaAnulada: VentaModel = {
      ...venta,
      estado: 'ANULADO',
      version: venta.version + 1,
      updatedAt: new Date().toISOString()
    };

    if (db.isPostgresConnected()) {
      await db.query(`
        UPDATE comprobantes_venta
        SET estado = 'ANULADO', version = version + 1, updated_at = NOW(), updated_by = $1
        WHERE id = $2 AND empresa_id = $3
      `, [userId, id, empresaId]);

      await db.query(`
        UPDATE cuentas_por_cobrar
        SET estado = 'CANCELADO', saldo = 0, updated_at = NOW()
        WHERE comprobante_id = $1 AND empresa_id = $2
      `, [id, empresaId]);
    } else {
      const idx = VENTAS_MEMORIA.findIndex(v => v.id === id && v.empresaId === empresaId);
      if (idx !== -1) VENTAS_MEMORIA[idx] = ventaAnulada;
      const cxcIdx = CXC_MEMORIA.findIndex(c => c.comprobanteId === id && c.empresaId === empresaId);
      if (cxcIdx !== -1) {
        CXC_MEMORIA[cxcIdx].estado = 'CANCELADO';
        CXC_MEMORIA[cxcIdx].saldo = 0;
      }
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'comprobantes_venta',
      registroId: id,
      accion: 'ANULAR',
      datosAnteriores: venta,
      datosNuevos: ventaAnulada
    });

    return ventaAnulada;
  },

  async duplicar(empresaId: string, id: string, userId: string): Promise<VentaModel> {
    const original = await this.obtenerPorId(empresaId, id);
    if (!original) throw new Error('COMPROBANTE_NO_ENCONTRADO: Comprobante no encontrado.');

    const nuevoNumero = `${parseInt(original.numero, 10) + 1 || 1}`.padStart(original.numero.length, '0');

    return this.crearBorrador(empresaId, {
      periodoId: original.periodoId,
      fechaEmision: new Date().toISOString().substring(0, 10),
      fechaVencimiento: original.fechaVencimiento,
      fechaContable: new Date().toISOString().substring(0, 10),
      tipoComprobante: original.tipoComprobante,
      serie: original.serie,
      numero: nuevoNumero,
      clienteId: original.clienteId,
      moneda: original.moneda,
      tipoCambio: original.tipoCambio,
      baseGravada: original.baseGravada,
      igv: original.igv,
      baseNoGravada: original.baseNoGravada,
      exonerado: original.exonerado,
      isc: original.isc,
      icbper: original.icbper,
      otrosTributos: original.otrosTributos,
      total: original.total,
      tipoOperacion: original.tipoOperacion,
      formaPago: original.formaPago,
      diasCredito: original.diasCredito,
      tieneDetraccion: original.tieneDetraccion,
      tienePercepcion: original.tienePercepcion,
      glosa: `Copia de ${original.tipoComprobante} ${original.serie}-${original.numero}`
    }, userId);
  },

  async obtenerPorId(empresaId: string, id: string): Promise<VentaModel | null> {
    if (db.isPostgresConnected()) {
      const res = await db.query(`
        SELECT v.*,
               v.empresa_id as "empresaId",
               v.periodo_id as "periodoId",
               v.fecha_emision::text as "fechaEmision",
               v.fecha_vencimiento::text as "fechaVencimiento",
               v.fecha_contable::text as "fechaContable",
               v.tipo_comprobante as "tipoComprobante",
               v.cliente_id as "clienteId",
               v.tipo_cambio::float8 as "tipoCambio",
               v.base_gravada::float8 as "baseGravada",
               v.igv::float8 as igv,
               v.base_no_gravada::float8 as "baseNoGravada",
               v.exonerado::float8 as exonerado,
               v.isc::float8 as isc,
               v.icbper::float8 as icbper,
               v.otros_tributos::float8 as "otrosTributos",
               v.total::float8 as total,
               v.tipo_operacion as "tipoOperacion",
               v.forma_pago as "formaPago",
               v.dias_credito as "diasCredito",
               v.tiene_detraccion as "tieneDetraccion",
               v.tiene_percepcion as "tienePercepcion",
               v.asiento_id as "asientoId",
               a.razon_social as "clienteNombre",
               a.numero_documento as "clienteRuc",
               ast.numero as "asientoNumero"
        FROM comprobantes_venta v
        JOIN anexos a ON a.id = v.cliente_id
        LEFT JOIN asientos ast ON ast.id = v.asiento_id
        WHERE v.id = $1 AND v.empresa_id = $2
      `, [id, empresaId]);
      return res.rows[0] || null;
    }
    return VENTAS_MEMORIA.find(v => v.id === id && v.empresaId === empresaId) || null;
  },

  async listar(empresaId: string, params: {
    page?: number;
    limit?: number;
    periodoId?: string;
    tipoComprobante?: string;
    clienteId?: string;
    estado?: string;
    fechaDesde?: string;
    fechaHasta?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  } = {}) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 50));
    const offset = (page - 1) * limit;

    if (db.isPostgresConnected()) {
      let where = `WHERE v.empresa_id = $1`;
      const values: any[] = [empresaId];

      if (params.periodoId) {
        values.push(params.periodoId);
        where += ` AND (v.periodo_id::text = $${values.length} OR EXISTS (SELECT 1 FROM periodos p WHERE p.id = v.periodo_id AND p.codigo_periodo = $${values.length}))`;
      }
      if (params.tipoComprobante) {
        values.push(params.tipoComprobante);
        where += ` AND v.tipo_comprobante = $${values.length}`;
      }
      if (params.clienteId) {
        values.push(params.clienteId);
        where += ` AND v.cliente_id = $${values.length}`;
      }
      if (params.estado) {
        values.push(params.estado);
        where += ` AND v.estado = $${values.length}`;
      }
      if (params.fechaDesde) {
        values.push(params.fechaDesde);
        where += ` AND v.fecha_emision >= $${values.length}`;
      }
      if (params.fechaHasta) {
        values.push(params.fechaHasta);
        where += ` AND v.fecha_emision <= $${values.length}`;
      }
      if (params.search) {
        values.push(`%${params.search.toLowerCase()}%`);
        where += ` AND (LOWER(a.razon_social) LIKE $${values.length} OR a.numero_documento LIKE $${values.length} OR v.serie LIKE $${values.length} OR v.numero LIKE $${values.length})`;
      }

      const countRes = await db.query(`
        SELECT COUNT(*) as total FROM comprobantes_venta v
        JOIN anexos a ON a.id = v.cliente_id
        ${where}
      `, values);
      const total = parseInt(countRes.rows[0]?.total || '0', 10);

      const sortBy = params.sortBy === 'total' ? 'v.total' : params.sortBy === 'numero' ? 'v.numero' : 'v.fecha_emision';
      const sortOrder = params.sortOrder === 'ASC' ? 'ASC' : 'DESC';

      values.push(limit, offset);
      const dataRes = await db.query(`
        SELECT v.*,
               v.empresa_id as "empresaId",
               v.periodo_id as "periodoId",
               v.fecha_emision::text as "fechaEmision",
               v.fecha_vencimiento::text as "fechaVencimiento",
               v.fecha_contable::text as "fechaContable",
               v.tipo_comprobante as "tipoComprobante",
               v.cliente_id as "clienteId",
               v.tipo_cambio::float8 as "tipoCambio",
               v.base_gravada::float8 as "baseGravada",
               v.igv::float8 as igv,
               v.base_no_gravada::float8 as "baseNoGravada",
               v.exonerado::float8 as exonerado,
               v.isc::float8 as isc,
               v.icbper::float8 as icbper,
               v.otros_tributos::float8 as "otrosTributos",
               v.total::float8 as total,
               v.tipo_operacion as "tipoOperacion",
               v.forma_pago as "formaPago",
               v.dias_credito as "diasCredito",
               v.tiene_detraccion as "tieneDetraccion",
               v.tiene_percepcion as "tienePercepcion",
               v.asiento_id as "asientoId",
               a.razon_social as "clienteNombre",
               a.numero_documento as "clienteRuc",
               ast.numero as "asientoNumero"
        FROM comprobantes_venta v
        JOIN anexos a ON a.id = v.cliente_id
        LEFT JOIN asientos ast ON ast.id = v.asiento_id
        ${where}
        ORDER BY ${sortBy} ${sortOrder}
        LIMIT $${values.length - 1} OFFSET $${values.length}
      `, values);

      return {
        items: dataRes.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      };
    }

    let filtrados = VENTAS_MEMORIA.filter(v => v.empresaId === empresaId);

    if (params.periodoId) filtrados = filtrados.filter(v => v.periodoId === params.periodoId);
    if (params.tipoComprobante) filtrados = filtrados.filter(v => v.tipoComprobante === params.tipoComprobante);
    if (params.clienteId) filtrados = filtrados.filter(v => v.clienteId === params.clienteId);
    if (params.estado) filtrados = filtrados.filter(v => v.estado === params.estado);
    if (params.fechaDesde) filtrados = filtrados.filter(v => v.fechaEmision >= params.fechaDesde!);
    if (params.fechaHasta) filtrados = filtrados.filter(v => v.fechaEmision <= params.fechaHasta!);
    if (params.search) {
      const q = params.search.toLowerCase();
      filtrados = filtrados.filter(v => 
        (v.clienteNombre && v.clienteNombre.toLowerCase().includes(q)) ||
        (v.clienteRuc && v.clienteRuc.includes(q)) ||
        v.serie.toLowerCase().includes(q) ||
        v.numero.includes(q)
      );
    }

    const total = filtrados.length;
    const paginados = filtrados.slice(offset, offset + limit);

    return {
      items: paginados,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    };
  },

  async obtenerRegistroVentas(empresaId: string, periodoId: string) {
    const listado = await this.listar(empresaId, { periodoId, limit: 1000 });
    const comprobantes = listado.items.filter(v => v.estado === 'REGISTRADO');

    let totalBaseGravada = 0;
    let totalIgv = 0;
    let totalExonerado = 0;
    let totalInafecto = 0;
    let totalOtros = 0;
    let totalGeneral = 0;

    comprobantes.forEach(v => {
      totalBaseGravada = Money.toNumber(Money.add(totalBaseGravada, v.baseGravada || 0));
      totalIgv = Money.toNumber(Money.add(totalIgv, v.igv || 0));
      totalExonerado = Money.toNumber(Money.add(totalExonerado, v.exonerado || 0));
      totalInafecto = Money.toNumber(Money.add(totalInafecto, v.baseNoGravada || 0));
      totalOtros = Money.toNumber(Money.add(totalOtros, (v.isc || 0) + (v.icbper || 0) + (v.otrosTributos || 0)));
      totalGeneral = Money.toNumber(Money.add(totalGeneral, v.total || 0));
    });

    let totalDiarioVentas = 0; // Cuenta 70 al Haber
    let totalDiarioIgv = 0; // Cuenta 40111 al Haber
    if (db.isPostgresConnected()) {
      const res70 = await db.query(`
        SELECT COALESCE(SUM(ad.haber), 0) as total_haber
        FROM asiento_detalle ad
        JOIN asientos a ON a.id = ad.asiento_id
        JOIN periodos p ON p.id = a.periodo_id AND p.empresa_id = a.empresa_id
        JOIN subdiarios s ON s.id = a.subdiario_id AND s.empresa_id = a.empresa_id
        JOIN plan_cuentas pc ON pc.id = ad.cuenta_id
        WHERE a.empresa_id = $1 AND (p.id::text = $2 OR p.codigo_periodo = $2) AND s.codigo = '02'
          AND a.estado = 'CONTABILIZADO' AND pc.codigo LIKE '70%'
      `, [empresaId, periodoId]);
      totalDiarioVentas = parseFloat(res70.rows[0]?.total_haber || '0');

      const res40 = await db.query(`
        SELECT COALESCE(SUM(ad.haber), 0) as total_haber
        FROM asiento_detalle ad
        JOIN asientos a ON a.id = ad.asiento_id
        JOIN periodos p ON p.id = a.periodo_id AND p.empresa_id = a.empresa_id
        JOIN subdiarios s ON s.id = a.subdiario_id AND s.empresa_id = a.empresa_id
        JOIN plan_cuentas pc ON pc.id = ad.cuenta_id
        WHERE a.empresa_id = $1 AND (p.id::text = $2 OR p.codigo_periodo = $2) AND s.codigo = '02'
          AND a.estado = 'CONTABILIZADO' AND pc.codigo LIKE '40111%'
      `, [empresaId, periodoId]);
      totalDiarioIgv = parseFloat(res40.rows[0]?.total_haber || '0');
    } else {
      totalDiarioVentas = totalBaseGravada;
      totalDiarioIgv = totalIgv;
    }

    const difBase = Money.toNumber(Money.sub(totalBaseGravada, totalDiarioVentas).abs());
    const difIgv = Money.toNumber(Money.sub(totalIgv, totalDiarioIgv).abs());
    const estaCuadrado = difBase <= 0.05 && difIgv <= 0.05;

    return {
      periodoId,
      empresaId,
      totales: {
        totalBaseGravada,
        totalIgv,
        totalExonerado,
        totalInafecto,
        totalOtros,
        totalGeneral
      },
      cuadreLibroDiario: {
        totalVentasRegistro: totalBaseGravada,
        totalHaberCuenta70Diario: totalDiarioVentas,
        diferenciaBase: difBase,
        totalIgvRegistro: totalIgv,
        totalHaberCuenta40111Diario: totalDiarioIgv,
        diferenciaIgv: difIgv,
        estaCuadrado,
        mensaje: estaCuadrado
          ? 'El Registro de Ventas cuadra exactamente con las cuentas 70 y 40111 del Libro Diario.'
          : `Discrepancia detectada en ventas o débito fiscal contra el Libro Diario.`
      },
      comprobantes
    };
  },

  async importarLote(empresaId: string, data: {
    formato: 'CSV';
    modo: 'TODO_O_NADA' | 'PARCIAL';
    filas: Array<{
      periodoId: string;
      fechaEmision: string;
      fechaVencimiento?: string;
      tipoComprobante: string;
      serie: string;
      numero: string;
      clienteRuc: string;
      clienteRazonSocial?: string;
      baseGravada: number;
      igv: number;
      total: number;
      tipoOperacion?: string;
      formaPago?: 'CONTADO' | 'CREDITO';
      tieneDetraccion?: boolean;
    }>;
  }, userId: string) {
    const modo = data.modo || 'TODO_O_NADA';
    const errores: Array<{ fila: number; campo: string; codigo: string; mensaje: string }> = [];
    const validadosParaRegistrar: any[] = [];

    for (let i = 0; i < data.filas.length; i++) {
      const f = data.filas[i];
      const nroFila = i + 1;

      if (!f.serie || !f.numero) {
        errores.push({ fila: nroFila, campo: 'serie/numero', codigo: 'CAMPO_FALTANTE', mensaje: 'Serie y número son obligatorios.' });
        continue;
      }
      if (!f.clienteRuc) {
        errores.push({ fila: nroFila, campo: 'clienteRuc', codigo: 'CLIENTE_FALTANTE', mensaje: 'El RUC del cliente es obligatorio.' });
        continue;
      }

      const base = Money.create(f.baseGravada || 0);
      const igv = Money.create(f.igv || 0);
      const total = Money.create(f.total || 0);
      if (!Money.isEqual(total, Money.add(base, igv))) {
        errores.push({
          fila: nroFila,
          campo: 'total',
          codigo: 'SUMA_INCOHERENTE',
          mensaje: `La suma de Base (S/ ${base}) + IGV (S/ ${igv}) no coincide con el Total (S/ ${total}).`
        });
        continue;
      }

      let anexo = await anexoService.obtenerPorDocumento(empresaId, f.clienteRuc);
      if (!anexo) {
        anexo = await anexoService.crear(empresaId, {
          tipoDocumento: '6',
          numeroDocumento: f.clienteRuc,
          razonSocial: f.clienteRazonSocial || `CLIENTE RUC ${f.clienteRuc}`,
          tipoEntidad: 'CLIENTE'
        });
      }

      try {
        await this.verificarDuplicado(empresaId, f.tipoComprobante, f.serie, f.numero);
      } catch (err: any) {
        errores.push({ fila: nroFila, campo: 'documento', codigo: 'COMPROBANTE_DUPLICADO', mensaje: err.message });
        continue;
      }

      validadosParaRegistrar.push({
        periodoId: f.periodoId,
        fechaEmision: f.fechaEmision,
        fechaVencimiento: f.fechaVencimiento || f.fechaEmision,
        fechaContable: f.fechaEmision,
        tipoComprobante: f.tipoComprobante,
        serie: f.serie,
        numero: f.numero,
        clienteId: anexo.id,
        moneda: 'PEN' as const,
        tipoCambio: 1.0,
        baseGravada: f.baseGravada,
        igv: f.igv,
        total: f.total,
        tipoOperacion: f.tipoOperacion || 'VENTA_INTERNA',
        formaPago: f.formaPago || 'CONTADO',
        tieneDetraccion: !!f.tieneDetraccion
      });
    }

    if (modo === 'TODO_O_NADA' && errores.length > 0) {
      return {
        success: false,
        modo,
        totalFilas: data.filas.length,
        procesados: 0,
        importados: 0,
        errores
      };
    }

    const registrados: VentaModel[] = [];
    for (const v of validadosParaRegistrar) {
      const reg = await this.registrar(empresaId, v, userId);
      registrados.push(reg);
    }

    return {
      success: true,
      modo,
      totalFilas: data.filas.length,
      procesados: validadosParaRegistrar.length,
      importados: registrados.length,
      errores
    };
  }
};
