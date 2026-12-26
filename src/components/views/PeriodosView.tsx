import { SelectorEmergente } from '../ui/SelectorEmergente';
import { ANIO_DEMO, AVISO_DEMO, PERIODO_DEMO } from '../../../shared/periodoDemo';
import React, { useState } from 'react';
import { 
  Calendar, 
  Lock, 
  Unlock, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert, 
  RefreshCw,
  Clock,
  ArrowRightCircle,
  Sparkles,
  Check
} from 'lucide-react';
import { usePeriodosList, useCerrarPeriodo, useReabrirPeriodo } from '../../hooks/useAsientos';
import { useToast } from '../../context/ToastContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';

const NOMBRES_PERIODOS: Record<number, { etiqueta: string; detalle: string; esEspecial?: boolean }> = {
  0: { etiqueta: '00 · Apertura', detalle: 'Asiento Inicial y Saldos de Apertura', esEspecial: true },
  1: { etiqueta: '01 · Enero', detalle: 'Operaciones de Enero' },
  2: { etiqueta: '02 · Febrero', detalle: 'Operaciones de Febrero' },
  3: { etiqueta: '03 · Marzo', detalle: 'Operaciones de Marzo' },
  4: { etiqueta: '04 · Abril', detalle: 'Operaciones de Abril' },
  5: { etiqueta: '05 · Mayo', detalle: 'Operaciones de Mayo' },
  6: { etiqueta: '06 · Junio', detalle: 'Operaciones de Junio' },
  7: { etiqueta: '07 · Julio', detalle: 'Operaciones de Julio' },
  8: { etiqueta: '08 · Agosto', detalle: 'Operaciones de Agosto' },
  9: { etiqueta: '09 · Setiembre', detalle: 'Operaciones de Setiembre' },
  10: { etiqueta: '10 · Octubre', detalle: 'Operaciones de Octubre' },
  11: { etiqueta: '11 · Noviembre', detalle: 'Operaciones de Noviembre' },
  12: { etiqueta: '12 · Diciembre', detalle: 'Operaciones de Diciembre' },
  13: { etiqueta: '13 · Cierre Anual', detalle: 'Regularización, Cuentas 8 y Cierre PCGE', esEspecial: true }
};

interface PeriodosViewProps {
  empresaId: string;
}

export const PeriodosView: React.FC<PeriodosViewProps> = ({ empresaId }) => {
  const { success, error, info } = useToast();
  const { periodo: periodoActivo, setPeriodo, empresaActiva } = useEmpresaPeriodo();
  const [anioNormal, setAnio] = useState<number>(2026);
  const anio = empresaActiva?.esDemo ? ANIO_DEMO : anioNormal;
  const [isReabrirModalOpen, setIsReabrirModalOpen] = useState(false);
  const [periodoAReabrirId, setPeriodoAReabrirId] = useState<string | null>(null);
  const [motivoReapertura, setMotivoReapertura] = useState('');

  const [modalCerrar, setModalCerrar] = useState<{ open: boolean; periodoId: string }>({
    open: false,
    periodoId: ''
  });

  const { data: periodos = [], isLoading, refetch } = usePeriodosList(empresaId, anio);
  const cerrarMutation = useCerrarPeriodo(empresaId);
  const reabrirMutation = useReabrirPeriodo(empresaId);

  const handleSeleccionarPeriodo = (codigoPeriodo: string, etiqueta: string) => {
    setPeriodo(codigoPeriodo);
    success(`Período de trabajo establecido en ${codigoPeriodo} (${etiqueta}). Todas las vistas consultarán este período.`, 'Período de Trabajo Activo');
  };

  const handleSolicitarCerrar = (periodoId: string) => {
    setModalCerrar({ open: true, periodoId });
  };

  const handleConfirmarCerrar = async () => {
    if (!modalCerrar.periodoId) return;
    try {
      await cerrarMutation.mutateAsync(modalCerrar.periodoId);
      setModalCerrar({ open: false, periodoId: '' });
      refetch();
      success('Período contable cerrado y sellado con éxito. Libros y asientos bloqueados.', 'Período Cerrado');
    } catch (err: any) {
      error(`Error al cerrar período: ${err.message}`, 'Fallo al Cerrar');
    }
  };

  const handleConfirmarReabrir = async () => {
    if (!periodoAReabrirId) return;
    try {
      await reabrirMutation.mutateAsync({
        periodoId: periodoAReabrirId,
        motivo: motivoReapertura
      });
      setIsReabrirModalOpen(false);
      setPeriodoAReabrirId(null);
      setMotivoReapertura('');
      refetch();
      success('Período contable reabierto bajo auditoría estricta.', 'Reapertura Autorizada');
    } catch (err: any) {
      error(`Error al reabrir período: ${err.message}`, 'Fallo de Reapertura');
    }
  };

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      {empresaActiva?.esDemo && <p className="rounded-md bg-blue-50 p-3 text-blue-900">{AVISO_DEMO}</p>}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.08] pb-3">
        <div>
          <h2 className="text-[14px] font-bold text-[#1D1D1F] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
            Control de Períodos Contables & Cierres Mensuales
          </h2>

        </div>

        <div className="flex items-center gap-1.5">
          <SelectorEmergente
            disabled={empresaActiva?.esDemo}
            value={anio}
            onChange={(e) => setAnio(Number(e.target.value))}
            className="px-2.5 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] font-semibold text-[#1D1D1F] focus:outline-none tabular-nums"
          >
            <option value={2025}>Ejercicio 2025</option>
            <option value={2026}>Ejercicio 2026</option>
            <option value={2027}>Ejercicio 2027</option>
          </SelectorEmergente>

          <button
            onClick={() => refetch()}
            className="p-1.5 bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] hover:bg-black/[0.04] rounded-md cursor-pointer"
            title="Refrescar períodos"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Grid de Meses */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {isLoading ? (
          <div className="col-span-full py-10 text-center text-[#6E6E73] text-[11px] flex items-center justify-center gap-2">
            <Clock className="w-4 h-4 animate-spin" strokeWidth={1.5} />
            Cargando estado de períodos...
          </div>
        ) : (
          periodos.filter(p => !empresaActiva?.esDemo || p.codigoPeriodo === PERIODO_DEMO).map((p: any) => {
            const isCerrado = p.estado === 'CERRADO';
            const esActivo = p.codigoPeriodo === periodoActivo;
            const infoPeriodo = NOMBRES_PERIODOS[p.mes] || { etiqueta: `Mes ${p.mes}`, detalle: 'Operaciones del mes' };

            return (
              <div
                key={p.id}
                className={`p-3 rounded-md border flex flex-col justify-between bg-[#FFFFFF] ${
                  esActivo
                    ? 'border-black/[0.10] ring-1 ring-[#111827]'
                    : 'border-[#CBD5E1] hover:border-black/25'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-[#1D1D1F] text-[12px]">{infoPeriodo.etiqueta}</span>
                        {esActivo && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#1D1D1F] text-[#FFFFFF] border border-[#1D1D1F]">
                            <Check className="w-2.5 h-2.5" strokeWidth={1.5} /> EN USO
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] text-[#6E6E73] mt-0.5 line-clamp-1" title={infoPeriodo.detalle}>
                        {infoPeriodo.detalle}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 bg-[#FFFFFF] border ${
                        isCerrado
                          ? 'text-[#B91C1C] border-[#B91C1C]'
                          : 'text-[#1D1D1F] border-black/[0.10]'
                      }`}
                    >
                      {isCerrado ? (
                        <>
                          <Lock className="w-3 h-3" strokeWidth={1.5} />
                          CERRADO
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" strokeWidth={1.5} />
                          ABIERTO
                        </>
                      )}
                    </span>
                  </div>

                  <div className="space-y-1 text-[11px] text-[#6E6E73] my-2.5 tabular-nums">
                    <div className="flex justify-between">
                      <span>Código:</span>
                      <span className="font-mono font-bold text-[#1D1D1F]">{p.codigoPeriodo}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Asientos Contables:</span>
                      <span className="font-bold text-[#1D1D1F]">{p.totalAsientos ?? 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Borradores pendientes:</span>
                      <span className={`font-bold ${(p.asientosBorrador ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`}>
                        {p.asientosBorrador ?? 0}
                      </span>
                    </div>
                    {isCerrado && p.cerradoAt && (
                      <div className="text-[10px] text-[#6E6E73] pt-1 border-t border-[#E5E7EB]">
                        Cerrado el: {new Date(p.cerradoAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                  {esActivo ? (
                    <span className="text-[11px] font-bold text-[#1D1D1F] flex items-center gap-1 py-1">
                      <Check className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} /> Período activo
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSeleccionarPeriodo(p.codigoPeriodo, infoPeriodo.etiqueta)}
                      className="px-2.5 py-1 rounded-md bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      title="Activar como período contable de trabajo"
                    >
                      <ArrowRightCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Ingresar
                    </button>
                  )}

                  {isCerrado ? (
                    <button
                      onClick={() => {
                        setPeriodoAReabrirId(p.id);
                        setIsReabrirModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#FFFFFF] hover:bg-[#FEF2F2] text-[#B91C1C] border border-black/[0.10] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-[#B91C1C]" strokeWidth={1.5} />
                      Reabrir
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSolicitarCerrar(p.id)}
                      disabled={cerrarMutation.isPending}
                      className="px-2.5 py-1 rounded-md bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Cerrar
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Confirmar Cierre */}
      {modalCerrar.open && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-md w-full p-4 space-y-3 border border-black/[0.10]">
            <div className="flex items-center gap-2 text-[#1D1D1F] font-bold text-[12px] border-b border-black/[0.08] pb-2">
              <Lock className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
              Confirmar Cierre de Período Contable
            </div>
            <p className="text-[11px] text-[#6E6E73] leading-relaxed">
              ¿Está seguro de cerrar este período contable? Se validará que no existan borradores pendientes y que el balance cuadre antes del sellado definitivo.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => setModalCerrar({ open: false, periodoId: '' })}
                className="px-3 py-1 rounded-md bg-[#FFFFFF] border border-black/[0.10] text-[11px] font-semibold text-[#1D1D1F] hover:bg-black/[0.04] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarCerrar}
                disabled={cerrarMutation.isPending}
                className="px-3 py-1 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold cursor-pointer"
              >
                {cerrarMutation.isPending ? 'Cerrando...' : 'Confirmar Cierre'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Reapertura con Auditoría */}
      {isReabrirModalOpen && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-md w-full p-4 space-y-3 border border-black/[0.10]">
            <div className="flex items-center gap-2 text-[#B91C1C] border-b border-black/[0.08] pb-2">
              <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              <h3 className="text-[12px] font-bold text-[#1D1D1F]">Solicitud de Reapertura de Período</h3>
            </div>
            <p className="text-[11px] text-[#6E6E73] leading-relaxed">
              La reapertura de un período cerrado es un evento excepcional que queda registrado en la cadena criptográfica de auditoría para trazabilidad ante la SUNAT.
            </p>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[#1D1D1F]">
                Motivo justificado de reapertura (mínimo 10 caracteres):
              </label>
              <textarea
                value={motivoReapertura}
                onChange={(e) => setMotivoReapertura(e.target.value)}
                placeholder="Indique detalladamente por qué se reabre el período..."
                rows={3}
                className="w-full p-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setIsReabrirModalOpen(false);
                  setPeriodoAReabrirId(null);
                }}
                className="px-3 py-1 rounded-md bg-[#FFFFFF] hover:bg-black/[0.04] border border-black/[0.10] text-[11px] font-semibold text-[#1D1D1F] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarReabrir}
                disabled={motivoReapertura.trim().length < 10}
                className="px-3 py-1 rounded-md bg-[#FFFFFF] hover:bg-[#FEF2F2] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#B91C1C] border border-black/[0.10] text-[11px] font-semibold cursor-pointer"
              >
                Autorizar Reapertura
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
