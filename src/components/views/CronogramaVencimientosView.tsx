import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Edit3, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';

interface FilaCronograma {
  periodo: string;
  ultimoDigitoRuc: string;
  fechaVencimientoPdt621: string;
  fechaVencimientoPlame?: string;
  fechaVencimientoSire?: string;
  fuenteResolucion?: string;
}

export const CronogramaVencimientosView: React.FC = () => {
  const { success, error } = useToast();
  const { empresaActiva, periodo } = useEmpresaPeriodo();
  const queryClient = useQueryClient();

  const [periodoConsulta, setPeriodoConsulta] = useState(periodo || '2026-09');
  const [editando, setEditando] = useState<FilaCronograma | null>(null);
  const rucEmpresa = empresaActiva?.ruc || '20100000001';

  const { data, isLoading, refetch } = useQuery<{ filas: FilaCronograma[]; alertaEmpresa?: any } | null>({
    queryKey: ['cronogramaVencimientos', periodoConsulta, rucEmpresa],
    queryFn: async () => {
      const res: any = await apiClient.get('/tributos/cronograma', {
        params: { periodo: periodoConsulta, ruc: rucEmpresa },
      });
      return res?.data ?? res ?? null;
    },
  });

  const actualizarMutation = useMutation({
    mutationFn: async (fila: FilaCronograma) => {
      const res: any = await apiClient.put('/tributos/cronograma', {
        periodo: periodoConsulta,
        ultimoDigitoRuc: fila.ultimoDigitoRuc,
        fechaVencimientoPdt621: fila.fechaVencimientoPdt621,
        fechaVencimientoPlame: fila.fechaVencimientoPlame || undefined,
        fechaVencimientoSire: fila.fechaVencimientoSire || undefined,
        fuenteResolucion: fila.fuenteResolucion || undefined,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cronogramaVencimientos'] });
      setEditando(null);
      success('Fecha de vencimiento actualizada en el cronograma.');
    },
    onError: (err: any) => error(err?.message || 'Solo un Administrador puede editar el cronograma.'),
  });

  const filas = Array.isArray(data?.filas) ? data!.filas : [];
  const digitoActivo = rucEmpresa.slice(-1);

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Cronograma Oficial de Vencimientos SUNAT (PDT 621 / PLAME / SIRE)"
        subtitulo={`Empresa RUC ${rucEmpresa} (Último dígito: ${digitoActivo}) · Período ${periodoConsulta}`}
        acciones={[
          {
            id: 'refrescar-cron',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void refetch();
            },
          },
        ]}
        derecha={
          <input
            type="month"
            value={periodoConsulta}
            onChange={(e) => setPeriodoConsulta(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white"
          />
        }
      />

      {data?.alertaEmpresa && (
        <AvisoBanner variante={data.alertaEmpresa.estado === 'VENCIDO' ? 'error' : 'info'}>
          <strong>Tu empresa (Dígito {digitoActivo}):</strong> Vencimiento PDT 621 el{' '}
          <span className="font-mono font-semibold">{data.alertaEmpresa.fechaVencimiento}</span> —{' '}
          {data.alertaEmpresa.mensaje || data.alertaEmpresa.estado}
        </AvisoBanner>
      )}

      {isLoading ? (
        <div className="py-8 text-center text-[#6E6E73]">Consultando cronograma desde backend…</div>
      ) : (
        <TablaDensa
          datos={filas}
          rowKey={(f) => `${f.periodo}-${f.ultimoDigitoRuc}`}
          columnas={[
            {
              key: 'ultimoDigitoRuc',
              header: 'Dígito RUC',
              width: '100px',
              align: 'center',
              render: (f) => (
                <span
                  className={`font-mono font-semibold px-2 py-0.5 rounded ${
                    f.ultimoDigitoRuc === digitoActivo ? 'bg-[#1D1D1F] text-white' : ''
                  }`}
                >
                  {f.ultimoDigitoRuc === 'B' ? 'Buenos Contrib.' : `Dígito ${f.ultimoDigitoRuc}`}
                </span>
              ),
            },
            {
              key: 'fechaVencimientoPdt621',
              header: 'Venc. PDT 621',
              render: (f) => <span className="font-mono font-medium">{f.fechaVencimientoPdt621 || '—'}</span>,
            },
            {
              key: 'fechaVencimientoPlame',
              header: 'Venc. PLAME',
              render: (f) => <span className="font-mono">{f.fechaVencimientoPlame || '—'}</span>,
            },
            {
              key: 'fechaVencimientoSire',
              header: 'Venc. SIRE',
              render: (f) => <span className="font-mono">{f.fechaVencimientoSire || '—'}</span>,
            },
            {
              key: 'fuenteResolucion',
              header: 'Resolución SUNAT',
              render: (f) => <span className="text-[#6E6E73]">{f.fuenteResolucion || 'Cronograma SUNAT'}</span>,
            },
            {
              key: 'acciones',
              header: 'Editar',
              width: '80px',
              align: 'center',
              render: (f) => (
                <button
                  type="button"
                  onClick={() => setEditando({ ...f })}
                  className="p-1.5 rounded hover:bg-black/[0.05] text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                  title="Editar fecha de vencimiento (Solo Administrador)"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              ),
            },
          ]}
        />
      )}

      <VentanaModal
        isOpen={Boolean(editando)}
        onClose={() => setEditando(null)}
        titulo={`Editar Vencimiento — Dígito ${editando?.ultimoDigitoRuc || ''}`}
        ancho="sm"
      >
        {editando && (
          <div className="space-y-3 text-[12px]">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha PDT 621</label>
              <input
                type="date"
                value={editando.fechaVencimientoPdt621 || ''}
                onChange={(e) => setEditando({ ...editando, fechaVencimientoPdt621: e.target.value })}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha PLAME</label>
              <input
                type="date"
                value={editando.fechaVencimientoPlame || ''}
                onChange={(e) => setEditando({ ...editando, fechaVencimientoPlame: e.target.value })}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha SIRE</label>
              <input
                type="date"
                value={editando.fechaVencimientoSire || ''}
                onChange={(e) => setEditando({ ...editando, fechaVencimientoSire: e.target.value })}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={actualizarMutation.isPending}
                onClick={() => actualizarMutation.mutate(editando)}
                className="px-4 py-2 rounded-lg bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        )}
      </VentanaModal>
    </div>
  );
};
