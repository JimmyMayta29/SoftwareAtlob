import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tipoCambioApi, TipoCambioDTO } from '../../api/tipoCambioApi';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { CampoNumerico } from '../ui/CampoNumerico';
import { useToast } from '../../context/ToastContext';

export const TipoCambioView: React.FC = () => {
  const { success, error } = useToast();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);

  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
  const [fecha, setFecha] = useState(hoy);
  const [compra, setCompra] = useState(0);
  const [venta, setVenta] = useState(0);
  const [fuente, setFuente] = useState<'SBS' | 'SUNAT' | 'MANUAL'>('SUNAT');

  const { data: tiposCambio = [], isLoading, isError, error: errorLista, refetch } = useQuery<TipoCambioDTO[]>({
    queryKey: ['tipoCambioLista'],
    queryFn: () => tipoCambioApi.listar(60),
  });

  const guardarMutation = useMutation({
    mutationFn: tipoCambioApi.guardar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tipoCambioLista'] });
      queryClient.invalidateQueries({ queryKey: ['tipoCambioVigente'] });
    },
  });

  const [consultando, setConsultando] = useState(false);
  const secuencia = useRef(0);
  const cotizacionConsultada = useRef<string | null>(null);
  const actual = useRef({ fecha, fuente, compra, venta, modalOpen });
  actual.current = { fecha, fuente, compra, venta, modalOpen };
  useEffect(() => { setConsultando(false); return () => { secuencia.current++; }; }, [fecha, fuente, modalOpen]);
  const consultar = async () => {
    if (fuente === 'MANUAL') return;
    const numero = ++secuencia.current;
    const vigente = () => secuencia.current === numero && actual.current.fecha === fecha && actual.current.fuente === fuente && actual.current.modalOpen;
    setConsultando(true);
    try {
      const datos = await tipoCambioApi.consultar(fecha, fuente);
      if (!vigente()) return;
      cotizacionConsultada.current = `${fecha}:${fuente}`;
      if (actual.current.compra === compra) setCompra(datos.compra);
      if (actual.current.venta === venta) setVenta(datos.venta);
      success(`Cotización del ${datos.fecha} obtenida. Revise los importes y pulse Guardar.`);
    } catch (err: any) { if (vigente()) error(err.message || 'No se pudo consultar el tipo de cambio.'); }
    finally { if (vigente()) setConsultando(false); }
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (compra <= 0 || venta <= 0) {
      error('Los valores de compra y venta deben ser mayores a 0.');
      return;
    }
    try {
      await guardarMutation.mutateAsync({ fecha, compra, venta, fuente });
      setModalOpen(false);
      success(
        `Tipo de cambio del ${fecha} guardado (Compra: ${compra.toFixed(3)} / Venta: ${venta.toFixed(3)}).`,
        'Tipo de Cambio SBS'
      );
    } catch (err: any) {
      error(err?.response?.data?.error || err?.message || 'No se pudo guardar el tipo de cambio.');
    }
  };

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F]">
      <BarraHerramientasLocal
        tituloModulo="Tipo de Cambio Diario SBS / SUNAT (USD - PEN)"
        subtitulo={
          isLoading
            ? 'Cargando histórico…'
            : `${tiposCambio.length} tipos de cambio registrados`
        }
        onNuevo={() => setModalOpen(true)}
        labelNuevo="Registrar TC del Día"
        onRefrescar={() => {
          void refetch();
        }}
      />

      {isError && <p role="alert" className="text-red-800 text-[12px]">{errorLista?.message || 'No se pudo cargar el histórico de tipos de cambio.'}</p>}

      <TablaDensa
        datos={tiposCambio}
        rowKey={(tc) => tc.id || tc.fecha}
        columnas={[
          {
            key: 'fecha',
            header: 'Fecha Publicación',
            width: '140px',
            render: (tc) => <span className="font-mono font-medium">{String(tc.fecha).slice(0, 10)}</span>,
          },
          {
            key: 'compra',
            header: 'TC Compra (Activo)',
            width: '150px',
            align: 'right',
            numeric: true,
            render: (tc) => <span className="font-mono font-medium text-[#1D1D1F]">{Number(tc.compra).toFixed(3)}</span>,
          },
          {
            key: 'venta',
            header: 'TC Venta (Pasivo / IGV)',
            width: '150px',
            align: 'right',
            numeric: true,
            render: (tc) => <span className="font-mono font-medium text-[#1D1D1F]">{Number(tc.venta).toFixed(3)}</span>,
          },
          {
            key: 'fuente',
            header: 'Fuente Normativa',
            render: (tc) => <span className="text-[#6E6E73]">{tc.fuente}</span>,
          },
        ]}
      />

      <VentanaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        titulo="Registrar Tipo de Cambio SBS / SUNAT"
        ancho="sm"
      >
        <form onSubmit={handleGuardar} className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha</label>
            <input
              type="date"
              required
              value={fecha}
              onChange={(e) => { if (cotizacionConsultada.current) { setCompra(0); setVenta(0); cotizacionConsultada.current = null; } setFecha(e.target.value); }}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono text-[#1D1D1F]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">TC Compra</label>
              <CampoNumerico value={compra} onChange={setCompra} decimales={3} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">TC Venta</label>
              <CampoNumerico value={venta} onChange={setVenta} decimales={3} />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fuente</label>
            <SelectorEmergente
              value={fuente}
              onChange={(e) => { if (cotizacionConsultada.current && e.target.value !== 'MANUAL') { setCompra(0); setVenta(0); cotizacionConsultada.current = null; } setFuente(e.target.value as 'SBS' | 'SUNAT' | 'MANUAL'); }}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white text-[#1D1D1F]"
            >
              <option value="SBS">SBS · Fuente oficial BCRP, sin token</option>
              <option value="SUNAT">SUNAT</option>
              <option value="MANUAL">Manual</option>
            </SelectorEmergente>
          </div>

          <button type="button" onClick={() => void consultar()} disabled={consultando || fuente === 'MANUAL'}
            className="px-3 py-2 border border-black/15 rounded-lg disabled:opacity-40">
            {consultando ? 'Consultando…' : 'Consultar tipo de cambio'}
          </button>
          <p className="text-[11px] text-[#6E6E73]">SBS consulta las series oficiales del BCRP sin token. La consulta SUNAT se realiza desde el servidor. Revise la fecha publicada antes de guardar.</p>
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
              disabled={guardarMutation.isPending}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              {guardarMutation.isPending ? 'Guardando…' : 'Guardar Tipo de Cambio'}
            </button>
          </div>
        </form>
      </VentanaModal>
    </div>
  );
};
