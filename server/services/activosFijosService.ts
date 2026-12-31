import type { PoolClient } from 'pg';
import { bloquearPeriodoInventario, finMes } from './periodoInventario';
import { db, contexto } from '../config/database';
import { Money } from '../utils/decimal';
import { ASIENTOS_MEMORIA, asientoService } from './asientoService';
import { CUENTAS_ACTIVO_CATEGORIA, type DatosFichaActivo } from '../../shared/activosFijos';
import { auditoriaRepository } from '../repositories/auditoriaRepository';

export interface ActivoFijoModel {
  id: string;
  empresaId: string;
  codigoActivo: string;
  marca?: string;
  modelo?: string;
  seriePlaca?: string;
  descripcion: string;
  categoria: 'EDIFICIOS' | 'VEHICULOS' | 'MAQUINARIA' | 'EQUIPOS_COMPUTO' | 'MUEBLES_ENSERES' | 'OTROS';
  fechaAdquisicion: string;
  fechaInicioUso: string;
  moneda: 'PEN' | 'USD';
  valorAdquisicion: number;
  tipoCambio?: number;
  valorAdquisicionSoles: number;
  vidaUtilMesesFinanciera: number; // NIC 16
  tasaDepreciacionTributariaAnual: number; // LIR Art. 22
  cuentaActivoPCGE: string; // Ej: 33211, 33411, 33511, 33611
  cuentaDepreciacionPCGE: string;
  centroCosto: string; // Ej: CC-ADMINISTRACION, CC-OPERACIONES
  depreciacionAcumuladaFinanciera: number;
  depreciacionAcumuladaTributaria: number;
  valorNetoEnLibrosFinanciero: number;
  valorNetoEnLibrosTributario: number;
  estado: 'ACTIVO' | 'DEPRECIADO_TOTAL' | 'BAJA';
  createdAt: string;
  updatedAt: string;
  version?: number;
  depreciable?: boolean;
  fechaCorteDepreciacionInicial?: string | null;
  depreciacionInicialFinanciera?: number;
  depreciacionInicialTributaria?: number;
  tieneDepreciaciones?: boolean;
}

export interface CalculoDepreciacionPeriodo {
  activoId: string;
  codigoActivo: string;
  descripcion: string;
  periodo: string;
  depreciacionMensualFinanciera: number;
  depreciacionMensualTributaria: number;
  diferenciaTemporariaMes: number; // Financiera - Tributaria
  irDiferidoMes: number; // 29.5% de diferencia temporaria (NIC 12)
  tipoEfecto: 'ACTIVO_IR_DIFERIDO' | 'PASIVO_IR_DIFERIDO' | 'SIN_DIFERENCIA';
}

export const ACTIVOS_FIJOS_MEMORIA: ActivoFijoModel[] = [];

const cuentasPorCategoria = CUENTAS_ACTIVO_CATEGORIA;

function prepararFicha(input: DatosFichaActivo) {
  const moneda = input.moneda || 'PEN';
  if (!cuentasPorCategoria[input.categoria]) throw new Error('Seleccione una categoría válida.');
  if (!Number.isFinite(input.valorAdquisicion) || input.valorAdquisicion <= 0) throw new Error('Indique un costo de adquisición positivo.');
  if (moneda === 'USD' && (!Number.isFinite(input.tipoCambio) || !input.tipoCambio || input.tipoCambio <= 0)) throw new Error('Indique el tipo de cambio de adquisición.');
  const tc = moneda === 'USD' ? input.tipoCambio! : 1;
  if (input.fechaInicioUso < input.fechaAdquisicion) throw new Error('El inicio de uso no puede preceder a la adquisición.');
  const valorSoles = Money.toNumber(Money.mul(input.valorAdquisicion, tc));
  const maxima = activosFijosService.obtenerTasaTributariaOficial(input.categoria);
  const tasaTrib = input.depreciable === false ? 0 : input.tasaDepreciacionTributariaAnual ?? maxima;
  if (!Number.isFinite(tasaTrib) || tasaTrib < 0 || tasaTrib > maxima) throw new Error(`La tasa anual debe estar entre 0 y ${maxima}%.`);
  const vidaUtilFinanciera = input.vidaUtilMesesFinanciera ?? Math.round(1200 / maxima);
  if (!Number.isInteger(vidaUtilFinanciera) || vidaUtilFinanciera < 1 || vidaUtilFinanciera > 1200) throw new Error('La vida útil debe estar entre 1 y 1200 meses.');
  const cuentaActivo = input.cuentaActivoPCGE || cuentasPorCategoria[input.categoria].activo;
  const cuentaDeprec = input.cuentaDepreciacionPCGE || cuentasPorCategoria[input.categoria].acumulada;
  if (!/^33\d{0,18}$/.test(cuentaActivo) || !/^39\d{0,18}$/.test(cuentaDeprec)) throw new Error('Revise las cuentas de activo fijo y depreciación.');
  const inicialFin = input.depreciacionInicialFinanciera ?? 0;
  const inicialTrib = input.depreciacionInicialTributaria ?? 0;
  if ([inicialFin, inicialTrib].some(v => !Number.isFinite(v) || v < 0 || v > valorSoles)) throw new Error('La depreciación inicial debe estar entre cero y el costo del activo.');
  const corte = input.fechaCorteDepreciacionInicial || null;
  if ((inicialFin || inicialTrib) && !corte) throw new Error('Indique el corte de la depreciación inicial.');
  if (corte && (corte !== finMes(corte.slice(0, 7)) || corte < input.fechaAdquisicion)) throw new Error('El corte debe ser un fin de mes posterior a la adquisición.');
  return { moneda, tc, valorSoles, tasaTrib, vidaUtilFinanciera, cuentaActivo, cuentaDeprec, inicialFin, inicialTrib, corte };
}

async function validarCuentasFicha(empresaId: string, activo: string, depreciacion: string, client?: PoolClient, requiereDepreciacion = true) {
  if (!db.isPostgresConnected()) return;
  const consultar = client ? client.query.bind(client) : db.query.bind(db);
  const codigos = requiereDepreciacion ? [activo, depreciacion] : [activo];
  const { rows } = await consultar(`SELECT codigo FROM plan_cuentas WHERE empresa_id=$1 AND codigo=ANY($2::text[])
    AND is_active AND permite_movimiento AND NOT COALESCE(es_inactiva,false)`, [empresaId, codigos]);
  for (const codigo of codigos) if (!rows.some(r => r.codigo === codigo)) {
    throw new Error(`La cuenta ${codigo} debe estar activa y permitir movimientos en esta empresa.`);
  }
}

class CuentaDepreciacionPendiente extends Error {}

async function prepararLineasDepreciacion(
  empresaId: string, activos: ActivoFijoModel[], detalles: CalculoDepreciacionPeriodo[], total: number, client?: PoolClient
) {
  const consultar = (sql: string, params: [string, string[]]) => client
    ? client.query<{ codigo: string }>(sql,params)
    : db.query<{ codigo: string }>(sql,params);
  const porId = new Map(activos.map(a => [a.id,a]));
  const cuentas = ['68141','9411','941','7911','791', ...activos.flatMap(a => {
    const plan = cuentasPorCategoria[a.categoria];
    return [plan.gasto, plan.acumulada, a.cuentaDepreciacionPCGE];
  })];
  const { rows } = await consultar(`SELECT codigo FROM plan_cuentas
    WHERE empresa_id=$1 AND codigo=ANY($2::text[]) AND is_active AND permite_movimiento AND NOT COALESCE(es_inactiva,false)`, [empresaId,cuentas]);
  const imputables = new Set(rows.map(c => c.codigo));
  const resolver = (...opciones: string[]) => {
    const codigo = opciones.find(c => imputables.has(c));
    if (!codigo) throw new CuentaDepreciacionPendiente(`Configure una cuenta activa e imputable para depreciación (${opciones.join(' o ')}).`);
    return codigo;
  };
  const debe = new Map<string,number>();
  const haber = new Map<string,number>();
  for (const d of detalles) {
    if (!d.depreciacionMensualFinanciera) continue;
    const activo = porId.get(d.activoId)!;
    const plan = cuentasPorCategoria[activo.categoria];
    const gasto = resolver(plan.gasto,'68141');
    const acumulada = activo.cuentaDepreciacionPCGE === plan.anterior
      ? resolver(activo.cuentaDepreciacionPCGE,plan.acumulada)
      : resolver(activo.cuentaDepreciacionPCGE);
    debe.set(gasto,Money.toNumber(Money.add(debe.get(gasto) || 0,d.depreciacionMensualFinanciera)));
    haber.set(acumulada,Money.toNumber(Money.add(haber.get(acumulada) || 0,d.depreciacionMensualFinanciera)));
  }
  return [...Array.from(debe, ([codigoCuenta,debe]) => ({codigoCuenta,debe,haber:0})),
    ...Array.from(haber, ([codigoCuenta,haber]) => ({codigoCuenta,debe:0,haber})),
    { codigoCuenta:resolver('9411','941'),debe:total,haber:0 }, { codigoCuenta:resolver('791','7911'),debe:0,haber:total }];
}

export const activosFijosService = {
  /**
   * Tasas oficiales máximas de depreciación anual tributaria según LIR Art. 22
   */
  obtenerTasaTributariaOficial(categoria: ActivoFijoModel['categoria']): number {
    switch (categoria) {
      case 'EDIFICIOS': return 5.0; // 5% anual lineal
      case 'VEHICULOS': return 20.0; // 20% anual
      case 'EQUIPOS_COMPUTO': return 25.0; // 25% anual
      case 'MAQUINARIA': return 10.0; // 10% anual
      case 'MUEBLES_ENSERES': return 10.0; // 10% anual
      case 'OTROS': return 10.0;
    }
  },

  /**
   * Registra un nuevo activo fijo con cálculo automático de cuentas PCGE y tasas LIR
   */
  async registrarActivo(empresaId: string, input: DatosFichaActivo): Promise<ActivoFijoModel> {
    const rawId = `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const { moneda, tc, valorSoles, tasaTrib, vidaUtilFinanciera, cuentaActivo, cuentaDeprec, inicialFin, inicialTrib, corte } = prepararFicha(input);
    await validarCuentasFicha(empresaId, cuentaActivo, cuentaDeprec, undefined, input.depreciable !== false || inicialFin > 0 || inicialTrib > 0);

    let finalId = rawId;
    if (db.isPostgresConnected()) {
      const res = await db.query(`INSERT INTO activos_fijos (
        empresa_id, codigo_activo, descripcion, categoria, fecha_adquisicion, fecha_inicio_uso,
        moneda, valor_adquisicion, tipo_cambio, valor_adquisicion_soles, vida_util_meses_financiera,
        tasa_depreciacion_tributaria_anual, cuenta_activo_pcge, cuenta_depreciacion_pcge, centro_costo,
        valor_neto_en_libros_financiero, valor_neto_en_libros_tributario, marca, modelo, serie_placa,
        depreciacion_acumulada_financiera,depreciacion_acumulada_tributaria,depreciable,fecha_corte_depreciacion_inicial
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$10::numeric-$19::numeric,$10::numeric-$20::numeric,$16,$17,$18,$19,$20,$21,$22) RETURNING id`, [
        empresaId,input.codigoActivo,input.descripcion,input.categoria,input.fechaAdquisicion,input.fechaInicioUso,
        moneda,input.valorAdquisicion,tc,valorSoles,vidaUtilFinanciera,tasaTrib,cuentaActivo,cuentaDeprec,
        input.centroCosto || 'CC-ADMINISTRACION',input.marca,input.modelo,input.seriePlaca,
        inicialFin,inicialTrib,input.depreciable !== false,corte
      ]);
      finalId = res.rows[0].id;
    }

    const nuevoActivo: ActivoFijoModel = {
      id: finalId,
      empresaId,
      codigoActivo: input.codigoActivo,
      marca: input.marca,
      modelo: input.modelo,
      seriePlaca: input.seriePlaca,
      descripcion: input.descripcion,
      categoria: input.categoria,
      fechaAdquisicion: input.fechaAdquisicion,
      fechaInicioUso: input.fechaInicioUso,
      moneda,
      valorAdquisicion: input.valorAdquisicion,
      tipoCambio: tc,
      valorAdquisicionSoles: valorSoles,
      vidaUtilMesesFinanciera: vidaUtilFinanciera,
      tasaDepreciacionTributariaAnual: tasaTrib,
      cuentaActivoPCGE: cuentaActivo,
      cuentaDepreciacionPCGE: cuentaDeprec,
      centroCosto: input.centroCosto || 'CC-ADMINISTRACION',
      depreciacionAcumuladaFinanciera: inicialFin,
      depreciacionAcumuladaTributaria: inicialTrib,
      valorNetoEnLibrosFinanciero: Money.toNumber(Money.sub(valorSoles,inicialFin)),
      valorNetoEnLibrosTributario: Money.toNumber(Money.sub(valorSoles,inicialTrib)),
      depreciacionInicialFinanciera: inicialFin, depreciacionInicialTributaria: inicialTrib,
      fechaCorteDepreciacionInicial: corte, depreciable: input.depreciable !== false, version: 1, tieneDepreciaciones: false,
      estado: 'ACTIVO',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (!db.isPostgresConnected()) ACTIVOS_FIJOS_MEMORIA.push(nuevoActivo);
    return nuevoActivo;
  },

  /**
   * Lista los activos fijos de la empresa
   */
  async listarActivos(empresaId: string, client?: PoolClient): Promise<ActivoFijoModel[]> {
    if (db.isPostgresConnected()) {
      const consultar = (sql: string, params: string[]) => client ? client.query(sql,params) : db.query(sql,params);
      const res = await consultar(`SELECT f.*,
        f.depreciacion_acumulada_financiera - COALESCE(d.revertido_fin,0) AS depreciacion_acumulada_financiera,
        f.depreciacion_acumulada_tributaria - COALESCE(d.revertido_trib,0) AS depreciacion_acumulada_tributaria,
        f.depreciacion_acumulada_financiera-COALESCE(d.total_fin,0) inicial_fin,
        f.depreciacion_acumulada_tributaria-COALESCE(d.total_trib,0) inicial_trib,
        COALESCE(d.registros,0)>0 tiene_depreciaciones
        FROM activos_fijos f LEFT JOIN LATERAL (
          SELECT SUM(x.importe_financiero) FILTER(WHERE a.estado='ANULADO') AS revertido_fin,
            SUM(x.importe_tributario) FILTER(WHERE a.estado='ANULADO') AS revertido_trib,
            SUM(x.importe_financiero) total_fin,SUM(x.importe_tributario) total_trib,count(*) registros
          FROM depreciaciones_activos x JOIN asientos a ON a.id=x.asiento_id AND a.empresa_id=x.empresa_id
          WHERE x.empresa_id=f.empresa_id AND x.activo_id=f.id
        ) d ON true WHERE f.empresa_id=$1 ORDER BY f.codigo_activo`, [empresaId]);
      return res.rows.map(r => ({
            id: String(r.id),
            empresaId: String(r.empresa_id),
            codigoActivo: String(r.codigo_activo),
            marca: r.marca, modelo: r.modelo, seriePlaca: r.serie_placa,
            descripcion: String(r.descripcion),
            categoria: r.categoria,
            fechaAdquisicion: r.fecha_adquisicion instanceof Date ? r.fecha_adquisicion.toISOString().slice(0, 10) : String(r.fecha_adquisicion).slice(0, 10),
            fechaInicioUso: r.fecha_inicio_uso instanceof Date ? r.fecha_inicio_uso.toISOString().slice(0, 10) : String(r.fecha_inicio_uso).slice(0, 10),
            moneda: r.moneda,
            valorAdquisicion: Number(r.valor_adquisicion),
            tipoCambio: Number(r.tipo_cambio),
            valorAdquisicionSoles: Number(r.valor_adquisicion_soles),
            vidaUtilMesesFinanciera: Number(r.vida_util_meses_financiera),
            tasaDepreciacionTributariaAnual: Number(r.tasa_depreciacion_tributaria_anual),
            cuentaActivoPCGE: String(r.cuenta_activo_pcge),
            cuentaDepreciacionPCGE: String(r.cuenta_depreciacion_pcge),
            centroCosto: String(r.centro_costo),
            depreciacionAcumuladaFinanciera: Number(r.depreciacion_acumulada_financiera),
            depreciacionAcumuladaTributaria: Number(r.depreciacion_acumulada_tributaria),
            valorNetoEnLibrosFinanciero: Money.toNumber(Money.sub(r.valor_adquisicion_soles, r.depreciacion_acumulada_financiera)),
            valorNetoEnLibrosTributario: Money.toNumber(Money.sub(r.valor_adquisicion_soles, r.depreciacion_acumulada_tributaria)),
            estado: r.estado,
            version: Number(r.version), depreciable: r.depreciable,
            fechaCorteDepreciacionInicial: r.fecha_corte_depreciacion_inicial
              ? (r.fecha_corte_depreciacion_inicial instanceof Date ? r.fecha_corte_depreciacion_inicial.toISOString() : String(r.fecha_corte_depreciacion_inicial)).slice(0,10) : null,
            depreciacionInicialFinanciera: Number(r.inicial_fin), depreciacionInicialTributaria: Number(r.inicial_trib),
            tieneDepreciaciones: r.tiene_depreciaciones,
            createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
            updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString()
          }));
    }
    return ACTIVOS_FIJOS_MEMORIA.filter(a => a.empresaId === empresaId);
  },

  async actualizarActivo(empresaId: string, id: string, input: DatosFichaActivo, version: number, actor: string): Promise<ActivoFijoModel> {
    if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
    if (!actor) throw new Error('USUARIO_REQUERIDO');
    const d = prepararFicha(input);
    return db.withTenantAndEmpresa(actor,empresaId,async client => {
      const anterior = (await client.query('SELECT * FROM activos_fijos WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresaId,id])).rows[0];
      if (!anterior) throw new Error('El activo no pertenece a esta empresa o ya no existe.');
      if (Number(anterior.version) !== version) throw new Error('VERSION_DESACTUALIZADA: Recargue la ficha antes de guardar.');
      const vigente = (await this.listarActivos(empresaId,client)).find(a => a.id === id)!;
      if (vigente.tieneDepreciaciones) {
        const protegidos = [
          [input.fechaAdquisicion,vigente.fechaAdquisicion], [input.fechaInicioUso,vigente.fechaInicioUso],
          [d.moneda,vigente.moneda], [input.valorAdquisicion,vigente.valorAdquisicion], [d.tc,vigente.tipoCambio],
          [d.cuentaActivo,vigente.cuentaActivoPCGE], [d.cuentaDeprec,vigente.cuentaDepreciacionPCGE],
          [d.inicialFin,vigente.depreciacionInicialFinanciera], [d.inicialTrib,vigente.depreciacionInicialTributaria],
          [d.corte,vigente.fechaCorteDepreciacionInicial],
        ];
        if (protegidos.some(([nuevo,actual]) => nuevo !== actual)) throw new Error('La ficha tiene depreciaciones registradas. Se conservan costo, cuentas, fechas e importes iniciales; puede ajustar los demás detalles.');
      }
      await validarCuentasFicha(empresaId,d.cuentaActivo,d.cuentaDeprec,client,input.depreciable !== false || d.inicialFin > 0 || d.inicialTrib > 0);
      const fin = vigente.tieneDepreciaciones ? Number(anterior.depreciacion_acumulada_financiera) : d.inicialFin;
      const trib = vigente.tieneDepreciaciones ? Number(anterior.depreciacion_acumulada_tributaria) : d.inicialTrib;
      await client.query(`UPDATE activos_fijos SET codigo_activo=$3,descripcion=$4,categoria=$5,
        fecha_adquisicion=$6,fecha_inicio_uso=$7,moneda=$8,valor_adquisicion=$9,tipo_cambio=$10,
        valor_adquisicion_soles=$11,vida_util_meses_financiera=$12,tasa_depreciacion_tributaria_anual=$13,
        cuenta_activo_pcge=$14,cuenta_depreciacion_pcge=$15,centro_costo=$16,marca=$17,modelo=$18,serie_placa=$19,
        depreciable=$20,fecha_corte_depreciacion_inicial=$21,depreciacion_acumulada_financiera=$22,
        depreciacion_acumulada_tributaria=$23,valor_neto_en_libros_financiero=$11::numeric-$22::numeric,
        valor_neto_en_libros_tributario=$11::numeric-$23::numeric,version=version+1,updated_at=CURRENT_TIMESTAMP
        WHERE empresa_id=$1 AND id=$2`, [empresaId,id,input.codigoActivo,input.descripcion,input.categoria,
        input.fechaAdquisicion,input.fechaInicioUso,d.moneda,input.valorAdquisicion,d.tc,d.valorSoles,
        d.vidaUtilFinanciera,d.tasaTrib,d.cuentaActivo,d.cuentaDeprec,input.centroCosto || 'CC-ADMINISTRACION',
        input.marca || null,input.modelo || null,input.seriePlaca || null,input.depreciable !== false,d.corte,fin,trib]);
      await auditoriaRepository.registrar({empresaId,usuarioId:actor,tabla:'activos_fijos',registroId:id,
        accion:'CONFIGURAR_ACTIVO',valoresAnteriores:anterior,valoresNuevos:input},client);
      return (await this.listarActivos(empresaId,client)).find(a => a.id === id)!;
    });
  },

  /**
   * Calcula la depreciación de un período mensual para todos los activos de la empresa
   */
  async calcularDepreciacionPeriodo(empresaId: string, periodo: string, client?: PoolClient): Promise<{
    asientoNumero?: string;
    periodo: string;
    errorContabilizacion?: string;
    totalActivosDepreciados: number;
    totalDepreciacionFinanciera: number;
    totalDepreciacionTributaria: number;
    diferenciaTemporariaTotal: number;
    totalIrDiferido: number;
    detalles: CalculoDepreciacionPeriodo[];
  }> {
    finMes(periodo);
    const consultar = (sql: string, params: string[]) => client ? client.query(sql,params) : db.query(sql,params);
    const todosActivos = await this.listarActivos(empresaId, client);
    const registrados = db.isPostgresConnected()
      ? (await consultar(`SELECT d.activo_id, d.importe_financiero, d.importe_tributario, a.numero
          FROM depreciaciones_activos d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id
          WHERE d.empresa_id=$1 AND d.periodo=$2 AND a.estado='CONTABILIZADO'`, [empresaId,periodo])).rows : [];
    const porActivo = new Map(registrados.map(r => [r.activo_id, r]));
    const activos = todosActivos.filter(a => porActivo.has(a.id) ||
      (!registrados.length && a.estado !== 'BAJA' && a.depreciable !== false && a.fechaInicioUso.slice(0,7) <= periodo
        && (!a.fechaCorteDepreciacionInicial || a.fechaCorteDepreciacionInicial.slice(0,7) < periodo)));
    const detalles: CalculoDepreciacionPeriodo[] = [];

    let totalFin = Money.create(0);
    let totalTrib = Money.create(0);
    let totalDif = Money.create(0);
    let totalIrDif = Money.create(0);

    for (const act of activos) {
      const registrado = porActivo.get(act.id);
      const base = Money.create(act.valorAdquisicionSoles);
      const cuotaFin = Money.round(base.div(act.vidaUtilMesesFinanciera));
      const cuotaTrib = Money.round(base.times(act.tasaDepreciacionTributariaAnual).div(1200));
      const mesesUso = (Number(periodo.slice(0,4)) - Number(act.fechaInicioUso.slice(0,4))) * 12 +
        Number(periodo.slice(5)) - Number(act.fechaInicioUso.slice(5,7)) + 1;
      const cuotaLimitada = (cuota: ReturnType<typeof Money.create>, acumulado: number, meses: number) => {
        const restante = Math.max(0, Money.sub(base,acumulado).toNumber());
        // Absorbe únicamente la diferencia de redondeo de las cuotas anteriores.
        if (mesesUso >= meses && Money.sub(restante,cuota).lte(meses / 200)) return restante;
        return Math.min(restante,cuota.toNumber());
      };
      const vidaTributaria = act.tasaDepreciacionTributariaAnual > 0 ? Math.ceil(1200 / act.tasaDepreciacionTributariaAnual) : Infinity;
      const depFinMes = registrado ? Number(registrado.importe_financiero) : cuotaLimitada(cuotaFin, act.depreciacionAcumuladaFinanciera, act.vidaUtilMesesFinanciera);
      const depTribMes = registrado ? Number(registrado.importe_tributario) : cuotaLimitada(cuotaTrib, act.depreciacionAcumuladaTributaria, vidaTributaria);
      if (!depFinMes && !depTribMes) continue;

      const difMes = Money.toNumber(Money.sub(depFinMes, depTribMes));
      const irDif = Money.toNumber(Money.mul(Math.abs(difMes), 0.295)); // 29.5% NIC 12

      let tipoEfecto: CalculoDepreciacionPeriodo['tipoEfecto'] = 'SIN_DIFERENCIA';
      if (difMes > 0) {
        // Gasto contable > Gasto tributario -> Adición tributaria temporal -> Activo por IR Diferido (Cta 371)
        tipoEfecto = 'ACTIVO_IR_DIFERIDO';
      } else if (difMes < 0) {
        // Gasto tributario > Gasto contable -> Deducción temporal -> Pasivo por IR Diferido (Cta 491)
        tipoEfecto = 'PASIVO_IR_DIFERIDO';
      }

      totalFin = Money.add(totalFin, depFinMes);
      totalTrib = Money.add(totalTrib, depTribMes);
      totalDif = Money.add(totalDif, difMes);
      totalIrDif = Money.add(totalIrDif, irDif);

      detalles.push({
        activoId: act.id,
        codigoActivo: act.codigoActivo,
        descripcion: act.descripcion,
        periodo,
        depreciacionMensualFinanciera: depFinMes,
        depreciacionMensualTributaria: depTribMes,
        diferenciaTemporariaMes: difMes,
        irDiferidoMes: irDif,
        tipoEfecto
      });
    }

    let errorContabilizacion: string | undefined;
    if (!client && db.isPostgresConnected() && !registrados.length && totalFin.gt(0)) {
      try {
        await prepararLineasDepreciacion(empresaId,activos,detalles,totalFin.toNumber());
      } catch (error) {
        if (!(error instanceof CuentaDepreciacionPendiente)) throw error;
        errorContabilizacion = error.message;
      }
    }
    return {
      periodo,
      asientoNumero: registrados[0]?.numero,
      errorContabilizacion,
      totalActivosDepreciados: detalles.length,
      totalDepreciacionFinanciera: Money.toNumber(totalFin),
      totalDepreciacionTributaria: Money.toNumber(totalTrib),
      diferenciaTemporariaTotal: Money.toNumber(totalDif),
      totalIrDiferido: Money.toNumber(totalIrDif),
      detalles
    };
  },

  /**
   * Genera y registra automáticamente el asiento contable de depreciación en el Libro Diario
   */
  async generarAsientoDepreciacion(empresaId: string, periodo: string, userId: string = 'usr-sistema'): Promise<{
    asientoId: string;
    numeroAsiento: string;
    totalDepreciado: number;
    mensaje: string;
  }> {
    if (db.isPostgresConnected()) {
      const actor = contexto.getStore()?.userId || userId;
      return db.withTenantAndEmpresa(actor, empresaId, async client => {
        const periodoId = await bloquearPeriodoInventario(client, empresaId, periodo);
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`depreciacion:${empresaId}`]);
        const posterior = await client.query(`SELECT 1 FROM depreciaciones_activos d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id
          WHERE d.empresa_id=$1 AND d.periodo>$2 AND a.estado='CONTABILIZADO' LIMIT 1`, [empresaId,periodo]);
        if (posterior.rowCount) throw new Error('Ya existe una depreciación posterior. Revise el orden de los períodos.');
        const previo = await client.query(`SELECT numero FROM asientos WHERE empresa_id=$1 AND periodo_id=$2 AND estado='CONTABILIZADO'
          AND (origen_id='DEPRECIACION_ACTIVOS' OR glosa LIKE 'Depreciación mensual de activos fijos del período%')`, [empresaId,periodoId]);
        if (previo.rowCount) throw new Error(`El período ya está contabilizado en el asiento ${previo.rows[0].numero}.`);
        const calculo = await this.calcularDepreciacionPeriodo(empresaId, periodo, client);
        const total = calculo.totalDepreciacionFinanciera;
        if (total <= 0) throw new Error('No hay importe financiero para contabilizar en este período.');
        const activos = await this.listarActivos(empresaId, client);
        const lineas = await prepararLineasDepreciacion(empresaId,activos,calculo.detalles,total,client);
        const asiento = await asientoService.crearAsiento(empresaId, {
          periodoId, subdiario:'08', fecha:finMes(periodo), glosa:`Depreciación mensual de activos fijos ${periodo}`,
          origen:'AJUSTE', origenId:'DEPRECIACION_ACTIVOS', prohibirAutoCreacionCuentas:true, lineas
        }, actor, client);
        for (const d of calculo.detalles) {
          await client.query(`INSERT INTO depreciaciones_activos(empresa_id,activo_id,asiento_id,periodo,importe_financiero,importe_tributario)
            VALUES ($1,$2,$3,$4,$5,$6)`,[empresaId,d.activoId,asiento.id,periodo,d.depreciacionMensualFinanciera,d.depreciacionMensualTributaria]);
          await client.query(`UPDATE activos_fijos SET depreciacion_acumulada_financiera=depreciacion_acumulada_financiera+$3,
            depreciacion_acumulada_tributaria=depreciacion_acumulada_tributaria+$4,
            valor_neto_en_libros_financiero=valor_adquisicion_soles-depreciacion_acumulada_financiera-$3,
            valor_neto_en_libros_tributario=valor_adquisicion_soles-depreciacion_acumulada_tributaria-$4,version=version+1,updated_at=CURRENT_TIMESTAMP
            WHERE empresa_id=$1 AND id=$2`,[empresaId,d.activoId,d.depreciacionMensualFinanciera,d.depreciacionMensualTributaria]);
        }
        return { asientoId:asiento.id, numeroAsiento:asiento.numero, totalDepreciado:total, mensaje:`Asiento ${asiento.numero} contabilizado.` };
      });
    }
    const calculo = await this.calcularDepreciacionPeriodo(empresaId, periodo);

    if (calculo.totalActivosDepreciados === 0) {
      throw new Error(`No hay activos fijos activos registrados para el período ${periodo}.`);
    }

    const fechaAsiento = `${periodo}-28`;
    const numAsiento = `08${periodo.replace('-', '').slice(2)}0091`;

    // Asiento contable de depreciación (Subdiario 08 / 05)
    // Cargo: 68141 Depreciación de edificaciones y equipos
    // Abono: 3913 Depreciación acumulada
    // Destino: Cargo 9411 vs Abono 7911
    const totalMonto = calculo.totalDepreciacionFinanciera;

    const lineas = [
      {
        linea: 1,
        codigoCuenta: '68141',
        denominacionCuenta: 'Depreciación de Propiedades, Planta y Equipo - Financiera',
        debe: totalMonto,
        haber: 0,
        glosa: `Depreciación correspondiente al período ${periodo}`
      },
      {
        linea: 2,
        codigoCuenta: '39131',
        denominacionCuenta: 'Depreciación acumulada de activos fijos',
        debe: 0,
        haber: totalMonto,
        glosa: `Provisión depreciación acumulada ${periodo}`
      },
      {
        linea: 3,
        codigoCuenta: '9411',
        denominacionCuenta: 'Gastos de Administración - Depreciación',
        debe: totalMonto,
        haber: 0,
        glosa: `Asiento de destino gastos administrativos`
      },
      {
        linea: 4,
        codigoCuenta: '7911',
        denominacionCuenta: 'Cargas imputables a cuentas de costos y gastos',
        debe: 0,
        haber: totalMonto,
        glosa: `Asiento de imputación de costos y gastos`
      }
    ];

    const asientoId = `asiento-deprec-${empresaId}-${periodo}`;
    const numAsientoFinal = numAsiento;

    const asiento = {
      id: asientoId,
      empresaId,
      subdiarioId: '08',
      subdiario: '08',
      numeroAsiento: numAsientoFinal,
      periodoId: periodo,
      periodo,
      fecha: fechaAsiento,
      moneda: 'PEN',
      tipoCambio: 3.75,
      tipoOperacion: 'AJUSTE',
      glosa: `Depreciación mensual de activos fijos del período ${periodo}`,
      detalles: lineas,
      totalDebe: Money.toNumber(Money.add(totalMonto, totalMonto)),
      totalHaber: Money.toNumber(Money.add(totalMonto, totalMonto)),
      cuadrado: true,
      estado: 'CONTABILIZADO',
      origenAutomatico: true
    };

    ASIENTOS_MEMORIA.unshift(asiento);

    // Actualizar acumulados de los activos
    const activosActualizar = await this.listarActivos(empresaId);
    for (const act of activosActualizar.filter(a => a.estado === 'ACTIVO')) {
      const depFinMes = Money.toNumber(Money.div(act.valorAdquisicionSoles, act.vidaUtilMesesFinanciera));
      const depTribAnual = Money.mul(act.valorAdquisicionSoles, act.tasaDepreciacionTributariaAnual / 100);
      const depTribMes = Money.toNumber(Money.div(depTribAnual, 12));

      act.depreciacionAcumuladaFinanciera = Money.toNumber(Money.add(act.depreciacionAcumuladaFinanciera, depFinMes));
      act.depreciacionAcumuladaTributaria = Money.toNumber(Money.add(act.depreciacionAcumuladaTributaria, depTribMes));
      act.valorNetoEnLibrosFinanciero = Money.toNumber(Money.sub(act.valorAdquisicionSoles, act.depreciacionAcumuladaFinanciera));
      act.valorNetoEnLibrosTributario = Money.toNumber(Money.sub(act.valorAdquisicionSoles, act.depreciacionAcumuladaTributaria));
      act.updatedAt = new Date().toISOString();


    }

    return {
      asientoId: asiento.id,
      numeroAsiento: numAsientoFinal,
      totalDepreciado: totalMonto,
      mensaje: `Asiento de depreciación mensual ${numAsientoFinal} generado con éxito en el Subdiario 08 con sus asientos de destino correspondientes.`
    };
  },

  /**
   * Genera el archivo plano oficial PLE Libro 7.1 (Registro de Activos Fijos)
   * Nomenclatura oficial: LE{RUC}{AAAA}0000070100001111.txt
   */
  async exportarPleLibro71(empresaId: string, anio: number, ruc: string = '20100000001'): Promise<{
    nombreArchivo: string;
    contenidoTxt: string;
    totalActivos: number;
  }> {
    if (db.isPostgresConnected()) throw new Error('Use el Registro de Activos Fijos en formato 7.1.');
    const activos = await this.listarActivos(empresaId);

    const lineas = activos.map(a => {
      return [
        `${anio}1200`, // Período
        a.codigoActivo, // Código del activo
        '1', // Estado de activo: 1=Activo en uso
        a.cuentaActivoPCGE, // Código PCGE
        a.categoria, // Tipo activo
        a.descripcion.replace(/\|/g, ' '),
        a.fechaAdquisicion.replace(/-/g, ''),
        a.fechaInicioUso.replace(/-/g, ''),
        '1', // Método de depreciación: 1=Línea recta
        a.tasaDepreciacionTributariaAnual.toFixed(2),
        a.valorAdquisicionSoles.toFixed(2),
        a.depreciacionAcumuladaTributaria.toFixed(2),
        a.valorNetoEnLibrosTributario.toFixed(2),
        '1' // Estado de la anotación: 1
      ].join('|') + '|';
    });

    const nombreArchivo = `LE${ruc}${anio}0000070100001111.txt`;
    const contenidoTxt = lineas.join('\r\n');

    return {
      nombreArchivo,
      contenidoTxt,
      totalActivos: activos.length
    };
  }
};
