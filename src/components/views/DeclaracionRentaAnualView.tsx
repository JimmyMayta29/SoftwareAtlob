import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calculator, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';

interface TramoRenta {
  tramo: string;
  baseAfecta: number;
  tasaPorcentaje: number;
  impuestoTramo: number;
}

interface CalculoDjAnual {
  anio: number;
  regimenTributario: 'REGIMEN_GENERAL' | 'MYPE_TRIBUTARIO';
  uitAplicable: number;
  ingresosBrutosAnuales: number;
  costoGastoContableAnual: number;
  utilidadContableAntesImpuestos: number;
  totalAdiciones: number;
  totalDeducciones: number;
  rentaNetaAntesPerdidas: number;
  sistemaCompensacionPerdidas: 'SISTEMA_A' | 'SISTEMA_B';
  perdidaCompensadaEjercicio: number;
  rentaNetaImponible: number;
  tramosCalculo: TramoRenta[];
  impuestoRentaCalculado: number;
  tasaEfectiva: number;
  totalCreditos: number;
  creditosDetalle: {
    pagosACuentaMensuales: number;
    saldoAFavorAnterior: number;
    itanPagado: number;
  };
  saldoPorRegularizar: number;
  saldoAFavorContribuyente: number;
  estadoDeclaracion: 'POR_PAGAR_SUNAT' | 'SALDO_A_FAVOR';
}

export const DeclaracionRentaAnualView: React.FC = () => {
  const { success, error } = useToast();
  const { empresaId, periodo } = useEmpresaPeriodo();
  const queryClient = useQueryClient();

  const [anio, setAnio] = useState<number>(Number((periodo || '2026-09').slice(0, 4)) || 2026);
  const [regimen, setRegimen] = useState<'REGIMEN_GENERAL' | 'MYPE_TRIBUTARIO'>('MYPE_TRIBUTARIO');
  const [sistemaPerdidas, setSistemaPerdidas] = useState<'SISTEMA_A' | 'SISTEMA_B'>('SISTEMA_A');
  const [perdidaArrastrable, setPerdidaArrastrable] = useState<number>(0);
  const [saldoFavorAnterior, setSaldoFavorAnterior] = useState<number>(0);
  const [itanPagado, setItanPagado] = useState<number>(0);

  const { data: dj, isLoading, refetch } = useQuery<CalculoDjAnual | null>({
    queryKey: ['djRentaAnual', empresaId, anio, regimen],
    queryFn: async () => {
      const res: any = await apiClient.get('/tributos/renta-anual', { params: { anio, regimen } });
      return res?.data ?? res ?? null;
    },
    enabled: Boolean(empresaId),
  });

  const calcularMutation = useMutation({
    mutationFn: async () => {
      const res: any = await apiClient.post('/tributos/renta-anual/calcular', {
        anio,
        regimen,
        sistemaCompensacionPerdidas: sistemaPerdidas,
        perdidaArrastrableDeclarada: perdidaArrastrable,
        saldoAFavorAnterior: saldoFavorAnterior,
        itanPagado,
      });
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['djRentaAnual', empresaId] });
      success(`Declaración Anual de Renta ${anio} calculada y persistida en PostgreSQL.`);
    },
    onError: (err: any) => error(err?.message || 'Error calculando DJ Anual de Renta.'),
  });

  const tramos = Array.isArray(dj?.tramosCalculo) ? dj!.tramosCalculo : [];

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Declaración Jurada Anual del Impuesto a la Renta (3ra Categoría)"
        subtitulo="Conciliación tributaria conectada a resultados y pagos a cuenta persistidos en PostgreSQL"
        acciones={[
          {
            id: 'calcular-dj',
            label: calcularMutation.isPending ? 'Calculando…' : 'Recalcular y Guardar DJ',
            icono: Calculator,
            primario: true,
            disabled: calcularMutation.isPending,
            onClick: () => calcularMutation.mutate(),
          },
          {
            id: 'refrescar-dj',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void refetch();
            },
          },
        ]}
        derecha={
          <div className="flex items-center gap-2">
            <select
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white font-mono"
            >
              {[2026, 2025, 2024].map((y) => (
                <option key={y} value={y}>
                  Ejercicio {y}
                </option>
              ))}
            </select>
            <select
              value={regimen}
              onChange={(e) => setRegimen(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white"
            >
              <option value="MYPE_TRIBUTARIO">Régimen MYPE Tributario</option>
              <option value="REGIMEN_GENERAL">Régimen General (29.5%)</option>
            </select>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-xl border border-black/[0.08] bg-slate-50/40">
        <div>
          <label className="block text-[11px] text-[#6E6E73] mb-1">Sistema Compensación Pérdidas</label>
          <select
            value={sistemaPerdidas}
            onChange={(e) => setSistemaPerdidas(e.target.value as any)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white"
          >
            <option value="SISTEMA_A">Sistema A (4 ejercicios)</option>
            <option value="SISTEMA_B">Sistema B (50% renta neta)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-[#6E6E73] mb-1">Pérdida Arrastrable (S/)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={perdidaArrastrable}
            onChange={(e) => setPerdidaArrastrable(Number(e.target.value) || 0)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white font-mono text-right"
          />
        </div>
        <div>
          <label className="block text-[11px] text-[#6E6E73] mb-1">Saldo a Favor Anterior (S/)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={saldoFavorAnterior}
            onChange={(e) => setSaldoFavorAnterior(Number(e.target.value) || 0)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white font-mono text-right"
          />
        </div>
        <div>
          <label className="block text-[11px] text-[#6E6E73] mb-1">ITAN Pagado (S/)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={itanPagado}
            onChange={(e) => setItanPagado(Number(e.target.value) || 0)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white font-mono text-right"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-[#6E6E73]">Calculando Declaración Anual desde PostgreSQL…</div>
      ) : dj ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">Utilidad Contable</div>
              <div className="text-lg font-semibold font-mono tabular-nums mt-1">
                S/ {Number(dj.utilidadContableAntesImpuestos || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73]">
                Adic. +{Number(dj.totalAdiciones || 0).toFixed(2)} / Ded. -{Number(dj.totalDeducciones || 0).toFixed(2)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">Renta Neta Imponible</div>
              <div className="text-lg font-semibold font-mono tabular-nums mt-1">
                S/ {Number(dj.rentaNetaImponible || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73]">UIT: S/ {Number(dj.uitAplicable || 5500).toFixed(2)}</div>
            </div>

            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">Impuesto Calculado ({Number(dj.tasaEfectiva || 0).toFixed(2)}%)</div>
              <div className="text-lg font-semibold font-mono tabular-nums mt-1">
                S/ {Number(dj.impuestoRentaCalculado || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73]">
                Créditos: S/ {Number(dj.totalCreditos || 0).toFixed(2)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">
                {dj.estadoDeclaracion === 'POR_PAGAR_SUNAT' ? 'Saldo por Regularizar' : 'Saldo a Favor'}
              </div>
              <div
                className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                  dj.estadoDeclaracion === 'POR_PAGAR_SUNAT' ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                S/{' '}
                {Number(
                  dj.estadoDeclaracion === 'POR_PAGAR_SUNAT'
                    ? dj.saldoPorRegularizar
                    : dj.saldoAFavorContribuyente
                ).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73]">{dj.estadoDeclaracion}</div>
            </div>
          </div>

          <TablaDensa
            datos={tramos}
            rowKey={(t) => t.tramo}
            columnas={[
              { key: 'tramo', header: 'Tramo Legal', render: (t) => <span className="font-medium">{t.tramo}</span> },
              {
                key: 'baseAfecta',
                header: 'Base Afecta (S/)',
                align: 'right',
                numeric: true,
                render: (t) => <span className="font-mono">{Number(t.baseAfecta || 0).toFixed(2)}</span>,
              },
              {
                key: 'tasaPorcentaje',
                header: 'Tasa (%)',
                align: 'right',
                numeric: true,
                render: (t) => <span className="font-mono">{Number(t.tasaPorcentaje || 0).toFixed(2)}%</span>,
              },
              {
                key: 'impuestoTramo',
                header: 'Impuesto Resultante (S/)',
                align: 'right',
                numeric: true,
                render: (t) => <span className="font-mono font-semibold">{Number(t.impuestoTramo || 0).toFixed(2)}</span>,
              },
            ]}
          />
        </>
      ) : (
        <AvisoBanner variante="info">No hay datos calculados para el ejercicio {anio}.</AvisoBanner>
      )}
    </div>
  );
};
