import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { useToast } from '../../context/ToastContext';

interface CentroCostoDto {
  id: string;
  empresaId: string;
  codigo: string;
  descripcion: string;
  isActive: boolean;
  createdAt: string;
}

export const CentrosCostoView: React.FC = () => {
  const { success, error } = useToast();
  const { empresaId } = useEmpresaPeriodo();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [descripcion, setDescripcion] = useState('');

  const { data: centros = [], isLoading, refetch } = useQuery<CentroCostoDto[]>({
    queryKey: ['centrosCosto', empresaId],
    queryFn: async () => {
      const res: any = await apiClient.get(`/empresas/${empresaId}/centros-costo`);
      const data = res?.data?.data ?? res?.data ?? [];
      return Array.isArray(data) ? data : [];
    },
    enabled: Boolean(empresaId),
  });

  const crearMutation = useMutation({
    mutationFn: async (payload: { codigo: string; descripcion: string }) => {
      const res: any = await apiClient.post(`/empresas/${empresaId}/centros-costo`, payload);
      return res?.data?.data ?? res?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['centrosCosto', empresaId] });
    },
  });

  const toggleEstadoMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const res: any = await apiClient.put(`/empresas/${empresaId}/centros-costo/${id}`, { isActive });
      return res?.data?.data ?? res?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['centrosCosto', empresaId] });
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: async (id: string) => {
      const res: any = await apiClient.delete(`/empresas/${empresaId}/centros-costo/${id}`);
      return res?.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['centrosCosto', empresaId] });
    },
  });

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigo.trim() || !descripcion.trim()) return;
    try {
      await crearMutation.mutateAsync({
        codigo: codigo.trim().toUpperCase(),
        descripcion: descripcion.trim(),
      });
      setModalOpen(false);
      setCodigo('');
      setDescripcion('');
      success(`Centro de costo ${codigo.trim().toUpperCase()} guardado en PostgreSQL.`);
    } catch (err: any) {
      error(err?.response?.data?.error || err?.message || 'No se pudo crear el centro de costo.');
    }
  };

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Centros de Costo y Destinos Analíticos (Elemento 9)"
        subtitulo={
          isLoading
            ? 'Cargando tabla centros_costo desde PostgreSQL…'
            : `${centros.length} centros de costo persistidos para la empresa activa`
        }
        onNuevo={() => setModalOpen(true)}
        labelNuevo="Nuevo Centro de Costo"
        onRefrescar={() => {
          void refetch();
        }}
      />

      <TablaDensa
        datos={centros}
        rowKey={(c) => c.id}
        columnas={[
          {
            key: 'codigo',
            header: 'Código',
            width: '130px',
            render: (c) => <span className="font-mono font-semibold">{c.codigo}</span>,
          },
          {
            key: 'descripcion',
            header: 'Descripción del Centro de Costo',
            render: (c) => <span className="font-medium text-[#1D1D1F]">{c.descripcion}</span>,
          },
          {
            key: 'isActive',
            header: 'Estado',
            width: '120px',
            align: 'center',
            render: (c) => (
              <button
                type="button"
                onClick={() =>
                  toggleEstadoMutation.mutate({ id: c.id, isActive: !c.isActive })
                }
                className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer ${
                  c.isActive
                    ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-800'
                    : 'border-black/[0.12] bg-black/[0.04] text-[#6E6E73]'
                }`}
              >
                {c.isActive ? 'ACTIVO' : 'INACTIVO'}
              </button>
            ),
          },
          {
            key: 'acciones',
            header: 'Acciones',
            width: '90px',
            align: 'center',
            render: (c) => (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await eliminarMutation.mutateAsync(c.id);
                    success(`Centro de costo ${c.codigo} actualizado.`);
                  } catch (err: any) {
                    error(err?.response?.data?.error || err?.message || 'Error eliminando centro de costo');
                  }
                }}
                className="p-1.5 rounded hover:bg-red-50 text-[#6E6E73] hover:text-red-700 cursor-pointer"
                title="Eliminar o desactivar centro de costo"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ),
          },
        ]}
      />

      <VentanaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        titulo="Registrar Centro de Costo"
        ancho="sm"
      >
        <form onSubmit={handleCrear} className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Código (ej. CC-100)</label>
            <input
              type="text"
              required
              maxLength={20}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              placeholder="CC-100"
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono uppercase text-[#1D1D1F]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Descripción</label>
            <input
              type="text"
              required
              maxLength={120}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Administración General y Finanzas"
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg text-[#1D1D1F]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white hover:bg-black/[0.04] text-[#1D1D1F] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={crearMutation.isPending}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              {crearMutation.isPending ? 'Guardando…' : 'Guardar Centro'}
            </button>
          </div>
        </form>
      </VentanaModal>
    </div>
  );
};
