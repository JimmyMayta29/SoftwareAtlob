import { centroSinAsignar } from './destinoPendiente';
import { combinarFichas, reportesPadron, type FichaPadron } from './reportesPadron';
import crypto from 'crypto';
import type { PoolClient } from 'pg';
import { db } from '../config/database';
import { Money } from '../utils/decimal';
import { calcularDesgloseMensual, diasCalendarioDeVinculo, normalizarNovedadesMensuales, type DesgloseMensual, type NovedadesMensualesAdicionales } from './conceptosPlanillaMensual';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function toUuid(id?: string): string {
  if (id && UUID_REGEX.test(id)) return id;
  return crypto.randomUUID();
}
import { contabilizacionService } from './contabilizacionService';
import { asientoService } from './asientoService';
import { periodoService } from './periodoService';
import { parametroRepository } from '../repositories/parametroRepository';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { empresaRepository } from '../repositories/empresaRepository';
import { honorariosService } from './honorariosService';
import { construirRegistroCuarta, construirRegistroOtrasCondiciones, desglosarDescuentoJornada } from './formatosPlame';
import { cryptoService } from './cryptoService';
import { buscarCuentaPCGE } from '../../src/data/pcgeAccounts';
import AdmZip from 'adm-zip';
import { calcularConstruccionCivil, DatosConstruccion, JornadaConstruccion } from './construccionCivil';

function formatFechaIso(val: any): string | undefined {
  if (!val) return undefined;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function esUuidValido(val?: string | null): boolean {
  return Boolean(val && UUID_REGEX.test(val));
}

function syncPlanillaEnMemoria(planilla: PlanillaModel): PlanillaModel {
  const idx = PLANILLAS_MEMORIA.findIndex(
    p => p.id === planilla.id || (p.empresaId === planilla.empresaId && p.mes === planilla.mes)
  );
  if (idx >= 0) {
    PLANILLAS_MEMORIA[idx] = planilla;
    return PLANILLAS_MEMORIA[idx];
  }
  PLANILLAS_MEMORIA.push(planilla);
  return planilla;
}

function trabajadorPersistido(row:any):TrabajadorModel {
    const idStr=String(row.id);
    return {
      id: idStr,
      empresaId: String(row.empresa_id),
      tipoDocumento: String(row.tipo_documento),
      numeroDocumento: String(row.numero_documento),
      nombres: String(row.nombres),
      apellidos: String(row.apellidos),
      fechaNacimiento: formatFechaIso(row.fecha_nacimiento),
      direccion: row.direccion || undefined,
      telefono: row.telefono || undefined,
      email: row.email || undefined,
      fechaIngreso: formatFechaIso(row.fecha_ingreso) || '',
      fechaCese: formatFechaIso(row.fecha_cese),
      motivoCese: row.motivo_cese || undefined,
      cargo: String(row.cargo),
      tipoContrato: row.tipo_contrato || 'INDETERMINADO',
      fechaInicioContrato: formatFechaIso(row.fecha_inicio_contrato),
      fechaFinContrato: formatFechaIso(row.fecha_fin_contrato),
      construccion: row.construccion_json || undefined,
      regimenLaboral: row.regimen_laboral || 'GENERAL',
      sueldoBase: Number(row.sueldo_base),
      cargasFamiliares: Number(row.cargas_familiares || 0),
      tieneAsignacionFamiliar: Boolean(row.tiene_asignacion_familiar),
      sistemaPensiones: row.sistema_pensiones,
      afpAdministradora: row.afp_administradora || undefined,
      afpTipoComision: row.afp_tipo_comision || 'FLUJO',
      cuspp: row.cuspp || undefined,
      centroCosto: String(row.centro_costo || 'ADMINISTRACION'),
      cuentaBancoSueldo: row.cuenta_banco_sueldo || undefined,
      cciSueldo: row.cci_sueldo || undefined,
      cuentaBancoSueldoCifrada: row.cuenta_banco_sueldo_cifrada || undefined,
      cciSueldoCifrado: row.cci_sueldo_cifrado || undefined,
      bancoSueldo: row.banco_sueldo || undefined,
      afiliadoEps: Boolean(row.afiliado_eps),
      remuneracionesPreviasAnio: Number(row.remuneraciones_previas_anio || 0),
      retencionesPrevias5taAnio: Number(row.retenciones_previas_5ta_anio || 0),
      deduccionAdicional3Uit: Number(row.deduccion_adicional_3uit || 0),
      activo: Boolean(row.activo),
      version: Number(row.version || 1)
    };
}

async function sincronizarTrabajadoresDesdePg(empresaId: string): Promise<void> {
  if (!db.isPostgresConnected() || !esUuidValido(empresaId)) return;
  const res = await db.query(
    `SELECT * FROM trabajadores WHERE empresa_id = $1 ORDER BY apellidos, nombres ASC`,
    [empresaId]
  );
  for (let i = TRABAJADORES_MEMORIA.length - 1; i >= 0; i--) {
    if (TRABAJADORES_MEMORIA[i].empresaId === empresaId) TRABAJADORES_MEMORIA.splice(i, 1);
  }
  for (const row of res.rows) {
    const idStr = String(row.id);
    const idx = TRABAJADORES_MEMORIA.findIndex(t => t.id === idStr);
    const item = trabajadorPersistido(row);
    if (idx >= 0) TRABAJADORES_MEMORIA[idx] = item;
    else TRABAJADORES_MEMORIA.push(item);
  }
}

async function cargarPlanillasDesdePg(empresaId: string, mes?: string, anio?:string): Promise<PlanillaModel[] | null> {
  if (!db.isPostgresConnected() || !esUuidValido(empresaId)) return null;
  const params: any[] = [empresaId];
  let sql = `
    SELECT id, empresa_id, periodo_id, mes, fecha_calculo, fecha_pago,
           total_ingresos, total_descuentos, total_aportes_empleador, total_neto,
           estado, asiento_id, asiento_pago_id, version
    FROM planillas
    WHERE empresa_id = $1
  `;
  if (mes) {
    params.push(mes);
    sql += ` AND mes = $2`;
  }
  sql += ` ORDER BY mes DESC`;

  if(anio) {params.push(anio+'-%');sql=sql.replace('ORDER BY',`AND mes LIKE $${params.length} ORDER BY`);}
  const cabRes = await db.query(sql, params);
  for (let i = PLANILLAS_MEMORIA.length - 1; i >= 0; i--) {
    if (PLANILLAS_MEMORIA[i].empresaId === empresaId && (!mes || PLANILLAS_MEMORIA[i].mes === mes)) PLANILLAS_MEMORIA.splice(i, 1);
  }
  if (cabRes.rows.length === 0) return [];

  await sincronizarTrabajadoresDesdePg(empresaId);

  const planillas: PlanillaModel[] = [];
  for (const row of cabRes.rows) {
    const planId = String(row.id);
    const linRes = await db.query(
      `SELECT pl.*, t.nombres, t.apellidos, t.numero_documento, t.cargo,
              t.regimen_laboral, t.sistema_pensiones, t.afp_administradora, t.cuspp
       FROM planilla_lineas pl
       JOIN trabajadores t ON t.id = pl.trabajador_id
       WHERE pl.planilla_id = $1
       ORDER BY t.apellidos ASC, t.nombres ASC`,
      [planId]
    );

    const lineas: PlanillaLineaModel[] = linRes.rows.map((lr: any) => {
      const ficha = lr.detalle_calculo_json?.trabajador;
      const bonif = Number(lr.bonificaciones_gravadas || 0);
      const otrosIng = Number(lr.otros_ingresos || bonif || 0);
      const adel = Number(lr.adelantos_prestamos || 0);
      const otrosDesc = Number(lr.otros_descuentos || adel || 0);
      const diasLab = Number(lr.dias_laborados ?? 30);
      const he25 = Number(lr.monto_horas_extras_25 || 0);
      const he35 = Number(lr.monto_horas_extras_35 || 0);
      const horasExtras = Number(lr.horas_extras ?? (he25 + he35));
      const retQuinta = Number(lr.retencion_quinta || 0);
      const proy = lr.proyeccion_quinta_json && Object.keys(lr.proyeccion_quinta_json).length > 0
        ? lr.proyeccion_quinta_json
        : undefined;

      return {
        id: String(lr.id),
        planillaId: planId,
        trabajadorId: String(lr.trabajador_id),
        trabajadorNombre: ficha ? `${ficha.apellidos}, ${ficha.nombres}` : `${lr.apellidos}, ${lr.nombres}`,
        trabajadorDocumento: ficha?.numeroDocumento || String(lr.numero_documento),
        trabajadorCargo: ficha?.cargo || lr.cargo || undefined,
        regimenLaboral: ficha?.regimenLaboral || lr.regimen_laboral || undefined,
        sistemaPensiones: ficha?.sistemaPensiones || lr.sistema_pensiones || undefined,
        afpAdministradora: ficha?.afpAdministradora || lr.afp_administradora || undefined,
        cuspp: ficha?.cuspp || lr.cuspp || undefined,
        diasLaborados: diasLab,
        diasTrabajados: diasLab,
        horasOrdinarias: lr.detalle_calculo_json?.mensual?.horasOrdinarias ?? diasLab * 8,
        diasFaltas: Number(lr.dias_faltas || 0),
        diasSuspensionPerfecta: lr.detalle_calculo_json?.novedades?.diasSuspensionPerfecta || 0,
        minutosTardanza: Number(lr.minutos_tardanza || 0),
        horasExtras25: Number(lr.horas_extras_25 || 0),
        horasExtras35: Number(lr.horas_extras_35 || 0),
        montoHorasExtras25: he25,
        montoHorasExtras35: he35,
        sueldoBasico: Number(lr.sueldo_basico || 0),
        asignacionFamiliar: Number(lr.asignacion_familiar || 0),
        horasExtras,
        bonificacionesGravadas: bonif,
        conceptosNoGravados: Number(lr.conceptos_no_gravados || 0),
        otrosIngresos: otrosIng,
        descuentoFaltasTardanzas: Number(lr.descuento_faltas_tardanzas || 0),
        totalRemuneracion: Number(lr.total_remuneracion || 0),
        aporteObligatorioPension: Number(lr.aporte_obligatorio_pension || 0),
        comisionAfp: Number(lr.comision_afp || 0),
        primaSeguroAfp: Number(lr.prima_seguro_afp || 0),
        retencionQuinta: retQuinta,
        retencionQuintaCategoria: retQuinta,
        adelantosPrestamos: adel,
        otrosDescuentos: otrosDesc,
        totalDescuentos: Number(lr.total_descuentos || 0),
        aporteEssalud: Number(lr.aporte_essalud || 0),
        netoPagar: Number(lr.neto_pagar || 0),
        centroCosto: String(lr.centro_costo || 'ADMINISTRACION'),
        detalleCalculo: lr.detalle_calculo_json || {},
        otrosAportesEmpleador: Number(lr.otros_aportes_empleador || 0),
        proyeccionQuinta: proy
      };
    });

    const model: PlanillaModel = {
      id: planId,
      empresaId: String(row.empresa_id),
      periodoId: String(row.periodo_id),
      mes: String(row.mes),
      fechaCalculo: formatFechaIso(row.fecha_calculo) || `${row.mes}-28`,
      fechaPago: formatFechaIso(row.fecha_pago),
      totalIngresos: Number(row.total_ingresos || 0),
      totalDescuentos: Number(row.total_descuentos || 0),
      totalAportesEmpleador: Number(row.total_aportes_empleador || 0),
      totalNeto: Number(row.total_neto || 0),
      estado: row.estado,
      asientoId: row.asiento_id ? String(row.asiento_id) : undefined,
      asientoPagoId: row.asiento_pago_id ? String(row.asiento_pago_id) : undefined,
      version: Number(row.version || 1),
      lineas
    };
    planillas.push(syncPlanillaEnMemoria(model));
  }

  return planillas;
}

async function resolverPeriodoUuidParaPg(empresaId: string, mes: string): Promise<string | null> {
  if (!db.isPostgresConnected() || !esUuidValido(empresaId)) return null;
  let perCheck = await db.query(
    `SELECT id FROM periodos WHERE empresa_id = $1 AND (codigo_periodo = $2 OR anio || '-' || lpad(mes::text, 2, '0') = $2) LIMIT 1`,
    [empresaId, mes]
  );
  if (perCheck.rows.length > 0) return String(perCheck.rows[0].id);

  const anio = Number(mes.slice(0, 4)) || 2026;
  await periodoService.listar(empresaId, anio);
  perCheck = await db.query(
    `SELECT id FROM periodos WHERE empresa_id = $1 AND codigo_periodo = $2 LIMIT 1`,
    [empresaId, mes]
  );
  return perCheck.rows[0]?.id ? String(perCheck.rows[0].id) : null;
}

async function persistirPlanillaEnPg(planilla: PlanillaModel, userId: string, versionEsperada:number): Promise<void> {
  const comprobar=(actual?:{id:string;version:number;estado:string})=>{
    if((actual?.version || 0)!==versionEsperada||(actual&&actual.id!==planilla.id)) throw new Error('PLANILLA_ACTUALIZADA: La planilla cambió. Vuelva a cargarla.');
    if(actual&&['CONTABILIZADA','PAGADA'].includes(actual.estado)) throw new Error('PLANILLA_CONTABILIZADA: No se pueden reemplazar los importes contabilizados.');
  };
  if (!db.isPostgresConnected() || !esUuidValido(planilla.empresaId)) {
    if(process.env.NODE_ENV!=='test') throw new Error('DATABASE_NO_DISPONIBLE');
    comprobar(PLANILLAS_MEMORIA.find(p=>p.empresaId===planilla.empresaId&&p.mes===planilla.mes));
    syncPlanillaEnMemoria(planilla);return;
  }

  const perUuid = await resolverPeriodoUuidParaPg(planilla.empresaId, planilla.mes);
  if (!perUuid) throw new Error('PERIODO_PLANILLA_NO_DISPONIBLE');

  planilla.periodoId = perUuid;
  if (!esUuidValido(planilla.id)) {
    planilla.id = crypto.randomUUID();
  }

  await db.withTenantAndEmpresa(userId, planilla.empresaId, async client => {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[planilla.empresaId+':'+planilla.mes]);
  const {rows:[vigente]}=await client.query('SELECT id,version,estado FROM planillas WHERE empresa_id=$1 AND mes=$2 FOR UPDATE',[planilla.empresaId,planilla.mes]);
  if(!vigente) await comprobarDevengoSol(planilla.empresaId,planilla.mes,client);
  comprobar(vigente?{...vigente,version:Number(vigente.version)}:undefined);
  const asientoUuid = esUuidValido(planilla.asientoId) ? planilla.asientoId! : null;
  const userUuid = esUuidValido(userId) ? userId : null;

  const resPlan = await client.query(`
    INSERT INTO planillas (
      id, empresa_id, periodo_id, mes, fecha_calculo, fecha_pago,
      total_ingresos, total_descuentos, total_aportes_empleador, total_neto,
      estado, asiento_id, version, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    ON CONFLICT (empresa_id, mes) DO UPDATE SET
      periodo_id = EXCLUDED.periodo_id,
      fecha_calculo = EXCLUDED.fecha_calculo,
      fecha_pago = EXCLUDED.fecha_pago,
      total_ingresos = EXCLUDED.total_ingresos,
      total_descuentos = EXCLUDED.total_descuentos,
      total_aportes_empleador = EXCLUDED.total_aportes_empleador,
      total_neto = EXCLUDED.total_neto,
      estado = EXCLUDED.estado,
      asiento_id = EXCLUDED.asiento_id,
      version = planillas.version + 1,
      updated_at = CURRENT_TIMESTAMP
    RETURNING id, version
  `, [
    planilla.id, planilla.empresaId, perUuid, planilla.mes,
    planilla.fechaCalculo, planilla.fechaPago || null,
    planilla.totalIngresos, planilla.totalDescuentos,
    planilla.totalAportesEmpleador, planilla.totalNeto,
    planilla.estado, asientoUuid, planilla.version || 1, userUuid
  ]);

  if (resPlan.rows.length > 0) {
    planilla.id = String(resPlan.rows[0].id);
    planilla.version = Number(resPlan.rows[0].version || planilla.version || 1);
  }

  await client.query(`DELETE FROM planilla_lineas WHERE planilla_id = $1`, [planilla.id]);

  for (const linea of planilla.lineas) {
    linea.planillaId = planilla.id;
    if (!esUuidValido(linea.trabajadorId)) continue;
    if (!esUuidValido(linea.id)) {
      linea.id = crypto.randomUUID();
    }
    const proyJson = linea.proyeccionQuinta ? JSON.stringify(linea.proyeccionQuinta) : '{}';
    await client.query(`
      INSERT INTO planilla_lineas (
        id, planilla_id, trabajador_id, dias_laborados,
        sueldo_basico, asignacion_familiar, horas_extras, otros_ingresos,
        total_remuneracion, aporte_obligatorio_pension, comision_afp,
        prima_seguro_afp, retencion_quinta, otros_descuentos,
        total_descuentos, aporte_essalud, otros_aportes_empleador,
        neto_pagar, centro_costo,
        horas_extras_25, horas_extras_35, monto_horas_extras_25, monto_horas_extras_35,
        dias_faltas, minutos_tardanza, descuento_faltas_tardanzas,
        adelantos_prestamos, bonificaciones_gravadas, conceptos_no_gravados,
        proyeccion_quinta_json, detalle_calculo_json
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
        $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
        $29, $30::jsonb, $31::jsonb
      )
    `, [
      linea.id, planilla.id, linea.trabajadorId, linea.diasLaborados,
      linea.sueldoBasico, linea.asignacionFamiliar, linea.horasExtras, linea.otrosIngresos,
      linea.totalRemuneracion, linea.aporteObligatorioPension, linea.comisionAfp,
      linea.primaSeguroAfp, linea.retencionQuinta, linea.otrosDescuentos,
      linea.totalDescuentos, linea.aporteEssalud, linea.otrosAportesEmpleador || 0,
      linea.netoPagar, linea.centroCosto || 'ADMINISTRACION',
      linea.horasExtras25 || 0, linea.horasExtras35 || 0,
      linea.montoHorasExtras25 || 0, linea.montoHorasExtras35 || 0,
      linea.diasFaltas || 0, linea.minutosTardanza || 0,
      linea.descuentoFaltasTardanzas || 0, linea.adelantosPrestamos || 0,
      linea.bonificacionesGravadas || 0, linea.conceptosNoGravados || 0,
      proyJson, JSON.stringify(linea.detalleCalculo || {})
    ]);
  }
  });
}

export interface TrabajadorModel {
  id: string;
  empresaId: string;
  tipoDocumento: string; // '1' o '01': DNI, '4' o '04': CE, '7' o '07': Pasaporte
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento?: string;
  direccion?: string;
  telefono?: string;
  email?: string;
  fechaIngreso: string;
  fechaCese?: string;
  motivoCese?: string; // Catálogo 17 T-Registro ('01' Renuncia, '07' Término contrato, '09' Mutuo disenso, etc.)
  cargo: string;
  tipoContrato?: 'INDETERMINADO' | 'PLAZO_FIJO' | 'TIEMPO_PARCIAL' | 'SUJETO_MODALIDAD';
  fechaInicioContrato?: string;
  fechaFinContrato?: string;
  regimenLaboral: 'GENERAL' | 'MYPE_MICRO' | 'MYPE_PEQUENA' | 'CONSTRUCCION';
  construccion?: DatosConstruccion;
  sueldoBase: number;
  cargasFamiliares?: number;
  tieneAsignacionFamiliar: boolean;
  sistemaPensiones: 'ONP' | 'AFP';
  afpAdministradora?: 'INTEGRA' | 'PRIMA' | 'PROFUTURO' | 'HABITAT';
  afpTipoComision?: 'FLUJO' | 'MIXTA';
  cuspp?: string;
  centroCosto: string;
  cuentaBancoSueldo?: string;
  cciSueldo?: string;
  cuentaBancoSueldoCifrada?: string;
  cciSueldoCifrado?: string;
  bancoSueldo?: string;
  afiliadoEps?: boolean;
  remuneracionesPreviasAnio?: number;
  retencionesPrevias5taAnio?: number;
  deduccionAdicional3Uit?: number;
  activo: boolean;
  version: number;
}

function validarFichaTrabajador(datos: Pick<TrabajadorModel, 'regimenLaboral' | 'sueldoBase' | 'construccion' | 'fechaIngreso' | 'fechaCese'>) {
  if (!Number.isFinite(datos.sueldoBase) || datos.sueldoBase <= 0) throw new Error('REMUNERACION_INVALIDA');
  if (datos.fechaCese && datos.fechaCese < datos.fechaIngreso) throw new Error('FECHA_CESE_ANTERIOR_INGRESO');
  if (datos.regimenLaboral === 'CONSTRUCCION') {
    const cc = datos.construccion;
    if (!cc || !['OPERARIO', 'OFICIAL', 'PEON'].includes(cc.categoria)) throw new Error('CATEGORIA_CC_REQUERIDA');
    for (const tasa of [cc.sctrSaludPct, cc.sctrPensionPct]) if (tasa === undefined || !Number.isFinite(tasa) || tasa <= 0 || tasa > 100) throw new Error('TASA_SCTR_REQUERIDA: Registre las tasas de su póliza.');
    if (!Number.isInteger(cc.hijosEscolaridad || 0) || (cc.hijosEscolaridad || 0) < 0) throw new Error('ESCOLARIDAD_CC_INVALIDA');
  }
}

export interface ProyeccionQuintaDetalle {
  anio: number;
  mesNumero: number;
  valorUit: number;
  remuneracionesAnteriores: number;
  remuneracionOrdinariaMes: number;
  ingresosVariablesMes: number;
  remuneracionProyectadaRestante: number;
  gratificacionesProyectadas: number;
  bonificacionExtraProyectada: number;
  rentaBrutaAnualProyectada: number;
  deduccion7Uit: number;
  deduccionAdicional3Uit?: number;
  deduccionAdicional3UitAplicada?: number;
  rentaNetaAnualQuinta: number;
  impuestoTramo1_8pct: number;
  impuestoTramo2_14pct: number;
  impuestoTramo3_17pct: number;
  impuestoTramo4_20pct: number;
  impuestoTramo5_30pct: number;
  impuestoAnualCalculado: number;
  retencionesAnterioresDeducibles: number;
  divisorMes: number;
  retencionMensual: number;
}

export interface NovedadTrabajadorMes extends Partial<JornadaConstruccion>, NovedadesMensualesAdicionales {
  trabajadorId: string;
  diasLaborados?: number;
  diasSuspensionPerfecta?: number;
  horasExtras25?: number;
  horasExtras35?: number;
  horasExtrasMonto?: number;
  diasFaltas?: number;
  minutosTardanza?: number;
  adelantosPrestamos?: number;
  bonificacionesGravadas?: number;
  conceptosNoGravados?: number;
  otrosIngresos?: number;
  otrosDescuentos?: number;
  deduccionAdicional3Uit?: number;
}

export interface PlanillaLineaModel {
  id: string;
  planillaId: string;
  trabajadorId: string;
  trabajadorNombre: string;
  trabajadorDocumento: string;
  trabajadorCargo?: string;
  regimenLaboral?: string;
  sistemaPensiones?: string;
  afpAdministradora?: string;
  cuspp?: string;
  diasLaborados: number;
  diasTrabajados?: number;
  horasOrdinarias?: number;
  diasFaltas?: number;
  diasSuspensionPerfecta?: number;
  minutosTardanza?: number;
  horasExtras25?: number;
  horasExtras35?: number;
  montoHorasExtras25?: number;
  montoHorasExtras35?: number;
  sueldoBasico: number;
  asignacionFamiliar: number;
  horasExtras: number;
  bonificacionesGravadas?: number;
  conceptosNoGravados?: number;
  otrosIngresos: number;
  descuentoFaltasTardanzas?: number;
  totalRemuneracion: number;
  aporteObligatorioPension: number;
  comisionAfp: number;
  primaSeguroAfp: number;
  retencionQuinta: number;
  retencionQuintaCategoria: number;
  adelantosPrestamos?: number;
  otrosDescuentos: number;
  totalDescuentos: number;
  aporteEssalud: number;
  netoPagar: number;
  centroCosto: string;
  detalleCalculo?: {
    mensual?: DesgloseMensual;
    revisado?: boolean;
    trabajador?: Pick<TrabajadorModel, 'tipoDocumento' | 'numeroDocumento' | 'nombres' | 'apellidos' | 'cargo' | 'fechaIngreso' | 'activo' | 'regimenLaboral' | 'sistemaPensiones' | 'afpAdministradora' | 'afpTipoComision' | 'cuspp'>;
    novedades?: Omit<NovedadTrabajadorMes, 'trabajadorId'>;
    construccion?: ReturnType<typeof calcularConstruccionCivil>;
    camposManuales?: string[];
  };
  otrosAportesEmpleador?: number;
  proyeccionQuinta?: ProyeccionQuintaDetalle & {
    remuneracionBrutaAnualProyectada?: number;
    impuestoAnualProyectado?: number;
  };
}

export interface PlanillaModel {
  id: string;
  empresaId: string;
  periodoId: string;
  mes: string; // YYYY-MM
  fechaCalculo: string;
  fechaPago?: string;
  totalIngresos: number;
  totalDescuentos: number;
  totalAportesEmpleador: number;
  totalNeto: number;
  estado: 'BORRADOR' | 'CALCULADA' | 'CONTABILIZADA' | 'PAGADA';
  asientoId?: string;
  asientoPagoId?: string;
  version: number;
  advertencias?: string[];
  lineas: PlanillaLineaModel[];
}

export interface GratificacionLineaModel {
  id: string;
  empresaId: string;
  periodo: string; // YYYY-07 o YYYY-12
  semestre: 'JULIO' | 'DICIEMBRE';
  trabajadorId: string;
  trabajadorNombre: string;
  trabajadorDocumento: string;
  regimenLaboral: 'GENERAL' | 'MYPE_PEQUENA' | 'MYPE_MICRO';
  mesesComputables: number;
  diasComputables: number;
  sueldoComputable: number;
  sueldoBasico?: number;
  asignacionFamiliar: number;
  promedioVariables: number;
  remuneracionComputable: number;
  gratificacionOrdinaria: number;
  montoGratificacion?: number;
  tasaBonifExtraordinaria: number;
  tasaBonificacion?: number;
  bonificacionExtraordinaria: number;
  retencionQuinta: number;
  descuentoAdelantos: number;
  netoPagar: number;
  netoGratificacion?: number;
  centroCosto: string;
  asientoId?: string;
  estado: 'BORRADOR' | 'CALCULADA' | 'CONTABILIZADA' | 'PAGADA';
  createdAt: string;
}

export interface CtsLineaModel {
  id: string;
  empresaId: string;
  periodo: string; // YYYY-05 o YYYY-11
  semestre: 'MAYO' | 'NOVIEMBRE';
  trabajadorId: string;
  trabajadorNombre: string;
  trabajadorDocumento: string;
  regimenLaboral: 'GENERAL' | 'MYPE_PEQUENA' | 'MYPE_MICRO';
  mesesComputables: number;
  diasComputables: number;
  sueldoComputable: number;
  sueldoBasico?: number;
  asignacionFamiliar: number;
  sextoGratificacion: number;
  promedioVariables: number;
  remuneracionComputable: number;
  ctsDepositada: number;
  montoCts?: number;
  bancoCts?: string;
  cuentaCts?: string;
  centroCosto: string;
  asientoId?: string;
  estado: 'BORRADOR' | 'CALCULADA' | 'CONTABILIZADA' | 'DEPOSITADA';
  createdAt: string;
}

export interface LiquidacionBeneficiosModel {
  id: string;
  empresaId: string;
  trabajadorId: string;
  trabajadorNombre: string;
  trabajadorDocumento: string;
  trabajadorCargo: string;
  periodoCese: string;
  fechaIngreso: string;
  fechaCese: string;
  motivoCese: string;
  regimenLaboral: 'GENERAL' | 'MYPE_PEQUENA' | 'MYPE_MICRO';
  remuneracionComputable: number;
  diasTrabajadosMesCese: number;
  remuneracionProporcionalMes: number;
  ctsTruncaMeses: number;
  ctsTruncaDias: number;
  ctsTruncaMonto: number;
  vacacionesTruncasMeses: number;
  vacacionesTruncasDias: number;
  vacacionesTruncasMonto: number;
  gratificacionTruncaMeses: number;
  gratificacionTruncaMonto: number;
  bonifExtraTruncaMonto: number;
  totalBrutoBeneficios: number;
  descuentoPension: number;
  retencionQuinta: number;
  otrosDescuentos: number;
  aporteEssalud: number;
  netoLiquidacion: number;
  centroCosto: string;
  asientoId?: string;
  estado: 'BORRADOR' | 'EMITIDA' | 'CONTABILIZADA' | 'PAGADA' | 'ANULADA';
  createdAt: string;
}

export interface TRegistroMovimientoModel {
  id: string;
  empresaId: string;
  trabajadorId: string;
  trabajadorDocumento: string;
  trabajadorNombre: string;
  tipoMovimiento: 'ALTA' | 'BAJA' | 'MODIFICACION';
  fechaEfectiva: string;
  motivoBaja?: string;
  detalleCambio: string;
  lineaEstructuraTxt: string;
  usuarioId: string;
  createdAt: string;
}

export interface ValidacionPlameItem {
  severidad: 'ERROR' | 'ADVERTENCIA';
  archivo: '.rem' | '.jor' | '.snl' | '.toc' | '.4ta' | '.or5' | 'GENERAL';
  trabajadorDocumento?: string;
  codigoRegla: string;
  mensaje: string;
}

export interface ResultadoValidacionPlame {
  valido: boolean;
  esValido?: boolean;
  totalErrores: number;
  totalAdvertencias: number;
  items: ValidacionPlameItem[];
  errores?: ValidacionPlameItem[];
  advertencias?: ValidacionPlameItem[];
  supuestosNormativos: string[];
}

// Almacenes persistentes sincronizados con PostgreSQL (con cifrado AES-256-GCM en reposo para cuenta sueldo y CCI - Ley N° 29733)
export const TRABAJADORES_MEMORIA: TrabajadorModel[] = [
  {
    id: 'trab-01',
    empresaId: '00000000-0000-0000-0000-000000000001',
    tipoDocumento: '1',
    numeroDocumento: '44556677',
    nombres: 'Carlos Alberto',
    apellidos: 'Mendoza Quispe',
    fechaNacimiento: '1990-05-14',
    direccion: 'Av. Arequipa 1420, Lince',
    telefono: '998877665',
    email: 'carlos.mendoza@empresa.com',
    fechaIngreso: '2023-01-15',
    cargo: 'Contador Senior',
    tipoContrato: 'INDETERMINADO',
    fechaInicioContrato: '2023-01-15',
    regimenLaboral: 'GENERAL',
    sueldoBase: 3500.00,
    cargasFamiliares: 1,
    tieneAsignacionFamiliar: true, // + 10% RMV
    sistemaPensiones: 'ONP',
    centroCosto: 'ADMINISTRACION',
    cuentaBancoSueldo: '193-9821827-0-12',
    cciSueldo: '00219319821827012190',
    cuentaBancoSueldoCifrada: cryptoService.cifrar('193-9821827-0-12'),
    cciSueldoCifrado: cryptoService.cifrar('00219319821827012190'),
    bancoSueldo: 'BCP',
    afiliadoEps: false,
    activo: true,
    version: 1
  },
  {
    id: 'trab-02',
    empresaId: '00000000-0000-0000-0000-000000000001',
    tipoDocumento: '1',
    numeroDocumento: '48991122',
    nombres: 'Mariana Sofia',
    apellidos: 'Vargas Rosales',
    fechaNacimiento: '1995-10-22',
    direccion: 'Jr. Huancavelica 550, Lima',
    telefono: '912345678',
    email: 'mariana.vargas@empresa.com',
    fechaIngreso: '2024-03-01',
    cargo: 'Analista de Sistemas',
    tipoContrato: 'PLAZO_FIJO',
    fechaInicioContrato: '2024-03-01',
    fechaFinContrato: '2026-12-31',
    regimenLaboral: 'GENERAL',
    sueldoBase: 2800.00,
    cargasFamiliares: 0,
    tieneAsignacionFamiliar: false,
    sistemaPensiones: 'AFP',
    afpAdministradora: 'INTEGRA',
    afpTipoComision: 'FLUJO',
    cuspp: '592819MVRO01',
    centroCosto: 'VENTAS',
    cuentaBancoSueldo: '0011-0482-99018273',
    cciSueldo: '01148200019901827381',
    cuentaBancoSueldoCifrada: cryptoService.cifrar('0011-0482-99018273'),
    cciSueldoCifrado: cryptoService.cifrar('01148200019901827381'),
    bancoSueldo: 'BBVA',
    afiliadoEps: false,
    activo: true,
    version: 1
  }
];

export const PLANILLAS_MEMORIA: PlanillaModel[] = [];
export const GRATIFICACIONES_MEMORIA: GratificacionLineaModel[] = [];
export const CTS_MEMORIA: CtsLineaModel[] = [];
export const LIQUIDACIONES_BENEFICIOS_MEMORIA: LiquidacionBeneficiosModel[] = [];
export const TREGISTRO_MOVIMIENTOS_MEMORIA: TRegistroMovimientoModel[] = [];

export type PlanillaResumenModel = PlanillaModel;

export interface ExportadorPlame {
  estado: string;
  versionLayout: string;
  mensaje: string;
  normativaReferencia: string;
  validacionPrevia: ResultadoValidacionPlame;
  archivosPendientes?: string[];
  nombreArchivoZip?: string;
  zipBase64?: string;
  archivos?: {
    rem: { nombre: string; contenido: string; totalLineas: number };
    jor: { nombre: string; contenido: string; totalLineas: number };
    snl: { nombre: string; contenido: string; totalLineas: number };
    toc: { nombre: string; contenido: string; totalLineas: number };
    cuarta: { nombre: string; contenido: string; totalLineas: number };
    '4ta'?: { nombre: string; contenido: string; totalLineas: number };
  };
  resumen?: {
    periodo: string;
    ruc: string;
    totalTrabajadores: number;
    totalHonorarios: number;
    totalRemuneracion: number;
    totalDescuentos: number;
    totalAportes: number;
  };
}

export interface ExportadorTRegistro {
  estado: string;
  versionLayout: string;
  ruc: string;
  razonSocial: string;
  validacionPrevia: {
    valido: boolean;
    totalErrores: number;
    totalAdvertencias: number;
    observaciones: string[];
    supuestosNormativos: string[];
  };
  nombreArchivoZip: string;
  zipBase64: string;
  archivos: {
    ide: { nombre: string; descripcion: string; contenido: string; totalLineas: number };
    tra: { nombre: string; descripcion: string; contenido: string; totalLineas: number };
    per: { nombre: string; descripcion: string; contenido: string; totalLineas: number };
    est: { nombre: string; descripcion: string; contenido: string; totalLineas: number };
    altas?: { nombre: string; descripcion: string; contenido: string; totalLineas: number };
    bajas?: { nombre: string; descripcion: string; contenido: string; totalLineas: number };
    modificaciones?: { nombre: string; descripcion: string; contenido: string; totalLineas: number };
  };
  movimientosRegistrados: TRegistroMovimientoModel[];
}

function normalizarTipoDocSunat(tipo: string): string {
  const t = (tipo || '1').trim();
  if (t === '1' || t === '01' || t.toUpperCase() === 'DNI') return '01';
  if (t === '4' || t === '04' || t.toUpperCase() === 'CE') return '04';
  if (t === '7' || t === '07' || t.toUpperCase() === 'PASAPORTE') return '07';
  return t.padStart(2, '0');
}

async function guardarMovimientoLaboral(client:import('pg').PoolClient,empresaId:string,id:string,userId:string,
  trabajador:TrabajadorModel,tipo:'ALTA'|'BAJA'|'MODIFICACION',efectiva?:string){
  const detalle=tipo==='BAJA'?trabajador.motivoCese||'Cese':tipo==='ALTA'?'Alta de trabajador':'Modificación de la ficha laboral';
  await client.query(`INSERT INTO tregistro_movimientos
    (empresa_id,trabajador_id,tipo_movimiento,fecha_efectiva,detalle_cambio,linea_estructura_txt,usuario_id)
    VALUES($1,$2,$3,COALESCE($4::date,(now() AT TIME ZONE 'America/Lima')::date),$5,$6,
    (SELECT id FROM usuarios_estudio WHERE id=$7))`,
    [empresaId,id,tipo,efectiva||null,detalle,construirLineaTRegistroPer(trabajador,tipo),esUuidValido(userId)?userId:null]);
}

function construirLineaTRegistroPer(trab: TrabajadorModel, tipoMov: 'ALTA' | 'BAJA' | 'MODIFICACION'): string {
  const tDoc = normalizarTipoDocSunat(trab.tipoDocumento);
  const fInicio = trab.fechaIngreso.split('-').reverse().join('/');
  const fFin = tipoMov === 'BAJA' && trab.fechaCese ? trab.fechaCese.split('-').reverse().join('/') : '';
  const motivoFin = tipoMov === 'BAJA' ? (trab.motivoCese || '01') : '';
  return `${tDoc}|${trab.numeroDocumento}|604|1|${tipoMov==='BAJA'?'2':'1'}|${fInicio}|${fFin}|${motivoFin}||`;
}

/**
 * Calcula los días laborables en el mes considerando fechaIngreso y fechaCese dentro del mes YYYY-MM
 */
function calcularDiasLaborablesMes(mes: string, fechaIngreso: string, fechaCese?: string): number {
  const [anioStr, mesStr] = mes.split('-');
  const anio = Number(anioStr);
  const mesNum = Number(mesStr);

  const inicioMes = `${mes}-01`;
  const finMes = `${mes}-30`;

  // Si ingresó después del cierre del mes o cesó antes del inicio del mes -> 0 días
  if (fechaIngreso > `${mes}-31`) return 0;
  if (fechaCese && fechaCese < inicioMes) return 0;

  let diaInicio = 1;
  if (fechaIngreso.startsWith(mes)) {
    diaInicio = Math.min(30, Math.max(1, Number(fechaIngreso.split('-')[2])));
  }

  let diaFin = 30;
  if (fechaCese && fechaCese.startsWith(mes)) {
    diaFin = Math.min(30, Math.max(1, Number(fechaCese.split('-')[2])));
  } else if (fechaCese && fechaCese < finMes) {
    const [cAnio, cMes] = fechaCese.split('-').map(Number);
    if (cAnio < anio || (cAnio === anio && cMes < mesNum)) return 0;
  }

  return Math.max(0, diaFin - diaInicio + 1);
}

/**
 * Obtiene el divisor mensual de 5ta Categoría (Art. 40° Rgto. LIR;
 * en Q4 se aplica saldo progresivo por meses pendientes: Sep=4, Oct=3, Nov=2, Dic=1)
 */
export function obtenerDivisorQuintaCategoria(mesNumero: number): number {
  if (mesNumero >= 1 && mesNumero <= 3) return 12;
  if (mesNumero === 4) return 9;
  if (mesNumero >= 5 && mesNumero <= 7) return 8;
  if (mesNumero === 8) return 5;
  if (mesNumero === 9) return 4;
  if (mesNumero === 10) return 3;
  if (mesNumero === 11) return 2;
  return 1; // Diciembre
}

/**
 * Determina hasta qué mes anterior se deducen las retenciones previas acumuladas
 * (Ene-Mar=0; Abr=3; May-Jul=4; Ago=7; Sep=8; Oct=9 incluye Setiembre; Nov=10; Dic=11)
 */
export function obtenerMesCorteRetencionesPrevias(mesNumero: number): number {
  if (mesNumero <= 3) return 0; // Ene-Mar no deducen retenciones previas
  if (mesNumero === 4) return 3; // Abril deduce Ene-Mar
  if (mesNumero >= 5 && mesNumero <= 7) return 4; // May-Jul deduce Ene-Abr
  if (mesNumero === 8) return 7; // Agosto deduce Ene-Jul
  if (mesNumero === 9) return 8; // Setiembre deduce Ene-Ago
  if (mesNumero === 10) return 9; // Octubre deduce Ene-Sep (incluye retención de setiembre)
  if (mesNumero === 11) return 10; // Noviembre deduce Ene-Oct
  return 11; // Diciembre deduce Ene-Nov
}

export function enmascararDni(doc?: string): string {
  if (!doc) return '****';
  const limpio = String(doc).trim();
  return limpio.length > 4 ? `${'*'.repeat(limpio.length - 4)}${limpio.slice(-4)}` : '****';
}

export function enmascararCuentaBancaria(cta?: string): string {
  if (!cta) return '*** PROTEGIDO ***';
  const limpio = String(cta).trim();
  return limpio.length > 4 ? `${'*'.repeat(limpio.length - 4)}${limpio.slice(-4)}` : '*** PROTEGIDO ***';
}

function sanitizarTrabajadorParaLog(t: Partial<TrabajadorModel>): Record<string, any> {
  return {
    id: t.id,
    empresaId: t.empresaId,
    tipoDocumento: t.tipoDocumento,
    numeroDocumento: enmascararDni(t.numeroDocumento),
    apellidosNombres: `${t.apellidos || ''}, ${t.nombres || ''}`.trim(),
    regimenLaboral: t.regimenLaboral,
    sistemaPensiones: t.sistemaPensiones,
    cuentaBancoSueldo: enmascararCuentaBancaria(t.cuentaBancoSueldo),
    cciSueldo: enmascararCuentaBancaria(t.cciSueldo),
    activo: t.activo,
    version: t.version
  };
}

export const MATRIZ_RBAC_PLANILLAS = {
  ADMINISTRADOR: {
    verDatosPersonales: true,
    verSueldos: true,
    verCuentasDesencriptadas: true,
    verBoletas: true,
    descargarBoletas: true,
    calcularPlanilla: true,
    contabilizarPlanilla: true,
    exportarPlameTRegistro: true
  },
  CONTADOR_SENIOR: {
    verDatosPersonales: true,
    verSueldos: true,
    verCuentasDesencriptadas: true,
    verBoletas: true,
    descargarBoletas: true,
    calcularPlanilla: true,
    contabilizarPlanilla: true,
    exportarPlameTRegistro: true
  },
  ASISTENTE_CONTABLE: {
    verDatosPersonales: false,
    verSueldos: true,
    verCuentasDesencriptadas: false,
    verBoletas: true,
    descargarBoletas: false,
    calcularPlanilla: true,
    contabilizarPlanilla: false,
    exportarPlameTRegistro: false
  },
  AUDITOR_REVISOR: {
    verDatosPersonales: false,
    verSueldos: false,
    verCuentasDesencriptadas: false,
    verBoletas: false,
    descargarBoletas: false,
    calcularPlanilla: false,
    contabilizarPlanilla: false,
    exportarPlameTRegistro: false
  }
} as const;

function cuentaPorCentro(centro: string) {
  const cc = centro.trim().toUpperCase();
  if (cc === 'PENDIENTE' || cc === 'COBRANZAS') return '911';
  if (/VENTA|COMERC/.test(cc)) return '951';
  if (/PROD|OPER|PLANTA/.test(cc)) return '921';
  return '941';
}

function destinosBeneficios<T extends { centroCosto?: string }>(filas: T[], valor: (linea: T) => ReturnType<typeof Money.create>) {
  const importes = new Map<string, ReturnType<typeof Money.create>>();
  for (const fila of filas) {
    const codigo = cuentaPorCentro(fila.centroCosto || 'ADMINISTRACION');
    importes.set(codigo, Money.add(importes.get(codigo) || 0, valor(fila)));
  }
  return [...importes].filter(([, monto])=>monto.gt(0)).map(([codigoCuenta, monto])=>({
    codigoCuenta, debe:Money.toNumber(Money.round(monto)), haber:0,
    glosa:codigoCuenta==='911' ? 'OBS: Beneficios pendientes de distribución por función' : 'Beneficios por centro de costo'
  }));
}

export const planillaService = {
  enmascararDni,
  enmascararCuentaBancaria,
  obtenerDivisorQuintaCategoria,
  obtenerMesCorteRetencionesPrevias,
  obtenerMatrizRbac() {
    return MATRIZ_RBAC_PLANILLAS;
  },
  obtenerPermisosPlanilla(rolUsuario: string = 'ADMINISTRADOR') {
    const rolNormalizado = (rolUsuario || 'ADMINISTRADOR').toUpperCase();
    if (rolNormalizado.includes('ADMIN') || rolNormalizado === 'ADMIN_ESTUDIO') {
      return {
        verDatosPersonales: true,
        verSueldos: true,
        verCuentasDesencriptadas: true,
        verBoletas: true,
        descargarBoletas: true,
        puedeDescargarBoletas: true,
        puedeEditarTrabajadoresYProcesar: true,
        calcularPlanilla: true,
        contabilizarPlanilla: true,
        puedeExportarPlameTRegistro: true,
        exportarPlameTRegistro: true
      };
    }
    if (rolNormalizado.includes('SENIOR') || rolNormalizado === 'CONTADOR') {
      return {
        verDatosPersonales: true,
        verSueldos: true,
        verCuentasDesencriptadas: true,
        verBoletas: true,
        descargarBoletas: true,
        puedeDescargarBoletas: true,
        puedeEditarTrabajadoresYProcesar: true,
        calcularPlanilla: true,
        contabilizarPlanilla: true,
        puedeExportarPlameTRegistro: true,
        exportarPlameTRegistro: true
      };
    }
    if (rolNormalizado.includes('ASISTENTE')) {
      return {
        verDatosPersonales: false,
        verSueldos: true,
        verCuentasDesencriptadas: false,
        verBoletas: true,
        descargarBoletas: false,
        puedeDescargarBoletas: false,
        puedeEditarTrabajadoresYProcesar: false,
        calcularPlanilla: true,
        contabilizarPlanilla: false,
        puedeExportarPlameTRegistro: false,
        exportarPlameTRegistro: false
      };
    }
    // AUDITOR_REVISOR u otros
    return {
      verDatosPersonales: false,
      verSueldos: false,
      verCuentasDesencriptadas: false,
      verBoletas: false,
      descargarBoletas: false,
      puedeDescargarBoletas: false,
      puedeEditarTrabajadoresYProcesar: false,
      calcularPlanilla: false,
      contabilizarPlanilla: false,
      puedeExportarPlameTRegistro: false,
      exportarPlameTRegistro: false
    };
  },

  // --------------------------------------------------------------------------
  // 1. GESTIÓN DE TRABAJADORES Y CONTRATOS (CON RBAC, CIFRADO LEY 29733 Y BITÁCORA T-REGISTRO)
  // --------------------------------------------------------------------------
  async listarTrabajadores(
    empresaId: string,
    tienePermisoDatosSensibles = false,
    rolUsuario?: string
  ): Promise<TrabajadorModel[]> {
    await sincronizarTrabajadoresDesdePg(empresaId);

    const list = TRABAJADORES_MEMORIA.filter(t => t.empresaId === empresaId);
    const rolNorm = (rolUsuario || '').toUpperCase();
    const esAdminOContador =
      tienePermisoDatosSensibles ||
      rolNorm === 'ADMINISTRADOR' ||
      rolNorm === 'ADMIN_ESTUDIO' ||
      rolNorm === 'CONTADOR_SENIOR' ||
      rolNorm === 'CONTADOR';

    if (esAdminOContador) {
      return list.map(t => ({
        ...t,
        cuentaBancoSueldo: t.cuentaBancoSueldoCifrada
          ? cryptoService.descifrar(t.cuentaBancoSueldoCifrada)
          : t.cuentaBancoSueldo,
        cciSueldo: t.cciSueldoCifrado
          ? cryptoService.descifrar(t.cciSueldoCifrado)
          : t.cciSueldo
      }));
    }

    const ocultarSueldo = rolNorm === 'AUDITOR_REVISOR' || rolNorm === 'AUDITOR';

    // Enmascarar datos personales confidenciales según Ley N° 29733 para ASISTENTE / AUDITOR
    return list.map(t => ({
      ...t,
      numeroDocumento: enmascararDni(t.numeroDocumento),
      direccion: '*** INFORMACIÓN CONFIDENCIAL ***',
      telefono: '*** PRIVADO ***',
      email: '***@***.***',
      sueldoBase: ocultarSueldo ? 0 : t.sueldoBase,
      cuentaBancoSueldo: '*** PROTEGIDO ***',
      cciSueldo: '*** PROTEGIDO ***'
    }));
  },

  async obtenerTrabajadorPorId(empresaId: string, id: string, tienePermisoDatosSensibles = false) {
    const trab = TRABAJADORES_MEMORIA.find(t => t.id === id && t.empresaId === empresaId);
    if (!trab) return null;
    if (tienePermisoDatosSensibles) {
      return {
        ...trab,
        cuentaBancoSueldo: trab.cuentaBancoSueldoCifrada
          ? cryptoService.descifrar(trab.cuentaBancoSueldoCifrada)
          : trab.cuentaBancoSueldo,
        cciSueldo: trab.cciSueldoCifrado
          ? cryptoService.descifrar(trab.cciSueldoCifrado)
          : trab.cciSueldo
      };
    }

    return {
      ...trab,
      numeroDocumento: enmascararDni(trab.numeroDocumento),
      direccion: '*** INFORMACIÓN CONFIDENCIAL ***',
      telefono: '*** PRIVADO ***',
      email: '***@***.***',
      cuentaBancoSueldo: '*** PROTEGIDO ***',
      cciSueldo: '*** PROTEGIDO ***'
    };
  },

  async crearTrabajador(
    empresaId: string,
    datos: Omit<TrabajadorModel, 'id' | 'empresaId' | 'version'>,
    userId: string
  ): Promise<TrabajadorModel> {
    await sincronizarTrabajadoresDesdePg(empresaId);
    validarFichaTrabajador(datos);
    const docNorm = datos.numeroDocumento.trim();
    const duplicado = TRABAJADORES_MEMORIA.find(
      t => t.empresaId === empresaId && normalizarTipoDocSunat(t.tipoDocumento) === normalizarTipoDocSunat(datos.tipoDocumento) && t.numeroDocumento === docNorm
    );
    if (duplicado) {
      throw new Error('TRABAJADOR_DUPLICADO: Ya existe un trabajador con el mismo documento en esta empresa.');
    }

    const fechaIngresoRef = datos.fechaIngreso || new Date().toISOString().split('T')[0];
    const paramRmvIngreso = await parametroRepository.obtenerParametroPorCodigo('RMV', fechaIngresoRef);
    const rmvVigente = paramRmvIngreso ? paramRmvIngreso.valorNumerico : 0;
    const tipoCont = datos.tipoContrato || 'INDETERMINADO';
    if (datos.regimenLaboral !== 'CONSTRUCCION' && tipoCont !== 'TIEMPO_PARCIAL' && Number(datos.sueldoBase) < rmvVigente) {
      throw new Error(`SUELDO_MENOR_RMV: La remuneración básica (S/ ${datos.sueldoBase}) no puede ser menor a la RMV vigente (S/ ${rmvVigente}).`);
    }

    const cargasFam = Number(datos.cargasFamiliares ?? (datos.tieneAsignacionFamiliar ? 1 : 0));
    const tieneAsig = Boolean(datos.tieneAsignacionFamiliar || cargasFam > 0);

    const ctaCifrada = datos.cuentaBancoSueldo ? cryptoService.cifrar(datos.cuentaBancoSueldo) : undefined;
    const cciCifrado = datos.cciSueldo ? cryptoService.cifrar(datos.cciSueldo) : undefined;

    const rawId = `trab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let finalId = rawId;
    let centroAlta = datos.centroCosto?.trim();

    if (db.isPostgresConnected()) {
        const uuidVal = toUuid(rawId);
        const res = await db.withEmpresaTransaction(empresaId,async client=>{
          centroAlta ||= await centroSinAsignar(client, empresaId);
          const creado=await client.query(`
          INSERT INTO trabajadores (
            id, empresa_id, tipo_documento, numero_documento, nombres, apellidos,
            fecha_nacimiento, direccion, telefono, email, fecha_ingreso, fecha_cese,
            cargo, tipo_contrato, fecha_inicio_contrato, fecha_fin_contrato,
            regimen_laboral, sueldo_base, cargas_familiares, tiene_asignacion_familiar,
            sistema_pensiones, afp_administradora, afp_tipo_comision, cuspp,
            centro_costo, cuenta_banco_sueldo, cci_sueldo, cuenta_banco_sueldo_cifrada,
            cci_sueldo_cifrado, banco_sueldo, afiliado_eps, remuneraciones_previas_anio,
            retenciones_previas_5ta_anio, deduccion_adicional_3uit, activo, version, construccion_json
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
            $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
            $31, $32, $33, $34, $35, $36, $37::jsonb
          )
          RETURNING id
        `, [
          uuidVal, empresaId, datos.tipoDocumento, docNorm, datos.nombres, datos.apellidos,
          datos.fechaNacimiento || null, datos.direccion || null, datos.telefono || null, datos.email || null,
          datos.fechaIngreso, datos.fechaCese || null, datos.cargo, tipoCont,
          datos.fechaInicioContrato || datos.fechaIngreso, datos.fechaFinContrato || null, datos.regimenLaboral || 'GENERAL',
          datos.sueldoBase, cargasFam, tieneAsig,
          datos.sistemaPensiones, datos.afpAdministradora || null, datos.afpTipoComision || 'FLUJO',
          datos.cuspp || null, centroAlta || 'ADMINISTRACION', null, null,
          ctaCifrada || null, cciCifrado || null, datos.bancoSueldo || null,
          Boolean(datos.afiliadoEps), datos.remuneracionesPreviasAnio || 0, datos.retencionesPrevias5taAnio || 0,
          datos.deduccionAdicional3Uit || 0, datos.activo ?? true, 1, JSON.stringify(datos.construccion || null)
        ]);
          await guardarMovimientoLaboral(client,empresaId,creado.rows[0].id,userId,
            {...datos,numeroDocumento:docNorm} as TrabajadorModel,'ALTA',datos.fechaIngreso);
          if(datos.fechaCese)await guardarMovimientoLaboral(client,empresaId,creado.rows[0].id,userId,
            {...datos,numeroDocumento:docNorm} as TrabajadorModel,'BAJA',datos.fechaCese);
          return creado;
        });
        if (res.rows.length > 0) {
          finalId = String(res.rows[0].id);
        }
    }

    const nuevo: TrabajadorModel = {
      id: finalId,
      empresaId,
      ...datos,
      numeroDocumento: docNorm,
      cargasFamiliares: cargasFam,
      tieneAsignacionFamiliar: tieneAsig,
      cuentaBancoSueldoCifrada: ctaCifrada,
      cciSueldoCifrado: cciCifrado,
      tipoContrato: datos.tipoContrato || 'INDETERMINADO',
      fechaInicioContrato: datos.fechaInicioContrato || datos.fechaIngreso,
      centroCosto: centroAlta || 'ADMINISTRACION',
      activo: datos.activo ?? true,
      version: 1
    };

    TRABAJADORES_MEMORIA.push(nuevo);

    // Registrar movimiento de ALTA en T-Registro
    if(!db.isPostgresConnected())TREGISTRO_MOVIMIENTOS_MEMORIA.unshift({
      id: `treg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      empresaId,
      trabajadorId: nuevo.id,
      trabajadorDocumento: nuevo.numeroDocumento,
      trabajadorNombre: `${nuevo.apellidos}, ${nuevo.nombres}`,
      tipoMovimiento: 'ALTA',
      fechaEfectiva: nuevo.fechaIngreso,
      detalleCambio: `Alta de trabajador (${nuevo.regimenLaboral} / ${nuevo.sistemaPensiones}${nuevo.afpAdministradora ? ' ' + nuevo.afpAdministradora : ''})`,
      lineaEstructuraTxt: construirLineaTRegistroPer(nuevo, 'ALTA'),
      usuarioId: userId,
      createdAt: new Date().toISOString()
    });

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: 'CREAR_TRABAJADOR',
      tabla: 'trabajadores',
      registroId: nuevo.id,
      valoresNuevos: sanitizarTrabajadorParaLog(nuevo)
    });

    return nuevo;
  },

  async actualizarTrabajador(
    empresaId: string,
    id: string,
    datos: Partial<TrabajadorModel>,
    userId: string
  ): Promise<TrabajadorModel> {
    await sincronizarTrabajadoresDesdePg(empresaId);
    const anterior = TRABAJADORES_MEMORIA.find(t => t.id === id && t.empresaId === empresaId);
    if (!anterior) throw new Error('TRABAJADOR_NO_ENCONTRADO');
    const trab = structuredClone(anterior);

    const habiaCese = Boolean(trab.fechaCese);
    Object.assign(trab, datos);
    if (datos.cuentaBancoSueldo !== undefined) {
      trab.cuentaBancoSueldoCifrada = datos.cuentaBancoSueldo ? cryptoService.cifrar(datos.cuentaBancoSueldo) : undefined;
    }
    if (datos.cciSueldo !== undefined) {
      trab.cciSueldoCifrado = datos.cciSueldo ? cryptoService.cifrar(datos.cciSueldo) : undefined;
    }
    if (datos.cargasFamiliares !== undefined && datos.tieneAsignacionFamiliar === undefined) {
      trab.tieneAsignacionFamiliar = datos.cargasFamiliares > 0;
    }
    trab.version++;

    validarFichaTrabajador(trab);
    if (!trab.cuentaBancoSueldoCifrada && trab.cuentaBancoSueldo) trab.cuentaBancoSueldoCifrada = cryptoService.cifrar(trab.cuentaBancoSueldo);
    if (!trab.cciSueldoCifrado && trab.cciSueldo) trab.cciSueldoCifrado = cryptoService.cifrar(trab.cciSueldo);
    const esBajaNueva = !habiaCese && Boolean(trab.fechaCese);
    if (esBajaNueva) {
      trab.activo = false;
    }

    if (db.isPostgresConnected()) {
      const campos: Record<string, unknown> = {
        tipo_documento: trab.tipoDocumento, numero_documento: trab.numeroDocumento, nombres: trab.nombres, apellidos: trab.apellidos,
        fecha_nacimiento: trab.fechaNacimiento || null, direccion: trab.direccion || null, telefono: trab.telefono || null, email: trab.email || null,
        fecha_ingreso: trab.fechaIngreso, fecha_cese: trab.fechaCese || null, motivo_cese: trab.motivoCese || null,
        cargo: trab.cargo, tipo_contrato: trab.tipoContrato, fecha_inicio_contrato: trab.fechaInicioContrato || trab.fechaIngreso,
        fecha_fin_contrato: trab.fechaFinContrato || null, regimen_laboral: trab.regimenLaboral, sueldo_base: trab.sueldoBase,
        cargas_familiares: trab.cargasFamiliares || 0, tiene_asignacion_familiar: trab.tieneAsignacionFamiliar,
        sistema_pensiones: trab.sistemaPensiones, afp_administradora: trab.afpAdministradora || null,
        afp_tipo_comision: trab.afpTipoComision || 'FLUJO', cuspp: trab.cuspp || null, centro_costo: trab.centroCosto,
        cuenta_banco_sueldo: null, cci_sueldo: null, cuenta_banco_sueldo_cifrada: trab.cuentaBancoSueldoCifrada || null,
        cci_sueldo_cifrado: trab.cciSueldoCifrado || null, banco_sueldo: trab.bancoSueldo || null, afiliado_eps: trab.afiliadoEps || false,
        remuneraciones_previas_anio: trab.remuneracionesPreviasAnio || 0, retenciones_previas_5ta_anio: trab.retencionesPrevias5taAnio || 0,
        construccion_json: trab.regimenLaboral === 'CONSTRUCCION' ? JSON.stringify(trab.construccion) : null, activo: trab.activo
      };
      const valores = Object.values(campos);
      await db.withEmpresaTransaction(empresaId,async client=>{
      const resultado = await client.query(`UPDATE trabajadores SET ${Object.keys(campos).map((campo, i) => `${campo} = $${i + 1}`).join(', ')},
        version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = $${valores.length + 1} AND empresa_id = $${valores.length + 2} RETURNING id`,
        [...valores, id, empresaId]);
      if (!resultado.rows.length) throw new Error('TRABAJADOR_NO_ENCONTRADO');
      await guardarMovimientoLaboral(client,empresaId,id,userId,trab,esBajaNueva?'BAJA':'MODIFICACION',esBajaNueva?trab.fechaCese:undefined);
      });
    }
    Object.assign(anterior, trab);

    if(!db.isPostgresConnected())TREGISTRO_MOVIMIENTOS_MEMORIA.unshift({
      id: `treg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      empresaId,
      trabajadorId: trab.id,
      trabajadorDocumento: trab.numeroDocumento,
      trabajadorNombre: `${trab.apellidos}, ${trab.nombres}`,
      tipoMovimiento: esBajaNueva ? 'BAJA' : 'MODIFICACION',
      fechaEfectiva: esBajaNueva ? (trab.fechaCese || new Date().toISOString().split('T')[0]) : new Date().toISOString().split('T')[0],
      motivoBaja: esBajaNueva ? (trab.motivoCese || '01') : undefined,
      detalleCambio: esBajaNueva
        ? `Baja de trabajador con fecha ${trab.fechaCese} (Motivo: ${trab.motivoCese || '01'})`
        : `Modificación contractual/salarial (Sueldo S/ ${trab.sueldoBase.toFixed(2)} - ${trab.sistemaPensiones})`,
      lineaEstructuraTxt: construirLineaTRegistroPer(trab, esBajaNueva ? 'BAJA' : 'MODIFICACION'),
      usuarioId: userId,
      createdAt: new Date().toISOString()
    });

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: esBajaNueva ? 'BAJA_TRABAJADOR' : 'ACTUALIZAR_TRABAJADOR',
      tabla: 'trabajadores',
      registroId: trab.id,
      valoresNuevos: sanitizarTrabajadorParaLog(trab)
    });

    return trab;
  },

  // --------------------------------------------------------------------------
  // 2. CÁLCULO DE RETENCIÓN DE 5TA CATEGORÍA CON PROYECCIÓN ANUAL (ART. 40° Y 46° LIR)
  // --------------------------------------------------------------------------
  async calcularProyeccionQuintaCategoria(params: {
    empresaId: string;
    trabajador: TrabajadorModel;
    mes: string; // YYYY-MM
    remuneracionOrdinariaMes: number;
    ingresosVariablesMes: number;
    remuneracionMensualContrato: number; // Sueldo base mensual + asignación familiar completa
    deduccionAdicional3Uit?: number; // Art. 46° LIR 2do párrafo (hasta 3 UIT en regularización / gastos sustentados)
    incluirGratificacionEnProyeccion?: boolean;
    gratificacionPagadaMes?: number;
    bonificacionExtraPagadaMes?: number;
    historialPlanillas?:PlanillaModel[];
  }): Promise<ProyeccionQuintaDetalle> {
    const {
      empresaId,
      trabajador,
      mes,
      remuneracionOrdinariaMes,
      ingresosVariablesMes,
      remuneracionMensualContrato,
      deduccionAdicional3Uit: deduccionAdicionalInput
    } = params;
    const [anioStr, mesStr] = mes.split('-');
    const anio = Number(anioStr);
    const mesNumero = Number(mesStr);
    const fechaRef = `${mes}-28`;

    const valorUit = await parametroRepository.obtenerUitPorAnio(anio);
    const numUitDeduccion = await parametroRepository.obtenerValorNumerico('DEDUCCION_5TA_UIT', 7, fechaRef);
    const topeUitAdicional = await parametroRepository.obtenerValorNumerico('TOPE_DEDUCCION_ADICIONAL_5TA_UIT', 3, fechaRef);
    const tasaT1 = await parametroRepository.obtenerValorNumerico('TASA_5TA_TRAMO_1', 0.08, fechaRef);
    const tasaT2 = await parametroRepository.obtenerValorNumerico('TASA_5TA_TRAMO_2', 0.14, fechaRef);
    const tasaT3 = await parametroRepository.obtenerValorNumerico('TASA_5TA_TRAMO_3', 0.17, fechaRef);
    const tasaT4 = await parametroRepository.obtenerValorNumerico('TASA_5TA_TRAMO_4', 0.20, fechaRef);
    const tasaT5 = await parametroRepository.obtenerValorNumerico('TASA_5TA_TRAMO_5', 0.30, fechaRef);
    const tasaBonifExtra = trabajador.afiliadoEps
      ? await parametroRepository.obtenerValorNumerico('TASA_BONIF_EXTRA_EPS', 0.0675, fechaRef)
      : await parametroRepository.obtenerValorNumerico('TASA_BONIF_EXTRA_ESSALUD', 0.09, fechaRef);

    // 1. Remuneraciones anteriores percibidas en el año (meses 1 .. mesNumero - 1)
    // Incluye remuneraciones y retenciones acreditadas de empleadores anteriores (Certificado de 5ta Categoría - Art. 41° Rgto. LIR)
    const historial=params.historialPlanillas ?? (await cargarPlanillasDesdePg(empresaId,undefined,anioStr)) ?? PLANILLAS_MEMORIA;
    const planillasAnioPrevias = historial.filter(
      p => p.empresaId === empresaId && p.mes.startsWith(`${anio}-`) && Number(p.mes.split('-')[1]) < mesNumero
    );

    let remAnteriores = Money.create(trabajador.remuneracionesPreviasAnio || 0);
    let retencionesPreviasReales = Money.create(trabajador.retencionesPrevias5taAnio || 0);
    const mesCorteRetenciones = obtenerMesCorteRetencionesPrevias(mesNumero);

    const tieneAsigFamiliar = Boolean(trabajador.tieneAsignacionFamiliar || (trabajador.cargasFamiliares || 0) > 0);
    const obtenerRemContratoHistoricaMes = async (periodoMes: string) => {
      if (trabajador.regimenLaboral === 'CONSTRUCCION') return Money.create(remuneracionMensualContrato);
      if (!tieneAsigFamiliar) {
        return Money.create(trabajador.sueldoBase);
      }
      const fRefMes = `${periodoMes}-15`;
      const pRmvHist = await parametroRepository.obtenerParametroPorCodigo('RMV', fRefMes);
      const rmvHist = pRmvHist ? pRmvHist.valorNumerico : 0;
      const tasaAfHist = await parametroRepository.obtenerValorNumerico('TASA_ASIGNACION_FAMILIAR', 0.10, fRefMes);
      const afHist = Money.round(Money.create(rmvHist).times(tasaAfHist));
      return Money.add(Money.create(trabajador.sueldoBase), afHist);
    };

    const ingresoPosteriorInicioAnio = trabajador.fechaIngreso > `${anio}-01-01`;
    let mesesPreviosSinPlanilla = 0;
    let primerMesSinPlanilla = 0;
    for (let m = 1; m < mesNumero; m++) {
      const mStr = `${anio}-${String(m).padStart(2, '0')}`;
      const pl = planillasAnioPrevias.find(p => p.mes === mStr);
      const linea = pl?.lineas.find(l => l.trabajadorId === trabajador.id);

      if (linea) {
        remAnteriores = Money.add(remAnteriores, Money.sub(Money.sub(linea.totalRemuneracion,linea.detalleCalculo?.construccion?.cts || 0),linea.detalleCalculo?.mensual?.totalSubsidios || 0));
        if (m <= mesCorteRetenciones) {
          retencionesPreviasReales = Money.add(retencionesPreviasReales, Money.create(linea.retencionQuinta));
        }
      } else if ((trabajador.remuneracionesPreviasAnio || 0) === 0 || ingresoPosteriorInicioAnio) {
        const diasM = calcularDiasLaborablesMes(mStr, trabajador.fechaIngreso, trabajador.fechaCese);
        if (diasM > 0) {
          const remContratoMesHist = await obtenerRemContratoHistoricaMes(mStr);
          const remMesEst = Money.round(remContratoMesHist.times(diasM).dividedBy(30));
          remAnteriores = Money.add(remAnteriores, remMesEst);
          if (m <= mesCorteRetenciones) {
            mesesPreviosSinPlanilla++;
            if (primerMesSinPlanilla === 0) primerMesSinPlanilla = m;
          }
        }
      }
    }

    // 2. Meses restantes por percibir en el año (mesNumero + 1 .. 12)
    // Si el trabajador cesa en este mes, los meses restantes proyectados son 0
    const cesaEnEsteMesOAntes = Boolean(trabajador.fechaCese && trabajador.fechaCese <= `${mes}-31`);
    const mesesRestantes = cesaEnEsteMesOAntes ? 0 : Math.max(0, 12 - mesNumero);
    const remProyectadaRestante = Money.round(Money.create(remuneracionMensualContrato).times(mesesRestantes));

    // 3. Gratificaciones ordinarias (Julio y Diciembre) + Bonificación Extraordinaria (9% / 6.75%)
    // Régimen General = 1.0 por semestre; MYPE Pequeña = 0.5 por semestre; MYPE Micro = 0.0
    const factorRegimenGratif =
      trabajador.regimenLaboral === 'GENERAL' ? 1.0 :
        trabajador.regimenLaboral === 'MYPE_PEQUENA' ? 0.5 : 0.0;

    // Cálculo proporcional de meses completos en cada semestre según fechaIngreso (Ley N° 27735 Art. 2° y 3°)
    let mesesGratifJulio = 0;
    let mesesGratifDiciembre = 0;
    for (let m = 1; m <= 6; m++) {
      const mStr = `${anio}-${String(m).padStart(2, '0')}`;
      const fCeseJul = cesaEnEsteMesOAntes && mesNumero <= 6 ? trabajador.fechaCese : undefined;
      if (calcularDiasLaborablesMes(mStr, trabajador.fechaIngreso, fCeseJul) >= 30) {
        mesesGratifJulio++;
      }
    }
    if (!cesaEnEsteMesOAntes) {
      for (let m = 7; m <= 12; m++) {
        const mStr = `${anio}-${String(m).padStart(2, '0')}`;
        if (calcularDiasLaborablesMes(mStr, trabajador.fechaIngreso, undefined) >= 30) {
          mesesGratifDiciembre++;
        }
      }
    }

    // Comprobar si ya tiene gratificación real registrada en el año
    const gratifsRealesAnio = GRATIFICACIONES_MEMORIA.filter(
      g => g.empresaId === empresaId && g.trabajadorId === trabajador.id && g.periodo.startsWith(`${anio}-`)
    );

    let gratifProyectada = Money.create(0);
    let bonifExtraProyectada = Money.create(0);

    if (gratifsRealesAnio.length > 0) {
      for (const g of gratifsRealesAnio) {
        gratifProyectada = Money.add(gratifProyectada, Money.create(g.gratificacionOrdinaria));
        bonifExtraProyectada = Money.add(bonifExtraProyectada, Money.create(g.bonificacionExtraordinaria));
      }
      // Si aún falta diciembre y no cesa
      if (!cesaEnEsteMesOAntes && mesNumero <= 12 && !gratifsRealesAnio.some(g => g.semestre === 'DICIEMBRE')) {
        const gDic = Money.round(
          Money.create(remuneracionMensualContrato).times(factorRegimenGratif).dividedBy(6).times(mesesGratifDiciembre)
        );
        const bDic = Money.round(gDic.times(tasaBonifExtra));
        gratifProyectada = Money.add(gratifProyectada, gDic);
        bonifExtraProyectada = Money.add(bonifExtraProyectada, bDic);
      }
    } else {
      const remContratoJulio = mesesGratifJulio > 0 && mesNumero > 7
        ? await obtenerRemContratoHistoricaMes(`${anio}-07`)
        : Money.create(remuneracionMensualContrato);
      const gJul = Money.round(
        remContratoJulio.times(factorRegimenGratif).dividedBy(6).times(mesesGratifJulio)
      );
      const bJul = Money.round(gJul.times(tasaBonifExtra));
      const gDic = Money.round(
        Money.create(remuneracionMensualContrato).times(factorRegimenGratif).dividedBy(6).times(mesesGratifDiciembre)
      );
      const bDic = Money.round(gDic.times(tasaBonifExtra));
      gratifProyectada = Money.add(gJul, gDic);
      bonifExtraProyectada = Money.add(bJul, bDic);
    }

    if (trabajador.regimenLaboral === 'CONSTRUCCION') {
      let diasPrimerTramo = 0;
      let diasSegundoTramo = 0;
      for (let m = 1; m <= 12; m++) {
        const dias = calcularDiasLaborablesMes(`${anio}-${String(m).padStart(2, '0')}`, trabajador.fechaIngreso, trabajador.fechaCese);
        if (m <= 7) diasPrimerTramo += dias; else diasSegundoTramo += dias;
      }
      const totalGratif = trabajador.sueldoBase * 40 * (diasPrimerTramo / 210 + diasSegundoTramo / 150);
      const yaPagada = planillasAnioPrevias.reduce((acc, p) => acc + (p.lineas.find(l => l.trabajadorId === trabajador.id)?.detalleCalculo?.construccion?.gratificacion || 0), params.gratificacionPagadaMes || 0);
      const bonifPagada = planillasAnioPrevias.reduce((acc, p) => acc + (p.lineas.find(l => l.trabajadorId === trabajador.id)?.detalleCalculo?.construccion?.bonificacionExtra || 0), params.bonificacionExtraPagadaMes || 0);
      gratifProyectada = Money.round(Money.create(Math.max(0, totalGratif - yaPagada)));
      bonifExtraProyectada = Money.round(Money.create(Math.max(0, totalGratif * tasaBonifExtra - bonifPagada)));
    }

    // 4. Renta Bruta Anual Proyectada
    const remMesTotal = Money.add(Money.create(remuneracionOrdinariaMes), Money.create(ingresosVariablesMes));
    const rentaBrutaAnual = Money.add(
      remAnteriores,
      Money.add(remMesTotal, Money.add(remProyectadaRestante, Money.add(gratifProyectada, bonifExtraProyectada)))
    );

    // 5. Deducción fija de 7 UIT + Deducción adicional de hasta 3 UIT (Art. 46° TUO LIR)
    // Nota normativa: La deducción adicional de hasta 3 UIT (arrendamiento, honorarios médicos, hoteles/restaurantes, EsSalud trab. hogar)
    // se liquida prioritariamente en la regularización anual (diciembre o declaración jurada anual del trabajador) cuando está acreditada.
    const deduccion7Uit = Money.round(Money.create(valorUit).times(numUitDeduccion));
    const topeAdicionalSoles = Money.toNumber(Money.round(Money.create(valorUit).times(topeUitAdicional)));
    const montoAdicionalSolicitado = Number(deduccionAdicionalInput ?? trabajador.deduccionAdicional3Uit ?? 0);
    const deduccionAdicional3Uit = Money.round(
      Money.create(Math.max(0, Math.min(montoAdicionalSolicitado, topeAdicionalSoles)))
    );
    const totalDeduccionUit = Money.add(deduccion7Uit, deduccionAdicional3Uit);

    const rentaNetaAnual = Money.toNumber(rentaBrutaAnual) > Money.toNumber(totalDeduccionUit)
      ? Money.sub(rentaBrutaAnual, totalDeduccionUit)
      : Money.create(0);

    // 6. Aplicación de Escala Progresiva Acumulativa por Tramos (5, 20, 35, 45, >45 UIT)
    const tope1 = 5 * valorUit;
    const tope2 = 20 * valorUit;
    const tope3 = 35 * valorUit;
    const tope4 = 45 * valorUit;
    const rnNum = Money.toNumber(rentaNetaAnual);

    const calcularImpuestoPorTramos = (rnNumCalc: number) => {
      const b1 = Math.max(0, Math.min(rnNumCalc, tope1));
      const b2 = Math.max(0, Math.min(rnNumCalc - tope1, tope2 - tope1));
      const b3 = Math.max(0, Math.min(rnNumCalc - tope2, tope3 - tope2));
      const b4 = Math.max(0, Math.min(rnNumCalc - tope3, tope4 - tope3));
      const b5 = Math.max(0, rnNumCalc - tope4);
      const i1 = Money.round(Money.create(b1).times(tasaT1));
      const i2 = Money.round(Money.create(b2).times(tasaT2));
      const i3 = Money.round(Money.create(b3).times(tasaT3));
      const i4 = Money.round(Money.create(b4).times(tasaT4));
      const i5 = Money.round(Money.create(b5).times(tasaT5));
      return {
        impT1: i1,
        impT2: i2,
        impT3: i3,
        impT4: i4,
        impT5: i5,
        total: Money.add(i1, Money.add(i2, Money.add(i3, Money.add(i4, i5))))
      };
    };

    const tramosActuales = calcularImpuestoPorTramos(rnNum);
    const { impT1, impT2, impT3, impT4, impT5 } = tramosActuales;
    const impuestoAnual = tramosActuales.total;

    // Si no hubo planillas previas reales pero estamos en mes > 3 y proyectamos meses previos sin certificado externo,
    // estimar las retenciones previas usando la remuneración e impuesto proyectado vigente durante esos meses previos
    if (
      mesesPreviosSinPlanilla > 0 &&
      (trabajador.retencionesPrevias5taAnio || 0) === 0 &&
      (trabajador.remuneracionesPreviasAnio || 0) === 0 &&
      mesCorteRetenciones > 0
    ) {
      const mHistStr = `${anio}-${String(primerMesSinPlanilla || 1).padStart(2, '0')}`;
      const remHist = await obtenerRemContratoHistoricaMes(mHistStr);
      let mesesActivosAnio = 0;
      for (let m = 1; m <= 12; m++) {
        if (calcularDiasLaborablesMes(`${anio}-${String(m).padStart(2, '0')}`, trabajador.fechaIngreso, undefined) > 0) {
          mesesActivosAnio++;
        }
      }
      const gHistJul = Money.round(remHist.times(factorRegimenGratif).dividedBy(6).times(mesesGratifJulio));
      const bHistJul = Money.round(gHistJul.times(tasaBonifExtra));
      const gHistDic = Money.round(remHist.times(factorRegimenGratif).dividedBy(6).times(mesesGratifDiciembre));
      const bHistDic = Money.round(gHistDic.times(tasaBonifExtra));
      const rbHist = Money.add(
        Money.round(remHist.times(mesesActivosAnio)),
        Money.add(gHistJul, Money.add(bHistJul, Money.add(gHistDic, bHistDic)))
      );
      const rnHist = Money.toNumber(rbHist) > Money.toNumber(totalDeduccionUit)
        ? Money.toNumber(Money.sub(rbHist, totalDeduccionUit))
        : 0;
      const impHistAnual = calcularImpuestoPorTramos(rnHist).total;
      const divisorBaseHist = mesesActivosAnio > 0 ? mesesActivosAnio : 12;
      const retencionEstimadaMesesSinPlanilla = Money.round(
        impHistAnual.dividedBy(divisorBaseHist).times(mesesPreviosSinPlanilla)
      );
      retencionesPreviasReales = Money.add(retencionesPreviasReales, retencionEstimadaMesesSinPlanilla);
    }

    const divisor = obtenerDivisorQuintaCategoria(mesNumero);
    const saldoImpuesto = Money.toNumber(impuestoAnual) > Money.toNumber(retencionesPreviasReales)
      ? Money.sub(impuestoAnual, retencionesPreviasReales)
      : Money.create(0);

    const retencionMensual = Money.round(saldoImpuesto.dividedBy(divisor));

    return {
      anio,
      mesNumero,
      valorUit,
      remuneracionesAnteriores: Money.toNumber(remAnteriores),
      remuneracionOrdinariaMes: Money.toNumber(Money.round(remuneracionOrdinariaMes)),
      ingresosVariablesMes: Money.toNumber(Money.round(ingresosVariablesMes)),
      remuneracionProyectadaRestante: Money.toNumber(remProyectadaRestante),
      gratificacionesProyectadas: Money.toNumber(gratifProyectada),
      bonificacionExtraProyectada: Money.toNumber(bonifExtraProyectada),
      rentaBrutaAnualProyectada: Money.toNumber(rentaBrutaAnual),
      deduccion7Uit: Money.toNumber(deduccion7Uit),
      deduccionAdicional3Uit: Money.toNumber(deduccionAdicional3Uit),
      rentaNetaAnualQuinta: Money.toNumber(rentaNetaAnual),
      impuestoTramo1_8pct: Money.toNumber(impT1),
      impuestoTramo2_14pct: Money.toNumber(impT2),
      impuestoTramo3_17pct: Money.toNumber(impT3),
      impuestoTramo4_20pct: Money.toNumber(impT4),
      impuestoTramo5_30pct: Money.toNumber(impT5),
      impuestoAnualCalculado: Money.toNumber(impuestoAnual),
      retencionesAnterioresDeducibles: Money.toNumber(retencionesPreviasReales),
      divisorMes: divisor,
      retencionMensual: Money.toNumber(retencionMensual),
      remuneracionBrutaAnualProyectada: Money.toNumber(rentaBrutaAnual),
      impuestoAnualProyectado: Money.toNumber(impuestoAnual)
    } as any;
  },

  // --------------------------------------------------------------------------
  // 3. CÁLCULO DE PLANILLA MENSUAL (SUELDOS, HORAS EXTRAS, BAJA MITAD DE MES, 5TA)
  // --------------------------------------------------------------------------
  async listarPlanillas(empresaId: string): Promise<PlanillaModel[]> {
    const desdePg = await cargarPlanillasDesdePg(empresaId);
    if (desdePg !== null) {
      return desdePg;
    }
    return PLANILLAS_MEMORIA.filter(p => p.empresaId === empresaId);
  },

  async obtenerPlanillaPorMes(empresaId: string, mes: string): Promise<PlanillaModel | null> {
    const desdePg = await cargarPlanillasDesdePg(empresaId, mes);
    if (desdePg !== null) {
      return desdePg[0] || null;
    }
    return PLANILLAS_MEMORIA.find(p => p.empresaId === empresaId && p.mes === mes) || null;
  },

  async calcularPlanilla(
    empresaId: string,
    periodoId: string,
    mes: string,
    userId: string,
    novedades?: NovedadTrabajadorMes[],
    versionEsperada?:number
  ): Promise<PlanillaModel> {
    if(db.isPostgresConnected()) await comprobarDevengoSol(empresaId,mes);
    // Sincronizar trabajadores y planilla previa desde PostgreSQL si está conectado
    await sincronizarTrabajadoresDesdePg(empresaId);
    const historialPlanillas=(await cargarPlanillasDesdePg(empresaId, undefined, mes.slice(0,4))) ?? PLANILLAS_MEMORIA.filter(p=>p.empresaId===empresaId&&p.mes.startsWith(mes.slice(0,4)+'-'));

    // 1. Validar Período Contable Abierto
    const estadoPeriodo = await periodoService.obtenerEstadoPeriodo(empresaId, mes);
    if (estadoPeriodo === 'CERRADO' || estadoPeriodo === 'BLOQUEADO') {
      throw new Error(`PERIODO_CERRADO: El período ${mes} se encuentra ${estadoPeriodo}. No se puede calcular planilla.`);
    }

    // 2. Comprobar si ya existe planilla y si está contabilizada
    const planillaExistente = historialPlanillas.find(p => p.empresaId === empresaId && p.mes === mes);
    const versionInicial=planillaExistente?.version || 0;
    if(versionEsperada!==undefined&&versionEsperada!==versionInicial) throw new Error('PLANILLA_ACTUALIZADA: La planilla cambió. Vuelva a cargarla.');
    if (planillaExistente && (planillaExistente.estado === 'CONTABILIZADA' || planillaExistente.estado === 'PAGADA')) {
      throw new Error('PLANILLA_CONTABILIZADA: No se puede recalcular una planilla ya contabilizada. Debe anular el asiento contable primero.');
    }

    // 3. Obtener Parámetros Tributarios y Laborales vigentes para el PERÍODO de la planilla con validación de advertencias
    const fechaRef = `${mes}-28`;
    const valParams = await parametroRepository.obtenerValidacionParametrosPlanilla(mes);
    const paramRmv = (await parametroRepository.obtenerParametroPorCodigo('RMV', fechaRef))
      || (await parametroRepository.obtenerParametroPorCodigo('RMV_2026', fechaRef));
    const paramEssalud = await parametroRepository.obtenerParametroPorCodigo('TASA_ESSALUD', fechaRef);
    const paramOnp = await parametroRepository.obtenerParametroPorCodigo('TASA_ONP', fechaRef);
    const paramAsigFam = await parametroRepository.obtenerParametroPorCodigo('TASA_ASIGNACION_FAMILIAR', fechaRef);
    const paramHe25 = await parametroRepository.obtenerParametroPorCodigo('TASA_HORA_EXTRA_25', fechaRef);
    const paramHe35 = await parametroRepository.obtenerParametroPorCodigo('TASA_HORA_EXTRA_35', fechaRef);
    const paramTopeSeguro = await parametroRepository.obtenerParametroPorCodigo('TOPE_PRIMA_SEGURO_AFP', fechaRef);

    const rmvMonto = paramRmv ? paramRmv.valorNumerico : valParams.rmv;
    const tasaEssalud = paramEssalud ? paramEssalud.valorNumerico : 0.09;
    const tasaOnp = paramOnp ? paramOnp.valorNumerico : 0.13;
    const tasaAsigFam = paramAsigFam ? paramAsigFam.valorNumerico : 0.10;
    const sobretasaHe25 = paramHe25 ? paramHe25.valorNumerico : 0.25;
    const sobretasaHe35 = paramHe35 ? paramHe35.valorNumerico : 0.35;
    const topePrimaSeguro = paramTopeSeguro ? paramTopeSeguro.valorNumerico : valParams.topeRmaSeguro;
    // Asignación Familiar (Ley N° 25129 Art. 1° y 2° / D.S. N° 035-90-TR Art. 3°):
    // 10% de la RMV vigente en el período, pago único por trabajador con derecho, independiente del número de hijos.
    const montoAsignacionFamiliarFijo = Money.toNumber(Money.round(Money.create(rmvMonto).times(tasaAsigFam)));

    // 4. Seleccionar trabajadores que laboraron en el mes (activos o con fechaCese dentro del mes)
    const trabajadoresPeriodo = TRABAJADORES_MEMORIA.filter(t => {
      if (t.empresaId !== empresaId) return false;
      const dias = calcularDiasLaborablesMes(mes, t.fechaIngreso, t.fechaCese);
      return (t.activo || Boolean(t.fechaCese && t.fechaCese.startsWith(mes))) && dias > 0;
    });

    if (trabajadoresPeriodo.length === 0) {
      throw new Error('SIN_TRABAJADORES: No hay trabajadores activos o con vínculo laboral vigente en el período para procesar la planilla.');
    }

    const lineas: PlanillaLineaModel[] = [];
    let totIngresos = Money.create(0);
    let totDescuentos = Money.create(0);
    let totAportesPatronales = Money.create(0);
    let totNeto = Money.create(0);

    const planillaId = planillaExistente
      ? planillaExistente.id
      : (db.isPostgresConnected() && esUuidValido(empresaId) ? crypto.randomUUID() : `pla-${crypto.randomUUID()}`);

    for (const trab of trabajadoresPeriodo) {
      validarFichaTrabajador(trab);
      // Validación normativa RMV del PERÍODO: Si la RMV subió en el período de la planilla, el sueldo base a jornada completa no puede ser inferior a la RMV vigente del período.
      if (trab.regimenLaboral !== 'CONSTRUCCION' && (trab.tipoContrato || 'INDETERMINADO') !== 'TIEMPO_PARCIAL' && trab.sueldoBase < rmvMonto) {
        throw new Error(
          `SUELDO_MENOR_RMV_PERIODO: El trabajador ${trab.apellidos}, ${trab.nombres} tiene sueldo base S/ ${trab.sueldoBase.toFixed(2)}, menor a la RMV vigente en el período ${mes} (S/ ${rmvMonto.toFixed(2)}). Actualice su remuneración contractual antes de procesar el período.`
        );
      }

      const nov = novedades?.find(n => n.trabajadorId === trab.id) || planillaExistente?.lineas.find(l => l.trabajadorId === trab.id)?.detalleCalculo?.novedades;
      const diasCalendarioTrab = calcularDiasLaborablesMes(mes, trab.fechaIngreso, trab.fechaCese);
      const diasFaltas = Number(nov?.diasFaltas || 0);
      const diasSuspensionPerfecta = Number(nov?.diasSuspensionPerfecta || 0);
      const totalDiasNoLaborados = diasFaltas + diasSuspensionPerfecta;
      const minutosTardanza = Number(nov?.minutosTardanza || 0);
      let diasLaborados = nov?.diasLaborados !== undefined
        ? Math.max(0, Math.min(30, nov.diasLaborados))
        : Math.max(0, diasCalendarioTrab - totalDiasNoLaborados);

      // Remuneración básica proporcional a los días de vínculo laboral en el mes (ej. baja a mitad de mes: 15/30)
      let sueldoBasico = Money.round(Money.create(trab.sueldoBase).times(diasCalendarioTrab).dividedBy(30));
      const contextoMensual = { regimenLaboral:trab.regimenLaboral,mes,sueldoPeriodo:Money.toNumber(sueldoBasico),
        diasBase:diasCalendarioTrab,diasCalendarioVinculo:diasCalendarioDeVinculo(mes,trab.fechaIngreso,trab.fechaCese),diasFaltas,diasSuspensionPerfecta };
      const novedadesMensuales=normalizarNovedadesMensuales(nov || {},contextoMensual);
      const mensual:DesgloseMensual|undefined=trab.regimenLaboral === 'CONSTRUCCION' ? undefined : calcularDesgloseMensual(contextoMensual,novedadesMensuales);
      if (mensual) {
        sueldoBasico=Money.create(mensual.basicoOrdinario);
        if (nov?.diasLaborados === undefined || mensual.diasVacaciones + mensual.diasSubsidioEnfermedad + mensual.diasSubsidioMaternidad > 0) diasLaborados=mensual.diasOrdinarios;
        else { mensual.diasOrdinarios=diasLaborados; mensual.horasOrdinarias=nov?.horasOrdinarias ?? diasLaborados*8; }
      }
      // Asignación familiar: 10% de RMV una sola vez por trabajador con derecho (independiente de si tiene 1 o 4 hijos)
      const tieneAsig = Boolean(trab.tieneAsignacionFamiliar || (trab.cargasFamiliares || 0) > 0);
      let asigFamiliar = (tieneAsig && (diasLaborados > 0 || (mensual?.diasVacaciones || 0) > 0)) ? Money.create(montoAsignacionFamiliarFijo) : Money.create(0);

      // Valor hora ordinaria = (Sueldo Base + Asignación Familiar) / 30 / 8
      let remOrdinariaContrato = Money.add(
        Money.create(trab.sueldoBase),
        tieneAsig ? Money.create(montoAsignacionFamiliarFijo) : Money.create(0)
      );
      const valorHora = trab.regimenLaboral === 'CONSTRUCCION' ? Money.create(trab.sueldoBase).dividedBy(8) : remOrdinariaContrato.dividedBy(240);

      // Horas extras 25% y 35%
      const cantHe25 = Number(nov?.horasExtras25 || 0);
      const cantHe35 = Number(nov?.horasExtras35 || 0);
      let montoHe25 = Money.round(valorHora.times(1 + sobretasaHe25).times(cantHe25));
      let montoHe35 = Money.round(valorHora.times(1 + sobretasaHe35).times(cantHe35));
      let horasExtras = nov?.horasExtrasMonto !== undefined
        ? Money.round(Money.create(nov.horasExtrasMonto))
        : Money.add(montoHe25, montoHe35);

      let bonificacionesGravadas = Money.round(Money.create(nov?.bonificacionesGravadas || 0));
      const otrosIngresos = Money.round(Money.create(nov?.otrosIngresos || 0));
      let conceptosNoGravados = Money.round(Money.create(nov?.conceptosNoGravados || 0));

      // Descuento por faltas, suspensión perfecta de labores e inasistencias / tardanzas
      const descFaltasYSuspension = Money.round(Money.create(trab.sueldoBase).dividedBy(30).times(totalDiasNoLaborados));
      const descTardanzas = Money.round(valorHora.dividedBy(60).times(minutosTardanza));
      let descuentoFaltasTardanzas = Money.add(descFaltasYSuspension, descTardanzas);
      if(nov?.horasExtrasMonto!==undefined&&!Money.round(Money.add(montoHe25,montoHe35)).eq(Money.round(Money.create(nov.horasExtrasMonto)))) throw new Error('DESGLOSE_HE_INCONSISTENTE: El total debe coincidir con las horas extras por tasa.');
      if(mensual) Object.assign(mensual,{descuentoJornadaDesglosado:1,descuentoInasistencias:Money.toNumber(descFaltasYSuspension),descuentoTardanzas:Money.toNumber(descTardanzas)});

      let construccion: ReturnType<typeof calcularConstruccionCivil> | undefined;
      if (trab.regimenLaboral === 'CONSTRUCCION') {
        if (nov?.diasLaborados === undefined) throw new Error('JORNADA_CC_REQUERIDA: Ingrese los días efectivos de construcción civil.');
        const tasaBonifCc = await parametroRepository.obtenerValorNumerico(trab.afiliadoEps ? 'TASA_BONIF_EXTRA_EPS' : 'TASA_BONIF_EXTRA_ESSALUD', trab.afiliadoEps ? 0.0675 : 0.09, fechaRef);
        construccion = calcularConstruccionCivil(mes, trab.sueldoBase, trab.construccion!, { ...nov, diasLaborados: nov.diasLaborados }, diasCalendarioTrab, tasaBonifCc);
        sueldoBasico = Money.create(construccion.basico);
        asigFamiliar = Money.create(0);
        montoHe25 = Money.create(construccion.he60);
        montoHe35 = Money.create(construccion.he100);
        horasExtras = Money.add(montoHe25, montoHe35);
        bonificacionesGravadas = Money.add(bonificacionesGravadas, Money.create(construccion.dominical + construccion.buc + construccion.vacaciones));
        conceptosNoGravados = Money.add(conceptosNoGravados, Money.create(construccion.movilidad + construccion.escolaridad + construccion.cts + construccion.utilidades + construccion.gratificacion + construccion.bonificacionExtra));
        descuentoFaltasTardanzas = descTardanzas;
        remOrdinariaContrato = Money.create(construccion.basico + construccion.dominical + construccion.buc + construccion.movilidad + construccion.escolaridad);
      }

      // Base Imponible Afecta a Aportes (ONP / AFP / EsSalud) y 5ta Categoría
      const ingresosGravadosBrutos = Money.add(
        sueldoBasico,
        Money.add(asigFamiliar, Money.add(horasExtras, Money.add(bonificacionesGravadas, otrosIngresos)))
      );
      const ingresosConDesglose=Money.add(ingresosGravadosBrutos,mensual?.totalRemunerativos || 0);
      const baseImponibleAportes = Money.toNumber(ingresosConDesglose) > Money.toNumber(descuentoFaltasTardanzas)
        ? Money.sub(ingresosConDesglose, descuentoFaltasTardanzas)
        : Money.create(0);

      const totalRemun = Money.add(Money.add(baseImponibleAportes, conceptosNoGravados),mensual?.totalSubsidios || 0);
      if (construccion && trab.sistemaPensiones === 'AFP' && trab.construccion?.regimenGenericoAfp !== false) {
        construccion.afpComplementarioTrabajador = Money.toNumber(Money.round(baseImponibleAportes.times(0.01)));
        construccion.afpComplementarioEmpleador = construccion.afpComplementarioTrabajador;
      }

      // Descuentos Previsionales (ONP o AFP)
      let aportePension = Money.create(0);
      let comisionAfp = Money.create(0);
      let primaSeguroAfp = Money.create(0);

      if (trab.sistemaPensiones === 'ONP') {
        aportePension = Money.round(baseImponibleAportes.times(tasaOnp));
      } else {
        const admin = trab.afpAdministradora || 'INTEGRA';
        const pFondo = await parametroRepository.obtenerParametroPorCodigo(`AFP_${admin}_APORTE`, fechaRef);
        const pComFlujo = await parametroRepository.obtenerParametroPorCodigo(`AFP_${admin}_COMISION_FLUJO`, fechaRef);
        const pComMixta = await parametroRepository.obtenerParametroPorCodigo(`AFP_${admin}_COMISION_MIXTA`, fechaRef);
        const pSeguro = await parametroRepository.obtenerParametroPorCodigo(`AFP_${admin}_PRIMA_SEGURO`, fechaRef);

        const tasaFondo = pFondo ? pFondo.valorNumerico : 0.10;
        const tasaComision = trab.afpTipoComision === 'MIXTA'
          ? (pComMixta ? pComMixta.valorNumerico : 0.00)
          : (pComFlujo ? pComFlujo.valorNumerico : 0.0155);
        const tasaSeguro = pSeguro ? pSeguro.valorNumerico : 0.0137;

        aportePension = Money.round(baseImponibleAportes.times(tasaFondo));
        comisionAfp = Money.round(baseImponibleAportes.times(tasaComision));

        // Tope de remuneración máxima asegurable para Prima de Seguro AFP (Art. 117° Título V Compendio Normas SPP)
        const baseSeguro = Money.toNumber(baseImponibleAportes) > topePrimaSeguro
          ? Money.create(topePrimaSeguro)
          : baseImponibleAportes;
        primaSeguroAfp = Money.round(baseSeguro.times(tasaSeguro));
      }

      // Retención de 5ta Categoría con Proyección Anual
      const ingresosVariablesMes = Money.toNumber(Money.add(Money.add(horasExtras, Money.add(bonificacionesGravadas, otrosIngresos)),
        (mensual?.comisiones || 0) + (mensual?.comisionesEventuales || 0) + (mensual?.montoFeriadosTrabajados || 0)));
      const remOrdMes = Money.toNumber(
        Money.toNumber(Money.add(Money.add(sueldoBasico, asigFamiliar),mensual?.remuneracionVacacional || 0)) > Money.toNumber(descuentoFaltasTardanzas)
          ? Money.sub(Money.add(Money.add(sueldoBasico, asigFamiliar),mensual?.remuneracionVacacional || 0), descuentoFaltasTardanzas)
          : Money.create(0)
      );

      const proyeccionQuinta = await this.calcularProyeccionQuintaCategoria({
        empresaId,
        trabajador: trab,
        mes,
        remuneracionOrdinariaMes: remOrdMes,
        ingresosVariablesMes: ingresosVariablesMes + (construccion ? construccion.movilidad + construccion.escolaridad + construccion.utilidades + construccion.gratificacion + construccion.bonificacionExtra : 0),
        gratificacionPagadaMes: construccion?.gratificacion,
        bonificacionExtraPagadaMes: construccion?.bonificacionExtra,
        historialPlanillas,
        remuneracionMensualContrato: Money.toNumber(remOrdinariaContrato),
        deduccionAdicional3Uit: nov?.deduccionAdicional3Uit ?? trab.deduccionAdicional3Uit
      });

      const retencionQuinta = Money.create(proyeccionQuinta.retencionMensual);
      const adelantosPrestamos = Money.round(Money.create(nov?.adelantosPrestamos || 0));
      const otrosDescuentos = Money.round(Money.create((nov?.otrosDescuentos || 0) + (construccion?.conafovicer || 0) + (construccion?.afpComplementarioTrabajador || 0)));

      const totalDescTrabajador = Money.add(
        aportePension,
        Money.add(
          comisionAfp,
          Money.add(
            primaSeguroAfp,
            Money.add(retencionQuinta, Money.add(adelantosPrestamos, otrosDescuentos))
          )
        )
      );

      // Aportes del Empleador (EsSalud 9% - Art. 6° Ley N° 26790 y D.S. N° 009-97-SA Art. 33°)
      // La base imponible para el cálculo de aportaciones a EsSalud no puede ser menor a la RMV vigente (proporcional si vínculo es menor a 30 días)
      const baseMinimaSinSubsidio = diasCalendarioTrab >= 30
        ? rmvMonto
        : Money.toNumber(Money.round(Money.create(rmvMonto).dividedBy(30).times(diasCalendarioTrab)));
      const diasSubsidiados=(mensual?.diasSubsidioEnfermedad || 0)+(mensual?.diasSubsidioMaternidad || 0);
      const baseMinimaEssalud=diasSubsidiados > 0
        ? (diasSubsidiados >= mensual!.diasCalendario ? 0 : Money.toNumber(Money.create(rmvMonto).times(Math.max(0,diasCalendarioTrab-diasSubsidiados)).dividedBy(30)))
        : baseMinimaSinSubsidio;
      const baseEssaludEfectiva = diasLaborados > 0
        ? Math.max(Money.toNumber(baseImponibleAportes), baseMinimaEssalud)
        : Money.toNumber(baseImponibleAportes);
      const aporteEssalud = Money.round(Money.create(baseEssaludEfectiva).times(tasaEssalud));
      const otrosAportesEmpleador = (construccion?.sctrSalud || 0) + (construccion?.sctrPension || 0) + (construccion?.fondoCapacitacion || 0) + (construccion?.afpComplementarioEmpleador || 0);

      // Neto a Pagar
      const netoPagar = Money.sub(totalRemun, totalDescTrabajador);
      if(netoPagar.isNegative()) throw new Error(`NETO_NEGATIVO: Los descuentos superan los ingresos de ${trab.apellidos}, ${trab.nombres}.`);

      totIngresos = Money.add(totIngresos, totalRemun);
      totDescuentos = Money.add(totDescuentos, totalDescTrabajador);
      totAportesPatronales = Money.add(totAportesPatronales, Money.add(aporteEssalud, Money.create(otrosAportesEmpleador)));
      totNeto = Money.add(totNeto, netoPagar);

      const { trabajadorId: _trabajadorId, ...novedadesPersistidas } = (nov || {}) as Partial<NovedadTrabajadorMes>;
      lineas.push({
        id: db.isPostgresConnected() && esUuidValido(empresaId) ? crypto.randomUUID() : `pln-${crypto.randomUUID()}`,
        planillaId,
        trabajadorId: trab.id,
        trabajadorNombre: `${trab.apellidos}, ${trab.nombres}`,
        trabajadorDocumento: trab.numeroDocumento,
        trabajadorCargo: trab.cargo,
        regimenLaboral: trab.regimenLaboral,
        sistemaPensiones: trab.sistemaPensiones,
        afpAdministradora: trab.afpAdministradora,
        cuspp: trab.cuspp,
        diasLaborados,
        diasTrabajados: diasLaborados,
        horasOrdinarias: mensual?.horasOrdinarias ?? diasLaborados * 8,
        diasFaltas,
        diasSuspensionPerfecta,
        minutosTardanza,
        horasExtras25: cantHe25,
        horasExtras35: cantHe35,
        montoHorasExtras25: Money.toNumber(montoHe25),
        montoHorasExtras35: Money.toNumber(montoHe35),
        sueldoBasico: Money.toNumber(sueldoBasico),
        asignacionFamiliar: Money.toNumber(asigFamiliar),
        horasExtras: Money.toNumber(horasExtras),
        bonificacionesGravadas: Money.toNumber(bonificacionesGravadas),
        conceptosNoGravados: Money.toNumber(conceptosNoGravados),
        otrosIngresos: Money.toNumber(Money.add(bonificacionesGravadas, otrosIngresos)),
        descuentoFaltasTardanzas: Money.toNumber(descuentoFaltasTardanzas),
        totalRemuneracion: Money.toNumber(totalRemun),
        aporteObligatorioPension: Money.toNumber(aportePension),
        comisionAfp: Money.toNumber(comisionAfp),
        primaSeguroAfp: Money.toNumber(primaSeguroAfp),
        retencionQuinta: Money.toNumber(retencionQuinta),
        retencionQuintaCategoria: Money.toNumber(retencionQuinta),
        adelantosPrestamos: Money.toNumber(adelantosPrestamos),
        otrosDescuentos: Money.toNumber(Money.add(adelantosPrestamos, otrosDescuentos)),
        totalDescuentos: Money.toNumber(totalDescTrabajador),
        aporteEssalud: Money.toNumber(aporteEssalud),
        netoPagar: Money.toNumber(netoPagar),
        centroCosto: trab.centroCosto || 'ADMINISTRACION',
        otrosAportesEmpleador,
        detalleCalculo: { novedades: novedadesPersistidas, revisado: false, mensual, construccion, trabajador: { tipoDocumento: trab.tipoDocumento, numeroDocumento: trab.numeroDocumento, nombres: trab.nombres, apellidos: trab.apellidos, cargo: trab.cargo, fechaIngreso: trab.fechaIngreso, activo: trab.activo, regimenLaboral: trab.regimenLaboral, sistemaPensiones: trab.sistemaPensiones, afpAdministradora: trab.afpAdministradora, afpTipoComision: trab.afpTipoComision, cuspp: trab.cuspp } },
        proyeccionQuinta
      });
    }

    const nuevaPlanilla: PlanillaModel = {
      id: planillaId,
      empresaId,
      periodoId: periodoId || `per-${mes}`,
      mes,
      fechaCalculo: new Date().toISOString().split('T')[0],
      fechaPago: new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).toISOString().slice(0, 10),
      totalIngresos: Money.toNumber(totIngresos),
      totalDescuentos: Money.toNumber(totDescuentos),
      totalAportesEmpleador: Money.toNumber(totAportesPatronales),
      totalNeto: Money.toNumber(totNeto),
      estado: 'CALCULADA',
      version: (planillaExistente?.version || 0) + 1,
      advertencias: valParams.advertencias,
      lineas
    };

    await persistirPlanillaEnPg(nuevaPlanilla, userId,versionInicial);
    syncPlanillaEnMemoria(nuevaPlanilla);

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: 'CALCULAR_PLANILLA_MES',
      tabla: 'planillas',
      registroId: nuevaPlanilla.id,
      valoresNuevos: { mes, totalNeto: nuevaPlanilla.totalNeto, trabajadores: lineas.length }
    });

    return nuevaPlanilla;
  },

  async actualizarRevisionPlanilla(empresaId:string,planillaId:string,ediciones:Array<{id?:string;trabajadorId?:string;revisado?:boolean}>,userId:string,versionEsperada?:number):Promise<PlanillaModel> {
    if(!db.isPostgresConnected()&&process.env.NODE_ENV!=='test') throw new Error('DATABASE_NO_DISPONIBLE');
    const guardar=async(client?:PoolClient)=>{
      if(client) {
        const existe=await client.query('SELECT id FROM planillas WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresaId,planillaId]);
        if(!existe.rowCount) throw new Error('PLANILLA_NO_ENCONTRADA');
      }
      await cargarPlanillasDesdePg(empresaId);
      const guardada=PLANILLAS_MEMORIA.find(p=>p.empresaId===empresaId&&p.id===planillaId);
      if(!guardada) throw new Error('PLANILLA_NO_ENCONTRADA');
      if(versionEsperada!==undefined&&versionEsperada!==guardada.version) throw new Error('PLANILLA_ACTUALIZADA: La planilla cambió. Vuelva a cargarla antes de revisar.');
      const planilla=structuredClone(guardada),ids=new Set<string>();
      const cambios:Array<{id:string;revisado:boolean}>=[];
      for(const edit of ediciones) {
        const linea=planilla.lineas.find(l=>edit.id?l.id===edit.id:l.trabajadorId===edit.trabajadorId);
        if(!linea||typeof edit.revisado!=='boolean'||ids.has(linea.id)) throw new Error('REVISION_PLANILLA_INVALIDA: Revise las filas seleccionadas.');
        ids.add(linea.id);
        if(Boolean(linea.detalleCalculo?.revisado)===edit.revisado) continue;
        linea.detalleCalculo={...linea.detalleCalculo,revisado:edit.revisado};
        cambios.push({id:linea.id,revisado:edit.revisado});
        if(client) {
          const res=await client.query(`UPDATE planilla_lineas SET detalle_calculo_json=jsonb_set(COALESCE(detalle_calculo_json,'{}'::jsonb),'{revisado}',$1::jsonb,true)
            WHERE planilla_id=$3 AND id=$4 AND EXISTS(SELECT 1 FROM planillas p WHERE p.id=planilla_lineas.planilla_id AND p.empresa_id=$2)`,[JSON.stringify(edit.revisado),empresaId,planillaId,linea.id]);
          if(res.rowCount!==1) throw new Error('REVISION_PLANILLA_INVALIDA');
        }
      }
      if(cambios.length) {
        planilla.version=(planilla.version || 1)+1;
        if(client) {
          const {rows:[cabecera]}=await client.query('UPDATE planillas SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$1 AND id=$2 RETURNING version',[empresaId,planillaId]);
          planilla.version=Number(cabecera.version);
        }
        await auditoriaRepository.registrar({empresaId,usuarioId:userId,tabla:'planillas',registroId:planillaId,accion:'UPDATE',valoresNuevos:{revision:cambios}},client);
      }
      return planilla;
    };
    const actualizada=db.isPostgresConnected()
      ? await db.withTenantAndEmpresa(userId,empresaId,client=>guardar(client),{reutilizarConsultas:true})
      : await guardar();
    const indice=PLANILLAS_MEMORIA.findIndex(p=>p.empresaId===empresaId&&p.id===planillaId);
    if(indice>=0) PLANILLAS_MEMORIA[indice]=actualizada;
    return actualizada;
  },

  async actualizarPlanillaLineas(
    empresaId: string,
    planillaId: string,
    lineasEditadas: Array<Partial<PlanillaLineaModel> & { id?: string; trabajadorId?: string; revisado?: boolean }>,
    userId: string,
    versionEsperada?:number
  ): Promise<PlanillaModel> {
    if (!Array.isArray(lineasEditadas) || lineasEditadas.length === 0) {
      throw new Error('LINEAS_REQUERIDAS: Debe enviar al menos una línea para actualizar la planilla.');
    }
    if(lineasEditadas.every(l=>typeof l.revisado==='boolean'&&Object.keys(l).every(k=>['id','trabajadorId','revisado'].includes(k)))) {
      return this.actualizarRevisionPlanilla(empresaId,planillaId,lineasEditadas,userId,versionEsperada);
    }

    await cargarPlanillasDesdePg(empresaId);
    const guardada = PLANILLAS_MEMORIA.find(p => p.id === planillaId && p.empresaId === empresaId);
    if (!guardada) throw new Error('PLANILLA_NO_ENCONTRADA');
    if(versionEsperada!==undefined&&versionEsperada!==guardada.version) throw new Error('PLANILLA_ACTUALIZADA: La planilla cambió. Vuelva a cargarla.');
    const versionInicial=guardada.version;
    const planilla = structuredClone(guardada);

    if (planilla.estado === 'CONTABILIZADA' || planilla.estado === 'PAGADA') {
      throw new Error('PLANILLA_CONTABILIZADA: Anule o reabra la planilla antes de modificar los montos.');
    }

    const estadoPeriodo = await periodoService.obtenerEstadoPeriodo(empresaId, planilla.mes);
    if (estadoPeriodo === 'CERRADO' || estadoPeriodo === 'BLOQUEADO') {
      throw new Error(`PERIODO_CERRADO: El período ${planilla.mes} se encuentra ${estadoPeriodo}. No se puede modificar la planilla.`);
    }

    const validarNumeroNoNeg = (val: any, campo: string): number => {
      const n = Number(val);
      if (!Number.isFinite(n) || n < 0) {
        throw new Error(`MONTO_INVALIDO: El campo ${campo} debe ser un número válido no negativo.`);
      }
      return Money.toNumber(Money.round(Money.create(n)));
    };

    for (const edit of lineasEditadas) {
      const linea = planilla.lineas.find(
        l => (edit.id && l.id === edit.id) || (edit.trabajadorId && l.trabajadorId === edit.trabajadorId)
      );
      if (!linea) throw new Error('LINEA_PLANILLA_NO_ENCONTRADA');
      const campos = Object.keys(edit).filter(campo => !['id', 'trabajadorId', 'revisado'].includes(campo) && (linea as any)[campo] !== (edit as any)[campo]);
      if (linea.detalleCalculo?.construccion && campos.some(campo => !['retencionQuinta', 'adelantosPrestamos', 'otrosDescuentos', 'centroCosto'].includes(campo))) throw new Error('AJUSTE_CC_JORNADA: Cambie la jornada y recalcule construcción civil para conservar sus conceptos y bases.');
      linea.detalleCalculo = { ...linea.detalleCalculo, revisado: campos.length ? false : (edit.revisado ?? linea.detalleCalculo?.revisado), camposManuales: [...new Set([...(linea.detalleCalculo?.camposManuales || []), ...campos])] };
      if (!campos.length) continue;

      if (edit.diasLaborados !== undefined) {
        const d = Number(edit.diasLaborados);
        const mensual=linea.detalleCalculo?.mensual;
        const noOrdinarios=(mensual?.diasVacaciones || 0)+(mensual?.diasSubsidioEnfermedad || 0)+(mensual?.diasSubsidioMaternidad || 0)+(linea.diasFaltas || 0)+(linea.diasSuspensionPerfecta || 0);
        const maximo=mensual ? noOrdinarios>=(mensual.diasCalendario ?? 30)?0:Math.max(0,(mensual.diasBase ?? 30)-noOrdinarios) : 30;
        if(!Number.isFinite(d)||!Number.isInteger(d)||d<0||d>Math.min(30,maximo)) throw new Error('JORNADA_MENSUAL_INCONSISTENTE: Los días deben ser enteros y respetar las faltas, vacaciones y subsidios registrados.');
        if(d!==linea.diasLaborados) {
          linea.diasLaborados = d;linea.diasTrabajados = d;linea.horasOrdinarias = d * 8;
          if(linea.detalleCalculo?.mensual) {linea.detalleCalculo.mensual.diasOrdinarios=d;linea.detalleCalculo.mensual.horasOrdinarias=d*8;}
        }
      }
      if (edit.sueldoBasico !== undefined) linea.sueldoBasico = validarNumeroNoNeg(edit.sueldoBasico, 'sueldoBasico');
      if (edit.asignacionFamiliar !== undefined) linea.asignacionFamiliar = validarNumeroNoNeg(edit.asignacionFamiliar, 'asignacionFamiliar');
      if (edit.montoHorasExtras25 !== undefined || edit.montoHorasExtras35 !== undefined) {
        const m25=edit.montoHorasExtras25===undefined ? (linea.montoHorasExtras25 || 0) : validarNumeroNoNeg(edit.montoHorasExtras25,'montoHorasExtras25');
        const m35=edit.montoHorasExtras35===undefined ? (linea.montoHorasExtras35 || 0) : validarNumeroNoNeg(edit.montoHorasExtras35,'montoHorasExtras35');
        const total=Money.toNumber(Money.add(m25,m35));
        if(edit.horasExtras!==undefined && !Money.isEqual(edit.horasExtras,total)) throw new Error('DESGLOSE_HE_INCONSISTENTE: El total no coincide con los importes de sobretiempo.');
        linea.montoHorasExtras25=m25;linea.montoHorasExtras35=m35;linea.horasExtras=total;
      } else if (edit.horasExtras !== undefined) {
        const he = validarNumeroNoNeg(edit.horasExtras, 'horasExtras');
        linea.horasExtras = he;
        // Sincronizar montoHorasExtras25/35 para mantener consistencia visual cuando se edita manualmente el total de horas extras
        linea.montoHorasExtras25 = he;
        linea.montoHorasExtras35 = 0;
      }

      if (edit.bonificacionesGravadas !== undefined) {
        linea.bonificacionesGravadas = validarNumeroNoNeg(edit.bonificacionesGravadas, 'bonificacionesGravadas');
        linea.otrosIngresos = edit.otrosIngresos !== undefined
          ? validarNumeroNoNeg(edit.otrosIngresos, 'otrosIngresos')
          : linea.bonificacionesGravadas;
      } else if (edit.otrosIngresos !== undefined) {
        linea.otrosIngresos = validarNumeroNoNeg(edit.otrosIngresos, 'otrosIngresos');
        linea.bonificacionesGravadas = linea.otrosIngresos;
      }

      if (edit.conceptosNoGravados !== undefined) {
        linea.conceptosNoGravados = validarNumeroNoNeg(edit.conceptosNoGravados, 'conceptosNoGravados');
      }
      if (edit.descuentoFaltasTardanzas !== undefined) {
        const anterior=linea.descuentoFaltasTardanzas;
        linea.descuentoFaltasTardanzas = validarNumeroNoNeg(edit.descuentoFaltasTardanzas, 'descuentoFaltasTardanzas');
        if(linea.detalleCalculo?.mensual&&anterior!==linea.descuentoFaltasTardanzas) linea.detalleCalculo.mensual.descuentoJornadaDesglosado=0;
      }
      if (edit.aporteObligatorioPension !== undefined) {
        linea.aporteObligatorioPension = validarNumeroNoNeg(edit.aporteObligatorioPension, 'aporteObligatorioPension');
      }
      if (edit.comisionAfp !== undefined) {
        linea.comisionAfp = validarNumeroNoNeg(edit.comisionAfp, 'comisionAfp');
      }
      if (edit.primaSeguroAfp !== undefined) {
        linea.primaSeguroAfp = validarNumeroNoNeg(edit.primaSeguroAfp, 'primaSeguroAfp');
      }
      if (edit.retencionQuinta !== undefined) {
        const rq = validarNumeroNoNeg(edit.retencionQuinta, 'retencionQuinta');
        linea.retencionQuinta = rq;
        linea.retencionQuintaCategoria = rq;
      }
      if (edit.adelantosPrestamos !== undefined) {
        linea.adelantosPrestamos = validarNumeroNoNeg(edit.adelantosPrestamos, 'adelantosPrestamos');
        linea.otrosDescuentos = edit.otrosDescuentos !== undefined
          ? Math.max(linea.adelantosPrestamos, validarNumeroNoNeg(edit.otrosDescuentos, 'otrosDescuentos'))
          : linea.adelantosPrestamos;
      } else if (edit.otrosDescuentos !== undefined) {
        linea.otrosDescuentos = validarNumeroNoNeg(edit.otrosDescuentos, 'otrosDescuentos');
      }
      if (edit.aporteEssalud !== undefined) {
        linea.aporteEssalud = validarNumeroNoNeg(edit.aporteEssalud, 'aporteEssalud');
      }
      if (edit.centroCosto !== undefined && edit.centroCosto.trim()) {
        linea.centroCosto = edit.centroCosto.trim().toUpperCase();
      }

      const cc = linea.detalleCalculo?.construccion;
      if (cc && linea.otrosDescuentos + 0.001 < cc.conafovicer + (cc.afpComplementarioTrabajador || 0)) throw new Error('RETENCIONES_CC_OBLIGATORIAS');
      // Recalcular totales de la línea con Money
      const ingresosGrav = Money.add(Money.add(
        Money.create(linea.sueldoBasico),
        Money.add(
          Money.create(linea.asignacionFamiliar),
          Money.add(Money.create(linea.horasExtras), Money.create(linea.otrosIngresos || 0))
        )
      ),linea.detalleCalculo?.mensual?.totalRemunerativos || 0);
      const descFaltas = Money.create(linea.descuentoFaltasTardanzas || 0);
      const remGravNeta = Money.toNumber(ingresosGrav) > Money.toNumber(descFaltas)
        ? Money.sub(ingresosGrav, descFaltas)
        : Money.create(0);
      const totalRemun = Money.round(Money.add(Money.add(remGravNeta, Money.create(linea.conceptosNoGravados || 0)),linea.detalleCalculo?.mensual?.totalSubsidios || 0));

      const totalDesc = Money.round(
        Money.add(
          Money.create(linea.aporteObligatorioPension),
          Money.add(
            Money.create(linea.comisionAfp),
            Money.add(
              Money.create(linea.primaSeguroAfp),
              Money.add(Money.create(linea.retencionQuinta), Money.create(linea.otrosDescuentos))
            )
          )
        )
      );

      if (Money.toNumber(totalDesc) > Money.toNumber(totalRemun)) {
        throw new Error(
          `NETO_NEGATIVO: Para ${linea.trabajadorNombre}, los descuentos (S/ ${Money.toNumber(totalDesc).toFixed(2)}) superan la remuneración total (S/ ${Money.toNumber(totalRemun).toFixed(2)}).`
        );
      }

      const neto = Money.round(Money.sub(totalRemun, totalDesc));
      linea.totalRemuneracion = Money.toNumber(totalRemun);
      linea.totalDescuentos = Money.toNumber(totalDesc);
      linea.netoPagar = Money.toNumber(neto);
    }

    // Recalcular totales globales de cabecera
    let totIngresos = Money.create(0);
    let totDescuentos = Money.create(0);
    let totAportes = Money.create(0);
    let totNeto = Money.create(0);
    for (const l of planilla.lineas) {
      totIngresos = Money.add(totIngresos, Money.create(l.totalRemuneracion));
      totDescuentos = Money.add(totDescuentos, Money.create(l.totalDescuentos));
      totAportes = Money.add(totAportes, Money.create(l.aporteEssalud + (l.otrosAportesEmpleador || 0)));
      totNeto = Money.add(totNeto, Money.create(l.netoPagar));
    }

    planilla.totalIngresos = Money.toNumber(Money.round(totIngresos));
    planilla.totalDescuentos = Money.toNumber(Money.round(totDescuentos));
    planilla.totalAportesEmpleador = Money.toNumber(Money.round(totAportes));
    planilla.totalNeto = Money.toNumber(Money.round(totNeto));
    planilla.estado = 'CALCULADA';
    planilla.version = (planilla.version || 1) + 1;

    await persistirPlanillaEnPg(planilla, userId,versionInicial);
    syncPlanillaEnMemoria(planilla);

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: 'ACTUALIZAR_PLANILLA_LINEAS',
      tabla: 'planillas',
      registroId: planilla.id,
      valoresNuevos: {
        mes: planilla.mes,
        totalIngresos: planilla.totalIngresos,
        totalDescuentos: planilla.totalDescuentos,
        totalAportesEmpleador: planilla.totalAportesEmpleador,
        totalNeto: planilla.totalNeto
      }
    });

    return planilla;
  },

  // --------------------------------------------------------------------------
  // 4. PROPUESTA EDITABLE Y CONTABILIZACIÓN POR CENTRO DE COSTOS (62, 40, 41, 94/95 vs 79)
  // --------------------------------------------------------------------------
  async generarPropuestaAsientoPlanilla(empresaId: string, planillaId: string) {
    await cargarPlanillasDesdePg(empresaId);
    await sincronizarTrabajadoresDesdePg(empresaId);
    const planilla = PLANILLAS_MEMORIA.find(p => p.id === planillaId && p.empresaId === empresaId);
    if (!planilla) throw new Error('PLANILLA_NO_ENCONTRADA');

    const lineasAsiento: Array<{
      codigoCuenta: string;
      denominacionCuenta: string;
      debe: number;
      haber: number;
      glosa: string;
      centroCostoId?: string;
    }> = [];

    const agregarLinea = (item: {
      codigoCuenta: string;
      debe: number;
      haber: number;
      glosa: string;
      centroCostoId?: string;
    }) => {
      lineasAsiento.push({
        ...item,
        denominacionCuenta: buscarCuentaPCGE(item.codigoCuenta)?.nombre || `Cuenta ${item.codigoCuenta}`
      });
    };

    const porCentroCosto = new Map<string, PlanillaLineaModel[]>();
    for (const l of planilla.lineas) {
      const cc = (l.centroCosto || 'ADMINISTRACION').toUpperCase();
      if (!porCentroCosto.has(cc)) porCentroCosto.set(cc, []);
      porCentroCosto.get(cc)!.push(l);
    }

    let costoTotalDestino = Money.create(0);
    const destinosPorCentro: Array<{ cc: string; cuenta9: string; monto: number }> = [];

    for (const [cc, lineasCc] of porCentroCosto.entries()) {
      const remBrutaCc = Money.round(
        lineasCc.reduce((acc, l) => Money.add(acc, Money.create(l.totalRemuneracion)), Money.create(0))
      );
      const essaludCc = Money.round(
        lineasCc.reduce((acc, l) => Money.add(acc, Money.create(l.aporteEssalud + (l.otrosAportesEmpleador || 0))), Money.create(0))
      );

      if (!remBrutaCc.isZero()) {
        agregarLinea({
          codigoCuenta: '6211',
          debe: Money.toNumber(remBrutaCc),
          haber: 0,
          glosa: `Remuneraciones del personal - CC: ${cc} (${planilla.mes})`,
          centroCostoId: cc
        });
      }
      if (!essaludCc.isZero()) {
        agregarLinea({
          codigoCuenta: '6271',
          debe: Money.toNumber(essaludCc),
          haber: 0,
          glosa: `Aporte patronal EsSalud 9% - CC: ${cc} (${planilla.mes})`,
          centroCostoId: cc
        });
      }

      const otrosAportesCc = Money.round(lineasCc.reduce((acc, l) => Money.add(acc, Money.create(l.otrosAportesEmpleador || 0)), Money.create(0)));
      if (!otrosAportesCc.isZero()) {
        const gastoEssalud = lineasAsiento.find(l => l.codigoCuenta === '6271' && l.centroCostoId === cc);
        if (gastoEssalud) gastoEssalud.debe = Money.toNumber(Money.sub(essaludCc, otrosAportesCc));
        agregarLinea({ codigoCuenta: '6273', debe: Money.toNumber(otrosAportesCc), haber: 0, glosa: `SCTR y fondo de capacitación - ${planilla.mes}`, centroCostoId: cc });
      }
      const subtotalCc = Money.add(remBrutaCc, essaludCc);
      costoTotalDestino = Money.add(costoTotalDestino, subtotalCc);
      const cuenta9 = cuentaPorCentro(cc);
      destinosPorCentro.push({ cc, cuenta9, monto: Money.toNumber(subtotalCc) });
    }

    const totalEsSalud = Money.round(
      planilla.lineas.reduce((acc, l) => Money.add(acc, Money.create(l.aporteEssalud)), Money.create(0))
    );
    const totalAporteONP = Money.round(
      planilla.lineas.reduce((acc, l) => {
        const trab = TRABAJADORES_MEMORIA.find(t => t.id === l.trabajadorId);
        const esOnp = (l.sistemaPensiones || trab?.sistemaPensiones) === 'ONP';
        return esOnp ? Money.add(acc, Money.create(l.aporteObligatorioPension)) : acc;
      }, Money.create(0))
    );
    const totalAFP = Money.round(
      planilla.lineas.reduce((acc, l) => {
        const trab = TRABAJADORES_MEMORIA.find(t => t.id === l.trabajadorId);
        const esAfp = (l.sistemaPensiones || trab?.sistemaPensiones) === 'AFP';
        const fondo = esAfp ? l.aporteObligatorioPension : 0;
        return Money.add(acc, Money.create(fondo + l.comisionAfp + l.primaSeguroAfp + (l.detalleCalculo?.construccion?.afpComplementarioTrabajador || 0) + (l.detalleCalculo?.construccion?.afpComplementarioEmpleador || 0)));
      }, Money.create(0))
    );
    const totalRetQuinta = Money.round(
      planilla.lineas.reduce((acc, l) => Money.add(acc, Money.create(l.retencionQuinta)), Money.create(0))
    );
    const totalOtrosDesc = Money.round(
      planilla.lineas.reduce((acc, l) => Money.add(acc, Money.create(l.otrosDescuentos - (l.detalleCalculo?.construccion?.conafovicer || 0) - (l.detalleCalculo?.construccion?.afpComplementarioTrabajador || 0))), Money.create(0))
    );
    const totalNeto = Money.round(
      planilla.lineas.reduce((acc, l) => Money.add(acc, Money.create(l.netoPagar)), Money.create(0))
    );

    if (!totalEsSalud.isZero()) {
      agregarLinea({
        codigoCuenta: '4031',
        debe: 0,
        haber: Money.toNumber(totalEsSalud),
        glosa: `EsSalud 9% por pagar - ${planilla.mes}`
      });
    }
    if (!totalAporteONP.isZero()) {
      agregarLinea({
        codigoCuenta: '4032',
        debe: 0,
        haber: Money.toNumber(totalAporteONP),
        glosa: `ONP 13% por pagar - ${planilla.mes}`
      });
    }
    if (!totalAFP.isZero()) {
      agregarLinea({
        codigoCuenta: '407',
        debe: 0,
        haber: Money.toNumber(totalAFP),
        glosa: `AFP por pagar (Fondo + Comisión + Prima Seguro) - ${planilla.mes}`
      });
    }
    if (!totalRetQuinta.isZero()) {
      agregarLinea({
        codigoCuenta: '40173',
        debe: 0,
        haber: Money.toNumber(totalRetQuinta),
        glosa: `Retención Impuesto a la Renta 5ta categoría - ${planilla.mes}`
      });
    }
    const totalConafovicer = planilla.lineas.reduce((acc, l) => acc + (l.detalleCalculo?.construccion?.conafovicer || 0), 0);
    const totalOtrosAportes = planilla.lineas.reduce((acc, l) => acc + (l.otrosAportesEmpleador || 0) - (l.detalleCalculo?.construccion?.afpComplementarioEmpleador || 0), 0);
    if (totalConafovicer > 0) agregarLinea({ codigoCuenta: '4699', debe: 0, haber: totalConafovicer, glosa: `CONAFOVICER por pagar - ${planilla.mes}` });
    if (totalOtrosAportes > 0) agregarLinea({ codigoCuenta: '4699', debe: 0, haber: totalOtrosAportes, glosa: `SCTR y fondo de capacitación por pagar - ${planilla.mes}` });
    if (!totalOtrosDesc.isZero()) {
      agregarLinea({
        codigoCuenta: '1411',
        debe: 0,
        haber: Money.toNumber(totalOtrosDesc),
        glosa: `Aplicación de adelantos y préstamos al personal - ${planilla.mes}`
      });
    }
    if (!totalNeto.isZero()) {
      agregarLinea({
        codigoCuenta: '4111',
        debe: 0,
        haber: Money.toNumber(totalNeto),
        glosa: `Remuneraciones netas por pagar - ${planilla.mes}`
      });
    }

    for (const dest of destinosPorCentro) {
      if (dest.monto > 0) {
        agregarLinea({
          codigoCuenta: dest.cuenta9,
          debe: dest.monto,
          haber: 0,
          glosa: dest.cuenta9 === '911' ? 'OBS: Planilla pendiente de distribución por función' : `Destino de planilla a Centro de Costos ${dest.cc}`,
          centroCostoId: dest.cc
        });
      }
    }
    if (!costoTotalDestino.isZero()) {
      agregarLinea({
        codigoCuenta: '791',
        debe: 0,
        haber: Money.toNumber(costoTotalDestino),
        glosa: `Cargas imputables a cuenta de costos y gastos - Planilla ${planilla.mes}`
      });
    }

    const totalDebe = Money.toNumber(
      Money.round(lineasAsiento.reduce((s, l) => Money.add(s, Money.create(l.debe)), Money.create(0)))
    );
    const totalHaber = Money.toNumber(
      Money.round(lineasAsiento.reduce((s, l) => Money.add(s, Money.create(l.haber)), Money.create(0)))
    );

    return {
      planillaId: planilla.id,
      versionPlanilla:planilla.version,
      mes: planilla.mes,
      fecha: `${planilla.mes}-28`,
      subdiario: '07',
      glosa: `Planilla de sueldos y aportes patronales por centro de costos - ${planilla.mes}`,
      lineas: lineasAsiento,
      totalDebe,
      totalHaber,
      cuadrado: Math.abs(totalDebe - totalHaber) < 0.01
    };
  },

  async contabilizarPlanilla(
    empresaId: string,
    planillaId: string,
    userId: string,
    opciones?: {
      versionEsperada?:number;
      fecha?: string;
      subdiario?: string;
      glosa?: string;
      lineas?: Array<{
        codigoCuenta: string;
        debe: number;
        haber: number;
        glosa?: string;
        centroCostoId?: string;
      }>;
    },
    conexion?:PoolClient
  ):Promise<any> {
    if(!db.isPostgresConnected()&&process.env.NODE_ENV!=='test') throw new Error('DATABASE_NO_DISPONIBLE');
    if(db.isPostgresConnected()&&!conexion) return db.withTenantAndEmpresa(userId,empresaId,async client=>{
      const r=await client.query('SELECT id FROM planillas WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresaId,planillaId]);
      if(!r.rowCount) throw new Error('PLANILLA_NO_ENCONTRADA');
      return this.contabilizarPlanilla(empresaId,planillaId,userId,opciones,client);
    },{reutilizarConsultas:true});
    await cargarPlanillasDesdePg(empresaId);
    const guardada = PLANILLAS_MEMORIA.find(p => p.id === planillaId && p.empresaId === empresaId);
    if (!guardada) throw new Error('PLANILLA_NO_ENCONTRADA');
    const planilla=structuredClone(guardada);
    if(opciones?.versionEsperada!==undefined&&opciones.versionEsperada!==planilla.version) throw new Error('PLANILLA_ACTUALIZADA: Vuelva a cargar la propuesta de asiento.');
    if (planilla.estado === 'CONTABILIZADA' || planilla.estado === 'PAGADA') {
      throw new Error('PLANILLA_YA_CONTABILIZADA: La planilla ya se encuentra contabilizada.');
    }

    if(conexion) await comprobarDevengoSol(empresaId,planilla.mes,conexion);
    const estadoPeriodo = await periodoService.obtenerEstadoPeriodo(empresaId, planilla.mes);
    if (estadoPeriodo === 'CERRADO' || estadoPeriodo === 'BLOQUEADO') {
      throw new Error(`PERIODO_CERRADO: El período ${planilla.mes} se encuentra ${estadoPeriodo}. No se puede contabilizar.`);
    }

    let lineasAsiento: Array<{
      codigoCuenta: string;
      debe: number;
      haber: number;
      glosa: string;
      centroCostoId?: string;
    }>;

    const propuesta = await this.generarPropuestaAsientoPlanilla(empresaId, planillaId);

    if (opciones?.lineas && opciones.lineas.length > 0) {
      if (opciones.lineas.length < 2) {
        throw new Error('ASIENTO_INVALIDO: El asiento de planilla debe tener al menos 2 líneas.');
      }
      let sumDebe = Money.create(0);
      let sumHaber = Money.create(0);
      lineasAsiento = opciones.lineas.map((l, idx) => {
        const codigo = (l.codigoCuenta || '').trim();
        if (!codigo) {
          throw new Error(`CUENTA_REQUERIDA: La línea ${idx + 1} no tiene código de cuenta PCGE.`);
        }
        const d = Number(l.debe || 0);
        const h = Number(l.haber || 0);
        if (!Number.isFinite(d) || !Number.isFinite(h) || d < 0 || h < 0) {
          throw new Error(`MONTO_INVALIDO: Valores inválidos en la línea ${idx + 1}.`);
        }
        if ((d === 0 && h === 0) || (d > 0 && h > 0)) {
          throw new Error(`LINEA_INVALIDA: La línea ${idx + 1} (${codigo}) debe tener monto positivo exclusivamente en Debe o en Haber.`);
        }
        sumDebe = Money.add(sumDebe, Money.create(d));
        sumHaber = Money.add(sumHaber, Money.create(h));
        return {
          codigoCuenta: codigo,
          debe: Money.toNumber(Money.round(Money.create(d))),
          haber: Money.toNumber(Money.round(Money.create(h))),
          glosa: (l.glosa || opciones.glosa || propuesta.glosa).trim(),
          centroCostoId: l.centroCostoId
        };
      });

      const totD = Money.toNumber(Money.round(sumDebe));
      const totH = Money.toNumber(Money.round(sumHaber));
      if (Math.abs(totD - totH) >= 0.01) {
        throw new Error(`ASIENTO_DESCUADRADO: La partida doble no cuadra (Debe S/ ${totD.toFixed(2)} vs Haber S/ ${totH.toFixed(2)}).`);
      }
    } else {
      lineasAsiento = propuesta.lineas.map(l => ({
        codigoCuenta: l.codigoCuenta,
        debe: l.debe,
        haber: l.haber,
        glosa: l.glosa,
        centroCostoId: l.centroCostoId
      }));
    }

    const fechaAsiento = opciones?.fecha || propuesta.fecha;
    const subdiarioAsiento = opciones?.subdiario || propuesta.subdiario;
    const glosaAsiento = (opciones?.glosa || propuesta.glosa).trim();

    const asiento = await asientoService.crearAsiento(empresaId, {
      periodoId: planilla.periodoId || `per-${planilla.mes}`,
      subdiario: subdiarioAsiento,
      fecha: fechaAsiento,
      moneda: 'PEN',
      tipoCambio: 1.0,
      glosa: glosaAsiento,
      origenModulo: 'PLANILLA',
      lineas: lineasAsiento
    }, userId,conexion);

    planilla.estado = 'CONTABILIZADA';
    planilla.asientoId = asiento.id;
    planilla.version++;

    if (db.isPostgresConnected() && esUuidValido(empresaId) && esUuidValido(planilla.id)) {
      const asientoUuid = esUuidValido(asiento.id) ? asiento.id : null;
      await db.query(
        `UPDATE planillas
         SET estado = 'CONTABILIZADA', asiento_id = $1, version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2 AND empresa_id = $3`,
        [asientoUuid, planilla.id, empresaId]
      );
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: 'CONTABILIZAR_PLANILLA',
      tabla: 'planillas',
      registroId: planilla.id,
      valoresNuevos: { estado: 'CONTABILIZADA', asientoId: asiento.id, personalizado: Boolean(opciones?.lineas) }
    },conexion);
    if(!conexion) syncPlanillaEnMemoria(planilla);

    return {
      success: true,
      message: 'Planilla contabilizada exitosamente por centro de costos',
      asientoId: asiento.id,
      asientoNumero: asiento.numeroAsiento,
      asiento
    };
  },

  async anularPlanilla(empresaId: string, planillaId: string, motivo: string, userId: string,versionEsperada?:number,conexion?:PoolClient):Promise<any> {
    if(!db.isPostgresConnected()&&process.env.NODE_ENV!=='test') throw new Error('DATABASE_NO_DISPONIBLE');
    if(db.isPostgresConnected()&&!conexion) return db.withTenantAndEmpresa(userId,empresaId,async client=>{
      const r=await client.query('SELECT id FROM planillas WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresaId,planillaId]);
      if(!r.rowCount) throw new Error('PLANILLA_NO_ENCONTRADA');
      return this.anularPlanilla(empresaId,planillaId,motivo,userId,versionEsperada,client);
    },{reutilizarConsultas:true});
    await cargarPlanillasDesdePg(empresaId);
    const guardada = PLANILLAS_MEMORIA.find(p => p.id === planillaId && p.empresaId === empresaId);
    if (!guardada) throw new Error('PLANILLA_NO_ENCONTRADA');
    const planilla=structuredClone(guardada);
    if(versionEsperada!==undefined&&versionEsperada!==planilla.version) throw new Error('PLANILLA_ACTUALIZADA: Vuelva a cargar la planilla antes de reabrir.');

    const estadoPeriodo = await periodoService.obtenerEstadoPeriodo(empresaId, planilla.mes);
    if (estadoPeriodo === 'CERRADO' || estadoPeriodo === 'BLOQUEADO') {
      throw new Error(`PERIODO_CERRADO: El período ${planilla.mes} se encuentra ${estadoPeriodo}. No se puede anular la planilla.`);
    }

    if (planilla.asientoId) {
      await asientoService.anularAsiento(empresaId, planilla.asientoId, motivo, userId,conexion);
    }

    planilla.estado = 'BORRADOR';
    planilla.asientoId = undefined;
    planilla.version++;

    if (db.isPostgresConnected() && esUuidValido(empresaId) && esUuidValido(planilla.id)) {
      await db.query(
        `UPDATE planillas
         SET estado = 'BORRADOR', asiento_id = NULL, version = version + 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND empresa_id = $2`,
        [planilla.id, empresaId]
      );
    }

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: 'ANULAR_PLANILLA',
      tabla: 'planillas',
      registroId: planilla.id,
      valoresNuevos: { estado: 'BORRADOR', motivo }
    },conexion);
    if(!conexion) syncPlanillaEnMemoria(planilla);

    return { success: true, message: 'Planilla anulada y asiento contable extornado' };
  },

  // --------------------------------------------------------------------------
  // 5. GRATIFICACIONES DE JULIO Y DICIEMBRE + BONIFICACIÓN EXTRAORDINARIA 9% / 6.75%
  // --------------------------------------------------------------------------
  async listarGratificaciones(empresaId: string, periodo?: string): Promise<GratificacionLineaModel[]> {
    return GRATIFICACIONES_MEMORIA.filter(
      g => g.empresaId === empresaId && (!periodo || g.periodo === periodo)
    );
  },

  async calcularGratificaciones(
    empresaId: string,
    periodo: string, // 'YYYY-07' o 'YYYY-12'
    userId: string
  ): Promise<{
    periodo: string;
    semestre: 'JULIO' | 'DICIEMBRE';
    totalGratificacionOrdinaria: number;
    totalBonificacionExtraordinaria: number;
    totalRetencionQuinta: number;
    totalNetoPagar: number;
    lineas: GratificacionLineaModel[];
    items: GratificacionLineaModel[];
  }> {
    const [anioStr, mesStr] = periodo.split('-');
    const anio = Number(anioStr);
    const semestre: 'JULIO' | 'DICIEMBRE' = mesStr === '12' ? 'DICIEMBRE' : 'JULIO';
    const fechaRef = `${periodo}-15`;

    const paramRmv = (await parametroRepository.obtenerParametroPorCodigo('RMV', fechaRef))
      || (await parametroRepository.obtenerParametroPorCodigo('RMV_2026', fechaRef));
    const rmvMonto = paramRmv ? paramRmv.valorNumerico : ((await parametroRepository.obtenerParametroPorCodigo('RMV', fechaRef))?.valorNumerico || 0);
    const tasaAsigFam = await parametroRepository.obtenerValorNumerico('TASA_ASIGNACION_FAMILIAR', 0.10, fechaRef);
    const montoAsigFam = Money.toNumber(Money.round(Money.create(rmvMonto).times(tasaAsigFam)));
    const tasaBonifEssalud = await parametroRepository.obtenerValorNumerico('TASA_BONIF_EXTRA_ESSALUD', 0.09, fechaRef);
    const tasaBonifEps = await parametroRepository.obtenerValorNumerico('TASA_BONIF_EXTRA_EPS', 0.0675, fechaRef);

    // Meses del semestre: Julio = Ene(01) a Jun(06); Diciembre = Jul(07) a Dic(12)
    const mesesSemestre = semestre === 'JULIO' ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
    const trabajadoresActivos = TRABAJADORES_MEMORIA.filter(t => t.empresaId === empresaId && t.activo && t.regimenLaboral !== 'CONSTRUCCION');

    // Limpiar cálculo previo no contabilizado del mismo período
    for (let i = GRATIFICACIONES_MEMORIA.length - 1; i >= 0; i--) {
      if (GRATIFICACIONES_MEMORIA[i].empresaId === empresaId && GRATIFICACIONES_MEMORIA[i].periodo === periodo && GRATIFICACIONES_MEMORIA[i].estado !== 'CONTABILIZADA') {
        GRATIFICACIONES_MEMORIA.splice(i, 1);
      }
    }

    const lineas: GratificacionLineaModel[] = [];
    let totGratif = Money.create(0);
    let totBonif = Money.create(0);
    let totQuinta = Money.create(0);
    let totNeto = Money.create(0);

    for (const trab of trabajadoresActivos) {
      // Contar meses calendarios completos laborados en el semestre (Ley 27735)
      let mesesComp = 0;
      let diasComp = 0;
      for (const m of mesesSemestre) {
        const mStr = `${anio}-${String(m).padStart(2, '0')}`;
        const diasMes = calcularDiasLaborablesMes(mStr, trab.fechaIngreso, trab.fechaCese);
        if (diasMes >= 30) {
          mesesComp++;
        } else if (diasMes > 0) {
          diasComp += diasMes;
        }
      }

      if (mesesComp === 0 && diasComp === 0) continue;

      const sueldoComp = Money.create(trab.sueldoBase);
      const asigFam = (trab.tieneAsignacionFamiliar || (trab.cargasFamiliares || 0) > 0)
        ? Money.create(montoAsigFam)
        : Money.create(0);

      // Promedio de remuneraciones variables (horas extras / bonificaciones en el semestre si >= 3 meses)
      const planillasSem = PLANILLAS_MEMORIA.filter(
        p => p.empresaId === empresaId && mesesSemestre.includes(Number(p.mes.split('-')[1])) && p.mes.startsWith(`${anio}-`)
      );
      let mesesConVariables = 0;
      let sumaVariables = Money.create(0);
      for (const p of planillasSem) {
        const l = p.lineas.find(x => x.trabajadorId === trab.id);
        if (l && (l.horasExtras + l.otrosIngresos) > 0) {
          mesesConVariables++;
          sumaVariables = Money.add(sumaVariables, Money.create(l.horasExtras + l.otrosIngresos));
        }
      }
      const promedioVariables = mesesConVariables >= 3 ? Money.round(sumaVariables.dividedBy(6)) : Money.create(0);

      const remComputable = Money.add(sueldoComp, Money.add(asigFam, promedioVariables));

      // Factor por régimen laboral (D.S. N° 013-2013-PRODUCE Art. 50°):
      // GENERAL = 100% (1.0), MYPE_PEQUENA = 50% (0.5, medio sueldo), MYPE_MICRO = 0% (0.0, no percibe gratificación)
      const factorRegimen =
        trab.regimenLaboral === 'GENERAL' ? 1.0 :
          trab.regimenLaboral === 'MYPE_PEQUENA' ? 0.5 : 0.0;

      const baseSegunRegimen = Money.round(remComputable.times(factorRegimen));
      const gratifPorMeses = baseSegunRegimen.dividedBy(6).times(mesesComp);
      const gratifOrdinaria = Money.round(gratifPorMeses);

      // Bonificación Extraordinaria Temporal Ley N° 29351 / Ley N° 30334 (9% EsSalud o 6.75% EPS)
      // Inafecta de aportes pensionarios (ONP/AFP) y cargas sociales, afecta únicamente a Renta de 5ta Categoría
      const tasaBonif = trab.afiliadoEps ? tasaBonifEps : tasaBonifEssalud;
      const bonifExtra = Money.round(gratifOrdinaria.times(tasaBonif));

      const netoPagar = Money.add(gratifOrdinaria, bonifExtra);

      const item: any = {
        id: `grat-${Date.now()}-${trab.id}`,
        empresaId,
        periodo,
        semestre,
        trabajadorId: trab.id,
        trabajadorNombre: `${trab.apellidos}, ${trab.nombres}`,
        trabajadorDocumento: trab.numeroDocumento,
        regimenLaboral: trab.regimenLaboral,
        mesesComputables: mesesComp,
        diasComputables: diasComp,
        sueldoComputable: Money.toNumber(sueldoComp),
        sueldoBasico: Money.toNumber(sueldoComp),
        asignacionFamiliar: Money.toNumber(asigFam),
        promedioVariables: Money.toNumber(promedioVariables),
        remuneracionComputable: Money.toNumber(remComputable),
        gratificacionOrdinaria: Money.toNumber(gratifOrdinaria),
        montoGratificacion: Money.toNumber(gratifOrdinaria),
        tasaBonifExtraordinaria: tasaBonif,
        tasaBonificacion: tasaBonif,
        bonificacionExtraordinaria: Money.toNumber(bonifExtra),
        retencionQuinta: 0,
        descuentoAdelantos: 0,
        netoPagar: Money.toNumber(netoPagar),
        netoGratificacion: Money.toNumber(netoPagar),
        centroCosto: trab.centroCosto || 'ADMINISTRACION',
        estado: 'CALCULADA',
        createdAt: new Date().toISOString()
      };

      GRATIFICACIONES_MEMORIA.push(item);
      lineas.push(item);

      totGratif = Money.add(totGratif, gratifOrdinaria);
      totBonif = Money.add(totBonif, bonifExtra);
      totNeto = Money.add(totNeto, netoPagar);
    }

    if (db.isPostgresConnected()) {
      try {
        for (const item of lineas) {
          const itemUuid = toUuid(item.id);
          const trabUuid = toUuid(item.trabajadorId);
          await db.query(`
            INSERT INTO planilla_gratificaciones (
              id, empresa_id, periodo, semestre, trabajador_id, regimen_laboral,
              meses_computables, dias_computables, sueldo_computable, asignacion_familiar,
              promedio_variables, remuneracion_computable, gratificacion_ordinaria,
              tasa_bonif_extraordinaria, bonificacion_extraordinaria, retencion_quinta,
              descuento_adelantos, neto_pagar, centro_costo, estado, usuario_id
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
            )
            ON CONFLICT (empresa_id, periodo, trabajador_id) DO UPDATE SET
              remuneracion_computable = EXCLUDED.remuneracion_computable,
              gratificacion_ordinaria = EXCLUDED.gratificacion_ordinaria,
              bonificacion_extraordinaria = EXCLUDED.bonificacion_extraordinaria,
              neto_pagar = EXCLUDED.neto_pagar,
              estado = EXCLUDED.estado
          `, [
            itemUuid, empresaId, periodo, semestre, trabUuid, item.regimenLaboral,
            item.mesesComputables, item.diasComputables, item.sueldoComputable, item.asignacionFamiliar,
            item.promedioVariables, item.remuneracionComputable, item.gratificacionOrdinaria,
            item.tasaBonifExtraordinaria, item.bonificacionExtraordinaria, item.retencionQuinta,
            item.descuentoAdelantos, item.netoPagar, item.centroCosto, item.estado, toUuid(userId)
          ]);
        }
      } catch {
        // Fallback a memoria
      }
    }

    return {
      periodo,
      semestre,
      totalGratificacionOrdinaria: Money.toNumber(totGratif),
      totalBonificacionExtraordinaria: Money.toNumber(totBonif),
      totalRetencionQuinta: Money.toNumber(totQuinta),
      totalNetoPagar: Money.toNumber(totNeto),
      lineas,
      items: lineas
    } as any;
  },

  async contabilizarGratificaciones(empresaId: string, periodo: string, userId: string) {
    const lineas = GRATIFICACIONES_MEMORIA.filter(g => g.empresaId === empresaId && g.periodo === periodo);
    if (lineas.length === 0) {
      throw new Error('SIN_GRATIFICACIONES: Calcule primero la planilla de gratificaciones del período.');
    }

    const totalGratif = Money.round(lineas.reduce((acc, l) => Money.add(acc, Money.create(l.gratificacionOrdinaria)), Money.create(0)));
    const totalBonif = Money.round(lineas.reduce((acc, l) => Money.add(acc, Money.create(l.bonificacionExtraordinaria)), Money.create(0)));
    const totalNeto = Money.add(totalGratif, totalBonif);

    const asiento = await asientoService.crearAsiento(empresaId, {
      periodoId: periodo.replace(/^per-/, ''),
      subdiario: '07',
      fecha: `${periodo}-15`,
      moneda: 'PEN',
      tipoCambio: 1.0,
      glosa: `Planilla de Gratificaciones Legales y Bonificación Extraordinaria Ley 30334 - ${periodo}`,
      origenModulo: 'PLANILLA',
      lineas: [
        { codigoCuenta: '6214', debe: Money.toNumber(totalGratif), haber: 0, glosa: `Gratificaciones ordinarias ${periodo}` },
        { codigoCuenta: '6221', debe: Money.toNumber(totalBonif), haber: 0, glosa: `Bonificación extraordinaria Ley 30334 (9%) ${periodo}` },
        { codigoCuenta: '4114', debe: 0, haber: Money.toNumber(totalNeto), glosa: `Gratificaciones por pagar a trabajadores ${periodo}` },
        ...destinosBeneficios(lineas, l => Money.add(l.gratificacionOrdinaria, l.bonificacionExtraordinaria)),
        { codigoCuenta: '791', debe: 0, haber: Money.toNumber(totalNeto), glosa: `Cargas imputables a cuenta de costos y gastos` }
      ]
    }, userId);

    for (const l of lineas) {
      l.estado = 'CONTABILIZADA';
      l.asientoId = asiento.id;
    }

    return {
      success: true,
      asientoId: asiento.id,
      asientoNumero: asiento.numeroAsiento,
      totalNeto: Money.toNumber(totalNeto)
    };
  },

  // --------------------------------------------------------------------------
  // 6. CÁLCULO Y DEPÓSITO DE CTS (MAYO Y NOVIEMBRE - D.S. N° 001-97-TR ART. 16° Y 17°)
  // --------------------------------------------------------------------------
  // Fórmula normativa de CTS:
  //   1. Remuneración Ordinaria = Sueldo Básico + Asignación Familiar (si aplica).
  //   2. Promedio de Remuneraciones Variables / Complementarias (Horas Extras y Bonos Regulares):
  //      Conforme a los Arts. 16° y 17° del TUO de la Ley de CTS (D.S. N° 001-97-TR), las remuneraciones
  //      variables o imprecisas (como horas extras) son computables si se perciben al menos en TRES (3) meses
  //      dentro del semestre (Nov-Abr para CTS Mayo; May-Oct para CTS Noviembre), sumando los montos percibidos
  //      y dividiéndolos entre SEIS (6).
  //   3. 1/6 de Gratificación = (Sueldo Básico + Asignación Familiar) * factorRegimen / 6 (o 1/6 de la última gratificación percibida).
  //   4. Remuneración Computable CTS = Sueldo Básico + Asignación Familiar + Promedio Variables + 1/6 Gratificación.
  //   5. Depósito CTS = (Remuneración Computable * factorRegimen) * (mesesComputables / 12 + diasComputables / 360).
  //      Donde factorRegimen = 1.0 (GENERAL), 0.5 (MYPE_PEQUENA: 15 remuneraciones diarias por año), 0.0 (MYPE_MICRO: sin CTS).
  async listarCts(empresaId: string, periodo?: string): Promise<CtsLineaModel[]> {
    return CTS_MEMORIA.filter(c => c.empresaId === empresaId && (!periodo || c.periodo === periodo));
  },

  async calcularCts(
    empresaId: string,
    periodo: string, // 'YYYY-05' (Nov-Abr) o 'YYYY-11' (May-Oct)
    userId: string
  ): Promise<{
    periodo: string;
    semestre: 'MAYO' | 'NOVIEMBRE';
    totalCtsDepositada: number;
    lineas: CtsLineaModel[];
    items: CtsLineaModel[];
  }> {
    const [anioStr, mesStr] = periodo.split('-');
    const anio = Number(anioStr);
    const semestre: 'MAYO' | 'NOVIEMBRE' = mesStr === '11' ? 'NOVIEMBRE' : 'MAYO';
    const fechaRef = `${periodo}-15`;

    const paramRmv = (await parametroRepository.obtenerParametroPorCodigo('RMV', fechaRef))
      || (await parametroRepository.obtenerParametroPorCodigo('RMV_2026', fechaRef));
    const rmvMonto = paramRmv ? paramRmv.valorNumerico : ((await parametroRepository.obtenerParametroPorCodigo('RMV', fechaRef))?.valorNumerico || 0);
    const tasaAsigFam = await parametroRepository.obtenerValorNumerico('TASA_ASIGNACION_FAMILIAR', 0.10, fechaRef);
    const montoAsigFam = Money.toNumber(Money.round(Money.create(rmvMonto).times(tasaAsigFam)));

    // Semestre CTS Mayo: Nov(anio-1) a Abr(anio); Semestre CTS Noviembre: May(anio) a Oct(anio)
    const mesesSemestreCts = semestre === 'MAYO'
      ? [`${anio - 1}-11`, `${anio - 1}-12`, `${anio}-01`, `${anio}-02`, `${anio}-03`, `${anio}-04`]
      : [`${anio}-05`, `${anio}-06`, `${anio}-07`, `${anio}-08`, `${anio}-09`, `${anio}-10`];

    const trabajadoresActivos = TRABAJADORES_MEMORIA.filter(t => t.empresaId === empresaId && t.activo && t.regimenLaboral !== 'CONSTRUCCION');

    for (let i = CTS_MEMORIA.length - 1; i >= 0; i--) {
      if (CTS_MEMORIA[i].empresaId === empresaId && CTS_MEMORIA[i].periodo === periodo && CTS_MEMORIA[i].estado !== 'CONTABILIZADA') {
        CTS_MEMORIA.splice(i, 1);
      }
    }

    const lineas: CtsLineaModel[] = [];
    let totCts = Money.create(0);

    for (const trab of trabajadoresActivos) {
      let mesesComp = 0;
      let diasComp = 0;
      for (const mStr of mesesSemestreCts) {
        const diasMes = calcularDiasLaborablesMes(mStr, trab.fechaIngreso, trab.fechaCese);
        if (diasMes >= 30) {
          mesesComp++;
        } else if (diasMes > 0) {
          diasComp += diasMes;
        }
      }

      if (mesesComp === 0 && diasComp === 0) continue;

      const sueldoComp = Money.create(trab.sueldoBase);
      const asigFam = (trab.tieneAsignacionFamiliar || (trab.cargasFamiliares || 0) > 0)
        ? Money.create(montoAsigFam)
        : Money.create(0);

      // Promedio de horas extras y remuneraciones variables regulares en el semestre (Art. 16° y 17° D.S. N° 001-97-TR:
      // computables si se percibieron en al menos 3 meses del semestre, dividiendo el total entre 6)
      const planillasSemCts = PLANILLAS_MEMORIA.filter(
        p => p.empresaId === empresaId && mesesSemestreCts.includes(p.mes)
      );
      let mesesConVariablesCts = 0;
      let sumaVariablesCts = Money.create(0);
      for (const pl of planillasSemCts) {
        const lin = pl.lineas.find(x => x.trabajadorId === trab.id);
        if (lin && (lin.horasExtras + lin.otrosIngresos) > 0) {
          mesesConVariablesCts++;
          sumaVariablesCts = Money.add(sumaVariablesCts, Money.create(lin.horasExtras + lin.otrosIngresos));
        }
      }
      const promedioVariables = mesesConVariablesCts >= 3
        ? Money.round(sumaVariablesCts.dividedBy(6))
        : Money.create(0);

      // Factor por régimen laboral (D.S. N° 013-2013-PRODUCE Art. 50°):
      // GENERAL = 100% (1.0), MYPE_PEQUENA = 50% (0.5, 15 remuneraciones diarias por año), MYPE_MICRO = 0% (0.0)
      const factorRegimen =
        trab.regimenLaboral === 'GENERAL' ? 1.0 :
          trab.regimenLaboral === 'MYPE_PEQUENA' ? 0.5 : 0.0;

      // 1/6 de la gratificación percibida en el semestre anterior (Art. 18° TUO D.Leg. 650)
      // Para CTS Mayo corresponde Diciembre anterior; para CTS Noviembre corresponde Julio del mismo año
      const baseOrdinaria = Money.add(sueldoComp, asigFam);
      let sextoGratificacion = Money.create(0);
      let tieneHistorialGratif = false;
      const periodoGratAnterior = semestre === 'MAYO' ? `${anio - 1}-12` : `${anio}-07`;
      const gratPrevia = GRATIFICACIONES_MEMORIA.find(
        g => g.empresaId === empresaId && g.trabajadorId === trab.id && g.periodo === periodoGratAnterior
      );

      if (gratPrevia && gratPrevia.gratificacionOrdinaria > 0) {
        sextoGratificacion = Money.round(Money.create(gratPrevia.gratificacionOrdinaria).dividedBy(6));
        tieneHistorialGratif = true;
      } else if ((trab as any).gratificacionSemestreAnterior) {
        sextoGratificacion = Money.round(Money.create((trab as any).gratificacionSemestreAnterior).dividedBy(6));
        tieneHistorialGratif = true;
      } else {
        sextoGratificacion = Money.round(baseOrdinaria.times(factorRegimen).dividedBy(6));
      }
      const remComputable = Money.add(baseOrdinaria, Money.add(promedioVariables, sextoGratificacion));

      // CTS = (Remuneración Computable * factorRegimen) * (meses / 12 + dias / 360)
      const ctsPorMeses = remComputable.times(factorRegimen).dividedBy(12).times(mesesComp);
      const ctsPorDias = remComputable.times(factorRegimen).dividedBy(360).times(diasComp);
      const ctsDepositada = Money.round(Money.add(ctsPorMeses, ctsPorDias));

      const item: any = {
        id: `cts-${Date.now()}-${trab.id}`,
        empresaId,
        periodo,
        semestre,
        trabajadorId: trab.id,
        trabajadorNombre: `${trab.apellidos}, ${trab.nombres}`,
        trabajadorDocumento: trab.numeroDocumento,
        regimenLaboral: trab.regimenLaboral,
        mesesComputables: mesesComp,
        diasComputables: diasComp,
        sueldoComputable: Money.toNumber(sueldoComp),
        sueldoBasico: Money.toNumber(sueldoComp),
        asignacionFamiliar: Money.toNumber(asigFam),
        sextoGratificacion: Money.toNumber(sextoGratificacion),
        promedioVariables: Money.toNumber(promedioVariables),
        remuneracionComputable: Money.toNumber(remComputable),
        ctsDepositada: Money.toNumber(ctsDepositada),
        montoCts: Money.toNumber(ctsDepositada),
        bancoCts: trab.bancoSueldo || 'BCP',
        cuentaCts: trab.cuentaBancoSueldo || 'Pendiente apertura',
        centroCosto: trab.centroCosto || 'ADMINISTRACION',
        estado: 'CALCULADA',
        createdAt: new Date().toISOString()
      };

      CTS_MEMORIA.push(item);
      lineas.push(item);
      totCts = Money.add(totCts, ctsDepositada);
    }

    if (db.isPostgresConnected()) {
      try {
        for (const item of lineas) {
          const itemUuid = toUuid(item.id);
          const trabUuid = toUuid(item.trabajadorId);
          await db.query(`
            INSERT INTO planilla_cts (
              id, empresa_id, periodo, semestre, trabajador_id, regimen_laboral,
              meses_computables, dias_computables, sueldo_computable, asignacion_familiar,
              sexto_gratificacion, promedio_variables, remuneracion_computable,
              cts_depositada, banco_cts, cuenta_cts, centro_costo, estado, usuario_id
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19
            )
            ON CONFLICT (empresa_id, periodo, trabajador_id) DO UPDATE SET
              remuneracion_computable = EXCLUDED.remuneracion_computable,
              cts_depositada = EXCLUDED.cts_depositada,
              estado = EXCLUDED.estado
          `, [
            itemUuid, empresaId, periodo, semestre, trabUuid, item.regimenLaboral,
            item.mesesComputables, item.diasComputables, item.sueldoComputable, item.asignacionFamiliar,
            item.sextoGratificacion, item.promedioVariables, item.remuneracionComputable,
            item.ctsDepositada, item.bancoCts || null, item.cuentaCts || null, item.centroCosto,
            item.estado, toUuid(userId)
          ]);
        }
      } catch {
        // Fallback a memoria
      }
    }

    return {
      periodo,
      semestre,
      totalCtsDepositada: Money.toNumber(totCts),
      lineas,
      items: lineas
    } as any;
  },

  async contabilizarCts(empresaId: string, periodo: string, userId: string) {
    const lineas = CTS_MEMORIA.filter(c => c.empresaId === empresaId && c.periodo === periodo);
    if (lineas.length === 0) {
      throw new Error('SIN_CTS: Calcule primero la hoja de liquidación de CTS del semestre.');
    }

    const totalCts = Money.round(lineas.reduce((acc, l) => Money.add(acc, Money.create(l.ctsDepositada)), Money.create(0)));

    const asiento = await asientoService.crearAsiento(empresaId, {
      periodoId: periodo.replace(/^per-/, ''),
      subdiario: '07',
      fecha: `${periodo}-15`,
      moneda: 'PEN',
      tipoCambio: 1.0,
      glosa: `Provisión y liquidación semestral de CTS - ${periodo}`,
      origenModulo: 'PLANILLA',
      lineas: [
        { codigoCuenta: '6291', debe: Money.toNumber(totalCts), haber: 0, glosa: `Compensación por Tiempo de Servicios CTS ${periodo}` },
        { codigoCuenta: '4151', debe: 0, haber: Money.toNumber(totalCts), glosa: `CTS por depositar en entidades financieras ${periodo}` },
        ...destinosBeneficios(lineas, l => Money.create(l.ctsDepositada)),
        { codigoCuenta: '791', debe: 0, haber: Money.toNumber(totalCts), glosa: `Cargas imputables a cuenta de costos y gastos` }
      ]
    }, userId);

    for (const l of lineas) {
      l.estado = 'CONTABILIZADA';
      l.asientoId = asiento.id;
    }

    return {
      success: true,
      asientoId: asiento.id,
      asientoNumero: asiento.numeroAsiento,
      totalCts: Money.toNumber(totalCts)
    };
  },

  // --------------------------------------------------------------------------
  // 7. LIQUIDACIÓN DE BENEFICIOS SOCIALES (VACACIONES TRUNCAS, GRATIF TRUNCA, CTS TRUNCA, BAJA MITAD DE MES)
  // --------------------------------------------------------------------------
  async listarLiquidacionesBeneficios(empresaId: string): Promise<LiquidacionBeneficiosModel[]> {
    return LIQUIDACIONES_BENEFICIOS_MEMORIA.filter(l => l.empresaId === empresaId);
  },

  async calcularLiquidacionBeneficios(
    empresaId: string,
    input: {
      trabajadorId: string;
      fechaCese: string; // YYYY-MM-DD (puede ser a mitad de mes, ej. 2026-09-15)
      motivoCese?: string; // Catálogo 17 SUNAT ('01' Renuncia, '07' Fin de contrato, '09' Mutuo disenso)
      incluirRemuneracionMesCese?: boolean;
      diasVacacionesPendientes?: number;
      mesesCtsTruncos?: number;
      diasCtsTruncos?: number;
      mesesGratiTruncos?: number;
      otrosDescuentos?: number;
    },
    userId: string
  ): Promise<any> {
    await sincronizarTrabajadoresDesdePg(empresaId);
    const trab = TRABAJADORES_MEMORIA.find(t => t.id === input.trabajadorId && t.empresaId === empresaId);
    if (!trab) {
      throw new Error('TRABAJADOR_NO_ENCONTRADO: El colaborador indicado no pertenece a la empresa.');
    }
    if (trab.regimenLaboral === 'CONSTRUCCION') throw new Error('LIQUIDACION_CC_JORNADA: Prepare los beneficios de construcción civil con su jornada y revise los pagos acumulados; no corresponde la liquidación del régimen general.');

    if (input.fechaCese < trab.fechaIngreso) {
      throw new Error('FECHA_CESE_INVALIDA: La fecha de cese no puede ser anterior a la fecha de ingreso.');
    }

    const periodoCese = input.fechaCese.slice(0, 7);
    const [anioCese, mesCese, diaCese] = input.fechaCese.split('-').map(Number);
    const [anioIng, mesIng, diaIng] = trab.fechaIngreso.split('-').map(Number);

    const paramRmvCese = await parametroRepository.obtenerParametroPorCodigo('RMV', input.fechaCese);
    const rmvMonto = paramRmvCese ? paramRmvCese.valorNumerico : 0;
    const tasaAsigFam = await parametroRepository.obtenerValorNumerico('TASA_ASIGNACION_FAMILIAR', 0.10, input.fechaCese);
    const tasaOnp = await parametroRepository.obtenerValorNumerico('TASA_ONP', 0.13, input.fechaCese);
    const tasaEssalud = await parametroRepository.obtenerValorNumerico('TASA_ESSALUD', 0.09, input.fechaCese);
    const tasaBonifExtra = trab.afiliadoEps
      ? await parametroRepository.obtenerValorNumerico('TASA_BONIF_EXTRA_EPS', 0.0675, input.fechaCese)
      : await parametroRepository.obtenerValorNumerico('TASA_BONIF_EXTRA_ESSALUD', 0.09, input.fechaCese);

    const asigFam = (trab.tieneAsignacionFamiliar || (trab.cargasFamiliares || 0) > 0)
      ? Money.round(Money.create(rmvMonto).times(tasaAsigFam))
      : Money.create(0);
    const remComputable = Money.add(Money.create(trab.sueldoBase), asigFam);

    // 1. Días trabajados en el mes de cese (baja a mitad de mes)
    const diasTrabajadosMesCese = calcularDiasLaborablesMes(periodoCese, trab.fechaIngreso, input.fechaCese);
    const incluirSueldoMes = input.incluirRemuneracionMesCese ?? true;
    const sueldoPropMes = incluirSueldoMes
      ? Money.round(Money.create(trab.sueldoBase).times(diasTrabajadosMesCese).dividedBy(30))
      : Money.create(0);
    const remProporcionalMes = incluirSueldoMes && diasTrabajadosMesCese > 0
      ? Money.add(sueldoPropMes, asigFam)
      : Money.create(0);

    // 2. Gratificación Trunca (Meses completos dentro del semestre Ene-Jun o Jul-Dic)
    const inicioSemGratifMes = mesCese <= 6 ? 1 : 7;
    let gratifTruncaMeses = 0;
    if (input.mesesGratiTruncos !== undefined) {
      gratifTruncaMeses = Number(input.mesesGratiTruncos);
    } else {
      for (let m = inicioSemGratifMes; m <= mesCese; m++) {
        const mStr = `${anioCese}-${String(m).padStart(2, '0')}`;
        const d = calcularDiasLaborablesMes(mStr, trab.fechaIngreso, input.fechaCese);
        if (d >= 30) gratifTruncaMeses++;
      }
    }
    const factorGratifCts =
      trab.regimenLaboral === 'GENERAL' ? 1.0 :
        trab.regimenLaboral === 'MYPE_PEQUENA' ? 0.5 : 0.0;

    const gratifTruncaMonto = Money.round(
      remComputable.times(factorGratifCts).dividedBy(6).times(gratifTruncaMeses)
    );
    const bonifExtraTruncaMonto = Money.round(gratifTruncaMonto.times(tasaBonifExtra));

    // 3. CTS Trunca (Desde 01/May o 01/Nov hasta fechaCese)
    const inicioSemCts = mesCese >= 5 && mesCese <= 10
      ? `${anioCese}-05-01`
      : mesCese >= 11
        ? `${anioCese}-11-01`
        : `${anioCese - 1}-11-01`;
    const fechaInicioCtsEfectiva = trab.fechaIngreso > inicioSemCts ? trab.fechaIngreso : inicioSemCts;
    const [aIniCts, mIniCts, dIniCts] = fechaInicioCtsEfectiva.split('-').map(Number);
    const totalDiasCtsCalc = Math.max(0, (anioCese - aIniCts) * 360 + (mesCese - mIniCts) * 30 + (Math.min(30, diaCese) - dIniCts + 1));
    const ctsTruncaMeses = input.mesesCtsTruncos !== undefined ? Number(input.mesesCtsTruncos) : Math.floor(totalDiasCtsCalc / 30);
    const ctsTruncaDias = input.diasCtsTruncos !== undefined ? Number(input.diasCtsTruncos) : (totalDiasCtsCalc % 30);
    const totalDiasCts = ctsTruncaMeses * 30 + ctsTruncaDias;

    const sextoGratifCts = Money.round(remComputable.times(factorGratifCts).dividedBy(6));
    const remCompCts = Money.add(remComputable, sextoGratifCts);
    const ctsTruncaMonto = Money.round(
      remCompCts.times(factorGratifCts).dividedBy(360).times(totalDiasCts)
    );

    // 4. Vacaciones Truncas
    const totalDiasDesdeIngreso = Math.max(0, (anioCese - anioIng) * 360 + (mesCese - mesIng) * 30 + (Math.min(30, diaCese) - diaIng + 1));
    const diasRecordVacacionalTrunco = totalDiasDesdeIngreso % 360 || (totalDiasDesdeIngreso > 0 ? 360 : 0);
    const vacacionesTruncasMeses = Math.floor(diasRecordVacacionalTrunco / 30);
    const vacacionesTruncasDias = diasRecordVacacionalTrunco % 30;
    const factorVacaciones = trab.regimenLaboral === 'GENERAL' ? 1.0 : 0.5;
    const vacacionesTruncasMonto = input.diasVacacionesPendientes !== undefined
      ? Money.round(remComputable.dividedBy(30).times(Number(input.diasVacacionesPendientes)).times(factorVacaciones))
      : Money.round(remComputable.times(factorVacaciones).dividedBy(360).times(diasRecordVacacionalTrunco));

    // 5. Base afecta a aportes pensionarios y EsSalud
    const baseAfectaPension = Money.add(remProporcionalMes, vacacionesTruncasMonto);
    let descuentoPension = Money.create(0);
    if (trab.sistemaPensiones === 'ONP') {
      descuentoPension = Money.round(baseAfectaPension.times(tasaOnp));
    } else {
      const admin = trab.afpAdministradora || 'INTEGRA';
      const tFondo = await parametroRepository.obtenerValorNumerico(`AFP_${admin}_APORTE`, 0.10, input.fechaCese);
      const tCom = trab.afpTipoComision === 'MIXTA'
        ? await parametroRepository.obtenerValorNumerico(`AFP_${admin}_COMISION_MIXTA`, 0.00, input.fechaCese)
        : await parametroRepository.obtenerValorNumerico(`AFP_${admin}_COMISION_FLUJO`, 0.0155, input.fechaCese);
      const tSeg = await parametroRepository.obtenerValorNumerico(`AFP_${admin}_PRIMA_SEGURO`, 0.0137, input.fechaCese);
      const paramTopeSeg = await parametroRepository.obtenerParametroPorCodigo('TOPE_PRIMA_SEGURO_AFP', input.fechaCese);
      const baseSegLbs = paramTopeSeg && Money.toNumber(baseAfectaPension) > paramTopeSeg.valorNumerico
        ? Money.create(paramTopeSeg.valorNumerico)
        : baseAfectaPension;
      descuentoPension = Money.add(
        Money.round(baseAfectaPension.times(tFondo)),
        Money.add(Money.round(baseAfectaPension.times(tCom)), Money.round(baseSegLbs.times(tSeg)))
      );
    }

    const aporteEssalud = Money.round(baseAfectaPension.times(tasaEssalud));
    const otrosDescuentos = Money.round(Money.create(input.otrosDescuentos || 0));

    const totalBrutoBeneficios = Money.add(
      remProporcionalMes,
      Money.add(ctsTruncaMonto, Money.add(vacacionesTruncasMonto, Money.add(gratifTruncaMonto, bonifExtraTruncaMonto)))
    );
    const netoLiquidacion = Money.sub(totalBrutoBeneficios, Money.add(descuentoPension, otrosDescuentos));

    // Actualizar ficha del trabajador con la fecha y motivo de cese y registrar BAJA en T-Registro
    await this.actualizarTrabajador(empresaId, trab.id, {
      fechaCese: input.fechaCese,
      motivoCese: input.motivoCese || '01',
      activo: false
    }, userId);

    const liquidacion: any = {
      id: `lbs-${Date.now()}-${trab.id}`,
      empresaId,
      trabajadorId: trab.id,
      trabajadorNombre: `${trab.apellidos}, ${trab.nombres}`,
      trabajadorDocumento: trab.numeroDocumento,
      trabajadorCargo: trab.cargo,
      periodoCese,
      fechaIngreso: trab.fechaIngreso,
      fechaCese: input.fechaCese,
      motivoCese: input.motivoCese || '01',
      regimenLaboral: trab.regimenLaboral,
      sueldoBasico: trab.sueldoBase,
      asignacionFamiliar: Money.toNumber(asigFam),
      remuneracionComputable: Money.toNumber(remComputable),
      diasTrabajadosMesCese,
      remuneracionProporcionalMes: Money.toNumber(remProporcionalMes),
      remuneracionMensualPendiente: Money.toNumber(remProporcionalMes),
      ctsTruncaMeses,
      ctsTruncaDias,
      ctsTruncaMonto: Money.toNumber(ctsTruncaMonto),
      ctsTrunca: Money.toNumber(ctsTruncaMonto),
      vacacionesTruncasMeses,
      vacacionesTruncasDias,
      vacacionesTruncasMonto: Money.toNumber(vacacionesTruncasMonto),
      vacacionesTruncas: Money.toNumber(vacacionesTruncasMonto),
      gratificacionTruncaMeses: gratifTruncaMeses,
      gratificacionTruncaMonto: Money.toNumber(gratifTruncaMonto),
      gratificacionTrunca: Money.toNumber(gratifTruncaMonto),
      bonifExtraTruncaMonto: Money.toNumber(bonifExtraTruncaMonto),
      bonificacionExtraTrunca: Money.toNumber(bonifExtraTruncaMonto),
      totalBrutoBeneficios: Money.toNumber(totalBrutoBeneficios),
      descuentoPension: Money.toNumber(descuentoPension),
      descuentoPensiones: Money.toNumber(descuentoPension),
      retencionQuinta: 0,
      descuentoQuinta: 0,
      otrosDescuentos: Money.toNumber(otrosDescuentos),
      aporteEssalud: Money.toNumber(aporteEssalud),
      netoLiquidacion: Money.toNumber(netoLiquidacion),
      centroCosto: trab.centroCosto || 'ADMINISTRACION',
      estado: 'EMITIDA',
      createdAt: new Date().toISOString()
    };

    LIQUIDACIONES_BENEFICIOS_MEMORIA.unshift(liquidacion);
    return liquidacion;
  },

  // --------------------------------------------------------------------------
  // 7.1 AUDITORÍA DE CONSULTA Y DESCARGA DE BOLETAS DE PAGO (LEY N° 29733)
  // --------------------------------------------------------------------------
  async consultarBoletaPago(
    empresaId: string,
    planillaId: string,
    trabajadorId: string,
    userId: string,
    rolUsuario: string = 'ADMINISTRADOR',
    accionTipo: 'CONSULTAR_BOLETA_PAGO' | 'DESCARGAR_BOLETA_PAGO' = 'CONSULTAR_BOLETA_PAGO'
  ) {
    const permisos = this.obtenerPermisosPlanilla(rolUsuario);
    if (!permisos.puedeDescargarBoletas) {
      throw new Error(`ACCESO_DENEGADO_RBAC: El rol ${rolUsuario} no tiene autorización para consultar o descargar boletas de pago nominativas (Ley N° 29733).`);
    }

    await cargarPlanillasDesdePg(empresaId);
    const planilla = PLANILLAS_MEMORIA.find(p => p.id === planillaId && p.empresaId === empresaId);
    if (!planilla) {
      throw new Error('PLANILLA_NO_ENCONTRADA');
    }
    const linea = planilla.lineas.find(l => l.trabajadorId === trabajadorId);
    if (!linea) {
      throw new Error('BOLETA_TRABAJADOR_NO_ENCONTRADA');
    }
    const trab = TRABAJADORES_MEMORIA.find(t => t.id === trabajadorId && t.empresaId === empresaId);

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: accionTipo,
      tabla: 'planilla_lineas',
      registroId: linea.id,
      valoresNuevos: {
        periodo: planilla.mes,
        trabajadorId: linea.trabajadorId,
        numeroDocumento: enmascararDni(linea.trabajadorDocumento),
        cuentaBancoSueldo: enmascararCuentaBancaria(trab?.cuentaBancoSueldo),
        cciSueldo: enmascararCuentaBancaria(trab?.cciSueldo),
        rolSolicitante: rolUsuario
      }
    });

    return {
      planillaId: planilla.id,
      mes: planilla.mes,
      trabajadorNombre: linea.trabajadorNombre,
      trabajadorDocumentoEnmascarado: enmascararDni(linea.trabajadorDocumento),
      cuentaAbonoEnmascarada: enmascararCuentaBancaria(trab?.cuentaBancoSueldo),
      linea
    };
  },

  // --------------------------------------------------------------------------
  // 8. VALIDADOR Y EXPORTADOR OFICIAL PLAME (.jor, .snl, .rem, .4ta, .toc)
  // --------------------------------------------------------------------------
  async validarEstructuraPlame(empresaId: string, planillaId: string): Promise<ResultadoValidacionPlame> {
    if(!db.isPostgresConnected()&&process.env.NODE_ENV!=='test') throw new Error('DATABASE_NO_DISPONIBLE');
    await cargarPlanillasDesdePg(empresaId);
    const planilla = PLANILLAS_MEMORIA.find(p => p.id === planillaId && p.empresaId === empresaId);
    if (!planilla) {
      throw new Error(`PLANILLA_NO_ENCONTRADA: No existe la planilla ${planillaId}.`);
    }

    const items: ValidacionPlameItem[] = [];
    if(!['CALCULADA','CONTABILIZADA','PAGADA'].includes(planilla.estado)) items.push({severidad:'ERROR',archivo:'GENERAL',codigoRegla:'PLAME-ESTADO',mensaje:'La planilla requiere cálculo y revisión antes de exportar.'});
    const emp = await empresaRepository.obtenerPorId(empresaId);
    const ruc = emp?.ruc || '';
    if(!planilla.lineas.length) items.push({severidad:'ERROR',archivo:'GENERAL',codigoRegla:'PLAME-SIN-FILAS',mensaje:'La planilla no tiene trabajadores guardados.'});

    if (!/^\d{11}$/.test(ruc)) {
      items.push({
        severidad: 'ERROR',
        archivo: 'GENERAL',
        codigoRegla: 'PLAME-RUC-01',
        mensaje: `El RUC del empleador (${ruc}) debe tener exactamente 11 dígitos numéricos.`
      });
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(planilla.mes)) {
      items.push({
        severidad: 'ERROR',
        archivo: 'GENERAL',
        codigoRegla: 'PLAME-PER-01',
        mensaje: `El período de declaración (${planilla.mes}) no cumple el formato YYYY-MM.`
      });
    }

    for (const linea of planilla.lineas) {
      const trab = TRABAJADORES_MEMORIA.find(t => t.id === linea.trabajadorId);
      const tDoc = normalizarTipoDocSunat(linea.detalleCalculo?.trabajador?.tipoDocumento || trab?.tipoDocumento || '01');
      const numDoc = linea.trabajadorDocumento.trim();
      if(linea.detalleCalculo?.revisado!==true) items.push({severidad:'ERROR',archivo:'GENERAL',trabajadorDocumento:numDoc,codigoRegla:'PLAME-REV-PENDIENTE',mensaje:`Revise la fila de ${linea.trabajadorNombre} antes de exportar.`});
      const cc=linea.detalleCalculo?.construccion;
      const noGravadosSinClasificar=Money.sub(linea.conceptosNoGravados || 0,cc?cc.movilidad+cc.escolaridad+cc.cts+(cc.utilidades || 0)+cc.gratificacion+cc.bonificacionExtra:0);
      if(noGravadosSinClasificar.abs().gte(.005)) items.push({severidad:'ERROR',archivo:'.rem',trabajadorDocumento:numDoc,codigoRegla:'PLAME-CONCEPTO-SIN-CLASIFICAR',mensaje:`${linea.trabajadorNombre} tiene otros ingresos no gravados sin código de Tabla 22. Desglóselos antes de exportar; no se asigna movilidad automáticamente.`});
      try { construirRegistroOtrasCondiciones(tDoc,numDoc); desglosarDescuentoJornada(linea); }
      catch(error) {items.push({severidad:'ERROR',archivo:'.rem',trabajadorDocumento:numDoc,codigoRegla:'PLAME-DESGLOSE',mensaje:(error as Error).message});}

      if (tDoc === '01' && !/^\d{8}$/.test(numDoc)) {
        items.push({
          severidad: 'ERROR',
          archivo: '.rem',
          trabajadorDocumento: numDoc,
          codigoRegla: 'PLAME-DOC-01',
          mensaje: `El trabajador ${linea.trabajadorNombre} con Tipo Doc 01 (DNI) debe tener exactamente 8 dígitos (${numDoc}).`
        });
      }

      if ((linea.sistemaPensiones || trab?.sistemaPensiones) === 'AFP' && !(linea.cuspp || trab?.cuspp)) {
        items.push({
          severidad: 'ADVERTENCIA',
          archivo: '.rem',
          trabajadorDocumento: numDoc,
          codigoRegla: 'PLAME-AFP-CUSPP',
          mensaje: `El trabajador ${linea.trabajadorNombre} afiliado a AFP no registra código CUSPP en su ficha T-Registro.`
        });
      }

      const horasOrd = linea.horasOrdinarias ?? (linea.diasLaborados || 0) * 8;
      if(linea.detalleCalculo?.mensual?.diasOrdinarios===0&&horasOrd>0) items.push({severidad:'ERROR',archivo:'.jor',codigoRegla:'PLAME-JORNADA-CONTRADICTORIA',mensaje:`${linea.trabajadorNombre} registra horas ordinarias sin días ordinarios.`});
      if(!Money.round(Money.add(linea.montoHorasExtras25 || 0,linea.montoHorasExtras35 || 0)).eq(Money.round(Money.create(linea.horasExtras || 0)))) items.push({severidad:'ERROR',archivo:'.rem',codigoRegla:'PLAME-HE-DESGLOSE',mensaje:`${linea.trabajadorNombre} requiere conciliar el total de horas extras con su desglose antes de exportar.`});
      if (!Number.isFinite(horasOrd) || horasOrd < 0 || horasOrd > 360 || (linea.horasExtras25 || 0)+(linea.horasExtras35 || 0)>360) {
        items.push({
          severidad: 'ERROR',
          archivo: '.jor',
          trabajadorDocumento: numDoc,
          codigoRegla: 'PLAME-JOR-MAX',
          mensaje: `Revise las horas ordinarias (${horasOrd}h) y de sobretiempo; la estructura 14 admite hasta 360 horas en cada campo.`
        });
      }

      const importes=[linea.sueldoBasico,linea.totalRemuneracion,linea.netoPagar,linea.asignacionFamiliar,linea.aporteObligatorioPension,linea.comisionAfp,linea.primaSeguroAfp,linea.retencionQuinta,linea.aporteEssalud,linea.horasExtras,linea.otrosIngresos,linea.conceptosNoGravados,linea.otrosDescuentos,linea.adelantosPrestamos,linea.descuentoFaltasTardanzas];
      if (importes.some(v=>!Number.isFinite(v ?? 0)||(v ?? 0)<0)) {
        items.push({
          severidad: 'ERROR',
          archivo: '.rem',
          trabajadorDocumento: numDoc,
          codigoRegla: 'PLAME-REM-NEG',
          mensaje: `Existen importes negativos no permitidos en la estructura .rem para ${linea.trabajadorNombre}.`
        });
      }
    }

    const totalErrores = items.filter(i => i.severidad === 'ERROR').length;
    const totalAdvertencias = items.filter(i => i.severidad === 'ADVERTENCIA').length;

    return {
      valido: totalErrores === 0,
      esValido: totalErrores === 0,
      totalErrores,
      totalAdvertencias,
      errores: items.filter(i => i.severidad === 'ERROR').map(i => i.mensaje),
      advertencias: items.filter(i => i.severidad === 'ADVERTENCIA').map(i => i.mensaje),
      resumen: {
        trabajadoresProcesados: planilla.lineas.length
      },
      items,
      supuestosNormativos: [
        'PDT PLAME Formulario Virtual N° 0601: Anexo 3 de estructuras de importación y Tabla 22 SUNAT.',
        'Estructura 14 (.jor): 6 campos separados por pipe (TipoDoc|NumDoc|HorasOrd|MinOrd|HorasSobretiempo|MinSobretiempo|).',
        'Estructura 15 (.snl): 4 campos separados por pipe (TipoDoc|NumDoc|TipoSuspensionTabla21|DiasSuspension|).',
        'Estructura 18 (.rem): 5 campos separados por pipe con códigos Tabla 22 SUNAT (TipoDoc|NumDoc|CodigoConcepto4Dig|MontoDevengado|MontoPagado|). Incluye descuentos al trabajador (06xx/07xx); no existe extensión .des.',
        'Estructura 20 (.4ta): 11 campos de comprobantes de cuarta categoría pagados en el período; importes en soles, fechas dd/mm/yyyy e indicador de retención.',
        'Estructura 26 (.toc): TipoDoc|NumDoc|AseguraTuPension|MasVida|FDSA|Domiciliado. Se usan los valores predeterminados 0|0|0|1.'
      ]
    } as any;
  },

  async exportarPlame(empresaId: string, planillaId: string, userId: string = 'system', rolUsuario: string = 'ADMINISTRADOR', versionEsperada?:number, conexion?:PoolClient): Promise<any> {
    if (!this.obtenerPermisosPlanilla(rolUsuario).puedeExportarPlameTRegistro) throw new Error('ACCESO_DENEGADO_RBAC: El rol no tiene permisos para exportar PLAME.');
    if(!db.isPostgresConnected()&&process.env.NODE_ENV!=='test') throw new Error('DATABASE_NO_DISPONIBLE');
    if(db.isPostgresConnected()&&!conexion) return db.withTenantAndEmpresa(userId,empresaId,async client=>{
      const cab=await client.query('SELECT id FROM planillas WHERE empresa_id=$1 AND id=$2 FOR SHARE',[empresaId,planillaId]);
      if(!cab.rowCount) throw new Error('PLANILLA_NO_ENCONTRADA');
      return this.exportarPlame(empresaId,planillaId,userId,rolUsuario,versionEsperada,client);
    },{reutilizarConsultas:true});
    await cargarPlanillasDesdePg(empresaId);
    const planilla = PLANILLAS_MEMORIA.find(p => p.id === planillaId && p.empresaId === empresaId);
    if (!planilla) throw new Error('PLANILLA_NO_ENCONTRADA: No existe la planilla en la empresa solicitada.');
    if(versionEsperada!==undefined&&versionEsperada!==planilla.version) throw new Error('PLANILLA_ACTUALIZADA: La planilla cambió. Vuelva a cargarla y validar.');
    const validacionPrevia = await this.validarEstructuraPlame(empresaId, planillaId);
    if (!validacionPrevia.valido) throw new Error(`PLAME_ESTRUCTURA_INVALIDA: ${validacionPrevia.errores?.join(' ')}`);
    const emp = await empresaRepository.obtenerPorId(empresaId);
    if(!emp?.ruc||!/^\d{11}$/.test(emp.ruc)) throw new Error('PLAME_RUC_INVALIDO');
    const ruc=emp.ruc;
    const [anio, mes] = planilla.mes.split('-');
    const nombreBase = `0601${anio}${mes}${ruc}`;
    let remContent='',jorContent='',snlContent='',tocContent='';
    for (const linea of planilla.lineas) {
      const trab = TRABAJADORES_MEMORIA.find(t => t.id === linea.trabajadorId&&t.empresaId===empresaId);
      const tipoDoc = normalizarTipoDocSunat(linea.detalleCalculo?.trabajador?.tipoDocumento || trab?.tipoDocumento || '01');
      const numDoc = linea.trabajadorDocumento;
      const conceptos=new Map<string,number>();
      const agregar=(codigo:string,valor:number|undefined,obligatorio=false)=>{
        const monto=valor ?? 0;
        if(!Number.isFinite(monto)||monto<-.005) throw new Error('PLAME_IMPORTE_INVALIDO: Revise el desglose de conceptos.');
        if(monto>0||obligatorio) conceptos.set(codigo,Money.toNumber(Money.round(Money.add(conceptos.get(codigo)||0,Math.max(0,monto)))));
      };
      agregar('0121',linea.sueldoBasico,true);
      agregar('0201',linea.asignacionFamiliar);
      agregar('0105',linea.montoHorasExtras25 || (!(linea.montoHorasExtras35)?linea.horasExtras:0));
      agregar('0106',linea.montoHorasExtras35);
      const mensual=linea.detalleCalculo?.mensual;
      if(mensual) for(const [codigo,valor] of Object.entries({'0103':mensual.comisiones,'0104':mensual.comisionesEventuales,'0107':mensual.montoFeriadosTrabajados,'0118':mensual.remuneracionVacacional,'0915':mensual.subsidioMaternidad,'0916':mensual.subsidioEnfermedad})) agregar(codigo,valor);
      const jornada=desglosarDescuentoJornada(linea);
      agregar('0705',jornada.inasistencias); agregar('0704',jornada.tardanzas);
      agregar('0605',linea.retencionQuinta);
      if ((linea.sistemaPensiones || trab?.sistemaPensiones) === 'ONP') agregar('0607',linea.aporteObligatorioPension,true);
      else { agregar('0608',linea.aporteObligatorioPension,true); agregar('0601',linea.comisionAfp); agregar('0606',linea.primaSeguroAfp); }
      agregar('0804',linea.aporteEssalud);
      const cc=linea.detalleCalculo?.construccion;
      if(cc) {
        const separados={'0115':cc.dominical,'0311':cc.buc,'0211':cc.escolaridad,'0114':cc.vacaciones,'0904':cc.cts,'0910':cc.utilidades || 0,'0909':cc.movilidad,'0406':cc.gratificacion,'0312':cc.bonificacionExtra,'0602':cc.conafovicer,[String(cc.codigoSctrSalud || 806).padStart(4,'0')]:cc.sctrSalud,[String(cc.codigoSctrPension || 813).padStart(4,'0')]:cc.sctrPension,'0611':cc.afpComplementarioTrabajador || 0,'0809':(cc.afpComplementarioEmpleador || 0)+cc.fondoCapacitacion};
        for(const [codigo,valor] of Object.entries(separados)) agregar(codigo,valor);
      }
      agregar('0306',Money.toNumber(Money.sub(linea.otrosIngresos || 0,cc?cc.dominical+cc.buc+cc.vacaciones:0)));
      agregar('0701',linea.adelantosPrestamos);
      agregar('0706',Money.toNumber(Money.sub(Money.sub(linea.otrosDescuentos || 0,linea.adelantosPrestamos || 0),cc?(cc.conafovicer || 0)+(cc.afpComplementarioTrabajador || 0):0)));
      for(const [codigo,monto] of conceptos) remContent+=`${tipoDoc}|${numDoc}|${codigo}|${monto.toFixed(2)}|${monto.toFixed(2)}|\r\n`;
      const minutosOrd=Math.round((linea.horasOrdinarias ?? (linea.diasLaborados || 0)*8)*60);
      const minutosExt=Math.round(((linea.horasExtras25 || 0)+(linea.horasExtras35 || 0))*60);
      jorContent+=`${tipoDoc}|${numDoc}|${Math.floor(minutosOrd/60)}|${minutosOrd%60}|${Math.floor(minutosExt/60)}|${minutosExt%60}|\r\n`;
      for(const [codigo,dias] of [['05',linea.diasSuspensionPerfecta],['07',linea.diasFaltas],['23',mensual?.diasVacaciones],['21',mensual?.diasSubsidioEnfermedad],['22',mensual?.diasSubsidioMaternidad]] as const) if(dias) snlContent+=`${tipoDoc}|${numDoc}|${codigo}|${dias}|\r\n`;
      tocContent+=construirRegistroOtrasCondiciones(tipoDoc,numDoc);
    }
    const honorariosPeriodo=(await honorariosService.listarRecibos(empresaId)).filter(h=>h.estado==='PAGADO'&&h.fechaPago?.startsWith(planilla.mes+'-'));
    const cuartaContent=honorariosPeriodo.map(h=>construirRegistroCuarta(h,planilla.mes)).join('');
    const zip=new AdmZip();
    const archivo=(extension:string,contenido:string,incluidoEnZip=true)=>{
      const nombre=`${nombreBase}.${extension}`,bytes=Buffer.from(contenido,'latin1');
      if(incluidoEnZip) zip.addFile(nombre,bytes);
      return {nombre,contenido,totalLineas:contenido.split('\r\n').filter(Boolean).length,base64:bytes.toString('base64'),codificacion:'latin1',incluidoEnZip,length:contenido.length,includes:(sub:string)=>contenido.includes(sub),split:(sep:string|RegExp)=>contenido.split(sep),toString:()=>contenido};
    };
    const cuarta=archivo('4ta',cuartaContent,Boolean(cuartaContent));
    const archivos={jor:archivo('jor',jorContent),snl:archivo('snl',snlContent),rem:archivo('rem',remContent),toc:archivo('toc',tocContent),cuarta,'4ta':cuarta};
    const nombreArchivoZip=`${nombreBase}.zip`;
    await auditoriaRepository.registrar({empresaId,usuarioId:userId,accion:'EXPORTAR_PLAME_PDT0601',tabla:'planillas',registroId:planilla.id,valoresNuevos:{periodo:planilla.mes,versionPlanilla:planilla.version,nombreArchivoZip,trabajadoresExportados:planilla.lineas.length,documentosEnmascarados:planilla.lineas.map(l=>enmascararDni(l.trabajadorDocumento))}},conexion);
    return {estado:'GENERADO_OFICIAL',empresaId,planillaId,versionPlanilla:planilla.version,versionLayout:'PDT 0601 / Anexo 3',mensaje:`Archivos generados desde la planilla guardada: ${planilla.lineas.length} trabajadores y ${honorariosPeriodo.length} recibos pagados.`,normativaReferencia:'Anexo 3 de importación y Tabla 22 SUNAT',validacionPrevia,nombreBase,nombreArchivoZip,zipBase64:zip.toBuffer().toString('base64'),archivos,archivosDetalle:archivos,resumen:{periodo:planilla.mes,ruc,totalTrabajadores:planilla.lineas.length,totalHonorarios:honorariosPeriodo.length,totalRemuneracion:planilla.totalIngresos,totalDescuentos:planilla.totalDescuentos,totalAportes:planilla.totalAportesEmpleador}};
  },

  async exportarTRegistro(empresaId: string, userId: string = 'system', rolUsuario: string = 'ADMINISTRADOR',usarFixtures=false): Promise<any> {
    const permisos = this.obtenerPermisosPlanilla(rolUsuario);
    if (!permisos.puedeExportarPlameTRegistro) {
      throw new Error(`ACCESO_DENEGADO_RBAC: El rol ${rolUsuario} no tiene permisos para exportar archivos T-Registro.`);
    }

    const pruebaAislada=usarFixtures && process.env.NODE_ENV==='test' && !db.isPostgresConnected();
    if(!pruebaAislada && (!db.isPostgresConnected() || !esUuidValido(empresaId)))throw new Error('DATABASE_NO_DISPONIBLE');
    const emp = await empresaRepository.obtenerPorId(empresaId);
    if(!emp?.ruc)throw new Error('EMPRESA_NO_ENCONTRADA');
    const ruc=emp.ruc;
    const razonSocial=emp.razonSocial;
    const trabajadores: (TrabajadorModel & FichaPadron)[] = pruebaAislada ? TRABAJADORES_MEMORIA.filter(t=>t.empresaId===empresaId) :
      (await db.query(`SELECT t.*, s.datos->>'ape_pat' AS paterno, s.datos->>'ape_mat' AS materno
        FROM trabajadores t LEFT JOIN sunat_laboral_registros s
          ON s.empresa_id=t.empresa_id AND s.tipo='TREGISTRO' AND s.revision_hash=s.contenido_hash
          AND s.clave=lpad(t.tipo_documento,2,'0') || ':' || t.numero_documento
        WHERE t.empresa_id=$1 ORDER BY t.apellidos,t.nombres,t.numero_documento`,[empresaId])).rows.map((row:any) => {
          const ficha: TrabajadorModel & FichaPadron = trabajadorPersistido(row);
          if (row.paterno && row.materno &&
              `${row.paterno} ${row.materno}`.toUpperCase() === ficha.apellidos.trim().toUpperCase()) {
            ficha.apellidosRevisados = [row.paterno, row.materno];
          }
          return ficha;
        });
    const descargados=pruebaAislada?[]:(await db.query(
      "SELECT s.datos FROM sunat_laboral_registros s LEFT JOIN sunat_laboral_sincronizaciones c USING(empresa_id,tipo,periodo) "+
      "WHERE s.empresa_id=$1 AND s.tipo='TREGISTRO' AND s.periodo='' AND (s.datos->>'fuente'='CONSTANCIA_PDF' "+
      "OR (s.datos->>'fuente'='SOL' AND s.sincronizado_en>=coalesce(c.consultado_en,s.sincronizado_en))) ORDER BY s.clave",[empresaId])).rows.map(f=>f.datos);
    const padron=combinarFichas(trabajadores,descargados);
    const auditoria={...reportesPadron(padron,ruc),locales:trabajadores.length,pendientes:padron.length-trabajadores.length};

    const observaciones: string[] = [];
    let totalErrores = 0;
    let totalAdvertencias = 0;

    if(!trabajadores.length){
      totalErrores++;
      observaciones.push('Sin trabajadores locales para carga masiva.');
    }
    let ideContent = '';
    let traContent = '';
    let perContent = '';
    let estContent = '';
    let altasContent = '';
    let bajasContent = '';
    let modContent = '';

    for (const t of trabajadores) {
      const tDoc = normalizarTipoDocSunat(t.tipoDocumento);
      if (tDoc === '01' && !/^\d{8}$/.test(t.numeroDocumento)) {
        totalErrores++;
        observaciones.push(`ERROR [T-REG-DOC]: DNI inválido (${enmascararDni(t.numeroDocumento)}) para ${t.apellidos}, ${t.nombres}.`);
      }
      if (!t.activo && !t.fechaCese) {
        totalErrores++;
        observaciones.push(`ERROR [T-REG-BAJA]: Trabajador inactivo ${t.apellidos}, ${t.nombres} sin fecha de cese.`);
      }
      if (t.sistemaPensiones === 'AFP' && !t.cuspp) {
        totalAdvertencias++;
        observaciones.push(`ADVERTENCIA [T-REG-CUSPP]: ${t.apellidos}, ${t.nombres} afiliado a AFP sin CUSPP.`);
      }

      const fIngreso = t.fechaIngreso.split('-').reverse().join('/');
      const fCese = t.fechaCese ? t.fechaCese.split('-').reverse().join('/') : '';
      const fNac = t.fechaNacimiento ? t.fechaNacimiento.split('-').reverse().join('/') : '';
      const codRegimen = t.regimenLaboral === 'GENERAL' ? '01' : t.regimenLaboral === 'MYPE_PEQUENA' ? '17' : '16';
      const codContrato = t.tipoContrato === 'PLAZO_FIJO' ? '03' : t.tipoContrato === 'TIEMPO_PARCIAL' ? '02' : '01';
      const situacion = t.activo ? '1' : '0';
      const sueldoStr = Number(t.sueldoBase).toFixed(2);
      const apPaterno = t.apellidosRevisados?.[0] || t.apellidos.split(' ')[0] || t.apellidos;
      const apMaterno = t.apellidosRevisados?.[1] || t.apellidos.split(' ').slice(1).join(' ') || '';
      const nombres = t.nombres;

      // Estructura 04: Datos de Identificación (.ide) - Anexo 3 R.M. N° 121-2011-TR
      ideContent += `${tDoc}|${t.numeroDocumento}|604|${fNac}|${apPaterno}|${apMaterno}|${nombres}|1|604|||\r\n`;

      // Estructura 05: Datos Laborales del Trabajador (.tra)
      const lineaTra = `${tDoc}|${t.numeroDocumento}|604|21|${codRegimen}|11|122101|0|${t.cuspp || ''}|0|${codContrato}|0|1|0|0|1|2|${sueldoStr}|${situacion}|0|0|2||0||\r\n`;
      traContent += lineaTra;

      // Estructura 11: Períodos Laborales (.per)
      const motivoFin = !t.activo || t.fechaCese ? (t.motivoCese || '01') : '';
      const lineaPer = `${tDoc}|${t.numeroDocumento}|604|1|${t.activo && !t.fechaCese ? '1' : '2'}|${fIngreso}|${fCese}|${motivoFin}||\r\n`;
      perContent += lineaPer;

      // Estructura 17: Establecimientos donde labora (.est)
      estContent += `${tDoc}|${t.numeroDocumento}|${ruc}|0000|\r\n`;

      if (t.activo && !t.fechaCese) {
        altasContent += `${tDoc}|${t.numeroDocumento}|${t.apellidos}|${t.nombres}|${fIngreso}|${codRegimen}|${codContrato}|${sueldoStr}|ALTA|\r\n`;
      } else {
        bajasContent += `${tDoc}|${t.numeroDocumento}|${t.apellidos}|${t.nombres}|${fIngreso}|${fCese}|${motivoFin}|BAJA|\r\n`;
      }

      if (t.version > 1) {
        modContent += `${tDoc}|${t.numeroDocumento}|${t.apellidos}|${t.nombres}|V${t.version}|${sueldoStr}|${t.sistemaPensiones}|${t.bancoSueldo || ''}|${enmascararCuentaBancaria(t.cuentaBancoSueldo)}|MODIFICACION|\r\n`;
      }
    }

    const nombreIde = `RP_${ruc}.ide`;
    const nombreTra = `RP_${ruc}.tra`;
    const nombrePer = `RP_${ruc}.per`;
    const nombreEst = `RP_${ruc}.est`;

    const zip = new AdmZip();
    zip.addFile(nombreIde, Buffer.from(ideContent, 'latin1'));
    zip.addFile(nombreTra, Buffer.from(traContent, 'latin1'));
    zip.addFile(nombrePer, Buffer.from(perContent, 'latin1'));
    zip.addFile(nombreEst, Buffer.from(estContent, 'latin1'));

    const movimientosEmpresa = !pruebaAislada ? (await db.query(`SELECT id,tipo_movimiento AS "tipoMovimiento",
      fecha_efectiva::text AS "fechaEfectiva", detalle_cambio AS motivo, linea_estructura_txt AS "lineaExportacion"
      FROM tregistro_movimientos WHERE empresa_id=$1 ORDER BY fecha_efectiva DESC,created_at DESC`,[empresaId])).rows :
      TREGISTRO_MOVIMIENTOS_MEMORIA.filter(m => m.empresaId === empresaId).map(m => ({
      ...m,
      motivo: m.detalleCambio,
      lineaExportacion: m.lineaEstructuraTxt
    }));

    const validacionObj = {
      valido: totalErrores === 0,
      esValido: totalErrores === 0,
      totalErrores,
      totalAdvertencias,
      observaciones,
      supuestosNormativos: [
        'Anexo 3 R.M. N° 121-2011-TR — Estructuras oficiales de carga masiva al T-Registro: .ide (Identificación), .tra (Datos del trabajador), .per (Períodos laborales) y .est (Establecimientos).',
        'El archivo ZIP RP_{RUC}.zip generado debe ser validado previamente por el contador con el aplicativo PVS T-Registro oficial de SUNAT antes de su carga en SUNAT Operaciones en Línea (SOL).'
      ]
    };

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      accion: 'EXPORTAR_TREGISTRO',
      tabla: 'tregistro_movimientos',
      registroId: `treg-exp-${ruc}`,
      valoresNuevos: {
        ruc,
        totalTrabajadores: trabajadores.length,
        documentosEnmascarados: trabajadores.map(t => enmascararDni(t.numeroDocumento))
      }
    });

    const zipBase64 = zip.toBuffer().toString('base64');
    const zipNombre = `RP_${ruc}.zip`;

    return {
      estado: totalErrores === 0 ? 'VALIDADO_CONFORME' : 'OBSERVADO',
      versionLayout: 'T-Registro Carga Masiva (Anexo 3 R.M. N° 121-2011-TR)',
      ruc,
      razonSocial,
      validacionPrevia: validacionObj,
      validacion: validacionObj,
      auditoria,
      nombreArchivoZip: zipNombre,
      zipBase64,
      archivos: {
        ide: ideContent,
        tra: traContent,
        per: perContent,
        est: estContent,
        // Compatibilidad con vistas internas y tests existentes
        altas: altasContent,
        bajas: bajasContent,
        modificaciones: modContent
      },
      archivosDetalle: {
        ide: { nombre: nombreIde, tipoArchivo: 'ESTRUCTURA_OFICIAL_SUNAT', descripcion: 'Estructura 04 SUNAT: Datos de Identificación (.ide)', contenido: ideContent, totalLineas: ideContent.split('\r\n').filter(Boolean).length },
        tra: { nombre: nombreTra, tipoArchivo: 'ESTRUCTURA_OFICIAL_SUNAT', descripcion: 'Estructura 05 SUNAT: Datos Laborales del Trabajador (.tra)', contenido: traContent, totalLineas: traContent.split('\r\n').filter(Boolean).length },
        per: { nombre: nombrePer, tipoArchivo: 'ESTRUCTURA_OFICIAL_SUNAT', descripcion: 'Estructura 11 SUNAT: Períodos Laborales Altas/Bajas (.per)', contenido: perContent, totalLineas: perContent.split('\r\n').filter(Boolean).length },
        est: { nombre: nombreEst, tipoArchivo: 'ESTRUCTURA_OFICIAL_SUNAT', descripcion: 'Estructura 17 SUNAT: Establecimientos donde labora (.est)', contenido: estContent, totalLineas: estContent.split('\r\n').filter(Boolean).length }
      },
      advertenciaPvs: 'IMPORTANTE: Valide el paquete RP_{RUC}.zip con el PVS T-Registro de SUNAT antes de cargarlo en SOL.',
      movimientosRegistrados: movimientosEmpresa,
      movimientos: movimientosEmpresa
    };
  }
};



async function comprobarDevengoSol(empresaId:string, mes:string, cliente?:PoolClient) {
  const consulta=`SELECT 1 FROM asientos a JOIN periodos p ON a.periodo_id=p.id AND p.empresa_id=a.empresa_id
    JOIN subdiarios s ON s.empresa_id=a.empresa_id AND s.id=a.subdiario_id
    WHERE a.empresa_id=$1 AND a.estado='CONTABILIZADO' AND s.codigo='07'
    AND p.anio=$2 AND p.mes=$3 AND (a.origen='PLANILLA' OR a.glosa ILIKE '%PLAME%') LIMIT 1`;
  const valores=[empresaId,Number(mes.slice(0,4)),Number(mes.slice(5,7))];
  const existe=cliente?await cliente.query(consulta,valores):await db.query(consulta,valores);
  if(existe.rowCount)throw Error('PLANILLA_YA_CONTABILIZADA: Revise el asiento existente del subdiario 07 antes de recalcular o contabilizar este mes.');
}
