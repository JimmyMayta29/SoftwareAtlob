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

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#111827] text-[11px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#111827] pb-3">
        <div>
          <h2 className="text-[14px] font-bold text-[#111827] flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
            Libro Mayor (PCGE SUNAT)
          </h2>
          <p className="text-[11px] text-[#4B5563] mt-0.5">
            Movimientos centralizados por cuenta contable oficial del período {periodo}.
          </p>
        </div>

        {cruceNavegacion && (
          <div className="flex items-center gap-2 bg-[#FFFFFF] border border-[#111827] px-2.5 py-1 text-[11px] text-[#111827] font-medium">
            <span>Filtro de Navegación Cruzada: <strong>{cruceNavegacion.filtroOReferencia}</strong></span>
            <button 
              onClick={() => {
                limpiarCruceNavegacion();
                setFiltroTexto('');
              }}
              className="text-[#111827] hover:bg-[#F3F4F6] font-bold p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] p-2.5 border border-[#111827] flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11px]">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#4B5563]" strokeWidth={1.5} />
          <input
            type="text"
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
            placeholder="Buscar por cuenta, denominación o glosa..."
            className="w-full bg-[#FFFFFF] border border-[#111827] pl-8 pr-2.5 py-1 text-[#111827] placeholder-[#6B7280] text-[11px] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <div className="inline-flex border border-[#111827] bg-[#FFFFFF] text-[11px]">
            <button
              type="button"
              onClick={() => setAcumuladoAlMes(false)}
              className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${!acumuladoAlMes ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'}`}
            >
              Solo el mes
            </button>
            <button
              type="button"
              onClick={() => setAcumuladoAlMes(true)}
              className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${acumuladoAlMes ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'}`}
            >
              Acumulado Ene–Mes
            </button>
          </div>
          {usarServidor && (
            <button
              type="button"
              onClick={() => void mayorQuery.refetch()}
              disabled={mayorQuery.isFetching}
              className="px-2.5 py-1 bg-[#FFFFFF] border border-[#111827] hover:bg-[#F3F4F6] text-[#111827] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#111827] ${mayorQuery.isFetching ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              <span>Actualizar</span>
            </button>
          )}
          <button
            onClick={() => setModalEstandarOpen(true)}
            className="px-2.5 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Vista previa e impresión / exportación del Libro Mayor"
          >
            <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Reporte</span>
          </button>
          <select
            value={cuentaSeleccionada}
            onChange={(e) => setCuentaSeleccionada(e.target.value)}
            className="bg-[#FFFFFF] border border-[#111827] px-2.5 py-1 text-[11px] text-[#111827] font-medium cursor-pointer focus:outline-none"
          >
            <option value="TODAS">Todas las cuentas con movimientos ({mayorPorCuenta.length})</option>
            {mayorPorCuenta.map(([codigo, data]) => (
              <option key={codigo} value={codigo}>
                {codigo} — {data.denominacion}
              </option>
            ))}
          </select>
        </div>
      </div>

      {usarServidor && mayorQuery.isPending && (
        <div role="status" className="p-3 border border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] font-medium">
          Cargando Libro Mayor desde PostgreSQL…
        </div>
      )}
      {usarServidor && mayorQuery.isError && (
        <div role="alert" className="p-3 border border-[#B91C1C] bg-[#FFFFFF] text-[#B91C1C] text-[11px] flex items-center justify-between gap-2">
          <span>Error al cargar el Libro Mayor: {(mayorQuery.error as any)?.message || 'Error de conexión'}</span>
          <button
            type="button"
            onClick={() => void mayorQuery.refetch()}
            className="px-2.5 py-1 border border-[#B91C1C] bg-[#FFFFFF] text-[#B91C1C] font-semibold text-[11px] cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* List of Accounts */}
      <div className="space-y-3">
        {cuentasFiltradas.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#111827] p-6 text-center text-[#4B5563] text-[11px]">
            No se encontraron movimientos de mayor para el filtro especificado.
          </div>
        ) : (
          cuentasFiltradas.map(([codigo, { denominacion, movimientos }]) => {
            const totalDebe = movimientos.reduce((a, m) => a + m.debe, 0);
            const totalHaber = movimientos.reduce((a, m) => a + m.haber, 0);
            const saldo = totalDebe - totalHaber;

            return (
              <div key={codigo} className="bg-[#FFFFFF] border border-[#111827] overflow-hidden">
                {/* Account Header */}
                <div className="bg-[#FFFFFF] px-3 py-2 border-b border-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2.5">
                    <span className="tabular-nums font-bold text-[#111827] text-[11px] bg-[#FFFFFF] px-1.5 py-0.5 border border-[#111827]">
                      {codigo}
                    </span>
                    <span className="font-bold text-[#111827] text-[11px]">
                      {denominacion}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-[11px] tabular-nums font-bold text-[#111827]">
                    <span className="text-[#4B5563]">Debe: <span className="text-[#111827]">S/ {totalDebe.toFixed(2)}</span></span>
                    <span className="text-[#4B5563]">Haber: <span className="text-[#111827]">S/ {totalHaber.toFixed(2)}</span></span>
                    <span className="text-[#111827]">
                      Saldo: S/ {Math.abs(saldo).toFixed(2)} {saldo >= 0 ? '(Deudor)' : '(Acreedor)'}
                    </span>
                  </div>
                </div>

                {/* Table of Movements */}
                <table className="w-full text-[11px] text-left border-collapse tabular-nums">
                  <thead className="bg-[#FFFFFF] text-[#111827] font-bold border-b border-[#111827] text-[10.5px] uppercase">
                    <tr>
                      <th className="px-3 py-1.5">Fecha</th>
                      <th className="px-3 py-1.5">Asiento</th>
                      <th className="px-3 py-1.5">Glosa de Operación</th>
                      <th className="px-3 py-1.5">Comprobante Ref.</th>
                      <th className="px-3 py-1.5 text-right">Debe</th>
                      <th className="px-3 py-1.5 text-right">Haber</th>
                      <th className="px-3 py-1.5 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movimientos.map((m, idx) => (
                      <tr key={`${codigo}-${idx}`} className="bg-[#FFFFFF] hover:bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#111827]">
                        <td className="px-3 py-1.5 text-[#4B5563]">{m.fecha}</td>
                        <td className="px-3 py-1.5 font-bold text-[#111827]">{m.numeroAsiento}</td>
                        <td className="px-3 py-1.5 text-[#111827]">{m.glosa}</td>
                        <td className="px-3 py-1.5 text-[#4B5563]">{m.referencia || '—'}</td>
                        <td className="px-3 py-1.5 text-right font-semibold text-[#111827]">
                          {m.debe > 0 ? m.debe.toFixed(2) : '-'}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-[#111827]">
                          {m.haber > 0 ? m.haber.toFixed(2) : '-'}
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <button
                            onClick={() => navegarCruzado('diario', m.numeroAsiento)}
                            className="px-2 py-0.5 border border-[#111827] bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] text-[10.5px] font-semibold cursor-pointer"
                            title="Ver en Libro Diario"
                          >
                            Ver Asiento →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#FFFFFF] border-t border-b border-[#111827] font-bold text-[#111827]">
                    <tr>
                      <td colSpan={4} className="px-3 py-1.5 text-right uppercase text-[10.5px]">
                        TOTAL CUENTA {codigo}:
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {totalDebe.toFixed(2)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {totalHaber.toFixed(2)}
                      </td>
                      <td className="px-3 py-1.5" />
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
