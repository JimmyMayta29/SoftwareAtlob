import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Download, FileText, RefreshCw } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { EmpresaCliente } from '../../types';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';
import { AvisoBanner } from '../ui/AvisoBanner';
import { construirDefinicionEstadoSituacionFinancieraEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import {
  agruparEstadoSituacionFinanciera,
  formatearCortePeriodoFinanciero,
  formatearMontoFinanciero,
  obtenerAniosComparativos,
  RubroEsf
} from '../../services/reports/formato_estandar/estadosFinancierosHelper';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { reportesApi } from '../../api/reportesApi';

interface BalanceGeneralViewProps {
  empresa?: EmpresaCliente;
  periodo?: string;
  persistente?: boolean;
}

export const BalanceGeneralView: React.FC<BalanceGeneralViewProps> = ({
  empresa: propEmpresa,
  periodo: propPeriodo
}) => {
  const { state } = useAppContext();
  const { empresaActiva, periodo: ctxPeriodo } = useEmpresaPeriodo();
  const [periodo, setPeriodo] = useState(propPeriodo || ctxPeriodo || state.activePeriodo || '2026-09');
  const [acumuladoAlMes, setAcumuladoAlMes] = useState<boolean>(true);
  const [mostrarDesglosePcge, setMostrarDesglosePcge] = useState<boolean>(false);
  const [rubrosExpandidos, setRubrosExpandidos] = useState<Record<string, boolean>>({});
  const [modalEstandarOpen, setModalEstandarOpen] = useState(false);

  useEffect(() => {
    const p = propPeriodo || ctxPeriodo;
    if (p) setPeriodo(p);
  }, [propPeriodo, ctxPeriodo]);

  const empresa = (propEmpresa || empresaActiva || {
    id: typeof state.activeEmpresa === 'string' ? state.activeEmpresa : '',
    ruc: state.activeEmpresaRuc || '',
    razonSocial: state.activeEmpresaNombre || '',
    direccionFiscal: ''
  }) as EmpresaCliente;
  const empresaId = empresa?.id || '';
  const { anioAnterior } = obtenerAniosComparativos(periodo);
  const periodoAnterior = `${anioAnterior}-12`;

  const balanceQuery = useQuery({
    queryKey: ['reportes', empresaId, 'estado-situacion-financiera', periodo, acumuladoAlMes],
    queryFn: () => reportesApi.getEstadoSituacionFinanciera(empresaId, periodo, acumuladoAlMes),
    enabled: Boolean(empresaId),
    staleTime: 0
  });

  const balanceAnteriorQuery = useQuery({
    queryKey: ['reportes', empresaId, 'estado-situacion-financiera', periodoAnterior, true],
    queryFn: () => reportesApi.getEstadoSituacionFinanciera(empresaId, periodoAnterior, true),
    enabled: Boolean(empresaId),
    retry: false,
    staleTime: 60_000
  });

  const esf = useMemo(
    () => agruparEstadoSituacionFinanciera(balanceQuery.data, balanceAnteriorQuery.data, periodo),
    [balanceQuery.data, balanceAnteriorQuery.data, periodo]
  );

  const diferenciaCuadre = Math.abs(esf.totalActivoActual - esf.totalPasivoYPatrimonioActual);
  const subtituloCorte = formatearCortePeriodoFinanciero(periodo, acumuladoAlMes);

  const toggleRubro = (id: string) => {
    setRubrosExpandidos((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderBloqueRubros = (rubros: RubroEsf[]) =>
    rubros.map((r) => {
      const tieneCuentas = r.cuentas.length > 0;
      const expandido = mostrarDesglosePcge || Boolean(rubrosExpandidos[r.id]);
      return (
        <React.Fragment key={r.id}>
          <tr
            onClick={() => tieneCuentas && toggleRubro(r.id)}
            className={tieneCuentas ? 'cursor-pointer hover:bg-black/[0.025] transition-colors' : ''}
          >
            <td className="py-1.5 pr-3 text-[#1D1D1F]">
              <span className="inline-flex items-center gap-1">
                {tieneCuentas && (
                  expandido
                    ? <ChevronDown className="w-3 h-3 text-[#6E6E73] shrink-0" />
                    : <ChevronRight className="w-3 h-3 text-[#6E6E73] shrink-0" />
                )}
                <span>{r.nombre}</span>
              </span>
            </td>
            <td className="py-1.5 text-right tabular-nums text-[#1D1D1F] w-28">
              {formatearMontoFinanciero(r.actual)}
            </td>
            <td className="py-1.5 text-right tabular-nums text-[#6E6E73] w-28">
              {formatearMontoFinanciero(r.anterior)}
            </td>
          </tr>
          {expandido && r.cuentas.map((c) => (
            <tr key={`${r.id}-${c.codigo}`} className="bg-black/[0.02] text-[11px] text-[#6E6E73]">
              <td className="py-1 pr-3 pl-5">
                <span className="font-mono text-[#1E3A5F] mr-1.5">{c.codigo}</span>
                {c.nombre}
              </td>
              <td className="py-1 text-right tabular-nums w-28">
                {formatearMontoFinanciero(c.actual, { esTotal: true })}
              </td>
              <td className="py-1 text-right tabular-nums w-28">
                {formatearMontoFinanciero(c.anterior)}
              </td>
            </tr>
          ))}
        </React.Fragment>
      );
    });

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Estado de Situación Financiera (NIC 1 / Formato 3.1 SUNAT)"
        subtitulo="Presentación financiera comparativa de Activo, Pasivo y Patrimonio Neto desde PostgreSQL"
        acciones={[
          {
            id: 'actualizar',
            label: balanceQuery.isFetching ? 'Actualizando...' : 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void balanceQuery.refetch();
              void balanceAnteriorQuery.refetch();
            },
          },
          {
            id: 'estandar',
            label: 'Reporte estándar',
            icono: FileText,
            primario: true,
            onClick: () => setModalEstandarOpen(true),
          },
          {
            id: 'exportar',
            label: 'Exportar Formato 3.1',
            icono: Download,
            onClick: () => setModalEstandarOpen(true),
          },
        ]}
        derecha={
          <div className="flex items-center gap-4">
            <div className="inline-flex items-center gap-4 text-[12px]">
              <button
                type="button"
                onClick={() => setAcumuladoAlMes(true)}
                className={`pb-1 bg-transparent border-0 border-b-2 transition-colors cursor-pointer ${
                  acumuladoAlMes
                    ? 'border-[#1D1D1F] text-[#1D1D1F] font-medium'
                    : 'border-transparent text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
                }`}
              >
                Acumulado Ene–Mes
              </button>
              <button
                type="button"
                onClick={() => setAcumuladoAlMes(false)}
                className={`pb-1 bg-transparent border-0 border-b-2 transition-colors cursor-pointer ${
                  !acumuladoAlMes
                    ? 'border-[#1D1D1F] text-[#1D1D1F] font-medium'
                    : 'border-transparent text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
                }`}
              >
                Solo el mes
              </button>
            </div>
            <SelectorPeriodo periodo={periodo} onChange={setPeriodo} />
          </div>
        }
      />

      {balanceQuery.isError ? (
        <AvisoBanner
          variante="error"
          role="alert"
          accion={
            <button
              type="button"
              onClick={() => void balanceQuery.refetch()}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-1.5 px-3 rounded-md text-[12px] cursor-pointer transition-colors"
            >
              Reintentar
            </button>
          }
        >
          Error cargando Estado de Situación Financiera: {(balanceQuery.error as any)?.message || 'Error de conexión'}
        </AvisoBanner>
      ) : balanceQuery.isLoading ? (
        <AvisoBanner variante="info" role="status">
          Calculando Estado de Situación Financiera desde PostgreSQL…
        </AvisoBanner>
      ) : (
        <AvisoBanner
          variante={
            esf.totalActivoActual === 0 && esf.totalPasivoYPatrimonioActual === 0
              ? 'info'
              : esf.estaCuadrado
              ? 'exito'
              : 'error'
          }
          titulo={
            esf.totalActivoActual === 0 && esf.totalPasivoYPatrimonioActual === 0
              ? 'Sin movimientos en este período'
              : esf.estaCuadrado
              ? 'ECUACIÓN CONTABLE CUADRADA'
              : 'DESCUADRE EN BALANCE'
          }
          accion={
            <label className="inline-flex items-center gap-1.5 text-[12px] font-normal text-[#1D1D1F] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mostrarDesglosePcge}
                onChange={(e) => setMostrarDesglosePcge(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>Mostrar desglose PCGE</span>
            </label>
          }
        >
          <span className="inline-flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
            <span>TOTAL ACTIVO: <strong className="font-medium">S/ {formatearMontoFinanciero(esf.totalActivoActual, { esTotal: true })}</strong></span>
            <span>TOTAL PASIVO Y PATRIMONIO: <strong className="font-medium">S/ {formatearMontoFinanciero(esf.totalPasivoYPatrimonioActual, { esTotal: true })}</strong></span>
            <span>Diferencia: <strong className="font-medium">S/ {diferenciaCuadre.toFixed(2)}</strong></span>
          </span>
        </AvisoBanner>
      )}

      <div className="flex-1 overflow-auto bg-[#F5F5F7] p-4 sm:p-6">
        <div className="bg-white max-w-[1160px] mx-auto px-7 py-6 sm:px-10 sm:py-8 border border-black/[0.08] rounded-lg shadow-xs text-[#1D1D1F]">
          {/* Encabezado Financiero Limpio */}
          <div className="mb-5">
            <div className="text-[11px] text-[#6E6E73] uppercase tracking-wide">
              {empresa.razonSocial || 'EMPRESA CONTABLE'} · R.U.C.: <span className="font-mono">{empresa.ruc || '—'}</span>
            </div>
            <h2 className="text-[15px] font-semibold tracking-tight text-[#1D1D1F] mt-1">
              ESTADO DE SITUACIÓN FINANCIERA
            </h2>
            <p className="text-[12.5px] text-[#1D1D1F]">{subtituloCorte}</p>
            <p className="text-[12.5px] font-medium text-[#6E6E73]">(En Soles)</p>
          </div>

          {balanceQuery.isLoading ? (
            <div className="py-12 text-center text-xs text-[#6E6E73]">Calculando Estado de Situación Financiera desde PostgreSQL…</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-stretch">
              {/* Lado Izquierdo: Activo */}
              <div className="flex flex-col justify-between">
                <table className="hoja-financiera w-full border-collapse text-[12px]">
                  <thead>
                    <tr>
                      <th className="text-left font-semibold py-2 text-[#1D1D1F]">Activo</th>
                      <th className="text-right font-semibold py-2 w-28 text-[#1D1D1F]">{esf.anioActual}</th>
                      <th className="text-right font-semibold py-2 w-28 text-[#6E6E73]">{esf.anioAnterior}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={3} className="font-semibold pt-2 pb-1 text-[#1D1D1F]">Activo Corriente</td>
                    </tr>
                    {renderBloqueRubros(esf.activoCorriente)}
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total activos corrientes</td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalActivoCorrienteActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalActivoCorrienteAnterior, { guionEnCero: true })}
                      </td>
                    </tr>

                    <tr><td colSpan={3} className="h-6" /></tr>

                    <tr>
                      <td colSpan={3} className="font-semibold pt-2 pb-1 text-[#1D1D1F]">Activo no corriente</td>
                    </tr>
                    {renderBloqueRubros(esf.activoNoCorriente)}
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total activo no corriente</td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalActivoNoCorrienteActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalActivoNoCorrienteAnterior, { guionEnCero: true })}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="hoja-financiera w-full border-collapse text-[12px] mt-4">
                  <tbody>
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total activo</td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b-[3px] border-double border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalActivoActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b-[3px] border-double border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalActivoAnterior, { guionEnCero: true })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Lado Derecho: Pasivo y Patrimonio */}
              <div className="flex flex-col justify-between">
                <table className="hoja-financiera w-full border-collapse text-[12px]">
                  <thead>
                    <tr>
                      <th className="text-left font-semibold py-2 text-[#1D1D1F]">Pasivo y Patrimonio</th>
                      <th className="text-right font-semibold py-2 w-28 text-[#1D1D1F]">{esf.anioActual}</th>
                      <th className="text-right font-semibold py-2 w-28 text-[#6E6E73]">{esf.anioAnterior}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={3} className="font-semibold pt-2 pb-1 text-[#1D1D1F]">Pasivo Corriente</td>
                    </tr>
                    {renderBloqueRubros(esf.pasivoCorriente)}
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total pasivo corriente</td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalPasivoCorrienteActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalPasivoCorrienteAnterior, { guionEnCero: true })}
                      </td>
                    </tr>

                    <tr><td colSpan={3} className="h-4" /></tr>

                    <tr>
                      <td colSpan={3} className="font-semibold pt-2 pb-1 text-[#1D1D1F]">Pasivo no corriente</td>
                    </tr>
                    {renderBloqueRubros(esf.pasivoNoCorriente)}
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total pasivo no corriente</td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalPasivoNoCorrienteActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalPasivoNoCorrienteAnterior, { guionEnCero: true })}
                      </td>
                    </tr>
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total pasivo</td>
                      <td className="py-2 text-right tabular-nums w-28 border-b border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalPasivoActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-b border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalPasivoAnterior, { guionEnCero: true })}
                      </td>
                    </tr>

                    <tr><td colSpan={3} className="h-4" /></tr>

                    <tr>
                      <td colSpan={3} className="font-semibold pt-2 pb-1 text-[#1D1D1F]">Patrimonio</td>
                    </tr>
                    {renderBloqueRubros(esf.patrimonio)}
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total Patrimonio</td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalPatrimonioActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalPatrimonioAnterior, { guionEnCero: true })}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="hoja-financiera w-full border-collapse text-[12px] mt-4">
                  <tbody>
                    <tr className="font-semibold">
                      <td className="py-2 pr-3">Total pasivo y patrimonio</td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b-[3px] border-double border-black/[0.22]">
                        {formatearMontoFinanciero(esf.totalPasivoYPatrimonioActual, { esTotal: true })}
                      </td>
                      <td className="py-2 text-right tabular-nums w-28 border-t border-b-[3px] border-double border-black/[0.22] text-[#6E6E73]">
                        {formatearMontoFinanciero(esf.totalPasivoYPatrimonioAnterior, { guionEnCero: true })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Vista Previa Formato Estándar */}
      {modalEstandarOpen && (
        <VisorReporteModal
          isOpen={modalEstandarOpen}
          onClose={() => setModalEstandarOpen(false)}
          definicion={construirDefinicionEstadoSituacionFinancieraEstandar(empresa, balanceQuery.data || {}, periodo, {
            dataComparativa: balanceAnteriorQuery.data,
            acumulado: acumuladoAlMes
          })}
        />
      )}
    </div>
  );
};
