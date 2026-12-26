import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Edit3, History } from 'lucide-react';
import { apiClient } from '../../api/client';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { useToast } from '../../context/ToastContext';

interface ParametroTributarioDto {
  codigoParametro: string;
  descripcion: string;
  valorNumerico: number;
  vigenteDesde: string;
  vigenteHasta?: string | null;
  categoria: 'IGV' | 'RENTA' | 'LABORAL' | 'DETRACCIONES' | 'UIT' | 'AFP';
}

export const ParametrosTributariosView: React.FC = () => {
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);

  const [codigoParametro, setCodigoParametro] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [valorNumerico, setValorNumerico] = useState<number>(0);
  const [vigenteDesde, setVigenteDesde] = useState('2026-01-01');
  const [categoria, setCategoria] = useState<ParametroTributarioDto['categoria']>('UIT');
  const [motivo, setMotivo] = useState('Actualización normativa anual');

  const { data: parametros = [], isLoading, refetch } = useQuery<ParametroTributarioDto[]>({
    queryKey: ['parametrosTributarios'],
    queryFn: async () => {
      const res: any = await apiClient.get('/parametros');
      const data = res?.data ?? res ?? [];
      return Array.isArray(data) ? data : [];
    },
  });

  const { data: historial = [] } = useQuery<any[]>({
    queryKey: ['parametrosTributariosHistorial'],
    queryFn: async () => {
      const res: any = await apiClient.get('/parametros/historial');
      const data = res?.data ?? res ?? [];
      return Array.isArray(data) ? data : [];
    },
    enabled: verHistorial,
  });

  const guardarMutation = useMutation({
    mutationFn: async (payload: ParametroTributarioDto & { motivo?: string }) => {
      const res: any = await apiClient.post('/parametros', payload);
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['parametrosTributarios'] });
      queryClient.invalidateQueries({ queryKey: ['parametrosTributariosHistorial'] });
      setModalOpen(false);
      success('Parámetro tributario guardado.');
    },
    onError: (err: any) => error(err?.message || 'No se pudo guardar el parámetro tributario.'),
  });

  const abrirEdicion = (p?: ParametroTributarioDto) => {
    if (p) {
      setCodigoParametro(p.codigoParametro);
      setDescripcion(p.descripcion);
      setValorNumerico(Number(p.valorNumerico));
      setVigenteDesde(String(p.vigenteDesde || '2026-01-01').slice(0, 10));
      setCategoria(p.categoria || 'RENTA');
    } else {
      setCodigoParametro('');
      setDescripcion('');
      setValorNumerico(0);
      setVigenteDesde('2026-01-01');
      setCategoria('RENTA');
    }
    setModalOpen(true);
  };

  const handleGuardar = (e: React.FormEvent) => {
    e.preventDefault();
    guardarMutation.mutate({
      codigoParametro: codigoParametro.trim().toUpperCase(),
      descripcion: descripcion.trim(),
      valorNumerico: Number(valorNumerico),
      vigenteDesde,
      categoria,
      motivo: motivo.trim() || undefined,
    });
  };

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Parámetros Tributarios y Laborales (UIT, IGV, RMV, Tasas)"
        subtitulo={
          isLoading
            ? 'Cargando parámetros…'
            : `${parametros.length} parámetros registrados`
        }
        onNuevo={() => abrirEdicion()}
        labelNuevo="Nuevo Parámetro"
        onRefrescar={() => {
          void refetch();
        }}
        acciones={[
          {
            id: 'ver-historial-params',
            label: verHistorial ? 'Ver Vigentes' : 'Historial de Cambios',
            icono: History,
            onClick: () => setVerHistorial((v) => !v),
          },
        ]}
      />

      {!verHistorial ? (
        <TablaDensa
          datos={parametros}
          rowKey={(p) => `${p.codigoParametro}-${p.vigenteDesde}`}
          columnas={[
            {
              key: 'codigoParametro',
              header: 'Código',
              width: '170px',
              render: (p) => <span className="font-mono font-semibold">{p.codigoParametro}</span>,
            },
            {
              key: 'categoria',
              header: 'Categoría',
              width: '120px',
              render: (p) => <span className="text-[11px] text-[#6E6E73]">{p.categoria}</span>,
            },
            {
              key: 'descripcion',
              header: 'Descripción',
              render: (p) => <span className="font-medium">{p.descripcion}</span>,
            },
            {
              key: 'valorNumerico',
              header: 'Valor',
              width: '130px',
              align: 'right',
              numeric: true,
              render: (p) => <span className="font-mono font-semibold">{Number(p.valorNumerico).toFixed(4)}</span>,
            },
            {
              key: 'vigenteDesde',
              header: 'Vigente Desde',
              width: '120px',
              render: (p) => <span className="font-mono">{String(p.vigenteDesde || '').slice(0, 10)}</span>,
            },
            {
              key: 'acciones',
              header: 'Editar',
              width: '80px',
              align: 'center',
              render: (p) => (
                <button
                  type="button"
                  onClick={() => abrirEdicion(p)}
                  className="p-1.5 rounded hover:bg-black/[0.05] text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              ),
            },
          ]}
        />
      ) : (
        <TablaDensa
          datos={historial}
          rowKey={(h, i) => h.id || String(i)}
          columnas={[
            {
              key: 'fecha',
              header: 'Fecha',
              width: '160px',
              render: (h) => <span className="font-mono">{String(h.fecha || h.createdAt || '').slice(0, 19)}</span>,
            },
            {
              key: 'codigoParametro',
              header: 'Código',
              width: '150px',
              render: (h) => <span className="font-mono font-medium">{h.codigoParametro}</span>,
            },
            {
              key: 'valorAnterior',
              header: 'Anterior',
              align: 'right',
              numeric: true,
              render: (h) => <span className="font-mono">{h.valorAnterior ?? '—'}</span>,
            },
            {
              key: 'valorNuevo',
              header: 'Nuevo',
              align: 'right',
              numeric: true,
              render: (h) => <span className="font-mono font-semibold">{h.valorNuevo ?? '—'}</span>,
            },
            {
              key: 'motivo',
              header: 'Motivo',
              render: (h) => <span className="text-[#6E6E73]">{h.motivo || '—'}</span>,
            },
          ]}
        />
      )}

      <VentanaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        titulo="Guardar Parámetro Tributario"
        ancho="md"
      >
        <form onSubmit={handleGuardar} className="space-y-3 text-[12px]">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Código</label>
              <input
                type="text"
                required
                value={codigoParametro}
                onChange={(e) => setCodigoParametro(e.target.value.toUpperCase())}
                placeholder="UIT_2026"
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Categoría</label>
              <SelectorEmergente
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as any)}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white"
              >
                {['UIT', 'IGV', 'RENTA', 'LABORAL', 'DETRACCIONES', 'AFP'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectorEmergente>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Descripción</label>
            <input
              type="text"
              required
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Valor Numérico</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                required
                value={valorNumerico}
                onChange={(e) => setValorNumerico(Number(e.target.value))}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono text-right"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Vigente Desde</label>
              <input
                type="date"
                required
                value={vigenteDesde}
                onChange={(e) => setVigenteDesde(e.target.value)}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Motivo / Norma Legal</label>
            <input
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardarMutation.isPending}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              {guardarMutation.isPending ? 'Guardando…' : 'Guardar Parámetro'}
            </button>
          </div>
        </form>
      </VentanaModal>
    </div>
  );
};
