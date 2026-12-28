import {usePaginaRegistro} from '../ui/PaginasRegistro';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  Calculator, 
  Search, 
  X,
  FileText,
  RefreshCw
} from 'lucide-react';
import { AsientoContable, EmpresaCliente } from '../../types';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { construirDefinicionLibroMayorEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { reportesApi } from '../../api/reportesApi';
import { obtenerAccessToken } from '../../api/session';
import { AvisoBanner } from '../ui/AvisoBanner';

interface LibroMayorViewProps {
  asientos: AsientoContable[];
  empresa: EmpresaCliente;
  periodo: string;
  persistente?: boolean;
}

interface MovimientoMayor {
  asientoId: string;
  numeroAsiento: string;
  fecha: string;
  glosa: string;
  debe: number;
  haber: number;
  referencia?: string;
}

export const LibroMayorView: React.FC<LibroMayorViewProps> = ({
  asientos,
  empresa,
  periodo,
  persistente
}) => {
  const { cruceNavegacion, limpiarCruceNavegacion, navegarCruzado } = useEmpresaPeriodo();
  const [cuentaSeleccionada, setCuentaSeleccionada] = useState<string>('TODAS');
  const [filtroTexto, setFiltroTexto] = useState<string>('');
  const [acumuladoAlMes, setAcumuladoAlMes] = useState<boolean>(false);
  const [modalEstandarOpen, setModalEstandarOpen] = useState(false);

  const usarServidor = persistente ?? Boolean(obtenerAccessToken() && empresa?.id);

  const mayorQuery = useQuery({
    queryKey: ['reportes', empresa?.id, 'libro-mayor', periodo, acumuladoAlMes],
    queryFn: () => reportesApi.getLibroMayor(empresa.id, periodo, acumuladoAlMes),
    enabled: usarServidor && Boolean(empresa?.id),
    staleTime: 0
  });

  // Si viene de navegación cruzada con una cuenta específica
  useEffect(() => {
    if (cruceNavegacion?.filtroOReferencia) {
      setFiltroTexto(cruceNavegacion.filtroOReferencia);
    }
  }, [cruceNavegacion]);

  // Agrupar movimientos de asientos por cuenta contable (desde PostgreSQL o memoria)
  const mayorPorCuenta = useMemo(() => {
    if (usarServidor && mayorQuery.data?.cuentas) {
      return (mayorQuery.data.cuentas as any[]).map((c) => [
        String(c.codigoCuenta),
        {
          denominacion: c.nombreCuenta || `Cuenta ${c.codigoCuenta}`,
          movimientos: (c.movimientos || []).map((m: any) => ({
            asientoId: m.asientoId,
            numeroAsiento: m.asientoNumero,
            fecha: String(m.fecha || '').slice(0, 10),
            glosa: m.glosa || '',
            debe: Number(m.debe || 0),
            haber: Number(m.haber || 0),
            referencia: m.referencia
          }))
        }
      ] as [string, { denominacion: string; movimientos: MovimientoMayor[] }]);
    }

    const map = new Map<string, { denominacion: string; movimientos: MovimientoMayor[] }>();

    asientos.forEach((a) => {
      a.items.forEach((l) => {
        const codigo = l.codigoCuenta;
        if (!map.has(codigo)) {
          map.set(codigo, {
            denominacion: l.denominacionCuenta || `Cuenta ${codigo}`,
            movimientos: []
          });
        }
        map.get(codigo)!.movimientos.push({
          asientoId: a.id,
          numeroAsiento: a.numeroAsiento,
          fecha: a.fecha,
          glosa: l.glosa || a.glosaGeneral,
          debe: l.debe,
          haber: l.haber,
          referencia: a.comprobanteReferencia
        });
      });
    });

    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [usarServidor, mayorQuery.data, asientos]);

  const cuentasFiltradas = useMemo(() => {
    return mayorPorCuenta.filter(([codigo, data]) => {
      if (cuentaSeleccionada !== 'TODAS' && codigo !== cuentaSeleccionada) return false;
      if (filtroTexto) {
        const q = filtroTexto.toLowerCase();
        const coincideCodigo = codigo.toLowerCase().includes(q);
        const coincideDenom = data.denominacion.toLowerCase().includes(q);
        const coincideGlosa = data.movimientos.some(m => 
          m.glosa.toLowerCase().includes(q) || 
          m.numeroAsiento.toLowerCase().includes(q) ||
          (m.referencia && m.referencia.toLowerCase().includes(q))
        );
        return coincideCodigo || coincideDenom || coincideGlosa;
      }
      return true;
    });
  }, [mayorPorCuenta, cuentaSeleccionada, filtroTexto]);

  const pagina=usePaginaRegistro(cuentasFiltradas.reduce((total,[,d])=>total+d.movimientos.length,0),
    JSON.stringify([empresa.id,periodo,acumuladoAlMes,cuentaSeleccionada,filtroTexto]));
  let offset=0;

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F] text-[12px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.08] pb-3">
        <div>
          <h2 className="text-[14px] font-medium tracking-[-0.01em] text-[#1D1D1F] flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.6} />
            Libro Mayor (PCGE SUNAT)
          </h2>

        </div>

        {cruceNavegacion && (
          <div className="flex items-center gap-2 bg-black/[0.03] border border-black/[0.08] rounded-md px-3 py-1.5 text-[12px] text-[#1D1D1F] font-normal">
            <span>Filtro de Navegación Cruzada: <strong className="font-medium">{cruceNavegacion.filtroOReferencia}</strong></span>
            <button
              type="button"
              onClick={() => {
                limpiarCruceNavegacion();
                setFiltroTexto('');
              }}
              className="text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] rounded p-0.5 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] p-3 border border-black/[0.08] rounded-lg flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px]">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#6E6E73]" strokeWidth={1.6} />
          <input
            type="text"
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
            placeholder="Buscar por cuenta, denominación o glosa..."
            className="w-full bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] rounded-md pl-8 pr-3 py-1.5 text-[#1D1D1F] placeholder-[#6E6E73] text-[12px] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
          <div className="inline-flex items-center gap-4 text-[12px]">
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
          </div>
          {usarServidor && (
            <button
              type="button"
              onClick={() => void mayorQuery.refetch()}
              disabled={mayorQuery.isFetching}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#6E6E73] ${mayorQuery.isFetching ? 'animate-spin' : ''}`} strokeWidth={1.6} />
              <span>Actualizar</span>
            </button>
          )}
          <SelectorEmergente
            value={cuentaSeleccionada}
            onChange={(e) => setCuentaSeleccionada(e.target.value)}
            className="bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] rounded-md px-2.5 py-2 text-[12px] text-[#1D1D1F] font-normal cursor-pointer focus:outline-none"
          >
            <option value="TODAS">Todas las cuentas con movimientos ({mayorPorCuenta.length})</option>
            {mayorPorCuenta.map(([codigo, data]) => (
              <option key={codigo} value={codigo}>
                {codigo} — {data.denominacion}
              </option>
            ))}
          </SelectorEmergente>
          <button
            type="button"
            onClick={() => setModalEstandarOpen(true)}
            className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            title="Vista previa e impresión / exportación del Libro Mayor"
          >
            <FileText className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Reporte</span>
          </button>
        </div>
      </div>

      {usarServidor && mayorQuery.isPending && (
        <AvisoBanner variante="info" role="status" className="rounded-lg">
          Cargando Libro Mayor…
        </AvisoBanner>
      )}
      {usarServidor && mayorQuery.isError && (
        <AvisoBanner
          variante="error"
          role="alert"
          className="rounded-lg"
          accion={
            <button
              type="button"
              onClick={() => void mayorQuery.refetch()}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-1.5 px-3 rounded-md text-[12px] cursor-pointer transition-colors"
            >
              Reintentar
            </button>
          }
        >
          Error al cargar el Libro Mayor: {(mayorQuery.error as any)?.message || 'Error de conexión'}
        </AvisoBanner>
      )}

      {pagina.controles}
      <div className="space-y-3">
        {cuentasFiltradas.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-6 text-center text-[#6E6E73] text-[12px]">
            No se encontraron movimientos de mayor para el filtro especificado.
          </div>
        ) : (
          cuentasFiltradas.map(([codigo, { denominacion, movimientos }]) => {
            const desde=Math.max(0,pagina.desde-offset),hasta=Math.min(movimientos.length,pagina.hasta-offset);
            offset+=movimientos.length;
            if(hasta<=desde)return null;
            const totalDebe = movimientos.reduce((a, m) => a + m.debe, 0);
            const totalHaber = movimientos.reduce((a, m) => a + m.haber, 0);
            const saldo = totalDebe - totalHaber;

            return (
              <div key={codigo} className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-hidden">
                {/* Account Header */}
                <div className="bg-[#FFFFFF] px-4 py-2.5 border-b border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono tabular-nums font-medium text-[#1D1D1F] text-[11.5px] bg-black/[0.03] px-2 py-0.5 border border-black/[0.08] rounded-md">
                      {codigo}
                    </span>
                    <span className="font-medium text-[#1D1D1F]">
                      {denominacion}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-[12px] tabular-nums text-[#1D1D1F]">
                    <span className="text-[#6E6E73]">Debe: <span className="font-mono font-medium text-[#1D1D1F]">S/ {totalDebe.toFixed(2)}</span></span>
                    <span className="text-[#6E6E73]">Haber: <span className="font-mono font-medium text-[#1D1D1F]">S/ {totalHaber.toFixed(2)}</span></span>
                    <span className="font-mono font-semibold text-[#1D1D1F]">
                      Saldo: S/ {Math.abs(saldo).toFixed(2)} {saldo >= 0 ? '(Deudor)' : '(Acreedor)'}
                    </span>
                  </div>
                </div>

                {/* Table of Movements */}
                <table className="w-full text-[12px] text-left border-collapse tabular-nums">
                  <thead className="bg-[#FFFFFF] text-[#6E6E73] font-medium border-b border-black/[0.10] text-[10.5px] uppercase">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Fecha</th>
                      <th className="px-3 py-2.5 font-medium">Asiento</th>
                      <th className="px-3 py-2.5 font-medium">Glosa de Operación</th>
                      <th className="px-3 py-2.5 font-medium">Comprobante Ref.</th>
                      <th className="px-3 py-2.5 text-right font-medium">Debe</th>
                      <th className="px-3 py-2.5 text-right font-medium">Haber</th>
                      <th className="px-3 py-2.5 text-center font-medium">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movimientos.slice(desde,hasta).map((m, idx) => (
                      <tr key={`${codigo}-${idx}`} className="bg-[#FFFFFF] hover:bg-black/[0.025] border-b border-black/[0.06] text-[#1D1D1F] transition-colors">
                        <td className="px-3 py-2.5 text-[#6E6E73]">{m.fecha}</td>
                        <td className="px-3 py-2.5 font-mono font-medium text-[#1D1D1F]">{m.numeroAsiento}</td>
                        <td title={m.glosa} className="px-3 py-2.5 text-[#1D1D1F] truncate max-w-xs">{m.glosa}</td>
                        <td className="px-3 py-2.5 text-[#6E6E73]">{m.referencia || '—'}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                          {m.debe > 0 ? m.debe.toFixed(2) : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                          {m.haber > 0 ? m.haber.toFixed(2) : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => navegarCruzado('diario', m.numeroAsiento)}
                            className="px-2.5 py-1 border border-black/[0.10] bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] text-[11px] font-normal rounded-md cursor-pointer transition-colors"
                            title="Ver en Libro Diario"
                          >
                            Ver Asiento →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#FFFFFF] border-t border-black/[0.16] border-b-[3px] border-double border-black/[0.22] font-semibold text-[#1D1D1F]">
                    <tr>
                      <td colSpan={4} className="px-3 py-2.5 text-right uppercase text-[11px] font-medium text-[#6E6E73]">
                        TOTAL CUENTA {codigo}:
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {totalDebe.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {totalHaber.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            );
          })
        )}
      </div>
      {/* Modal de Vista Previa Formato Estándar */}
      {modalEstandarOpen && (
        <VisorReporteModal
          isOpen={modalEstandarOpen}
          onClose={() => setModalEstandarOpen(false)}
          definicion={construirDefinicionLibroMayorEstandar(
            empresa,
            usarServidor && mayorQuery.data ? mayorQuery.data : asientos,
            periodo
          )}
        />
      )}
    </div>
  );
};
