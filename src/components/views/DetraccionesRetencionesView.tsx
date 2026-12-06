import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';

interface DetraccionItem {
  id: string;
  codigoBien: string;
  descripcionBien?: string;
  porcentaje: number;
  monto: number;
  cuentaBancoNacion?: string;
  numeroConstancia?: string;
  fechaDeposito?: string;
  estado: 'PENDIENTE' | 'DEPOSITADA' | 'NO_APLICA';
  permiteCreditoFiscal: boolean;
}

export const DetraccionesRetencionesView: React.FC = () => {
  const { success, error } = useToast();
  const { empresaId } = useEmpresaPeriodo();
  const queryClient = useQueryClient();

  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'PENDIENTE' | 'DEPOSITADA'>('TODOS');
  const [modalDeposito, setModalDeposito] = useState<{
    open: boolean;
    item: DetraccionItem | null;
    numeroConstancia: string;
    fechaDeposito: string;
  }>({
    open: false,
    item: null,
    numeroConstancia: '',
    fechaDeposito: new Date().toISOString().slice(0, 10),
  });

  const { data: detracciones = [], isLoading, refetch } = useQuery<DetraccionItem[]>({
    queryKey: ['detracciones', empresaId],
    queryFn: async () => {
      const res: any = await apiClient.get(`/empresas/${empresaId}/detracciones`);
      const data = res?.data ?? res ?? [];
      return Array.isArray(data) ? data : [];
    },
    enabled: Boolean(empresaId),
  });

  const depositarMutation = useMutation({
    mutationFn: async (payload: { id: string; numeroConstancia: string; fechaDeposito: string }) => {
      const res: any = await apiClient.post(`/detracciones/${payload.id}/deposito`, {
        numeroConstancia: payload.numeroConstancia,
        fechaDeposito: payload.fechaDeposito,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['detracciones', empresaId] });
      setModalDeposito({ open: false, item: null, numeroConstancia: '', fechaDeposito: new Date().toISOString().slice(0, 10) });
      success('Depósito de detracción SPOT registrado y crédito fiscal habilitado.');
    },
    onError: (err: any) => error(err?.message || 'Error registrando depósito SPOT.'),
  });

  const filtradas = useMemo(
    () => detracciones.filter((d) => filtroEstado === 'TODOS' || d.estado === filtroEstado),
    [detracciones, filtroEstado]
  );

  const totalPendiente = useMemo(
    () => detracciones.filter((d) => d.estado === 'PENDIENTE').reduce((acc, d) => acc + Number(d.monto || 0), 0),
    [detracciones]
  );

  const totalDepositado = useMemo(
    () => detracciones.filter((d) => d.estado === 'DEPOSITADA').reduce((acc, d) => acc + Number(d.monto || 0), 0),
    [detracciones]
  );

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Control de Detracciones SPOT y Habilitación de Crédito Fiscal"
        subtitulo="Datos en vivo desde PostgreSQL (/api/empresas/:id/detracciones)"
        acciones={[
          {
            id: 'refrescar-detr',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void refetch();
            },
          },
        ]}
        derecha={
          <select
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value as any)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white"
          >
            <option value="TODOS">Todas ({detracciones.length})</option>
            <option value="PENDIENTE">Pendientes</option>
            <option value="DEPOSITADA">Depositadas</option>
          </select>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl border border-black/[0.08]">
          <div className="text-[11px] text-[#6E6E73]">Detracciones Pendientes</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 mt-1">
            S/ {totalPendiente.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-black/[0.08]">
          <div className="text-[11px] text-[#6E6E73]">Detracciones Depositadas</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
            S/ {totalDepositado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-black/[0.08]">
          <div className="text-[11px] text-[#6E6E73]">Total Registros SPOT</div>
          <div className="text-lg font-semibold font-mono tabular-nums mt-1">{detracciones.length}</div>
        </div>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-[#6E6E73]">Consultando detracciones desde PostgreSQL…</div>
      ) : filtradas.length === 0 ? (
        <AvisoBanner variante="info">
          No existen detracciones registradas para esta empresa con el filtro seleccionado.
        </AvisoBanner>
      ) : (
        <TablaDensa
          datos={filtradas}
          rowKey={(d) => d.id}
          columnas={[
            {
              key: 'codigoBien',
              header: 'Código Bien/Serv.',
              width: '120px',
              render: (d) => <span className="font-mono font-semibold">{d.codigoBien}</span>,
            },
            {
              key: 'descripcionBien',
              header: 'Descripción SPOT',
              render: (d) => <span>{d.descripcionBien || 'Bien o servicio sujeto a SPOT'}</span>,
            },
            {
              key: 'porcentaje',
              header: '%',
              width: '70px',
              align: 'right',
              numeric: true,
              render: (d) => <span className="font-mono">{Number(d.porcentaje || 0).toFixed(1)}%</span>,
            },
            {
              key: 'monto',
              header: 'Monto SPOT (S/)',
              width: '130px',
              align: 'right',
              numeric: true,
              render: (d) => <span className="font-mono font-semibold">{Number(d.monto || 0).toFixed(2)}</span>,
            },
            {
              key: 'numeroConstancia',
              header: 'Constancia BN',
              width: '140px',
              render: (d) => <span className="font-mono">{d.numeroConstancia || '—'}</span>,
            },
            {
              key: 'estado',
              header: 'Estado',
              width: '120px',
              render: (d) => (
                <span className={`text-[11px] font-medium ${d.estado === 'DEPOSITADA' ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {d.estado}
                </span>
              ),
            },
            {
              key: 'acciones',
              header: 'Acción',
              width: '145px',
              align: 'center',
              render: (d) =>
                d.estado === 'PENDIENTE' ? (
                  <button
                    type="button"
                    onClick={() =>
                      setModalDeposito({
                        open: true,
                        item: d,
                        numeroConstancia: '',
                        fechaDeposito: new Date().toISOString().slice(0, 10),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1D1D1F] text-white text-[11px] cursor-pointer"
                  >
                    <CheckCircle2 className="w-3 h-3" /> Registrar Depósito
                  </button>
                ) : (
                  <span className="text-[11px] text-[#6E6E73]">{d.fechaDeposito?.slice(0, 10) || 'Acreditado'}</span>
                ),
            },
          ]}
        />
      )}

      <VentanaModal
        isOpen={modalDeposito.open}
        onClose={() => setModalDeposito((prev) => ({ ...prev, open: false }))}
        titulo="Registrar Constancia de Depósito SPOT"
        ancho="sm"
      >
        <div className="space-y-3 text-[12px]">
          <p className="text-[#6E6E73]">
            Monto a depositar:{' '}
            <strong className="font-mono text-[#1D1D1F]">
              S/ {Number(modalDeposito.item?.monto || 0).toFixed(2)}
            </strong>
          </p>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">N° Constancia Banco de la Nación</label>
            <input
              type="text"
              value={modalDeposito.numeroConstancia}
              onChange={(e) => setModalDeposito((prev) => ({ ...prev, numeroConstancia: e.target.value }))}
              placeholder="Ej. 142589631"
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha de Depósito</label>
            <input
              type="date"
              value={modalDeposito.fechaDeposito}
              onChange={(e) => setModalDeposito((prev) => ({ ...prev, fechaDeposito: e.target.value }))}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalDeposito((prev) => ({ ...prev, open: false }))}
              className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={depositarMutation.isPending || !modalDeposito.numeroConstancia.trim()}
              onClick={() => {
                if (!modalDeposito.item) return;
                depositarMutation.mutate({
                  id: modalDeposito.item.id,
                  numeroConstancia: modalDeposito.numeroConstancia.trim(),
                  fechaDeposito: modalDeposito.fechaDeposito,
                });
              }}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              Confirmar Depósito
            </button>
          </div>
        </div>
      </VentanaModal>
    </div>
  );
};
