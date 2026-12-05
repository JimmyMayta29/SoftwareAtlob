import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  FileSpreadsheet,
  FileCode2,
  Landmark,
  Wallet,
  Calendar,
  Search,
  RefreshCw,
} from 'lucide-react';
import { EmpresaCliente } from '../../types';
import { CuentaFinancieraApi, MovimientoTesoreriaApi } from '../../api/tesoreriaPlanillaApi';
import { useCuentasFinancieras, useMovimientosTesoreria } from '../../hooks/useTesoreriaPlanilla';
import { obtenerRangoMesPeriodo } from '../../utils/periodoFecha';
import {
  construirDefinicionCajaBancosEstandar,
  exportarReporteEstandarHojaCalculo,
  EstandarReportDefinition,
} from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { PestanasTexto } from '../ui/PestanasTexto';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useReportStyle } from '../../context/ReportStyleContext';
import { useToast } from '../../context/ToastContext';

interface LibroCajaBancosReporteViewProps {
  empresa: EmpresaCliente;
  periodo: string;
}

type FormatoLibroCaja = '1.2' | '1.1';
type AlcanceTemporal = 'MENSUAL' | 'ACUMULADO' | 'RANGO';

function normalizarPeriodoValido(periodo: string): string {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return periodo;
  const anio = periodo?.split('-')?.[0] || String(new Date().getFullYear());
  return `${anio}-09`;
}

function formatearFechaCorta(valor?: string | null): string {
  if (!valor) return '-';
  return String(valor).slice(0, 10);
}

function formatearFechaPle(valor?: string | null): string {
  const corta = formatearFechaCorta(valor);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(corta)) return '01/01/2026';
  const [y, m, d] = corta.split('-');
  return `${d}/${m}/${y}`;
}

function mapearEntidadTabla3(banco?: string | null): string {
  const norm = String(banco || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (norm.includes('BCP') || norm.includes('CREDITO')) return '02';
  if (norm.includes('INTERBANK')) return '03';
  if (norm.includes('CITI')) return '07';
  if (norm.includes('SCOTIA')) return '09';
  if (norm.includes('BBVA') || norm.includes('CONTINENTAL')) return '11';
  if (norm.includes('NACION') || norm.includes('DETRACC')) return '18';
  if (norm.includes('PICHINCHA')) return '35';
  if (norm.includes('BANBIF')) return '38';
  if (norm.includes('MIBANCO')) return '49';
  return '99';
}

function mapearMedioPagoCat01(medio?: string | null, esEfectivo = false): string {
  const norm = String(medio || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (/^\d{3}$/.test(norm)) return norm;
  if (norm.includes('DEPOSITO')) return '001';
  if (norm.includes('GIRO')) return '002';
  if (norm.includes('TRANSFER')) return '003';
  if (norm.includes('ORDEN')) return '004';
  if (norm.includes('DEBITO')) return '005';
  if (norm.includes('CREDITO')) return '006';
  if (norm.includes('CHEQUE')) return '007';
  if (norm.includes('EFECTIVO') || esEfectivo) return '008';
  return esEfectivo ? '008' : '003';
}

function limpiarTextoPle(texto?: string | null, maxLen = 200): string {
  return String(texto || '')
    .replace(/\|/g, ' ')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function esMovimientoIngreso(mov: MovimientoTesoreriaApi): boolean {
  return mov.tipo === 'INGRESO';
}

function esMovimientoEgreso(mov: MovimientoTesoreriaApi): boolean {
  return (
    mov.tipo === 'EGRESO' ||
    mov.tipo === 'COMISION' ||
    mov.tipo === 'ITF' ||
    mov.tipo === 'DEPOSITO_DETRACCION'
  );
}

export const LibroCajaBancosReporteView: React.FC<LibroCajaBancosReporteViewProps> = ({
  empresa,
  periodo,
}) => {
  const { success, error, warning } = useToast();
  const { reportStyle, mostrarFechaHoraImpresion } = useReportStyle();

  const [formato, setFormato] = useState<FormatoLibroCaja>('1.2');
  const [alcance, setAlcance] = useState<AlcanceTemporal>('MENSUAL');
  const [mesSeleccionado, setMesSeleccionado] = useState<string>(() => normalizarPeriodoValido(periodo));

  const rangoInicial = useMemo(() => obtenerRangoMesPeriodo(normalizarPeriodoValido(periodo)), [periodo]);
  const [fechaDesde, setFechaDesde] = useState<string>(rangoInicial.fechaInicio);
  const [fechaHasta, setFechaHasta] = useState<string>(rangoInicial.fechaFin);

  const [cuentaSeleccionadaId, setCuentaSeleccionadaId] = useState<string>('');
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');
  const [busqueda, setBusqueda] = useState<string>('');
  const [exportandoXlsx, setExportandoXlsx] = useState(false);
  const [definicionVisor, setDefinicionVisor] = useState<EstandarReportDefinition | null>(null);

  useEffect(() => {
    const mesNorm = normalizarPeriodoValido(periodo);
    setMesSeleccionado(mesNorm);
    const r = obtenerRangoMesPeriodo(mesNorm);
    setFechaDesde(r.fechaInicio);
    setFechaHasta(r.fechaFin);
  }, [periodo]);

  const rangoEfectivo = useMemo(() => {
    const mesValido = normalizarPeriodoValido(mesSeleccionado);
    const anio = mesValido.slice(0, 4);
    const rMes = obtenerRangoMesPeriodo(mesValido);

    if (alcance === 'MENSUAL') {
      return {
        inicio: rMes.fechaInicio,
        fin: rMes.fechaFin,
        periodoBase: mesValido,
        etiqueta: mesValido,
        descripcion: `Mensual (${mesValido})`,
      };
    }
    if (alcance === 'ACUMULADO') {
      return {
        inicio: `${anio}-01-01`,
        fin: rMes.fechaFin,
        periodoBase: mesValido,
        etiqueta: `Acumulado ${anio}-01 a ${mesValido}`,
        descripcion: `Acumulado Ene–${mesValido.slice(5)} ${anio}`,
      };
    }
    const ini = fechaDesde || rMes.fechaInicio;
    const fin = fechaHasta || rMes.fechaFin;
    return {
      inicio: ini,
      fin,
      periodoBase: mesValido,
      etiqueta: `${ini} al ${fin}`,
      descripcion: `Rango del ${ini} al ${fin}`,
    };
  }, [alcance, mesSeleccionado, fechaDesde, fechaHasta]);

  // Datos reales desde PostgreSQL
  const cuentasQuery = useCuentasFinancieras(empresa.id);
  const todasLasCuentas: CuentaFinancieraApi[] = useMemo(
    () => (Array.isArray(cuentasQuery.data) ? cuentasQuery.data : []),
    [cuentasQuery.data]
  );

  const cuentasDelFormato = useMemo(() => {
    if (formato === '1.1') {
      return todasLasCuentas.filter((c) => c.tipo === 'CAJA');
    }
    return todasLasCuentas.filter((c) => c.tipo !== 'CAJA');
  }, [todasLasCuentas, formato]);

  const cuentaActiva = useMemo(() => {
    if (cuentasDelFormato.length === 0) return null;
    return cuentasDelFormato.find((c) => c.id === cuentaSeleccionadaId) || cuentasDelFormato[0];
  }, [cuentasDelFormato, cuentaSeleccionadaId]);

  useEffect(() => {
    if (cuentaActiva && cuentaActiva.id !== cuentaSeleccionadaId) {
      setCuentaSeleccionadaId(cuentaActiva.id);
    }
  }, [cuentaActiva, cuentaSeleccionadaId]);

  const movimientosQuery = useMovimientosTesoreria(empresa.id, {
    cuentaFinancieraId: cuentaActiva?.id,
    tipo: filtroTipo !== 'TODOS' ? filtroTipo : undefined,
  });

  const movimientosFiltrados = useMemo(() => {
    const raw: any = movimientosQuery.data;
    const lista: MovimientoTesoreriaApi[] = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.items)
      ? raw.items
      : [];

    return lista
      .filter((m) => {
        if (m.estado === 'ANULADO') return false;
        const f = formatearFechaCorta(m.fecha);
        if (f !== '-' && (f < rangoEfectivo.inicio || f > rangoEfectivo.fin)) {
          return false;
        }
        if (busqueda.trim()) {
          const q = busqueda.toLowerCase().trim();
          return (
            String(m.glosa || '').toLowerCase().includes(q) ||
            String(m.numeroOperacion || '').toLowerCase().includes(q) ||
            String(m.medioPago || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => formatearFechaCorta(a.fecha).localeCompare(formatearFechaCorta(b.fecha)));
  }, [movimientosQuery.data, rangoEfectivo, busqueda]);

  const resumen = useMemo(() => {
    let totalIngresos = 0;
    let totalEgresos = 0;
    for (const m of movimientosFiltrados) {
      const monto = Number(m.importe || 0);
      if (esMovimientoIngreso(m)) totalIngresos += monto;
      else if (esMovimientoEgreso(m)) totalEgresos += monto;
    }
    return {
      cantidad: movimientosFiltrados.length,
      totalIngresos,
      totalEgresos,
      saldoNeto: totalIngresos - totalEgresos,
    };
  }, [movimientosFiltrados]);

  const simboloCuenta = cuentaActiva?.moneda === 'USD' ? 'US$' : 'S/';

  const construirDefinicionActual = (): EstandarReportDefinition | null => {
    if (!cuentaActiva) {
      warning('No existe una cuenta financiera configurada para el formato seleccionado.');
      return null;
    }
    const nombreCuenta =
      formato === '1.1'
        ? `${cuentaActiva.banco} (${cuentaActiva.moneda}) — Cta. PCGE ${cuentaActiva.cuentaContableCodigo || '1011'}`
        : `${cuentaActiva.banco} (${cuentaActiva.moneda}) N° ${cuentaActiva.numero} — Cta. PCGE ${cuentaActiva.cuentaContableCodigo || '1041'}`;

    const filasNormalizadas = movimientosFiltrados.map((m, idx) => ({
      correlativo: String(idx + 1).padStart(4, '0'),
      fecha: formatearFechaCorta(m.fecha),
      medioPago: m.medioPago || (formato === '1.2' ? '003' : '008'),
      glosa: m.glosa || 'Movimiento registrado',
      cuentaContable: cuentaActiva.cuentaContableCodigo || (formato === '1.1' ? '1011' : '1041'),
      denominacion: cuentaActiva.banco,
      tipo: m.tipo,
      monto: Number(m.importe || 0),
    }));

    return construirDefinicionCajaBancosEstandar(
      empresa,
      filasNormalizadas,
      rangoEfectivo.periodoBase,
      formato,
      {
        mostrarFechaHora: mostrarFechaHoraImpresion,
        nombreCuenta,
        moneda: cuentaActiva.moneda === 'USD' ? 'DÓLARES AMERICANOS' : 'SOLES',
        etiquetaPeriodo: rangoEfectivo.etiqueta,
      }
    );
  };

  const handleVerPdf = () => {
    const def = construirDefinicionActual();
    if (!def) return;
    setDefinicionVisor(def);
  };

  const handleExportarXlsx = async () => {
    const def = construirDefinicionActual();
    if (!def) return;
    try {
      setExportandoXlsx(true);
      await exportarReporteEstandarHojaCalculo(def, reportStyle);
      success(`Libro Caja y Bancos (${formato}) exportado a XLSX.`);
    } catch (err: any) {
      error(err?.message || 'No se pudo exportar el archivo XLSX.');
    } finally {
      setExportandoXlsx(false);
    }
  };

  const handleExportarTxtPle = () => {
    if (!cuentaActiva) {
      warning('Seleccione una cuenta financiera para generar el TXT PLE.');
      return;
    }

    const rucLimpio = (empresa.ruc || '20000000001').replace(/\D/g, '').padEnd(11, '0').slice(0, 11);
    const periodoCompacto = rangoEfectivo.periodoBase.replace('-', '');
    const periodoCampo = `${periodoCompacto}00`;
    const codigoLibro = formato === '1.1' ? '010100' : '010200';
    const indicadorContenido = movimientosFiltrados.length > 0 ? '1' : '0';
    const codigoMonedaPle = cuentaActiva.moneda === 'USD' ? '2' : '1';
    const nombreArchivo = `LE${rucLimpio}${periodoCampo}${codigoLibro}001${indicadorContenido}${codigoMonedaPle}1.txt`;

    const lineas: string[] = movimientosFiltrados.map((m, idx) => {
      const cuo = limpiarTextoPle(m.asientoId || `CB${periodoCompacto}${String(idx + 1).padStart(6, '0')}`, 40);
      const correlativo = `M${String(idx + 1).padStart(6, '0')}`;
      const debe = esMovimientoIngreso(m) ? Number(m.importe || 0).toFixed(2) : '0.00';
      const haber = esMovimientoEgreso(m) ? Number(m.importe || 0).toFixed(2) : '0.00';
      const fechaPle = formatearFechaPle(m.fecha);
      const glosaPle = limpiarTextoPle(m.glosa || 'Operación de caja y bancos', 200);
      const nroDocSustento = limpiarTextoPle(m.numeroOperacion || '000000', 20);

      if (formato === '1.1') {
        // Estructura oficial SUNAT PLE 5.2 — Libro 1.1 Efectivo (15 campos)
        const ctaCodigo = limpiarTextoPle(cuentaActiva.cuentaContableCodigo || '1011', 24);
        return [
          periodoCampo,
          cuo,
          correlativo,
          ctaCodigo,
          '',
          '',
          cuentaActiva.moneda || 'PEN',
          '00',
          '',
          nroDocSustento,
          fechaPle,
          fechaPle,
          fechaPle,
          glosaPle,
          debe,
          haber,
          '',
          '1',
          '',
        ].join('|');
      }

      // Estructura oficial SUNAT PLE 5.2 — Libro 1.2 Cuentas Corrientes (15 campos)
      const entidadT3 = mapearEntidadTabla3(cuentaActiva.banco);
      const nroCuenta = limpiarTextoPle(cuentaActiva.numero, 24);
      const medioPago = mapearMedioPagoCat01(m.medioPago, false);
      return [
        periodoCampo,
        cuo,
        correlativo,
        entidadT3,
        nroCuenta,
        fechaPle,
        medioPago,
        glosaPle,
        '-',
        '-',
        'VARIOS',
        nroDocSustento,
        debe,
        haber,
        '1',
        '',
      ].join('|');
    });

    const contenido = lineas.join('\r\n');
    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nombreArchivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    success(`Archivo PLE ${nombreArchivo} generado (${movimientosFiltrados.length} registros).`);
  };

  return (
    <div className="h-full flex flex-col gap-3 p-4 overflow-y-auto bg-white">
      {/* Encabezado limpio + Acciones de exportación (PDF / XLSX / TXT) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-black/[0.08]">
        <div>
          <h1 className="text-base font-semibold text-slate-900 tracking-tight">
            Libro Caja y Bancos — Reportes Oficiales (Formatos 1.1 y 1.2)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Emisión y verificación oficial en PDF, XLSX y TXT (PLE). El registro de movimientos se realiza en{' '}
            <span className="font-medium text-slate-700">Contabilidad › Registro por subdiario</span> y la conciliación en{' '}
            <span className="font-medium text-slate-700">Tesorería › Conciliación bancaria</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportarTxtPle}
            disabled={!cuentaActiva}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-black/[0.12] bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Exportar TXT (PLE {formato})
          </button>

          <button
            type="button"
            onClick={handleExportarXlsx}
            disabled={!cuentaActiva || exportandoXlsx}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-black/[0.12] bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exportandoXlsx ? 'Generando XLSX…' : 'Exportar XLSX'}
          </button>

          <button
            type="button"
            onClick={handleVerPdf}
            disabled={!cuentaActiva}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            Vista previa / PDF
          </button>
        </div>
      </div>

      {/* Selector de formato normativo (1.2 Bancos / 1.1 Efectivo) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PestanasTexto<FormatoLibroCaja>
          items={[
            {
              id: '1.2',
              label: 'Formato 1.2 — Cuenta Corriente (Bancos)',
              contador: todasLasCuentas.filter((c) => c.tipo !== 'CAJA').length,
            },
            {
              id: '1.1',
              label: 'Formato 1.1 — Movimientos del Efectivo (Caja)',
              contador: todasLasCuentas.filter((c) => c.tipo === 'CAJA').length,
            },
          ]}
          activa={formato}
          onChange={setFormato}
          className="border-b-0 px-0"
        />

        {/* Alcance temporal: Mensual / Acumulado / Rango */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <div className="inline-flex items-center gap-1 border-b border-black/[0.08] pb-0.5">
            {(['MENSUAL', 'ACUMULADO', 'RANGO'] as AlcanceTemporal[]).map((modo) => (
              <button
                key={modo}
                type="button"
                onClick={() => setAlcance(modo)}
                className={`px-2 py-1 text-xs transition-colors ${
                  alcance === modo
                    ? 'font-semibold text-slate-900 border-b-2 border-slate-900 -mb-[3px]'
                    : 'font-normal text-slate-500 hover:text-slate-800'
                }`}
              >
                {modo === 'MENSUAL' ? 'Mensual' : modo === 'ACUMULADO' ? 'Acumulado' : 'Rango de fechas'}
              </button>
            ))}
          </div>

          {alcance !== 'RANGO' ? (
            <input
              type="month"
              value={mesSeleccionado}
              onChange={(e) => setMesSeleccionado(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white text-slate-800 focus:outline-none focus:border-slate-500"
            />
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => setFechaDesde(e.target.value)}
                className="px-2 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white text-slate-800"
              />
              <span className="text-slate-400">a</span>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => setFechaHasta(e.target.value)}
                className="px-2 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white text-slate-800"
              />
            </div>
          )}
        </div>
      </div>

      {/* Selector único de cuenta financiera */}
      {cuentasDelFormato.length === 0 ? (
        <AvisoBanner variante="info">
          {formato === '1.1'
            ? 'No hay cuentas de Caja (efectivo) registradas para esta empresa.'
            : 'No hay cuentas bancarias registradas para esta empresa.'}
        </AvisoBanner>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {cuentasDelFormato.map((cta) => {
            const seleccionada = cuentaActiva?.id === cta.id;
            const sim = cta.moneda === 'USD' ? 'US$' : 'S/';
            return (
              <button
                key={cta.id}
                type="button"
                onClick={() => setCuentaSeleccionadaId(cta.id)}
                className={`text-left p-3 rounded-xl border transition-all ${
                  seleccionada
                    ? 'border-slate-900 bg-slate-50/90 shadow-xs'
                    : 'border-black/[0.08] bg-white hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 truncate">
                    {cta.tipo === 'CAJA' ? (
                      <Wallet className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    ) : (
                      <Landmark className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate">
                      {cta.banco} ({cta.moneda})
                    </span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">
                    Cta {cta.cuentaContableCodigo || (cta.tipo === 'CAJA' ? '1011' : '1041')}
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-semibold tabular-nums text-slate-900">
                  {sim}{' '}
                  {Number(cta.saldoActual || 0).toLocaleString('es-PE', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
                <div className="mt-0.5 text-[11px] font-mono text-slate-500 truncate">
                  N° {cta.numero || '—'}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Resumen numérico del período + filtros de lectura */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-y border-black/[0.06] text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div>
            <span className="text-slate-500">Alcance: </span>
            <span className="font-medium text-slate-800">{rangoEfectivo.descripcion}</span>
          </div>
          <div>
            <span className="text-slate-500">Registros: </span>
            <span className="font-semibold tabular-nums text-slate-900">{resumen.cantidad}</span>
          </div>
          <div>
            <span className="text-slate-500">{formato === '1.2' ? 'Depósitos' : 'Entradas'}: </span>
            <span className="font-semibold tabular-nums text-emerald-700">
              {simboloCuenta}{' '}
              {resumen.totalIngresos.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div>
            <span className="text-slate-500">{formato === '1.2' ? 'Giros' : 'Salidas'}: </span>
            <span className="font-semibold tabular-nums text-rose-700">
              {simboloCuenta}{' '}
              {resumen.totalEgresos.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Variación neta: </span>
            <span className="font-semibold tabular-nums text-slate-900">
              {simboloCuenta}{' '}
              {resumen.saldoNeto.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white text-slate-700"
          >
            <option value="TODOS">Todos los tipos</option>
            <option value="INGRESO">Ingresos / Depósitos</option>
            <option value="EGRESO">Egresos / Giros</option>
            <option value="COMISION">Comisiones</option>
            <option value="ITF">ITF</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar glosa u operación…"
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white text-slate-800 w-52 focus:outline-none focus:border-slate-500"
            />
          </div>

          <button
            type="button"
            onClick={() => movimientosQuery.refetch()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white text-slate-700 hover:bg-slate-50"
            title="Actualizar desde base de datos"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${movimientosQuery.isFetching ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabla de verificación (solo lectura, sin digitación ni conciliación) */}
      <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-black/[0.08] bg-white">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-black/[0.08] text-slate-500 text-left bg-slate-50/40">
              <th className="py-2.5 px-3 font-medium">Fecha</th>
              <th className="py-2.5 px-3 font-medium">Tipo</th>
              <th className="py-2.5 px-3 font-medium">N° Operación</th>
              <th className="py-2.5 px-3 font-medium">Medio Pago</th>
              <th className="py-2.5 px-3 font-medium">Glosa / Descripción</th>
              <th className="py-2.5 px-3 font-medium text-right">
                {formato === '1.2' ? 'Depósito (Debe)' : 'Entrada (Debe)'}
              </th>
              <th className="py-2.5 px-3 font-medium text-right">
                {formato === '1.2' ? 'Giro (Haber)' : 'Salida (Haber)'}
              </th>
              <th className="py-2.5 px-3 font-medium text-right">Saldo Acum.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.06]">
            {movimientosQuery.isLoading ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400">
                  Cargando movimientos persistidos…
                </td>
              </tr>
            ) : movimientosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400">
                  No se encontraron movimientos para {cuentaActiva?.banco || 'la cuenta'} en {rangoEfectivo.descripcion}.
                </td>
              </tr>
            ) : (
              (() => {
                let saldoAcum = 0;
                return movimientosFiltrados.map((m) => {
                  const monto = Number(m.importe || 0);
                  const debe = esMovimientoIngreso(m) ? monto : 0;
                  const haber = esMovimientoEgreso(m) ? monto : 0;
                  saldoAcum += debe - haber;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {formatearFechaCorta(m.fecha)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-[11px] font-medium text-slate-700">{m.tipo}</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {m.numeroOperacion || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {m.medioPago || (formato === '1.2' ? '003' : '008')}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 max-w-md truncate" title={m.glosa}>
                        {m.glosa || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                        {debe > 0
                          ? `${simboloCuenta} ${debe.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                        {haber > 0
                          ? `${simboloCuenta} ${haber.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {simboloCuenta}{' '}
                        {saldoAcum.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                });
              })()
            )}
          </tbody>
        </table>
      </div>

      {/* Visor oficial PDF / XLSX con encabezado sticky */}
      {definicionVisor && (
        <VisorReporteModal
          isOpen={Boolean(definicionVisor)}
          onClose={() => setDefinicionVisor(null)}
          definicion={definicionVisor}
        />
      )}
    </div>
  );
};
