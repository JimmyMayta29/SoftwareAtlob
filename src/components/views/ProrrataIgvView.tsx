import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calculator, RefreshCw, CheckCircle2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { TablaDensa } from '../ui/TablaDensa';
import { useToast } from '../../context/ToastContext';

interface MesHistoricoProrrata {
  periodo: string;
  ventasGravadas: number;
  exportaciones: number;
  ventasNoGravadas: number;
  totalMes: number;
}

interface LiquidacionProrrata {
  empresaId: string;
  periodo: string;
  ventasGravadas: number;
  exportacionesMes: number;
  ventasNoGravadas: number;
  ventasTotales: number;
  ventasGravadas12Meses: number;
  exportaciones12Meses: number;
  ventasNoGravadas12Meses: number;
  ventasTotales12Meses: number;
  serie12Meses: MesHistoricoProrrata[];
  coeficienteProrrata: number;
  porcentajeProrrata: number;
  totalBaseComprasDestinoComun: number;
  totalIgvDestinoComun: number;
  igvCreditoFiscalPermitido: number;
  igvGastoCostoNoAdmitido: number;
  cuentaGastoAsignada: string;
  integrarEnPdt621: boolean;
  baseLegal: string;
}

export const ProrrataIgvView: React.FC = () => {
  const { success, error } = useToast();
  const { empresaId, periodo } = useEmpresaPeriodo();
  const queryClient = useQueryClient();

  const [periodoConsulta, setPeriodoConsulta] = useState(periodo || '2026-09');
  const [usar12m, setUsar12m] = useState(true);
  const [igvComunOverride, setIgvComunOverride] = useState<string>('');

  const { data: prorrata, isLoading, refetch } = useQuery<LiquidacionProrrata | null>({
    queryKey: ['prorrataIgv', empresaId, periodoConsulta, usar12m],
    queryFn: async () => {
      const res: any = await apiClient.get('/tributos/prorrata-igv', {
        params: { periodo: periodoConsulta, usar12m: String(usar12m) },
      });
      return res?.data ?? res ?? null;
    },
    enabled: Boolean(empresaId),
  });

  const calcularMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, any> = {
        periodo: periodoConsulta,
        usarVentana12Meses: usar12m,
      };
      if (igvComunOverride.trim() !== '' && !Number.isNaN(Number(igvComunOverride))) {
        payload.igvDestinoComunOverride = Number(igvComunOverride);
      }
      const res: any = await apiClient.post('/tributos/prorrata-igv/calcular', payload);
      return res?.data ?? res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prorrataIgv', empresaId] });
      success(`Prorrata IGV calculada y guardada para ${periodoConsulta}.`);
    },
    onError: (err: any) => {
      error(err?.message || 'No se pudo calcular la Prorrata IGV.');
    },
  });

  const toggleIntegracionMutation = useMutation({
    mutationFn: async (integrarEnPdt621: boolean) => {
      const res: any = await apiClient.patch('/tributos/prorrata-igv/integracion-pdt621', {
        periodo: periodoConsulta,
        integrarEnPdt621,
      });
      return res?.data ?? res;
    },
    onSuccess: (_, integrar) => {
      queryClient.invalidateQueries({ queryKey: ['prorrataIgv', empresaId] });
      success(
        integrar
          ? 'Integración con PDT 621 activada.'
          : 'Integración con PDT 621 desactivada.'
      );
    },
    onError: (err: any) => error(err?.message || 'Error actualizando integración PDT 621.'),
  });

  const serie = Array.isArray(prorrata?.serie12Meses) ? prorrata!.serie12Meses : [];

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Prorrata del Crédito Fiscal IGV (Art. 6° Num. 6 Reglamento LIGV)"
        subtitulo="Cálculo conectado a compras y ventas persistidas en PostgreSQL"
        acciones={[
          {
            id: 'calcular-prorrata',
            label: calcularMutation.isPending ? 'Calculando…' : 'Recalcular y Guardar',
            icono: Calculator,
            primario: true,
            disabled: calcularMutation.isPending,
            onClick: () => calcularMutation.mutate(),
          },
          {
            id: 'refrescar-prorrata',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => {
              void refetch();
            },
          },
        ]}
        derecha={
          <div className="flex items-center gap-2">
            <input
              type="month"
              value={periodoConsulta}
              onChange={(e) => setPeriodoConsulta(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white"
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-[#6E6E73] cursor-pointer">
              <input
                type="checkbox"
                checked={usar12m}
                onChange={(e) => setUsar12m(e.target.checked)}
              />
              Ventana 12 meses
            </label>
          </div>
        }
      />

      {prorrata && (
        <>
          <AvisoBanner variante="info">
            {prorrata.baseLegal} · Cuenta gasto no acreditable: <strong>{prorrata.cuentaGastoAsignada}</strong>
          </AvisoBanner>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">Porcentaje Prorrata</div>
              <div className="text-lg font-semibold font-mono tabular-nums mt-1">
                {Number(prorrata.porcentajeProrrata || 0).toFixed(2)}%
              </div>
              <div className="text-[11px] text-[#6E6E73]">
                Coeficiente: {Number(prorrata.coeficienteProrrata || 0).toFixed(4)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">IGV Destino Común</div>
              <div className="text-lg font-semibold font-mono tabular-nums mt-1">
                S/ {Number(prorrata.totalIgvDestinoComun || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73]">Base Tipo 2</div>
            </div>

            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">Crédito Fiscal Permitido</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                S/ {Number(prorrata.igvCreditoFiscalPermitido || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73]">Acreditable en PDT 621</div>
            </div>

            <div className="p-3.5 rounded-xl border border-black/[0.08]">
              <div className="text-[11px] text-[#6E6E73]">IGV Costo / Gasto (64111)</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-rose-700 mt-1">
                S/ {Number(prorrata.igvGastoCostoNoAdmitido || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73]">No acreditable</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-black/[0.08] bg-slate-50/40">
            <div className="flex items-center gap-2">
              <label className="text-xs text-[#6E6E73]">Ajuste manual IGV destino común (opcional):</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={igvComunOverride}
                onChange={(e) => setIgvComunOverride(e.target.value)}
                placeholder="Automático desde compras"
                className="w-48 px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white font-mono"
              />
            </div>

            <button
              type="button"
              onClick={() => toggleIntegracionMutation.mutate(!prorrata.integrarEnPdt621)}
              disabled={toggleIntegracionMutation.isPending}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
                prorrata.integrarEnPdt621
                  ? 'bg-emerald-500/[0.10] border-emerald-500/30 text-emerald-900 font-medium'
                  : 'bg-white border-black/[0.12] text-[#1D1D1F] hover:bg-black/[0.03]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {prorrata.integrarEnPdt621 ? 'Integrado con PDT 621 (Activo)' : 'Integrar en PDT 621'}
            </button>
          </div>
        </>
      )}

      {isLoading ? (
        <div className="py-8 text-center text-[#6E6E73]">Calculando serie de 12 meses desde PostgreSQL…</div>
      ) : (
        <TablaDensa
          datos={serie}
          rowKey={(m) => m.periodo}
          columnas={[
            {
              key: 'periodo',
              header: 'Período',
              width: '120px',
              render: (m) => <span className="font-mono font-medium">{m.periodo}</span>,
            },
            {
              key: 'ventasGravadas',
              header: 'Ventas Gravadas (S/)',
              align: 'right',
              numeric: true,
              render: (m) => <span className="font-mono">{Number(m.ventasGravadas || 0).toFixed(2)}</span>,
            },
            {
              key: 'exportaciones',
              header: 'Exportaciones (S/)',
              align: 'right',
              numeric: true,
              render: (m) => <span className="font-mono">{Number(m.exportaciones || 0).toFixed(2)}</span>,
            },
            {
              key: 'ventasNoGravadas',
              header: 'No Gravadas (S/)',
              align: 'right',
              numeric: true,
              render: (m) => <span className="font-mono">{Number(m.ventasNoGravadas || 0).toFixed(2)}</span>,
            },
            {
              key: 'totalMes',
              header: 'Total Mes (S/)',
              align: 'right',
              numeric: true,
              render: (m) => <span className="font-mono font-semibold">{Number(m.totalMes || 0).toFixed(2)}</span>,
            },
          ]}
        />
      )}
    </div>
  );
};
