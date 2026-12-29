import { centroPorGasto, resolverCentroDelAsiento } from './centroCostoGasto';
import { completarDestino, organizarBorrador } from './destinoPendiente';
import { db, establecerContextoEmpresa } from '../config/database';
import type { PoolClient } from 'pg';
import { Money } from '../utils/decimal';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { empresaRepository } from '../repositories/empresaRepository';
import { buscarCuentaPCGE } from '../../src/data/pcgeAccounts';
import { subdiarioService } from './subdiarioService';
import { filtrarDetalleAuditoria } from '../utils/seguridadDatos';

export interface DetalleInput {
  linea: number;
  cuentaId: string;
  cuentaCodigo?: string | null;
  cuentaNombre?: string | null;
  anexoId?: string | null;
  anexoTipoDoc?: string | null;
  anexoNumero?: string | null;
  anexoNumDoc?: string | null;
  anexoNombre?: string | null;
  debe: number;
  haber: number;
  debeMe?: number;
  haberMe?: number;
  centroCostoId?: string | null;
  centroCostoCodigo?: string | null;
  unidadOperacion?: string | null;
  docTipo?: string | null;
  docSerie?: string | null;
  docNumero?: string | null;
  fechaEmision?: string | null;
  fechaVencimiento?: string | null;
  glosaLinea?: string | null;
  correlativoPle?: string | null;
}

export interface AsientoInput {
  id?: string;
  idempotencyKey?: string | null;
  periodoId: string;
  subdiarioId: string;
  fecha: string;
  glosa: string;
  moneda?: 'PEN' | 'USD';
  tipoCambio?: number;
  origen?: string;
  origenId?: string | null;
  version?: number;
  cuo?: string | null;
  fechaDocumento?: string | null;
  codigoLibro?: string | null;
  estadoOperacion?: '1' | '8' | '9' | string | null;
  validarNormativa?: boolean;
  contabilizarDirecto?: boolean;
  prohibirAutoCreacionCuentas?: boolean;
  detalles: DetalleInput[];
}

export interface AsientoFiltros {
  periodoId?: string;
  subdiarioId?: string;
  estado?: 'BORRADOR' | 'CONTABILIZADO' | 'ANULADO';
  fechaDesde?: string;
  fechaHasta?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export type AsientoDetalleModel = DetalleInput & {
  id?: string;
  asientoId?: string;
  cuentaCodigo?: string;
  cuentaNombre?: string;
};

export type AsientoContableModel = AsientoInput & {
  id: string;
  empresaId: string;
  subdiarioId: string;
  numero: string;
  fecha: string;
  glosa: string;
  totalDebe: number;
  totalHaber: number;
  estado: 'BORRADOR' | 'CONTABILIZADO' | 'ANULADO';
  items: any[];
  createdAt: string;
  updatedAt?: string;
  tipoAsiento?: string;
};

// Almacén en memoria sincronizado para alta disponibilidad
export const ASIENTOS_MEMORIA: any[] = [];
const CORRELATIVOS_MEMORIA = new Map<string, number>();

function getNextCorrelativoMemoria(empresaId: string, periodoId: string, subdiarioId: string): number {
  const normSub = (subdiarioId || '01').replace(/^sub-/, '').padStart(2, '0');
  const key = `${empresaId}-${periodoId}-${normSub}`;
  let current = CORRELATIVOS_MEMORIA.get(key) || 0;

  // Escanear ASIENTOS_MEMORIA para garantizar correlativo estrictamente incremental y evitar colisiones
  const maxInMem = ASIENTOS_MEMORIA.reduce((max, a) => {
    if (a.empresaId === empresaId && a.periodoId === periodoId) {
      const aSub = (a.subdiarioId || '01').replace(/^sub-/, '').padStart(2, '0');
      if (aSub === normSub && a.numero) {
        const numPart = parseInt(a.numero.slice(-4), 10);
        if (!isNaN(numPart) && numPart > max) return numPart;
      }
    }
    return max;
  }, 0);

  if (maxInMem > current) {
    current = maxInMem;
  }

  const next = current + 1;
  CORRELATIVOS_MEMORIA.set(key, next);
  return next;
}

export const asientoService = {
  /**
   * Valida estrictamente las reglas normativas SUNAT / PCGE / PLE 5.x sobre el asiento.
   */
  validarAsientoNormativo(input: {
    subdiario?: string;
    subdiarioId?: string;
    periodo?: string;
    periodoId?: string;
    fecha?: string;
    fechaContable?: string;
    glosa?: string;
    glosaGeneral?: string;
    moneda?: string;
    tipoCambio?: number;
    detalles: Array<Partial<DetalleInput> & { cuentaCodigo?: string | null; debe: number; haber: number }>;
  }) {
    let sumDebe = Money.create(0);
    let sumHaber = Money.create(0);

    for (const d of input.detalles) {
      sumDebe = Money.add(sumDebe, d.debe);
      sumHaber = Money.add(sumHaber, d.haber);

      const cod = (d.cuentaCodigo || d.cuentaId || '').replace(/^cta-/, '');
      if (cod.length === 2 || ['10', '12', '14', '16', '20', '33', '40', '42', '50', '60', '70'].includes(cod)) {
        throw new Error(`CUENTA_NO_IMPUTABLE: La cuenta ${cod} es una cuenta de mayor (2 dígitos) y no permite apuntes directos.`);
      }

      const pcge = buscarCuentaPCGE(cod);
      if (pcge) {
        if (!pcge.permiteMovimiento) {
          throw new Error(`CUENTA_NO_IMPUTABLE: La cuenta ${cod} es de título o mayor y no admite movimientos.`);
        }
        if (pcge.requiereAnexo && !d.anexoId && !d.anexoNumero && !d.anexoNumDoc) {
          throw new Error(`ANEXO_REQUERIDO: La cuenta ${cod} exige indicar anexo (RUC/DNI del cliente, proveedor o trabajador).`);
        }
        if (pcge.requiereDocumento && (!d.docTipo || (!d.docNumero && !(d as any).docNumero))) {
          throw new Error(`DOCUMENTO_REQUERIDO: La cuenta ${cod} exige comprobante de pago de referencia (tipo y número).`);
        }
        if (pcge.requiereCentroCosto && !d.centroCostoId && !d.centroCostoCodigo && !centroPorGasto(cod)) {
          throw new Error(`CENTRO_COSTO_REQUERIDO: La cuenta ${cod} exige indicar centro de costo.`);
        }
        if (pcge.requiereVencimiento && !d.fechaVencimiento) {
          throw new Error(`VENCIMIENTO_REQUERIDO: La cuenta ${cod} exige indicar fecha de vencimiento.`);
        }
      }
    }

    if (!Money.isEqual(sumDebe, sumHaber)) {
      throw new Error(`ASIENTO_DESCUADRADO: El asiento está descuadrado (Debe S/ ${Money.format(sumDebe)} != Haber S/ ${Money.format(sumHaber)})`);
    }
    if (Money.isEqual(sumDebe, 0)) {
      throw new Error('ASIENTO_DESCUADRADO: El importe total debe ser mayor a cero.');
    }
  },

  /**
   * Crea un nuevo asiento en estado BORRADOR. Los borradores NO consumen correlativo.
   */
  async crearBorrador(empresaId: string, input: AsientoInput, userId: string, conexion?: PoolClient) {
    const id = `asiento-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const version = 1;
    const moneda = input.moneda || 'PEN';
    const tipoCambio = input.tipoCambio || 1.0;

    // Calcular totales con aritmética decimal estricta
    let sumDebe = Money.create(0);
    let sumHaber = Money.create(0);

    for (const d of input.detalles) {
      sumDebe = Money.add(sumDebe, d.debe);
      sumHaber = Money.add(sumHaber, d.haber);
    }

    // Validación preventiva de cuentas de mayor (2 dígitos)
    for (const d of input.detalles) {
      const cod = (d.cuentaCodigo || d.cuentaId || '').replace(/^cta-/, '');
      if (cod.length === 2 || ['10', '12', '14', '16', '20', '33', '40', '42', '50', '60', '70'].includes(cod)) {
        throw new Error(`CUENTA_NO_IMPUTABLE: La cuenta ${cod} es una cuenta de mayor y no permite apuntes directos.`);
      }
    }

    if (input.origen === 'AUTOMATICO' || input.origen === 'CONSOLIDACION') {
      const emp = conexion && typeof (conexion as any).query === 'function'
        ? (await conexion.query(
            `SELECT metodo_inventario as "metodoInventario" FROM empresas WHERE id = $1 LIMIT 1`,
            [empresaId]
          )).rows[0]
        : await empresaRepository.obtenerPorId(empresaId);
      if (!emp?.metodoInventario) {
        throw new Error('METODO_INVENTARIO_REQUERIDO: La empresa no tiene definido un método de inventario (PERIODICO o PERMANENTE). Debe ser configurado por un Administrador del estudio antes de generar asientos automáticos.');
      }
    }

    if (input.validarNormativa) {
      asientoService.validarAsientoNormativo(input);
    }

    // Bloque A: Si el asiento es manual o voucher libre, validar que el subdiario admita asiento manual
    if (input.origen === 'VOUCHER_LIBRE' || (input as any).validarSubdiarioManual) {
      let sub: { codigo?: string; nombre?: string; permiteAsientoManual?: boolean } | null = null;
      if (conexion && typeof (conexion as any).query === 'function') {
        const UUID_REGEX_SUB = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (UUID_REGEX_SUB.test(input.subdiarioId)) {
          const r = await conexion.query(
            `SELECT codigo, COALESCE(nombre, descripcion) as nombre, permite_asiento_manual as "permiteAsientoManual"
             FROM subdiarios WHERE empresa_id = $1 AND id = $2 LIMIT 1`,
            [empresaId, input.subdiarioId]
          );
          sub = r.rows[0] || null;
        }
        if (!sub) {
          const codNorm = String(input.subdiarioId).padStart(2, '0');
          const r = await conexion.query(
            `SELECT codigo, COALESCE(nombre, descripcion) as nombre, permite_asiento_manual as "permiteAsientoManual"
             FROM subdiarios WHERE empresa_id = $1 AND codigo = $2 LIMIT 1`,
            [empresaId, codNorm]
          );
          sub = r.rows[0] || null;
        }
      } else {
        sub = await subdiarioService.obtenerPorId(empresaId, input.subdiarioId) ||
          await subdiarioService.obtenerPorCodigo(empresaId, input.subdiarioId);
      }
      if (!sub && (db.isPostgresConnected() || conexion)) throw new Error('SUBDIARIO_NO_ENCONTRADO: Seleccione un subdiario de la empresa.');
      if (sub && !sub.permiteAsientoManual) {
        throw new Error(`SUBDIARIO_NO_PERMITE_ASIENTO_MANUAL: El subdiario ${sub.codigo} - ${sub.nombre} no admite asientos manuales libres.`);
      }
    }

    if (db.isPostgresConnected() || (conexion && typeof (conexion as any).query === 'function')) {
      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const persistir = async (client: PoolClient) => {
        // Validación preventiva de idempotencia
        if (input.idempotencyKey) {
          const idempCheck = await client.query(
            `SELECT id FROM asientos WHERE empresa_id = $1 AND (origen_id = $2 OR cuo = $2) LIMIT 1`,
            [empresaId, input.idempotencyKey]
          );
          if (idempCheck.rows.length > 0) {
            const asientoExistente = await asientoService.obtenerPorId(idempCheck.rows[0].id, client);
            if (asientoExistente) return asientoExistente;
          }
        }

        const periodoPorId = UUID_REGEX.test(input.periodoId);
        const subdiarioPorId = UUID_REGEX.test(input.subdiarioId);
        const { rows: [referencias] } = await client.query(`
          SELECT p.id AS periodo_id, p.estado, s.id AS subdiario_id
          FROM periodos p
          LEFT JOIN subdiarios s ON s.empresa_id = p.empresa_id AND ${subdiarioPorId ? 's.id = $3' : 's.codigo = $3'}
          WHERE p.empresa_id = $1 AND ${periodoPorId ? 'p.id = $2' : "(p.codigo_periodo = $2 OR p.anio || '-' || lpad(p.mes::text, 2, '0') = $2)"}
          LIMIT 1 FOR SHARE OF p`, [empresaId, String(input.periodoId || '').replace(/^per-/, ''), input.subdiarioId]);
        if (!referencias) throw new Error('PERIODO_NO_ENCONTRADO: Seleccione un período de la empresa.');
        if (['CERRADO', 'BLOQUEADO', 'BLOQUEADO_AUDITORIA'].includes(referencias.estado)) {
          throw new Error('PERIODO_CERRADO: No se puede crear asientos en un período contable cerrado.');
        }
        if (!referencias.subdiario_id) throw new Error('SUBDIARIO_NO_ENCONTRADO: Seleccione un subdiario de la empresa.');

        const resolvedUserId = UUID_REGEX.test(userId) ? userId : null;

        const origenesValidos = ['MANUAL', 'COMPRA', 'VENTA', 'COBRANZA', 'PAGO', 'HONORARIO', 'PLANILLA', 'DESTINO', 'AJUSTE', 'CIERRE', 'APERTURA', 'RECURRENTE'];
        let resolvedOrigen = (input.origen || 'MANUAL').toUpperCase();
        if (resolvedOrigen === 'HONORARIOS') resolvedOrigen = 'HONORARIO';
        if (resolvedOrigen === 'PLANILLAS') resolvedOrigen = 'PLANILLA';
        if (resolvedOrigen === 'COMPRAS') resolvedOrigen = 'COMPRA';
        if (resolvedOrigen === 'VENTAS') resolvedOrigen = 'VENTA';
        if (resolvedOrigen === 'COBRANZAS') resolvedOrigen = 'COBRANZA';
        if (resolvedOrigen === 'PAGOS') resolvedOrigen = 'PAGO';
        if (!origenesValidos.includes(resolvedOrigen)) resolvedOrigen = 'MANUAL';

        const targetAsientoId = (input.id && UUID_REGEX.test(input.id)) ? input.id : crypto.randomUUID();

        const insertRes = await client.query({ name: 'asiento_alta_v1', text: `
          INSERT INTO asientos (
            id, empresa_id, periodo_id, subdiario_id, numero, fecha, glosa,
            moneda, tipo_cambio, estado, origen, origen_id, version, created_by,
            cuo, fecha_documento, codigo_libro, estado_operacion
          ) VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8, 'BORRADOR', $9, $10, $11, $12, $13, $14, $15, $16)
          RETURNING *
        `, values: [
          targetAsientoId, empresaId, referencias.periodo_id, referencias.subdiario_id, input.fecha, input.glosa,
          moneda, tipoCambio, resolvedOrigen, input.origenId || input.idempotencyKey || null, version, resolvedUserId,
          input.cuo || null, input.fechaDocumento || null, input.codigoLibro || '050100', input.estadoOperacion || '1'
        ] });

        const asientoCreado = insertRes.rows[0];

        // Resolver las cuentas del asiento en una lectura de la empresa, sin consultas repetidas por línea.
        const {rows: cuentasExistentes}=await client.query({ name: 'asiento_cuentas_v1', text: `
          SELECT id, codigo, nombre, permite_movimiento, is_active, COALESCE(es_inactiva, false) as es_inactiva,
                 requiere_anexo, requiere_doc_ref, requiere_centro_costo, requiere_vencimiento
          FROM plan_cuentas WHERE empresa_id=$1 AND (id=ANY($2::uuid[]) OR codigo=ANY($3::text[]))
        `, values: [empresaId,input.detalles.map(d=>d.cuentaId).filter(id=>UUID_REGEX.test(id)),
          input.detalles.map(d=>(d.cuentaCodigo || d.cuentaId || '').replace(/^cta-/, '').trim())] });
        const cuentasPorId=new Map(cuentasExistentes.map(c=>[String(c.id).toLowerCase(),c]));
        const cuentasPorCodigo=new Map(cuentasExistentes.map(c=>[c.codigo,c]));
        const detallesValidados: any[][]=[];
        // Conservar todas las validaciones antes de insertar el detalle en lotes.
        const resolverCentro = resolverCentroDelAsiento(client, empresaId);
        for (const d of input.detalles) {
          let resolvedCuentaId: string;
          const rawCuenta = (d.cuentaCodigo || d.cuentaId || '').replace(/^cta-/, '').trim();
          let ctaRow: any = null;

          if (UUID_REGEX.test(d.cuentaId)) {
            ctaRow = cuentasPorId.get(d.cuentaId.toLowerCase());
          }

          if (!ctaRow && rawCuenta) {
            ctaRow = cuentasPorCodigo.get(rawCuenta);

            if (!ctaRow) {
              if (input.prohibirAutoCreacionCuentas === true) {
                throw new Error(`CUENTA_PCGE_INEXISTENTE_EN_EMPRESA: La cuenta ${rawCuenta || d.cuentaId} no existe o no está imputable/activa en el plan de cuentas.`);
              }
              const pbRes = await client.query(
                `SELECT codigo, denominacion, elemento, nivel, tipo_cuenta, es_registro,
                        clasificacion_eeff, naturaleza_saldo, signo_eeff, es_correctora
                 FROM pcge_base WHERE codigo = $1 LIMIT 1`,
                [rawCuenta]
              );
              if (pbRes.rows.length > 0) {
                const pb = pbRes.rows[0];
                const insCta = await client.query(`
                  INSERT INTO plan_cuentas (
                    empresa_id, codigo, nombre, nivel, tipo_cuenta,
                    permite_movimiento, es_registro, clasificacion_eeff,
                    naturaleza_saldo, signo_eeff, es_correctora, es_inactiva
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, false)
                  ON CONFLICT (empresa_id, codigo) DO UPDATE SET is_active = true
                  RETURNING id, codigo, nombre, permite_movimiento, is_active, false as es_inactiva,
                            requiere_anexo, requiere_doc_ref, requiere_centro_costo, requiere_vencimiento
                `, [
                  empresaId, pb.codigo, pb.denominacion, pb.nivel, pb.tipo_cuenta,
                  pb.es_registro, pb.es_registro, pb.clasificacion_eeff,
                  pb.naturaleza_saldo, pb.signo_eeff, pb.es_correctora
                ]);
                ctaRow = insCta.rows[0];
              } else if (/^\d{3,6}$/.test(rawCuenta)) {
                const el = parseInt(rawCuenta.charAt(0), 10);
                const nivel = rawCuenta.length;
                const tipo = el <= 3 ? 'ACTIVO' : (el === 4 ? 'PASIVO' : (el === 5 ? 'PATRIMONIO' : 'GASTO'));
                const esCorr = rawCuenta.startsWith('19') || rawCuenta.startsWith('29') || rawCuenta.startsWith('39');
                const nat = esCorr ? 'ACREEDORA' : (el === 7 ? 'ACREEDORA' : 'DEUDORA');
                const insCta = await client.query(`
                  INSERT INTO plan_cuentas (
                    empresa_id, codigo, nombre, nivel, tipo_cuenta,
                    permite_movimiento, es_registro, clasificacion_eeff,
                    naturaleza_saldo, signo_eeff, es_correctora, es_inactiva
                  ) VALUES ($1, $2, $3, $4, $5, true, true, 'NO_APLICA', $6, $7, $8, false)
                  ON CONFLICT (empresa_id, codigo) DO UPDATE SET is_active = true
                  RETURNING id, codigo, nombre, permite_movimiento, is_active, false as es_inactiva,
                            requiere_anexo, requiere_doc_ref, requiere_centro_costo, requiere_vencimiento
                `, [
                  empresaId, rawCuenta, `Cuenta ${rawCuenta}`, nivel, tipo,
                  nat, esCorr ? -1 : 1, esCorr
                ]);
                ctaRow = insCta.rows[0];
              }
            }
          }

          if (input.prohibirAutoCreacionCuentas === true && (!ctaRow || !ctaRow.is_active || ctaRow.es_inactiva || ctaRow.permite_movimiento === false)) {
            throw new Error(`CUENTA_PCGE_INEXISTENTE_EN_EMPRESA: La cuenta ${rawCuenta || d.cuentaId} no existe o no está imputable/activa en el plan de cuentas.`);
          }

          if (!ctaRow) {
            throw new Error(`CUENTA_NO_EXISTE: La cuenta contable "${rawCuenta || d.cuentaId}" no existe en el catálogo contable de la empresa.`);
          }

          if (!ctaRow.is_active || ctaRow.es_inactiva) {
            throw new Error(`CUENTA_INACTIVA: La cuenta contable ${ctaRow.codigo} - ${ctaRow.nombre} está inactiva y no permite nuevos registros.`);
          }

          if (ctaRow.permite_movimiento === false) {
            throw new Error(`CUENTA_NO_IMPUTABLE: La cuenta contable ${ctaRow.codigo} - ${ctaRow.nombre} es de título / acumulación y no admite movimientos directos.`);
          }

          if (ctaRow.requiere_anexo && !d.anexoId && !d.anexoNumero && !d.anexoNumDoc) {
            throw new Error(`ANEXO_REQUERIDO: La cuenta ${ctaRow.codigo} exige indicar anexo (RUC/DNI del cliente, proveedor o trabajador).`);
          }
          if (ctaRow.requiere_doc_ref && (!d.docTipo || (!d.docNumero && !(d as any).docNumero))) {
            throw new Error(`DOCUMENTO_REQUERIDO: La cuenta ${ctaRow.codigo} exige comprobante de pago de referencia (tipo y número).`);
          }
          if (ctaRow.requiere_centro_costo && !d.centroCostoId && !d.centroCostoCodigo && !centroPorGasto(ctaRow.codigo)) {
            throw new Error(`CENTRO_COSTO_REQUERIDO: La cuenta ${ctaRow.codigo} exige indicar centro de costo.`);
          }
          if (ctaRow.requiere_vencimiento && !d.fechaVencimiento) {
            throw new Error(`VENCIMIENTO_REQUERIDO: La cuenta ${ctaRow.codigo} exige indicar fecha de vencimiento.`);
          }

          resolvedCuentaId = ctaRow.id;
          cuentasPorId.set(String(ctaRow.id).toLowerCase(),ctaRow);
          cuentasPorCodigo.set(ctaRow.codigo,ctaRow);

          let resolvedAnexoId = d.anexoId;
          const numDocAnexo = (d.anexoNumero || d.anexoNumDoc || '').trim();
          if (!resolvedAnexoId || !UUID_REGEX.test(resolvedAnexoId)) {
            // El documento laboral proviene de la declaración, sin vincular terceros comerciales por coincidencia numérica.
            if (numDocAnexo && !(resolvedOrigen === 'PLANILLA' && input.origenId?.startsWith('PLAME-0601-'))) {
              const anexoCheck = await client.query(
                `SELECT id, tipo_documento, razon_social FROM anexos WHERE empresa_id = $1 AND numero_documento = $2 LIMIT 1`,
                [empresaId, numDocAnexo]
              );
              if (anexoCheck.rows.length > 0) {
                resolvedAnexoId = anexoCheck.rows[0].id;
                if (!d.anexoNombre && anexoCheck.rows[0].razon_social) {
                  d.anexoNombre = anexoCheck.rows[0].razon_social;
                }
              } else {
                resolvedAnexoId = null;
              }
            } else {
              resolvedAnexoId = null;
            }
          }
          const resolvedCentroCostoId = await resolverCentro(d.centroCostoId || d.centroCostoCodigo,
            ctaRow.codigo, [d.glosaLinea, input.glosa].filter(Boolean).join(' '));
          if (ctaRow.requiere_centro_costo && !resolvedCentroCostoId) {
            throw Error('CENTRO_COSTO_REQUERIDO: Seleccione un centro de costo para ' + ctaRow.codigo);
          }

          detallesValidados.push([
            asientoCreado.id, empresaId, d.linea, resolvedCuentaId, resolvedAnexoId,
            d.debe, d.haber, d.debeMe || 0, d.haberMe || 0, resolvedCentroCostoId,
            d.docTipo || null, d.docSerie || null, d.docNumero || null,
            d.fechaVencimiento || null, d.glosaLinea || null,
            d.unidadOperacion || null, d.anexoTipoDoc || null,
            d.anexoNumero || d.anexoNumDoc || null, d.anexoNombre || null,
            d.fechaEmision || null, d.correlativoPle || null
          ]);
        }
        for(let inicio=0;inicio<detallesValidados.length;inicio+=1000){
          const lote=detallesValidados.slice(inicio,inicio+1000);
          const valores=lote.map((fila,i)=>`(${fila.map((_,j)=>'$'+(i*21+j+1)).join(',')})`).join(',');
          await client.query(`INSERT INTO asiento_detalle (
            asiento_id, empresa_id, linea, cuenta_id, anexo_id, debe, haber,
            debe_me, haber_me, centro_costo_id, doc_tipo, doc_serie, doc_numero,
            fecha_vencimiento, glosa_linea, unidad_operacion, anexo_tipo_doc,
            anexo_num_doc, anexo_nombre, fecha_emision, correlativo_ple
          ) VALUES ${valores}`,lote.flat());
        }

        return { ...asientoCreado, totalDebe: Money.toNumber(sumDebe), totalHaber: Money.toNumber(sumHaber), detalles: input.detalles };
      };
      const guardar = async (client: PoolClient) => {
        const asiento = await persistir(client);
        const { detalles, ...cabecera } = asiento;
        await auditoriaRepository.registrar({
          empresaId,
          usuarioId: userId,
          tablaAfectada: 'asientos',
          registroId: asiento.id,
          accion: 'INSERT',
          datosNuevos: cabecera
        }, client);
        return asiento;
      };
      return conexion ? guardar(conexion) : db.withTenantAndEmpresa(userId, empresaId, guardar);
    }

    const subCodMem = (input.subdiarioId || '').replace(/^sub-/, '');
    const perCodMem = (input.periodoId || '').replace(/^per-/, '');
    const nuevoAsiento = {
      id,
      empresaId,
      periodoId: input.periodoId,
      periodoCodigo: perCodMem,
      periodo: perCodMem,
      subdiarioId: input.subdiarioId,
      subdiarioCodigo: subCodMem,
      subdiario: subCodMem,
      numero: null,
      cuo: input.cuo || null,
      fecha: input.fecha,
      fechaDocumento: input.fechaDocumento || input.fecha,
      codigoLibro: input.codigoLibro || '050100',
      estadoOperacion: input.estadoOperacion || '1',
      glosa: input.glosa,
      moneda,
      tipoCambio,
      estado: 'BORRADOR',
      origen: input.origen || 'MANUAL',
      origenId: input.origenId || null,
      version,
      totalDebe: Money.toNumber(sumDebe),
      totalHaber: Money.toNumber(sumHaber),
      cuadrado: Money.isEqual(sumDebe, sumHaber),
      creadoPor: userId,
      detalles: input.detalles,
      createdAt: now,
      updatedAt: now
    };

    ASIENTOS_MEMORIA.unshift(nuevoAsiento);
    return nuevoAsiento;
  },

  /**
   * Actualiza un asiento en estado BORRADOR con validación de bloqueo optimista (version).
   */
  async actualizarBorrador(asientoId: string, input: AsientoInput, userId: string, expectedVersion: number, empresaId?: string) {
    if (db.isPostgresConnected()) {
      if (!empresaId) throw new Error('EMPRESA_REQUERIDA');
      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const client = await db.getClient();
      try {
        await client.query('BEGIN');
        await establecerContextoEmpresa(client, empresaId, userId);

        const currentRes = await client.query(`SELECT estado, version, periodo_id, empresa_id FROM asientos WHERE id = $1 FOR UPDATE`, [asientoId]);
        if (currentRes.rows.length === 0) {
          throw new Error('ASIENTO_NO_ENCONTRADO: El asiento solicitado no existe.');
        }

        const current = currentRes.rows[0];
        if (current.estado !== 'BORRADOR') {
          throw new Error('ASIENTO_NO_EDITABLE: Solo los asientos en estado BORRADOR pueden ser editados.');
        }

        if (current.version !== expectedVersion) {
          throw new Error('VERSION_DESACTUALIZADA: El asiento fue modificado por otro usuario. Por favor recarga los datos.');
        }

        let resolvedSubdiarioId = input.subdiarioId;
        if (!UUID_REGEX.test(resolvedSubdiarioId)) {
          const subCheck = await client.query(
            `SELECT id FROM subdiarios WHERE empresa_id = $1 AND codigo = $2 LIMIT 1`,
            [empresaId, input.subdiarioId]
          );
          if (subCheck.rows.length > 0) {
            resolvedSubdiarioId = subCheck.rows[0].id;
          }
        }

        const nextVersion = current.version + 1;

        await client.query(`
          UPDATE asientos SET
            fecha = $1, glosa = $2, moneda = $3, tipo_cambio = $4,
            subdiario_id = $5, version = $6, updated_by = $7, updated_at = CURRENT_TIMESTAMP
          WHERE id = $8
        `, [
          input.fecha, input.glosa, input.moneda || 'PEN', input.tipoCambio || 1.0,
          resolvedSubdiarioId, nextVersion, userId, asientoId
        ]);

        await client.query(`DELETE FROM asiento_detalle WHERE asiento_id = $1`, [asientoId]);

        const resolverCentro = resolverCentroDelAsiento(client, empresaId);
        for (const d of input.detalles) {
          let resolvedCuentaId: string;
          const rawCuenta = (d.cuentaCodigo || d.cuentaId || '').replace(/^cta-/, '').trim();
          let ctaRow: any = null;

          if (UUID_REGEX.test(d.cuentaId)) {
            const ctaCheck = await client.query(
              `SELECT id, codigo, nombre, permite_movimiento, is_active, COALESCE(es_inactiva, false) as es_inactiva,
                      requiere_anexo, requiere_doc_ref, requiere_centro_costo, requiere_vencimiento
               FROM plan_cuentas
               WHERE empresa_id = $1 AND id = $2 LIMIT 1`,
              [empresaId, d.cuentaId]
            );
            ctaRow = ctaCheck.rows[0];
          }

          if (!ctaRow && rawCuenta) {
            const ctaCheck = await client.query(
              `SELECT id, codigo, nombre, permite_movimiento, is_active, COALESCE(es_inactiva, false) as es_inactiva,
                      requiere_anexo, requiere_doc_ref, requiere_centro_costo, requiere_vencimiento
               FROM plan_cuentas
               WHERE empresa_id = $1 AND codigo = $2 LIMIT 1`,
              [empresaId, rawCuenta]
            );
            ctaRow = ctaCheck.rows[0];

            if (!ctaRow) {
              if (input.prohibirAutoCreacionCuentas === true) {
                throw new Error(`CUENTA_PCGE_INEXISTENTE_EN_EMPRESA: La cuenta ${rawCuenta || d.cuentaId} no existe o no está imputable/activa en el plan de cuentas.`);
              }
              const pbRes = await client.query(
                `SELECT codigo, denominacion, elemento, nivel, tipo_cuenta, es_registro,
                        clasificacion_eeff, naturaleza_saldo, signo_eeff, es_correctora
                 FROM pcge_base WHERE codigo = $1 LIMIT 1`,
                [rawCuenta]
              );
              if (pbRes.rows.length > 0) {
                const pb = pbRes.rows[0];
                const insCta = await client.query(`
                  INSERT INTO plan_cuentas (
                    empresa_id, codigo, nombre, nivel, tipo_cuenta,
                    permite_movimiento, es_registro, clasificacion_eeff,
                    naturaleza_saldo, signo_eeff, es_correctora, es_inactiva
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, false)
                  ON CONFLICT (empresa_id, codigo) DO UPDATE SET is_active = true
                  RETURNING id, codigo, nombre, permite_movimiento, is_active, false as es_inactiva,
                            requiere_anexo, requiere_doc_ref, requiere_centro_costo, requiere_vencimiento
                `, [
                  empresaId, pb.codigo, pb.denominacion, pb.nivel, pb.tipo_cuenta,
                  pb.es_registro, pb.es_registro, pb.clasificacion_eeff,
                  pb.naturaleza_saldo, pb.signo_eeff, pb.es_correctora
                ]);
                ctaRow = insCta.rows[0];
              } else if (/^\d{3,6}$/.test(rawCuenta)) {
                const el = parseInt(rawCuenta.charAt(0), 10);
                const nivel = rawCuenta.length;
                const tipo = el <= 3 ? 'ACTIVO' : (el === 4 ? 'PASIVO' : (el === 5 ? 'PATRIMONIO' : 'GASTO'));
                const esCorr = rawCuenta.startsWith('19') || rawCuenta.startsWith('29') || rawCuenta.startsWith('39');
                const nat = esCorr ? 'ACREEDORA' : (el === 7 ? 'ACREEDORA' : 'DEUDORA');
                const insCta = await client.query(`
                  INSERT INTO plan_cuentas (
                    empresa_id, codigo, nombre, nivel, tipo_cuenta,
                    permite_movimiento, es_registro, clasificacion_eeff,
                    naturaleza_saldo, signo_eeff, es_correctora, es_inactiva
                  ) VALUES ($1, $2, $3, $4, $5, true, true, 'NO_APLICA', $6, $7, $8, false)
                  ON CONFLICT (empresa_id, codigo) DO UPDATE SET is_active = true
                  RETURNING id, codigo, nombre, permite_movimiento, is_active, false as es_inactiva,
                            requiere_anexo, requiere_doc_ref, requiere_centro_costo, requiere_vencimiento
                `, [
                  empresaId, rawCuenta, `Cuenta ${rawCuenta}`, nivel, tipo,
                  nat, esCorr ? -1 : 1, esCorr
                ]);
                ctaRow = insCta.rows[0];
              }
            }
          }

          if (input.prohibirAutoCreacionCuentas === true && (!ctaRow || !ctaRow.is_active || ctaRow.es_inactiva || ctaRow.permite_movimiento === false)) {
            throw new Error(`CUENTA_PCGE_INEXISTENTE_EN_EMPRESA: La cuenta ${rawCuenta || d.cuentaId} no existe o no está imputable/activa en el plan de cuentas.`);
          }

          if (!ctaRow) {
            throw new Error(`CUENTA_NO_EXISTE: La cuenta contable "${rawCuenta || d.cuentaId}" no existe en el catálogo contable de la empresa.`);
          }

          if (!ctaRow.is_active || ctaRow.es_inactiva) {
            throw new Error(`CUENTA_INACTIVA: La cuenta contable ${ctaRow.codigo} - ${ctaRow.nombre} está inactiva y no permite nuevos registros.`);
          }

          if (ctaRow.permite_movimiento === false) {
            throw new Error(`CUENTA_NO_IMPUTABLE: La cuenta contable ${ctaRow.codigo} - ${ctaRow.nombre} es de título / acumulación y no admite movimientos directos.`);
          }

          resolvedCuentaId = ctaRow.id;

          let resolvedAnexoId = d.anexoId;
          const numDocAnexoAct = (d.anexoNumero || d.anexoNumDoc || '').trim();
          if (!resolvedAnexoId || !UUID_REGEX.test(resolvedAnexoId)) {
            if (numDocAnexoAct) {
              const anexoCheck = await client.query(
                `SELECT id, tipo_documento, razon_social FROM anexos WHERE empresa_id = $1 AND numero_documento = $2 LIMIT 1`,
                [current.empresa_id, numDocAnexoAct]
              );
              if (anexoCheck.rows.length > 0) {
                resolvedAnexoId = anexoCheck.rows[0].id;
                if (!d.anexoNombre && anexoCheck.rows[0].razon_social) {
                  d.anexoNombre = anexoCheck.rows[0].razon_social;
                }
              } else {
                resolvedAnexoId = null;
              }
            } else {
              resolvedAnexoId = null;
            }
          }
          const resolvedCentroCostoId = await resolverCentro(d.centroCostoId || d.centroCostoCodigo,
            ctaRow.codigo, [d.glosaLinea, input.glosa].filter(Boolean).join(' '));
          if (ctaRow.requiere_centro_costo && !resolvedCentroCostoId) {
            throw Error('CENTRO_COSTO_REQUERIDO: Seleccione un centro de costo para ' + ctaRow.codigo);
          }

          await client.query(`
            INSERT INTO asiento_detalle (
              asiento_id, empresa_id, linea, cuenta_id, anexo_id, debe, haber,
              debe_me, haber_me, centro_costo_id, doc_tipo, doc_serie, doc_numero,
              fecha_vencimiento, glosa_linea, unidad_operacion, anexo_tipo_doc,
              anexo_num_doc, anexo_nombre, fecha_emision, correlativo_ple
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
          `, [
            asientoId, current.empresa_id, d.linea, resolvedCuentaId, resolvedAnexoId,
            d.debe, d.haber, d.debeMe || 0, d.haberMe || 0, resolvedCentroCostoId,
            d.docTipo || null, d.docSerie || null, d.docNumero || null,
            d.fechaVencimiento || null, d.glosaLinea || null,
            d.unidadOperacion || null, d.anexoTipoDoc || null,
            d.anexoNumero || d.anexoNumDoc || null, d.anexoNombre || null,
            d.fechaEmision || null, d.correlativoPle || null
          ]);
        }

        await client.query('COMMIT');
        return { id: asientoId, version: nextVersion, estado: 'BORRADOR' };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const idx = ASIENTOS_MEMORIA.findIndex(a => a.id === asientoId);
    if (idx === -1) throw new Error('ASIENTO_NO_ENCONTRADO: Asiento no encontrado.');
    if (ASIENTOS_MEMORIA[idx].estado !== 'BORRADOR') {
      throw new Error('ASIENTO_NO_EDITABLE: Solo los asientos en estado BORRADOR pueden ser editados.');
    }
    if (ASIENTOS_MEMORIA[idx].version !== expectedVersion) {
      throw new Error('VERSION_DESACTUALIZADA: El asiento fue modificado por otro usuario.');
    }

    let sumDebe = Money.create(0);
    let sumHaber = Money.create(0);
    for (const d of input.detalles) {
      sumDebe = Money.add(sumDebe, d.debe);
      sumHaber = Money.add(sumHaber, d.haber);
    }

    ASIENTOS_MEMORIA[idx] = {
      ...ASIENTOS_MEMORIA[idx],
      ...input,
      totalDebe: Money.toNumber(sumDebe),
      totalHaber: Money.toNumber(sumHaber),
      version: expectedVersion + 1,
      updatedAt: new Date().toISOString()
    };
    return ASIENTOS_MEMORIA[idx];
  },

  /**
   * Contabiliza un asiento: valida estricta partida doble, asigna correlativo atómico y sella el registro.
   */
  async contabilizar(asientoId: string, empresaId: string, userId: string, options?: { enforceSegregacion?: boolean }, conexion?: PoolClient) {
    if (db.isPostgresConnected() || (conexion && typeof (conexion as any).query === 'function')) {
      const persistir = async (client: PoolClient, id: string = asientoId, vinculado = false):Promise<any> => {
        const asientoId=id;
        const aRes = await client.query({ name: 'asiento_bloqueo_v1', text: `
          SELECT a.*, p.codigo_periodo, p.estado as periodo_estado, s.codigo as subdiario_codigo
          FROM asientos a
          JOIN periodos p ON p.id = a.periodo_id
          JOIN subdiarios s ON s.id = a.subdiario_id
          WHERE a.id = $1 AND a.empresa_id = $2 FOR UPDATE OF a
        `, values: [asientoId, empresaId] });

        if (aRes.rows.length === 0) throw new Error('ASIENTO_NO_ENCONTRADO');
        const asiento = aRes.rows[0];

        if (asiento.periodo_estado === 'CERRADO' || asiento.periodo_estado === 'BLOQUEADO_AUDITORIA') {
          throw new Error('PERIODO_CERRADO: No se puede contabilizar en un período contable cerrado.');
        }

        if (!vinculado && options?.enforceSegregacion && asiento.created_by && asiento.created_by === userId) {
          throw new Error('SEGREGACION_FUNCIONES: El usuario que registró el borrador no puede contabilizarlo (Separación obligatoria de funciones).');
        }

        if (asiento.estado === 'CONTABILIZADO') {
          throw new Error('ASIENTO_YA_CONTABILIZADO: El asiento ya se encuentra contabilizado.');
        }

        if (asiento.estado !== 'BORRADOR') throw new Error('ASIENTO_NO_EDITABLE');
        const separar=!['APERTURA','CIERRE','EXTORNO','DESTINO'].includes(asiento.origen)
            && !['00','09'].includes(asiento.subdiario_codigo);
        if (separar && asiento.origen!=='VENTA') {
          await completarDestino(client, empresaId, asientoId);
        }

        const destinoId=await organizarBorrador(client,empresaId,asientoId,userId,separar);
        const mesStr = asiento.codigo_periodo.split('-')[1] || '09';
        const cuoAuditado = asiento.cuo
          ? JSON.stringify(filtrarDetalleAuditoria('asientos', { cuo: asiento.cuo }) ?? {})
          : null;
        // La lectura de líneas ocurre después de bloquear el asiento, antes de reservar su número.
        try {
          const { rows: [resultado] } = await client.query({ name: 'asiento_contabilizacion_v1', text: `
            WITH totales AS MATERIALIZED (
              SELECT COALESCE(SUM(debe), 0) AS total_debe, COALESCE(SUM(haber), 0) AS total_haber, COUNT(*) AS lineas
              FROM asiento_detalle WHERE asiento_id = $8 AND empresa_id = $1
            ), correlativo AS (
              INSERT INTO correlativos (empresa_id, periodo_id, subdiario_id, ultimo_numero)
              SELECT $1, $2::uuid, $3::uuid, 1 FROM totales WHERE lineas >= 2 AND total_debe = total_haber AND total_debe > 0
              ON CONFLICT (empresa_id, periodo_id, subdiario_id) DO UPDATE
              SET ultimo_numero = correlativos.ultimo_numero + 1, updated_at = CURRENT_TIMESTAMP
              RETURNING ultimo_numero
            ), contabilizado AS (
              UPDATE asientos a SET
                numero = $4 || lpad(c.ultimo_numero::text, 4, '0'),
                cuo = COALESCE($5, $6 || lpad(c.ultimo_numero::text, 4, '0')),
                estado = 'CONTABILIZADO', version = version + 1,
                updated_by = $7, updated_at = CURRENT_TIMESTAMP
              FROM correlativo c
              WHERE a.id = $8 AND a.empresa_id = $1 AND c.ultimo_numero <= 9999
              RETURNING a.*
            ), auditado AS (
              INSERT INTO auditoria (empresa_id, usuario_id, tabla_afectada, registro_id, accion, datos_nuevos)
              SELECT empresa_id, $7, 'asientos', id::text, 'UPDATE',
                jsonb_build_object('estado', estado, 'numero', numero)
                || COALESCE($9::jsonb, jsonb_build_object('cuo', cuo))
              FROM contabilizado
            )
            SELECT contabilizado.*, c.ultimo_numero, t.total_debe, t.total_haber, t.lineas
            FROM totales t LEFT JOIN correlativo c ON true LEFT JOIN contabilizado ON true
          `, values: [empresaId, asiento.periodo_id, asiento.subdiario_id, `${asiento.subdiario_codigo}${mesStr}`,
            asiento.cuo || null, `CUO-${asiento.subdiario_codigo}-${mesStr}-`, userId, asientoId, cuoAuditado] });
          const { ultimo_numero, total_debe, total_haber, lineas, ...contabilizado } = resultado;
          if (Number(lineas) < 2) {
            throw new Error('ASIENTO_INCOMPLETO: El asiento debe contener al menos 2 líneas de apunte contable.');
          }
          const totDebe = Money.create(total_debe);
          const totHaber = Money.create(total_haber);
          if (!Money.isEqual(totDebe, totHaber)) {
            throw new Error(`ASIENTO_DESCUADRADO: El asiento está descuadrado (Debe S/ ${Money.format(totDebe)} != Haber S/ ${Money.format(totHaber)}). Tolerancia permitida: 0.00.`);
          }
          if (totDebe.lte(0)) {
            throw new Error('ASIENTO_DESCUADRADO: El importe total del asiento debe ser estrictamente mayor a 0.00.');
          }
          subdiarioService.validarLimiteCorrelativo(ultimo_numero);
          if(destinoId){
            await client.query(`UPDATE asientos SET glosa=left($3,255) WHERE empresa_id=$1 AND id=$2 AND estado='BORRADOR'`,
              [empresaId,destinoId,'Destino de '+contabilizado.numero+' · '+asiento.glosa]);
            const destino=await persistir(client,destinoId,true);
            return {...contabilizado,destinoId,destinoNumero:destino.numero};
          }
          return contabilizado;
        } catch (error) {
          if ((error as { constraint?: string }).constraint === 'uq_asiento_empresa_periodo_cuo') {
            throw new Error('CUO_DUPLICADO: El CUO ya se encuentra asignado a otro asiento en el mismo período.');
          }
          throw error;
        }
      };
      return conexion ? persistir(conexion) : db.withTenantAndEmpresa(userId, empresaId, persistir);
    }

    // Fallback memoria
    const item = ASIENTOS_MEMORIA.find(a => a.id === asientoId);
    if (!item) throw new Error('ASIENTO_NO_ENCONTRADO');

    if (item.estado === 'CONTABILIZADO') {
      throw new Error('ASIENTO_YA_CONTABILIZADO: El asiento ya se encuentra contabilizado.');
    }
    if (item.estado === 'EN_PROCESO_CONTABILIZACION') {
      throw new Error('ASIENTO_YA_CONTABILIZADO: El asiento ya se encuentra en proceso de contabilización.');
    }

    if (options?.enforceSegregacion && (item as any).creadoPor && (item as any).creadoPor === userId) {
      throw new Error('SEGREGACION_FUNCIONES: El usuario que registró el borrador no puede contabilizarlo (Separación obligatoria de funciones).');
    }

    if (!item.cuadrado) {
      throw new Error(`ASIENTO_DESCUADRADO: El asiento no cuadra (Debe S/ ${item.totalDebe} != Haber S/ ${item.totalHaber})`);
    }

    item.estado = 'EN_PROCESO_CONTABILIZACION';
    try {
      const pId = item.periodoId || 'per-2026-09';
      const sId = (item.subdiarioId || '01').replace(/^sub-/, '').padStart(2, '0');
      const corrNum = getNextCorrelativoMemoria(empresaId, pId, sId);
      subdiarioService.validarLimiteCorrelativo(corrNum);
      const subCod = sId;
      const mesStr = item.fecha ? item.fecha.substring(5, 7) : (pId.includes('-') ? pId.split('-')[1] : '09');
      const numStr = `${subCod}${mesStr}${String(corrNum).padStart(4, '0')}`;
      const cuoOficial = item.cuo || `CUO-${subCod}-${mesStr}-${String(corrNum).padStart(4, '0')}`;

      // Validar unicidad de CUO en memoria
      const cuoDuplicado = ASIENTOS_MEMORIA.some(
        a => a.id !== item.id && a.empresaId === empresaId && a.periodoId === pId && a.cuo === cuoOficial
      );
      if (cuoDuplicado) {
        throw new Error(`CUO_DUPLICADO: El CUO ${cuoOficial} ya se encuentra asignado a otro asiento en el mismo período.`);
      }

      item.estado = 'CONTABILIZADO';
      item.numero = numStr;
      item.cuo = cuoOficial;
      item.version = (item.version || 1) + 1;
      item.updatedAt = new Date().toISOString();

      return item;
    } catch (e) {
      item.estado = 'BORRADOR';
      throw e;
    }
  },

  /**
   * Anula un asiento generando su correspondiente Asiento de Extorno inmutable.
   */
  async anular(asientoId: string, motivo: string, userId: string, empresaId: string, conexion?: PoolClient, fechaExtorno?: string) {
    if (!motivo || motivo.trim().length < 5) {
      throw new Error('MOTIVO_REQUERIDO: Debe especificar un motivo de anulación detallado.');
    }

    const extornoId = `extorno-${Date.now()}`;

    if (db.isPostgresConnected()) {
      const anularEnConexion = async (client: PoolClient, id: string = asientoId, vinculado=false):Promise<any> => {
        const asientoId=id;
        const aRes = await client.query(`SELECT a.*, a.fecha::text AS fecha_original, p.estado AS periodo_estado
          FROM asientos a JOIN periodos p ON p.empresa_id = a.empresa_id AND p.id = a.periodo_id
          WHERE a.id = $1 AND a.empresa_id = $2 FOR UPDATE OF a FOR SHARE OF p`, [asientoId, empresaId]);
        if (aRes.rows.length === 0) throw new Error('ASIENTO_NO_ENCONTRADO');
        const original = aRes.rows[0];

        if (original.estado === 'ANULADO') {
          throw new Error('ASIENTO_YA_ANULADO: El asiento ya fue anulado previamente.');
        }
        if (original.estado !== 'CONTABILIZADO') throw new Error('ASIENTO_NO_CONTABILIZADO: Solo se puede extornar un asiento contabilizado.');
        if (original.periodo_estado !== 'ABIERTO') throw new Error('PERIODO_CERRADO: El período del asiento está bloqueado.');
        if (original.origen === 'AJUSTE' && original.origen_id) {
          const { rows: [extorno] } = await client.query(`SELECT EXISTS (
            SELECT 1 FROM movimientos_tesoreria m WHERE m.empresa_id = a.empresa_id AND m.asiento_id = a.id AND m.estado = 'ANULADO'
          ) AS tesoreria FROM asientos a WHERE a.empresa_id = $1 AND a.id::text = $2 AND a.asiento_extorno_id = $3`,
            [empresaId, original.origen_id, asientoId]);
          if (extorno?.tesoreria) throw new Error('EXTORNO_TESORERIA: El extorno de un movimiento anulado no se puede anular por separado.');
          if (extorno) throw new Error('EXTORNO_INMUTABLE: El extorno no se puede anular por separado.');
        }
        if (!conexion) {
          const { rows: [vinculos] } = await client.query(`SELECT
            EXISTS (SELECT 1 FROM comprobantes_compra WHERE empresa_id = $1 AND asiento_id = $2) OR
            EXISTS (SELECT 1 FROM comprobantes_venta WHERE empresa_id = $1 AND asiento_id = $2) AS comprobante`, [empresaId, asientoId]);
          if (vinculos.comprobante) {
            throw new Error('ASIENTO_VINCULADO_COMPROBANTE: Anule el comprobante desde Compras o Ventas para actualizar su cartera.');
          }
        }

        if(!vinculado){
          if(original.origen==='DESTINO' && original.origen_id){
            const padre=await client.query(`SELECT 1 FROM asientos WHERE empresa_id=$1 AND id::text=$2 AND estado='CONTABILIZADO'`,[empresaId,original.origen_id]);
            if(padre.rowCount)throw Error('DESTINO_VINCULADO: Extorne el asiento de origen para revertir ambos.');
          }
          const hijos=await client.query(`SELECT id FROM asientos WHERE empresa_id=$1 AND origen='DESTINO'
            AND origen_id=$2 AND estado='CONTABILIZADO' ORDER BY id`,[empresaId,asientoId]);
          for(const hijo of hijos.rows)await anularEnConexion(client,hijo.id,true);
        }
        // 1. Crear Asiento de Extorno (Invierte Debe y Haber) como BORRADOR
        const glosaExtorno = `Extorno de asiento N° ${original.numero || 'S/N'}: ${motivo}`;
        const extornoRes = await client.query(`
          INSERT INTO asientos (
            empresa_id, periodo_id, subdiario_id, numero, fecha, glosa,
            moneda, tipo_cambio, estado, origen, origen_id, version, created_by
          ) VALUES ($1, $2, $3, $4, $10::date, LEFT($5, 255), $6, $7, 'BORRADOR', 'AJUSTE', $8, 1, $9)
          RETURNING *
        `, [
          empresaId, original.periodo_id, original.subdiario_id,
          `EXT-${original.numero || Date.now()}`, glosaExtorno, original.moneda,
          original.tipo_cambio, original.id, userId, fechaExtorno ?? original.fecha_original
        ]);

        const extornoAsiento = extornoRes.rows[0];

        await client.query(`INSERT INTO asiento_detalle (
            asiento_id, empresa_id, linea, cuenta_id, anexo_id, debe, haber, debe_me, haber_me,
            centro_costo_id, doc_tipo, doc_serie, doc_numero, fecha_vencimiento, glosa_linea,
            unidad_operacion, anexo_tipo_doc, anexo_num_doc, anexo_nombre, fecha_emision, correlativo_ple
          ) SELECT $1, empresa_id, linea, cuenta_id, anexo_id, haber, debe, haber_me, debe_me,
            centro_costo_id, doc_tipo, doc_serie, doc_numero, fecha_vencimiento,
            LEFT('Extorno: ' || COALESCE(glosa_linea, ''), 200),
            unidad_operacion, anexo_tipo_doc, anexo_num_doc, anexo_nombre, fecha_emision, correlativo_ple
          FROM asiento_detalle WHERE asiento_id = $2 AND empresa_id = $3`, [extornoAsiento.id, asientoId, empresaId]);

        await organizarBorrador(client,empresaId,extornoAsiento.id,userId,false);
        // Sellar asiento de extorno a CONTABILIZADO una vez insertado el detalle
        await client.query(`UPDATE asientos SET estado = 'CONTABILIZADO' WHERE id = $1 AND empresa_id = $2`, [extornoAsiento.id, empresaId]);

        // 2. Marcar asiento original como ANULADO
        await client.query(`
          UPDATE asientos SET
            estado = 'ANULADO', asiento_extorno_id = $1, motivo_anulacion = $2,
            anulado_by = $3, anulado_at = CURRENT_TIMESTAMP, version = version + 1
          WHERE id = $4 AND empresa_id = $5
        `, [extornoAsiento.id, motivo, userId, asientoId, empresaId]);

        await auditoriaRepository.registrar({
          empresaId,
          usuarioId: userId,
          tablaAfectada: 'asientos',
          registroId: asientoId,
          accion: 'ANULAR',
          datosNuevos: { motivo, extornoId: extornoAsiento.id }
        }, client);

        return { asientoOriginalId: asientoId, extornoId: extornoAsiento.id, estado: 'ANULADO' };
      };
      return conexion ? anularEnConexion(conexion) : db.withTenantAndEmpresa(userId, empresaId, anularEnConexion);
    }

    const item = ASIENTOS_MEMORIA.find(a => a.id === asientoId);
    if (!item) throw new Error('ASIENTO_NO_ENCONTRADO');

    const extornoAsiento = {
      id: extornoId,
      empresaId,
      periodoId: item.periodoId,
      subdiarioId: item.subdiarioId,
      numero: `${item.numero || 'EXT'}-EXT`,
      fecha: new Date().toISOString().split('T')[0],
      glosa: `EXTORNO: ${item.glosa}`,
      moneda: item.moneda || 'PEN',
      tipoCambio: item.tipoCambio || 1.0,
      estado: 'CONTABILIZADO',
      origen: 'EXTORNO',
      origenId: asientoId,
      totalDebe: item.totalHaber,
      totalHaber: item.totalDebe,
      cuadrado: true,
      detalles: (item.detalles || []).map((d: any, idx: number) => ({
        ...d,
        linea: idx + 1,
        debe: d.haber,
        haber: d.debe
      })),
      createdAt: new Date().toISOString()
    };
    ASIENTOS_MEMORIA.push(extornoAsiento);

    item.estado = 'ANULADO';
    item.motivoAnulacion = motivo;
    item.asientoExtornoId = extornoId;
    return { asientoOriginalId: asientoId, extornoId, estado: 'ANULADO' };
  },

  /**
   * Duplica un asiento como nuevo borrador para acelerar el registro.
   */
  async duplicar(asientoId: string, userId: string, empresaId: string) {
    const original = await this.obtenerPorId(asientoId);
    if (!original) throw new Error('ASIENTO_NO_ENCONTRADO');

    return this.crearBorrador(empresaId, {
      periodoId: original.periodoId,
      subdiarioId: original.subdiarioId,
      fecha: new Date().toISOString().split('T')[0],
      glosa: `Copia de: ${original.glosa}`,
      moneda: original.moneda,
      tipoCambio: original.tipoCambio,
      origen: 'MANUAL',
      detalles: original.detalles.map((d: any) => ({
        linea: d.linea,
        cuentaId: d.cuentaId,
        anexoId: d.anexoId,
        debe: d.debe,
        haber: d.haber,
        debeMe: d.debeMe,
        haberMe: d.haberMe,
        glosaLinea: d.glosaLinea,
        docTipo: d.docTipo,
        docSerie: d.docSerie,
        docNumero: d.docNumero
      }))
    }, userId);
  },

  /**
   * Obtiene un asiento con sus líneas de detalle.
   */
  async obtenerPorId(asientoId: string, conexion?: PoolClient) {
    if (db.isPostgresConnected() || (conexion && typeof (conexion as any).query === 'function')) {
      const sqlAsiento = `
        SELECT a.*, p.codigo_periodo as "periodoCodigo", s.codigo as "subdiarioCodigo", s.descripcion as "subdiarioNombre"
        FROM asientos a
        LEFT JOIN periodos p ON p.id = a.periodo_id
        LEFT JOIN subdiarios s ON s.id = a.subdiario_id
        WHERE a.id = $1
      `;
      const aRes = conexion ? await conexion.query(sqlAsiento, [asientoId]) : await db.query(sqlAsiento, [asientoId]);
      if (aRes.rows.length === 0) return null;

      const sqlDetalle = `
        SELECT d.*, c.codigo as "cuentaCodigo", c.nombre as "cuentaNombre",
               coalesce(d.anexo_num_doc,an.numero_documento) as "anexoNumero", coalesce(d.anexo_nombre,an.razon_social) as "anexoRazonSocial"
        FROM asiento_detalle d
        JOIN plan_cuentas c ON c.id = d.cuenta_id
        LEFT JOIN anexos an ON an.id = d.anexo_id
        WHERE d.asiento_id = $1
        ORDER BY d.linea ASC
      `;
      const dRes = conexion ? await conexion.query(sqlDetalle, [asientoId]) : await db.query(sqlDetalle, [asientoId]);

      return {
        ...aRes.rows[0],
        detalles: dRes.rows
      };
    }

    return ASIENTOS_MEMORIA.find(a => a.id === asientoId) || null;
  },

  /**
   * Lista los asientos de una empresa con filtros, paginación y búsqueda en servidor.
   */
  async listar(empresaId: string, filtros: AsientoFiltros = {}) {
    const page = Math.max(1, filtros.page || 1);
    const limit = Math.min(1000, filtros.limit || 25);
    const offset = (page - 1) * limit;

    if (db.isPostgresConnected()) {
      const conditions: string[] = ['a.empresa_id = $1'];
      const values: any[] = [empresaId];
      let pIdx = 2;

      if (filtros.estado) {
        conditions.push(`a.estado = $${pIdx++}`);
        values.push(filtros.estado);
      }
      if (filtros.periodoId) {
        conditions.push(/^\d{4}-\d{2}$/.test(filtros.periodoId)
          ? `a.periodo_id IN (SELECT id FROM periodos WHERE empresa_id=a.empresa_id AND codigo_periodo=$${pIdx++})`
          : `a.periodo_id = $${pIdx++}`);
        values.push(filtros.periodoId);
      }
      if (filtros.subdiarioId) {
        conditions.push(`a.subdiario_id = $${pIdx++}`);
        values.push(filtros.subdiarioId);
      }
      if (filtros.fechaDesde) {
        conditions.push(`a.fecha >= $${pIdx++}`);
        values.push(filtros.fechaDesde);
      }
      if (filtros.fechaHasta) {
        conditions.push(`a.fecha <= $${pIdx++}`);
        values.push(filtros.fechaHasta);
      }
      if (filtros.search) {
        conditions.push(`(a.glosa ILIKE $${pIdx} OR a.numero ILIKE $${pIdx})`);
        values.push(`%${filtros.search}%`);
        pIdx++;
      }

      const whereClause = conditions.join(' AND ');

      const countRes = await db.query(`SELECT COUNT(*) FROM asientos a WHERE ${whereClause}`, values);
      const total = parseInt(countRes.rows[0].count, 10);

      const itemsRes = await db.query(`
        SELECT a.id, a.empresa_id as "empresaId", a.numero, a.fecha, a.glosa, a.moneda,
               a.tipo_cambio as "tipoCambio", a.estado, a.origen, a.asiento_extorno_id as "asientoExtornoId",
               a.version, a.created_at as "createdAt",
               a.subdiario_id as "subdiarioId", a.periodo_id as "periodoId",
               s.codigo as "subdiarioCodigo", s.codigo as "subdiario", s.descripcion as "subdiarioNombre",
               p.codigo_periodo as "periodoCodigo", p.codigo_periodo as "periodo",
               COALESCE((SELECT SUM(debe) FROM asiento_detalle WHERE asiento_id = a.id), 0.00) as "totalDebe",
               COALESCE((SELECT SUM(haber) FROM asiento_detalle WHERE asiento_id = a.id), 0.00) as "totalHaber",
               COALESCE((SELECT COUNT(*) FROM asiento_detalle WHERE asiento_id = a.id), 0) as "lineasCount"
        FROM asientos a
        LEFT JOIN periodos p ON p.id = a.periodo_id
        LEFT JOIN subdiarios s ON s.id = a.subdiario_id
        WHERE ${whereClause}
        ORDER BY a.fecha DESC, a.created_at DESC, a.id DESC
        LIMIT $${pIdx++} OFFSET $${pIdx++}
      `, [...values, limit, offset]);

      return {
        data: itemsRes.rows,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      };
    }

    const filtrados = ASIENTOS_MEMORIA.filter(a => {
      if (a.empresaId && a.empresaId !== empresaId) return false;
      if (filtros.estado && a.estado !== filtros.estado) return false;
      if (filtros.search && !a.glosa.toLowerCase().includes(filtros.search.toLowerCase())) return false;
      return true;
    });

    const adaptados = filtrados.map(a => ({
      ...a,
      subdiarioCodigo: (a as any).subdiarioCodigo || (a.subdiarioId || '').replace(/^sub-/, ''),
      subdiario: (a as any).subdiario || (a.subdiarioId || '').replace(/^sub-/, ''),
      periodoCodigo: (a as any).periodoCodigo || (a.periodoId || '').replace(/^per-/, ''),
      periodo: (a as any).periodo || (a.periodoId || '').replace(/^per-/, ''),
      totalDebe: (a as any).totalDebe || 0,
      totalHaber: (a as any).totalHaber || 0,
      lineasCount: (a as any).detalles?.length || 0
    }));

    return {
      data: adaptados.slice(offset, offset + limit),
      total: adaptados.length,
      page,
      limit,
      totalPages: Math.ceil(adaptados.length / limit)
    };
  },

  /**
   * Crea y contabiliza un asiento contable en una sola transacción atómica completa.
   * Si alguna validación de partida doble o de plan de cuentas falla, se revierte todo (rollback total).
   */
  async crearYContabilizar(empresaId: string, input: AsientoInput, userId: string, options?: { esAdmin?: boolean }) {
    // 1. Validar cuadre matemático exacto previo
    let sumDebe = Money.create(0);
    let sumHaber = Money.create(0);
    for (const d of input.detalles) {
      sumDebe = Money.add(sumDebe, d.debe);
      sumHaber = Money.add(sumHaber, d.haber);
    }
    if (!Money.isEqual(sumDebe, sumHaber) || Money.isEqual(sumDebe, 0)) {
      throw new Error(`ASIENTO_DESCUADRADO: El asiento no cuadra o tiene importe cero (Debe S/ ${Money.format(sumDebe)} != Haber S/ ${Money.format(sumHaber)}). Tolerancia: 0.00.`);
    }

    if (db.isPostgresConnected()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');
        await establecerContextoEmpresa(client, empresaId, userId);

        const borrador = await this.crearBorrador(empresaId, input, userId, client);
        const contabilizado = await this.contabilizar(
          borrador.id,
          empresaId,
          userId,
          { enforceSegregacion: options?.esAdmin ? false : false },
          client
        );

        await client.query('COMMIT');
        return contabilizado;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const borrador = await this.crearBorrador(empresaId, input, userId);
    return await this.contabilizar(borrador.id, empresaId, userId);
  },

  /**
   * Crea y contabiliza un asiento en un solo paso atómico
   */
  async crearAsiento(empresaId: string, datos: any, userId: string, conexion?: PoolClient): Promise<any> {
    if (!conexion && db.isPostgresConnected()) {
      return db.withTenantAndEmpresa(userId, empresaId, client => this.crearAsiento(empresaId, datos, userId, client));
    }
    const subdiarioId = datos.subdiario || datos.subdiarioId || '05';
    const borrador = await this.crearBorrador(empresaId, {
      idempotencyKey: datos.idempotencyKey,
      periodoId: datos.periodoId,
      subdiarioId,
      fecha: datos.fecha,
      glosa: datos.glosa,
      moneda: datos.moneda || 'PEN',
      tipoCambio: datos.tipoCambio || 1.0,
      origen: datos.origenModulo || datos.origen || 'SISTEMA',
      origenId: datos.origenId,
      cuo: datos.cuo,
      prohibirAutoCreacionCuentas: datos.prohibirAutoCreacionCuentas,
      detalles: (datos.lineas || datos.detalles || []).map((l: any, idx: number) => ({
        linea: l.linea || (idx + 1),
        cuentaId: l.cuentaId || `cta-${l.codigoCuenta}`,
        ...(l.cuentaCodigo || l.codigoCuenta ? { cuentaCodigo: l.cuentaCodigo || l.codigoCuenta } : {}),
        anexoId: l.anexoId || null,
        ...(l.centroCostoId ? { centroCostoId: l.centroCostoId } : {}),
        ...(l.docTipo ? { docTipo: l.docTipo } : {}),
        ...(l.docSerie ? { docSerie: l.docSerie } : {}),
        ...(l.docNumero ? { docNumero: l.docNumero } : {}),
        ...(l.fechaVencimiento ? { fechaVencimiento: l.fechaVencimiento } : {}),
        debe: l.debe || 0,
        haber: l.haber || 0,
        debeMe: l.debeMe || 0,
        haberMe: l.haberMe || 0,
        glosaLinea: l.glosa || l.glosaLinea || datos.glosa
      }))
    }, userId, conexion);

    return await this.contabilizar(borrador.id, empresaId, userId, undefined, conexion);
  },

  /**
   * Alias de anular
   */
  async anularAsiento(empresaId: string, asientoId: string, motivo: string, userId: string, conexion?: PoolClient, fechaExtorno?: string) {
    return this.anular(asientoId, motivo, userId, empresaId, conexion, fechaExtorno);
  }
};
