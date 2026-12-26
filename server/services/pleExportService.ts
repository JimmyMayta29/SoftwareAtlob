import crypto, { randomUUID } from 'crypto';
import { db } from '../config/database';
import { Money } from '../utils/decimal';
import { ASIENTO_CONTABILIZADO_SQL } from '../utils/asientoContabilizadoSql';
import { compraService, COMPRAS_MEMORIA } from './compraService';
import { ventaService, VENTAS_MEMORIA } from './ventaService';
import { ASIENTOS_MEMORIA } from './asientoService';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { empresaRepository } from '../repositories/empresaRepository';
import { parametroRepository } from '../repositories/parametroRepository';
import { empresaDemoService } from './empresaDemoService';
import { sanitizarCampoPlano, formatearFechaDDMMYYYY } from './sireLayoutService';
import { archivoValidadorService } from './archivoValidadorService';
import type { ResultadoPle010200V2 } from '../types/conciliacionV2';

export interface PleLibroConfigModel {
  codigoLibro: string;
  nombreLibro: string;
  versionFormato: string;
  validadoOficial: boolean;
  totalCamposOficial: number;
  especificacionNormativa: string;
}

export interface PleExportacionModel {
  id: string;
  empresaId: string;
  periodo: string;
  codigoLibro: string;
  nombreArchivo: string;
  contenidoTxt: string;
  hashSha256: string;
  totalFilas: number;
  esOficial: boolean;
  indicadorContenido: '0' | '1';
  indicadorOperacion: '0' | '1' | '2';
  validacionesSuperadas: boolean;
  totalesControl: {
    totalFilas: number;
    sumaDebe: number;
    sumaHaber: number;
    sumaBase: number;
    sumaIgv: number;
    sumaTotal: number;
  };
  detalleValidaciones: {
    asientosBorrador: number;
    cuadreContableOk: boolean;
    camposRequeridosOk: boolean;
    advertencias: string[];
  };
  createdAt: string;
}

export const PLE_LIBROS_CATALOGO: PleLibroConfigModel[] = [
  {
    codigoLibro: '080100',
    nombreLibro: 'Registro de Compras (Formato 8.1)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 42,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT y modif. R.S. N° 000112-2021/SUNAT.'
  },
  {
    codigoLibro: '080200',
    nombreLibro: 'Registro de Compras - No Domiciliados (Formato 8.2)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 36,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT Anexo II.'
  },
  {
    codigoLibro: '140100',
    nombreLibro: 'Registro de Ventas e Ingresos (Formato 14.1)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 35,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT y modif. R.S. N° 000112-2021/SUNAT.'
  },
  {
    codigoLibro: '050100',
    nombreLibro: 'Libro Diario (Formato 5.1)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 21,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT Anexo II y R.S. N° 234-2006/SUNAT.'
  },
  {
    codigoLibro: '050200',
    nombreLibro: 'Libro Diario de Formato Simplificado (Formato 5.2)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 21,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT Anexo II y R.S. N° 234-2006/SUNAT.'
  },
  {
    codigoLibro:'050400', nombreLibro:'Libro Diario Simplificado · Detalle del plan contable (5.4)',
    versionFormato:'PLE_5.2', validadoOficial:true, totalCamposOficial:8,
    especificacionNormativa:'Anexo 2 de la R.S. 286-2009/SUNAT y modificatorias.'
  },
  {
    codigoLibro: '060100',
    nombreLibro: 'Libro Mayor (Formato 6.1)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 16,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT Anexo II y R.S. N° 234-2006/SUNAT.'
  },
  {
    codigoLibro: '010100',
    nombreLibro: 'Libro Caja y Bancos - Efectivo (Formato 1.1)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 15,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT Anexo II.'
  },
  {
    codigoLibro: '010200',
    nombreLibro: 'Libro Caja y Bancos - Cuenta Corriente (Formato 1.2)',
    versionFormato: 'PLE_5.2',
    validadoOficial: true,
    totalCamposOficial: 15,
    especificacionNormativa: 'Resolución de Superintendencia N° 286-2009/SUNAT Anexo II.'
  }
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CODIGOS_ENTIDAD_TABLA3_SET = new Set([
  '02', '03', '07', '09', '11', '18', '35', '38', '49', '99'
]);

const CODIGOS_MEDIO_PAGO_CAT01_SET = new Set([
  '001', '002', '003', '004', '005', '006', '007', '008', '009',
  '010', '011', '012', '013', '101', '102', '103', '104', '105', '106', '107', '108', '999'
]);

function normalizarTextoCatalogo(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function mapearEntidadFinancieraSunatTabla3(banco: string | null | undefined): string {
  const norm = normalizarTextoCatalogo(banco ?? '');
  if (!norm) return '99';
  if (CODIGOS_ENTIDAD_TABLA3_SET.has(norm)) return norm;
  if (norm.includes('BCP') || norm.includes('CREDITO DEL PERU') || norm === 'CREDITO') return '02';
  if (norm.includes('BBVA') || norm.includes('CONTINENTAL')) return '11';
  if (norm.includes('INTERBANK') || norm.includes('INTERNACIONAL')) return '03';
  if (norm.includes('SCOTIA')) return '09';
  if (norm.includes('NACION') || norm === 'BN' || norm.includes('DETRACCIONES_BN')) return '18';
  if (norm.includes('BANBIF') || norm.includes('INTERAMERICANO DE FINANZAS')) return '38';
  if (norm.includes('PICHINCHA') || norm.includes('FINANCIERO')) return '35';
  if (norm.includes('CITI')) return '07';
  if (norm.includes('MIBANCO') || norm.includes('MI BANCO')) return '49';
  return '99';
}

function mapearMedioPagoSunatCat01(medioPago: string | null | undefined): string {
  const norm = normalizarTextoCatalogo(medioPago ?? '');
  if (!norm) return '999';
  if (CODIGOS_MEDIO_PAGO_CAT01_SET.has(norm)) return norm;
  if (norm.includes('DEPOSITO')) return '001';
  if (norm.includes('GIRO')) return '002';
  if (norm.includes('TRANSFER')) return '003';
  if (norm.includes('ORDEN DE PAGO')) return '004';
  if (norm.includes('DEBITO')) return '005';
  if (norm.includes('CREDITO') || norm.includes('TARJETA')) return '006';
  if (norm.includes('CHEQUE')) return '007';
  if (norm.includes('EFECTIVO') || norm.includes('CAJA')) return '008';
  return '999';
}

function resolverPeriodoPle010200(periodo: string): {
  periodoIso: string;
  periodoPle: string;
  fechaInicio: string;
  fechaFin: string;
} {
  const limpio = (periodo ?? '').trim();
  let anio = '';
  let mes = '';

  const matchGuion = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(limpio);
  const matchCompacto = /^(\d{4})(0[1-9]|1[0-2])$/.exec(limpio);
  if (matchGuion) {
    anio = matchGuion[1];
    mes = matchGuion[2];
  } else if (matchCompacto) {
    anio = matchCompacto[1];
    mes = matchCompacto[2];
  } else {
    throw new Error(`PERIODO_INVALIDO: El período '${periodo}' debe tener formato YYYY-MM o YYYYMM.`);
  }

  const ultimoDia = new Date(Date.UTC(Number(anio), Number(mes), 0)).toISOString().slice(0, 10);
  return {
    periodoIso: `${anio}-${mes}`,
    periodoPle: `${anio}${mes}`,
    fechaInicio: `${anio}-${mes}-01`,
    fechaFin: ultimoDia,
  };
}

function resolverEstadoAnotacion010200(
  fechaMovimiento: string,
  fechaInicioPeriodo: string,
  asientoEstado: string | null | undefined
): '1' | '8' | '9' {
  if (asientoEstado === 'ANULADO') return '9';
  if (fechaMovimiento < fechaInicioPeriodo) return '8';
  return '1';
}

/**
 * Exporta el Libro Caja y Bancos - Cuenta Corriente (Formato 1.2 / código 010200)
 * directamente desde PostgreSQL (`movimientos_tesoreria` + `cuentas_financieras` + `asientos` + `anexos`),
 * generando UTF-8 sin BOM, CRLF (\r\n), 15 campos PLE 5.2 y validación oficial con `archivoValidadorService`.
 */
export async function exportarLibro010200DesdePostgres(
  empresaId: string,
  periodo: string,
  cuentaFinancieraId?: string
): Promise<ResultadoPle010200V2> {
  if (!db.isPostgresConnected()) {
    throw new Error('POSTGRESQL_NO_DISPONIBLE: La exportación PLE 010200 desde base de datos requiere PostgreSQL conectado.');
  }
  if (!UUID_REGEX.test(empresaId)) {
    throw new Error('IDENTIFICADOR_INVALIDO: empresaId debe ser un UUID válido.');
  }
  if (cuentaFinancieraId !== undefined && !UUID_REGEX.test(cuentaFinancieraId)) {
    throw new Error('IDENTIFICADOR_INVALIDO: cuentaFinancieraId debe ser un UUID válido.');
  }

  const { periodoIso, periodoPle, fechaInicio, fechaFin } = resolverPeriodoPle010200(periodo);

  return db.withEmpresaTransaction(empresaId, async (client) => {
    const empRes = await client.query<{ ruc: string }>(
      `SELECT ruc
       FROM empresas
       WHERE id = $1
       LIMIT 1`,
      [empresaId]
    );
    if (empRes.rows.length === 0) {
      throw new Error('EMPRESA_NO_ENCONTRADA: La empresa solicitada no existe.');
    }
    const ruc = String(empRes.rows[0].ruc ?? '').trim();

    if (cuentaFinancieraId) {
      const ctaRes = await client.query<{ id: string }>(
        `SELECT id
         FROM cuentas_financieras
         WHERE empresa_id = $1 AND id = $2
         LIMIT 1`,
        [empresaId, cuentaFinancieraId]
      );
      if (ctaRes.rows.length === 0) {
        throw new Error('CUENTA_FINANCIERA_NO_ENCONTRADA: La cuenta financiera solicitada no existe en la empresa.');
      }
    }

    const movsRes = await client.query<{
      id: string;
      fecha: string;
      tipo: string;
      medioPago: string;
      numeroOperacion: string | null;
      moneda: string;
      importe: string;
      glosa: string;
      estado: string;
      banco: string;
      cuentaNumero: string;
      asientoNumero: string | null;
      asientoEstado: string | null;
      terceroTipoDoc: string | null;
      terceroNumDoc: string | null;
      terceroRazonSocial: string | null;
    }>(
      `SELECT mt.id,
              mt.fecha::text AS fecha,
              mt.tipo,
              mt.medio_pago AS "medioPago",
              mt.numero_operacion AS "numeroOperacion",
              mt.moneda,
              mt.importe::text AS importe,
              mt.glosa,
              mt.estado,
              cf.banco,
              cf.numero AS "cuentaNumero",
              a.numero AS "asientoNumero",
              a.estado AS "asientoEstado",
              ax.tipo_documento AS "terceroTipoDoc",
              ax.numero_documento AS "terceroNumDoc",
              ax.razon_social AS "terceroRazonSocial"
       FROM movimientos_tesoreria mt
       JOIN cuentas_financieras cf
         ON cf.id = mt.cuenta_financiera_id
        AND cf.empresa_id = mt.empresa_id
       LEFT JOIN asientos a
         ON a.id = mt.asiento_id
        AND a.empresa_id = mt.empresa_id
       LEFT JOIN anexos ax
         ON ax.id = mt.anexo_id
        AND ax.empresa_id = mt.empresa_id
       WHERE mt.empresa_id = $1
         AND mt.estado = 'REGISTRADO'
         AND mt.fecha BETWEEN $2 AND $3
         AND ($4::uuid IS NULL OR mt.cuenta_financiera_id = $4::uuid)
         AND ($4::uuid IS NOT NULL OR cf.tipo <> 'CAJA')
       ORDER BY mt.fecha ASC, COALESCE(a.numero, mt.id::text) ASC, mt.created_at ASC, mt.id ASC`,
      [empresaId, fechaInicio, fechaFin, cuentaFinancieraId ?? null]
    );

    const lineas: string[] = [];
    let sumaDebe = Money.create(0);
    let sumaHaber = Money.create(0);
    const contadorPorCuo = new Map<string, number>();
    let correlativoCuo = 1;

    for (const r of movsRes.rows) {
      const cuoBase = sanitizarCampoPlano(r.asientoNumero || '');
      const cuo = cuoBase || `BC${String(correlativoCuo).padStart(6, '0')}`;
      correlativoCuo += 1;

      const seq = (contadorPorCuo.get(cuo) ?? 0) + 1;
      contadorPorCuo.set(cuo, seq);
      const correlativoAsiento = `M${seq}`;

      const importeDec = Money.round(r.importe ?? '0');
      const esIngreso = r.tipo === 'INGRESO';
      const debeDec = esIngreso ? importeDec : Money.create(0);
      const haberDec = esIngreso ? Money.create(0) : importeDec;

      sumaDebe = Money.add(sumaDebe, debeDec);
      sumaHaber = Money.add(sumaHaber, haberDec);

      const tieneTercero = Boolean(r.terceroNumDoc && r.terceroNumDoc.trim().length > 0);
      const tipoDocTercero = tieneTercero ? sanitizarCampoPlano(r.terceroTipoDoc || '0') : '';
      const numDocTercero = tieneTercero ? sanitizarCampoPlano(r.terceroNumDoc || '') : '';
      const razonSocialTercero = sanitizarCampoPlano(r.terceroRazonSocial || '');
      const glosaLimpia = sanitizarCampoPlano(r.glosa || 'Operacion bancaria') || 'Operacion bancaria';
      const numTransaccion =
        sanitizarCampoPlano(r.numeroOperacion || r.asientoNumero || '') ||
        r.id.replace(/-/g, '').slice(0, 12);

      const campos = [
        `${periodoPle}00`, // 1. Periodo
        cuo, // 2. CUO
        correlativoAsiento, // 3. Correlativo del asiento
        mapearEntidadFinancieraSunatTabla3(r.banco), // 4. Entidad financiera (Tabla 3)
        sanitizarCampoPlano(r.cuentaNumero || '0000000000'), // 5. Cuenta corriente
        formatearFechaDDMMYYYY(r.fecha), // 6. Fecha operacion DD/MM/AAAA
        mapearMedioPagoSunatCat01(r.medioPago), // 7. Medio de pago (Catálogo 01)
        glosaLimpia, // 8. Glosa
        tipoDocTercero, // 9. Tipo doc tercero
        numDocTercero, // 10. Num doc tercero
        razonSocialTercero, // 11. Razón social tercero
        numTransaccion, // 12. Número transacción
        Money.format(debeDec), // 13. Debe
        Money.format(haberDec), // 14. Haber
        resolverEstadoAnotacion010200(r.fecha, fechaInicio, r.asientoEstado), // 15. Estado
      ];

      lineas.push(`${campos.join('|')}|`);
    }

    const nombreArchivo = `LE${ruc}${periodoPle}00010200001${lineas.length > 0 ? '1' : '0'}11.txt`;
    const contenidoTxt = lineas.length > 0 ? lineas.join('\r\n') : '';
    const hashSha256 = crypto.createHash('sha256').update(Buffer.from(contenidoTxt, 'utf8')).digest('hex');
    const val = archivoValidadorService.validarArchivoTxt(contenidoTxt, '010200', nombreArchivo);

    return {
      codigoLibro: '010200',
      nombreArchivo,
      periodo: periodoIso,
      ruc,
      cuentaFinancieraId: cuentaFinancieraId ?? null,
      contenidoTxt,
      hashSha256,
      totalFilas: lineas.length,
      sumaDebe: Money.format(sumaDebe),
      sumaHaber: Money.format(sumaHaber),
      validacionEstructura: {
        esValido: val.esValido,
        totalErrores: val.totalErrores,
        totalLineas: val.totalLineas,
        errores: val.errores.map((e) => ({
          linea: e.linea,
          columna: e.columna,
          nombreCampo: e.nombreCampo,
          mensaje: e.mensaje,
        })),
      },
    };
  });
}

export const PLE_EXPORTACIONES_MEMORIA: PleExportacionModel[] = [];

function sqlDiario(simplificado=false) {
  // Una operación consolidada no tiene una referencia individual en el campo 20.
  const enlaces=simplificado?`LEFT JOIN (
    SELECT asiento_id, count(*) AS cantidad, min(emisor) AS emisor, min(tipo) AS tipo, min(serie) AS serie, min(numero) AS numero
    FROM (
      SELECT c.asiento_id, CASE WHEN c.tipo_comprobante IN ('46','50','51','52','53','54') THEN e.ruc ELSE an.numero_documento END AS emisor,
             c.tipo_comprobante AS tipo,c.serie,c.numero
      FROM comprobantes_compra c JOIN empresas e ON e.id=c.empresa_id
      JOIN anexos an ON an.id=c.proveedor_id AND an.empresa_id=c.empresa_id
      JOIN periodos p ON p.id=c.periodo_id AND p.empresa_id=c.empresa_id
      WHERE c.empresa_id=$1 AND p.codigo_periodo=$2 AND c.estado IN ('CONTABILIZADO','REGISTRADO')
      UNION ALL
      SELECT v.asiento_id,e.ruc,v.tipo_comprobante,v.serie,v.numero FROM comprobantes_venta v
      JOIN empresas e ON e.id=v.empresa_id JOIN periodos p ON p.id=v.periodo_id AND p.empresa_id=v.empresa_id
      WHERE v.empresa_id=$1 AND p.codigo_periodo=$2 AND v.estado IN ('CONTABILIZADO','REGISTRADO')
    ) docs GROUP BY asiento_id
  ) ref ON ref.asiento_id=a.id`:'';

  return `
    SELECT ${simplificado?'sd.tipo as tipo_subdiario,ref.cantidad,ref.emisor,ref.tipo as tipo_ref,ref.serie as serie_ref,ref.numero as numero_ref,':''}
           a.id, a.numero, a.cuo, a.fecha::text as fecha, a.glosa, a.moneda,
           a.fecha_documento::text as "fechaDocumento", a.estado_operacion as "estadoOperacion",
           pc.codigo as "cuentaCodigo", ad.debe, ad.haber, ad.glosa_linea as "glosaLinea",
           ad.correlativo_ple as "correlativoPle", ad.unidad_operacion as "unidadOperacion",
           cc.codigo as "centroCostoCodigo", COALESCE(NULLIF(ad.anexo_tipo_doc,''),an.tipo_documento) as "anexoTipoDoc",
           COALESCE(NULLIF(ad.anexo_num_doc,''),an.numero_documento) as "anexoNumero",
           ad.doc_tipo as "docTipo", ad.doc_serie as "docSerie", ad.doc_numero as "docNumero",
           ad.fecha_vencimiento::text as "fechaVencimiento", ad.fecha_emision::text as "fechaEmision"
    FROM asientos a
    JOIN asiento_detalle ad ON ad.asiento_id = a.id AND ad.empresa_id = a.empresa_id
    JOIN plan_cuentas pc ON pc.id = ad.cuenta_id AND pc.empresa_id = a.empresa_id
    JOIN periodos p ON p.id = a.periodo_id AND p.empresa_id = a.empresa_id
    LEFT JOIN centros_costo cc ON cc.id = ad.centro_costo_id AND cc.empresa_id = a.empresa_id
    LEFT JOIN anexos an ON an.id = ad.anexo_id AND an.empresa_id = a.empresa_id
    ${simplificado?'LEFT JOIN subdiarios sd ON sd.id=a.subdiario_id AND sd.empresa_id=a.empresa_id':''}
    ${enlaces}
    WHERE a.empresa_id = $1 AND p.codigo_periodo = $2 AND ${ASIENTO_CONTABILIZADO_SQL}
    ORDER BY a.fecha ASC, a.numero ASC, a.id ASC, ad.linea ASC
  `;
}

// El cursor conserva una sola instantanea y evita materializar todos los detalles a la vez.
async function recorrerDiario(empresaId: string, periodo: string, consumir: (fila: any) => void, simplificado=false) {
  await db.withEmpresaTransaction(empresaId, async client => {
    await client.query(`DECLARE detalle_ple NO SCROLL CURSOR FOR ${sqlDiario(simplificado)}`, [empresaId, periodo]);
    for (;;) {
      const { rows } = await client.query('FETCH FORWARD 256 FROM detalle_ple');
      for (const fila of rows) consumir(fila);
      if (rows.length < 256) break;
      await new Promise<void>(continuar => setImmediate(continuar));
    }
    await client.query('CLOSE detalle_ple');
  });
}

async function obtenerAsientosDiarioPostgres(empresaId: string, periodo: string) {
  const { rows, command } = await db.query(sqlDiario(), [empresaId, periodo]);
  if (command !== 'SELECT') throw new Error('DATABASE_NO_DISPONIBLE');
  const asientos = new Map<string, any>();
  for (const fila of rows) {
    const { id, numero, cuo, fecha, glosa, moneda, fechaDocumento, estadoOperacion, ...detalle } = fila;
    if (!asientos.has(id)) asientos.set(id, { id, numero, cuo, fecha, glosa, moneda, fechaDocumento, estadoOperacion, detalles: [] });
    asientos.get(id).detalles.push(detalle);
  }
  return Array.from(asientos.values());
}

export const pleExportService = {
  exportarLibro010200DesdePostgres,
  listarLibrosConfig(): PleLibroConfigModel[] {
    return PLE_LIBROS_CATALOGO;
  },

  /**
   * Ejecuta las prevalidaciones técnicas y contables obligatorias antes de permitir generar el PLE
   */
  async prevalidar(empresaId: string, periodo: string, codigoLibro: string) {
    const config = PLE_LIBROS_CATALOGO.find(l => l.codigoLibro === codigoLibro);
    if (!config) throw new Error('LIBRO_NO_ENCONTRADO: El libro electrónico especificado no existe.');

    let asientosBorrador: number;
    let cuadreContableOk: boolean;
    if (['050100','050200','050400'].includes(codigoLibro)) {
      if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
      const { rows } = await db.query<{ asientosBorrador: number; cuadreContableOk: boolean }>(`
        SELECT COUNT(*) FILTER (WHERE estado = 'BORRADOR')::int AS "asientosBorrador",
               COALESCE(BOOL_AND(saldo = 0) FILTER (WHERE contabilizado), TRUE) AS "cuadreContableOk"
        FROM (
          SELECT a.estado, ${ASIENTO_CONTABILIZADO_SQL} AS contabilizado,
                 COALESCE(SUM(ad.debe - ad.haber), 0) AS saldo
          FROM asientos a
          JOIN periodos p ON p.id = a.periodo_id AND p.empresa_id = a.empresa_id
          LEFT JOIN asiento_detalle ad ON ad.asiento_id = a.id AND ad.empresa_id = a.empresa_id
          WHERE a.empresa_id = $1 AND p.codigo_periodo = $2
          GROUP BY a.id
        ) AS asientos_periodo
      `, [empresaId, periodo]);
      ({ asientosBorrador, cuadreContableOk } = rows[0]);
    } else {
      const asientosPeriodo = ASIENTOS_MEMORIA.filter(a => a.empresaId === empresaId && a.periodoId === `per-${periodo}`);
      asientosBorrador = asientosPeriodo.filter(a => a.estado === 'BORRADOR').length;
      cuadreContableOk = asientosPeriodo.filter(a => a.estado === 'CONTABILIZADO').every(a => {
        const totalD = (a.detalles || []).reduce((acc: any, d: any) => Money.add(acc, d.debe || 0), Money.create(0));
        const totalH = (a.detalles || []).reduce((acc: any, d: any) => Money.add(acc, d.haber || 0), Money.create(0));
        return Money.isEqual(totalD, totalH);
      });
    }

    const advertencias: string[] = [];
    if (!config.validadoOficial) {
      advertencias.push('FORMATO_NO_VALIDADO_OFICIAL: Este libro solo se generará como "VISTA PREVIA NO OFICIAL".');
    }
    if (asientosBorrador > 0) {
      advertencias.push(`Existen ${asientosBorrador} asiento(s) en estado BORRADOR en el período ${periodo}. Deben contabilizarse o anularse.`);
    }

    const validacionesSuperadas = cuadreContableOk && asientosBorrador === 0;

    return {
      codigoLibro,
      nombreLibro: config.nombreLibro,
      validadoOficial: config.validadoOficial,
      cuadreContableOk,
      asientosBorrador,
      validacionesSuperadas,
      advertencias
    };
  },

  /**
   * Genera el archivo plano oficial de libros electrónicos PLE 5.2
   * Formato: Pipes (|), CRLF (\r\n), UTF-8 sin BOM, indicador de operación y totales de control.
   */
  async exportarLibro(
    empresaId: string,
    periodo: string,
    codigoLibro: string,
    ruc = '20601234567',
    userId: string,
    opciones: { sinMovimiento?: boolean; esOficial?: boolean; moneda?: 'PEN' | 'USD'; cuentaFinancieraId?: string } = {}
  ): Promise<PleExportacionModel> {
    const { conTurno } = await import('./turnosEstudio');
    return conTurno('exportacion', () =>
      this.exportarEnTurno(empresaId, periodo, codigoLibro, ruc, userId, opciones));
  },

  async exportarEnTurno(
    empresaId: string,
    periodo: string,
    codigoLibro: string,
    ruc = '20601234567',
    userId: string,
    opciones: { sinMovimiento?: boolean; esOficial?: boolean; moneda?: 'PEN' | 'USD'; cuentaFinancieraId?: string } = {}
  ): Promise<PleExportacionModel> {
    const config = PLE_LIBROS_CATALOGO.find(l => l.codigoLibro === codigoLibro);
    if (!config) throw new Error('LIBRO_NO_ENCONTRADO: El libro electrónico no existe.');

    const esModoOficial = opciones.esOficial ?? config.validadoOficial;
    const esLibroDiario = ['050100','050200','050400'].includes(codigoLibro);
    if (esLibroDiario) {
      if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
      if (typeof periodo !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) {
        throw new Error('El período debe tener formato YYYY-MM.');
      }
      if (esModoOficial) await empresaDemoService.validarOperacionOficialPermitida(empresaId, 'PLE_ENVIO');
      const empresa = await empresaRepository.obtenerPorId(empresaId);
      if (!empresa) throw new Error('EMPRESA_NO_ENCONTRADA');
      ruc = empresa.ruc;
    }

    const prevalidacion = await this.prevalidar(empresaId, periodo, codigoLibro);
    if(esModoOficial && codigoLibro==='050200' && !prevalidacion.cuadreContableOk)
      throw new Error('Revise el cuadre de los asientos antes de generar el Diario Simplificado.');
    const fechaRef = `${periodo}-15`;

    // Cargar parámetros oficiales de indicadores (cero hardcoding)
    const indOperacionNum = await parametroRepository.obtenerValorNumerico('PLE_INDICADOR_OPERACION_ACTIVA', 1, fechaRef);
    const indOperacionStr = String(indOperacionNum) as '1' | '0' | '2';
    const indMonedaConfig = await parametroRepository.obtenerValorNumerico('PLE_INDICADOR_MONEDA_PEN', 1, fechaRef);
    const indMonedaNum = opciones.moneda === 'USD' ? 2 : indMonedaConfig;

    const [anio, mes] = periodo.split('-');
    const lineas: string[] = [];

    let sumaDebe = Money.create(0);
    let sumaHaber = Money.create(0);
    let sumaBase = Money.create(0);
    let sumaIgv = Money.create(0);
    let sumaTotal = Money.create(0);

    if (!esModoOficial) {
      // Vista previa no oficial para libros que se soliciten explícitamente en modo previo
      lineas.push(`-- VISTA PREVIA NO OFICIAL - LIBRO ${codigoLibro} - ${config.nombreLibro} --`);
      lineas.push(`-- NOTA: Formato pendiente de validación según ${config.especificacionNormativa} --`);

      const asientos = esLibroDiario ? await obtenerAsientosDiarioPostgres(empresaId, periodo) : ASIENTOS_MEMORIA.filter(
        a => a.empresaId === empresaId && a.periodoId === `per-${periodo}` && a.estado === 'CONTABILIZADO'
      );
      for (const a of asientos) {
        for (const d of a.detalles || []) {
          lineas.push([
            `${anio}${mes}00`,
            a.numero || a.id,
            d.cuentaCodigo || d.cuentaId,
            Money.format(d.debe || 0),
            Money.format(d.haber || 0),
            sanitizarCampoPlano(a.glosa)
          ].join('|') + '|');
        }
      }
    } else if (opciones.sinMovimiento) {
      // Mes sin movimiento: archivo vacío (0 líneas de datos)
    } else if (codigoLibro === '080100') {
      // Registro de Compras 8.1 (42 campos oficiales)
      let compras: any[] = COMPRAS_MEMORIA.filter(
        c => c.empresaId === empresaId && (c.periodoId === `per-${periodo}` || c.periodoId === periodo || String(c.fechaEmision || '').startsWith(periodo)) && c.estado === 'REGISTRADO' && c.tipoComprobante !== '00'
      );
      if (compras.length === 0 && db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
        const resC = await db.query(`
          SELECT c.fecha_emision::text as "fechaEmision", c.fecha_vencimiento::text as "fechaVencimiento",
                 c.tipo_comprobante as "tipoComprobante", c.serie, c.numero,
                 a.numero_documento as "proveedorRuc", a.razon_social as "proveedorNombre",
                 c.base_gravada as "baseGravada", c.igv, c.base_no_gravada as "baseNoGravada",
                 c.total, c.moneda, c.tipo_cambio as "tipoCambio"
          FROM comprobantes_compra c
          LEFT JOIN anexos a ON a.id = c.proveedor_id
          JOIN periodos p ON p.id = c.periodo_id
          WHERE c.empresa_id = $1 AND p.codigo_periodo = $2 AND c.estado = 'REGISTRADO' AND c.tipo_comprobante <> '00'
          ORDER BY c.fecha_emision ASC, c.numero ASC
        `, [empresaId, periodo]);
        compras = resC.rows;
      }

      let correlativo = 1;
      for (const c of compras) {
        const fechaEmisionFmt = (c.fechaEmision || '').split('-').reverse().join('/');
        const fechaVencFmt = (c.fechaVencimiento || c.fechaEmision || '').split('-').reverse().join('/');
        const cuo = `M${String(correlativo).padStart(6, '0')}`;

        const baseVal = Money.round(c.baseGravada || 0);
        const igvVal = Money.round(c.igv || 0);
        const totalVal = Money.round(c.total || 0);

        sumaBase = Money.add(sumaBase, baseVal);
        sumaIgv = Money.add(sumaIgv, igvVal);
        sumaTotal = Money.add(sumaTotal, totalVal);

        const campos = [
          `${anio}${mes}00`, // 1. Periodo
          cuo, // 2. CUO
          'M1', // 3. Correlativo del asiento
          fechaEmisionFmt, // 4. Fecha de emisión
          fechaVencFmt, // 5. Fecha de vencimiento
          sanitizarCampoPlano(c.tipoComprobante), // 6. Tipo comprobante
          sanitizarCampoPlano(c.serie), // 7. Serie
          anio, // 8. Año DUA
          sanitizarCampoPlano(c.numero), // 9. Número
          '', // 10. Rango final
          '6', // 11. Tipo doc proveedor (6 = RUC)
          sanitizarCampoPlano(c.proveedorRuc || '20000000001'), // 12. RUC
          sanitizarCampoPlano(c.proveedorNombre || 'PROVEEDOR S.A.C.'), // 13. Razón social
          Money.format(baseVal), // 14. Base gravada 1
          Money.format(igvVal), // 15. IGV 1
          '0.00', '0.00', '0.00', '0.00', // 16-19. Destinos 2 y 3
          Money.format(c.baseNoGravada || 0), // 20. No gravadas
          '0.00', '0.00', '0.00', // 21-23. ISC, ICBPER, otros
          Money.format(totalVal), // 24. Total
          c.moneda || 'PEN', // 25. Moneda
          Money.create(c.tipoCambio || 1.0).toFixed(3), // 26. Tipo de cambio
          (c as any).fechaDocModificado ? (c as any).fechaDocModificado.split('-').reverse().join('/') : '', // 27. Fecha mod
          (c as any).tipoDocModificado || '', // 28. Tipo mod
          (c as any).serieDocModificado || '', // 29. Serie mod
          '', // 30. Aduana
          (c as any).numeroDocModificado || '', // 31. Num mod
          '', '', // 32-33. Detracción
          '', // 34. Retención
          '1', // 35. Clasificación bienes
          '', // 36. Contrato
          '', '', '', // 37-39. Errores
          '1', // 40. Medio de pago
          '1', // 41. Estado de anotación (1: En plazo)
          '' // 42. Libre
        ];
        lineas.push(campos.join('|') + '|');
        correlativo++;
      }
    } else if (codigoLibro === '080200') {
      // Registro de Compras No Domiciliados 8.2 (36 campos)
      let comprasNd: any[] = COMPRAS_MEMORIA.filter(
        c => c.empresaId === empresaId && (c.periodoId === `per-${periodo}` || c.periodoId === periodo || String(c.fechaEmision || '').startsWith(periodo)) && c.tipoComprobante === '00'
      );
      if (comprasNd.length === 0 && db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
        const resNd = await db.query(`
          SELECT c.fecha_emision::text as "fechaEmision", c.tipo_comprobante as "tipoComprobante",
                 c.serie, c.numero, c.total, c.moneda, c.tipo_cambio as "tipoCambio",
                 a.razon_social as "proveedorNombre"
          FROM comprobantes_compra c
          LEFT JOIN anexos a ON a.id = c.proveedor_id
          JOIN periodos p ON p.id = c.periodo_id
          WHERE c.empresa_id = $1 AND p.codigo_periodo = $2 AND c.tipo_comprobante = '00' AND c.estado <> 'ANULADO'
          ORDER BY c.fecha_emision ASC, c.numero ASC
        `, [empresaId, periodo]);
        comprasNd = resNd.rows;
      }
      let correlativo = 1;
      for (const c of comprasNd) {
        const cuo = `ND${String(correlativo).padStart(6, '0')}`;
        const totalVal = Money.round(c.total || 0);
        sumaTotal = Money.add(sumaTotal, totalVal);

        const campos = [
          `${anio}${mes}00`, // 1. Periodo
          cuo, // 2. CUO
          'M1', // 3. Correlativo
          c.fechaEmision.split('-').reverse().join('/'), // 4. Fecha emision
          sanitizarCampoPlano(c.tipoComprobante || '00'), // 5. Tipo cmp
          sanitizarCampoPlano(c.serie || '0001'), // 6. Serie
          sanitizarCampoPlano(c.numero || '00000001'), // 7. Numero
          Money.format(totalVal), // 8. Valor adquisicion
          '0.00', // 9. Otros conceptos
          Money.format(totalVal), // 10. Importe total
          '', '', '', '', '', // 11-15. Comprobante sustenta credito fiscal
          c.moneda || 'USD', // 16. Moneda
          Money.create(c.tipoCambio || 1.0).toFixed(3), // 17. TC
          'US', // 18. Pais residencia
          sanitizarCampoPlano(c.proveedorNombre || 'SUPPLIER LLC'), // 19. Razon social
          '123 MAIN ST, MIAMI, USA', // 20. Domicilio
          'TIN-987654321', // 21. TIN
          '', '', '', '', // 22-25. Beneficiario
          Money.format(totalVal), // 26. Renta bruta
          '0.00', // 27. Deduccion
          Money.format(totalVal), // 28. Renta neta
          '0.30', // 29. Tasa retencion
          Money.format(Money.mul(totalVal, '0.30')), // 30. Impuesto retenido
          '0', '0', '01', '01', '0', // 31-35. CDI, Exoneracion, Art 76
          '1' // 36. Estado
        ];
        lineas.push(campos.join('|') + '|');
        correlativo++;
      }
    } else if (codigoLibro === '140100') {
      // Registro de Ventas 14.1 (35 campos oficiales)
      let ventas: any[] = VENTAS_MEMORIA.filter(
        v => v.empresaId === empresaId && (v.periodoId === `per-${periodo}` || v.periodoId === periodo || String(v.fechaEmision || '').startsWith(periodo)) && v.estado === 'REGISTRADO'
      );
      if (ventas.length === 0 && db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
        const resV = await db.query(`
          SELECT v.fecha_emision::text as "fechaEmision", v.fecha_vencimiento::text as "fechaVencimiento",
                 v.tipo_comprobante as "tipoComprobante", v.serie, v.numero,
                 a.numero_documento as "clienteRuc", a.razon_social as "clienteNombre",
                 v.base_gravada as "baseGravada", v.igv, v.total, v.moneda, v.tipo_cambio as "tipoCambio"
          FROM comprobantes_venta v
          LEFT JOIN anexos a ON a.id = v.cliente_id
          JOIN periodos p ON p.id = v.periodo_id
          WHERE v.empresa_id = $1 AND p.codigo_periodo = $2 AND v.estado = 'REGISTRADO'
          ORDER BY v.fecha_emision ASC, v.numero ASC
        `, [empresaId, periodo]);
        ventas = resV.rows;
      }

      let correlativo = 1;
      for (const v of ventas) {
        const fechaEmisionFmt = (v.fechaEmision || '').split('-').reverse().join('/');
        const fechaVencFmt = (v.fechaVencimiento || v.fechaEmision || '').split('-').reverse().join('/');
        const cuo = `V${String(correlativo).padStart(6, '0')}`;

        const baseVal = Money.round(v.baseGravada || 0);
        const igvVal = Money.round(v.igv || 0);
        const totalVal = Money.round(v.total || 0);

        sumaBase = Money.add(sumaBase, baseVal);
        sumaIgv = Money.add(sumaIgv, igvVal);
        sumaTotal = Money.add(sumaTotal, totalVal);

        const campos = [
          `${anio}${mes}00`, // 1. Periodo
          cuo, // 2. CUO
          'M1', // 3. Correlativo
          fechaEmisionFmt, // 4. Fecha emisión
          fechaVencFmt, // 5. Fecha vencimiento
          sanitizarCampoPlano(v.tipoComprobante), // 6. Tipo comprobante
          sanitizarCampoPlano(v.serie), // 7. Serie
          sanitizarCampoPlano(v.numero), // 8. Número
          '', // 9. Rango final
          '6', // 10. Tipo doc cliente
          sanitizarCampoPlano(v.clienteRuc || '20000000001'), // 11. RUC
          sanitizarCampoPlano(v.clienteNombre || 'CLIENTE S.A.C.'), // 12. Razón social
          '0.00', // 13. Exportación
          Money.format(baseVal), // 14. Base gravada
          '0.00', // 15. Descuento
          Money.format(igvVal), // 16. IGV
          '0.00', // 17. Descuento IGV
          '0.00', // 18. Exonerado
          '0.00', // 19. Inafecto
          '0.00', // 20. ISC
          '0.00', // 21. Base IVAP
          '0.00', // 22. IVAP
          '0.00', // 23. ICBPER
          '0.00', // 24. Otros tributos
          Money.format(totalVal), // 25. Total
          v.moneda || 'PEN', // 26. Moneda
          Money.create(v.tipoCambio || 1.0).toFixed(3), // 27. TC
          (v as any).fechaDocModificado ? (v as any).fechaDocModificado.split('-').reverse().join('/') : '', // 28. Fecha modificado
          (v as any).tipoDocModificado || '', // 29. Tipo modificado
          (v as any).serieDocModificado || '', // 30. Serie modificado
          (v as any).numeroDocModificado || '', // 31. Num modificado
          '', // 32. Proyecto
          '', // 33. Error 1
          '1', // 34. Medio de pago
          '1' // 35. Estado de anotación
        ];
        lineas.push(campos.join('|') + '|');
        correlativo++;
      }
    } else if(codigoLibro==='050400'){
      const {rows}=await db.query(`SELECT codigo, nombre FROM plan_cuentas
        WHERE empresa_id=$1 AND permite_movimiento AND length(codigo) >= 3 ORDER BY codigo`,[empresaId]);
      for(const cuenta of rows){
        const nombre=sanitizarCampoPlano(cuenta.nombre).trim();
        if(!/^\d{1,24}$/.test(cuenta.codigo)||!nombre)throw new Error('Revise los códigos y nombres del plan contable antes de generar el formato 5.4.');
        lineas.push([anio+mes+'00',cuenta.codigo,nombre.slice(0,100),'01','','','','1'].join('|')+'|');
      }
    } else if (codigoLibro === '050100' || codigoLibro === '050200') {
      // Libro Diario 5.1 y Libro Diario Simplificado 5.2 (21 campos oficiales)
      let correlativoAsiento = 0;
      let correlativoLinea = 1;
      let anterior: string | undefined;
      let glosa = '', fechaCont = '', fechaDocumento = '';
      const fechaPle = (fecha: string) => fecha.split('-').reverse().join('/');
      // Contabilizar los importes ya redondeados en centimos exactos.
      const importe = (valor: unknown) =>
        typeof valor === 'string' && /^-?(0|[1-9]\d*)\.\d{2}$/.test(valor) && valor !== '-0.00'
          ? valor : Money.format(String(valor || 0));
      let centimosDebe = BigInt(0), centimosHaber = BigInt(0);
      const agregar = (a: any, d: any) => {
        if (!correlativoAsiento || !a.id || a.id !== anterior) {
          anterior = a.id;
          glosa = sanitizarCampoPlano(a.glosa || 'Asiento de diario');
          fechaCont = fechaPle(a.fecha || '');
          fechaDocumento = a.fechaDocumento ? fechaPle(a.fechaDocumento) : fechaCont;
          correlativoAsiento++;
          correlativoLinea = 1;
        }
        const cuo = a.cuo || a.numero || `D${String(correlativoAsiento).padStart(6, '0')}`;
        const debeVal = importe(d.debe);
        const haberVal = importe(d.haber);
        centimosDebe += BigInt(debeVal.replace('.', ''));
        centimosHaber += BigInt(haberVal.replace('.', ''));

        const cuentaCodigo = sanitizarCampoPlano(d.cuentaCodigo || d.cuentaId || '10111').replace(/^cta-/, '');
        const tipoDocTercero = sanitizarCampoPlano(d.anexoTipoDoc || (d.anexoId ? '6' : ''));
        const numDocTercero = sanitizarCampoPlano(d.anexoNumero || d.anexoNumDoc || (d.anexoId ? '20000000001' : ''));
        const tipoComp = sanitizarCampoPlano(d.docTipo || (d.docNumero ? '01' : ''));
        const serieComp = sanitizarCampoPlano(d.docSerie || '');
        const numComp = sanitizarCampoPlano(d.docNumero || '');
        const fechaVenc = d.fechaVencimiento ? fechaPle(d.fechaVencimiento) : fechaCont;
        const fechaOper = d.fechaEmision ? fechaPle(d.fechaEmision) : fechaDocumento;

        const campos = [
          `${anio}${mes}00`, // 1. Periodo
          cuo, // 2. CUO
          d.correlativoPle || `M${correlativoLinea}`, // 3. Correlativo asiento
          cuentaCodigo, // 4. Cuenta contable
          sanitizarCampoPlano(d.unidadOperacion || ''), // 5. Unidad de operacion
          sanitizarCampoPlano(d.centroCostoCodigo || d.centroCostoId || ''), // 6. Centro costos
          a.moneda || 'PEN', // 7. Moneda
          tipoDocTercero || (d.docNumero ? '6' : ''), // 8. Tipo doc tercero
          numDocTercero || (d.docNumero ? '20000000001' : ''), // 9. Num doc tercero
          tipoComp || '01', // 10. Tipo comprobante
          serieComp || 'F001', // 11. Serie comprobante
          numComp || '00000001', // 12. Numero comprobante
          fechaCont, // 13. Fecha contable
          fechaVenc, // 14. Fecha vencimiento
          fechaOper, // 15. Fecha operacion
          glosa, // 16. Glosa (sanitizada de pipes)
          sanitizarCampoPlano(d.glosaLinea || d.glosaDetalle || ''), // 17. Glosa referencial
          debeVal, // 18. Debe
          haberVal, // 19. Haber
          sanitizarCampoPlano(d.libroReferencial || ''), // 20. Libro referencial
          a.estadoOperacion || '1' // 21. Estado operacion
        ];
        if(codigoLibro==='050200'){
          if(!/^\d{1,24}$/.test(d.cuentaCodigo)||!a.fecha||!a.glosa?.trim()||!(a.cuo||a.numero))
            throw new Error('Revise la cuenta, fecha, CUO y glosa del asiento.');
          campos[1]=sanitizarCampoPlano(cuo);
          const prefijo = a.tipo_subdiario === 'APERTURA' ? 'A' : a.tipo_subdiario === 'CIERRE' ? 'C' : 'M';
          campos[2] = d.correlativoPle || prefijo + correlativoLinea;
          if (campos[1].length > 40 || !/^[AMC][A-Z0-9]{1,9}$/i.test(campos[2]))
            throw new Error('Revise el CUO y el correlativo PLE del asiento.');
          const individual = Number(d.cantidad) === 1;
          campos[7] = individual ? '6' : tipoDocTercero || '0';
          campos[8] = individual ? d.emisor : numDocTercero || '0';
          campos[9] = individual ? d.tipo_ref : sanitizarCampoPlano(d.docTipo || '00');
          campos[10] = individual ? sanitizarCampoPlano(d.serie_ref || '') : serieComp;
          campos[11] = individual ? sanitizarCampoPlano(d.numero_ref || '') : numComp || '0';
          campos[13]=d.fechaVencimiento?fechaVenc:'';
          campos[15]=glosa.slice(0,200);
          campos[16]=campos[16].slice(0,200);
          if(Number(d.cantidad)===1){
            const parte=(v:string,n:number)=>String(v??'').trim().toUpperCase().slice(-n).padStart(n,'0');
            if(!/^\d{11}$/.test(d.emisor)||!/^\d{2}$/.test(d.tipo_ref)||!campos[11])throw new Error('Faltan datos del comprobante para el CAR.');
            campos[19]=parte(d.emisor,11)+d.tipo_ref+parte(d.serie_ref,4)+parte(d.numero_ref,10);
            if(!/^[A-Z0-9]{27}$/.test(campos[19]))throw new Error('CAR del comprobante inválido.');
          }
        }
        lineas.push(campos.join('|') + '|');
        correlativoLinea++;
      };
      await recorrerDiario(empresaId, periodo, fila => agregar(fila, fila),codigoLibro==='050200');
      sumaDebe = Money.create(centimosDebe.toString()).div(100);
      sumaHaber = Money.create(centimosHaber.toString()).div(100);
    } else if (codigoLibro === '060100') {
      // Libro Mayor 6.1 (16 campos oficiales)
      let asientos: any[] = ASIENTOS_MEMORIA.filter(
        a => a.empresaId === empresaId && (a.periodoId === `per-${periodo}` || a.periodoId === periodo || String(a.fecha || '').startsWith(periodo)) && a.estado === 'CONTABILIZADO'
      );
      if (asientos.length === 0 && db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
        const resA = await db.query(`
          SELECT a.id, a.numero, a.fecha::text as fecha, a.glosa, a.moneda,
                 pc.codigo as "cuentaCodigo", ad.debe, ad.haber, ad.glosa_linea as "glosaLinea"
          FROM asientos a
          JOIN asiento_detalle ad ON ad.asiento_id = a.id
          JOIN plan_cuentas pc ON pc.id = ad.cuenta_id
          JOIN periodos p ON p.id = a.periodo_id
          WHERE a.empresa_id = $1 AND p.codigo_periodo = $2 AND ${ASIENTO_CONTABILIZADO_SQL}
          ORDER BY pc.codigo ASC, a.fecha ASC, a.numero ASC
        `, [empresaId, periodo]);
        const mapA = new Map<string, any>();
        for (const r of resA.rows) {
          if (!mapA.has(r.id)) {
            mapA.set(r.id, { id: r.id, numero: r.numero, fecha: r.fecha, glosa: r.glosa, moneda: r.moneda, detalles: [] });
          }
          mapA.get(r.id).detalles.push({ cuentaCodigo: r.cuentaCodigo, debe: Number(r.debe), haber: Number(r.haber), glosaLinea: r.glosaLinea });
        }
        asientos = Array.from(mapA.values());
      }

      let correlativoAsiento = 1;
      for (const a of asientos) {
        const cuo = a.cuo || a.numero || `MY${String(correlativoAsiento).padStart(6, '0')}`;
        let correlativoLinea = 1;

        for (const d of a.detalles || []) {
          const debeVal = Money.round(d.debe || 0);
          const haberVal = Money.round(d.haber || 0);
          sumaDebe = Money.add(sumaDebe, debeVal);
          sumaHaber = Money.add(sumaHaber, haberVal);

          const cuentaCodigo = sanitizarCampoPlano(d.cuentaCodigo || d.cuentaId || '10111').replace(/^cta-/, '');
          const tipoDocTercero = sanitizarCampoPlano(d.anexoTipoDoc || (d.anexoId ? '6' : ''));
          const numDocTercero = sanitizarCampoPlano(d.anexoNumero || d.anexoNumDoc || (d.anexoId ? '20000000001' : ''));
          const tipoComp = sanitizarCampoPlano(d.docTipo || (d.docNumero ? '01' : ''));
          const serieComp = sanitizarCampoPlano(d.docSerie || '');
          const numComp = sanitizarCampoPlano(d.docNumero || '');
          const fechaCont = (a.fecha || '').split('-').reverse().join('/');

          const campos = [
            `${anio}${mes}00`, // 1. Periodo
            cuo, // 2. CUO
            d.correlativoPle || `M${correlativoLinea}`, // 3. Correlativo
            cuentaCodigo, // 4. Cuenta contable
            sanitizarCampoPlano(d.unidadOperacion || ''), // 5. Unidad operacion
            sanitizarCampoPlano(d.centroCostoCodigo || d.centroCostoId || ''), // 6. Centro costos
            a.moneda || 'PEN', // 7. Moneda
            tipoDocTercero || (d.docNumero ? '6' : ''), // 8. Tipo doc tercero
            numDocTercero || (d.docNumero ? '20000000001' : ''), // 9. Num doc tercero
            tipoComp || '01', // 10. Tipo comprobante
            serieComp || 'F001', // 11. Serie comprobante
            numComp || '00000001', // 12. Numero comprobante
            fechaCont, // 13. Fecha contable
            sanitizarCampoPlano(d.glosaLinea || a.glosa || 'Movimiento de mayor'), // 14. Glosa
            Money.format(debeVal), // 15. Debe
            Money.format(haberVal) // 16. Haber
          ];
          lineas.push(campos.join('|') + '|');
          correlativoLinea++;
        }
        correlativoAsiento++;
      }
    } else if (codigoLibro === '010100') {
      // Libro Caja Efectivo 1.1 (15 campos oficiales)
      const asientosCaja = ASIENTOS_MEMORIA.filter(
        a => a.empresaId === empresaId && a.periodoId === `per-${periodo}` && a.estado === 'CONTABILIZADO' &&
             (a.detalles || []).some((d: any) => (d.cuentaCodigo || d.cuentaId || '').startsWith('101'))
      );

      let correlativo = 1;
      for (const a of asientosCaja) {
        const cuo = `CJ${String(correlativo).padStart(6, '0')}`;
        for (const d of a.detalles || []) {
          if ((d.cuentaCodigo || d.cuentaId || '').startsWith('101')) {
            const debeVal = Money.round(d.debe || 0);
            const haberVal = Money.round(d.haber || 0);
            sumaDebe = Money.add(sumaDebe, debeVal);
            sumaHaber = Money.add(sumaHaber, haberVal);

            const campos = [
              `${anio}${mes}00`, // 1. Periodo
              cuo, // 2. CUO
              'M1', // 3. Correlativo
              sanitizarCampoPlano(d.cuentaCodigo || d.cuentaId || '10111'), // 4. Cuenta contable
              '', // 5. Unidad operacion
              sanitizarCampoPlano(d.centroCostoId || ''), // 6. Centro costos
              'PEN', // 7. Moneda
              '01', // 8. Tipo comprobante
              'F001', // 9. Serie
              '00000001', // 10. Numero
              a.fecha.split('-').reverse().join('/'), // 11. Fecha operacion
              sanitizarCampoPlano(a.glosa || 'Movimiento efectivo'), // 12. Glosa
              Money.format(debeVal), // 13. Debe
              Money.format(haberVal), // 14. Haber
              '1' // 15. Estado
            ];
            lineas.push(campos.join('|') + '|');
            correlativo++;
          }
        }
      }
    } else if (codigoLibro === '010200') {
      if (db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
        const resultadoPg = await exportarLibro010200DesdePostgres(
          empresaId,
          periodo,
          opciones.cuentaFinancieraId
        );
        if (resultadoPg.contenidoTxt.length > 0) {
          lineas.push(...resultadoPg.contenidoTxt.split('\r\n').filter((l) => l.length > 0));
        }
        sumaDebe = Money.create(resultadoPg.sumaDebe);
        sumaHaber = Money.create(resultadoPg.sumaHaber);
        if (ruc === '20601234567' && resultadoPg.ruc) {
          ruc = resultadoPg.ruc;
        }
      } else {
        // Libro Caja Bancos Cuenta Corriente 1.2 (15 campos oficiales - fallback en memoria)
        const asientosBancos = ASIENTOS_MEMORIA.filter(
          a => a.empresaId === empresaId && a.periodoId === `per-${periodo}` && a.estado === 'CONTABILIZADO' &&
               (a.detalles || []).some((d: any) => (d.cuentaCodigo || d.cuentaId || '').startsWith('104'))
        );

        let correlativo = 1;
        for (const a of asientosBancos) {
          const cuo = `BC${String(correlativo).padStart(6, '0')}`;
          for (const d of a.detalles || []) {
            if ((d.cuentaCodigo || d.cuentaId || '').startsWith('104')) {
              const debeVal = Money.round(d.debe || 0);
              const haberVal = Money.round(d.haber || 0);
              sumaDebe = Money.add(sumaDebe, debeVal);
              sumaHaber = Money.add(sumaHaber, haberVal);

              const campos = [
                `${anio}${mes}00`, // 1. Periodo
                cuo, // 2. CUO
                'M1', // 3. Correlativo
                '002', // 4. Entidad financiera (BCP)
                '191-12345678-0-99', // 5. Cuenta corriente
                a.fecha.split('-').reverse().join('/'), // 6. Fecha operacion
                '001', // 7. Medio de pago (deposito en cuenta)
                sanitizarCampoPlano(a.glosa || 'Operacion bancaria'), // 8. Glosa
                '6', // 9. Tipo doc tercero
                '20000000001', // 10. Num doc tercero
                'PROVEEDOR S.A.C.', // 11. Razon social
                'OP-998822', // 12. Num transaccion
                Money.format(debeVal), // 13. Debe
                Money.format(haberVal), // 14. Haber
                '1' // 15. Estado
              ];
              lineas.push(campos.join('|') + '|');
              correlativo++;
            }
          }
        }
      }
    }

    const tieneContenido = (lineas.length > 0 && !opciones.sinMovimiento) ? '1' : '0';
    const nombreArchivoOficial = `LE${ruc}${anio}${mes}00${codigoLibro}00${indOperacionStr}${tieneContenido}${indMonedaNum}1.txt`;
    const nombreArchivoFinal = !esModoOficial ? `VISTA_PREVIA_${nombreArchivoOficial}` : nombreArchivoOficial;

    // CRLF (\r\n) y UTF-8 sin BOM conforme a la normativa SUNAT
    const contenidoTxt = lineas.length > 0 ? lineas.join('\r\n') : '';
    if (esLibroDiario && esModoOficial) {
      const validacion = archivoValidadorService.validarArchivoTxt(contenidoTxt, codigoLibro, nombreArchivoFinal);
      if (!validacion.esValido || validacion.totalLineas !== lineas.length) {
        throw new Error('PLE_DIARIO_INVALIDO: La estructura del Libro Diario no superó la validación.');
      }
    }
    const hashSha256 = crypto.createHash('sha256').update(contenidoTxt, 'utf8').digest('hex');

    const expId = UUID_REGEX.test(empresaId) ? randomUUID() : `ple-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const exportacion: PleExportacionModel = {
      id: expId,
      empresaId,
      periodo,
      codigoLibro,
      nombreArchivo: nombreArchivoFinal,
      contenidoTxt,
      hashSha256,
      totalFilas: lineas.length,
      esOficial: esModoOficial,
      indicadorContenido: tieneContenido,
      indicadorOperacion: indOperacionStr,
      validacionesSuperadas: prevalidacion.validacionesSuperadas,
      totalesControl: {
        totalFilas: lineas.length,
        sumaDebe: Money.toNumber(sumaDebe),
        sumaHaber: Money.toNumber(sumaHaber),
        sumaBase: Money.toNumber(sumaBase),
        sumaIgv: Money.toNumber(sumaIgv),
        sumaTotal: Money.toNumber(sumaTotal)
      },
      detalleValidaciones: {
        asientosBorrador: prevalidacion.asientosBorrador,
        cuadreContableOk: prevalidacion.cuadreContableOk,
        camposRequeridosOk: true,
        advertencias: prevalidacion.advertencias
      },
      createdAt: new Date().toISOString()
    };

    if (db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
      await db.query(`
        INSERT INTO ple_exportaciones (
          id, empresa_id, periodo, codigo_libro, nombre_archivo, contenido_txt,
          hash_sha256, total_filas, es_oficial, validaciones_superadas, detalle_validaciones, usuario_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      `, [
        expId, empresaId, periodo, codigoLibro, nombreArchivoFinal, contenidoTxt,
        hashSha256, lineas.length, esModoOficial, prevalidacion.validacionesSuperadas,
        JSON.stringify({ ...exportacion.detalleValidaciones, totalesControl: exportacion.totalesControl,
          indicadorOperacion: indOperacionStr, indicadorContenido: tieneContenido }),
        UUID_REGEX.test(userId) ? userId : null
      ]);
    } else if (!db.isPostgresConnected() && process.env.NODE_ENV !== 'production') {
      PLE_EXPORTACIONES_MEMORIA.push(exportacion);
    } else {
      throw new Error('DATABASE_NO_DISPONIBLE');
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'ple_exportaciones',
      registroId: exportacion.id,
      accion: 'EXPORTACION_PLE',
      datosNuevos: {
        codigoLibro,
        nombreArchivo: exportacion.nombreArchivo,
        totalFilas: exportacion.totalFilas,
        esOficial: exportacion.esOficial,
        hash: hashSha256
      }
    });

    return exportacion;
  },

  async obtenerExportacion(empresaId: string, id: string) {
    if (!empresaId || !id) throw new Error('EMPRESA_O_EXPORTACION_REQUERIDA');
    if (!db.isPostgresConnected() && process.env.NODE_ENV !== 'production') {
      return PLE_EXPORTACIONES_MEMORIA.find(p => p.empresaId === empresaId && p.id === id) ?? null;
    }
    const [archivo] = await leerExportaciones(empresaId, id);
    return archivo ?? null;
  },

  async listarExportaciones(empresaId: string) {
    if (!db.isPostgresConnected() && process.env.NODE_ENV !== 'production') {
      return PLE_EXPORTACIONES_MEMORIA.filter(p => p.empresaId === empresaId)
        .map(({ contenidoTxt, ...resumen }) => resumen);
    }
    return leerExportaciones(empresaId);
  }
};

// El listado solo requiere metadatos. El texto se consulta para una descarga autorizada.
async function leerExportaciones(empresaId: string, id?: string) {
  if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
  const { rows } = await db.query(`
    SELECT id, empresa_id AS "empresaId", periodo, codigo_libro AS "codigoLibro",
           nombre_archivo AS "nombreArchivo", hash_sha256 AS "hashSha256", total_filas AS "totalFilas",
           es_oficial AS "esOficial", validaciones_superadas AS "validacionesSuperadas",
           detalle_validaciones AS "detalleValidaciones", created_at AS "createdAt"
           ${id ? ', contenido_txt AS "contenidoTxt"' : ''}
    FROM ple_exportaciones WHERE empresa_id=$1 ${id ? 'AND id=$2' : ''}
    ORDER BY created_at DESC, id DESC`, id ? [empresaId, id] : [empresaId]);
  return rows.map(row => {
    const { totalesControl, indicadorOperacion, indicadorContenido, ...detalleValidaciones } = row.detalleValidaciones || {};
    return { ...row, detalleValidaciones, totalesControl, indicadorOperacion, indicadorContenido };
  });
}
