import {anexoService} from './anexoService';
import {obtenerContextoActual} from '../config/database';
import type {PoolClient} from 'pg';
import {leerComprobantesPeriodo} from '../repositories/comprobantesLecturaRepository';
import {guardarConciliacionSire,cargarConciliacionPorLinea,guardarDecisionSire} from './sireConciliacionPersistencia';
import crypto from 'crypto';
import { db } from '../config/database';
import { sanitizarMensaje } from '../utils/seguridadDatos';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
import { Money } from '../utils/decimal';
import { sireService, SirePropuestaModel } from './sireService';
import { compraService, COMPRAS_MEMORIA } from './compraService';
import { ventaService, VENTAS_MEMORIA } from './ventaService';
import { periodoService } from './periodoService';
import { asientoService, ASIENTOS_MEMORIA } from './asientoService';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { parametroRepository } from '../repositories/parametroRepository';
import { empresaRepository } from '../repositories/empresaRepository';
import { sireLayoutService, generarCarOficial } from './sireLayoutService';

export type EstadoConciliacionSire =
  | 'COINCIDE'
  | 'SOLO_EN_SISTEMA'
  | 'SOLO_EN_SUNAT'
  | 'DIFERENCIA_IMPORTE'
  | 'ANULADO_EN_SUNAT'
  | 'PERIODO_DISTINTO'
  | 'DIFERENCIA_OTROS_CAMPOS'
  | 'POSIBLE_DUPLICADO';

export interface SireConciliacionLineaModel {
  id: string;
  conciliacionId: string;
  empresaId: string;
  tipo: 'COMPRAS' | 'VENTAS';
  claveComprobante: string;
  tipoComprobante: string;
  serie: string;
  numero: string;
  rucEmisor: string;
  razonSocialEmisor: string;
  fechaEmision: string;
  moneda: string;
  tipoCambio?: number;
  clasificacionBienes?: string;
  // Montos SUNAT
  baseSunat: number;
  igvSunat: number;
  totalSunat: number;
  totalSunatMe?: number;
  // Montos ERP (si existe)
  comprobanteSistemaId?: string;
  baseSistema?: number;
  igvSistema?: number;
  totalSistema?: number;
  totalSistemaMe?: number;
  // Estado y diferencias
  estadoConciliacion: EstadoConciliacionSire;
  diferenciaBase: number;
  diferenciaIgv: number;
  diferenciaTotal: number;
  camposConDiferencia?: string[];
  decision: 'PENDIENTE' | 'ACEPTADA' | 'OBSERVADA' | 'IGNORADA' | 'COLA_REVISION';
  motivoDecision?: string;
  usuarioDecisionId?: string;
  fechaDecision?: string;
  comprobanteGeneradoId?: string;
  asientoExtornoId?: string;
  asientoAjusteId?: string;
  car?: string;
  tieneDetraccion?: boolean;
  codigoDetraccion?: string;
  destinoCompra?: 'DESTINO_1' | 'DESTINO_2' | 'DESTINO_3' | 'DESTINO_4';
  cuentaGasto?: string;
  centroCostoId?: string;
  esNotaCredito?: boolean;
  docModificadoReferencia?: {
    tipo?: string;
    serie?: string;
    numero?: string;
    fecha?: string;
  };
}

export interface SireConciliacionResumenModel {
  id: string;
  empresaId: string;
  tipo: 'COMPRAS' | 'VENTAS';
  periodo: string;
  fechaConciliacion: string;
  totalCoinciden: number;
  totalSoloSistema: number;
  totalSoloSunat: number;
  totalDiferencias: number;
  totalAnuladosSunat: number;
  totalPeriodoDistinto: number;
  totalDiferenciaOtrosCampos: number;
  totalPosibleDuplicado: number;
  lineas: SireConciliacionLineaModel[];
}

export interface ReglaProveedorSire {
  id: string;
  empresaId: string;
  proveedorRuc: string;
  proveedorRazonSocial?: string;
  destinoCompra: 'DESTINO_1' | 'DESTINO_2' | 'DESTINO_3' | 'DESTINO_4';
  cuentaGasto: string; // ej: '6011', '6321'
  cuentaContableDestino?: string; // ej: '20111', '941'
  centroCostoId?: string;
  formaPagoDefault: 'CONTADO' | 'CREDITO';
  diasCredito?: number;
  aprobacionAutomatica: boolean;
}

export const CONCILIACIONES_SIRE_MEMORIA: SireConciliacionResumenModel[] = [];
export const REGLAS_PROVEEDOR_SIRE_MEMORIA: ReglaProveedorSire[] = [
  {
    id: 'regla-demo-01',
    empresaId: '00000000-0000-0000-0000-000000000001',
    proveedorRuc: '20555666777',
    proveedorRazonSocial: 'PROVEEDOR LOGISTICA Y MERCADERIAS S.A.C.',
    destinoCompra: 'DESTINO_1',
    cuentaGasto: '6011',
    cuentaContableDestino: '20111',
    centroCostoId: 'CC-ALMACEN',
    formaPagoDefault: 'CREDITO',
    diasCredito: 30,
    aprobacionAutomatica: true
  }
];

async function leerReglaProveedorPersistente(empresa:string,ruc:string):Promise<ReglaProveedorSire|null>{
 const r=(await db.query('SELECT * FROM reglas_proveedor_sire WHERE empresa_id=$1 AND proveedor_ruc=$2',[empresa,ruc])).rows[0];
 return r?{id:r.id,empresaId:empresa,proveedorRuc:r.proveedor_ruc,proveedorRazonSocial:r.proveedor_razon_social,destinoCompra:r.destino_compra,cuentaGasto:r.cuenta_gasto,centroCostoId:r.centro_costo_id,formaPagoDefault:r.forma_pago_default,aprobacionAutomatica:r.aprobacion_automatica}:null;
}
function normalizarFechaConciliacion(v:string){return /^\d{2}\/\d{2}\/\d{4}$/.test(v)?v.split('/').reverse().join('-'):v.slice(0,10);}
async function cargarConciliacionAccion(empresa:string,linea:string){
 if(db.isPostgresConnected())return cargarConciliacionPorLinea(empresa,linea);
 if(process.env.NODE_ENV!=='test')throw new Error('DATABASE_NO_DISPONIBLE');
 return CONCILIACIONES_SIRE_MEMORIA.find(c=>c.empresaId===empresa&&c.lineas.some(l=>l.id===linea));
}

export const conciliadorSireService = {
  async guardarReglaProveedor(empresaId: string, regla: Omit<ReglaProveedorSire, 'id'>,actor?:string): Promise<ReglaProveedorSire> {
    if(db.isPostgresConnected()){
      const usuario=actor||obtenerContextoActual()?.userId;if(!usuario)throw new Error('USUARIO_REQUERIDO');
      return db.withTenantAndEmpresa(usuario,empresaId,async c=>{
        if(!(await c.query('SELECT id FROM plan_cuentas WHERE empresa_id=$1 AND codigo=$2 AND permite_movimiento AND is_active',[empresaId,regla.cuentaGasto])).rowCount)throw new Error('CUENTA_NO_DISPONIBLE');
        if(regla.centroCostoId&&!(await c.query('SELECT id FROM centros_costo WHERE empresa_id=$1 AND id::text=$2',[empresaId,regla.centroCostoId])).rowCount)throw new Error('CENTRO_COSTO_INVALIDO');
        await c.query(`INSERT INTO reglas_proveedor_sire(empresa_id,proveedor_ruc,proveedor_razon_social,destino_compra,cuenta_gasto,centro_costo_id,forma_pago_default,aprobacion_automatica)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(empresa_id,proveedor_ruc) DO UPDATE SET proveedor_razon_social=EXCLUDED.proveedor_razon_social,destino_compra=EXCLUDED.destino_compra,cuenta_gasto=EXCLUDED.cuenta_gasto,centro_costo_id=EXCLUDED.centro_costo_id,forma_pago_default=EXCLUDED.forma_pago_default,aprobacion_automatica=EXCLUDED.aprobacion_automatica`,
          [empresaId,regla.proveedorRuc,regla.proveedorRazonSocial||'',regla.destinoCompra,regla.cuentaGasto,regla.centroCostoId||null,regla.formaPagoDefault||'CREDITO',regla.aprobacionAutomatica]);
        const guardada=await leerReglaProveedorPersistente(empresaId,regla.proveedorRuc);
        await auditoriaRepository.registrar({empresaId,usuarioId:usuario,tabla:'reglas_proveedor_sire',registroId:guardada!.id,accion:'GUARDAR_REGLA',valoresNuevos:guardada},c);return guardada!;
      },{reutilizarConsultas:true});
    }
    if(process.env.NODE_ENV!=='test')throw new Error('DATABASE_NO_DISPONIBLE');
    const idx = REGLAS_PROVEEDOR_SIRE_MEMORIA.findIndex(
      r => r.empresaId === empresaId && r.proveedorRuc === regla.proveedorRuc
    );
    const id = idx >= 0 ? REGLAS_PROVEEDOR_SIRE_MEMORIA[idx].id : `regla-${Date.now()}`;
    const guardada: ReglaProveedorSire = { id, ...regla, empresaId };

    if (idx >= 0) {
      REGLAS_PROVEEDOR_SIRE_MEMORIA[idx] = guardada;
    } else {
      REGLAS_PROVEEDOR_SIRE_MEMORIA.push(guardada);
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: 'usr-admin',
      tablaAfectada: 'reglas_proveedor_sire',
      registroId: id,
      accion: 'GUARDAR_REGLA',
      datosNuevos: guardada
    });

    return guardada;
  },

  obtenerReglaProveedor(empresaId: string, proveedorRuc: string): ReglaProveedorSire | null {
    return REGLAS_PROVEEDOR_SIRE_MEMORIA.find(
      r => (r.empresaId === empresaId || r.empresaId === '00000000-0000-0000-0000-000000000001') && r.proveedorRuc === proveedorRuc
    ) || null;
  },

  async listarReglasProveedor(empresaId: string): Promise<ReglaProveedorSire[]> {
    if(db.isPostgresConnected()){const filas=(await db.query('SELECT proveedor_ruc FROM reglas_proveedor_sire WHERE empresa_id=$1 ORDER BY proveedor_ruc',[empresaId])).rows;return (await Promise.all(filas.map(r=>leerReglaProveedorPersistente(empresaId,r.proveedor_ruc)))).filter((r):r is ReglaProveedorSire=>r!==null);}
    if(process.env.NODE_ENV!=='test')throw new Error('DATABASE_NO_DISPONIBLE');
    return REGLAS_PROVEEDOR_SIRE_MEMORIA.filter(r => r.empresaId === empresaId);
  },

  /**
   * Ejecuta el cruce automático entre la propuesta descargada y los registros internos:
   * 1. Cruce prioritario por CAR oficial de 27 dígitos y alternativo por clave compuesta.
   * 2. Tolerancias parametrizadas desde parametroRepository (cero valores mágicos en código).
   * 3. Tratamiento de Notas de Crédito (tipo 07, signos, verificación de comprobante modificado).
   * 4. Tratamiento de Duplicados (POSIBLE_DUPLICADO).
   * 5. Multimoneda (USD y tipo de cambio SUNAT).
   */
  async conciliarPeriodo(
    empresaId: string,
    tipo: 'COMPRAS' | 'VENTAS',
    periodo: string,
    opciones: { toleranciaImporte?: number; toleranciaFechaDias?: number; usuarioId?: string } = {}
  ): Promise<SireConciliacionResumenModel> {
    const fechaRef = `${periodo}-15`;

    // Cargar tolerancias desde parametroRepository (cero hardcoding)
    const tolTotal = opciones.toleranciaImporte !== undefined
      ? opciones.toleranciaImporte
      : await parametroRepository.obtenerValorNumerico('SIRE_TOLERANCIA_TOTAL_DECIMAL', 0.05, fechaRef);
    const tolIgv = await parametroRepository.obtenerValorNumerico('SIRE_TOLERANCIA_IGV_DECIMAL', 0.05, fechaRef);
    const tolBase = await parametroRepository.obtenerValorNumerico('SIRE_TOLERANCIA_BASE_DECIMAL', 0.05, fechaRef);

    // 1. Obtener o descargar propuesta
    let propuesta = await sireService.obtenerPropuesta(empresaId, tipo, periodo);
    if (!propuesta) {
      propuesta = await sireService.descargarPropuesta(empresaId, tipo, periodo, opciones.usuarioId || 'SISTEMA');
    }

    // 2. Obtener comprobantes ERP
    if(!db.isPostgresConnected()&&process.env.NODE_ENV!=='test')throw new Error('DATABASE_NO_DISPONIBLE');
    const ficha=await empresaRepository.obtenerPorId(empresaId);
    const rucEmpresa=ficha?.ruc||'';
    const erpComprobantes = db.isPostgresConnected()? (await leerComprobantesPeriodo(empresaId,tipo)).filter(c=>c.estado!=='ANULADO') : tipo==='COMPRAS'?COMPRAS_MEMORIA.filter(c=>c.empresaId===empresaId&&c.estado!=='ANULADO'):VENTAS_MEMORIA.filter(v=>v.empresaId===empresaId&&v.estado!=='ANULADO');

    const conciliacionId = `concil-${empresaId}-${tipo}-${periodo}`;
    const lineasConciliadas: SireConciliacionLineaModel[] = [];

    let countCoinciden = 0;
    let countSoloSistema = 0;
    let countSoloSunat = 0;
    let countDiferencias = 0;
    let countAnuladosSunat = 0;
    let countPeriodoDistinto = 0;
    let countDiferenciaOtrosCampos = 0;
    let countPosibleDuplicado = 0;

    // Mapa de comprobantes del ERP por CAR oficial (27 caracteres)
    const mapErpByCar = new Map<string, any[]>();
    // Mapa de comprobantes del ERP por clave compuesta: TIPO-SERIE-NUMERO-RUC
    const mapErpByKey = new Map<string, any[]>();

    for (const c of erpComprobantes) {
      const cAny = c as any;
      const ruc = tipo === 'COMPRAS' ? (cAny.proveedorRuc || '') : (rucEmpresa || cAny.clienteRuc || '');
      const key = `${c.tipoComprobante}-${c.serie}-${c.numero}-${ruc}`;
      const car = cAny.car || generarCarOficial(ruc, c.tipoComprobante, c.serie, c.numero);

      if (!mapErpByKey.has(key)) mapErpByKey.set(key, []);
      mapErpByKey.get(key)!.push(c);

      if (!mapErpByCar.has(car)) mapErpByCar.set(car, []);
      mapErpByCar.get(car)!.push(c);
    }

    const matchedErpKeys = new Set<string>();
    const matchedErpIds = new Set<string>();

    // Procesar comprobantes de la propuesta SUNAT
    for (const p of propuesta.lineas) {
      const ruc = p.rucEmisor;
      const key = `${p.tipoComprobante}-${p.serie}-${p.numero}-${ruc}`;
      const car = p.car || generarCarOficial(ruc, p.tipoComprobante, p.serie, p.numero);

      // 1. ANULADO_EN_SUNAT
      const estadoSunatRaw = (p as any).estadoComprobante || (p as any).estado || '1';
      if (estadoSunatRaw === 'ANULADO' || estadoSunatRaw === '2') {
        countAnuladosSunat++;
        lineasConciliadas.push({
          id: `linea-${conciliacionId}-${car || key}`,
          conciliacionId,
          empresaId,
          tipo,
          claveComprobante: key,
          tipoComprobante: p.tipoComprobante,
          serie: p.serie,
          numero: p.numero,
          rucEmisor: p.rucEmisor,
          razonSocialEmisor: p.razonSocialEmisor,
          fechaEmision: p.fechaEmision,
          moneda: p.moneda,
          baseSunat: p.baseGravada,
          igvSunat: p.igv,
          totalSunat: p.total,
          estadoConciliacion: 'ANULADO_EN_SUNAT',
          diferenciaBase: 0,
          diferenciaIgv: 0,
          diferenciaTotal: 0,
          decision: 'OBSERVADA',
          motivoDecision: 'Comprobante figura como ANULADO en los padrones de SUNAT.',
          car
        });
        continue;
      }

      // Buscar coincidencias: primero por CAR, luego por clave compuesta
      let matches = mapErpByCar.get(car);
      if (!matches || matches.length === 0) {
        matches = mapErpByKey.get(key) || [];
      }

      // 2. POSIBLE_DUPLICADO en el ERP
      if (matches.length > 1) {
        countPosibleDuplicado++;
        matchedErpKeys.add(key);
        matches.forEach(m => matchedErpIds.add(m.id));

        lineasConciliadas.push({
          id: `linea-${conciliacionId}-${car || key}`,
          conciliacionId,
          empresaId,
          tipo,
          claveComprobante: key,
          tipoComprobante: p.tipoComprobante,
          serie: p.serie,
          numero: p.numero,
          rucEmisor: p.rucEmisor,
          razonSocialEmisor: p.razonSocialEmisor,
          fechaEmision: p.fechaEmision,
          moneda: p.moneda,
          baseSunat: p.baseGravada,
          igvSunat: p.igv,
          totalSunat: p.total,
          comprobanteSistemaId: matches[0].id,
          baseSistema: Number(matches[0].baseGravada),
          igvSistema: Number(matches[0].igv),
          totalSistema: Number(matches[0].total),
          estadoConciliacion: 'POSIBLE_DUPLICADO',
          diferenciaBase: 0,
          diferenciaIgv: 0,
          diferenciaTotal: 0,
          decision: 'OBSERVADA',
          motivoDecision: `Existen ${matches.length} comprobantes con la misma serie y número registrados en el sistema.`,
          car
        });
        continue;
      }

      const match = matches[0];

      if (match) {
        matchedErpKeys.add(key);
        matchedErpIds.add(match.id);

        // 3. PERIODO_DISTINTO
        const periodoMatch = match.periodoCodigo || (match.periodoId?.startsWith('per-') ? match.periodoId.slice(4) : match.fechaContable?.slice(0,7) || match.fechaEmision.slice(0,7));
        if (periodoMatch !== periodo) {
          countPeriodoDistinto++;
          lineasConciliadas.push({
            id: `linea-${conciliacionId}-${car || key}`,
            conciliacionId,
            empresaId,
            tipo,
            claveComprobante: key,
            tipoComprobante: p.tipoComprobante,
            serie: p.serie,
            numero: p.numero,
            rucEmisor: p.rucEmisor,
            razonSocialEmisor: p.razonSocialEmisor,
            fechaEmision: p.fechaEmision,
            moneda: p.moneda,
            baseSunat: p.baseGravada,
            igvSunat: p.igv,
            totalSunat: p.total,
            comprobanteSistemaId: match.id,
            baseSistema: Number(match.baseGravada),
            igvSistema: Number(match.igv),
            totalSistema: Number(match.total),
            estadoConciliacion: 'PERIODO_DISTINTO',
            diferenciaBase: 0,
            diferenciaIgv: 0,
            diferenciaTotal: 0,
            decision: 'OBSERVADA',
            motivoDecision: `El comprobante está registrado en el período ${periodoMatch} del sistema pero figura en la propuesta ${periodo} de SUNAT.`,
            car
          });
          continue;
        }

        // Manejo de Nota de Crédito (tipo 07)
        const esNotaCredito = p.tipoComprobante === '07' || match.tipoComprobante === '07';

        // Manejo de Multimoneda (USD / PEN) con precisión exacta decimal.js (Money)
        let totalSunatPen = Money.round(p.total);
        let baseSunatPen = Money.round(p.baseGravada);
        let igvSunatPen = Money.round(p.igv);

        let totalSistemaPen = Money.round(match.total || 0);
        let baseSistemaPen = Money.round(match.baseGravada || 0);
        let igvSistemaPen = Money.round(match.igv || 0);

        let esMultimoneda = false;
        let motivoMoneda = '';

        if (p.moneda === 'USD' && match.moneda === 'PEN') {
          esMultimoneda = true;
          const tc = Money.create(p.tipoCambio || match.tipoCambio || 1.0);
          totalSunatPen = Money.mul(p.total, tc);
          baseSunatPen = Money.mul(p.baseGravada, tc);
          igvSunatPen = Money.mul(p.igv, tc);
          motivoMoneda = `Conversión USD a PEN con TC SUNAT S/ ${tc.toFixed(3)}`;
        } else if (p.moneda === 'PEN' && match.moneda === 'USD') {
          esMultimoneda = true;
          const tc = Money.create(match.tipoCambio || p.tipoCambio || 1.0);
          totalSistemaPen = Money.mul(totalSistemaPen, tc);
          baseSistemaPen = Money.mul(baseSistemaPen, tc);
          igvSistemaPen = Money.mul(igvSistemaPen, tc);
          motivoMoneda = `Conversión Sistema USD a PEN con TC S/ ${tc.toFixed(3)}`;
        }

        // Si es nota de crédito con signos invertidos, normalizar comparación
        if (esNotaCredito) {
          if (totalSistemaPen.isNegative() && totalSunatPen.isPositive()) totalSunatPen = totalSunatPen.negated();
          if (baseSistemaPen.isNegative() && baseSunatPen.isPositive()) baseSunatPen = baseSunatPen.negated();
          if (igvSistemaPen.isNegative() && igvSunatPen.isPositive()) igvSunatPen = igvSunatPen.negated();
        }

        const difTotal = Money.sub(totalSistemaPen, totalSunatPen).abs();
        const difBase = Money.sub(baseSistemaPen, baseSunatPen).abs();
        const difIgv = Money.sub(igvSistemaPen, igvSunatPen).abs();

        // 4. DIFERENCIA_OTROS_CAMPOS (importe cuadra pero fecha/razon social/moneda difiere)
        const camposDiff: string[] = [];
        if (match.fechaEmision && p.fechaEmision && normalizarFechaConciliacion(match.fechaEmision) !== normalizarFechaConciliacion(p.fechaEmision)) {
          camposDiff.push('FECHA_EMISION');
        }
        if (match.moneda && p.moneda && match.moneda !== p.moneda) {
          camposDiff.push('MONEDA');
        }
        if (match.tipoComprobante && p.tipoComprobante && match.tipoComprobante !== p.tipoComprobante) {
          camposDiff.push('TIPO_COMPROBANTE');
        }

        const cuadraImporte =
          difTotal.lessThanOrEqualTo(Money.create(tolTotal)) &&
          difBase.lessThanOrEqualTo(Money.create(tolBase)) &&
          difIgv.lessThanOrEqualTo(Money.create(tolIgv));

        if (cuadraImporte && camposDiff.length > 0) {
          countDiferenciaOtrosCampos++;
          lineasConciliadas.push({
            id: `linea-${conciliacionId}-${car || key}`,
            conciliacionId,
            empresaId,
            tipo,
            claveComprobante: key,
            tipoComprobante: p.tipoComprobante,
            serie: p.serie,
            numero: p.numero,
            rucEmisor: p.rucEmisor,
            razonSocialEmisor: p.razonSocialEmisor,
            fechaEmision: p.fechaEmision,
            moneda: p.moneda,
            tipoCambio: p.tipoCambio,
            baseSunat: p.baseGravada,
            igvSunat: p.igv,
            totalSunat: p.total,
            comprobanteSistemaId: match.id,
            baseSistema: Money.toNumber(match.baseGravada || 0),
            igvSistema: Money.toNumber(match.igv || 0),
            totalSistema: Money.toNumber(match.total || 0),
            estadoConciliacion: 'DIFERENCIA_OTROS_CAMPOS',
            diferenciaBase: 0,
            diferenciaIgv: 0,
            diferenciaTotal: 0,
            camposConDiferencia: camposDiff,
            decision: 'PENDIENTE',
            motivoDecision: `Importe conforme pero existen diferencias en: ${camposDiff.join(', ')}`,
            car,
            esNotaCredito
          });
        } else if (cuadraImporte) {
          // 5. COINCIDE
          countCoinciden++;
          lineasConciliadas.push({
            id: `linea-${conciliacionId}-${car || key}`,
            conciliacionId,
            empresaId,
            tipo,
            claveComprobante: key,
            tipoComprobante: p.tipoComprobante,
            serie: p.serie,
            numero: p.numero,
            rucEmisor: p.rucEmisor,
            razonSocialEmisor: p.razonSocialEmisor,
            fechaEmision: p.fechaEmision,
            moneda: p.moneda,
            tipoCambio: p.tipoCambio,
            baseSunat: p.baseGravada,
            igvSunat: p.igv,
            totalSunat: p.total,
            comprobanteSistemaId: match.id,
            baseSistema: Money.toNumber(match.baseGravada || 0),
            igvSistema: Money.toNumber(match.igv || 0),
            totalSistema: Money.toNumber(match.total || 0),
            estadoConciliacion: 'COINCIDE',
            diferenciaBase: 0,
            diferenciaIgv: 0,
            diferenciaTotal: 0,
            decision: 'ACEPTADA',
            car,
            tieneDetraccion: p.tieneDetraccion,
            codigoDetraccion: p.codigoDetraccion,
            esNotaCredito
          });
        } else {
          // 6. DIFERENCIA_IMPORTE
          countDiferencias++;
          const difBaseFirmada = Money.toNumber(Money.sub(match.baseGravada || 0, p.baseGravada));
          const difIgvFirmada = Money.toNumber(Money.sub(match.igv || 0, p.igv));
          const difTotalFirmada = Money.toNumber(Money.sub(match.total || 0, p.total));

          lineasConciliadas.push({
            id: `linea-${conciliacionId}-${car || key}`,
            conciliacionId,
            empresaId,
            tipo,
            claveComprobante: key,
            tipoComprobante: p.tipoComprobante,
            serie: p.serie,
            numero: p.numero,
            rucEmisor: p.rucEmisor,
            razonSocialEmisor: p.razonSocialEmisor,
            fechaEmision: p.fechaEmision,
            moneda: p.moneda,
            tipoCambio: p.tipoCambio,
            baseSunat: p.baseGravada,
            igvSunat: p.igv,
            totalSunat: p.total,
            comprobanteSistemaId: match.id,
            baseSistema: Money.toNumber(match.baseGravada || 0),
            igvSistema: Money.toNumber(match.igv || 0),
            totalSistema: Money.toNumber(match.total || 0),
            estadoConciliacion: 'DIFERENCIA_IMPORTE',
            diferenciaBase: difBaseFirmada,
            diferenciaIgv: difIgvFirmada,
            diferenciaTotal: difTotalFirmada,
            decision: 'PENDIENTE',
            motivoDecision: esMultimoneda ? `${motivoMoneda}. Dif Total: S/ ${Money.format(difTotalFirmada)}` : undefined,
            car,
            tieneDetraccion: p.tieneDetraccion,
            codigoDetraccion: p.codigoDetraccion,
            esNotaCredito
          });
        }
      } else {
        // 7. SOLO_EN_SUNAT
        countSoloSunat++;
        lineasConciliadas.push({
          id: `linea-${conciliacionId}-${car || key}`,
          conciliacionId,
          empresaId,
          tipo,
          claveComprobante: key,
          tipoComprobante: p.tipoComprobante,
          serie: p.serie,
          numero: p.numero,
          rucEmisor: p.rucEmisor,
          razonSocialEmisor: p.razonSocialEmisor,
          fechaEmision: p.fechaEmision,
          moneda: p.moneda,
          tipoCambio: p.tipoCambio,
          baseSunat: p.baseGravada,
          igvSunat: p.igv,
          totalSunat: p.total,
          clasificacionBienes: p.clasificacion?.trim() || undefined,
          estadoConciliacion: 'SOLO_EN_SUNAT',
          diferenciaBase: Money.toNumber(Money.round(p.baseGravada).negated()),
          diferenciaIgv: Money.toNumber(Money.round(p.igv).negated()),
          diferenciaTotal: Money.toNumber(Money.round(p.total).negated()),
          decision: 'PENDIENTE',
          car,
          tieneDetraccion: p.tieneDetraccion,
          codigoDetraccion: p.codigoDetraccion,
          esNotaCredito: p.tipoComprobante === '07'
        });
      }
    }

    // 8. SOLO_EN_SISTEMA
    for (const [key, comps] of mapErpByKey.entries()) {
      for (const c of comps) {
        if (!matchedErpIds.has(c.id)) {
          if ((c.periodoCodigo || c.periodoId?.replace('per-','')) === periodo) {
            countSoloSistema++;
            const ruc = tipo === 'COMPRAS' ? c.proveedorRuc : rucEmpresa || c.clienteRuc;
            const nombre = tipo === 'COMPRAS' ? c.proveedorNombre : c.clienteNombre;
            const car = c.car || generarCarOficial(ruc || '', c.tipoComprobante, c.serie, c.numero);

            lineasConciliadas.push({
              id: `linea-${conciliacionId}-erp-${c.id}`,
              conciliacionId,
              empresaId,
              tipo,
              claveComprobante: key,
              tipoComprobante: c.tipoComprobante,
              serie: c.serie,
              numero: c.numero,
              rucEmisor: ruc || '',
              razonSocialEmisor: nombre || '',
              fechaEmision: c.fechaEmision,
              moneda: c.moneda || 'PEN',
              tipoCambio: c.tipoCambio,
              baseSunat: 0,
              igvSunat: 0,
              totalSunat: 0,
              comprobanteSistemaId: c.id,
              baseSistema: Money.toNumber(c.baseGravada || 0),
              igvSistema: Money.toNumber(c.igv || 0),
              totalSistema: Money.toNumber(c.total || 0),
              estadoConciliacion: 'SOLO_EN_SISTEMA',
              diferenciaBase: Money.toNumber(c.baseGravada || 0),
              diferenciaIgv: Money.toNumber(c.igv || 0),
              diferenciaTotal: Money.toNumber(c.total || 0),
              decision: 'PENDIENTE',
              car,
              esNotaCredito: c.tipoComprobante === '07'
            });
          }
        }
      }
    }

    const resultado: SireConciliacionResumenModel = {
      id: conciliacionId,
      empresaId,
      tipo,
      periodo,
      fechaConciliacion: new Date().toISOString(),
      totalCoinciden: countCoinciden,
      totalSoloSistema: countSoloSistema,
      totalSoloSunat: countSoloSunat,
      totalDiferencias: countDiferencias,
      totalAnuladosSunat: countAnuladosSunat,
      totalPeriodoDistinto: countPeriodoDistinto,
      totalDiferenciaOtrosCampos: countDiferenciaOtrosCampos,
      totalPosibleDuplicado: countPosibleDuplicado,
      lineas: lineasConciliadas
    };

    if(db.isPostgresConnected())await guardarConciliacionSire(resultado,propuesta.id);
    const idx=CONCILIACIONES_SIRE_MEMORIA.findIndex(c=>c.empresaId===empresaId&&c.tipo===tipo&&c.periodo===periodo);
    if(idx>=0)CONCILIACIONES_SIRE_MEMORIA[idx]=resultado;else CONCILIACIONES_SIRE_MEMORIA.push(resultado);

    return resultado;
  },

  /**
   * Genera un Asiento de Ajuste Contable guiado para resolver diferencias de importe
   * (redondeo, tipo de cambio o ajuste de gestión) cuadrando la contabilidad.
   */
  async generarAsientoAjusteDiferencia(
    empresaId: string,
    lineaId: string,
    userId: string,
    cuentaAjustePersonalizada?: string,
    conexion?:PoolClient
  ): Promise<{ success: boolean; asientoId: string; mensaje: string; advertencia?: string }> {
    if(db.isPostgresConnected()&&!conexion)return db.withTenantAndEmpresa(userId,empresaId,async c=>{
      await c.query('SELECT id FROM sire_conciliacion_lineas WHERE empresa_id=$1 AND id::text=$2 FOR UPDATE',[empresaId,lineaId]);
      return this.generarAsientoAjusteDiferencia(empresaId,lineaId,userId,cuentaAjustePersonalizada,c);
    },{reutilizarConsultas:true});
    const conc = await cargarConciliacionAccion(empresaId,lineaId);
    if (!conc) throw new Error('LINEA_NO_ENCONTRADA: La línea de conciliación no existe.');

    const linea = conc.lineas.find(l => l.id === lineaId)!;
    if(linea.asientoAjusteId)throw new Error('AJUSTE_YA_GENERADO');
    if (linea.estadoConciliacion !== 'DIFERENCIA_IMPORTE' && linea.diferenciaTotal === 0) {
      throw new Error('LINEA_SIN_DIFERENCIA: La línea no presenta diferencias de importe para generar asiento de ajuste.');
    }

    const difTotal = Money.toNumber(Money.round(linea.diferenciaTotal).abs());
    const difBase = Money.toNumber(Money.round(linea.diferenciaBase).abs());
    const difIgv = Money.toNumber(Money.round(linea.diferenciaIgv).abs());

    // Determinar cuentas de ajuste desde parametroRepository (cero hardcoding)
    const fechaRef = `${conc.periodo}-15`;
    const ctaGastoParam = String(await parametroRepository.obtenerValorNumerico('SIRE_CUENTA_AJUSTE_GASTO', 6591, fechaRef));
    const ctaIngresoParam = String(await parametroRepository.obtenerValorNumerico('SIRE_CUENTA_AJUSTE_INGRESO', 7591, fechaRef));
    const ctaProveedorParam = String(await parametroRepository.obtenerValorNumerico('SIRE_CUENTA_AJUSTE_PROVEEDOR', 4212, fechaRef));
    const ctaClienteParam = String(await parametroRepository.obtenerValorNumerico('SIRE_CUENTA_AJUSTE_CLIENTE', 1212, fechaRef));

    // Si ERP > SUNAT (diferencia positiva): gasto por ajuste
    // Si SUNAT > ERP (diferencia negativa): ingreso por ajuste
    const esGasto = linea.diferenciaTotal > 0;
    const ctaGestion = cuentaAjustePersonalizada || (esGasto ? ctaGastoParam : ctaIngresoParam);
    const ctaTerceros = linea.tipo === 'COMPRAS' ? ctaProveedorParam : ctaClienteParam;

    const fechaAsiento = `${conc.periodo}-28`;

    const detalles = esGasto
      ? [
          { linea: 1, cuentaId: ctaGestion, cuentaCodigo: ctaGestion, debe: difTotal, haber: 0 },
          { linea: 2, cuentaId: ctaTerceros, cuentaCodigo: ctaTerceros, debe: 0, haber: difTotal }
        ]
      : [
          { linea: 1, cuentaId: ctaTerceros, cuentaCodigo: ctaTerceros, debe: difTotal, haber: 0 },
          { linea: 2, cuentaId: ctaGestion, cuentaCodigo: ctaGestion, debe: 0, haber: difTotal }
        ];

    const borrador = await asientoService.crearBorrador(empresaId, {
      periodoId: db.isPostgresConnected()?conc.periodo:`per-${conc.periodo}`,
      subdiarioId: db.isPostgresConnected()?'05':'sub-01',
      origen: db.isPostgresConnected()?'AJUSTE':undefined,
      fecha: fechaAsiento,
      glosa: `Ajuste provisional SIRE ${linea.tipo} ${linea.serie}-${linea.numero} (Dif: S/ ${Money.format(difTotal)}) - Requiere revisión del contador`,
      detalles
    }, userId);

    const asientoContab = db.isPostgresConnected()?borrador:await asientoService.contabilizar(borrador.id, empresaId, userId);

    linea.asientoAjusteId = asientoContab.id;
    linea.decision = db.isPostgresConnected()?'PENDIENTE':'ACEPTADA';
    linea.motivoDecision = `Propuesta de ajuste para revisión ${asientoContab.numero || asientoContab.id} (Requiere revisión del contador; no definitivo tributariamente).`;
    linea.usuarioDecisionId = userId;
    linea.fechaDecision = new Date().toISOString();

    if(db.isPostgresConnected())await guardarDecisionSire(empresaId,linea,conc.tipo);
    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_conciliacion_lineas',
      registroId: linea.id,
      accion: 'ASIENTO_AJUSTE_SIRE',
      datosNuevos: { 
        asientoId: asientoContab.id, 
        difTotal, 
        difBase, 
        difIgv,
        advertencia: 'Requiere revisión del contador - No constituye tratamiento tributario definitivo' 
      }
    });

    return {
      success: true,
      asientoId: asientoContab.id,
      mensaje: db.isPostgresConnected()?`Propuesta de ajuste guardada (${asientoContab.id}). Revise las cuentas y apruebe el asiento antes de contabilizar.`:`Asiento de ajuste generado (${asientoContab.id}). Requiere revisión.`,
      advertencia: 'Requiere revisión del contador: ajuste preliminar de redondeo/gestión pendiente de validación de deducibilidad tributaria.'
    };
  },

  /**
   * Acepta una línea individual de propuesta SOLO_EN_SUNAT aplicando el motor de reglas
   */
  async aceptarPropuestaLinea(
    empresaId: string,
    lineaId: string,
    userId: string,
    opciones?: { forzarSinRegla?: boolean; reglaPersonalizada?: Partial<ReglaProveedorSire> },
    conexion?:PoolClient
  ):Promise<{success:boolean;mensaje:string;comprobanteGeneradoId?:string}> {
    if(db.isPostgresConnected()&&!conexion)return db.withTenantAndEmpresa(userId,empresaId,async c=>{
      const fila=await c.query('SELECT id FROM sire_conciliacion_lineas WHERE empresa_id=$1 AND id::text=$2 FOR UPDATE',[empresaId,lineaId]);if(!fila.rowCount)throw new Error('LINEA_NO_ENCONTRADA');
      return this.aceptarPropuestaLinea(empresaId,lineaId,userId,opciones,c);
    },{reutilizarConsultas:true});
    const conciliacion = await cargarConciliacionAccion(empresaId,lineaId);
    if (!conciliacion) throw new Error('LINEA_NO_ENCONTRADA: La línea de conciliación no existe.');

    const cerrado = await periodoService.estaCerrado(empresaId, db.isPostgresConnected()?conciliacion.periodo:`per-${conciliacion.periodo}`);
    if (cerrado) {
      throw new Error('PERIODO_CERRADO: No se puede registrar comprobantes de la propuesta en un período cerrado.');
    }

    const linea = conciliacion.lineas.find(l => l.id === lineaId)!;
    if (linea.decision === 'ACEPTADA') {
      throw new Error('CONCURRENCIA_SIRE: Esta propuesta SIRE ya fue aceptada previamente.');
    }
    if ((linea as any).procesando) {
      throw new Error('CONCURRENCIA_SIRE: Esta propuesta SIRE se encuentra en proceso de incorporación concurrente.');
    }

    (linea as any).procesando = true;

    try {
      if(db.isPostgresConnected()&&['07','08'].includes(linea.tipoComprobante))throw new Error('NOTA_REQUIERE_ORIGINAL: Registre la nota vinculada al comprobante original.');
      if (linea.estadoConciliacion === 'SOLO_EN_SUNAT') {
        if (linea.tipo === 'COMPRAS') {
          const regla = opciones?.reglaPersonalizada || (db.isPostgresConnected()?await leerReglaProveedorPersistente(empresaId,linea.rucEmisor):this.obtenerReglaProveedor(empresaId,linea.rucEmisor));

          const destinoCompra = regla?.destinoCompra || 'DESTINO_1';
          const cuentaGasto = regla?.cuentaGasto || '6011';
          const centroCostoId = regla?.centroCostoId || null;

          const proveedorId = db.isPostgresConnected()?(await anexoService.actualizarOInsertar(empresaId,{tipoDocumento:'6',numeroDocumento:linea.rucEmisor,razonSocial:linea.razonSocialEmisor||linea.rucEmisor,tipoEntidad:'PROVEEDOR'})).id:`prv-${linea.rucEmisor}`;
          const nuevo = await compraService.registrar(empresaId, {
            periodoId: db.isPostgresConnected()?conciliacion.periodo:`per-${conciliacion.periodo}`,
            fechaEmision: normalizarFechaConciliacion(linea.fechaEmision),
            fechaContable: normalizarFechaConciliacion(linea.fechaEmision),
            tipoCambio:linea.tipoCambio||1,
            tipoComprobante: linea.tipoComprobante,
            serie: linea.serie,
            numero: linea.numero,
            proveedorId,
            formaPago: regla?.formaPagoDefault||'CREDITO',
            cuentaCompra:cuentaGasto,
            centroCostoId:centroCostoId||undefined,
            moneda: linea.moneda as any || 'PEN',
            clasificacionBienes: linea.clasificacionBienes,
            tipoAdquisicion: destinoCompra === 'DESTINO_3' ? '3' : (destinoCompra === 'DESTINO_2' ? '2' : (destinoCompra === 'DESTINO_4' ? '4' : '1')),
            baseGravada: linea.baseSunat,
            igv: linea.igvSunat,
            total: linea.totalSunat,
            tieneDetraccion: linea.tieneDetraccion || false,
            codigoBienDetraccion: linea.codigoDetraccion,
            glosa: `Aceptado SIRE RCE CAR ${linea.car || ''} [${destinoCompra}] [Cta: ${cuentaGasto}]`
          } as any, userId);



          linea.decision = 'ACEPTADA';
          linea.comprobanteGeneradoId = nuevo.id;
          linea.usuarioDecisionId = userId;
          linea.fechaDecision = new Date().toISOString();
          linea.destinoCompra = destinoCompra;
          linea.cuentaGasto = cuentaGasto;
          linea.centroCostoId = centroCostoId || undefined;
        } else {
          const propuesta=await sireService.obtenerPropuesta(empresaId,'VENTAS',conciliacion.periodo);const fuente=propuesta?.lineas.find(p=>p.serie===linea.serie&&p.numero===linea.numero);const documentoCliente=fuente?.rucReceptor;
          if(db.isPostgresConnected()&&!documentoCliente)throw new Error('CLIENTE_PROPUESTA_NO_IDENTIFICADO');
          const clienteId = db.isPostgresConnected()?(await anexoService.actualizarOInsertar(empresaId,{tipoDocumento:documentoCliente!.length===8?'1':'6',numeroDocumento:documentoCliente!,razonSocial:fuente?.razonSocialReceptor||documentoCliente!,tipoEntidad:'CLIENTE'})).id:`cli-${linea.rucEmisor}`;
          const nuevo = await ventaService.registrar(empresaId, {
            periodoId: db.isPostgresConnected()?conciliacion.periodo:`per-${conciliacion.periodo}`,
            fechaEmision: normalizarFechaConciliacion(linea.fechaEmision),
            fechaContable: normalizarFechaConciliacion(linea.fechaEmision),
            tipoCambio:linea.tipoCambio||1,
            tipoComprobante: linea.tipoComprobante,
            serie: linea.serie,
            numero: linea.numero,
            clienteId,
            formaPago:'CREDITO',
            moneda: linea.moneda as any || 'PEN',
            baseGravada: linea.baseSunat,
            igv: linea.igvSunat,
            total: linea.totalSunat,
            glosa: `Aceptado SIRE RVIE CAR ${linea.car || ''}`
          }, userId);



          linea.decision = 'ACEPTADA';
          linea.comprobanteGeneradoId = nuevo.id;
          linea.usuarioDecisionId = userId;
          linea.fechaDecision = new Date().toISOString();
        }
      } else {
        linea.decision = 'ACEPTADA';
        linea.usuarioDecisionId = userId;
        linea.fechaDecision = new Date().toISOString();
      }
    } finally {
      delete (linea as any).procesando;
    }

    if(db.isPostgresConnected())await guardarDecisionSire(empresaId,linea,conciliacion.tipo);
    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_conciliacion_lineas',
      registroId: linea.id,
      accion: 'ACEPTAR_PROPUESTA_LINEA',
      datosNuevos: {
        clave: linea.claveComprobante,
        comprobanteGeneradoId: linea.comprobanteGeneradoId,
        destinoCompra: linea.destinoCompra
      }
    });

    return {
      success: true,
      mensaje: `Comprobante ${linea.serie}-${linea.numero} incorporado y contabilizado exitosamente.`,
      comprobanteGeneradoId: linea.comprobanteGeneradoId
    };
  },

  async aceptarPropuestasMasivo(empresaId: string, periodo: string, userId: string) {
    const conc = db.isPostgresConnected()?await this.conciliarPeriodo(empresaId,'COMPRAS',periodo):CONCILIACIONES_SIRE_MEMORIA.find(c=>c.empresaId===empresaId&&c.periodo===periodo&&c.tipo==='COMPRAS');
    if (!conc) throw new Error('CONCILIACION_NO_ENCONTRADA: Ejecute primero la conciliación del período.');

    const lineasSoloSunat = conc.lineas.filter(
      l => l.estadoConciliacion === 'SOLO_EN_SUNAT' && l.decision !== 'ACEPTADA'
    );

    let aceptadas = 0;
    let enColaRevision = 0;
    const detalles: Array<{ id: string; ruc: string; comprobante: string; estado: string; motivo?: string }> = [];

    for (const l of lineasSoloSunat) {
      const regla = db.isPostgresConnected()?await leerReglaProveedorPersistente(empresaId,l.rucEmisor):this.obtenerReglaProveedor(empresaId, l.rucEmisor);
      if (regla && regla.aprobacionAutomatica) {
        try {
          await this.aceptarPropuestaLinea(empresaId, l.id, userId);
          aceptadas++;
          detalles.push({ id: l.id, ruc: l.rucEmisor, comprobante: `${l.serie}-${l.numero}`, estado: 'ACEPTADA' });
        } catch (e: any) {
          enColaRevision++;
          detalles.push({ id: l.id, ruc: l.rucEmisor, comprobante: `${l.serie}-${l.numero}`, estado: 'ERROR', motivo: sanitizarMensaje(e) });
        }
      } else {
        l.decision = 'COLA_REVISION';
        if(db.isPostgresConnected())await guardarDecisionSire(empresaId,l,conc.tipo);
        l.motivoDecision = 'En cola de revisión: Proveedor sin regla de contabilización (Destino 1-4 y cuenta contable).';
        enColaRevision++;
        detalles.push({
          id: l.id,
          ruc: l.rucEmisor,
          comprobante: `${l.serie}-${l.numero}`,
          estado: 'COLA_REVISION',
          motivo: 'Proveedor sin regla'
        });
      }
    }

    return {
      totalEvaluadas: lineasSoloSunat.length,
      aceptadas,
      enColaRevision,
      detalles
    };
  },

  async revertirAceptacionPropuesta(empresaId: string, lineaId: string, motivo: string, userId: string,conexion?:PoolClient):Promise<{success:boolean;mensaje:string;extornoId:string}> {
    if(db.isPostgresConnected()&&!conexion)return db.withTenantAndEmpresa(userId,empresaId,async c=>{
      await c.query('SELECT id FROM sire_conciliacion_lineas WHERE empresa_id=$1 AND id::text=$2 FOR UPDATE',[empresaId,lineaId]);
      return this.revertirAceptacionPropuesta(empresaId,lineaId,motivo,userId,c);
    },{reutilizarConsultas:true});
    const conc = await cargarConciliacionAccion(empresaId,lineaId);
    if (!conc) throw new Error('LINEA_NO_ENCONTRADA: La línea no existe.');

    const linea = conc.lineas.find(l => l.id === lineaId)!;
    if (linea.decision !== 'ACEPTADA' || !linea.comprobanteGeneradoId) {
      throw new Error('NO_REVERSIBLE: La línea no se encuentra en estado ACEPTADA o no generó comprobante.');
    }

    let extornoId='';
    if(db.isPostgresConnected()){
      const servicio=conc.tipo==='COMPRAS'?compraService:ventaService;
      const documento=await servicio.obtenerPorId(empresaId,linea.comprobanteGeneradoId);
      if(!documento)throw new Error('COMPROBANTE_NO_ENCONTRADO');
      await servicio.anular(empresaId,documento.id,'Reversión de propuesta SIRE: '+motivo,userId);
      if(documento.asientoId)extornoId=(await db.query('SELECT asiento_extorno_id FROM asientos WHERE empresa_id=$1 AND id=$2',[empresaId,documento.asientoId])).rows[0]?.asiento_extorno_id||'';
    }else{
      const compra=COMPRAS_MEMORIA.find(c=>c.empresaId===empresaId&&c.id===linea.comprobanteGeneradoId);
      if(compra?.asientoId){const ext=await asientoService.anular(compra.asientoId,'Reversión SIRE: '+motivo,userId,empresaId);extornoId=(ext as any).extornoId||'';compra.estado='ANULADO';}
    }

    linea.decision = 'PENDIENTE';
    linea.asientoExtornoId = extornoId;
    linea.motivoDecision = `Revertido por extorno: ${motivo}`;

    if(db.isPostgresConnected())await guardarDecisionSire(empresaId,linea,conc.tipo);
    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_conciliacion_lineas',
      registroId: linea.id,
      accion: 'REVERTIR_ACEPTACION_SIRE',
      datosNuevos: { lineaId, extornoId, motivo }
    });

    return {
      success: true,
      mensaje: `Aceptación SIRE revertida exitosamente mediante asiento de extorno ${extornoId}`,
      extornoId
    };
  },

  async procesarLote(
    empresaId: string,
    accion: 'ACEPTAR' | 'OBSERVAR' | 'IGNORAR',
    lineasIds: string[],
    motivo: string | undefined,
    userId: string
  ): Promise<{ procesados: number; fallidos: number; detalles: any[] }> {
    let procesados = 0;
    let fallidos = 0;
    const detalles: any[] = [];

    for (const id of lineasIds) {
      try {
        if (accion === 'ACEPTAR') {
          const res = await this.aceptarPropuestaLinea(empresaId, id, userId);
          procesados++;
          detalles.push({ id, success: true, resultado: res });
        } else {
          const conc = await cargarConciliacionAccion(empresaId,id);
          const linea = conc?.lineas.find(l => l.id === id);
          if (linea) {
            linea.decision = accion === 'OBSERVAR' ? 'OBSERVADA' : 'IGNORADA';
            linea.motivoDecision = motivo || `Marcado como ${accion} en lote`;
            linea.usuarioDecisionId=userId;
            if(db.isPostgresConnected())await guardarDecisionSire(empresaId,linea,conc!.tipo);
          }
          if(!linea)throw new Error('LINEA_NO_ENCONTRADA');
          procesados++;
          detalles.push({ id, success: true, decision: linea.decision });
        }
      } catch (err: any) {
        fallidos++;
        detalles.push({ id, success: false, error: sanitizarMensaje(err) });
      }
    }

    return { procesados, fallidos, detalles };
  },

  async aceptarPropuestaSireOficial(empresaId: string, tipo: 'COMPRAS' | 'VENTAS', periodo: string, _userId: string) {
    const propuesta = await sireService.obtenerPropuesta(empresaId, tipo, periodo);
    if (!propuesta) throw new Error('PROPUESTA_NO_ENCONTRADA: No existe propuesta descargada.');
    if (propuesta.esSimulado) {
      throw new Error('OPERACION_SIMULADA_BLOQUEADA: No se puede aceptar formalmente ni marcar como enviada ante SUNAT una propuesta en modo [SIMULADO]. Configure credenciales SOL reales.');
    }

    throw new Error('ACEPTACION_SUNAT_NO_DISPONIBLE: Confirme la propuesta en el portal de SUNAT para obtener la constancia oficial.');
  },

  async reemplazarPropuestaSireOficial(
    empresaId: string,
    tipo: 'COMPRAS' | 'VENTAS',
    periodo: string,
    comprobantesReemplazo: any[],
    userId: string
  ) {
    const propuesta = await sireService.obtenerPropuesta(empresaId, tipo, periodo);
    if (propuesta?.esSimulado) {
      throw new Error('OPERACION_SIMULADA_BLOQUEADA: No se puede exportar ni descargar para SOL un archivo de reemplazo basado en una propuesta en modo [SIMULADO]. Configure credenciales SOL reales.');
    }

    const empresa = await empresaRepository.obtenerPorId(empresaId);
    if (!empresa) throw new Error('EMPRESA_NO_ENCONTRADA');
    const ruc = empresa.ruc;
    const archivoGen = tipo === 'COMPRAS'
      ? sireLayoutService.generarReemplazoRce(ruc, periodo, comprobantesReemplazo)
      : sireLayoutService.generarReemplazoRvie(ruc, periodo, comprobantesReemplazo);

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_propuestas',
      registroId: `reemp-${periodo}`,
      accion: 'PREPARAR_ARCHIVO_REEMPLAZO_SIRE',
      datosNuevos: {
        tipo,
        periodo,
        totalComprobantes: comprobantesReemplazo.length,
        nombreArchivo: archivoGen.nombreArchivoTxt,
        hashSha256: archivoGen.hashSha256,
        estadoApiSunat: 'PENDIENTE_VERIFICAR_SUNAT'
      }
    });

    return {
      success: true,
      mensaje: `Reemplazo de propuesta ${tipo} ${periodo} generado con ${comprobantesReemplazo.length} comprobante(s).`,
      archivoGenerado: archivoGen.nombreArchivoTxt,
      contenidoTxt: archivoGen.contenidoTxt,
      hashSha256: archivoGen.hashSha256,
      estadoApiSunat: 'PENDIENTE_VERIFICAR_SUNAT'
    };
  },

  async registrarAjustePosterior(
    empresaId: string,
    periodoAjuste: string,
    periodoAfectado: string,
    ajusteData: any,
    userId: string
  ) {
    const idAjuste = `ajuste-${Date.now()}`;
    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_ajustes_posteriores',
      registroId: idAjuste,
      accion: 'REGISTRAR_AJUSTE_POSTERIOR',
      datosNuevos: { periodoAjuste, periodoAfectado, ajusteData, estadoApiSunat: 'PENDIENTE_VERIFICAR_SUNAT' }
    });

    return {
      success: true,
      idAjuste,
      periodoAjuste,
      periodoAfectado,
      estadoApiSunat: 'PENDIENTE_VERIFICAR_SUNAT'
    };
  }
};
