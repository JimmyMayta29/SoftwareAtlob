import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { Send, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import Decimal from 'decimal.js';
import { apiClient } from '../../api/client';
import { useAppContext } from '../../context/AppContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { SelectorEntidadModal } from '../common/SelectorEntidadModal';

interface ItemComprobante {
  id: string;
  codigo: string;
  descripcion: string;
  unidad: string;
  cantidad: string;
  valorUnitario: string;
  afectacionIgv: '10' | '20' | '30'; // 10 Gravado, 20 Exonerado, 30 Inafecto
}

export const EmitirComprobanteView: React.FC = () => {
  const { state, notify } = useAppContext();
  const [tipoDoc, setTipoDoc] = useState<'01' | '03'>('01');
  const [serie, setSerie] = useState('');
  const [correlativo, setCorrelativo] = useState('');
  const [fechaEmision, setFechaEmision] = useState('');
  const moneda = 'PEN';
  const [rucCliente, setRucCliente] = useState('');
  const [razonSocialCliente, setRazonSocialCliente] = useState('');
  const [items, setItems] = useState<ItemComprobante[]>([]);
  const [ultimoCdr, setUltimoCdr] = useState<{ ticket: string; mensaje: string } | null>(null);
  const [emitiendo, setEmitiendo] = useState(false);
  const { data: estadoEmision, isPending } = useQuery({
    queryKey: ['estado-emision-cpe', state.activeEmpresa],
    queryFn: async ({ signal }) => (await apiClient.get<unknown, {
      data: { disponible: boolean; mensaje?: string };
    }>('/sunat/cpe/estado', { signal })).data,
    retry: false,
  });
  const emisionDisponible = estadoEmision?.disponible === true;
  const avisoEmision = isPending ? 'Consultando la disponibilidad de emisión electrónica…'
    : estadoEmision?.mensaje || 'No se pudo confirmar la disponibilidad de la emisión electrónica.';

  const agregarItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `it-${Date.now()}`,
        codigo: '',
        descripcion: '',
        unidad: 'NIU',
        cantidad: '',
        valorUnitario: '',
        afectacionIgv: '10',
      },
    ]);
  };

  const eliminarItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const actualizarItem = (id: string, campo: keyof ItemComprobante, valor: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, [campo]: valor } : it)));
  };

  let totalGravada = new Decimal(0);
  let totalExonerada = new Decimal(0);
  let totalInafecta = new Decimal(0);
  let totalIgv = new Decimal(0);

  for (const item of items) {
    const cant = new Decimal(item.cantidad || '0');
    const vu = new Decimal(item.valorUnitario || '0');
    const subtotal = cant.mul(vu).toDecimalPlaces(2);
    if (item.afectacionIgv === '10') {
      totalGravada = totalGravada.plus(subtotal);
      totalIgv = totalIgv.plus(subtotal.mul('0.18').toDecimalPlaces(2));
    } else if (item.afectacionIgv === '20') {
      totalExonerada = totalExonerada.plus(subtotal);
    } else {
      totalInafecta = totalInafecta.plus(subtotal);
    }
  }
  const importeTotal = totalGravada.plus(totalExonerada).plus(totalInafecta).plus(totalIgv);
  const datosCompletos = Boolean(serie.trim() && correlativo.trim() && fechaEmision && rucCliente.trim()
    && razonSocialCliente.trim() && items.length > 0 && items.every(item => item.descripcion.trim()
      && new Decimal(item.cantidad || '0').gt(0) && new Decimal(item.valorUnitario || '0').gte(0)));

  const emitirComprobante = async () => {
    if (!emisionDisponible || !datosCompletos || emitiendo) return;
    setEmitiendo(true);
    setUltimoCdr(null);
    try {
      const resultado = await apiClient.post<unknown, { data?: { ticket?: string; mensaje?: string } }>(
        '/sunat/cpe/emitir', {
          empresaId: state.activeEmpresa,
          tipoComprobante: tipoDoc,
          serie,
          correlativo,
          fechaEmision,
          moneda,
          receptor: { numDoc: rucCliente, razonSocial: razonSocialCliente },
          items,
        });
      const { ticket, mensaje } = resultado.data || {};
      if (!ticket || !mensaje) throw new Error('El servidor no confirmó la emisión del comprobante.');
      setUltimoCdr({ ticket, mensaje });
      notify(mensaje, 'success');
    } catch (err: any) {
      notify(`Error al emitir el comprobante electrónico: ${err.message || 'Fallo de conexión'}`, 'error');
    } finally {
      setEmitiendo(false);
    }
  };

  const columnas: ColumnaTablaDensa<ItemComprobante>[] = [
    {
      key: 'codigo',
      header: 'Código',
      width: '95px',
      render: (r) => (
        <input
          type="text"
          value={r.codigo}
          onChange={(e) => actualizarItem(r.id, 'codigo', e.target.value.toUpperCase())}
          className="w-full h-7 px-2 text-[12px] font-mono border border-black/[0.10] rounded-md"
        />
      ),
    },
    {
      key: 'descripcion',
      header: 'Descripción del Bien o Servicio',
      render: (r) => (
        <input
          type="text"
          value={r.descripcion}
          onChange={(e) => actualizarItem(r.id, 'descripcion', e.target.value)}
          className="w-full h-7 px-2 text-[12px] border border-black/[0.10] rounded-md"
        />
      ),
    },
    {
      key: 'unidad',
      header: 'UM (Cat. 03)',
      width: '85px',
      align: 'center',
      render: (r) => (
        <SelectorEmergente
          value={r.unidad}
          onChange={(e) => actualizarItem(r.id, 'unidad', e.target.value)}
          className="w-full h-5 text-[11px] font-mono border border-[#D1D5DB]"
        >
          <option value="NIU">NIU - Unid</option>
          <option value="ZZ">ZZ - Serv</option>
          <option value="KGM">KGM - Kg</option>
        </SelectorEmergente>
      ),
    },
    {
      key: 'afectacionIgv',
      header: 'Afectación (Cat. 07)',
      width: '130px',
      render: (r) => (
        <SelectorEmergente
          value={r.afectacionIgv}
          onChange={(e) => actualizarItem(r.id, 'afectacionIgv', e.target.value as '10' | '20' | '30')}
          className="w-full h-5 text-[11px] border border-[#D1D5DB]"
        >
          <option value="10">10 - Gravado Onerosa</option>
          <option value="20">20 - Exonerado</option>
          <option value="30">30 - Inafecto</option>
        </SelectorEmergente>
      ),
    },
    {
      key: 'cantidad',
      header: 'Cantidad',
      width: '90px',
      align: 'right',
      render: (r) => (
        <input
          type="number"
          min="0"
          step="any"
          aria-label="Cantidad"
          value={r.cantidad}
          onChange={(e) => actualizarItem(r.id, 'cantidad', e.target.value)}
          className="w-full h-7 px-2 text-right font-mono text-[12px] border border-black/[0.10] rounded-md"
        />
      ),
    },
    {
      key: 'valorUnitario',
      header: 'V. Unitario',
      width: '105px',
      align: 'right',
      render: (r) => (
        <input
          type="number"
          min="0"
          step="any"
          aria-label="Valor unitario"
          value={r.valorUnitario}
          onChange={(e) => actualizarItem(r.id, 'valorUnitario', e.target.value)}
          className="w-full h-7 px-2 text-right font-mono text-[12px] border border-black/[0.10] rounded-md"
        />
      ),
    },
    {
      key: 'subtotal',
      header: 'Valor Venta',
      width: '105px',
      align: 'right',
      render: (r) => {
        const sub = new Decimal(r.cantidad || '0').mul(new Decimal(r.valorUnitario || '0'));
        return <span className="font-bold">{sub.toFixed(2)}</span>;
      },
    },
    {
      key: 'acciones',
      header: '',
      width: '40px',
      align: 'center',
      render: (r) => (
        <button
          type="button"
          onClick={() => eliminarItem(r.id)}
          className="text-[#B91C1C] hover:underline"
          title="Quitar ítem"
        >
          <Trash2 className="w-3.5 h-3.5 inline" strokeWidth={1.5} />
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Emitir comprobante"
        acciones={[
          {
            id: 'agregar-item',
            label: 'Agregar línea',
            icono: Plus,
            onClick: agregarItem,
          },
          {
            id: 'emitir',
            label: 'Emitir comprobante',
            title: !emisionDisponible ? avisoEmision : 'Emitir comprobante electrónico',
            icono: Send,
            primario: true,
            disabled: !emisionDisponible || !datosCompletos || emitiendo,
            onClick: emitirComprobante,
          },
        ]}
      />

      {!emisionDisponible && (
        <p role="status" className="px-3 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-[12px]">
          {avisoEmision}
        </p>
      )}

      <div className="px-3 py-2 bg-[#F5F7FA] border-b border-[#D1D5DB] grid grid-cols-6 gap-2 text-[12px]">
        <div>
          <label className="block text-[11px] text-[#6E6E73] mb-0.5">Tipo Comprobante (Cat. 01)</label>
          <SelectorEmergente
            value={tipoDoc}
            onChange={(e) => setTipoDoc(e.target.value as '01' | '03')}
            className="w-full h-8 px-2.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md"
          >
            <option value="01">01 - Factura Electrónica</option>
            <option value="03">03 - Boleta de Venta</option>
          </SelectorEmergente>
        </div>
        <div>
          <label className="block text-[11px] text-[#6E6E73] mb-0.5">Serie - Número</label>
          <div className="flex gap-1">
            <input
              type="text"
              value={serie}
              onChange={(e) => setSerie(e.target.value.toUpperCase())}
              className="w-14 h-8 px-2.5 font-mono bg-[#FFFFFF] border border-black/[0.10] rounded-md"
            />
            <input
              type="text"
              value={correlativo}
              onChange={(e) => setCorrelativo(e.target.value)}
              className="flex-1 h-8 px-2.5 font-mono bg-[#FFFFFF] border border-black/[0.10] rounded-md"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-[#6E6E73] mb-0.5">Fecha Emisión</label>
          <input
            type="date"
            value={fechaEmision}
            onChange={(e) => setFechaEmision(e.target.value)}
            className="w-full h-8 px-2.5 font-mono bg-[#FFFFFF] border border-black/[0.10] rounded-md"
          />
        </div>
        <div className="col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="sm:col-span-3">
            <SelectorEntidadModal
              empresaId={typeof state.activeEmpresa === 'string' ? state.activeEmpresa : (state.activeEmpresa as any)?.id || ''}
              value=""
              valorTextoResumen={rucCliente ? `${rucCliente} — ${razonSocialCliente}` : ''}
              onChange={(_id, entidad) => {
                if (entidad) {
                  setRucCliente(entidad.numeroDocumento);
                  setRazonSocialCliente(entidad.razonSocial);
                } else {
                  setRucCliente('');
                  setRazonSocialCliente('');
                }
              }}
              tipoEntidad="CLIENTE"
              label="Receptor (Buscar Cliente o Consultar RUC SUNAT)"
              placeholder="Clic para buscar cliente o consultar RUC..."
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#6E6E73] mb-0.5">RUC / DNI Receptor</label>
            <input
              type="text"
              value={rucCliente}
              onChange={(e) => setRucCliente(e.target.value)}
              className="w-full h-8 px-2 font-mono text-[12px] bg-[#FFFFFF] border border-black/[0.10] rounded-md focus:border-[#1D1D1F] outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-[#6E6E73] mb-0.5">Denominación o Razón Social del Cliente</label>
            <input
              type="text"
              value={razonSocialCliente}
              onChange={(e) => setRazonSocialCliente(e.target.value)}
              className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] border border-black/[0.10] rounded-md focus:border-[#1D1D1F] outline-none"
            />
          </div>
        </div>
      </div>

      {ultimoCdr && (
        <div className="px-3 py-1.5 bg-[#ECFDF5] border-b border-[#1E6F42] text-[#1E6F42] text-[12px] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span><strong>CDR R-{ultimoCdr.ticket}.xml:</strong> {ultimoCdr.mensaje}</span>
        </div>
      )}

      <div className="flex-1 p-3 overflow-hidden flex flex-col">
        <TablaDensa
          columnas={columnas}
          datos={items}
          rowKey={(r) => r.id}
          totales={{
            descripcion: (
              <span className="font-bold">
                GRAVADA: {moneda} {totalGravada.toFixed(2)} | EXONERADA: {totalExonerada.toFixed(2)} | IGV (18%): {totalIgv.toFixed(2)}
              </span>
            ),
            valorUnitario: <span className="font-bold">TOTAL {moneda}:</span>,
            subtotal: importeTotal.toFixed(2),
          }}
        />
      </div>
    </div>
  );
};
