import { db, obtenerContextoActual } from '../config/database';
import { ASIENTO_CONTABILIZADO_SQL } from '../utils/asientoContabilizadoSql';
import { Money } from '../utils/decimal';
import type { CuentaSaldoActivo, RegistroActivosDesdeDiario } from '../../shared/activosFijos';

const prefijosDepreciacion: Record<string, string[]> = {
  '330': ['39520', '39530', '39540', '39550'],
  '332': ['39521', '39522', '39523', '39531', '39532', '39533', '39541'],
  '333': ['39524', '39534', '39542'],
  '334': ['39525', '39535'],
  '335': ['39526', '39536'],
  '336': ['39527', '39537'],
  '337': ['39528', '39529', '39538'],
};
const sumar = (valores: number[]) => Money.toNumber(valores.reduce((s, v) => Money.add(s, v), Money.create(0)));

function gruposPorDescripcion(codigo: string, nombre: string, plan: Array<{codigo:string;nombre:string}>): string[] | undefined {
  const candidatas = [{codigo,nombre}, ...plan.filter(c => codigo.startsWith(c.codigo) && c.codigo !== codigo)]
    .filter(c => c.codigo.length >= 5).sort((a,b) => b.codigo.length-a.codigo.length);
  for (const cuenta of candidatas) {
    const texto=cuenta.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if (/inmueble.*maquin|propiedad.*planta/.test(texto)) continue;
    const grupos = [
      ['330',/plantas?\s+productor/],['332',/edific|instalacion|locales?\s+arrend/],
      ['333',/maquin|equipos?\s+(?:de\s+)?explotacion/],['334',/transporte|vehicul/],
      ['335',/mueble|enser/],['336',/equipos?\s+divers|comput|informatic|procesamiento\s+de\s+datos/],
      ['337',/herramient|reemplazo/],
    ] as const;
    const coincidencias=grupos.filter(([,patron])=>patron.test(texto)).map(([grupo])=>grupo);
    if (coincidencias.length) return coincidencias.length===1 ? coincidencias : [];
  }
}

/** Vista de cuentas persistentes: leer o actualizar la pantalla no crea activos ni asientos. */
export async function consultarRegistroActivosDiario(empresaId: string, periodo: string): Promise<RegistroActivosDesdeDiario> {
  if (!/^\d{4}-(0\d|1[0-3])$/.test(periodo)) throw new Error('Seleccione un período contable válido.');
  const contexto = obtenerContextoActual();
  if (contexto?.empresaId && contexto.empresaId !== empresaId) throw new Error('CONTEXTO_EMPRESA_INCOMPATIBLE');
  if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
  // El período de cierre anual muestra el corte de diciembre, sin el asiento de cierre patrimonial.
  const corte = periodo.endsWith('-13') ? periodo.slice(0, 4) + '-12' : periodo;
  return db.withEmpresaTransaction(empresaId, async client => {
    const { rows: [datos] } = await client.query(`
      WITH movimientos AS (
        SELECT c.codigo,c.nombre,sum(d.debe-d.haber)::text saldo,min(a.fecha::date)::text primera_fecha
        FROM asiento_detalle d
        JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id
        JOIN periodos p ON p.id=a.periodo_id AND p.empresa_id=a.empresa_id
        JOIN plan_cuentas c ON c.id=d.cuenta_id AND c.empresa_id=d.empresa_id
        WHERE d.empresa_id=$1 AND ${ASIENTO_CONTABILIZADO_SQL}
          AND p.codigo_periodo>=left($2,4)||'-00' AND p.codigo_periodo<=$2
          AND (c.codigo LIKE '33%' OR c.codigo LIKE '395%' OR c.codigo LIKE '3913%'
            OR c.codigo IN(SELECT cuenta_depreciacion_pcge FROM activos_fijos WHERE empresa_id=$1))
        GROUP BY c.codigo,c.nombre
      ), fichas AS (
        SELECT f.cuenta_activo_pcge cuenta,f.cuenta_depreciacion_pcge depreciacion,f.depreciable,
          f.valor_adquisicion_soles::text costo,
          ((CASE WHEN f.fecha_corte_depreciacion_inicial IS NULL OR to_char(f.fecha_corte_depreciacion_inicial,'YYYY-MM')<=$2
            THEN f.depreciacion_acumulada_financiera-COALESCE(d.total,0) ELSE 0 END)+COALESCE(d.al_corte,0))::text acumulada
        FROM activos_fijos f LEFT JOIN LATERAL (
          SELECT sum(x.importe_financiero) total,
            sum(x.importe_financiero) FILTER(WHERE a.estado='CONTABILIZADO' AND x.periodo<=$2) al_corte
          FROM depreciaciones_activos x JOIN asientos a ON a.id=x.asiento_id AND a.empresa_id=x.empresa_id
          WHERE x.empresa_id=f.empresa_id AND x.activo_id=f.id
        ) d ON true
        WHERE f.empresa_id=$1 AND f.estado<>'BAJA' AND to_char(f.fecha_adquisicion,'YYYY-MM')<=$2
      ) SELECT
        COALESCE((SELECT json_agg(m) FROM movimientos m),'[]') movimientos,
        COALESCE((SELECT json_agg(f) FROM fichas f),'[]') fichas,
        COALESCE((SELECT json_agg(json_build_object('codigo',codigo,'nombre',nombre,
          'imputable',is_active AND permite_movimiento AND NOT COALESCE(es_inactiva,false)))
          FROM plan_cuentas WHERE empresa_id=$1 AND (codigo LIKE '33%' OR codigo LIKE '39%')),'[]') plan
    `, [empresaId, corte]);
    const movimientos = datos.movimientos as Array<{ codigo: string; nombre: string; saldo: string; primera_fecha: string }>;
    const fichas = datos.fichas as Array<{ cuenta: string; depreciacion: string; costo: string; acumulada: string; depreciable: boolean }>;
    const plan = datos.plan as Array<{ codigo: string; nombre: string; imputable: boolean }>;
    const grupos = new Set([
      ...movimientos.filter(m => m.codigo.startsWith('33')).map(m => m.codigo.slice(0, 3)),
      ...fichas.map(f => f.cuenta.slice(0, 3)),
    ]);
    const asignaciones = new Map<string, Set<string>>();
    for (const movimiento of movimientos.filter(m => !m.codigo.startsWith('33'))) {
      // Las denominaciones conservan los planes personalizados. El código oficial solo resuelve nombres genéricos.
      const automaticas=gruposPorDescripcion(movimiento.codigo,movimiento.nombre,plan)
        ?? Object.entries(prefijosDepreciacion).filter(([,prefijos])=>prefijos.some(p=>movimiento.codigo.startsWith(p))).map(([grupo])=>grupo);
      const destinos = [...grupos].filter(grupo =>
        automaticas.includes(grupo)
        || fichas.some(f => f.cuenta.slice(0, 3) === grupo && f.depreciacion === movimiento.codigo && (f.depreciable || Number(f.acumulada)!==0)));
      asignaciones.set(movimiento.codigo, new Set(destinos));
    }
    const saldo = (m: typeof movimientos[number]): CuentaSaldoActivo => ({
      codigo: m.codigo, nombre: m.nombre, saldo: Number(m.saldo), primeraFecha: m.primera_fecha,
    });
    const depreciacion = (m: typeof movimientos[number]): CuentaSaldoActivo => ({ ...saldo(m), saldo: -Number(m.saldo) });
    const cuentas = [...grupos].sort().map(grupo => {
      const cuentasActivo = movimientos.filter(m => m.codigo.startsWith('33') && m.codigo.slice(0, 3) === grupo).map(saldo);
      const cuentasDepreciacion = movimientos.filter(m => asignaciones.get(m.codigo)?.has(grupo)).map(depreciacion);
      const vinculadas = fichas.filter(f => f.cuenta.slice(0, 3) === grupo);
      const compartida = cuentasDepreciacion.some(c => (asignaciones.get(c.codigo)?.size || 0) > 1);
      const costo = sumar(cuentasActivo.map(c => c.saldo));
      const acumulada = compartida ? null : sumar(cuentasDepreciacion.map(c => c.saldo));
      const costoEnFichas = sumar(vinculadas.map(f => Number(f.costo)));
      return {
        grupo, nombre: plan.find(c => c.codigo === grupo)?.nombre || cuentasActivo[0]?.nombre || grupo,
        cuentasActivo, cuentasDepreciacion, costoContable: costo, depreciacionContable: acumulada,
        netoContable: acumulada === null ? null : Money.toNumber(Money.sub(costo, acumulada)),
        depreciacionCompartida: compartida, costoEnFichas,
        depreciacionEnFichas: sumar(vinculadas.map(f => Number(f.acumulada))),
        cantidadFichas: vinculadas.length, diferenciaCosto: Money.toNumber(Money.sub(costo, costoEnFichas)),
      };
    });
    const costo = sumar(movimientos.filter(m => m.codigo.startsWith('33')).map(m => Number(m.saldo)));
    const acumulada = sumar(movimientos.filter(m => !m.codigo.startsWith('33')).map(m => -Number(m.saldo)));
    return {
      empresaId, periodo: corte, cuentas,
      cuentasDisponibles: plan.filter(c => c.imputable).map(({ codigo, nombre }) => ({ codigo, nombre })).sort((a, b) => a.codigo.localeCompare(b.codigo)),
      depreciacionesSinAsignar: movimientos.filter(m => asignaciones.get(m.codigo)?.size === 0).map(depreciacion),
      totales: { costo, depreciacion: acumulada, neto: Money.toNumber(Money.sub(costo, acumulada)) },
    };
  });
}
