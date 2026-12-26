import { SelectorEmergente } from '../ui/SelectorEmergente';
import {SelectorCuentaContable} from '../common/SelectorCuentaContable';
import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useCuentasFinancieras } from '../../hooks/useTesoreriaPlanilla';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { PestanasTexto } from '../ui/PestanasTexto';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { BotonCuentasFinancieras } from '../tesoreria/BotonCuentasFinancieras';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { obtenerRangoMesPeriodo } from '../../utils/periodoFecha';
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
  const { rolEnEmpresa, isPeriodoCerrado } = useEmpresaPeriodo();
  const puedeEditar = rolEnEmpresa !== 'AUDITOR' && !isPeriodoCerrado;
  const fechaPeriodo = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) ? obtenerRangoMesPeriodo(periodo).fechaFin : new Date().toLocaleDateString('en-CA',{timeZone:'America/Lima'});
  const [reposicion, setReposicion] = useState<RendicionItem|null>(null);
  const [fechaReposicion, setFechaReposicion] = useState(fechaPeriodo);
  useEffect(() => { setModalApertura(false); setModalGasto(false); setReposicion(null); setFechaGasto(fechaPeriodo); },[empresaId,periodo]);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'fondos' | 'gastos' | 'reposicion'>('fondos');
  const [modalApertura, setModalApertura] = useState(false);
  const [modalGasto, setModalGasto] = useState(false);

  // Form apertura
  const [nombreFondo, setNombreFondo] = useState('Caja Chica Administración');
  const [cuentaFinancieraId, setCuentaFinancieraId] = useState('');
  const [montoFondo, setMontoFondo] = useState<number>(0);

  // Form rendición / gasto
  const [cajaSeleccionadaId, setCajaSeleccionadaId] = useState('');
  const [fechaGasto, setFechaGasto] = useState(fechaPeriodo);
  const [montoGasto, setMontoGasto] = useState<number>(0);
  const [glosaGasto, setGlosaGasto] = useState('');
  const [cuentaGastoCodigo,setCuentaGastoCodigo]=useState('');

  const cuentasQuery = useCuentasFinancieras(empresaId);
  const cuentas = (cuentasQuery.data || []).filter(c => c.activa && c.moneda === 'PEN');

  const { data: cajas = [], isLoading: loadingCajas, error: errorCajas, refetch: refetchCajas } = useQuery<CajaChicaItem[]>({
    queryKey: ['cajasChicas', empresaId],
    queryFn: async () => {
      const res: any = await apiClient.get(`/empresas/${empresaId}/caja-chica`);
      const data = res?.data ?? res ?? [];
      if (!Array.isArray(data)) throw new Error('No se pudieron leer los registros.');
      return data;
    },
    enabled: Boolean(empresaId),
  });

  const { data: rendiciones = [], isLoading: loadingRendiciones, error: errorRendiciones, refetch: refetchRendiciones } = useQuery<RendicionItem[]>({
    queryKey: ['rendicionesCajaChica', empresaId],
    queryFn: async () => {
      const res: any = await apiClient.get(`/empresas/${empresaId}/caja-chica/rendiciones`);
      const data = res?.data ?? res ?? [];
      if (!Array.isArray(data)) throw new Error('No se pudieron leer los registros.');
      return data;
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
        periodoId: periodo,
        fecha: fechaPeriodo,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cajasChicas', empresaId] });
      setModalApertura(false);
      success('Fondo fijo de caja chica aperturado.');
    },
    onError: (err: any) => error(err?.message || 'Error aperturando caja chica.'),
  });

  const gastoMutation = useMutation({
    mutationFn: async () => {
      const cajaId = cajaSeleccionadaId || cajas.find(c => c.estado === 'ABIERTA')?.id;
      if (!cajaId) throw new Error('Primero aperture un fondo de caja chica.');
      const res: any = await apiClient.post(`/empresas/${empresaId}/caja-chica/${cajaId}/rendiciones`, {
        fecha: fechaGasto,
        totalRendido: Number(montoGasto),
        glosa: glosaGasto.trim(),
        cuentaGastoCodigo,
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
        periodoId: fechaReposicion.slice(0,7),
        fecha: fechaReposicion,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cajasChicas', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['rendicionesCajaChica', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
      setReposicion(null);
      queryClient.invalidateQueries({queryKey:['cuentasFinancieras',empresaId]});
      queryClient.invalidateQueries({queryKey:['movimientosTesoreria',empresaId]});
      queryClient.invalidateQueries({queryKey:['flujoCajaProyectado',empresaId]});
      success('Reposición registrada.');
    },
    onError: (err: any) => error(err?.message || 'Error reponiendo caja chica.'),
  });

  const pendientesReposicion = rendiciones.filter((r) => r.estado === 'PENDIENTE');
  const fondoReposicion = cajas.find(c => c.id === reposicion?.cajaChicaId);
  const cuentaReposicion = cuentasQuery.data?.find(c => c.id === fondoReposicion?.cuentaFinancieraId);

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Caja chica"
        derecha={<BotonCuentasFinancieras />}

        acciones={[
          {
            id: 'apertura-cc',
            label: 'Registrar fondo',
            icono: Wallet,
            primario: tab === 'fondos',
            disabled: !puedeEditar,
            onClick: () => setModalApertura(true),
          },
          {
            id: 'nuevo-gasto-cc',
            label: 'Registrar rendición',
            icono: Plus,
            primario: tab === 'gastos',
            disabled: !puedeEditar || !cajas.some(c => c.estado === 'ABIERTA'),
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
          { id: 'fondos', label: 'Fondos', contador: cajas.length },
          { id: 'gastos', label: 'Rendiciones', contador: rendiciones.length },
          { id: 'reposicion', label: 'Reposiciones', contador: pendientesReposicion.length },
        ]}
      />

      {(errorCajas || errorRendiciones) && <AvisoBanner variante="error">No se pudieron cargar los registros de caja chica. Pulse Actualizar.</AvisoBanner>}
      {!errorCajas && tab === 'fondos' &&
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
              { key: 'nombre', header: 'Fondo', render: (c) => <span className="font-medium">{c.nombre}</span> },
              {
                key: 'montoFondo',
                header: 'Monto (S/)',
                align: 'right',
                numeric: true,
                render: (c) => <span className="font-mono">{Number(c.montoFondo || 0).toFixed(2)}</span>,
              },
              {
                key: 'saldoActual',
                header: 'Saldo (S/)' ,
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

      {!errorRendiciones && tab === 'gastos' &&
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
                render: (r) => <span className="text-[11px] font-medium text-[#6E6E73]">{r.estado === 'REPUERTA' ? 'REPUESTA' : r.estado}</span>,
              },
            ]}
          />
        ))}

      {!errorRendiciones && tab === 'reposicion' &&
        (loadingRendiciones ? <p>Cargando…</p> : pendientesReposicion.length === 0 ? (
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
                header: 'Acciones',
                width: '180px',
                align: 'center',
                render: (r) => (
                  <button
                    type="button"
                    disabled={reponerMutation.isPending || !puedeEditar}
                    onClick={() => { setReposicion(r); setFechaReposicion(fechaPeriodo); }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1D1D1F] text-white text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reponer
                  </button>
                ),
              },
            ]}
          />
        ))}

      <VentanaModal
        isOpen={modalApertura}
        onClose={() => setModalApertura(false)}
        titulo="Registrar fondo"
        ancho="sm"
      >
        <div className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Nombre del Fondo</label>
            <input
              type="text"
              value={nombreFondo}
              onChange={(e) => setNombreFondo(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.10] rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Cuenta Bancaria / Origen</label>
            <SelectorEmergente
              value={cuentaFinancieraId || cuentas[0]?.id || ''}
              onChange={(e) => setCuentaFinancieraId(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.10] rounded-md bg-white"
            >
              {cuentas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.banco} ({c.moneda}) — {c.numero}
                </option>
              ))}
            </SelectorEmergente>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Monto del Fondo (S/)</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={montoFondo}
              onChange={(e) => setMontoFondo(Number(e.target.value))}
              className="w-full px-3 py-2 border border-black/[0.10] rounded-md font-mono text-right"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalApertura(false)}
              className="px-3.5 py-2 rounded-md border border-black/[0.10] bg-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!puedeEditar || !cuentas.length || aperturaMutation.isPending || !nombreFondo.trim() || montoFondo <= 0}
              onClick={() => aperturaMutation.mutate()}
              className="px-4 py-2 rounded-md bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              Aperturar Fondo
            </button>
          </div>
        </div>
      </VentanaModal>

      <VentanaModal
        isOpen={modalGasto}
        onClose={() => setModalGasto(false)}
        titulo="Registrar rendición"
        ancho="sm"
      >
        <div className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Caja Chica</label>
            <SelectorEmergente
              value={cajaSeleccionadaId || cajas.find(c => c.estado === 'ABIERTA')?.id || ''}
              onChange={(e) => setCajaSeleccionadaId(e.target.value)}
              className="w-full px-3 py-2 border border-black/[0.10] rounded-md bg-white"
            >
              {cajas.filter(c => c.estado === 'ABIERTA').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} (Saldo: S/ {Number(c.saldoActual).toFixed(2)})
                </option>
              ))}
            </SelectorEmergente>
          </div>
          <SelectorCuentaContable label="Cuenta de gasto" value={cuentaGastoCodigo} onChange={setCuentaGastoCodigo} filtroPrefijo="6" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha</label>
              <input
                type="date"
                value={fechaGasto}
                onChange={(e) => setFechaGasto(e.target.value)}
                className="w-full px-3 py-2 border border-black/[0.10] rounded-md font-mono"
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
                className="w-full px-3 py-2 border border-black/[0.10] rounded-md font-mono text-right"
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
              className="w-full px-3 py-2 border border-black/[0.10] rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalGasto(false)}
              className="px-3.5 py-2 rounded-md border border-black/[0.10] bg-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!puedeEditar || gastoMutation.isPending || montoGasto <= 0 || !glosaGasto.trim()}
              onClick={() => gastoMutation.mutate()}
              className="px-4 py-2 rounded-md bg-[#1D1D1F] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              Registrar Rendición
            </button>
          </div>
        </div>
      </VentanaModal>
      <VentanaModal isOpen={!!reposicion} onClose={() => { if (!reponerMutation.isPending) setReposicion(null); }} titulo="Reponer caja chica" ancho="sm">
        {reposicion && <div className="space-y-3 text-[12px]">
          <p>{fondoReposicion?.nombre} · {reposicion.glosa}</p>
          <p>Origen: {cuentaReposicion ? `${cuentaReposicion.banco} · ${cuentaReposicion.numero}` : 'Cuenta no disponible'}</p>
          <p className="font-semibold">S/ {Number(reposicion.totalRendido).toFixed(2)}</p>
          <label className="block">Fecha de reposición<input type="date" required value={fechaReposicion} onChange={e => setFechaReposicion(e.target.value)} className="block w-full h-9 px-2 border border-black/10 rounded-md mt-1" /></label>
          <div className="flex justify-end gap-2 pt-2 border-t border-black/10">
            <button disabled={reponerMutation.isPending} onClick={() => setReposicion(null)} className="px-3 py-2 border border-black/10 rounded-md">Cancelar</button>
            <button disabled={!puedeEditar || !fechaReposicion || !cuentaReposicion?.activa || cuentaReposicion.moneda !== 'PEN' || reponerMutation.isPending} onClick={() => reponerMutation.mutate(reposicion.id)} className="px-3 py-2 bg-[#1D1D1F] text-white rounded-md disabled:opacity-40">{reponerMutation.isPending ? 'Registrando…' : 'Reponer y contabilizar'}</button>
          </div>
        </div>}
      </VentanaModal>
    </div>
  );
};
