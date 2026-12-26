import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileMinus2, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useVentasList, useComprasList } from '../../hooks/useOperaciones';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';

const MOTIVOS_NC = [
  { codigo: '01', descripcion: 'Anulación de la operación' },
  { codigo: '04', descripcion: 'Descuento global' },
  { codigo: '06', descripcion: 'Devolución total' },
  { codigo: '07', descripcion: 'Devolución por ítem' },
  { codigo: '09', descripcion: 'Disminución en el valor' },
];

const MOTIVOS_ND = [
  { codigo: '01', descripcion: 'Intereses por mora' },
  { codigo: '02', descripcion: 'Aumento en el valor' },
  { codigo: '03', descripcion: 'Penalidades / otros conceptos' },
];

export const NotasCreditoDebitoView: React.FC = () => {
  const { success, error } = useToast();
  const { empresaId } = useEmpresaPeriodo();
  const queryClient = useQueryClient();

  const [origen, setOrigen] = useState<'VENTA' | 'COMPRA'>('VENTA');
  const [modalOpen, setModalOpen] = useState(false);

  const ventasQuery = useVentasList(empresaId || '', { limit: 200 });
  const comprasQuery = useComprasList(empresaId || '', { limit: 200 });

  const comprobantesBase = useMemo(() => {
    const raw: any = origen === 'VENTA' ? ventasQuery.data : comprasQuery.data;
    const lista = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    return lista.filter((c: any) => c.tipoComprobante !== '07' && c.tipoComprobante !== '08' && c.estado !== 'ANULADO');
  }, [origen, ventasQuery.data, comprasQuery.data]);

  const notasExistentes = useMemo(() => {
    const raw: any = origen === 'VENTA' ? ventasQuery.data : comprasQuery.data;
    const lista = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    return lista.filter((c: any) => c.tipoComprobante === '07' || c.tipoComprobante === '08');
  }, [origen, ventasQuery.data, comprasQuery.data]);

  // Form
  const [comprobanteId, setComprobanteId] = useState('');
  const [tipoNota, setTipoNota] = useState<'07' | '08'>('07');
  const [serie, setSerie] = useState('FC01');
  const [numero, setNumero] = useState('');
  const [fechaEmision, setFechaEmision] = useState(new Date().toISOString().slice(0, 10));
  const [motivoCodigo, setMotivoCodigo] = useState('01');
  const [total, setTotal] = useState<number>(0);

  const motivos = tipoNota === '07' ? MOTIVOS_NC : MOTIVOS_ND;

  const emitirMutation = useMutation({
    mutationFn: async () => {
      const targetId = comprobanteId || comprobantesBase[0]?.id;
      if (!targetId) throw new Error('Seleccione el comprobante original de referencia.');
      const totalNum = Number(total);
      const baseGravada = Number((totalNum / 1.18).toFixed(2));
      const igv = Number((totalNum - baseGravada).toFixed(2));
      const motivoObj = motivos.find((m) => m.codigo === motivoCodigo) || motivos[0];
      const endpoint = tipoNota === '07' ? `/comprobantes/${targetId}/nota-credito` : `/comprobantes/${targetId}/nota-debito`;

      const res: any = await apiClient.post(endpoint, {
        esVenta: origen === 'VENTA',
        tipoNota,
        serie: serie.trim().toUpperCase(),
        numero: numero.trim(),
        fechaEmision,
        fechaContable: fechaEmision,
        motivoCodigo: motivoObj.codigo,
        motivoDescripcion: motivoObj.descripcion,
        baseGravada,
        igv,
        total: totalNum,
        moneda: 'PEN',
        tipoCambio: 1,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ventas', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['compras', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
      setModalOpen(false);
      setNumero('');
      setTotal(0);
      success('Nota de Crédito / Débito registrada y contabilizada.');
    },
    onError: (err: any) => error(err?.message || 'Error emitiendo Nota de Crédito/Débito.'),
  });

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Notas de Crédito (07) y Notas de Débito (08)"

        acciones={[
          {
            id: 'nueva-nota',
            label: 'Emitir / Registrar Nota',
            icono: FileMinus2,
            primario: true,
            disabled: comprobantesBase.length === 0,
            onClick: () => setModalOpen(true),
          },
          {
            id: 'refrescar-notas',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void ventasQuery.refetch();
              void comprasQuery.refetch();
            },
          },
        ]}
        derecha={
          <div className="inline-flex items-center gap-1.5">
            {(['VENTA', 'COMPRA'] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => {
                  setOrigen(o);
                  setComprobanteId('');
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  origen === o
                    ? 'bg-[#1D1D1F] text-white border-[#1D1D1F] font-medium'
                    : 'bg-white text-[#1D1D1F] border-black/[0.12] hover:bg-black/[0.04]'
                }`}
              >
                {o === 'VENTA' ? 'Notas de Ventas' : 'Notas de Compras'}
              </button>
            ))}
          </div>
        }
      />

      {notasExistentes.length === 0 ? (
        <AvisoBanner variante="info">
          No existen Notas de Crédito o Débito de {origen.toLowerCase()} registradas aún. Use "Emitir / Registrar Nota" vinculando un comprobante existente.
        </AvisoBanner>
      ) : (
        <TablaDensa
          datos={notasExistentes}
          rowKey={(n: any) => n.id}
          columnas={[
            {
              key: 'fechaEmision',
              header: 'Fecha',
              width: '110px',
              render: (n: any) => <span className="font-mono">{String(n.fechaEmision || '').slice(0, 10)}</span>,
            },
            {
              key: 'tipoComprobante',
              header: 'Tipo',
              width: '120px',
              render: (n: any) => (
                <span className="font-medium">{n.tipoComprobante === '07' ? '07 - N. Crédito' : '08 - N. Débito'}</span>
              ),
            },
            {
              key: 'serieNumero',
              header: 'Serie - Número',
              width: '130px',
              render: (n: any) => <span className="font-mono font-semibold">{n.serie}-{n.numero}</span>,
            },
            {
              key: 'entidad',
              header: origen === 'VENTA' ? 'Cliente' : 'Proveedor',
              render: (n: any) => <span>{n.clienteNombre || n.proveedorNombre || '—'}</span>,
            },
            {
              key: 'total',
              header: 'Total (S/)',
              align: 'right',
              numeric: true,
              render: (n: any) => <span className="font-mono font-semibold">{Number(n.total || 0).toFixed(2)}</span>,
            },
            {
              key: 'estado',
              header: 'Estado',
              width: '110px',
              render: (n: any) => <span className="text-[11px] text-[#6E6E73]">{n.estado}</span>,
            },
          ]}
        />
      )}

      <VentanaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        titulo={`Registrar Nota de ${origen === 'VENTA' ? 'Venta' : 'Compra'}`}
        ancho="md"
      >
        <div className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Comprobante de Referencia</label>
            <SelectorEmergente
              value={comprobanteId || comprobantesBase[0]?.id || ''}
              onChange={(e) => setComprobanteId(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white"
            >
              {comprobantesBase.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.tipoComprobante} {c.serie}-{c.numero} — {c.clienteNombre || c.proveedorNombre || 'Tercero'} (S/ {Number(c.total || 0).toFixed(2)})
                </option>
              ))}
            </SelectorEmergente>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Tipo Nota</label>
              <SelectorEmergente
                value={tipoNota}
                onChange={(e) => {
                  const t = e.target.value as '07' | '08';
                  setTipoNota(t);
                  setSerie(t === '07' ? 'FC01' : 'FD01');
                  setMotivoCodigo('01');
                }}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white"
              >
                <option value="07">07 — Nota de Crédito</option>
                <option value="08">08 — Nota de Débito</option>
              </SelectorEmergente>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Serie</label>
              <input
                type="text"
                value={serie}
                onChange={(e) => setSerie(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Número</label>
              <input
                type="text"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                placeholder="000012"
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha de Emisión</label>
              <input
                type="date"
                value={fechaEmision}
                onChange={(e) => setFechaEmision(e.target.value)}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Importe Total con IGV (S/)</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={total || ''}
                onChange={(e) => setTotal(Number(e.target.value))}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono text-right"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Motivo SUNAT (Catálogo 09/10)</label>
            <SelectorEmergente
              value={motivoCodigo}
              onChange={(e) => setMotivoCodigo(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white"
            >
              {motivos.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.codigo} — {m.descripcion}
                </option>
              ))}
            </SelectorEmergente>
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
              type="button"
              disabled={emitirMutation.isPending || !numero.trim() || total <= 0}
              onClick={() => emitirMutation.mutate()}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              {emitirMutation.isPending ? 'Registrando…' : 'Registrar Nota'}
            </button>
          </div>
        </div>
      </VentanaModal>
    </div>
  );
};
