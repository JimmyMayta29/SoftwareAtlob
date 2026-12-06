import React, { useState } from 'react';
import {
  Layers,
  Play,
  CheckCircle2,
  RotateCcw,
  RefreshCw,
  Building2,
} from 'lucide-react';
import { EmpresaCliente } from '../../types';
import { apiClient } from '../../api/client';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';

interface ConsolidarMesViewProps {
  empresaId: string;
  periodo: string;
  isPeriodoCerrado?: boolean;
  empresa?: EmpresaCliente;
}

interface LineaPropuesta {
  linea?: number;
  cuentaCodigo: string;
  denominacionCuenta: string;
  debe: number;
  haber: number;
  glosaLinea?: string;
}

interface AsientoPropuesto {
  tipo: string;
  subdiarioId: string;
  subdiarioNombre: string;
  glosa: string;
  lineas: LineaPropuesta[];
  totalDebe: number;
  totalHaber: number;
  cuadrado: boolean;
}

export const ConsolidarMesView: React.FC<ConsolidarMesViewProps> = ({
  empresaId,
  periodo,
  isPeriodoCerrado = false,
  empresa,
}) => {
  const { success, error } = useToast();
  const [loading, setLoading] = useState(false);
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [asientosPropuestos, setAsientosPropuestos] = useState<AsientoPropuesto[]>([]);
  const [resumenCalculo, setResumenCalculo] = useState<any>(null);
  const [motivoExtorno, setMotivoExtorno] = useState('Corrección de saldos de inventario del período');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const metodoInventario = empresa?.metodoInventario || 'PERIODICO';
  const periodoIdParam = periodo.startsWith('per-') ? periodo : `per-${periodo}`;

  const handleCalcular = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isPeriodoCerrado) {
      setErrorMsg('PERIODO_CERRADO: No se puede consolidar inventarios ni generar asientos en un período cerrado.');
      return;
    }

    setLoading(true);
    try {
      const res: any = await apiClient.post('/consolidacion/calcular', {
        empresaId,
        periodoId: periodoIdParam,
      });
      const data = res?.data?.data || res?.data || res;
      const propuestos = Array.isArray(data?.asientosPropuestos) ? data.asientosPropuestos : [];
      setAsientosPropuestos(propuestos);
      setResumenCalculo(data);
      setPaso(2);
      success(`Cálculo completado desde PostgreSQL (${propuestos.length} asiento(s) propuestos).`);
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || 'Error al calcular consolidación mensual.';
      setErrorMsg(msg);
      error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleContabilizar = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res: any = await apiClient.post('/consolidacion/contabilizar', {
        empresaId,
        periodoId: periodoIdParam,
      });
      const data = res?.data?.data || res?.data || res;
      setResumenCalculo(data);
      setPaso(3);
      setSuccessMsg('Consolidación mensual contabilizada en PostgreSQL y asientos generados en el Libro Diario.');
      success('Consolidación mensual contabilizada correctamente.');
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || 'Error al contabilizar consolidación mensual.';
      setErrorMsg(msg);
      error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleExtornar = async () => {
    if (!motivoExtorno.trim()) {
      setErrorMsg('Ingrese un motivo de extorno.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await apiClient.post('/consolidacion/extornar', {
        empresaId,
        periodoId: periodoIdParam,
        motivo: motivoExtorno.trim(),
      });
      setPaso(1);
      setAsientosPropuestos([]);
      setSuccessMsg('Consolidación mensual extornada con asiento de reversión registrado.');
      success('Consolidación mensual extornada.');
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || 'Error al extornar consolidación mensual.';
      setErrorMsg(msg);
      error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] p-2">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-black/[0.08]">
        <div>
          <h2 className="text-[15px] font-semibold flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
            Consolidación Mensual de Inventarios y Costo de Ventas
          </h2>
          <p className="text-[12px] text-[#6E6E73] mt-0.5">
            Conectado al motor backend <span className="font-mono">/api/consolidacion</span> — Período {periodo} · Método{' '}
            <strong className="text-[#1D1D1F]">{metodoInventario}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCalcular}
            disabled={loading || isPeriodoCerrado}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1D1D1F] text-white hover:bg-[#323236] disabled:opacity-40 cursor-pointer"
          >
            {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            1. Calcular Propuesta Real
          </button>

          {paso >= 2 && (
            <button
              type="button"
              onClick={handleContabilizar}
              disabled={loading || isPeriodoCerrado || asientosPropuestos.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-black/[0.12] bg-white hover:bg-black/[0.04] text-[#1D1D1F] disabled:opacity-40 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              2. Contabilizar en Libro Diario
            </button>
          )}
        </div>
      </div>

      {isPeriodoCerrado && (
        <AvisoBanner variante="aviso">
          El período {periodo} se encuentra cerrado. No es posible calcular ni contabilizar consolidaciones.
        </AvisoBanner>
      )}
      {errorMsg && <AvisoBanner variante="error">{errorMsg}</AvisoBanner>}
      {successMsg && <AvisoBanner variante="exito">{successMsg}</AvisoBanner>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl border border-black/[0.08] bg-white">
          <div className="text-[#6E6E73] flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" /> Empresa Activa
          </div>
          <div className="font-semibold text-[#1D1D1F] mt-1 truncate">{empresa?.razonSocial || empresaId}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-black/[0.08] bg-white">
          <div className="text-[#6E6E73]">Método de Inventario</div>
          <div className="font-semibold text-[#1D1D1F] mt-1">{metodoInventario}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-black/[0.08] bg-white">
          <div className="text-[#6E6E73]">Estado del Proceso</div>
          <div className="font-semibold text-[#1D1D1F] mt-1">
            {paso === 1 ? 'Pendiente de cálculo' : paso === 2 ? 'Propuesta calculada' : 'Contabilizado en Diario'}
          </div>
        </div>
      </div>

      {asientosPropuestos.length > 0 && (
        <div className="space-y-3">
          {asientosPropuestos.map((asiento, idx) => (
            <div key={idx} className="rounded-xl border border-black/[0.08] overflow-hidden bg-white">
              <div className="px-4 py-2.5 border-b border-black/[0.08] bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-[#1D1D1F]">{asiento.tipo}</span>
                  <span className="text-[#6E6E73] ml-2">({asiento.subdiarioNombre || asiento.subdiarioId})</span>
                </div>
                <span className="text-[#6E6E73]">{asiento.glosa}</span>
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.08] text-[#6E6E73] text-left">
                    <th className="py-2 px-3 font-medium">Cuenta PCGE</th>
                    <th className="py-2 px-3 font-medium">Denominación</th>
                    <th className="py-2 px-3 font-medium">Glosa</th>
                    <th className="py-2 px-3 font-medium text-right">Debe (S/)</th>
                    <th className="py-2 px-3 font-medium text-right">Haber (S/)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {(asiento.lineas || []).map((l, lIdx) => (
                    <tr key={lIdx} className="hover:bg-slate-50/60">
                      <td className="py-2 px-3 font-mono font-medium">{l.cuentaCodigo}</td>
                      <td className="py-2 px-3">{l.denominacionCuenta}</td>
                      <td className="py-2 px-3 text-[#6E6E73]">{l.glosaLinea || '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {Number(l.debe || 0).toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {Number(l.haber || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {resumenCalculo && paso === 3 && (
        <div className="p-4 rounded-xl border border-black/[0.08] bg-slate-50/40 space-y-2 text-xs">
          <div className="font-semibold text-[#1D1D1F]">Extornar Consolidación Contabilizada</div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={motivoExtorno}
              onChange={(e) => setMotivoExtorno(e.target.value)}
              placeholder="Motivo del extorno…"
              className="flex-1 min-w-[240px] px-3 py-2 border border-black/[0.12] rounded-lg bg-white text-[#1D1D1F]"
            />
            <button
              type="button"
              onClick={handleExtornar}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 text-red-700 bg-white hover:bg-red-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Extornar Período
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
