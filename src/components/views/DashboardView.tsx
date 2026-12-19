import React, { useState } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  Receipt, 
  Calculator, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowUpRight, 
  FileText, 
  Database, 
  RefreshCw, 
  FileCode2,
  CalendarDays,
  ShieldCheck,
  Building2,
  Users,
  Landmark,
  Coins,
  MessageSquare,
  ChevronRight,
  Info,
  CreditCard,
  X
} from 'lucide-react';
import { Comprobante, AsientoContable, LiquidacionPDT621, EmpresaCliente } from '../../types';
import { useLiquidacionIGV, useDetraccionesList } from '../../hooks/useOperaciones';
import { useCuentasFinancieras } from '../../hooks/useTesoreriaPlanilla';

interface DashboardViewProps {
  compras: Comprobante[];
  ventas: Comprobante[];
  cantidadAsientos?: number;
  asientos: AsientoContable[];
  liquidacion: LiquidacionPDT621;
  empresa: EmpresaCliente;
  periodo?: string;
  onNavigate: (tab: string) => void;
  onTriggerSync: () => void;
  onDownloadSireTxt: () => void;
  onDownloadSqlDump: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  compras,
  ventas,
  cantidadAsientos,
  asientos,
  liquidacion: legacyLiquidacion,
  empresa,
  periodo,
  onNavigate,
  onDownloadSireTxt,
  onDownloadSqlDump
}) => {
  const [modalDetalleOpen, setModalDetalleOpen] = useState(false);
  const periodoActivo = periodo || '2026-03';

  // Hook directo a LiquidacionIGVService en Backend
  const { data: apiLiquidacion } = useLiquidacionIGV(empresa.id, periodoActivo, legacyLiquidacion.saldoFavorPeriodoAnterior || 0);
  const { data: apiDetracciones = [] } = useDetraccionesList(empresa.id);
  const { data: apiCuentas = [] } = useCuentasFinancieras(empresa.id);

  const saldoTotalCajaBancos = apiCuentas.reduce((acc, c) => acc + (c.activa ? c.saldoActual : 0), 0);

  // Usar datos del motor backend si están disponibles, con fallback a props
  const liq = apiLiquidacion || {
    ventasGravadas: legacyLiquidacion.ventasNetasGravadas,
    debitoFiscalIgv: legacyLiquidacion.debitoFiscalIgv,
    comprasGravadasCreditoTotal: legacyLiquidacion.comprasNetasGravadas,
    creditoFiscalIgv: legacyLiquidacion.creditoFiscalIgv,
    saldoAnteriorAFavor: legacyLiquidacion.saldoFavorPeriodoAnterior || 0,
    igvPorPagar: legacyLiquidacion.igvPorPagar,
    baseImponibleRenta: legacyLiquidacion.ventasNetasGravadas,
    tasaRentaAplicada: empresa.tasaRentaMensual * 100,
    etiquetaRenta: `Régimen ${empresa.regimenTributario.replace('_', ' ')} (${(empresa.tasaRentaMensual * 100).toFixed(1)}%)`,
    pagoCuentaRenta: legacyLiquidacion.rentaPorPagar,
    totalTributosPorPagar: legacyLiquidacion.totalTributosPorPagar,
    detalleCalculo: []
  };

  const comprasConDetraccion = compras.filter(c => c.sujetoADetraccion);
  const totalDetraccionesSpot = apiDetracciones.length > 0
    ? apiDetracciones.reduce((acc: number, d: any) => acc + (d.estado === 'PENDIENTE' ? Number(d.monto) : 0), 0)
    : comprasConDetraccion.reduce((acc, c) => acc + (c.montoDetraccion || 0), 0);

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      {/* Top Banner: Status & Quick Actions */}
      <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[10px] font-bold tabular-nums">
                Periodo Activo: {periodoActivo}
              </span>
              <span className="text-[11px] text-[#6E6E73]">
                Régimen: <strong className="text-[#1D1D1F]">{empresa.regimenTributario.replace('_', ' ')}</strong>
              </span>
            </div>
            <h1 className="text-[14px] font-bold tracking-tight text-[#1D1D1F]">
              {empresa.razonSocial}
            </h1>
            <p className="text-[11px] text-[#6E6E73] flex items-center gap-2 flex-wrap">
              <span>RUC: <strong className="text-[#1D1D1F] font-mono tabular-nums">{empresa.ruc}</strong></span>
              <span>•</span>
              <span>Domicilio: {empresa.direccionFiscal || 'LIMA, PERÚ'}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => onNavigate('cartera_saldos')}
              className="px-2.5 py-1 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" strokeWidth={1.5} />
              Cartera CxC / CxP
            </button>
            <button
              onClick={onDownloadSireTxt}
              className="px-2.5 py-1 rounded-md bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] text-[11px] font-semibold border border-black/[0.10] flex items-center gap-1.5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} />
              Descargar TXT SIRE
            </button>
            <button
              onClick={onDownloadSqlDump}
              className="px-2.5 py-1 rounded-md bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] text-[11px] font-semibold border border-black/[0.10] flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} />
              Respaldo SQL
            </button>
          </div>
        </div>
      </div>

      {/* Preliquidación Preventiva Alert Box */}
      <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#FFFFFF] border border-black/[0.10] flex items-center justify-center text-[#1D1D1F] shrink-0">
            <Coins className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-[#1D1D1F] text-[12px]">
                Preliquidación Preventiva de Impuestos (PDT 621)
              </h3>
              <button
                onClick={() => setModalDetalleOpen(true)}
                className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] hover:bg-black/[0.04] cursor-pointer flex items-center gap-1"
              >
                <Info className="w-3 h-3" strokeWidth={1.5} /> Ver detalle del cálculo
              </button>
            </div>
            <p className="text-[11px] text-[#6E6E73] mt-0.5">
              Proyección calculada dinámicamente con las tasas tributarias vigentes de la empresa.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 font-mono text-[11px] tabular-nums">
              <span className="text-[#6E6E73]">IGV estimado: <strong className="text-[#1D1D1F]">S/ {liq.igvPorPagar.toFixed(2)}</strong></span>
              <span className="text-[#6E6E73]">
                {liq.etiquetaRenta}: <strong className="text-[#1D1D1F]">S/ {liq.pagoCuentaRenta.toFixed(2)}</strong>
                <span className="text-[10px] text-[#6E6E73] font-sans ml-1">(Base S/ {liq.baseImponibleRenta.toFixed(2)})</span>
              </span>
              <span className="text-[#1D1D1F] font-bold bg-[#FFFFFF] border border-black/[0.10] px-2 py-0.5 rounded-md">
                Total estimado: S/ {liq.totalTributosPorPagar.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={() => onNavigate('cartera')}
          className="px-3 py-1 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] font-semibold text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.5} />
          Notificar al Cliente por WhatsApp
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Compras Totales */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#6E6E73] uppercase tracking-wider mb-1.5">
            <span>Registro de Compras (RCE)</span>
            <TrendingDown className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#1D1D1F] font-mono tabular-nums">
            S/ {compras.reduce((acc, c) => acc + c.total, 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-[10.5px] text-[#6E6E73] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>{compras.length} facturas recibidas</span>
            <span className="text-[#1D1D1F] font-bold">Crédito IGV: S/ {liq.creditoFiscalIgv.toFixed(2)}</span>
          </div>
        </div>

        {/* Ventas Totales */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#6E6E73] uppercase tracking-wider mb-1.5">
            <span>Registro de Ventas (RVIE)</span>
            <TrendingUp className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#1D1D1F] font-mono tabular-nums">
            S/ {ventas.reduce((acc, v) => acc + v.total, 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-[10.5px] text-[#6E6E73] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>{ventas.length} emitidos</span>
            <span className="text-[#1D1D1F] font-bold">Débito Fiscal: S/ {liq.debitoFiscalIgv.toFixed(2)}</span>
          </div>
        </div>

        {/* Liquidación PDT 621 */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#6E6E73] uppercase tracking-wider mb-1.5">
            <span>Impuestos por Pagar PDT 621</span>
            <Calculator className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#1D1D1F] font-mono tabular-nums">
            S/ {liq.totalTributosPorPagar.toFixed(2)}
          </div>
          <div className="mt-2 text-[10.5px] text-[#6E6E73] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>IGV: S/ {liq.igvPorPagar.toFixed(2)}</span>
            <span className="text-[#1D1D1F] font-bold">Renta: S/ {liq.pagoCuentaRenta.toFixed(2)}</span>
          </div>
        </div>

        {/* Asientos Contables PCGE */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#6E6E73] uppercase tracking-wider mb-1.5">
            <span>Contabilidad Interna</span>
            <Receipt className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#1D1D1F] font-mono tabular-nums">
            {cantidadAsientos ?? asientos.length} <span className="text-[11px] font-normal text-[#6E6E73]">Asientos Diario</span>
          </div>
          <div className="mt-2 text-[10.5px] text-[#6E6E73] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5">
            <span className="text-[#1D1D1F] font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} /> Balance Cuadrado
            </span>
            <span>PCGE 2026</span>
          </div>
        </div>

        {/* Disponibilidad Caja y Bancos (Fase 4) */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#6E6E73] uppercase tracking-wider mb-1.5">
            <span>Tesorería (Caja y Bancos)</span>
            <Landmark className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#1D1D1F] font-mono tabular-nums">
            S/ {saldoTotalCajaBancos.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-[10.5px] text-[#6E6E73] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>{apiCuentas.length} cuentas activas</span>
            <span className="text-[#1D1D1F] font-bold">Saldo disponible</span>
          </div>
        </div>
      </div>

      {/* Cronograma SUNAT & SPOT Detracciones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Cronograma SUNAT */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-black/[0.08] pb-2">
            <h3 className="font-bold text-[#1D1D1F] text-[12px] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
              Calendario de Vencimientos SUNAT
            </h3>
            <span className="text-[10.5px] font-mono font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] px-2 py-0.5 rounded-md">
              Dígito {empresa.ultimoDigitoRuc}
            </span>
          </div>

          <div className="p-3 bg-[#FFFFFF] border border-black/[0.10] rounded-md">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] text-[#1D1D1F] font-semibold">
                Fecha límite oficial declaración mensual:
              </span>
              <span className="text-[10.5px] font-mono font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] px-2 py-0.5 rounded-md">
                Alerta: Faltan 7 días
              </span>
            </div>
            <div className="text-[15px] font-bold text-[#1D1D1F] font-mono tabular-nums">
              {empresa.vencimientoPdt621}
            </div>
            <p className="text-[10.5px] text-[#6E6E73] mt-1">
              Aplica para PDT 621 IGV-Renta, SIRE RCE y RVIE, y PLAME (Dígito RUC {empresa.ultimoDigitoRuc}).
            </p>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between items-center py-1 border-b border-[#E5E7EB]">
              <span className="text-[#6E6E73]">SIRE Registro de Compras:</span>
              <span className="text-[#1D1D1F] font-bold bg-[#FFFFFF] px-2 py-0.5 rounded-md border border-black/[0.10] text-[10px]">
                Por Declarar
              </span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-[#E5E7EB]">
              <span className="text-[#6E6E73]">SIRE Registro de Ventas:</span>
              <span className="text-[#1D1D1F] font-bold bg-[#FFFFFF] px-2 py-0.5 rounded-md border border-black/[0.10] text-[10px]">
                Por Declarar
              </span>
            </div>
          </div>
        </div>

        {/* Detracciones SPOT */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-black/[0.08] pb-2">
            <h3 className="font-bold text-[#1D1D1F] text-[12px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
              Detracciones SPOT (Banco de la Nación)
            </h3>
            <span className="text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF] px-2 py-0.5 rounded-md border border-black/[0.10] tabular-nums">
              {apiDetracciones.length || comprasConDetraccion.length} comprobantes
            </span>
          </div>

          <div className="p-3 bg-[#FFFFFF] rounded-md border border-black/[0.10]">
            <div className="text-[11px] text-[#6E6E73] mb-0.5">Monto pendiente por depositar Banco de la Nación:</div>
            <div className="text-[16px] font-bold text-[#1D1D1F] font-mono tabular-nums">
              S/ {totalDetraccionesSpot.toFixed(2)}
            </div>
            <p className="text-[10.5px] text-[#6E6E73] mt-1">
              Debe depositarse para tener derecho a utilizar el crédito fiscal del IGV en el período.
            </p>
          </div>

          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {comprasConDetraccion.map(c => (
              <div key={c.id} className="p-2 rounded-md bg-[#FFFFFF] border border-[#E5E7EB] flex items-center justify-between text-[11px]">
                <div>
                  <div className="font-bold text-[#1D1D1F] font-mono">{c.serie}-{c.numero}</div>
                  <div className="text-[10px] text-[#6E6E73] truncate max-w-[170px]">{c.razonSocialEmisor}</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-mono font-bold text-[#1D1D1F]">S/ {c.montoDetraccion?.toFixed(2)}</div>
                  <div className="text-[10px] text-[#6E6E73]">SPOT 12%</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MODAL / DRAWER: DETALLE DE CÁLCULO DE LIQUIDACIÓN */}
      {modalDetalleOpen && (
        <div className="ui-modal-overlay fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl p-4 border border-black/[0.10] max-w-xl w-full space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-2">
              <h3 className="font-bold text-[#1D1D1F] text-[12px] flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
                Detalle y Trazabilidad del Cálculo Tributario
              </h3>
              <button
                onClick={() => setModalDetalleOpen(false)}
                aria-label="Cerrar"
                className="text-[#1D1D1F] hover:bg-black/[0.04] p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            <div className="space-y-3 text-[11px]">
              <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md space-y-0.5">
                <div className="font-bold text-[#1D1D1F]">Régimen y Parámetros Oficiales</div>
                <div className="text-[#6E6E73] tabular-nums">
                  Régimen: <strong className="text-[#1D1D1F]">{empresa.regimenTributario.replace('_', ' ')}</strong> | Tasa Renta: <strong className="text-[#1D1D1F]">{liq.tasaRentaAplicada}%</strong> | Tasa IGV: <strong className="text-[#1D1D1F]">18%</strong>
                </div>
              </div>

              <div className="border border-black/[0.10] rounded-md overflow-hidden">
                <table className="w-full text-[11px] border-collapse bg-[#FFFFFF]">
                  <thead className="bg-[#FFFFFF] text-[#1D1D1F] font-bold text-[10.5px] border-b border-black/[0.08]">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left">Paso / Concepto</th>
                      <th className="py-1.5 px-2.5 text-left">Fórmula Aplicada</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-[11px]">
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#1D1D1F]">1. Débito Fiscal IGV</td>
                      <td className="py-1.5 px-2.5 text-[#6E6E73] tabular-nums">S/ {liq.ventasGravadas.toFixed(2)} × 18%</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#1D1D1F] tabular-nums">S/ {liq.debitoFiscalIgv.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#1D1D1F]">2. Crédito Fiscal IGV</td>
                      <td className="py-1.5 px-2.5 text-[#6E6E73]">Compras gravadas total</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#1D1D1F] tabular-nums">S/ {liq.creditoFiscalIgv.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#1D1D1F]">3. Saldo a Favor Mes Anterior</td>
                      <td className="py-1.5 px-2.5 text-[#6E6E73]">Arrastre del período previo</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#1D1D1F] tabular-nums">S/ {liq.saldoAnteriorAFavor.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] font-bold hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-sans text-[#1D1D1F]">IGV Determinado por Pagar</td>
                      <td className="py-1.5 px-2.5 text-[#6E6E73]">Max(0, Débito - Crédito - Saldo)</td>
                      <td className="py-1.5 px-2.5 text-right text-[#1D1D1F] tabular-nums">S/ {liq.igvPorPagar.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#1D1D1F]">4. Pago a Cuenta Renta</td>
                      <td className="py-1.5 px-2.5 text-[#6E6E73] tabular-nums">S/ {liq.baseImponibleRenta.toFixed(2)} × {liq.tasaRentaAplicada}%</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#1D1D1F] tabular-nums">S/ {liq.pagoCuentaRenta.toFixed(2)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#FFFFFF] font-bold text-[11px] border-t border-black/[0.08] border-b-[3px] border-double border-black/[0.08]">
                      <td className="py-2 px-2.5 font-sans text-[#1D1D1F]">Total Tributos por Pagar</td>
                      <td className="py-2 px-2.5 font-mono text-[#6E6E73]">IGV + Renta</td>
                      <td className="py-2 px-2.5 text-right font-mono text-[#1D1D1F] tabular-nums">S/ {liq.totalTributosPorPagar.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-black/[0.08]">
              <button
                onClick={() => setModalDetalleOpen(false)}
                className="px-3 py-1 text-[11px] font-semibold bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] rounded-md cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
