import React, { useState, useMemo } from 'react';
import { 
  FileText, 
  Plus, 
  Search, 
  CheckCircle2, 
  AlertCircle, 
  Download, 
  Sparkles,
  Calculator,
  UserCheck,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  FileCheck,
  Coins,
  SlidersHorizontal,
  RotateCcw
} from 'lucide-react';
import { ReciboHonorario, EmpresaCliente } from '../../types';
import { 
  useHonorarios, 
  useRegistrarHonorario, 
  useAnularHonorario 
} from '../../hooks/useTesoreriaPlanilla';
import { useAnexosList } from '../../hooks/useOperaciones';
import { useToast } from '../../context/ToastContext';
import { SelectorCuentaContable } from '../common/SelectorCuentaContable';
import { AvisoBanner } from '../ui/AvisoBanner';
import { PestanasTexto } from '../ui/PestanasTexto';

interface HonorariosViewProps {
  honorarios?: ReciboHonorario[];
  empresa?: EmpresaCliente;
  periodo?: string;
  onAddHonorario?: (honorario: ReciboHonorario) => void;
  onGenerarAsientoHonorario?: (honorario: ReciboHonorario) => void;
}

export const HonorariosView: React.FC<HonorariosViewProps> = ({
  empresa = { id: '00000000-0000-0000-0000-000000000001', razonSocial: 'Empresa Principal' } as any,
  periodo = '2026-09',
  honorarios: legacyHonorarios = [],
  onAddHonorario,
  onGenerarAsientoHonorario
}) => {
  const { success, error } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalAnular, setModalAnular] = useState<{ open: boolean; id: string; motivo: string }>({
    open: false,
    id: '',
    motivo: 'Anulación de recibo por honorarios por error material'
  });

  // Queries
  const { data: apiHonorarios = [], isLoading } = useHonorarios(empresa.id);
  const { data: anexos = [] } = useAnexosList(empresa.id);

  // Mutations
  const regHonorarioMutation = useRegistrarHonorario(empresa.id);
  const anularMutation = useAnularHonorario(empresa.id);

  // Form states
  const [serie, setSerie] = useState('E001');
  const [numero, setNumero] = useState('');
  const [proveedorId, setProveedorId] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'digitacion' | 'lista'>('digitacion');
  const [profesionOcupacion, setProfesionOcupacion] = useState('');
  const [fechaEmision, setFechaEmision] = useState(`${periodo}-15`);
  const [fechaPago, setFechaPago] = useState(`${periodo}-20`);
  const [montoTotal, setMontoTotal] = useState<number>(0);
  const [cuentaGasto, setCuentaGasto] = useState('63211');
  const [pctAdmin, setPctAdmin] = useState<number>(60);
  const [pctVentas, setPctVentas] = useState<number>(40);
  const [glosa, setGlosa] = useState('');

  // Suspensión de 4ta
  const [suspensionCuarta, setSuspensionCuarta] = useState(false);
  const [numResolucion, setNumResolucion] = useState('');

  // Parámetro vigente para cálculo en vivo
  const tasaRetencionParam = 0.08;
  const topeRetencionParam = 1500.00;

  // Cálculo en vivo
  const retencionCalculada = !suspensionCuarta && montoTotal > topeRetencionParam
    ? Number((montoTotal * tasaRetencionParam).toFixed(2))
    : 0;
  const netoPagar = Number((montoTotal - retencionCalculada).toFixed(2));

  // Previsualización contable en tiempo real para Honorarios (Subdiario 06)
  const previsualizacion = useMemo(() => {
    const lineas: Array<{
      linea: number;
      codigoCuenta: string;
      denominacionCuenta: string;
      debe: number;
      haber: number;
    }> = [];
    const bruto = Number(montoTotal || 0);
    if (bruto <= 0) {
      return { lineas: [], totalDebe: 0, totalHaber: 0, cuadrado: false, diferencia: 0 };
    }

    const retencion = (!suspensionCuarta && bruto > topeRetencionParam)
      ? Number((bruto * tasaRetencionParam).toFixed(2))
      : 0;
    const neto = Number((bruto - retencion).toFixed(2));

    const denominaciones: Record<string, string> = {
      '63211': 'Asesoría y consultoría administrativa',
      '63221': 'Asesoría legal y tributaria',
      '63231': 'Auditoría contable y financiera',
      '63241': 'Capacitación y entrenamiento técnico',
      '63291': 'Otros servicios de asesoría y consultoría',
      '6321': 'Asesoría y consultoría administrativa'
    };

    const ctaGasto5 = cuentaGasto.length === 4 ? `${cuentaGasto}1` : cuentaGasto;
    let num = 1;

    // 1. Cuenta de Gasto por Honorarios (Elemento 6)
    lineas.push({
      linea: num++,
      codigoCuenta: ctaGasto5,
      denominacionCuenta: denominaciones[ctaGasto5] || 'Servicios profesionales independientes',
      debe: bruto,
      haber: 0.00
    });

    // 2. Retención 4ta Categoría 8%
    if (retencion > 0) {
      lineas.push({
        linea: num++,
        codigoCuenta: '40172',
        denominacionCuenta: 'Renta de cuarta categoría por pagar (8%)',
        debe: 0.00,
        haber: retencion
      });
    }

    // 3. Neto por pagar al profesional
    lineas.push({
      linea: num++,
      codigoCuenta: '424',
      denominacionCuenta: 'Honorarios por pagar',
      debe: 0.00,
      haber: neto
    });

    // 4. Asiento de destino por función (Elemento 9 vs 79)
    const montoAdmin = Number(((bruto * pctAdmin) / 100).toFixed(2));
    const montoVentas = Number((bruto - montoAdmin).toFixed(2));

    if (montoAdmin > 0) {
      lineas.push({
        linea: num++,
        codigoCuenta: '9411',
        denominacionCuenta: `Gastos de administración (${pctAdmin}%)`,
        debe: montoAdmin,
        haber: 0.00
      });
    }

    if (montoVentas > 0) {
      lineas.push({
        linea: num++,
        codigoCuenta: '9511',
        denominacionCuenta: `Gastos de ventas (${pctVentas}%)`,
        debe: montoVentas,
        haber: 0.00
      });
    }

    lineas.push({
      linea: num++,
      codigoCuenta: '7911',
      denominacionCuenta: 'Cargas imputables a cuentas de costos y gastos',
      debe: 0.00,
      haber: bruto
    });

    const sumDebe = lineas.reduce((acc, l) => acc + l.debe, 0);
    const sumHaber = lineas.reduce((acc, l) => acc + l.haber, 0);
    const dif = Number((sumDebe - sumHaber).toFixed(2));

    return {
      lineas,
      totalDebe: Number(sumDebe.toFixed(2)),
      totalHaber: Number(sumHaber.toFixed(2)),
      cuadrado: Math.abs(dif) < 0.001,
      diferencia: dif
    };
  }, [montoTotal, suspensionCuarta, cuentaGasto, pctAdmin, pctVentas]);

  const items = apiHonorarios.length > 0 ? apiHonorarios : legacyHonorarios.map(h => ({
    id: h.id,
    serie: h.numeroRecibo.split('-')[0] || 'E001',
    numero: h.numeroRecibo.split('-')[1] || '01',
    proveedorId: 'prv-legacy',
    proveedorNombre: h.razonSocialEmisor,
    proveedorRuc: h.rucEmisor,
    fechaEmision: h.fechaEmision,
    fechaPago: h.fechaPago,
    moneda: 'PEN' as const,
    tipoCambio: 1.0,
    importeBruto: h.montoTotalHonorario,
    aplicaRetencion: h.sujetoARetencionRenta,
    tasaRetencion: 8.00,
    retencion: h.retencionMonto,
    netoPagar: h.netoCobrado,
    suspensionCuarta: false,
    cuentaGasto: h.cuentaGasto,
    glosa: h.glosa,
    estado: 'REGISTRADO' as const,
    version: 1,
    origenParametroTasa: 'Parámetro vigente: 8% (Tope S/ 1,500.00)'
  }));

  const filtered = items.filter(h => 
    (h.proveedorNombre || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (h.proveedorRuc || '').includes(searchTerm) ||
    `${h.serie}-${h.numero}`.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalBruto = filtered.reduce((a, b) => a + (b.estado !== 'ANULADO' ? b.importeBruto : 0), 0);
  const totalRetenciones = filtered.reduce((a, b) => a + (b.estado !== 'ANULADO' ? b.retencion : 0), 0);
  const totalNeto = filtered.reduce((a, b) => a + (b.estado !== 'ANULADO' ? b.netoPagar : 0), 0);

  const handleCrear = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!serie || !numero || !proveedorId || montoTotal <= 0) {
      error('Complete la serie, número correlativo, prestador del servicio y monto mayor a 0.', 'Campos Requeridos');
      return;
    }

    const proveedor = anexos.find((a: any) => a.id === proveedorId);

    try {
      const ctaGasto5 = cuentaGasto.length === 4 ? `${cuentaGasto}1` : cuentaGasto;
      await regHonorarioMutation.mutateAsync({
        periodoId: `per-${periodo}`,
        proveedorId,
        proveedorNombre: proveedor?.razonSocial || 'Profesional Independiente',
        proveedorRuc: proveedor?.numeroDocumento || '10000000001',
        serie,
        numero,
        fechaEmision,
        fechaPago,
        moneda: 'PEN',
        tipoCambio: 1.0,
        importeBruto: montoTotal,
        cuentaGasto: ctaGasto5,
        glosa: glosa || `Honorarios profesionales ${serie}-${numero} - ${proveedor?.razonSocial || ''}`,
        suspensionCuarta,
        numeroResolucionSuspension: suspensionCuarta ? numResolucion : undefined,
        vigenciaSuspensionDesde: suspensionCuarta ? `${periodo.substring(0, 4)}-01-01` : undefined,
        vigenciaSuspensionHasta: suspensionCuarta ? `${periodo.substring(0, 4)}-12-31` : undefined
      });

      setIsModalOpen(false);
      setNumero('');
      setMontoTotal(0);
      setGlosa('');
      setSuspensionCuarta(false);
      setNumResolucion('');
      success('Recibo por honorarios registrado y contabilizado en Subdiario 06 con partida doble cuadrada.', 'Asiento Generado');
    } catch (err: any) {
      error('Error registrando recibo: ' + (err?.response?.data?.error || err.message), 'Fallo al Guardar');
    }
  };

  const handleSolicitarAnular = (id: string) => {
    setModalAnular({ open: true, id, motivo: 'Anulación de recibo por honorarios por error material' });
  };

  const handleConfirmarAnular = async () => {
    if (!modalAnular.id || !modalAnular.motivo) return;
    try {
      await anularMutation.mutateAsync({ id: modalAnular.id, motivo: modalAnular.motivo });
      setModalAnular({ open: false, id: '', motivo: '' });
      success('Recibo por honorarios anulado exitosamente.', 'Recibo Anulado');
    } catch (err: any) {
      error('Error anulando recibo: ' + (err?.response?.data?.error || err.message), 'Fallo al Anular');
    }
  };

  return (
    <div className="space-y-4 bg-[#FFFFFF] text-[#1D1D1F]">
      {/* Top Header & Sub-tabs Switcher */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#1D1D1F] flex items-center gap-2 tracking-[-0.01em]">
              <FileText className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
              Subdiario 06: Recibos por Honorarios Electrónicos (4ta Categoría)
            </h2>
            <p className="text-[12px] text-[#6E6E73] mt-0.5">
              Registro de honorarios con cálculo automático de retención 8%, destinos PCGE y comprobantes electrónicos SUNAT.
            </p>
          </div>
        </div>

        <PestanasTexto
          ariaLabel="Secciones de Recibos por Honorarios"
          activa={activeSubTab}
          onChange={setActiveSubTab}
          className="px-0"
          items={[
            { id: 'digitacion', label: 'Digitación Rápida' },
            { id: 'lista', label: 'Lista de Honorarios', contador: items.length },
          ]}
          derecha={
            <div className="px-2.5 py-1 bg-black/[0.03] border border-black/[0.08] rounded-md text-[11px] text-[#6E6E73] flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.7} />
              <span>Parámetro: <strong className="text-[#1D1D1F] font-medium">8% (Tope S/ 1,500.00)</strong></span>
            </div>
          }
        />
      </div>

      {/* MODO 1: DIGITACIÓN RÁPIDA (DUAL PANEL CON PREVISUALIZACIÓN PCGE) */}
      {activeSubTab === 'digitacion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Columna Izquierda: Formulario de RH */}
          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-lg border border-black/[0.08] p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-2.5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
                <div>
                  <h3 className="text-[12.5px] font-medium text-[#1D1D1F]">
                    Digitación de Recibo por Honorarios Electrónico (Tipo 02)
                  </h3>
                  <p className="text-[11.5px] text-[#6E6E73]">
                    ESC-HON-6.01 y 6.02: Provisión del servicio, retención 8% y asiento automático de destino
                  </p>
                </div>
              </div>
              <span className="text-[10.5px] font-mono font-medium px-2 py-0.5 rounded-md bg-black/[0.03] text-[#1D1D1F] border border-black/[0.08]">
                SD: 06
              </span>
            </div>

            {/* Serie y Número Correlativo */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Serie</label>
                <input
                  type="text"
                  value={serie}
                  onChange={(e) => setSerie(e.target.value.toUpperCase())}
                  placeholder="E001"
                  className="w-full h-8 px-2.5 text-[12px] font-mono font-medium border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] uppercase outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Número Correlativo</label>
                <input
                  type="text"
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  placeholder="Ej. 145"
                  className="w-full h-8 px-2.5 text-[12px] font-mono font-medium border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>
            </div>

            {/* Prestador del Servicio */}
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                Prestador del Servicio (Profesional Independiente)
              </label>
              <select
                value={proveedorId}
                onChange={(e) => setProveedorId(e.target.value)}
                className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
              >
                <option value="">-- Seleccione al profesional del catálogo de anexos --</option>
                {anexos.map((a: any) => (
                  <option key={a.id} value={a.id}>
                    {a.numeroDocumento} - {a.razonSocial}
                  </option>
                ))}
              </select>
            </div>

            {/* Fechas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha de Emisión</label>
                <input
                  type="date"
                  value={fechaEmision}
                  onChange={(e) => setFechaEmision(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha Contable / Pago Prevista</label>
                <input
                  type="date"
                  value={fechaPago}
                  onChange={(e) => setFechaPago(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>
            </div>

            {/* Cuenta de Gasto PCGE */}
            <div>
              <SelectorCuentaContable
                value={cuentaGasto}
                onChange={(c) => setCuentaGasto(c)}
                filtroPrefijo="6"
                label="Cuenta Contable de Gasto (PCGE)"
                placeholder="Ej. 63211 o Asesoría..."
                tamano="compacto"
              />
            </div>

            {/* Importe y Suspensión */}
            <div className="bg-black/[0.015] p-3.5 rounded-lg border border-black/[0.08] space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Importe Total Bruto (S/)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={montoTotal || ''}
                  onChange={(e) => setMontoTotal(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full h-9 px-2.5 text-[13px] font-semibold font-mono tabular-nums text-right border border-black/[0.14] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>

              {/* Checkbox Suspensión Form. 1609 */}
              <div className="pt-2.5 border-t border-black/[0.06]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={suspensionCuarta}
                    onChange={(e) => setSuspensionCuarta(e.target.checked)}
                    className="accent-[#1D1D1F] rounded"
                  />
                  <span className="text-[12px] font-medium text-[#1D1D1F]">
                    Acredita Constancia de Suspensión de Retenciones SUNAT (Formulario 1609)
                  </span>
                </label>
                {suspensionCuarta && (
                  <div className="mt-2 pl-6">
                    <label className="text-[11px] text-[#6E6E73] block mb-1">N° Formulario / Constancia</label>
                    <input
                      type="text"
                      value={numResolucion}
                      onChange={(e) => setNumResolucion(e.target.value)}
                      placeholder="Ej. 1609-00918231"
                      className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] font-mono text-[#1D1D1F] outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Desglose de Liquidación */}
              <div className="grid grid-cols-3 gap-2.5 pt-1 text-center text-[12px] font-mono">
                <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.08]">
                  <span className="text-[10.5px] text-[#6E6E73] font-sans block">Total Bruto</span>
                  <span className="font-semibold text-[#1D1D1F] tabular-nums">S/ {montoTotal.toFixed(2)}</span>
                </div>
                <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.08]">
                  <span className="text-[10.5px] text-[#6E6E73] font-sans block">Retención 8%</span>
                  <span className="font-semibold text-[#1D1D1F] tabular-nums">- S/ {retencionCalculada.toFixed(2)}</span>
                </div>
                <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.08]">
                  <span className="text-[10.5px] text-[#6E6E73] font-sans block">Neto a Pagar</span>
                  <span className="font-semibold text-[#1D1D1F] tabular-nums">S/ {netoPagar.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Distribución de Destinos (Centro de Costos) */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  % Destino Administración (9411)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={pctAdmin}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPctAdmin(v);
                    setPctVentas(Math.max(0, 100 - v));
                  }}
                  className="w-full h-8 px-2.5 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  % Destino Ventas (9511)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={pctVentas}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPctVentas(v);
                    setPctAdmin(Math.max(0, 100 - v));
                  }}
                  className="w-full h-8 px-2.5 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>
            </div>

            {/* Glosa */}
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Glosa Contable</label>
              <input
                type="text"
                placeholder="Descripción concisa de los servicios prestados"
                value={glosa}
                onChange={(e) => setGlosa(e.target.value)}
                className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
              />
            </div>
          </div>

          {/* Columna Derecha: Panel de Previsualización Contable PCGE */}
          <div className="lg:col-span-5 bg-[#FFFFFF] rounded-lg border border-black/[0.08] p-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-[#6E6E73] flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.7} />
                  Previsualización de Asiento PCGE
                </span>
                <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-md bg-black/[0.03] border border-black/[0.08] text-[#6E6E73]">
                  Partida Doble
                </span>
              </div>

              {/* Glosa Automática */}
              <div className="bg-black/[0.02] p-2.5 rounded-md border border-black/[0.06]">
                <div className="text-[10px] font-medium text-[#6E6E73] uppercase tracking-wider">Glosa Automática</div>
                <div className="text-[12px] text-[#1D1D1F] font-medium truncate mt-0.5">
                  {glosa || `Honorarios profesionales ${serie}-${numero || '00000'} - 4ta Categoría`}
                </div>
              </div>

              {/* Grilla de Cuentas */}
              <div className="overflow-x-auto border border-black/[0.08] rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#FFFFFF] text-[#6E6E73] font-medium border-b border-black/[0.08] text-[11px]">
                    <tr>
                      <th className="py-2.5 px-2.5 font-medium">Cuenta</th>
                      <th className="py-2.5 px-2.5 text-right font-medium">Debe</th>
                      <th className="py-2.5 px-2.5 text-right font-medium">Haber</th>
                    </tr>
                  </thead>
                  <tbody className="text-[#1D1D1F] text-[11.5px]">
                    {previsualizacion.lineas.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-6 text-center text-[#6E6E73] text-[11.5px]">
                          Ingrese el importe del honorario para previsualizar el asiento contable.
                        </td>
                      </tr>
                    ) : (
                      previsualizacion.lineas.map((l) => (
                        <tr key={l.linea} className="border-b border-black/[0.06] bg-[#FFFFFF] hover:bg-black/[0.025]">
                          <td className="py-2.5 px-2.5">
                            <span className="font-mono font-medium text-[#1D1D1F]">{l.codigoCuenta}</span>
                            <div className="text-[10.5px] text-[#6E6E73] truncate max-w-[200px]">
                              {l.denominacionCuenta}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                            {l.debe > 0 ? l.debe.toFixed(2) : '-'}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                            {l.haber > 0 ? l.haber.toFixed(2) : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {previsualizacion.lineas.length > 0 && (
                    <tfoot className="bg-black/[0.02] font-medium text-[#1D1D1F] text-[11.5px]">
                      <tr className="border-t border-black/[0.10]">
                        <td className="py-2.5 px-2.5">Totales</td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                          {previsualizacion.totalDebe.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                          {previsualizacion.totalHaber.toFixed(2)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Estado de Partida Doble */}
              <AvisoBanner
                variante={previsualizacion.cuadrado ? 'exito' : 'error'}
                className="rounded-md border border-black/[0.06]"
                accion={
                  <span className="text-[11px] font-medium font-mono tabular-nums">
                    {previsualizacion.cuadrado
                      ? 'CUADRADO (Dif: S/ 0.00)'
                      : `DESCUADRADO (Dif: S/ ${Math.abs(previsualizacion.diferencia).toFixed(2)})`}
                  </span>
                }
              >
                Partida Doble
              </AvisoBanner>
            </div>

            {/* Acciones de Registro */}
            <div className="pt-3 border-t border-black/[0.08] flex flex-col gap-2 mt-4">
              <button
                type="button"
                onClick={() => handleCrear()}
                disabled={!previsualizacion.cuadrado || previsualizacion.lineas.length === 0}
                className="w-full bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileCheck className="w-3.5 h-3.5" />
                Registrar y Contabilizar (Ctrl+Enter)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMontoTotal(0);
                  setNumero('');
                  setGlosa('');
                  setSuspensionCuarta(false);
                  setNumResolucion('');
                }}
                className="w-full bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition text-center cursor-pointer"
              >
                Limpiar Formulario (Ctrl+N)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODO 2: LISTA DE HONORARIOS Y REPORTES */}
      {activeSubTab === 'lista' && (
        <div className="space-y-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-[#FFFFFF] rounded-lg border border-black/[0.08]">
              <span className="text-[11px] text-[#6E6E73] font-medium">Total Honorarios Brutos</span>
              <div className="text-lg font-semibold text-[#1D1D1F] font-mono tabular-nums mt-1">
                S/ {totalBruto.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-[#6E6E73]">{filtered.length} comprobantes</span>
            </div>

            <div className="p-4 bg-[#FFFFFF] rounded-lg border border-black/[0.08]">
              <span className="text-[11px] text-[#6E6E73] font-medium">Retención 4ta Categoría (8%)</span>
              <div className="text-lg font-semibold text-[#1D1D1F] font-mono tabular-nums mt-1">
                S/ {totalRetenciones.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-[#6E6E73]">Cuenta contable 40172</span>
            </div>

            <div className="p-4 bg-[#FFFFFF] rounded-lg border border-black/[0.08]">
              <span className="text-[11px] text-[#6E6E73] font-medium">Total Neto por Pagar</span>
              <div className="text-lg font-semibold text-[#1D1D1F] font-mono tabular-nums mt-1">
                S/ {totalNeto.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-[#6E6E73]">Genera CxP en cartera</span>
            </div>
          </div>

          {/* Main Table */}
          <div className="bg-[#FFFFFF] rounded-lg border border-black/[0.08] overflow-hidden">
            <div className="p-3 border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-3 bg-[#FFFFFF]">
              <div className="relative max-w-sm w-full">
                <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Buscar por RUC, prestador o serie-número..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-8 text-[12px] pl-8 pr-3 bg-[#FFFFFF] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md text-[#1D1D1F] outline-none"
                />
              </div>
              <div className="text-[11.5px] text-[#6E6E73]">
                Período: <strong className="text-[#1D1D1F] font-mono font-medium">{periodo}</strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#FFFFFF] text-[#6E6E73] font-medium border-b border-black/[0.08] text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Recibo</th>
                    <th className="py-2.5 px-3 font-medium">Emisión</th>
                    <th className="py-2.5 px-3 font-medium">RUC</th>
                    <th className="py-2.5 px-3 font-medium">Prestador / Glosa</th>
                    <th className="py-2.5 px-3 font-medium">Suspensión</th>
                    <th className="py-2.5 px-3 font-medium text-right">Total Bruto</th>
                    <th className="py-2.5 px-3 font-medium text-right">Retención (8%)</th>
                    <th className="py-2.5 px-3 font-medium text-right">Neto a Pagar</th>
                    <th className="py-2.5 px-3 font-medium">Estado</th>
                    <th className="py-2.5 px-3 font-medium text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="text-[#1D1D1F] text-[11.5px]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-[#6E6E73] text-[12px]">
                        No hay recibos por honorarios registrados para este período.
                      </td>
                    </tr>
                  ) : (
                    filtered.map(h => {
                      const isAnulado = h.estado === 'ANULADO';
                      return (
                        <tr
                          key={h.id}
                          className={`border-b border-black/[0.06] bg-[#FFFFFF] hover:bg-black/[0.025] transition-colors ${
                            isAnulado ? 'text-[#6E6E73] line-through' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono font-medium text-[#1D1D1F] whitespace-nowrap">{h.serie}-{h.numero}</td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">{h.fechaEmision}</td>
                          <td className="py-2.5 px-3 font-mono text-[#6E6E73]">{h.proveedorRuc || '-'}</td>
                          <td className="py-2.5 px-3 max-w-xs">
                            <div className="font-medium text-[#1D1D1F] truncate">{h.proveedorNombre}</div>
                            <div className="text-[11px] text-[#6E6E73] truncate">{h.glosa}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            {h.suspensionCuarta ? (
                              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-black/[0.03] border border-black/[0.08] text-[#1D1D1F] flex items-center gap-1 w-max">
                                <ShieldCheck className="w-3 h-3 text-[#6E6E73]" /> Acreditada
                              </span>
                            ) : (
                              <span className="text-[#6E6E73] text-[11.5px]">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            S/ {h.importeBruto.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                            {h.retencion > 0 ? `S/ ${h.retencion.toFixed(2)}` : 'S/ 0.00'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-[#1D1D1F]">
                            S/ {h.netoPagar.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium border ${
                              h.estado === 'ANULADO'
                                ? 'border-red-300 text-red-700 bg-red-500/[0.06]'
                                : 'border-black/[0.08] text-[#1D1D1F] bg-black/[0.02]'
                            }`}>
                              {h.estado}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {!isAnulado && (
                              <button
                                type="button"
                                onClick={() => handleSolicitarAnular(h.id)}
                                className="bg-transparent border border-black/[0.10] text-red-700 hover:bg-red-500/[0.06] font-normal py-2 px-3 rounded-md text-[11.5px] cursor-pointer transition"
                              >
                                Anular
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filtered.length > 0 && (
                  <tfoot className="bg-black/[0.02] font-medium text-[11.5px] text-[#1D1D1F]">
                    <tr className="border-t border-black/[0.10]">
                      <td colSpan={5} className="py-2.5 px-3">Totales ({filtered.length} recibos)</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        S/ {totalBruto.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        S/ {totalRetenciones.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                        S/ {totalNeto.toFixed(2)}
                      </td>
                      <td colSpan={2}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL REGISTRAR RECIBO */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-[#FFFFFF] rounded-lg border border-black/[0.10] shadow-xl max-w-lg w-full p-5 space-y-4">
            <h3 className="text-[14px] font-semibold text-[#1D1D1F] flex items-center gap-2 border-b border-black/[0.08] pb-2">
              <FileText className="w-4 h-4 text-[#6E6E73]" />
              Nuevo Recibo por Honorarios (4ta Categoría)
            </h3>

            <form onSubmit={handleCrear} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-[#6E6E73]">Serie</label>
                  <input
                    type="text"
                    value={serie}
                    onChange={(e) => setSerie(e.target.value)}
                    className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md mt-1 font-mono uppercase text-[#1D1D1F] bg-[#FFFFFF] outline-none"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[11px] font-medium text-[#6E6E73]">Número Correlativo</label>
                  <input
                    type="text"
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                    placeholder="Ej: 145"
                    className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md mt-1 font-mono text-[#1D1D1F] bg-[#FFFFFF] outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-[#6E6E73]">Prestador del Servicio (Anexo)</label>
                <select
                  value={proveedorId}
                  onChange={(e) => setProveedorId(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md mt-1 bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  required
                >
                  <option value="">Seleccione al profesional...</option>
                  {anexos.map((a: any) => (
                    <option key={a.id} value={a.id}>{a.numeroDocumento} - {a.razonSocial}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-[#6E6E73]">Fecha Emisión</label>
                  <input
                    type="date"
                    value={fechaEmision}
                    onChange={(e) => setFechaEmision(e.target.value)}
                    className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md mt-1 bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[#6E6E73]">Fecha Pago Prevista</label>
                  <input
                    type="date"
                    value={fechaPago}
                    onChange={(e) => setFechaPago(e.target.value)}
                    className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md mt-1 bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-[#6E6E73]">Importe Total Bruto (S/)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={montoTotal || ''}
                  onChange={(e) => setMontoTotal(parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.14] focus:border-[#1D1D1F] rounded-md mt-1 font-mono font-medium tabular-nums text-right text-[#1D1D1F] bg-[#FFFFFF] outline-none"
                  required
                />
              </div>

              {/* Toggle Suspensión de 4ta */}
              <div className="p-3 bg-black/[0.015] rounded-md border border-black/[0.08] space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={suspensionCuarta}
                    onChange={(e) => setSuspensionCuarta(e.target.checked)}
                    className="accent-[#1D1D1F] rounded"
                  />
                  <span className="text-[12px] font-medium text-[#1D1D1F]">
                    Acredita Resolución de Suspensión de Retenciones SUNAT
                  </span>
                </label>

                {suspensionCuarta && (
                  <div>
                    <label className="text-[11px] text-[#6E6E73] block">N° Resolución de Intendencia / Autorización</label>
                    <input
                      type="text"
                      value={numResolucion}
                      onChange={(e) => setNumResolucion(e.target.value)}
                      placeholder="Ej: 0091827361"
                      className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md mt-1 font-mono text-[#1D1D1F] bg-[#FFFFFF] outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Panel de Liquidación en Vivo */}
              <div className="p-3 bg-black/[0.02] rounded-md border border-black/[0.08] space-y-1 text-[12px] font-mono">
                <div className="flex justify-between text-[#1D1D1F]">
                  <span>Importe Bruto:</span>
                  <span className="font-medium tabular-nums">S/ {montoTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#6E6E73]">
                  <span>Retención 4ta (8% si &gt; S/ 1,500):</span>
                  <span className="font-medium tabular-nums text-[#1D1D1F]">- S/ {retencionCalculada.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#1D1D1F] font-semibold border-t border-black/[0.08] pt-1.5">
                  <span>Neto por Pagar:</span>
                  <span className="tabular-nums">S/ {netoPagar.toFixed(2)}</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-[#6E6E73]">Glosa / Descripción del Servicio</label>
                <input
                  type="text"
                  value={glosa}
                  onChange={(e) => setGlosa(e.target.value)}
                  placeholder="Ej: Asesoría contable y tributaria del mes"
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md mt-1 text-[#1D1D1F] bg-[#FFFFFF] outline-none"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={regHonorarioMutation.isPending}
                  className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer disabled:opacity-40"
                >
                  {regHonorarioMutation.isPending ? 'Contabilizando...' : 'Registrar y Contabilizar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Anular Honorario */}
      {modalAnular.open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg shadow-xl max-w-md w-full p-5 space-y-4 border border-black/[0.10]">
            <h3 className="text-[14px] font-semibold text-[#1D1D1F] border-b border-black/[0.08] pb-2">
              Anular Recibo por Honorarios
            </h3>
            <p className="text-[12px] text-[#6E6E73]">
              Indique el motivo que quedará registrado en la pista de auditoría contable:
            </p>
            <input
              type="text"
              value={modalAnular.motivo}
              onChange={(e) => setModalAnular({ ...modalAnular, motivo: e.target.value })}
              placeholder="Ej: Recibo emitido con error en RUC o monto..."
              className="w-full h-9 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md text-[#1D1D1F] bg-[#FFFFFF] outline-none"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => setModalAnular({ open: false, id: '', motivo: '' })}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarAnular}
                disabled={anularMutation.isPending}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition cursor-pointer disabled:opacity-40"
              >
                {anularMutation.isPending ? 'Anulando...' : 'Confirmar Anulación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
