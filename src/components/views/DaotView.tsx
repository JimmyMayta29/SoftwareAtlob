import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Ban, RotateCcw, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';

interface RegistroTerceroDaot {
  tipoDocIdentidad: string;
  numeroDocIdentidad: string;
  razonSocialONombres: string;
  baseCompras: number;
  baseVentas: number;
  baseOperaciones: number;
  cantidadComprobantes: number;
  superaUmbral2Uit: boolean;
  condicion: 'DECLARABLE' | 'EXCEPTUADO' | 'EXCLUIDO_DEPURACION';
  excluidoManualmente?: boolean;
  motivoExclusion?: string;
  exclusionId?: string;
}

interface ResumenDaot {
  anio: number;
  uitAnual: number;
  umbral2Uit: number;
  totalTercerosEvaluados: number;
  totalTercerosDeclarables: number;
  totalTercerosExcluidos: number;
  baseTotalDeclarable: number;
  registros: RegistroTerceroDaot[];
  txtGenerado?: string;
  txtCostos?: string;
  txtIngresos?: string;
  nombreArchivoTxt?: string;
}

export const DaotView: React.FC = () => {
  const { success, error } = useToast();
  const { empresaId, periodo } = useEmpresaPeriodo();
  const queryClient = useQueryClient();

  const [anio, setAnio] = useState<number>(Number((periodo || '2026-09').slice(0, 4)) || 2026);
  const [filtroCondicion, setFiltroCondicion] = useState<'TODOS' | 'DECLARABLE' | 'EXCLUIDO_DEPURACION'>('TODOS');
  const [modalExcluir, setModalExcluir] = useState<{ open: boolean; tercero: RegistroTerceroDaot | null; motivo: string }>({
    open: false,
    tercero: null,
    motivo: 'Operación exonerada o sustento de depuración DAOT',
  });

  const { data: daot, isLoading, refetch } = useQuery<ResumenDaot | null>({
    queryKey: ['daotResumen', empresaId, anio],
    queryFn: async () => {
      const res: any = await apiClient.get('/tributos/daot', { params: { anio } });
      return res?.data ?? res ?? null;
    },
    enabled: Boolean(empresaId),
  });

  const excluirMutation = useMutation({
    mutationFn: async (payload: { rucTercero: string; razonSocialTercero?: string; motivoExclusion: string }) => {
      const res: any = await apiClient.post('/tributos/daot/excluir', {
        anio,
        tipoOperacion: 'AMBOS',
        ...payload,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['daotResumen', empresaId, anio] });
      setModalExcluir({ open: false, tercero: null, motivo: '' });
      success('Exclusión DAOT registrada.');
    },
    onError: (err: any) => error(err?.message || 'No se pudo registrar la exclusión.'),
  });

  const restaurarMutation = useMutation({
    mutationFn: async (exclusionId: string) => {
      const res: any = await apiClient.delete(`/tributos/daot/excluir/${exclusionId}`, { params: { anio } });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['daotResumen', empresaId, anio] });
      success('Tercero restaurado en la declaración DAOT.');
    },
    onError: (err: any) => error(err?.message || 'No se pudo restaurar el tercero.'),
  });

  const registros = Array.isArray(daot?.registros) ? daot!.registros : [];
  const filtrados = registros.filter((r) => filtroCondicion === 'TODOS' || r.condicion === filtroCondicion);

  const handleDescargarTxt = () => {
    const contenido = daot?.txtGenerado || '';
    if (!contenido) {
      error('No hay registros declarables para generar el archivo TXT DAOT.');
      return;
    }
    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = daot?.nombreArchivoTxt || `DAOT_${anio}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    success(`Archivo ${a.download} descargado.`);
  };

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="DAOT"
        subtitulo={
          daot
            ? `Ejercicio ${daot.anio} · UIT S/ ${daot.uitAnual.toFixed(2)} · Umbral 2 UIT: S/ ${daot.umbral2Uit.toFixed(2)}`
            : 'Consultando operaciones acumuladas…'
        }
        acciones={[
          {
            id: 'descargar-daot-txt',
            label: 'Exportar TXT PDT 3500',
            icono: Download,
            primario: true,
            disabled: !daot?.txtGenerado,
            onClick: handleDescargarTxt,
          },
          {
            id: 'refrescar-daot',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void refetch();
            },
          },
        ]}
        derecha={
          <div className="flex items-center gap-2">
            <SelectorEmergente
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white font-mono"
            >
              {[2026, 2025, 2024].map((y) => (
                <option key={y} value={y}>
                  Ejercicio {y}
                </option>
              ))}
            </SelectorEmergente>
            <SelectorEmergente
              value={filtroCondicion}
              onChange={(e) => setFiltroCondicion(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white"
            >
              <option value="TODOS">Todos ({registros.length})</option>
              <option value="DECLARABLE">Declarables ({daot?.totalTercerosDeclarables ?? 0})</option>
              <option value="EXCLUIDO_DEPURACION">Excluidos ({daot?.totalTercerosExcluidos ?? 0})</option>
            </SelectorEmergente>
          </div>
        }
      />

      {daot && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-black/[0.08]">
            <div className="text-[11px] text-[#6E6E73]">Terceros Evaluados</div>
            <div className="text-lg font-semibold font-mono tabular-nums mt-1">{daot.totalTercerosEvaluados}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-black/[0.08]">
            <div className="text-[11px] text-[#6E6E73]">Declarables (&gt; 2 UIT)</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
              {daot.totalTercerosDeclarables}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-black/[0.08]">
            <div className="text-[11px] text-[#6E6E73]">Excluidos por Depuración</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 mt-1">
              {daot.totalTercerosExcluidos}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-black/[0.08]">
            <div className="text-[11px] text-[#6E6E73]">Base Total Declarable</div>
            <div className="text-lg font-semibold font-mono tabular-nums mt-1">
              S/ {Number(daot.baseTotalDeclarable || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="py-8 text-center text-[#6E6E73]">Procesando DAOT desde compras y ventas…</div>
      ) : filtrados.length === 0 ? (
        <AvisoBanner variante="info">
          No se encontraron terceros para el ejercicio {anio} con el filtro seleccionado.
        </AvisoBanner>
      ) : (
        <TablaDensa
          datos={filtrados}
          rowKey={(r) => `${r.tipoDocIdentidad}-${r.numeroDocIdentidad}`}
          columnas={[
            {
              key: 'numeroDocIdentidad',
              header: 'RUC / Doc.',
              width: '130px',
              render: (r) => <span className="font-mono font-medium">{r.numeroDocIdentidad}</span>,
            },
            {
              key: 'razonSocialONombres',
              header: 'Razón Social / Tercero',
              render: (r) => <span className="font-medium">{r.razonSocialONombres}</span>,
            },
            {
              key: 'cantidadComprobantes',
              header: 'CP',
              width: '60px',
              align: 'right',
              numeric: true,
              render: (r) => <span className="font-mono">{r.cantidadComprobantes}</span>,
            },
            {
              key: 'baseCompras',
              header: 'Base Compras',
              align: 'right',
              numeric: true,
              render: (r) => <span className="font-mono">{Number(r.baseCompras || 0).toFixed(2)}</span>,
            },
            {
              key: 'baseVentas',
              header: 'Base Ventas',
              align: 'right',
              numeric: true,
              render: (r) => <span className="font-mono">{Number(r.baseVentas || 0).toFixed(2)}</span>,
            },
            {
              key: 'baseOperaciones',
              header: 'Base Acumulada',
              align: 'right',
              numeric: true,
              render: (r) => <span className="font-mono font-semibold">{Number(r.baseOperaciones || 0).toFixed(2)}</span>,
            },
            {
              key: 'condicion',
              header: 'Condición',
              width: '150px',
              render: (r) => <span className="text-[11px] font-medium text-[#6E6E73]">{r.condicion}</span>,
            },
            {
              key: 'acciones',
              header: 'Depuración',
              width: '120px',
              align: 'center',
              render: (r) =>
                r.excluidoManualmente && r.exclusionId ? (
                  <button
                    type="button"
                    onClick={() => restaurarMutation.mutate(r.exclusionId!)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-black/[0.12] hover:bg-black/[0.04] text-[11px] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Restaurar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setModalExcluir({
                        open: true,
                        tercero: r,
                        motivo: 'Operación exonerada o depurada según normativa DAOT',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-black/[0.12] hover:bg-red-50 hover:text-red-700 text-[11px] cursor-pointer"
                  >
                    <Ban className="w-3 h-3" /> Excluir
                  </button>
                ),
            },
          ]}
        />
      )}

      <VentanaModal
        isOpen={modalExcluir.open}
        onClose={() => setModalExcluir({ open: false, tercero: null, motivo: '' })}
        titulo="Excluir Tercero de DAOT"
        ancho="sm"
      >
        <div className="space-y-3 text-[12px]">
          <p className="text-[#6E6E73]">
            Tercero: <strong className="text-[#1D1D1F]">{modalExcluir.tercero?.numeroDocIdentidad} — {modalExcluir.tercero?.razonSocialONombres}</strong>
          </p>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Motivo de exclusión (auditoría)</label>
            <textarea
              rows={3}
              value={modalExcluir.motivo}
              onChange={(e) => setModalExcluir((prev) => ({ ...prev, motivo: e.target.value }))}
              className="w-full p-2.5 border border-black/[0.12] rounded-lg text-[#1D1D1F]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalExcluir({ open: false, tercero: null, motivo: '' })}
              className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={excluirMutation.isPending || modalExcluir.motivo.trim().length < 4}
              onClick={() => {
                if (!modalExcluir.tercero) return;
                excluirMutation.mutate({
                  rucTercero: modalExcluir.tercero.numeroDocIdentidad,
                  razonSocialTercero: modalExcluir.tercero.razonSocialONombres,
                  motivoExclusion: modalExcluir.motivo.trim(),
                });
              }}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              Confirmar Exclusión
            </button>
          </div>
        </div>
      </VentanaModal>
    </div>
  );
};
