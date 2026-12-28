import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, RefreshCw } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { EmpresaCliente } from '../../types';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { FiltrosEstadoFinanciero } from '../ui/FiltrosEstadoFinanciero';
import { AvisoBanner } from '../ui/AvisoBanner';
import { construirDefinicionFlujoEfectivoEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import {
  construirEstructuraFlujoEfectivo,
  formatearCortePeriodoFinanciero,
  formatearMontoFinanciero,
  obtenerAniosComparativos
} from '../../services/reports/formato_estandar/estadosFinancierosHelper';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { reportesApi } from '../../api/reportesApi';
import { MensajeConsultaReporte, resolverEstadoConsultaReporte } from '../ui/EstadoConsultaReporte';

interface FlujoEfectivoViewProps {
  empresa?: EmpresaCliente;
  periodo?: string;
  persistente?: boolean;
}

export const FlujoEfectivoView: React.FC<FlujoEfectivoViewProps> = ({
  empresa: propEmpresa,
  periodo: propPeriodo
}) => {
  const { state } = useAppContext();
  const { empresaActiva, periodo: ctxPeriodo } = useEmpresaPeriodo();
  const [periodo, setPeriodo] = useState(propPeriodo || ctxPeriodo || state.activePeriodo || '2026-09');
  const [metodo,cambiarMetodo]=useState<"directo"|"indirecto">("directo");
  const [acumuladoAlMes, setAcumuladoAlMes] = useState<boolean>(true);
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
  const periodoAnterior = `${anioAnterior}-${periodo.slice(5,7)}`;

  const flujoQuery = useQuery({
    queryKey: ['reportes', empresaId, 'flujo-efectivo', periodo, acumuladoAlMes],
    queryFn: () => reportesApi.getFlujoEfectivo(empresaId, periodo, acumuladoAlMes),
    enabled: Boolean(empresaId),
    refetchOnWindowFocus:false, staleTime: 0
  });

  const flujoAnteriorQuery = useQuery({
    queryKey: ['reportes', empresaId, 'flujo-efectivo', periodoAnterior, acumuladoAlMes],
    queryFn: () => reportesApi.getFlujoEfectivo(empresaId, periodoAnterior, acumuladoAlMes),
    enabled: Boolean(empresaId),
    retry: false,
    refetchOnWindowFocus:false, staleTime: 60_000
  });

  const efe = useMemo(
    () => construirEstructuraFlujoEfectivo(flujoQuery.data, flujoAnteriorQuery.data, periodo,metodo),
    [flujoQuery.data, flujoAnteriorQuery.data, periodo,metodo]
  );

  const flujoResumen = flujoQuery.data;
  const faltaIndirecto=metodo==='indirecto'&&(!flujoResumen?.indirecto||!flujoAnteriorQuery.data?.indirecto);
  const subtituloCorte = formatearCortePeriodoFinanciero(periodo, acumuladoAlMes);
  const estadoConsulta = resolverEstadoConsultaReporte(empresaId, flujoQuery, flujoAnteriorQuery);
  useEffect(() => { if (!estadoConsulta.listo) setModalEstandarOpen(false); }, [estadoConsulta.listo]);
  useEffect(() => setModalEstandarOpen(false), [empresaId, periodo, acumuladoAlMes]);

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Estado de Flujos de Efectivo"

        acciones={[
          {
            id: 'actualizar',
            label: estadoConsulta.error ? 'Reintentar' : flujoQuery.isFetching ? 'Actualizando…' : 'Actualizar',
            secundaria: estadoConsulta.listo,
            disabled: estadoConsulta.cargando,
            icono: RefreshCw,
            onClick: () => {
              void flujoQuery.refetch();
              void flujoAnteriorQuery.refetch();
            },
          },
          {
            id: 'estandar',
            label: 'Reporte',
            icono: FileText,
            primario: true,
            disabled: !estadoConsulta.listo||faltaIndirecto,
            onClick: () => { if (estadoConsulta.listo) setModalEstandarOpen(true); },
          },
        ]}
        derecha={<FiltrosEstadoFinanciero periodo={periodo} onPeriodo={setPeriodo} acumulado={acumuladoAlMes} onAcumulado={setAcumuladoAlMes} />}
      />

      <fieldset className="flex gap-5 px-4 py-2 text-xs border-b border-black/10">
        <legend className="sr-only">Método del flujo de efectivo</legend>
        {(['directo','indirecto'] as const).map(m=><label key={m} className="flex items-center gap-1.5 cursor-pointer">
          <input type="radio" name="metodo-efe" checked={metodo===m} onChange={()=>cambiarMetodo(m)} />Método {m}
        </label>)}
      </fieldset>
      {!estadoConsulta.listo ? <MensajeConsultaReporte estado={estadoConsulta} /> : faltaIndirecto?<p role="alert">Método indirecto no disponible para este período.</p> : <>
      {flujoResumen && (
        <div className="px-4 py-2.5 bg-[#FFFFFF] border-b border-black/[0.08] flex flex-wrap items-center justify-between text-[12px] text-[#1D1D1F] gap-2">
          <div className="flex flex-wrap items-center gap-5">
            <span><strong className="font-medium text-[#6E6E73]">VARIACIÓN NETA:</strong> <span className="tabular-nums font-semibold text-[#1D1D1F]">S/ {formatearMontoFinanciero(Number(efe.lineas.find(l=>l.id==='fe-var')?.actual ?? 0), { esTotal: true })}</span></span>
            <span><strong className="font-medium text-[#6E6E73]">SALDO FINAL EFECTIVO:</strong> <span className="tabular-nums font-semibold text-[#1D1D1F]">S/ {formatearMontoFinanciero(Number(efe.saldoFinalActual), { esTotal: true })}</span></span>
            <span><strong className="font-medium text-[#6E6E73]">SALDO CUENTA 10 MAYOR:</strong> <span className="tabular-nums font-semibold text-[#1D1D1F]">S/ {formatearMontoFinanciero(Number(flujoResumen.saldoCuenta10Mayor || 0), { esTotal: true })}</span></span>
          </div>
          <span className={`font-medium text-[11.5px] ${flujoResumen.estaConciliado ? 'text-emerald-800' : 'text-red-700'}`}>
            {flujoResumen.estaConciliado ? 'CONCILIADO CON CUENTA 10' : 'DESCUADRE CON CUENTA 10'}
          </span>
        </div>
      )}

      {flujoQuery.isError && (
        <AvisoBanner
          variante="error"
          role="alert"
          accion={
            <button
              type="button"
              onClick={() => void flujoQuery.refetch()}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-1.5 px-3 rounded-md text-[12px] cursor-pointer transition-colors"
            >
              Reintentar
            </button>
          }
        >
          Error cargando Flujo de Efectivo: {(flujoQuery.error as any)?.message || 'Error de conexión'}
        </AvisoBanner>
      )}

      <div className="flex-1 overflow-auto bg-[#F5F5F7] p-4 sm:p-6">
        <div className="bg-[#FFFFFF] max-w-[920px] mx-auto px-7 py-6 sm:px-10 sm:py-8 border border-black/[0.08] rounded-lg shadow-xs text-[#1D1D1F]">
          <div className="mb-5">
            <div className="text-[11px] text-[#6E6E73] uppercase tracking-wide">
              {empresa.razonSocial || 'EMPRESA CONTABLE'} · R.U.C.: <span className="tabular-nums">{empresa.ruc || '—'}</span>
            </div>
            <h2 className="text-[15px] font-semibold tracking-tight text-[#1D1D1F] mt-1">
              ESTADO DE FLUJOS DE EFECTIVO
            </h2>
            <p className="text-[12px] text-[#1D1D1F]">{subtituloCorte} (Método {metodo})</p>
            <p className="text-[12px] font-medium text-[#6E6E73]">(En Soles)</p>
          </div>

          {flujoQuery.isLoading ? (
            <div className="py-12 text-center text-[12px] text-[#6E6E73]">Calculando Estado de Flujos de Efectivo…</div>
          ) : (
            <table className="hoja-financiera w-full border-collapse text-[12px]">
              <thead>
                <tr>
                  <th className="text-left font-normal py-2" />
                  <th className="text-right font-semibold py-2 w-36 border-t border-b border-black/[0.22] text-[#1D1D1F]">
                    {efe.anioActual}
                  </th>
                  <th className="text-right font-semibold py-2 w-36 border-t border-b border-black/[0.22] text-[#6E6E73]">
                    {efe.anioAnterior}
                  </th>
                </tr>
              </thead>
              <tbody>
                {efe.lineas.map((l) => {
                  const esBold = l.tipo === 'seccion' || l.tipo === 'subtotal' || l.tipo === 'total';
                  const esTotalOStd = l.tipo === 'subtotal' || l.tipo === 'total';
                  const borderCell = l.tipo === 'total'
                    ? 'border-t border-b-[3px] border-double border-black/[0.22]'
                    : l.tipo === 'subtotal' && l.lineaSuperior && l.lineaInferior
                    ? 'border-t border-b border-black/[0.22]'
                    : l.tipo === 'subtotal' && l.lineaSuperior
                    ? 'border-t border-black/[0.22]'
                    : l.lineaInferior
                    ? 'border-b border-black/[0.22]'
                    : '';

                  return (
                    <tr key={l.id} className={esBold ? 'font-semibold text-[#1D1D1F]' : 'text-[#1D1D1F]'}>
                      <td className={`py-1.5 pr-6 ${l.tipo === 'seccion' ? 'pt-4 pb-1' : ''}`}>
                        {l.concepto}
                      </td>
                      <td className={`py-1.5 text-right tabular-nums w-36 ${borderCell}`}>
                        {l.tipo === 'seccion' ? '' : formatearMontoFinanciero(l.actual, { esTotal: esTotalOStd })}
                      </td>
                      <td className={`py-1.5 text-right tabular-nums w-36 text-[#6E6E73] ${borderCell}`}>
                        {l.tipo === 'seccion' ? '' : formatearMontoFinanciero(l.anterior, { esTotal: esTotalOStd })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalEstandarOpen && estadoConsulta.listo && (
        <VisorReporteModal
          isOpen={modalEstandarOpen}
          onClose={() => setModalEstandarOpen(false)}
          definicion={construirDefinicionFlujoEfectivoEstandar(empresa, flujoQuery.data, periodo, {
            metodo, dataComparativa: flujoAnteriorQuery.data,
            acumulado: acumuladoAlMes
          })}
        />
      )}
      </>}
    </div>
  );
};
