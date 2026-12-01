import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, RefreshCw } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { EmpresaCliente } from '../../types';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';
import { construirDefinicionEstadoResultadosEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import {
  construirEstructuraEstadoResultados,
  formatearCortePeriodoFinanciero,
  formatearMontoFinanciero,
  obtenerAniosComparativos
} from '../../services/reports/formato_estandar/estadosFinancierosHelper';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { reportesApi } from '../../api/reportesApi';

interface EstadoResultadosViewProps {
  empresa?: EmpresaCliente;
  periodo?: string;
  persistente?: boolean;
}

export const EstadoResultadosView: React.FC<EstadoResultadosViewProps> = ({
  empresa: propEmpresa,
  periodo: propPeriodo
}) => {
  const { state } = useAppContext();
  const { empresaActiva, periodo: ctxPeriodo } = useEmpresaPeriodo();
  const [periodo, setPeriodo] = useState(propPeriodo || ctxPeriodo || state.activePeriodo || '2026-09');
  const [acumuladoAlMes, setAcumuladoAlMes] = useState<boolean>(true);
  const [modoPresentacion, setModoPresentacion] = useState<'funcion' | 'naturaleza'>('funcion');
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

  const erQuery = useQuery({
    queryKey: ['reportes', empresaId, 'estado-resultados', periodo, acumuladoAlMes],
    queryFn: () => reportesApi.getEstadoResultados(empresaId, periodo, acumuladoAlMes),
    enabled: Boolean(empresaId),
    staleTime: 0
  });

  const erAnteriorQuery = useQuery({
    queryKey: ['reportes', empresaId, 'estado-resultados', periodoAnterior, true],
    queryFn: () => reportesApi.getEstadoResultados(empresaId, periodoAnterior, true),
    enabled: Boolean(empresaId),
    retry: false,
    staleTime: 60_000
  });

  const er = useMemo(
    () => construirEstructuraEstadoResultados(erQuery.data, erAnteriorQuery.data, periodo, modoPresentacion),
    [erQuery.data, erAnteriorQuery.data, periodo, modoPresentacion]
  );

  const natResumen = erQuery.data?.porNaturaleza || {};
  const funcResumen = erQuery.data?.porFuncion || {};
  const subtituloCorte = formatearCortePeriodoFinanciero(periodo, acumuladoAlMes);

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Estado de Resultados Integrales (NIC 1 / Formato 3.20 SUNAT)"
        subtitulo="Presentación financiera por Función y por Naturaleza desde PostgreSQL"
        acciones={[
          {
            id: 'actualizar',
            label: erQuery.isFetching ? 'Actualizando...' : 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void erQuery.refetch();
              void erAnteriorQuery.refetch();
            },
          },
          {
            id: 'estandar',
            label: 'Reporte estándar',
            icono: FileText,
            primario: true,
            onClick: () => setModalEstandarOpen(true),
          },
        ]}
        derecha={
          <div className="flex items-center gap-2">
            <div className="inline-flex border border-[#111827] bg-[#FFFFFF] text-[11px]">
              <button
                type="button"
                onClick={() => setModoPresentacion('funcion')}
                className={`px-2 py-0.5 font-semibold cursor-pointer ${modoPresentacion === 'funcion' ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'}`}
              >
                Por Función (NIC 1)
              </button>
              <button
                type="button"
                onClick={() => setModoPresentacion('naturaleza')}
                className={`px-2 py-0.5 font-semibold cursor-pointer ${modoPresentacion === 'naturaleza' ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'}`}
              >
                Por Naturaleza
              </button>
            </div>
            <div className="inline-flex border border-[#111827] bg-[#FFFFFF] text-[11px]">
              <button
                type="button"
                onClick={() => setAcumuladoAlMes(true)}
                className={`px-2 py-0.5 font-semibold cursor-pointer ${acumuladoAlMes ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'}`}
              >
                Acumulado Ene–Mes
              </button>
              <button
                type="button"
                onClick={() => setAcumuladoAlMes(false)}
                className={`px-2 py-0.5 font-semibold cursor-pointer ${!acumuladoAlMes ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'}`}
              >
                Solo el mes
              </button>
            </div>
            <SelectorPeriodo periodo={periodo} onChange={setPeriodo} />
          </div>
        }
      />

      <div className="px-3 py-2 bg-[#FFFFFF] border-b border-[#111827] flex flex-wrap items-center justify-between text-[11px] text-[#111827] gap-2">
        <div className="flex flex-wrap items-center gap-5">
          <span><strong>VENTAS NETAS:</strong> <span className="tabular-nums font-bold text-[#111827]">S/ {formatearMontoFinanciero(Number(funcResumen.ventasNetas || 0), { esTotal: true })}</span></span>
          <span><strong>UTILIDAD OPERATIVA:</strong> <span className="tabular-nums font-bold text-[#111827]">S/ {formatearMontoFinanciero(Number(funcResumen.utilidadOperativa || 0), { esTotal: true })}</span></span>
          <span><strong>RESULTADO NETO (FUNCIÓN / NAT.):</strong> <span className="tabular-nums font-bold text-[#111827]">S/ {formatearMontoFinanciero(Number(funcResumen.utilidadNeta ?? natResumen.utilidadNeta ?? 0), { esTotal: true })}</span></span>
        </div>
        {erQuery.data && (
          <span className={`font-bold text-[11px] ${erQuery.data.coincidenciaExacta ? 'text-[#111827]' : 'text-[#B91C1C]'}`}>
            {erQuery.data.coincidenciaExacta ? 'NATURALEZA = FUNCIÓN CUADRADOS' : 'REVISAR DESTINOS / NATURALEZA VS FUNCIÓN'}
          </span>
        )}
      </div>

      {erQuery.isError && (
        <div role="alert" className="mx-3 mt-2 p-2.5 bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] text-[11px] flex items-center justify-between">
          <span>Error cargando Estado de Resultados: {(erQuery.error as any)?.message || 'Error de conexión'}</span>
          <button type="button" onClick={() => void erQuery.refetch()} className="underline font-bold cursor-pointer">
            Reintentar
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto bg-[#F4F6F9] p-4 sm:p-6">
        <div className="bg-[#FFFFFF] max-w-[920px] mx-auto px-7 py-6 sm:px-10 sm:py-8 border border-[#111827] text-[#111827]">
          <div className="mb-5">
            <div className="text-[11px] text-[#4B5563] uppercase tracking-wide">
              {empresa.razonSocial || 'EMPRESA CONTABLE'} · R.U.C.: <span className="tabular-nums">{empresa.ruc || '—'}</span>
            </div>
            <h2 className="text-[15px] font-bold tracking-tight text-[#111827] mt-1">
              ESTADO DE RESULTADOS INTEGRALES
            </h2>
            <p className="text-[12px] text-[#111827]">{subtituloCorte}</p>
            <p className="text-[12px] font-bold text-[#111827]">(En Soles)</p>
          </div>

          {erQuery.isLoading ? (
            <div className="py-12 text-center text-[11px] text-[#4B5563]">Calculando Estado de Resultados desde PostgreSQL…</div>
          ) : (
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr>
                  <th className="text-left font-normal py-1.5" />
                  <th className="text-right font-bold py-1.5 w-36 border-t border-b border-[#111827] text-[#111827]">
                    {er.anioActual}
                  </th>
                  <th className="text-right font-bold py-1.5 w-36 border-t border-b border-[#111827] text-[#4B5563]">
                    {er.anioAnterior}
                  </th>
                </tr>
              </thead>
              <tbody>
                {er.lineas.map((l) => {
                  const esBold = l.tipo === 'seccion' || l.tipo === 'subtotal' || l.tipo === 'total';
                  const esTotalOStd = l.tipo === 'subtotal' || l.tipo === 'total';
                  const borderCell = l.tipo === 'total'
                    ? 'border-t border-b-[3px] border-double border-[#111827]'
                    : l.tipo === 'subtotal' && l.lineaSuperior && l.lineaInferior
                    ? 'border-t border-b border-[#111827]'
                    : l.tipo === 'subtotal' && l.lineaSuperior
                    ? 'border-t border-[#111827]'
                    : l.lineaInferior
                    ? 'border-b border-[#111827]'
                    : '';

                  return (
                    <tr key={l.id} className={esBold ? 'font-bold text-[#111827]' : 'text-[#111827]'}>
                      <td className={`py-1 pr-6 ${l.tipo === 'seccion' ? 'pt-4 pb-1' : ''}`}>
                        {l.concepto}
                      </td>
                      <td className={`py-1 text-right tabular-nums w-36 ${borderCell}`}>
                        {l.tipo === 'seccion' ? '' : formatearMontoFinanciero(l.actual, { esTotal: esTotalOStd })}
                      </td>
                      <td className={`py-1 text-right tabular-nums w-36 text-[#4B5563] ${borderCell}`}>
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

      {modalEstandarOpen && (
        <VisorReporteModal
          isOpen={modalEstandarOpen}
          onClose={() => setModalEstandarOpen(false)}
          definicion={construirDefinicionEstadoResultadosEstandar(empresa, erQuery.data || {}, periodo, {
            dataComparativa: erAnteriorQuery.data,
            acumulado: acumuladoAlMes,
            modo: modoPresentacion
          })}
        />
      )}
    </div>
  );
};
