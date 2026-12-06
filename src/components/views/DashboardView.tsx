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
    <div className="space-y-3 bg-[#FFFFFF] text-[#111827] text-[11px]">
      {/* Top Banner: Status & Quick Actions */}
      <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-none bg-[#FFFFFF] border border-[#111827] text-[#111827] text-[10px] font-bold tabular-nums">
                Periodo Activo: {periodoActivo}
              </span>
              <span className="text-[11px] text-[#4B5563]">
                Régimen: <strong className="text-[#111827]">{empresa.regimenTributario.replace('_', ' ')}</strong>
              </span>
            </div>
            <h1 className="text-[14px] font-bold tracking-tight text-[#111827]">
              {empresa.razonSocial}
            </h1>
            <p className="text-[11px] text-[#4B5563] flex items-center gap-2 flex-wrap">
              <span>RUC: <strong className="text-[#111827] font-mono tabular-nums">{empresa.ruc}</strong></span>
              <span>•</span>
              <span>Domicilio: {empresa.direccionFiscal || 'LIMA, PERÚ'}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => onNavigate('cartera_saldos')}
              className="px-2.5 py-1 rounded-none bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" strokeWidth={1.5} />
              Cartera CxC / CxP
            </button>
            <button
              onClick={onDownloadSireTxt}
              className="px-2.5 py-1 rounded-none bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] text-[11px] font-semibold border border-[#111827] flex items-center gap-1.5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} />
              Descargar TXT SIRE
            </button>
            <button
              onClick={onDownloadSqlDump}
              className="px-2.5 py-1 rounded-none bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] text-[11px] font-semibold border border-[#111827] flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} />
              Respaldo SQL
            </button>
          </div>
        </div>
      </div>

      {/* Preliquidación Preventiva Alert Box */}
      <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-none bg-[#FFFFFF] border border-[#111827] flex items-center justify-center text-[#111827] shrink-0">
            <Coins className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-[#111827] text-[12px]">
                Preliquidación Preventiva de Impuestos (PDT 621)
              </h3>
              <button
                onClick={() => setModalDetalleOpen(true)}
                className="px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] text-[#111827] border border-[#111827] hover:bg-[#F3F4F6] cursor-pointer flex items-center gap-1"
              >
                <Info className="w-3 h-3" strokeWidth={1.5} /> Ver detalle del cálculo
              </button>
            </div>
            <p className="text-[11px] text-[#4B5563] mt-0.5">
              Proyección calculada dinámicamente con las tasas tributarias vigentes de la empresa.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 font-mono text-[11px] tabular-nums">
              <span className="text-[#4B5563]">IGV estimado: <strong className="text-[#111827]">S/ {liq.igvPorPagar.toFixed(2)}</strong></span>
              <span className="text-[#4B5563]">
                {liq.etiquetaRenta}: <strong className="text-[#111827]">S/ {liq.pagoCuentaRenta.toFixed(2)}</strong>
                <span className="text-[10px] text-[#4B5563] font-sans ml-1">(Base S/ {liq.baseImponibleRenta.toFixed(2)})</span>
              </span>
              <span className="text-[#111827] font-bold bg-[#FFFFFF] border border-[#111827] px-2 py-0.5 rounded-none">
                Total estimado: S/ {liq.totalTributosPorPagar.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={() => onNavigate('cartera')}
          className="px-3 py-1 rounded-none bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] font-semibold text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.5} />
          Notificar al Cliente por WhatsApp
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Compras Totales */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider mb-1.5">
            <span>Registro de Compras (RCE)</span>
            <TrendingDown className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums">
            S/ {compras.reduce((acc, c) => acc + c.total, 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-[10.5px] text-[#4B5563] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>{compras.length} facturas recibidas</span>
            <span className="text-[#111827] font-bold">Crédito IGV: S/ {liq.creditoFiscalIgv.toFixed(2)}</span>
          </div>
        </div>

        {/* Ventas Totales */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider mb-1.5">
            <span>Registro de Ventas (RVIE)</span>
            <TrendingUp className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums">
            S/ {ventas.reduce((acc, v) => acc + v.total, 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-[10.5px] text-[#4B5563] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>{ventas.length} emitidos</span>
            <span className="text-[#111827] font-bold">Débito Fiscal: S/ {liq.debitoFiscalIgv.toFixed(2)}</span>
          </div>
        </div>

        {/* Liquidación PDT 621 */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider mb-1.5">
            <span>Impuestos por Pagar PDT 621</span>
            <Calculator className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums">
            S/ {liq.totalTributosPorPagar.toFixed(2)}
          </div>
          <div className="mt-2 text-[10.5px] text-[#4B5563] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>IGV: S/ {liq.igvPorPagar.toFixed(2)}</span>
            <span className="text-[#111827] font-bold">Renta: S/ {liq.pagoCuentaRenta.toFixed(2)}</span>
          </div>
        </div>

        {/* Asientos Contables PCGE */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider mb-1.5">
            <span>Contabilidad Interna</span>
            <Receipt className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums">
            {asientos.length} <span className="text-[11px] font-normal text-[#4B5563]">Asientos Diario</span>
          </div>
          <div className="mt-2 text-[10.5px] text-[#4B5563] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5">
            <span className="text-[#111827] font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} /> Balance Cuadrado
            </span>
            <span>PCGE 2026</span>
          </div>
        </div>

        {/* Disponibilidad Caja y Bancos (Fase 4) */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#4B5563] uppercase tracking-wider mb-1.5">
            <span>Tesorería (Caja y Bancos)</span>
            <Landmark className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
          </div>
          <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums">
            S/ {saldoTotalCajaBancos.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-2 text-[10.5px] text-[#4B5563] flex items-center justify-between border-t border-[#E5E7EB] pt-1.5 tabular-nums">
            <span>{apiCuentas.length} cuentas activas</span>
            <span className="text-[#111827] font-bold">Saldo disponible</span>
          </div>
        </div>
      </div>

      {/* Cronograma SUNAT & SPOT Detracciones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Cronograma SUNAT */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-[#111827] pb-2">
            <h3 className="font-bold text-[#111827] text-[12px] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
              Calendario de Vencimientos SUNAT
            </h3>
            <span className="text-[10.5px] font-mono font-bold bg-[#FFFFFF] text-[#111827] border border-[#111827] px-2 py-0.5 rounded-none">
              Dígito {empresa.ultimoDigitoRuc}
            </span>
          </div>

          <div className="p-3 bg-[#FFFFFF] border border-[#111827] rounded-none">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] text-[#111827] font-semibold">
                Fecha límite oficial declaración mensual:
              </span>
              <span className="text-[10.5px] font-mono font-bold bg-[#FFFFFF] text-[#111827] border border-[#111827] px-2 py-0.5 rounded-none">
                Alerta: Faltan 7 días
              </span>
            </div>
            <div className="text-[15px] font-bold text-[#111827] font-mono tabular-nums">
              {empresa.vencimientoPdt621}
            </div>
            <p className="text-[10.5px] text-[#4B5563] mt-1">
              Aplica para PDT 621 IGV-Renta, SIRE RCE y RVIE, y PLAME (Dígito RUC {empresa.ultimoDigitoRuc}).
            </p>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between items-center py-1 border-b border-[#E5E7EB]">
              <span className="text-[#4B5563]">SIRE Registro de Compras:</span>
              <span className="text-[#111827] font-bold bg-[#FFFFFF] px-2 py-0.5 rounded-none border border-[#111827] text-[10px]">
                Por Declarar
              </span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-[#E5E7EB]">
              <span className="text-[#4B5563]">SIRE Registro de Ventas:</span>
              <span className="text-[#111827] font-bold bg-[#FFFFFF] px-2 py-0.5 rounded-none border border-[#111827] text-[10px]">
                Por Declarar
              </span>
            </div>
          </div>
        </div>

        {/* Detracciones SPOT */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-[#111827] pb-2">
            <h3 className="font-bold text-[#111827] text-[12px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
              Detracciones SPOT (Banco de la Nación)
            </h3>
            <span className="text-[10.5px] font-bold text-[#111827] bg-[#FFFFFF] px-2 py-0.5 rounded-none border border-[#111827] tabular-nums">
              {apiDetracciones.length || comprasConDetraccion.length} comprobantes
            </span>
          </div>

          <div className="p-3 bg-[#FFFFFF] rounded-none border border-[#111827]">
            <div className="text-[11px] text-[#4B5563] mb-0.5">Monto pendiente por depositar Banco de la Nación:</div>
            <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums">
              S/ {totalDetraccionesSpot.toFixed(2)}
            </div>
            <p className="text-[10.5px] text-[#4B5563] mt-1">
              Debe depositarse para tener derecho a utilizar el crédito fiscal del IGV en el período.
            </p>
          </div>

          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {comprasConDetraccion.map(c => (
              <div key={c.id} className="p-2 rounded-none bg-[#FFFFFF] border border-[#E5E7EB] flex items-center justify-between text-[11px]">
                <div>
                  <div className="font-bold text-[#111827] font-mono">{c.serie}-{c.numero}</div>
                  <div className="text-[10px] text-[#4B5563] truncate max-w-[170px]">{c.razonSocialEmisor}</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-mono font-bold text-[#111827]">S/ {c.montoDetraccion?.toFixed(2)}</div>
                  <div className="text-[10px] text-[#4B5563]">SPOT 12%</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MODAL / DRAWER: DETALLE DE CÁLCULO DE LIQUIDACIÓN */}
      {modalDetalleOpen && (
        <div className="fixed inset-0 z-50 bg-[#111827]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-none p-4 border border-[#111827] max-w-xl w-full space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#111827] pb-2">
              <h3 className="font-bold text-[#111827] text-[12px] flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
                Detalle y Trazabilidad del Cálculo Tributario
              </h3>
              <button
                onClick={() => setModalDetalleOpen(false)}
                aria-label="Cerrar"
                className="text-[#111827] hover:bg-[#F3F4F6] p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            <div className="space-y-3 text-[11px]">
              <div className="p-2.5 bg-[#FFFFFF] border border-[#111827] rounded-none space-y-0.5">
                <div className="font-bold text-[#111827]">Régimen y Parámetros Oficiales</div>
                <div className="text-[#4B5563] tabular-nums">
                  Régimen: <strong className="text-[#111827]">{empresa.regimenTributario.replace('_', ' ')}</strong> | Tasa Renta: <strong className="text-[#111827]">{liq.tasaRentaAplicada}%</strong> | Tasa IGV: <strong className="text-[#111827]">18%</strong>
                </div>
              </div>

              <div className="border border-[#111827] rounded-none overflow-hidden">
                <table className="w-full text-[11px] border-collapse bg-[#FFFFFF]">
                  <thead className="bg-[#FFFFFF] text-[#111827] font-bold text-[10.5px] border-b border-[#111827]">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left">Paso / Concepto</th>
                      <th className="py-1.5 px-2.5 text-left">Fórmula Aplicada</th>
                      <th className="py-1.5 px-2.5 text-right tabular-nums">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-[11px]">
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#111827]">1. Débito Fiscal IGV</td>
                      <td className="py-1.5 px-2.5 text-[#4B5563] tabular-nums">S/ {liq.ventasGravadas.toFixed(2)} × 18%</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#111827] tabular-nums">S/ {liq.debitoFiscalIgv.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#111827]">2. Crédito Fiscal IGV</td>
                      <td className="py-1.5 px-2.5 text-[#4B5563]">Compras gravadas total</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#111827] tabular-nums">S/ {liq.creditoFiscalIgv.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#111827]">3. Saldo a Favor Mes Anterior</td>
                      <td className="py-1.5 px-2.5 text-[#4B5563]">Arrastre del período previo</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#111827] tabular-nums">S/ {liq.saldoAnteriorAFavor.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] font-bold hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-sans text-[#111827]">IGV Determinado por Pagar</td>
                      <td className="py-1.5 px-2.5 text-[#4B5563]">Max(0, Débito - Crédito - Saldo)</td>
                      <td className="py-1.5 px-2.5 text-right text-[#111827] tabular-nums">S/ {liq.igvPorPagar.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-[#FFFFFF] border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="py-1.5 px-2.5 font-bold font-sans text-[#111827]">4. Pago a Cuenta Renta</td>
                      <td className="py-1.5 px-2.5 text-[#4B5563] tabular-nums">S/ {liq.baseImponibleRenta.toFixed(2)} × {liq.tasaRentaAplicada}%</td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-[#111827] tabular-nums">S/ {liq.pagoCuentaRenta.toFixed(2)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#FFFFFF] font-bold text-[11px] border-t border-[#111827] border-b-[3px] border-double border-[#111827]">
                      <td className="py-2 px-2.5 font-sans text-[#111827]">Total Tributos por Pagar</td>
                      <td className="py-2 px-2.5 font-mono text-[#4B5563]">IGV + Renta</td>
                      <td className="py-2 px-2.5 text-right font-mono text-[#111827] tabular-nums">S/ {liq.totalTributosPorPagar.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#111827]">
              <button
                onClick={() => setModalDetalleOpen(false)}
                className="px-3 py-1 text-[11px] font-semibold bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none cursor-pointer"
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
