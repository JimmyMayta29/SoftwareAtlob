import { db } from '../config/database';
import { ASIENTO_CONTABILIZADO_SQL } from '../utils/asientoContabilizadoSql';
import { entidadFinancieraPle } from '../../shared/catalogoSunat';
import { fechaLibro, separarTxt, conTxtERP } from '../../shared/registroPle';
import { pleExportService } from './pleExportService';
import { librosEEFFService } from './librosEEFFService';
import { cambiosPatrimonioService } from './cambiosPatrimonioService';

const texto = (v: unknown) => String(v ?? '');
const dinero = (v: number) => v.toFixed(2);
const cuentas: Record<string, string[]> = {
  '030200': ['10'],
  '030300': ['12', '13'],
  '030400': ['14'],
  '030500': ['16', '17'],
  '030600': ['19'],
  '030900': ['34'],
  '031100': ['41'],
  '031200': ['42', '43'],
  '031300': ['46', '47'],
  '031500': ['37', '49'],
};

async function detalle(empresa: string, periodo: string, codigo: string, corte: string) {
  // Agrupar los cargos y abonos por cuenta, tercero y documento. Conservar el asiento de origen.
  const { rows } = await db.query(
    `WITH apuntes AS (
    SELECT pc.codigo AS cuenta, a.moneda, coalesce(nullif(d.anexo_tipo_doc,''),ax.tipo_documento) AS tipo,
      coalesce(nullif(d.anexo_num_doc,''),ax.numero_documento) AS doc, ax.razon_social AS tercero,
      coalesce(a.cuo,a.numero) AS cuo,coalesce(d.correlativo_ple,'M'||d.linea) AS correlativo,
      d.doc_tipo,d.doc_serie,d.doc_numero,coalesce(d.fecha_emision,a.fecha) AS fecha,
      coalesce(d.glosa_linea,a.glosa) AS glosa,d.debe,d.haber, a.id,d.linea
    FROM asientos a JOIN periodos p ON p.id=a.periodo_id AND p.empresa_id=a.empresa_id
    JOIN asiento_detalle d ON d.asiento_id=a.id AND d.empresa_id=a.empresa_id
    JOIN plan_cuentas pc ON pc.id=d.cuenta_id AND pc.empresa_id=a.empresa_id
    LEFT JOIN anexos ax ON ax.id=d.anexo_id AND ax.empresa_id=d.empresa_id
    WHERE a.empresa_id=$1 AND p.codigo_periodo BETWEEN left($2,4)||'-00' AND $2
      AND left(pc.codigo,2)=ANY($3::text[]) AND ${ASIENTO_CONTABILIZADO_SQL}
  ) SELECT DISTINCT ON (cuenta,moneda,doc,doc_tipo,doc_serie,doc_numero)
    *,to_char(fecha,'DD/MM/YYYY') AS emision,
    sum(debe-haber) OVER grupo AS saldo,sum(debe) OVER grupo AS cargos,sum(haber) OVER grupo AS abonos
    FROM apuntes WINDOW grupo AS (PARTITION BY cuenta,moneda,doc,doc_tipo,doc_serie,doc_numero)
    ORDER BY cuenta,moneda,doc,doc_tipo,doc_serie,doc_numero,fecha,id,linea`,
    [empresa, periodo, cuentas[codigo]],
  );
  if (codigo === '030200') {
    const bancos = await db.query(
      'SELECT banco,numero,moneda,cuenta_contable_codigo AS cuenta FROM cuentas_financieras WHERE empresa_id=$1',
      [empresa],
    );
    const saldos = new Map<string, number>();
    for (const r of rows) {
      const key = r.cuenta + '|' + r.moneda;
      saldos.set(key, (saldos.get(key) ?? 0) + Math.round(Number(r.saldo) * 100));
    }
    return [...saldos]
      .filter(([, n]) => n !== 0)
      .map(([key, n]) => {
        const [cuenta, moneda] = key.split('|');
        const opciones = bancos.rows.filter((b) => b.cuenta === cuenta && b.moneda === moneda);
        const banco = opciones.length === 1 ? opciones[0] : null;
        return [
          corte,
          cuenta,
          banco ? entidadFinancieraPle(banco.banco) : '',
          banco?.numero,
          moneda,
          dinero(Math.max(0, n) / 100),
          dinero(Math.max(0, -n) / 100),
          '1',
        ].map(texto);
      });
  }
  return rows
    .filter((r) => Number(r.saldo) !== 0)
    .map((r) => {
      const inicial = [corte, r.cuo, r.correlativo];
      const persona = [r.tipo, r.doc];
      const documento = [r.doc_tipo, r.doc_serie, r.doc_numero];
      const acreedora = /^(19|4)/.test(r.cuenta);
      const saldo = dinero(Number(r.saldo) * (acreedora ? -1 : 1));
      let datos;
      switch (codigo) {
        case '030600':
          datos = [...persona, r.tercero, ...documento, r.emision, saldo];
          break;
        case '030900':
          datos = [r.emision, r.cuenta, r.glosa, saldo, ''];
          break;
        case '031100':
          datos = [r.cuenta, ...persona, '', r.tercero, saldo];
          break;
        case '031200':
          datos = [...persona, r.emision, r.tercero, saldo];
          break;
        case '031300':
          datos = [...persona, r.emision, r.tercero, r.cuenta, saldo];
          break;
        case '031500':
          datos = [
            ...documento,
            r.cuenta,
            r.glosa,
            saldo,
            acreedora ? r.abonos : r.cargos,
            acreedora ? r.cargos : r.abonos,
          ];
          break;
        default:
          datos = [...persona, r.tercero, r.emision, saldo];
      }
      return [...inicial, ...datos, '1'].map(texto);
    });
}

async function existencias(empresa: string, periodo: string, codigo: string, corte: string) {
  const stock = codigo === '030700';
  const { rows } = await db.query(
    `WITH mov AS (
    SELECT DISTINCT ON (producto_id) * FROM movimientos_kardex WHERE empresa_id=$1 AND periodo<$2 AND NOT (datos?'anulado')
    ORDER BY producto_id,fecha DESC,created_at DESC,id DESC
  ), seleccion AS (
    SELECT m.*,false AS apertura FROM movimientos_kardex m WHERE empresa_id=$1 AND periodo=$2 AND NOT (datos?'anulado')
    UNION ALL SELECT m.*,true AS apertura FROM mov m WHERE saldo_cantidad<>0
  ) SELECT m.*,p.codigo_producto,p.descripcion,p.tipo_existencia_sunat,p.unidad_medida_sunat,p.metodo_valuacion,
    p.establecimiento,to_char(m.fecha,'DD/MM/YYYY') AS dia,
    row_number() OVER(PARTITION BY producto_id ORDER BY apertura,fecha DESC,m.created_at DESC,m.id DESC) AS posicion
    FROM seleccion m JOIN articulos_kardex p ON p.id=m.producto_id AND p.empresa_id=m.empresa_id
    WHERE NOT $3::boolean OR left(p.cuenta_existencias_pcge,2) IN ('20','21')
    ORDER BY p.codigo_producto,m.apertura DESC,m.fecha,m.created_at,m.id`,
    [empresa, periodo, stock],
  );
  return rows
    .filter((r) => !stock || (+r.posicion === 1 && +r.saldo_cantidad !== 0))
    .map((r) => {
      const item = ['9', r.tipo_existencia_sunat, r.codigo_producto, '', ''];
      const descripcion = [r.descripcion, r.unidad_medida_sunat, r.metodo_valuacion === 'PEPS' ? '2' : '1'];
      const saldo = [r.saldo_cantidad, r.saldo_costo_unitario, r.saldo_costo_total];
      if (stock) return [corte, ...item, ...descripcion, ...saldo, '1'].map(texto);
      const referencia = [
        corte,
        r.datos.cuo,
        r.datos.correlativoPle,
        r.establecimiento,
        ...item,
        r.apertura ? '01/' + periodo.slice(5) + '/' + periodo.slice(0, 4) : r.dia,
        r.apertura ? '00' : r.tipo_comprobante_sunat,
        r.apertura ? '0' : r.serie_comprobante,
        r.apertura ? '0' : r.numero_comprobante,
        r.apertura ? '16' : r.tipo_operacion_sunat,
      ];
      const entrada = r.apertura ? saldo : [r.cantidad_entrada, r.costo_unitario_entrada, r.costo_total_entrada];
      const salida = r.apertura
        ? ['0', '0', '0']
        : [r.cantidad_salida, r.costo_unitario_salida, r.costo_total_salida];
      return [
        ...referencia,
        ...(codigo === '120100'
          ? [...descripcion.slice(0, 2), entrada[0], salida[0]]
          : [...descripcion, ...entrada, ...salida, ...saldo]),
        '1',
      ].map(texto);
    });
}

export async function generarFilas(
  empresa: string,
  periodo: string,
  codigo: string,
  avisos: string[],
  rubros: Record<string, string>,
) {
  const corte = fechaLibro(codigo, periodo);
  if (conTxtERP.has(codigo) || codigo === '080300' || codigo === '140200') {
    const origen = codigo === '080300' ? '080100' : codigo === '140200' ? '140100' : codigo;
    const archivo = await pleExportService.exportarLibro(empresa, periodo, origen, '', '', {
      consulta: true,
      esOficial: true,
    });
    avisos.push(...archivo.detalleValidaciones.advertencias);
    if (!archivo.detalleValidaciones.cuadreContableOk) avisos.push('Los asientos contabilizados no cuadran.');
    const filas = separarTxt(archivo.contenidoTxt);
    if (codigo === origen) return filas;
    const indices =
      codigo === '080300'
        ? [
            1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 37,
            38, 39, 41, 42,
          ]
        : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 33, 34, 35];
    avisos.push('Revise si las operaciones del registro general corresponden al formato simplificado.');
    return filas.map((f) => indices.map((i) => f[i - 1]));
  }
  if (cuentas[codigo]) {
    avisos.push(
      'Saldos del Diario agrupados por cuenta, moneda, tercero y documento. Concilie con el auxiliar correspondiente.',
    );
    return detalle(empresa, periodo, codigo, corte);
  }
  if (['030700', '120100', '130100'].includes(codigo)) return existencias(empresa, periodo, codigo, corte);
  if (codigo === '032300') {
    const { rows } = await db.query(
      'SELECT numero,titulo,contenido,cuentas FROM notas_estados_financieros WHERE empresa_id=$1 AND periodo=$2 ORDER BY numero',
      [empresa, periodo],
    );
    return rows.map((r) => [String(r.numero), r.titulo, r.contenido, r.cuentas.join(', ')]);
  }
  if (codigo === '100400') {
    const { rows } = await db.query(
      'SELECT codigo,descripcion FROM centros_costo WHERE empresa_id=$1 ORDER BY codigo',
      [empresa],
    );
    return rows.map((r, i) => [corte, String(i + 1), '', '', r.codigo, r.descripcion, '1']);
  }
  if (codigo === '070100') {
    const { rows } = await db.query(
      `SELECT f.*,to_char(fecha_adquisicion,'DD/MM/YYYY') AS compra,
      to_char(fecha_inicio_uso,'DD/MM/YYYY') AS uso,d.anterior,d.ejercicio
      FROM activos_fijos f LEFT JOIN LATERAL (
        SELECT sum(importe_tributario) FILTER(WHERE left(x.periodo,4)<$2) AS anterior,
          sum(importe_tributario) FILTER(WHERE left(x.periodo,4)=$2) AS ejercicio
        FROM depreciaciones_activos x JOIN asientos a ON a.empresa_id=x.empresa_id AND a.id=x.asiento_id
        WHERE x.empresa_id=f.empresa_id AND x.activo_id=f.id AND a.estado='CONTABILIZADO'
      ) d ON true WHERE f.empresa_id=$1 AND fecha_adquisicion<=($2||'-12-31')::date ORDER BY codigo_activo`,
      [empresa, periodo.slice(0, 4)],
    );
    avisos.push(
      'Fichas de activos y depreciaciones contabilizadas. Complete las bajas, revaluaciones y referencias pendientes.',
    );
    return rows.map((r) => {
      const nuevo = r.compra.endsWith(corte.slice(0, 4));
      return [
        corte.slice(0, 4) + '1200',
        '',
        '',
        '9',
        r.codigo_activo,
        '',
        '',
        '',
        r.cuenta_activo_pcge,
        '',
        r.descripcion,
        r.marca,
        r.modelo,
        r.serie_placa,
        nuevo ? '0' : r.valor_adquisicion_soles,
        nuevo ? r.valor_adquisicion_soles : '0',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        r.compra,
        r.uso,
        '',
        '',
        r.tasa_depreciacion_tributaria_anual,
        r.anterior,
        r.ejercicio,
        '',
        '',
        '',
        '',
        '',
        '',
        '1',
      ].map(texto);
    });
  }
  if (codigo === '031700') {
    const balance = await librosEEFFService.generarBalanceComprobacion(empresa, periodo);
    if (!balance.cuadre.todoCuadrado) avisos.push('Revise el cuadre del balance.');
    const desglose = await db.query(
      `SELECT pc.codigo,
      sum(d.debe) FILTER(WHERE s.tipo='APERTURA' OR a.origen='APERTURA' OR right(p.codigo_periodo,2)='00') AS inicial_debe,
      sum(d.haber) FILTER(WHERE s.tipo='APERTURA' OR a.origen='APERTURA' OR right(p.codigo_periodo,2)='00') AS inicial_haber,
      sum(d.debe) FILTER(WHERE s.tipo='CIERRE') AS cierre_debe,
      sum(d.haber) FILTER(WHERE s.tipo='CIERRE') AS cierre_haber
      FROM asientos a JOIN periodos p ON p.empresa_id=a.empresa_id AND p.id=a.periodo_id
      JOIN asiento_detalle d ON d.empresa_id=a.empresa_id AND d.asiento_id=a.id
      JOIN plan_cuentas pc ON pc.empresa_id=a.empresa_id AND pc.id=d.cuenta_id
      LEFT JOIN subdiarios s ON s.empresa_id=a.empresa_id AND s.id=a.subdiario_id
      WHERE a.empresa_id=$1 AND p.codigo_periodo BETWEEN left($2,4)||'-00' AND $2 AND ${ASIENTO_CONTABILIZADO_SQL}
      GROUP BY pc.codigo`,
      [empresa, periodo],
    );
    const cuentasBalance = new Map(desglose.rows.map((r) => [r.codigo, r]));
    avisos.push(
      'Las transferencias se toman del subdiario de cierre. Revise las adiciones y deducciones tributarias.',
    );
    return balance.filas.map((r) => {
      const d = cuentasBalance.get(r.codigoCuenta);
      const inicialDebe = Number(d.inicial_debe),
        inicialHaber = Number(d.inicial_haber);
      return [
        corte,
        r.codigoCuenta,
        dinero(inicialDebe),
        dinero(inicialHaber),
        dinero(r.sumasDebe - inicialDebe),
        dinero(r.sumasHaber - inicialHaber),
        dinero(r.sumasDebe),
        dinero(r.sumasHaber),
        dinero(r.saldoDeudor),
        dinero(r.saldoAcreedor),
        dinero(Number(d.cierre_debe)),
        dinero(Number(d.cierre_haber)),
        dinero(r.balanceActivo),
        dinero(r.balancePasivo),
        dinero(r.resultadoNaturalezaPerdida),
        dinero(r.resultadoNaturalezaGanancia),
        '',
        '',
        '1',
      ];
    });
  }
  avisos.push('Catálogo propio 09. Revise los rubros antes de la presentación.');
  const filas: string[][] = [];
  function rubro(nombre: string, ...valores: (number | null)[]) {
    const id = String(filas.length + 1).padStart(4, '0');
    rubros[id] = nombre;
    filas.push([corte, '09', id, ...valores.map((v) => (v === null ? '' : dinero(v))), '1']);
  }
  if (codigo === '030100') {
    const e = await librosEEFFService.generarEstadoSituacionFinanciera(empresa, periodo);
    if (!e.estaCuadrado) avisos.push('El estado de situación financiera no cuadra.');
    for (const grupo of [
      e.activoCorriente,
      e.activoNoCorriente,
      e.pasivoCorriente,
      e.pasivoNoCorriente,
      e.patrimonioNeto,
    ])
      for (const r of grupo) rubro(r.codigo + ' · ' + r.nombre, r.monto);
    if (e.resultadoDelEjercicio) rubro('Resultado del ejercicio', e.resultadoDelEjercicio);
  } else if (codigo === '031900') {
    const p = await cambiosPatrimonioService.generar(empresa, periodo);
    function patrimonio(nombre: string, v: typeof p.saldoFinal) {
      rubro(
        nombre,
        v.capital,
        v.acciones,
        v.adicional,
        v.noRealizados,
        null,
        v.reservas,
        v.acumulados,
        null,
        v.otros,
        v.resultado,
        v.revaluacion,
        null,
      );
    }
    avisos.push('Las reservas se muestran agrupadas. Revise el desglose legal.');
    patrimonio('Saldo inicial', p.saldoInicial);
    for (const m of p.movimientos) patrimonio(m.cuo + ' · ' + m.glosa, m.importes);
    patrimonio('Saldo final', p.saldoFinal);
  } else if (codigo === '032000') {
    const r = await librosEEFFService.generarEstadoResultados(empresa, periodo);
    for (const [k, v] of Object.entries(r.porFuncion)) rubro(k.replace(/([A-Z])/g, ' $1'), v);
  } else if (codigo === '031800' || codigo === '032500') {
    const f = await librosEEFFService.generarEstadoFlujoEfectivo(empresa, periodo);
    if (!f.estaConciliado) avisos.push('Revise la conciliación del flujo con el Mayor.');
    rubro('Saldo inicial', f.saldoInicialEfectivo);
    const operacion = codigo === '031800' ? f.actividadesOperacion : f.indirecto;
    for (const bloque of [operacion, f.actividadesInversion, f.actividadesFinanciamiento]) {
      for (const [k, v] of Object.entries(bloque)) rubro(k.replace(/([A-Z])/g, ' $1'), Number(v));
    }
    rubro('Variación neta', f.variacionNetaEfectivo);
    rubro('Saldo final', f.saldoFinalEfectivo);
  } else throw Error('El formato requiere una fuente complementaria.');
  return filas;
}
