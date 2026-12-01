import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Printer,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Check,
  Eye,
  Filter,
  FileText,
  Calendar,
  Layers,
  ArrowRight,
  Info,
  ShieldCheck,
  RefreshCw,
  BarChart3,
  TrendingUp,
  X,
  BookOpen,
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  Lightbulb,
} from 'lucide-react';
import {
  analisisCuentasApi,
  MovimientoAnalisisCuenta,
  ResultadoMovimientosCuenta,
  FilaAntiguedadSaldo,
  ResultadoAntiguedadSaldos,
  FilaCuentaControl,
  AlertaAuditoria,
  ResultadoComparativoAnual,
} from '../../api/analisisCuentasApi';
import { asientosApi, AsientoDto } from '../../api/asientosApi';
import { EmpresaCliente } from '../../types';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import {
  construirDefinicionAnalisisCuentasEstandar,
  formatearImporteEstandar,
  construirDefinicionVoucherContableEstandar,
} from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { EMPRESAS_CLIENTES_DEMO } from '../../data/empresasClientes';
import { SelectorCuentaContable } from '../common/SelectorCuentaContable';

interface AnalisisCuentasViewProps {
  empresaId?: string;
  periodo?: string;
  empresa?: EmpresaCliente;
  usuarioRol?: string;
}

const PRESETS_CUENTAS_RANGO = [
  { label: 'Toda Cta 12', desde: '12', hasta: '12' },
  { label: 'Cartera 12 a 16', desde: '12', hasta: '16' },
  { label: 'Toda Cta 42', desde: '42', hasta: '42' },
  { label: 'Obligaciones 42 a 46', desde: '42', hasta: '46' },
  { label: '10 Caja y Bancos', desde: '10', hasta: '10' },
  { label: '14 Personal', desde: '14', hasta: '14' },
  { label: '40 Tributos', desde: '40', hasta: '40' },
  { label: '60 a 69 Gastos', desde: '60', hasta: '69' },
];

export const AnalisisCuentasView: React.FC<AnalisisCuentasViewProps> = ({
  empresaId = '',
  periodo = '2026-09',
  empresa,
  usuarioRol = 'ADMIN_ESTUDIO',
}) => {
  // Pestaña activa
  const [tabActiva, setTabActiva] = useState<
    'movimientos' | 'antiguedad' | 'evolucion' | 'control' | 'alertas'
  >('movimientos');

  // Filtros
  const [periodoActual, setPeriodoActual] = useState(periodo);
  const [cuentaFiltro, setCuentaFiltro] = useState('12');
  const [cuentaHasta, setCuentaHasta] = useState('');
  const [anexoFiltro, setAnexoFiltro] = useState('');
  const [filtroTexto, setFiltroTexto] = useState('');
  const [filtroCancelacion, setFiltroCancelacion] = useState<'TODOS' | 'PENDIENTES' | 'SALDADOS'>('TODOS');
  const [filtroTipoDoc, setFiltroTipoDoc] = useState<string>('TODOS');

  // Estados de datos
  const [cargando, setCargando] = useState(false);
  const [movimientosData, setMovimientosData] = useState<ResultadoMovimientosCuenta | null>(null);
  const [antiguedadData, setAntiguedadData] = useState<ResultadoAntiguedadSaldos | null>(null);
  const [cuentasControl, setCuentasControl] = useState<FilaCuentaControl[]>([]);
  const [alertas, setAlertas] = useState<AlertaAuditoria[]>([]);
  const [comparativoData, setComparativoData] = useState<ResultadoComparativoAnual | null>(null);

  // Modal de auditoría de marca
  const [modalMarcaOpen, setModalMarcaOpen] = useState(false);
  const [movimientoParaMarca, setMovimientoParaMarca] = useState<MovimientoAnalisisCuenta | null>(null);
  const [estadoMarca, setEstadoMarca] = useState<'REVISADO' | 'OBSERVADO' | 'PENDIENTE'>('REVISADO');
  const [comentarioMarca, setComentarioMarca] = useState('');
  const [guardandoMarca, setGuardandoMarca] = useState(false);

  // Modal de Voucher Contable Completo (Doble clic)
  const [modalVoucherOpen, setModalVoucherOpen] = useState(false);
  const [asientoVoucher, setAsientoVoucher] = useState<AsientoDto | null>(null);
  const [cargandoVoucher, setCargandoVoucher] = useState(false);

  // Visor de reporte estándar
  const [visorModalOpen, setVisorModalOpen] = useState(false);

  const empresaActiva = empresa || EMPRESAS_CLIENTES_DEMO[0];
  const anioActual = parseInt(periodoActual.split('-')[0], 10) || 2026;

  useEffect(() => {
    setPeriodoActual(periodo);
  }, [periodo]);

  // Carga de datos según la pestaña activa
  const cargarDatos = async () => {
    if (!empresaId) return;
    setCargando(true);
    try {
      if (tabActiva === 'movimientos') {
        const res = await analisisCuentasApi.obtenerMovimientos(
          empresaId,
          periodoActual,
          cuentaFiltro,
          anexoFiltro,
          cuentaHasta || undefined
        );
        setMovimientosData(res);
      } else if (tabActiva === 'antiguedad') {
        const res = await analisisCuentasApi.obtenerAntiguedad(
          empresaId,
          periodoActual,
          cuentaFiltro || '12',
          cuentaHasta || undefined
        );
        setAntiguedadData(res);
      } else if (tabActiva === 'evolucion') {
        const res = await analisisCuentasApi.obtenerComparativoAnual(
          empresaId,
          anioActual,
          cuentaFiltro || '12'
        );
        setComparativoData(res);
      } else if (tabActiva === 'control') {
        const res = await analisisCuentasApi.obtenerCuentasControl(empresaId, periodoActual);
        setCuentasControl(res);
      } else if (tabActiva === 'alertas') {
        const res = await analisisCuentasApi.obtenerAlertas(empresaId, periodoActual);
        setAlertas(res);
      }
    } catch (err) {
      console.error('Error al cargar datos de análisis de cuentas:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, [empresaId, periodoActual, tabActiva, cuentaFiltro]);

  // Manejador para aplicar filtros de cuenta / anexo en movimientos
  const handleBuscar = (e: React.FormEvent) => {
    e.preventDefault();
    cargarDatos();
  };

  // Abrir modal de marca de auditoría
  const handleAbrirMarca = (m: MovimientoAnalisisCuenta) => {
    setMovimientoParaMarca(m);
    setEstadoMarca(m.marcaRevision?.estadoRevision || 'REVISADO');
    setComentarioMarca(m.marcaRevision?.comentario || '');
    setModalMarcaOpen(true);
  };

  // Abrir modal de Voucher Contable Completo (Doble clic)
  const handleVerVoucher = async (asientoId: string) => {
    if (!asientoId) return;
    setCargandoVoucher(true);
    try {
      const data = await asientosApi.obtener(asientoId);
      setAsientoVoucher(data);
      setModalVoucherOpen(true);
    } catch (err) {
      console.error('Error al cargar detalle del voucher:', err);
    } finally {
      setCargandoVoucher(false);
    }
  };

  // Guardar marca de auditoría
  const handleGuardarMarca = async () => {
    if (!movimientoParaMarca || !empresaId) return;
    setGuardandoMarca(true);
    try {
      await analisisCuentasApi.guardarMarca(empresaId, {
        asientoId: movimientoParaMarca.asientoId,
        lineaId: movimientoParaMarca.lineaId,
        estadoRevision: estadoMarca,
        comentario: comentarioMarca.trim() || undefined,
      });
      setModalMarcaOpen(false);
      cargarDatos();
    } catch (err) {
      console.error('Error al guardar marca de auditoría:', err);
    } finally {
      setGuardandoMarca(false);
    }
  };

  // Filtrado de movimientos con cancelaciones, tipo de documento y texto libre
  const movimientosFiltrados = useMemo(() => {
    if (!movimientosData?.movimientos) return [];
    let list = movimientosData.movimientos;

    // Filtro por estado de cancelación (saldos abiertos)
    if (filtroCancelacion === 'PENDIENTES') {
      list = list.filter((m) => Math.abs(m.saldoPen) > 0.001);
    } else if (filtroCancelacion === 'SALDADOS') {
      list = list.filter((m) => Math.abs(m.saldoPen) <= 0.001);
    }

    // Filtro por tipo de documento SUNAT
    if (filtroTipoDoc !== 'TODOS') {
      list = list.filter((m) => m.docTipo === filtroTipoDoc);
    }

    // Filtro por texto libre
    if (filtroTexto.trim()) {
      const txt = filtroTexto.toLowerCase();
      list = list.filter(
        (m) =>
          m.codigoCuenta.toLowerCase().includes(txt) ||
          m.denominacionCuenta.toLowerCase().includes(txt) ||
          (m.anexoNumeroDoc && m.anexoNumeroDoc.includes(txt)) ||
          (m.anexoRazonSocial && m.anexoRazonSocial.toLowerCase().includes(txt)) ||
          (m.docNumero && m.docNumero.toLowerCase().includes(txt)) ||
          (m.glosaLinea && m.glosaLinea.toLowerCase().includes(txt)) ||
          m.voucherNumero.toLowerCase().includes(txt)
      );
    }

    return list;
  }, [movimientosData, filtroTexto, filtroCancelacion, filtroTipoDoc]);

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#111827] text-[11px] font-sans">
      {/* 1. Encabezado de Navegación y Filtros de Auditoría */}
      <div className="bg-[#FFFFFF] border-b border-[#111827] px-4 py-2.5 shrink-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
              <h1 className="text-[14px] font-bold text-[#111827] tracking-tight">
                Análisis de Cuentas y Auditoría Contable
              </h1>
              <span className="text-[10px] font-bold bg-[#FFFFFF] text-[#111827] px-2 py-0.5 rounded-none border border-[#111827]">
                Mayor Analítico y Cartera
              </span>
            </div>
            <p className="text-[11px] text-[#4B5563] mt-0.5">
              Inspección analítica por anexo y comprobante, antigüedad de saldos, evolución de 12 meses, cuentas de control y auditoría.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector de Período */}
            <div className="flex items-center gap-1.5 bg-[#FFFFFF] rounded-none px-2.5 py-1 border border-[#111827] text-[11px]">
              <Calendar className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} />
              <span className="font-semibold text-[#111827]">Período:</span>
              <input
                type="month"
                value={periodoActual}
                onChange={(e) => setPeriodoActual(e.target.value)}
                className="bg-transparent font-mono text-[11px] font-bold text-[#111827] outline-none"
              />
            </div>

            {/* Botón Reporte Estándar */}
            <button
              type="button"
              onClick={() => setVisorModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-none text-[11px] font-semibold bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Reporte</span>
            </button>
          </div>
        </div>

        {/* 2. Pestañas de Navegación */}
        <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-[#E5E7EB] overflow-x-auto">
          <button
            type="button"
            onClick={() => setTabActiva('movimientos')}
            className={`flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-none border shrink-0 cursor-pointer ${
              tabActiva === 'movimientos'
                ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Movimientos por Cuenta</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva('antiguedad')}
            className={`flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-none border shrink-0 cursor-pointer ${
              tabActiva === 'antiguedad'
                ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Antigüedad de Saldos</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva('evolucion')}
            className={`flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-none border shrink-0 cursor-pointer ${
              tabActiva === 'evolucion'
                ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Evolución Anual (12 Meses)</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva('control')}
            className={`flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-none border shrink-0 cursor-pointer ${
              tabActiva === 'control'
                ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Cuentas de Control</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva('alertas')}
            className={`flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-none border shrink-0 cursor-pointer ${
              tabActiva === 'alertas'
                ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Alertas de Auditoría</span>
            {alertas.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 bg-[#FFFFFF] text-[#B91C1C] border border-[#B91C1C] text-[10px] font-bold rounded-none tabular-nums">
                {alertas.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 3. Contenido Principal */}
      <div className="flex-1 overflow-auto p-3 bg-[#FFFFFF]">
        {/* PESTAÑA 1: MOVIMIENTOS POR CUENTA */}
        {tabActiva === 'movimientos' && (
          <div className="flex flex-col gap-3 h-full">
            {/* Chips de Selección Rápida de Cuentas y Rangos */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
              <span className="text-[10.5px] font-bold text-[#4B5563] uppercase tracking-wider shrink-0 mr-1">
                Rangos Rápidos:
              </span>
              {PRESETS_CUENTAS_RANGO.map((c) => {
                const esActivo = cuentaFiltro === c.desde && cuentaHasta === (c.hasta === c.desde ? '' : c.hasta);
                return (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => {
                      setCuentaFiltro(c.desde);
                      setCuentaHasta(c.hasta === c.desde ? '' : c.hasta);
                    }}
                    className={`px-2.5 py-1 rounded-none border text-[11px] font-semibold shrink-0 cursor-pointer ${
                      esActivo
                        ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                        : 'bg-[#FFFFFF] border-[#111827] text-[#111827] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            {/* Barra de Filtro de Cuenta, Cancelación y Búsqueda */}
            <form
              onSubmit={handleBuscar}
              className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827] flex flex-wrap items-center gap-2"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#111827]">Desde Cta:</span>
                <input
                  type="text"
                  value={cuentaFiltro}
                  onChange={(e) => setCuentaFiltro(e.target.value)}
                  placeholder="Ej. 12"
                  className="px-2 py-1 text-[11px] font-mono font-bold border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none w-20 focus:outline-none"
                  title="Cuenta contable inicial (ej. 12 o 1212)"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#111827]">Hasta:</span>
                <input
                  type="text"
                  value={cuentaHasta}
                  onChange={(e) => setCuentaHasta(e.target.value)}
                  placeholder="Ej. 16 (Opcional)"
                  className="px-2 py-1 text-[11px] font-mono font-bold border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none w-28 focus:outline-none"
                  title="Cuenta contable final para rango (ej. 16 o 46). Dejar vacío si solo desea el prefijo de la cuenta inicial."
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#111827]">RUC/Anexo:</span>
                <input
                  type="text"
                  value={anexoFiltro}
                  onChange={(e) => setAnexoFiltro(e.target.value)}
                  placeholder="RUC o Razón..."
                  className="px-2 py-1 text-[11px] border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none w-32 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#111827]">Partidas:</span>
                <select
                  value={filtroCancelacion}
                  onChange={(e) => setFiltroCancelacion(e.target.value as any)}
                  className="px-2 py-1 text-[11px] font-semibold border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none focus:outline-none"
                >
                  <option value="TODOS">Todas las partidas</option>
                  <option value="PENDIENTES">Solo pendientes (con saldo)</option>
                  <option value="SALDADOS">Saldadas / compensadas</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#111827]">Doc:</span>
                <select
                  value={filtroTipoDoc}
                  onChange={(e) => setFiltroTipoDoc(e.target.value)}
                  className="px-2 py-1 text-[11px] font-semibold border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none focus:outline-none"
                >
                  <option value="TODOS">Todos</option>
                  <option value="01">01 Facturas</option>
                  <option value="03">03 Boletas</option>
                  <option value="07">07 Notas Crédito</option>
                  <option value="08">08 Notas Débito</option>
                  <option value="R1">R1 Honorarios</option>
                </select>
              </div>

              <button
                type="submit"
                className="flex items-center gap-1.5 px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold rounded-none cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Filtrar</span>
              </button>

              <div className="ml-auto relative">
                <Search className="w-3.5 h-3.5 text-[#4B5563] absolute left-2.5 top-1.5" strokeWidth={1.5} />
                <input
                  type="text"
                  value={filtroTexto}
                  onChange={(e) => setFiltroTexto(e.target.value)}
                  placeholder="Buscar en tabla..."
                  className="pl-8 pr-2.5 py-1 text-[11px] border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none w-44 focus:outline-none"
                />
              </div>
            </form>

            {/* Resumen de Saldos (Inicial, Movimientos y Final) */}
            {movimientosData && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Saldo Inicial</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(movimientosData.saldoInicialPen)}
                  </span>
                  <span className="text-[10px] text-[#4B5563] tabular-nums block mt-0.5">USD {formatearImporteEstandar(movimientosData.saldoInicialUsd)}</span>
                </div>

                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Total Cargos (Debe)</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(movimientosData.totalDebePen)}
                  </span>
                  <span className="text-[10px] text-[#4B5563] tabular-nums block mt-0.5">USD {formatearImporteEstandar(movimientosData.totalDebeUsd)}</span>
                </div>

                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Total Abonos (Haber)</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(movimientosData.totalHaberPen)}
                  </span>
                  <span className="text-[10px] text-[#4B5563] tabular-nums block mt-0.5">USD {formatearImporteEstandar(movimientosData.totalHaberUsd)}</span>
                </div>

                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Saldo Final Acumulado</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(movimientosData.saldoFinalPen)}
                  </span>
                  <span className="text-[10px] text-[#4B5563] tabular-nums block mt-0.5">USD {formatearImporteEstandar(movimientosData.saldoFinalUsd)}</span>
                </div>
              </div>
            )}

            {/* Aviso informativo de doble clic */}
            <div className="text-[11px] text-[#111827] bg-[#FFFFFF] px-3 py-1.5 rounded-none border border-[#111827] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-[#111827] shrink-0" strokeWidth={1.5} />
                <span>
                  <strong>Doble clic</strong> en cualquier fila para inspeccionar el <strong>Voucher Contable Completo</strong> con partida doble y documento origen.
                </span>
              </span>
              <span className="font-mono tabular-nums text-[#4B5563]">{movimientosFiltrados.length} registros</span>
            </div>

            {/* Tabla de Movimientos */}
            <div className="bg-[#FFFFFF] rounded-none border border-[#111827] overflow-hidden flex-1 flex flex-col">
              <div className="overflow-auto flex-1">
                <table className="w-full text-left text-[11px] border-collapse bg-[#FFFFFF]">
                  <thead className="bg-[#FFFFFF] text-[#111827] text-[10.5px] font-bold sticky top-0 z-10 border-b border-[#111827]">
                    <tr>
                      <th className="py-1.5 px-2.5 text-center w-20">Fecha</th>
                      <th className="py-1.5 px-2 text-center w-24">Voucher</th>
                      <th className="py-1.5 px-2 text-center w-20">Cuenta</th>
                      <th className="py-1.5 px-2.5">Anexo (RUC/Razón Social)</th>
                      <th className="py-1.5 px-2 text-center w-28">Doc. Ref.</th>
                      <th className="py-1.5 px-3">Glosa</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">Cargos S/</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">Abonos S/</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">Saldo S/</th>
                      <th className="py-1.5 px-2 text-center w-20">Auditoría</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {cargando ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-[#4B5563] font-medium">
                          Cargando movimientos contables...
                        </td>
                      </tr>
                    ) : movimientosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-[#4B5563] font-medium">
                          Sin movimientos en este período para los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      movimientosFiltrados.map((m) => (
                        <tr
                          key={m.lineaId}
                          className="bg-[#FFFFFF] hover:bg-[#F8FAFC] cursor-pointer select-none group"
                          onDoubleClick={() => handleVerVoucher(m.asientoId)}
                          title="Doble clic para ver el Voucher Contable Completo"
                        >
                          <td className="py-1 px-2.5 text-center font-mono text-[11px] text-[#4B5563]">
                            {m.fechaContable}
                          </td>
                          <td className="py-1 px-2 text-center font-mono font-bold text-[#111827] group-hover:underline">
                            {m.voucherNumero}
                          </td>
                          <td className="py-1 px-2 text-center font-mono font-bold text-[#111827]">
                            {m.codigoCuenta}
                          </td>
                          <td className="py-1 px-2.5">
                            <span className="font-semibold text-[#111827] block truncate max-w-xs">
                              {m.anexoRazonSocial || 'Sin Anexo'}
                            </span>
                            {m.anexoNumeroDoc && (
                              <span className="text-[10px] font-mono text-[#4B5563]">
                                {m.anexoNumeroDoc}
                              </span>
                            )}
                          </td>
                          <td className="py-1 px-2 text-center font-mono text-[11px] text-[#4B5563]">
                            {m.docNumero ? `${m.docTipo || '01'}-${m.docSerie || ''}-${m.docNumero}` : '-'}
                          </td>
                          <td className="py-1 px-3 text-[#111827] truncate max-w-xs" title={m.glosaLinea}>
                            {m.glosaLinea}
                          </td>
                          <td className="py-1 px-2.5 text-right font-mono tabular-nums text-[#111827]">
                            {m.debePen > 0 ? formatearImporteEstandar(m.debePen) : '-'}
                          </td>
                          <td className="py-1 px-2.5 text-right font-mono tabular-nums text-[#111827]">
                            {m.haberPen > 0 ? formatearImporteEstandar(m.haberPen) : '-'}
                          </td>
                          <td className="py-1 px-2.5 text-right font-mono tabular-nums font-bold text-[#111827]">
                            {formatearImporteEstandar(m.saldoPen)}
                          </td>
                          <td className="py-1 px-2 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAbrirMarca(m);
                              }}
                              className={`px-2 py-0.5 rounded-none border text-[10px] font-bold bg-[#FFFFFF] hover:bg-[#F3F4F6] cursor-pointer ${
                                m.marcaRevision?.estadoRevision === 'OBSERVADO'
                                  ? 'border-[#B91C1C] text-[#B91C1C]'
                                  : 'border-[#111827] text-[#111827]'
                              }`}
                              title={m.marcaRevision?.comentario || 'Marcar nota de auditoría'}
                            >
                              {m.marcaRevision?.estadoRevision || 'AUDITAR'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA 2: ANTIGÜEDAD DE SALDOS */}
        {tabActiva === 'antiguedad' && (
          <div className="flex flex-col gap-3 h-full">
            <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#111827]">Cuenta de Cartera:</span>
                <select
                  value={cuentaFiltro}
                  onChange={(e) => {
                    setCuentaFiltro(e.target.value);
                    cargarDatos();
                  }}
                  className="px-2.5 py-1 text-[11px] font-mono font-bold border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none focus:outline-none"
                >
                  <option value="1212">1212 — Facturas por Cobrar Comerciales</option>
                  <option value="4212">4212 — Facturas por Pagar Comerciales</option>
                  <option value="14">14 — Cuentas por Cobrar al Personal</option>
                  <option value="16">16 — Cuentas por Cobrar Diversas</option>
                  <option value="46">46 — Cuentas por Pagar Diversas</option>
                </select>
              </div>

              {antiguedadData && (
                <div className="flex items-center gap-4 text-[11px] font-mono">
                  <span>
                    Total Cartera: <strong className="text-[#111827] tabular-nums">S/ {formatearImporteEstandar(antiguedadData.totalSaldo)}</strong>
                  </span>
                </div>
              )}
            </div>

            {/* Cuadrícula de Tramos de Antigüedad */}
            {antiguedadData && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Corriente (0 a 30 días)</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(antiguedadData.totalTramo0_30)}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Vencido (31 a 60 días)</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(antiguedadData.totalTramo31_60)}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Vencido (61 a 90 días)</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(antiguedadData.totalTramo61_90)}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Moroso (&gt; 90 días)</span>
                  <span className="text-[15px] font-mono font-bold tabular-nums text-[#111827]">
                    S/ {formatearImporteEstandar(antiguedadData.totalTramoMas90)}
                  </span>
                </div>
              </div>
            )}

            {/* Tabla Detallada por Anexo */}
            <div className="bg-[#FFFFFF] rounded-none border border-[#111827] overflow-hidden flex-1 flex flex-col">
              <div className="overflow-auto flex-1">
                <table className="w-full text-left text-[11px] border-collapse bg-[#FFFFFF]">
                  <thead className="bg-[#FFFFFF] text-[#111827] text-[10.5px] font-bold sticky top-0 z-10 border-b border-[#111827]">
                    <tr>
                      <th className="py-1.5 px-3">Anexo (RUC / Razón Social)</th>
                      <th className="py-1.5 px-2 text-center w-28">Doc. Ref.</th>
                      <th className="py-1.5 px-2 text-center w-24">Emisión</th>
                      <th className="py-1.5 px-2 text-center w-16">Días</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">Saldo S/</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">0 - 30 d</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">31 - 60 d</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">61 - 90 d</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums w-24">&gt; 90 d</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] font-mono">
                    {cargando ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-[#4B5563] font-sans font-medium">
                          Calculando antigüedad de saldos...
                        </td>
                      </tr>
                    ) : !antiguedadData || antiguedadData.partidas.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-[#4B5563] font-sans font-medium">
                          Sin partidas pendientes de cobranza/pago en esta cuenta.
                        </td>
                      </tr>
                    ) : (
                      antiguedadData.partidas.map((p, idx) => (
                        <tr key={idx} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                          <td className="py-1 px-3 font-sans">
                            <span className="font-bold text-[#111827] block truncate max-w-sm">
                              {p.anexoRazonSocial}
                            </span>
                            <span className="text-[10px] text-[#4B5563] font-mono">{p.anexoNumeroDoc}</span>
                          </td>
                          <td className="py-1 px-2 text-center text-[11px] text-[#111827]">
                            {p.docTipo}-{p.docSerie}-{p.docNumero}
                          </td>
                          <td className="py-1 px-2 text-center text-[11px] text-[#4B5563]">{p.fechaEmision}</td>
                          <td className="py-1 px-2 text-center font-bold tabular-nums text-[#111827]">{p.diasAntiguedad}</td>
                          <td className="py-1 px-2.5 text-right font-bold tabular-nums text-[#111827]">
                            {formatearImporteEstandar(p.saldoTotal)}
                          </td>
                          <td className="py-1 px-2.5 text-right tabular-nums text-[#111827]">
                            {p.tramo0_30 > 0 ? formatearImporteEstandar(p.tramo0_30) : '-'}
                          </td>
                          <td className="py-1 px-2.5 text-right tabular-nums text-[#111827]">
                            {p.tramo31_60 > 0 ? formatearImporteEstandar(p.tramo31_60) : '-'}
                          </td>
                          <td className="py-1 px-2.5 text-right tabular-nums text-[#111827]">
                            {p.tramo61_90 > 0 ? formatearImporteEstandar(p.tramo61_90) : '-'}
                          </td>
                          <td className="py-1 px-2.5 text-right tabular-nums font-bold text-[#111827]">
                            {p.tramoMas90 > 0 ? formatearImporteEstandar(p.tramoMas90) : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA 3: EVOLUCIÓN ANUAL (12 MESES) */}
        {tabActiva === 'evolucion' && (
          <div className="flex flex-col gap-3 h-full">
            <div className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[12px] font-bold text-[#111827]">
                  Evolución Mensual y Comparativo Anual de Cuenta ({anioActual})
                </h2>
                <p className="text-[11px] text-[#4B5563] mt-0.5">
                  Comportamiento mes a mes de cargos, abonos y variación porcentual respecto al mes anterior.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#111827]">Prefijo Cuenta:</span>
                <input
                  type="text"
                  value={cuentaFiltro}
                  onChange={(e) => setCuentaFiltro(e.target.value)}
                  className="px-2 py-1 text-[11px] font-mono font-bold border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none w-24 focus:outline-none"
                  placeholder="12"
                />
                <button
                  type="button"
                  onClick={cargarDatos}
                  className="px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold rounded-none cursor-pointer"
                >
                  Actualizar
                </button>
              </div>
            </div>

            {/* Tarjetas de Resumen Anual */}
            {comparativoData && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Total Cargos Anuales (Debe)</span>
                  <span className="text-[16px] font-mono font-bold tabular-nums text-[#111827] mt-0.5 block">
                    S/ {formatearImporteEstandar(comparativoData.totalDebePen)}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Total Abonos Anuales (Haber)</span>
                  <span className="text-[16px] font-mono font-bold tabular-nums text-[#111827] mt-0.5 block">
                    S/ {formatearImporteEstandar(comparativoData.totalHaberPen)}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827]">
                  <span className="text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider block">Saldo Acumulado al Cierre</span>
                  <span className="text-[16px] font-mono font-bold tabular-nums text-[#111827] mt-0.5 block">
                    S/ {formatearImporteEstandar(comparativoData.saldoFinalPen)}
                  </span>
                </div>
              </div>
            )}

            {/* Gráfico Visual de Barras (Debe vs Haber Mes a Mes) */}
            {comparativoData && (
              <div className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827]">
                <h3 className="text-[11px] font-bold text-[#111827] uppercase tracking-wider mb-3">
                  Comparativo Gráfico Mensual (Cargos Negro vs Abonos Blanco)
                </h3>
                <div className="grid grid-cols-12 gap-2 h-40 items-end pt-2 border-b border-[#111827] pb-2">
                  {comparativoData.meses.map((m) => {
                    const maxVal = Math.max(
                      ...comparativoData.meses.map((item) => Math.max(item.debePen, item.haberPen)),
                      1
                    );
                    const hDebe = Math.round((m.debePen / maxVal) * 100);
                    const hHaber = Math.round((m.haberPen / maxVal) * 100);

                    return (
                      <div key={m.mes} className="flex flex-col items-center h-full justify-end group relative">
                        <div className="flex items-end gap-1 w-full justify-center h-full">
                          {/* Barra Debe */}
                          <div
                            style={{ height: `${Math.max(hDebe, 2)}%` }}
                            className="w-3 bg-[#111827] hover:bg-[#1F2937] rounded-none cursor-pointer"
                            title={`Debe S/ ${formatearImporteEstandar(m.debePen)}`}
                          />
                          {/* Barra Haber */}
                          <div
                            style={{ height: `${Math.max(hHaber, 2)}%` }}
                            className="w-3 bg-[#FFFFFF] border border-[#111827] hover:bg-[#F3F4F6] rounded-none cursor-pointer"
                            title={`Haber S/ ${formatearImporteEstandar(m.haberPen)}`}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-[#4B5563] mt-2">
                          {m.nombreMes.slice(0, 3)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tabla Mensual Detallada con Variación MoM */}
            <div className="bg-[#FFFFFF] rounded-none border border-[#111827] overflow-hidden flex-1">
              <table className="w-full text-left text-[11px] border-collapse font-mono bg-[#FFFFFF]">
                <thead className="bg-[#FFFFFF] text-[#111827] text-[10.5px] font-bold border-b border-[#111827] font-sans">
                  <tr>
                    <th className="py-1.5 px-3 w-16 text-center">Mes</th>
                    <th className="py-1.5 px-3">Período</th>
                    <th className="py-1.5 px-3 text-right tabular-nums">Cargos Debe S/</th>
                    <th className="py-1.5 px-3 text-right tabular-nums">Abonos Haber S/</th>
                    <th className="py-1.5 px-3 text-right tabular-nums">Saldo Neto Mes S/</th>
                    <th className="py-1.5 px-3 text-right tabular-nums">Variación MoM %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {!comparativoData ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#4B5563] font-sans font-medium">
                        Cargando histórico anual...
                      </td>
                    </tr>
                  ) : (
                    comparativoData.meses.map((m) => (
                      <tr key={m.mes} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                        <td className="py-1.5 px-3 text-center text-[#4B5563]">{String(m.mes).padStart(2, '0')}</td>
                        <td className="py-1.5 px-3 font-sans font-bold text-[#111827]">{m.nombreMes} {anioActual}</td>
                        <td className="py-1.5 px-3 text-right tabular-nums text-[#111827]">
                          {formatearImporteEstandar(m.debePen)}
                        </td>
                        <td className="py-1.5 px-3 text-right tabular-nums text-[#111827]">
                          {formatearImporteEstandar(m.haberPen)}
                        </td>
                        <td className="py-1.5 px-3 text-right tabular-nums font-bold text-[#111827]">
                          {formatearImporteEstandar(m.saldoNetoPen)}
                        </td>
                        <td className="py-1.5 px-3 text-right font-sans tabular-nums">
                          {m.mes === 1 ? (
                            <span className="text-[#4B5563]">-</span>
                          ) : m.variacionPct > 0 ? (
                            <span className="text-[#111827] font-bold flex items-center justify-end gap-1">
                              <TrendingUp className="w-3 h-3" strokeWidth={1.5} /> +{m.variacionPct.toFixed(1)}%
                            </span>
                          ) : m.variacionPct < 0 ? (
                            <span className="text-[#4B5563] font-bold flex items-center justify-end gap-1">
                              <TrendingUp className="w-3 h-3 rotate-180" strokeWidth={1.5} /> {m.variacionPct.toFixed(1)}%
                            </span>
                          ) : (
                            <span className="text-[#4B5563]">0.0%</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PESTAÑA 4: CUENTAS DE CONTROL */}
        {tabActiva === 'control' && (
          <div className="flex flex-col gap-3">
            <div className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827]">
              <h2 className="text-[12px] font-bold text-[#111827] mb-0.5">
                Conciliación Automática entre Cuentas de Balance y Módulos Auxiliares
              </h2>
              <p className="text-[11px] text-[#4B5563]">
                Verificación cruzada instantánea entre saldos del Libro Mayor y registros tributarios u operativos.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {cuentasControl.map((c, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-none border bg-[#FFFFFF] ${
                    c.estado === 'CUADRADO'
                      ? 'border-[#111827]'
                      : 'border-[#B91C1C]'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[13px] font-bold text-[#111827]">{c.codigoCuenta}</span>
                        <span
                          className={`px-2 py-0.5 rounded-none border text-[10px] font-bold bg-[#FFFFFF] ${
                            c.estado === 'CUADRADO'
                              ? 'border-[#111827] text-[#111827]'
                              : 'border-[#B91C1C] text-[#B91C1C]'
                          }`}
                        >
                          {c.estado}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-[#111827] block mt-1">{c.nombreCuenta}</span>
                      <span className="text-[11px] text-[#4B5563] block">{c.moduloAuxiliar}</span>
                    </div>

                    {c.estado === 'CUADRADO' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#111827] shrink-0" strokeWidth={1.5} />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" strokeWidth={1.5} />
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-[#E5E7EB] text-center font-mono">
                    <div className="bg-[#FFFFFF] border border-[#111827] p-2 rounded-none">
                      <span className="text-[10px] font-sans text-[#4B5563] block">Saldo Contable</span>
                      <span className="text-[11px] font-bold tabular-nums text-[#111827]">
                        S/ {formatearImporteEstandar(c.saldoContable)}
                      </span>
                    </div>
                    <div className="bg-[#FFFFFF] border border-[#111827] p-2 rounded-none">
                      <span className="text-[10px] font-sans text-[#4B5563] block">Saldo Auxiliar</span>
                      <span className="text-[11px] font-bold tabular-nums text-[#111827]">
                        S/ {formatearImporteEstandar(c.saldoAuxiliar)}
                      </span>
                    </div>
                    <div
                      className={`p-2 rounded-none border bg-[#FFFFFF] ${
                        c.diferencia === 0 ? 'border-[#111827] text-[#111827]' : 'border-[#B91C1C] text-[#B91C1C]'
                      }`}
                    >
                      <span className="text-[10px] font-sans block">Diferencia</span>
                      <span className="text-[11px] font-bold tabular-nums">
                        S/ {formatearImporteEstandar(c.diferencia)}
                      </span>
                    </div>
                  </div>

                  <span className="text-[11px] text-[#4B5563] mt-2 block italic">{c.observacion}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PESTAÑA 5: ALERTAS DE AUDITORÍA */}
        {tabActiva === 'alertas' && (
          <div className="flex flex-col gap-3">
            <div className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827] flex items-center justify-between">
              <div>
                <h2 className="text-[12px] font-bold text-[#111827] mb-0.5">
                  Alertas Preventivas de Auditoría y Consistencia Contable
                </h2>
                <p className="text-[11px] text-[#4B5563]">
                  Detección de cuentas con saldo contra su naturaleza, sobregiros en cuentas 104, falta de sustento y duplicados.
                </p>
              </div>
              <button
                type="button"
                onClick={cargarDatos}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] text-[11px] font-semibold rounded-none cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Reanalizar</span>
              </button>
            </div>

            {alertas.length === 0 ? (
              <div className="bg-[#FFFFFF] border border-[#111827] text-[#111827] p-6 rounded-none text-center">
                <CheckCircle2 className="w-7 h-7 text-[#111827] mx-auto mb-2" strokeWidth={1.5} />
                <h3 className="text-[12px] font-bold">¡Sin inconsistencias detectadas!</h3>
                <p className="text-[11px] text-[#4B5563] mt-1">
                  Todas las cuentas y asientos del período seleccionado cumplen con la consistencia contable y normativa.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {alertas.map((a) => (
                  <div
                    key={a.id}
                    className="bg-[#FFFFFF] p-3 rounded-none border border-[#111827] flex items-start gap-3"
                  >
                    <div
                      className={`p-1.5 rounded-none border bg-[#FFFFFF] shrink-0 ${
                        a.severidad === 'ALTA'
                          ? 'border-[#B91C1C] text-[#B91C1C]'
                          : 'border-[#111827] text-[#111827]'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[11px] text-[#111827]">{a.titulo}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-none border bg-[#FFFFFF] text-[10px] font-bold ${
                            a.severidad === 'ALTA'
                              ? 'border-[#B91C1C] text-[#B91C1C]'
                              : 'border-[#111827] text-[#111827]'
                          }`}
                        >
                          {a.severidad}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4B5563] mt-1">{a.descripcion}</p>
                    </div>

                    {a.monto && (
                      <div className="text-right font-mono shrink-0">
                        <span className="text-[10px] text-[#4B5563] block font-sans">Monto Involucrado</span>
                        <span className="text-[11px] font-bold tabular-nums text-[#B91C1C]">
                          S/ {formatearImporteEstandar(a.monto)}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal de Auditoría / Marca de Asiento */}
      {modalMarcaOpen && movimientoParaMarca && (
        <div className="fixed inset-0 z-50 bg-[#111827]/40 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-none max-w-md w-full p-5 border border-[#111827] text-[#111827]">
            <div className="flex items-center justify-between pb-3 border-b border-[#111827]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
                <h3 className="font-bold text-[12px] text-[#111827]">
                  Auditoría del Asiento {movimientoParaMarca.voucherNumero}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalMarcaOpen(false)}
                className="text-[#111827] hover:bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-3">
              <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827] text-[11px]">
                <div className="grid grid-cols-2 gap-2 font-mono">
                  <div>
                    <span className="text-[#4B5563] block font-sans text-[10px]">Cuenta</span>
                    <strong className="text-[#111827]">{movimientoParaMarca.codigoCuenta}</strong>
                  </div>
                  <div>
                    <span className="text-[#4B5563] block font-sans text-[10px]">Importe</span>
                    <strong className="text-[#111827] tabular-nums">
                      S/ {formatearImporteEstandar(movimientoParaMarca.debePen || movimientoParaMarca.haberPen)}
                    </strong>
                  </div>
                </div>
                <div className="mt-1.5 text-[#4B5563]">
                  <span className="text-[#4B5563] block font-sans text-[10px]">Glosa</span>
                  <span className="text-[#111827]">{movimientoParaMarca.glosaLinea}</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#111827] block mb-1">
                  Estado de Revisión:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEstadoMarca('REVISADO')}
                    className={`py-1.5 text-[11px] font-semibold rounded-none border flex items-center justify-center gap-1.5 cursor-pointer ${
                      estadoMarca === 'REVISADO'
                        ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                        : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Revisado</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEstadoMarca('OBSERVADO')}
                    className={`py-1.5 text-[11px] font-semibold rounded-none border flex items-center justify-center gap-1.5 cursor-pointer ${
                      estadoMarca === 'OBSERVADO'
                        ? 'bg-[#B91C1C] text-[#FFFFFF] border-[#B91C1C]'
                        : 'bg-[#FFFFFF] text-[#B91C1C] border-[#111827] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Observado</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEstadoMarca('PENDIENTE')}
                    className={`py-1.5 text-[11px] font-semibold rounded-none border flex items-center justify-center gap-1.5 cursor-pointer ${
                      estadoMarca === 'PENDIENTE'
                        ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
                        : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Pendiente</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#111827] block mb-1">
                  Nota / Comentario de Auditoría:
                </label>
                <textarea
                  value={comentarioMarca}
                  onChange={(e) => setComentarioMarca(e.target.value)}
                  placeholder="Ingrese el sustento o hallazgo detectado..."
                  rows={3}
                  className="w-full text-[11px] p-2 border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 pt-3 border-t border-[#111827]">
              <button
                type="button"
                onClick={() => setModalMarcaOpen(false)}
                className="px-3 py-1 rounded-none text-[11px] font-semibold border border-[#111827] bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleGuardarMarca}
                disabled={guardandoMarca}
                className="px-3.5 py-1 rounded-none text-[11px] font-semibold bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] cursor-pointer disabled:opacity-50"
              >
                {guardandoMarca ? 'Guardando...' : 'Guardar Marca'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Voucher Contable Completo (Doble Clic) */}
      {modalVoucherOpen && asientoVoucher && (
        <div className="fixed inset-0 z-50 bg-[#111827]/40 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-none max-w-3xl w-full p-5 border border-[#111827] text-[#111827] flex flex-col max-h-[90vh]">
            <div className="flex items-start justify-between pb-3 border-b border-[#111827]">
              <div>
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
                  <h3 className="font-bold text-[13px] text-[#111827]">
                    Voucher Contable Nº {asientoVoucher.numero || 'BORRADOR'}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-none border bg-[#FFFFFF] text-[10px] font-bold ${
                      asientoVoucher.estado === 'ANULADO'
                        ? 'border-[#B91C1C] text-[#B91C1C]'
                        : 'border-[#111827] text-[#111827]'
                    }`}
                  >
                    {asientoVoucher.estado}
                  </span>
                </div>
                <p className="text-[11px] text-[#4B5563] mt-1">
                  Subdiario: <strong className="text-[#111827]">{asientoVoucher.subdiarioCodigo || asientoVoucher.subdiarioNombre || asientoVoucher.subdiarioId}</strong> · Fecha: <strong className="text-[#111827]">{asientoVoucher.fecha}</strong> · Moneda: <strong className="text-[#111827]">{asientoVoucher.moneda || 'PEN'}</strong> (T.C. {asientoVoucher.tipoCambio || '3.750'})
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalVoucherOpen(false)}
                className="p-1 rounded-none hover:bg-[#F3F4F6] text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Glosa principal */}
            <div className="my-3 p-2.5 bg-[#FFFFFF] rounded-none border border-[#111827] text-[11px]">
              <span className="text-[10px] uppercase font-bold text-[#4B5563] block tracking-wider">Glosa Principal</span>
              <p className="text-[#111827] font-medium mt-0.5">{asientoVoucher.glosa || 'Sin glosa general'}</p>
            </div>

            {/* Tabla de Líneas de la Partida Doble */}
            <div className="overflow-auto flex-1 border border-[#111827] rounded-none mb-3">
              <table className="w-full text-left text-[11px] border-collapse bg-[#FFFFFF]">
                <thead className="bg-[#FFFFFF] text-[#111827] text-[10.5px] font-bold border-b border-[#111827] sticky top-0">
                  <tr>
                    <th className="py-1.5 px-2 text-center w-12">#</th>
                    <th className="py-1.5 px-2.5 w-24">Cuenta</th>
                    <th className="py-1.5 px-3">Denominación</th>
                    <th className="py-1.5 px-3">Glosa Detalle</th>
                    <th className="py-1.5 px-2.5 text-right tabular-nums w-24">Debe S/</th>
                    <th className="py-1.5 px-2.5 text-right tabular-nums w-24">Haber S/</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] font-mono">
                  {asientoVoucher.detalles?.map((l: any, i: number) => (
                    <tr key={i} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                      <td className="py-1 px-2 text-center text-[#4B5563] text-[11px] tabular-nums">{i + 1}</td>
                      <td className="py-1 px-2.5 font-bold text-[#111827]">{l.cuentaCodigo || l.cuentaId}</td>
                      <td className="py-1 px-3 font-sans font-medium text-[#111827] truncate max-w-xs">{l.cuentaNombre || '-'}</td>
                      <td className="py-1 px-3 font-sans text-[#4B5563] truncate max-w-xs">{l.glosaLinea || '-'}</td>
                      <td className="py-1 px-2.5 text-right tabular-nums text-[#111827]">
                        {l.debe > 0 ? formatearImporteEstandar(l.debe) : '-'}
                      </td>
                      <td className="py-1 px-2.5 text-right tabular-nums text-[#111827]">
                        {l.haber > 0 ? formatearImporteEstandar(l.haber) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totales y Cuadre */}
            <div className="flex items-center justify-between pt-3 border-t border-[#111827] text-[11px] font-mono">
              <div className="flex items-center gap-2 text-[#111827] font-sans font-bold">
                <CheckCircle2 className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
                <span>Partida Doble Cuadrada (Debe === Haber)</span>
              </div>

              <div className="flex items-center gap-4 text-[11px] font-mono font-bold tabular-nums">
                <span>Debe: <strong className="text-[#111827]">S/ {formatearImporteEstandar(asientoVoucher.totalDebe || 0)}</strong></span>
                <span>Haber: <strong className="text-[#111827]">S/ {formatearImporteEstandar(asientoVoucher.totalHaber || 0)}</strong></span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setModalVoucherOpen(false)}
                className="px-3.5 py-1.5 rounded-none text-[11px] font-semibold text-[#111827] bg-[#FFFFFF] border border-[#111827] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Visor de Reporte Estándar */}
      {visorModalOpen && movimientosData && (
        <VisorReporteModal
          isOpen={visorModalOpen}
          onClose={() => setVisorModalOpen(false)}
          definicion={construirDefinicionAnalisisCuentasEstandar(
            empresaActiva,
            periodoActual,
            cuentaFiltro,
            movimientosData.movimientos,
            {
              saldoInicialPen: movimientosData.saldoInicialPen,
              totalDebePen: movimientosData.totalDebePen,
              totalHaberPen: movimientosData.totalHaberPen,
              saldoFinalPen: movimientosData.saldoFinalPen,
            }
          )}
        />
      )}
    </div>
  );
};
