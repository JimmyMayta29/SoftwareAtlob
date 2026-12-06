import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useCuentasFinancieras } from '../../hooks/useTesoreriaPlanilla';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { PestanasTexto } from '../ui/PestanasTexto';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';

interface CajaChicaGestionViewProps {
  empresaId: string;
  periodo: string;
}

interface CajaChicaItem {
  id: string;
  nombre: string;
  cuentaFinancieraId: string;
  montoFondo: number;
  saldoActual: number;
  estado: 'ABIERTA' | 'CERRADA';
}

interface RendicionItem {
  id: string;
  cajaChicaId: string;
  fecha: string;
  totalRendido: number;
  glosa: string;
  estado: 'PENDIENTE' | 'REPUERTA' | 'ANULADA';
  asientoReposicionId?: string;
}

export const CajaChicaGestionView: React.FC<CajaChicaGestionViewProps> = ({ empresaId, periodo }) => {
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'fondos' | 'gastos' | 'reposicion'>('fondos');
  const [modalApertura, setModalApertura] = useState(false);
  const [modalGasto, setModalGasto] = useState(false);

  // Form apertura
  const [nombreFondo, setNombreFondo] = useState('Caja Chica Administración');
  const [cuentaFinancieraId, setCuentaFinancieraId] = useState('');
  const [montoFondo, setMontoFondo] = useState<number>(2000);

  // Form rendición / gasto
  const [cajaSeleccionadaId, setCajaSeleccionadaId] = useState('');
  const [fechaGasto, setFechaGasto] = useState(new Date().toISOString().slice(0, 10));
  const [montoGasto, setMontoGasto] = useState<number>(0);
  const [glosaGasto, setGlosaGasto] = useState('');

  const { data: cuentas = [] } = useCuentasFinancieras(empresaId);

  const { data: cajas = [], isLoading: loadingCajas, refetch: refetchCajas } = useQuery<CajaChicaItem[]>({
    queryKey: ['cajasChicas', empresaId],
    queryFn: async () => {
      const res: any = await apiClient.get(`/empresas/${empresaId}/caja-chica`);
      const data = res?.data ?? res ?? [];
      return Array.isArray(data) ? data : [];
    },
    enabled: Boolean(empresaId),
  });

  const { data: rendiciones = [], isLoading: loadingRendiciones, refetch: refetchRendiciones } = useQuery<RendicionItem[]>({
    queryKey: ['rendicionesCajaChica', empresaId],
    queryFn: async () => {
      const res: any = await apiClient.get(`/empresas/${empresaId}/caja-chica/rendiciones`);
      const data = res?.data ?? res ?? [];
      return Array.isArray(data) ? data : [];
    },
    enabled: Boolean(empresaId),
  });

  const aperturaMutation = useMutation({
    mutationFn: async () => {
      const ctaId = cuentaFinancieraId || cuentas[0]?.id;
      if (!ctaId) throw new Error('Seleccione una cuenta financiera de origen.');
      const res: any = await apiClient.post(`/empresas/${empresaId}/caja-chica/apertura`, {
        nombre: nombreFondo.trim(),
        cuentaFinancieraId: ctaId,
        montoFondo: Number(montoFondo),
        periodoId: `per-${periodo}`,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cajasChicas', empresaId] });
      setModalApertura(false);
      success('Fondo fijo de caja chica aperturado en PostgreSQL.');
    },
    onError: (err: any) => error(err?.message || 'Error aperturando caja chica.'),
  });

  const gastoMutation = useMutation({
    mutationFn: async () => {
      const cajaId = cajaSeleccionadaId || cajas[0]?.id;
      if (!cajaId) throw new Error('Primero aperture un fondo de caja chica.');
      const res: any = await apiClient.post(`/empresas/${empresaId}/caja-chica/${cajaId}/rendiciones`, {
        fecha: fechaGasto,
        totalRendido: Number(montoGasto),
        glosa: glosaGasto.trim(),
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cajasChicas', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['rendicionesCajaChica', empresaId] });
      setModalGasto(false);
      setMontoGasto(0);
      setGlosaGasto('');
      success('Gasto / rendición registrado y saldo de caja chica actualizado.');
    },
    onError: (err: any) => error(err?.message || 'Error registrando gasto de caja chica.'),
  });

  const reponerMutation = useMutation({
    mutationFn: async (rendicionId: string) => {
      const res: any = await apiClient.post(`/empresas/${empresaId}/caja-chica/reponer`, {
        rendicionId,
        periodoId: `per-${periodo}`,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cajasChicas', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['rendicionesCajaChica', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
      success('Fondo fijo repuesto y asiento contable generado en el Libro Diario.');
    },
    onError: (err: any) => error(err?.message || 'Error reponiendo caja chica.'),
  });

  const pendientesReposicion = rendiciones.filter((r) => r.estado === 'PENDIENTE');

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Caja Chica (Fondo Fijo — Cuenta 1021)"
        subtitulo="Gestión unificada de apertura, rendiciones de gastos y reposición contable sobre PostgreSQL"
        acciones={[
          {
            id: 'apertura-cc',
            label: 'Aperturar Fondo',
            icono: Wallet,
            primario: tab === 'fondos',
            onClick: () => setModalApertura(true),
          },
          {
            id: 'nuevo-gasto-cc',
            label: 'Registrar Gasto / Rendición',
            icono: Plus,
            primario: tab === 'gastos',
            disabled: cajas.length === 0,
            onClick: () => setModalGasto(true),
          },
          {
            id: 'refrescar-cc',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void refetchCajas();
              void refetchRendiciones();
            },
          },
        ]}
      />

      <PestanasTexto
        activa={tab}
        onChange={(id) => setTab(id as typeof tab)}
        className="px-0"
        items={[
          { id: 'fondos', label: '1. Fondos / Apertura', contador: cajas.length },
          { id: 'gastos', label: '2. Gastos y Rendiciones', contador: rendiciones.length },
          { id: 'reposicion', label: '3. Reposición Contable', contador: pendientesReposicion.length },
        ]}
      />

      {tab === 'fondos' &&
        (loadingCajas ? (
          <div className="py-8 text-center text-[#6E6E73]">Cargando cajas chicas…</div>
        ) : cajas.length === 0 ? (
          <AvisoBanner variante="info">
            No existen fondos fijos aperturados. Use "Aperturar Fondo" para crear la caja chica.
          </AvisoBanner>
        ) : (
          <TablaDensa
            datos={cajas}
            rowKey={(c) => c.id}
            columnas={[
              { key: 'nombre', header: 'Nombre del Fondo Fijo', render: (c) => <span className="font-medium">{c.nombre}</span> },
              {
                key: 'montoFondo',
                header: 'Fondo Asignado (S/)',
                align: 'right',
                numeric: true,
                render: (c) => <span className="font-mono">{Number(c.montoFondo || 0).toFixed(2)}</span>,
              },
              {
                key: 'saldoActual',
                header: 'Saldo Disponible (S/)',
                align: 'right',
                numeric: true,
                render: (c) => <span className="font-mono font-semibold">{Number(c.saldoActual || 0).toFixed(2)}</span>,
              },
              {
                key: 'estado',
                header: 'Estado',
                width: '110px',
                render: (c) => <span className="text-[11px] font-medium text-emerald-700">{c.estado}</span>,
              },
            ]}
          />
        ))}

      {tab === 'gastos' &&
        (loadingRendiciones ? (
          <div className="py-8 text-center text-[#6E6E73]">Cargando rendiciones…</div>
        ) : rendiciones.length === 0 ? (
          <AvisoBanner variante="info">Aún no se han registrado gastos o rendiciones en caja chica.</AvisoBanner>
        ) : (
          <TablaDensa
            datos={rendiciones}
            rowKey={(r) => r.id}
            columnas={[
              { key: 'fecha', header: 'Fecha', width: '115px', render: (r) => <span className="font-mono">{r.fecha}</span> },
              { key: 'glosa', header: 'Glosa / Sustento de Gasto', render: (r) => <span>{r.glosa}</span> },
              {
                key: 'totalRendido',
                header: 'Importe Rendido (S/)',
                align: 'right',
                numeric: true,
                render: (r) => <span className="font-mono font-semibold">{Number(r.totalRendido || 0).toFixed(2)}</span>,
              },
              {
                key: 'estado',
                header: 'Estado',
                width: '120px',
                render: (r) => <span className="text-[11px] font-medium text-[#6E6E73]">{r.estado}</span>,
              },
            ]}
          />
        ))}

      {tab === 'reposicion' &&
        (pendientesReposicion.length === 0 ? (
          <AvisoBanner variante="info">No hay rendiciones pendientes de reposición en este momento.</AvisoBanner>
        ) : (
          <TablaDensa
            datos={pendientesReposicion}
            rowKey={(r) => r.id}
            columnas={[
              { key: 'fecha', header: 'Fecha', width: '115px', render: (r) => <span className="font-mono">{r.fecha}</span> },
              { key: 'glosa', header: 'Rendición a Reponer', render: (r) => <span className="font-medium">{r.glosa}</span> },
              {
                key: 'totalRendido',
                header: 'Monto a Reponer (S/)',
                align: 'right',
                numeric: true,
                render: (r) => <span className="font-mono font-semibold">{Number(r.totalRendido || 0).toFixed(2)}</span>,
              },
              {
                key: 'acciones',
                header: 'Contabilizar Reposición',
                width: '180px',
                align: 'center',
                render: (r) => (
                  <button
                    type="button"
                    disabled={reponerMutation.isPending}
                    onClick={() => reponerMutation.mutate(r.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reponer y Contabilizar
                  </button>
                ),
              },
            ]}
          />
        ))}

      <VentanaModal
        isOpen={modalApertura}
        onClose={() => setModalApertura(false)}
        titulo="Aperturar Fondo Fijo de Caja Chica"
        ancho="sm"
      >
        <div className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Nombre del Fondo</label>
            <input
              type="text"
              value={nombreFondo}
              onChange={(e) => setNombreFondo(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Cuenta Bancaria / Origen</label>
            <select
              value={cuentaFinancieraId || cuentas[0]?.id || ''}
              onChange={(e) => setCuentaFinancieraId(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white"
            >
              {cuentas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.banco} ({c.moneda}) — {c.numero}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Monto del Fondo (S/)</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={montoFondo}
              onChange={(e) => setMontoFondo(Number(e.target.value))}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono text-right"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalApertura(false)}
              className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={aperturaMutation.isPending || !nombreFondo.trim() || montoFondo <= 0}
              onClick={() => aperturaMutation.mutate()}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              Aperturar Fondo
            </button>
          </div>
        </div>
      </VentanaModal>

      <VentanaModal
        isOpen={modalGasto}
        onClose={() => setModalGasto(false)}
        titulo="Registrar Gasto / Rendición de Caja Chica"
        ancho="sm"
      >
        <div className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Caja Chica</label>
            <select
              value={cajaSeleccionadaId || cajas[0]?.id || ''}
              onChange={(e) => setCajaSeleccionadaId(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white"
            >
              {cajas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} (Saldo: S/ {Number(c.saldoActual).toFixed(2)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha</label>
              <input
                type="date"
                value={fechaGasto}
                onChange={(e) => setFechaGasto(e.target.value)}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Importe (S/)</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={montoGasto || ''}
                onChange={(e) => setMontoGasto(Number(e.target.value))}
                className="w-full px-3 py-2 border border-black/[0.12] rounded-lg font-mono text-right"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Glosa / Comprobante</label>
            <input
              type="text"
              value={glosaGasto}
              onChange={(e) => setGlosaGasto(e.target.value)}
              placeholder="Ej. Movilidad trámites notariales B001-458"
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalGasto(false)}
              className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={gastoMutation.isPending || montoGasto <= 0 || !glosaGasto.trim()}
              onClick={() => gastoMutation.mutate()}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              Registrar Rendición
            </button>
          </div>
        </div>
      </VentanaModal>
    </div>
  );
};
