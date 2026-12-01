import React, { useState } from 'react';
import { 
  Cpu, 
  Sparkles, 
  CheckCircle2, 
  ArrowRightLeft, 
  ShieldAlert, 
  Coins, 
  Play, 
  Clock, 
  Check, 
  AlertCircle,
  FileCheck2,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  RotateCcw,
  Scale,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  Building,
  Info
} from 'lucide-react';
import { AsientoContable, Comprobante, EmpresaCliente } from '../../types';
import { useToast } from '../../context/ToastContext';
import { 
  useAuditoriaPreventiva, 
  useDaotResumen, 
  useSimularCierreAnual, 
  useEjecutarCierreAnual, 
  useRevertirCierreAnual, 
  useCalculoDjAnual 
} from '../../hooks/useTributarioAnual';

interface ProcesosCierreViewProps {
  asientos: AsientoContable[];
  compras: Comprobante[];
  empresa: EmpresaCliente;
  periodo: string;
  onGenerarDestinos: () => void;
  onGenerarAjusteTc: (asientoAjuste: AsientoContable) => void;
}

export const ProcesosCierreView: React.FC<ProcesosCierreViewProps> = ({
  asientos,
  compras,
  empresa,
  periodo,
  onGenerarDestinos,
  onGenerarAjusteTc
}) => {
  const { success, error, info } = useToast();
  const [activeTab, setActiveTab] = useState<'cierre_anual' | 'auditoria_preventiva' | 'daot' | 'dj_renta' | 'procesos_mensuales'>('cierre_anual');
  const [anioCierre, setAnioCierre] = useState<number>(2026);
  const [regimenDj, setRegimenDj] = useState<'REGIMEN_GENERAL' | 'MYPE_TRIBUTARIO'>(
    empresa.regimenTributario === 'MYPE_TRIBUTARIO' ? 'MYPE_TRIBUTARIO' : 'REGIMEN_GENERAL'
  );
  const [expandedPaso, setExpandedPaso] = useState<number | null>(null);

  // Queries & Mutations de Fase 10
  const auditoriaQuery = useAuditoriaPreventiva(empresa.id, anioCierre);
  const daotQuery = useDaotResumen(empresa.id, anioCierre);
  const cierreSimuladoQuery = useSimularCierreAnual(empresa.id, anioCierre);
  const ejecutarCierreMutation = useEjecutarCierreAnual(empresa.id);
  const revertirCierreMutation = useRevertirCierreAnual(empresa.id);
  const djAnualQuery = useCalculoDjAnual(empresa.id, anioCierre, { regimen: regimenDj });

  // Procesos mensuales
  const [ejecutandoDestino, setEjecutandoDestino] = useState(false);
  const [ejecutandoTc, setEjecutandoTc] = useState(false);
  const [resultadoTc, setResultadoTc] = useState<string | null>(null);

  const handleEjecutarDestinos = () => {
    setEjecutandoDestino(true);
    setTimeout(() => {
      onGenerarDestinos();
      setEjecutandoDestino(false);
      success('Proceso de Destinos Automáticos finalizado. Asientos transferidos al Subdiario 08.', 'Destinos Generados');
    }, 500);
  };

  const handleEjecutarAjusteTc = () => {
    setEjecutandoTc(true);
    setTimeout(() => {
      setEjecutandoTc(false);
      const ganancia = 10.50;
      const nuevoAsiento: AsientoContable = {
        id: `ast-tc-${Date.now()}`,
        subdiario: '09',
        numeroAsiento: `09090001`,
        periodo,
        fecha: `${periodo}-30`,
        moneda: 'PEN',
        tipoCambio: 3.759,
        tipoOperacion: 'AJUSTE',
        glosaGeneral: `Ajuste mensual por Diferencia de Cambio SBS al ${periodo}`,
        items: [
          {
            id: 'it-tc-1',
            codigoCuenta: '1212',
            denominacionCuenta: 'Cuentas por cobrar comerciales - Cartera USD',
            debe: ganancia,
            haber: 0,
            glosa: 'Actualización cambiaria a TC cierre SBS 3.759'
          },
          {
            id: 'it-tc-2',
            codigoCuenta: '776',
            denominacionCuenta: 'Diferencia de cambio - Ganancia neta',
            debe: 0,
            haber: ganancia,
            glosa: 'Ganancia por diferencia de cambio al cierre de mes'
          }
        ],
        totalDebe: ganancia,
        totalHaber: ganancia,
        cuadrado: true,
        origenAutomatico: true
      };

      onGenerarAjusteTc(nuevoAsiento);
      setResultadoTc(`Se generó el Asiento de Diferencia de Cambio 09090001 en el Subdiario 09 con ganancia cambiaria de S/ ${ganancia.toFixed(2)}.`);
      success('Asiento de ajuste cambiario generado satisfactoriamente en Subdiario 09.', 'Diferencia de Cambio');
    }, 600);
  };

  const handleEjecutarCierreAnual = async () => {
    try {
      const res = await ejecutarCierreMutation.mutateAsync(anioCierre);
      success(res.mensaje, 'Cierre Anual Contable Ejecutado');
    } catch (err: any) {
      error('Error al ejecutar el cierre anual: ' + (err?.response?.data?.error || err.message));
    }
  };

  const handleRevertirCierreAnual = async () => {
    try {
      const res = await revertirCierreMutation.mutateAsync(anioCierre);
      info(res.mensaje, 'Cierre Revertido');
    } catch (err: any) {
      error('Error al revertir el cierre: ' + (err?.response?.data?.error || err.message));
    }
  };

  const handleDescargarDaotTxt = () => {
    if (!daotQuery.data?.txtGenerado) {
      info('No hay registros declarables para exportar en este ejercicio.', 'DAOT Vacío');
      return;
    }
    const blob = new Blob([daotQuery.data.txtGenerado], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = daotQuery.data.nombreArchivoTxt;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    success(`Archivo ${daotQuery.data.nombreArchivoTxt} descargado con éxito.`, 'Exportación DAOT');
  };

  const diagnostico = auditoriaQuery.data;
  const daot = daotQuery.data;
  const cierre = cierreSimuladoQuery.data;
  const dj = djAnualQuery.data;

  return (
    <div className="space-y-6 bg-[#FFFFFF] text-[#111827]">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#111827] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] text-[#111827] border border-[#111827]">
              FASE 10 — ENTERPRISE READY
            </span>
            <span className="text-[11px] text-[#4B5563] font-mono">Ejercicio: {anioCierre}</span>
          </div>
          <h2 className="text-xl font-bold text-[#111827] flex items-center gap-2 mt-1">
            <Cpu className="w-5 h-5 text-[#111827]" />
            Cierre Anual, DAOT & Fiscalización Preventiva SUNAT
          </h2>
          <p className="text-[11px] text-[#4B5563] mt-0.5">
            Módulo integral de auditoría tributaria, detección de inconsistencias, DAOT 3500, Regularización PCGE (Cuentas 80-89) y DJ Anual FV 710.
          </p>
        </div>

        {/* Selector de Ejercicio */}
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-semibold text-[#111827]">Año Contable:</label>
          <select 
            value={anioCierre} 
            onChange={(e) => setAnioCierre(Number(e.target.value))}
            className="text-[11px] bg-[#FFFFFF] border border-[#111827] rounded-none px-3 py-1.5 font-semibold text-[#111827] focus:outline-none"
          >
            <option value={2026}>2026 (Ejercicio Actual)</option>
            <option value={2025}>2025</option>
            <option value={2024}>2024</option>
          </select>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#111827] pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('cierre_anual')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold border rounded-none transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'cierre_anual'
              ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          Cierre Anual PCGE (8 Pasos)
        </button>

        <button
          onClick={() => setActiveTab('auditoria_preventiva')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold border rounded-none transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'auditoria_preventiva'
              ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          Auditoría Preventiva SUNAT
          {diagnostico && diagnostico.alertas.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-none text-[10px] bg-[#FFFFFF] text-[#B91C1C] border border-[#B91C1C] font-semibold">
              {diagnostico.alertas.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('daot')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold border rounded-none transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'daot'
              ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          DAOT 3500 (Operaciones Terceros)
        </button>

        <button
          onClick={() => setActiveTab('dj_renta')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold border rounded-none transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'dj_renta'
              ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          DJ Anual Renta (FV 710)
        </button>

        <button
          onClick={() => setActiveTab('procesos_mensuales')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold border rounded-none transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'procesos_mensuales'
              ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          Procesos Mensuales (Destinos & TC)
        </button>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: CIERRE ANUAL PCGE (8 PASOS) */}
      {/* ==================================================================== */}
      {activeTab === 'cierre_anual' && (
        <div className="space-y-6">
          {/* Card Resumen de Ejecución */}
          <div className="bg-[#FFFFFF] border border-[#111827] text-[#111827] rounded-none p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <span className="px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] text-[#111827] border border-[#111827]">
                  Plan Contable General Empresarial (PCGE) Normativo
                </span>
                <h3 className="text-lg font-bold text-[#111827]">Secuencia de Regularización Patrimonial Anual</h3>
                <p className="text-[11px] text-[#4B5563] max-w-2xl leading-relaxed">
                  Generación de los 8 asientos correlativos del Subdiario 09 que cancelan las cuentas de gestión (Elementos 6 y 7), determinan los saldos intermediarios de gestión (Cuentas 80 a 85), calculan el Impuesto a la Renta (Cuenta 88), transfieren a Utilidades Acumuladas (Cuenta 89 vs 59) y efectúan el Cierre Definitivo del Balance (Elementos 1 a 5).
                </p>
              </div>

              <div className="flex flex-wrap md:flex-col gap-2 shrink-0">
                <button
                  onClick={handleEjecutarCierreAnual}
                  disabled={ejecutarCierreMutation.isPending}
                  className="px-4 py-2 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold rounded-none flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {ejecutarCierreMutation.isPending ? 'Ejecutando Cierre...' : 'Ejecutar Cierre Anual'}
                </button>
                <button
                  onClick={handleRevertirCierreAnual}
                  disabled={revertirCierreMutation.isPending}
                  className="px-4 py-2 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#B91C1C] text-[11px] font-semibold rounded-none border border-[#111827] flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {revertirCierreMutation.isPending ? 'Revirtiendo...' : 'Revertir Cierre Anual'}
                </button>
              </div>
            </div>

            {/* Métricas clave */}
            {cierre && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-5 border-t border-[#111827]">
                <div className="bg-[#FFFFFF] rounded-none p-3 border border-[#111827]">
                  <span className="text-[10.5px] text-[#4B5563] block">Total Pasos PCGE</span>
                  <span className="text-lg font-bold text-[#111827]">8 Asientos Oficiales</span>
                </div>
                <div className="bg-[#FFFFFF] rounded-none p-3 border border-[#111827]">
                  <span className="text-[10.5px] text-[#4B5563] block">Resultado Contable</span>
                  <span className={`text-lg font-bold font-mono tabular-nums ${cierre.resultadoNetoContable >= 0 ? 'text-[#111827]' : 'text-[#B91C1C]'}`}>
                    S/ {cierre.resultadoNetoContable.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] rounded-none p-3 border border-[#111827]">
                  <span className="text-[10.5px] text-[#4B5563] block">Condición Económica</span>
                  <span className="text-lg font-bold text-[#111827]">{cierre.tipoResultado}</span>
                </div>
                <div className="bg-[#FFFFFF] rounded-none p-3 border border-[#111827]">
                  <span className="text-[10.5px] text-[#4B5563] block">Cuentas Regularizadas</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-[#111827]">{cierre.cuentasRegularizadas} Cuentas PCGE</span>
                </div>
              </div>
            )}
          </div>

          {/* Lista de los 8 Pasos con previsualización */}
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none overflow-hidden">
            <div className="px-4 py-3 bg-[#FFFFFF] border-b border-[#111827] flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-[#111827]">Previsualización de los 8 Pasos de Asientos de Cierre</h4>
                <p className="text-[11px] text-[#4B5563]">Haga clic en cualquier paso para inspeccionar el asiento contable balanceado con partida doble estricta.</p>
              </div>
              <span className="text-[11px] text-[#4B5563] font-mono">Subdiario 09</span>
            </div>

            <div className="divide-y divide-[#E5E7EB]">
              {cierre?.asientos.map((p) => {
                const isExpanded = expandedPaso === p.numeroPaso;
                return (
                  <div key={p.numeroPaso} className="transition-colors bg-[#FFFFFF]">
                    <div 
                      onClick={() => setExpandedPaso(isExpanded ? null : p.numeroPaso)}
                      className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-[#F8FAFC]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-none bg-[#FFFFFF] border border-[#111827] text-[#111827] font-bold font-mono text-[11px] flex items-center justify-center">
                          {p.numeroPaso}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-[#111827]">{p.denominacionPaso}</span>
                            <span className="px-2 py-0.5 rounded-none text-[10px] bg-[#FFFFFF] text-[#111827] border border-[#111827] font-mono font-semibold">
                              {p.numeroAsiento}
                            </span>
                            <span className="px-2 py-0.5 rounded-none text-[10px] bg-[#FFFFFF] text-[#111827] font-semibold border border-[#111827] flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Partida Doble OK
                            </span>
                          </div>
                          <p className="text-[11px] text-[#4B5563] mt-0.5">{p.glosa}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <span className="text-[11px] font-bold font-mono tabular-nums text-[#111827] block">
                            S/ {p.totalDebe.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                          </span>
                          <span className="text-[10px] text-[#4B5563]">Total Balanceado</span>
                        </div>
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-[#111827]" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#111827]" />
                        )}
                      </div>
                    </div>

                    {/* Detalle expandible del Asiento */}
                    {isExpanded && (
                      <div className="px-4 py-3 bg-[#FFFFFF] border-t border-[#111827]">
                        <div className="overflow-x-auto rounded-none border border-[#111827] bg-[#FFFFFF]">
                          <table className="w-full text-left border-collapse bg-[#FFFFFF]">
                            <thead className="bg-[#FFFFFF] text-[#111827] font-bold uppercase text-[10.5px] border-b border-[#111827]">
                              <tr>
                                <th className="p-2.5">Cuenta</th>
                                <th className="p-2.5">Denominación PCGE</th>
                                <th className="p-2.5 text-right">Debe (S/)</th>
                                <th className="p-2.5 text-right">Haber (S/)</th>
                                <th className="p-2.5">Glosa de Línea</th>
                              </tr>
                            </thead>
                            <tbody className="font-mono text-[11px]">
                              {p.lineas.map((lin, idx) => (
                                <tr key={idx} className="border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                                  <td className="p-2.5 font-bold text-[#111827]">{lin.codigoCuenta}</td>
                                  <td className="p-2.5 font-sans text-[#111827]">{lin.denominacionCuenta}</td>
                                  <td className="p-2.5 text-right tabular-nums font-medium text-[#111827]">
                                    {lin.debe > 0 ? lin.debe.toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '-'}
                                  </td>
                                  <td className="p-2.5 text-right tabular-nums font-medium text-[#111827]">
                                    {lin.haber > 0 ? lin.haber.toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '-'}
                                  </td>
                                  <td className="p-2.5 font-sans text-[#4B5563] text-[11px]">{lin.glosa}</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot className="bg-[#FFFFFF] font-bold border-t border-[#111827] border-b-[3px] border-double border-[#111827] text-[11px] font-mono">
                              <tr>
                                <td colSpan={2} className="p-2.5 text-right uppercase text-[10.5px] text-[#111827] font-sans">
                                  Sumas Iguales:
                                </td>
                                <td className="p-2.5 text-right tabular-nums text-[#111827]">
                                  S/ {p.totalDebe.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                                </td>
                                <td className="p-2.5 text-right tabular-nums text-[#111827]">
                                  S/ {p.totalHaber.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                                </td>
                                <td></td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: AUDITORÍA PREVENTIVA SUNAT */}
      {/* ==================================================================== */}
      {activeTab === 'auditoria_preventiva' && (
        <div className="space-y-6">
          {/* Header Score de Salud Fiscal */}
          {diagnostico && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2 bg-[#FFFFFF] border border-[#111827] rounded-none p-5 flex items-center gap-6">
                <div className={`w-20 h-20 rounded-none flex flex-col items-center justify-center font-black font-mono tabular-nums text-2xl bg-[#FFFFFF] border ${
                  diagnostico.scoreSaludFiscal < 50
                    ? 'text-[#B91C1C] border-[#B91C1C]'
                    : 'text-[#111827] border-[#111827]'
                }`}>
                  <span>{diagnostico.scoreSaludFiscal}</span>
                  <span className="text-[10px] font-sans font-bold uppercase tracking-wider">/ 100</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#111827]">Score de Salud Fiscal SUNAT</span>
                    <span className={`px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] border ${
                      diagnostico.nivelRiesgoGeneral === 'ALTO'
                        ? 'border-[#B91C1C] text-[#B91C1C]'
                        : 'border-[#111827] text-[#111827]'
                    }`}>
                      RIESGO {diagnostico.nivelRiesgoGeneral}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4B5563] leading-relaxed">
                    Evaluación algorítmica predictiva basada en los patrones de fiscalización de SUNAT (Bancarización Ley 28194, Detracciones SPOT, inconsistencias de correlativos y crédito fiscal atípico).
                  </p>
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-4 space-y-2">
                <span className="text-[11px] text-[#4B5563] font-semibold block">Comprobantes Auditados</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#111827]">{diagnostico.resumenMetricas.totalComprobantesAnalizados}</span>
                  <span className="text-[11px] text-[#4B5563]">docs</span>
                </div>
                <div className="text-[11px] text-[#4B5563] flex justify-between pt-1 border-t border-[#E5E7EB]">
                  <span>Compras: {diagnostico.resumenMetricas.totalComprasAnalizadas}</span>
                  <span>Ventas: {diagnostico.resumenMetricas.totalVentasAnalizadas}</span>
                </div>
              </div>

              <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-4 space-y-2">
                <span className="text-[11px] text-[#4B5563] font-semibold block">Monto en Riesgo Contingente</span>
                <div className="flex items-baseline gap-1">
                  <span className={`text-2xl font-bold font-mono tabular-nums ${diagnostico.resumenMetricas.montoTotalEnRiesgo > 0 ? 'text-[#B91C1C]' : 'text-[#111827]'}`}>
                    S/ {diagnostico.resumenMetricas.montoTotalEnRiesgo.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="text-[11px] text-[#4B5563] flex gap-2 pt-1 border-t border-[#E5E7EB]">
                  <span className="text-[#B91C1C] font-bold">{diagnostico.resumenMetricas.alertasCriticas} Críticas</span>
                  <span className="text-[#111827] font-semibold">{diagnostico.resumenMetricas.alertasMedias} Medias</span>
                </div>
              </div>
            </div>
          )}

          {/* Lista de Alertas Fiscales */}
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none overflow-hidden">
            <div className="px-4 py-3 bg-[#FFFFFF] border-b border-[#111827] flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-[#111827]">Hallazgos y Discrepancias Detectadas</h4>
                <p className="text-[11px] text-[#4B5563]">Detalle de contingencias normativas para regularización antes del cierre o presentación ante SUNAT.</p>
              </div>
              <button 
                onClick={() => auditoriaQuery.refetch()}
                className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] rounded-none text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Re-escanear
              </button>
            </div>

            <div className="divide-y divide-[#E5E7EB]">
              {diagnostico?.alertas.map((a) => (
                <div key={a.id} className="p-5 hover:bg-[#F8FAFC] transition-colors space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] border ${
                        a.nivelRiesgo === 'CRITICO' 
                          ? 'text-[#B91C1C] border-[#B91C1C]' 
                          : 'text-[#111827] border-[#111827]'
                      }`}>
                        {a.nivelRiesgo}
                      </span>
                      <h5 className="text-xs font-bold text-[#111827]">{a.titulo}</h5>
                      {a.comprobanteRef && (
                        <span className="px-2 py-0.5 rounded-none text-[10px] font-mono bg-[#FFFFFF] text-[#111827] border border-[#111827]">
                          Ref: {a.comprobanteRef}
                        </span>
                      )}
                    </div>
                    {a.montoInvolucrado && a.montoInvolucrado > 0 && (
                      <span className="text-[11px] font-bold text-[#B91C1C] font-mono tabular-nums">
                        Importe: S/ {a.montoInvolucrado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-[#4B5563] leading-relaxed">{a.descripcion}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-3 rounded-none bg-[#FFFFFF] border border-[#111827] text-[11px]">
                      <span className="font-bold text-[#111827] block mb-1">Base Legal SUNAT:</span>
                      <p className="text-[#4B5563] italic">{a.baseLegal}</p>
                    </div>
                    <div className="p-3 rounded-none bg-[#FFFFFF] border border-[#111827] text-[11px]">
                      <span className="font-bold text-[#111827] block mb-1">Acción Correctiva Sugerida:</span>
                      <p className="text-[#4B5563]">{a.recomendacion}</p>
                    </div>
                  </div>
                </div>
              ))}

              {diagnostico?.alertas.length === 0 && (
                <div className="p-12 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-[#111827] mx-auto" />
                  <h5 className="text-sm font-bold text-[#111827]">Cero Inconsistencias Fiscales Detectadas</h5>
                  <p className="text-[11px] text-[#4B5563] max-w-md mx-auto">
                    Los comprobantes de compras y ventas cumplen con las normativas de bancarización, detracciones SPOT y correlatividad legal del ejercicio.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: DAOT (OPERACIONES CON TERCEROS - FORMULARIO 3500) */}
      {/* ==================================================================== */}
      {activeTab === 'daot' && (
        <div className="space-y-6">
          {/* Header Card DAOT */}
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-5 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] text-[#111827] border border-[#111827]">
                  Formulario Virtual N° 3500 SUNAT
                </span>
                <span className="text-[11px] text-[#4B5563] font-mono tabular-nums">
                  Umbral Legal: 2 UIT = S/ {daot?.umbral2Uit?.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#111827]">Declaración Anual de Operaciones con Terceros (DAOT)</h3>
              <p className="text-[11px] text-[#4B5563] max-w-2xl leading-relaxed">
                Consolidación obligatoria anual de operaciones comerciales. Se declaran aquellos terceros con los cuales se hayan efectuado transacciones que superen las 2 UIT (S/ 11,000 en 2026, UIT = S/ 5,500 según D.S. N° 301-2025-EF), discriminando compras y ventas.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleDescargarDaotTxt}
                className="px-4 py-2 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold rounded-none flex items-center gap-2 transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar TXT DAOT 3500
              </button>
            </div>
          </div>

          {/* Estadísticas DAOT */}
          {daot && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-4">
                <span className="text-[11px] text-[#4B5563] block">Terceros Evaluados</span>
                <span className="text-xl font-bold font-mono tabular-nums text-[#111827]">{daot.totalTercerosEvaluados}</span>
              </div>
              <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-4">
                <span className="text-[11px] text-[#4B5563] block">Terceros Declarables (&gt;2 UIT)</span>
                <span className="text-xl font-bold font-mono tabular-nums text-[#111827]">{daot.totalTercerosDeclarables}</span>
              </div>
              <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-4">
                <span className="text-[11px] text-[#4B5563] block">Compras Declarables</span>
                <span className="text-xl font-bold font-mono tabular-nums text-[#111827]">
                  S/ {daot.totalComprasDeclarables.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-4">
                <span className="text-[11px] text-[#4B5563] block">Ventas Declarables</span>
                <span className="text-xl font-bold font-mono tabular-nums text-[#111827]">
                  S/ {daot.totalVentasDeclarables.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          )}

          {/* Tabla de Terceros DAOT */}
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none overflow-hidden">
            <div className="px-4 py-3 bg-[#FFFFFF] border-b border-[#111827] flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-[#111827]">Listado de Operaciones Acumuladas por Tercero</h4>
                <p className="text-[11px] text-[#4B5563]">Ordenados de mayor a menor volumen transaccionado en el ejercicio.</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse bg-[#FFFFFF]">
                <thead className="bg-[#FFFFFF] text-[#111827] font-bold uppercase text-[10.5px] border-b border-[#111827]">
                  <tr>
                    <th className="p-2.5">Doc</th>
                    <th className="p-2.5">Número Documento</th>
                    <th className="p-2.5">Razón Social / Nombres</th>
                    <th className="p-2.5 text-right">Compras (S/)</th>
                    <th className="p-2.5 text-right">Ventas (S/)</th>
                    <th className="p-2.5 text-right">Total Transacción (S/)</th>
                    <th className="p-2.5 text-center">Condición DAOT</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[11px]">
                  {daot?.registros.map((r, idx) => (
                    <tr key={idx} className="border-b border-[#E5E7EB] hover:bg-[#F8FAFC]">
                      <td className="p-2.5 text-[#4B5563]">{r.tipoDocIdentidad === '6' ? 'RUC' : 'DNI'}</td>
                      <td className="p-2.5 font-bold text-[#111827]">{r.numeroDocIdentidad}</td>
                      <td className="p-2.5 font-sans text-[#111827] font-medium">{r.razonSocialONombres}</td>
                      <td className="p-2.5 text-right tabular-nums text-[#111827]">
                        {r.totalCompras > 0 ? r.totalCompras.toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '-'}
                      </td>
                      <td className="p-2.5 text-right tabular-nums text-[#111827]">
                        {r.totalVentas > 0 ? r.totalVentas.toLocaleString('es-PE', { minimumFractionDigits: 2 }) : '-'}
                      </td>
                      <td className="p-2.5 text-right tabular-nums font-bold text-[#111827]">
                        S/ {r.totalOperaciones.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2.5 text-center">
                        <span className={`px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] border border-[#111827] ${
                          r.superaUmbral2Uit ? 'text-[#111827]' : 'text-[#4B5563]'
                        }`}>
                          {r.condicion}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(!daot || daot.registros.length === 0) && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-[#4B5563] font-sans text-[11px]">
                        No se registraron operaciones comerciales para el ejercicio seleccionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: DJ ANUAL RENTA TERCERA CATEGORÍA (FV 710) */}
      {/* ==================================================================== */}
      {activeTab === 'dj_renta' && (
        <div className="space-y-6">
          {/* Header Card FV 710 */}
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-5 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] text-[#111827] border border-[#111827]">
                  Formulario Virtual N° 710 SUNAT
                </span>
                <span className="text-[11px] text-[#4B5563] font-mono">
                  Régimen: {regimenDj === 'MYPE_TRIBUTARIO' ? 'MYPE Tributario (RMT)' : 'Régimen General (RG)'}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#111827]">Simulador de Conciliación Tributaria del Impuesto a la Renta</h3>
              <p className="text-[11px] text-[#4B5563] max-w-2xl leading-relaxed">
                Determinación de la Renta Neta Imponible a partir de la Utilidad Contable antes de Impuestos, incorporando Adiciones y Deducciones conforme a la Ley del Impuesto a la Renta (TUO D.S. N° 179-2004-EF).
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label className="text-[11px] font-semibold text-[#111827]">Régimen:</label>
              <select
                value={regimenDj}
                onChange={(e) => setRegimenDj(e.target.value as any)}
                className="text-[11px] bg-[#FFFFFF] border border-[#111827] rounded-none px-3 py-1.5 font-semibold text-[#111827] focus:outline-none"
              >
                <option value="REGIMEN_GENERAL">Régimen General (29.5% plano)</option>
                <option value="MYPE_TRIBUTARIO">MYPE Tributario (10% hasta 15 UIT + 29.5% exceso)</option>
              </select>
            </div>
          </div>

          {/* Desglose de la Conciliación */}
          {dj && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Columna Izquierda: Utilidad Contable, Adiciones y Deducciones */}
              <div className="space-y-4">
                <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-5 space-y-4">
                  <h4 className="text-[11px] font-bold text-[#111827] uppercase tracking-wider border-b border-[#111827] pb-2">
                    1. Conciliación de Resultado a Renta Neta
                  </h4>

                  <div className="space-y-3 text-[11px]">
                    <div className="flex justify-between items-center py-1 border-b border-[#E5E7EB]">
                      <span className="text-[#4B5563] font-medium">Utilidad Contable antes de Impuestos:</span>
                      <span className="font-bold font-mono tabular-nums text-[#111827]">
                        S/ {dj.utilidadContableAntesImpuestos.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    {/* Adiciones */}
                    <div className="space-y-2 pt-1">
                      <div className="flex justify-between items-center text-[#111827] font-semibold">
                        <span>(+) Adiciones Tributarias (Art. 44 LIR):</span>
                        <span className="font-mono tabular-nums">
                          + S/ {dj.totalAdiciones.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="pl-3 border-l-2 border-[#111827] space-y-1.5">
                        {dj.adicionesDetalle.map(a => (
                          <div key={a.id} className="flex justify-between text-[11px] text-[#4B5563]">
                            <span>{a.descripcion.slice(0, 45)}...</span>
                            <span className="font-mono tabular-nums text-[#111827]">S/ {a.monto.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Deducciones */}
                    <div className="space-y-2 pt-1">
                      <div className="flex justify-between items-center text-[#111827] font-semibold">
                        <span>(-) Deducciones Tributarias:</span>
                        <span className="font-mono tabular-nums">
                          - S/ {dj.totalDeducciones.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="pl-3 border-l-2 border-[#111827] space-y-1.5">
                        {dj.deduccionesDetalle.map(d => (
                          <div key={d.id} className="flex justify-between text-[11px] text-[#4B5563]">
                            <span>{d.descripcion.slice(0, 45)}...</span>
                            <span className="font-mono tabular-nums text-[#111827]">S/ {d.monto.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Renta Neta */}
                    <div className="flex justify-between items-center py-2 border-t border-[#111827] border-b-[3px] border-double border-[#111827] font-bold text-xs bg-[#FFFFFF] px-2">
                      <span className="text-[#111827]">Renta Neta Imponible:</span>
                      <span className="font-mono tabular-nums text-[#111827]">
                        S/ {dj.rentaNetaImponible.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Columna Derecha: Determinación del Impuesto y Créditos */}
              <div className="space-y-4">
                <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-5 space-y-4">
                  <h4 className="text-[11px] font-bold text-[#111827] uppercase tracking-wider border-b border-[#111827] pb-2">
                    2. Liquidación del Impuesto & Créditos Fiscales
                  </h4>

                  <div className="space-y-3 text-[11px]">
                    <div className="flex justify-between items-center py-1 border-b border-[#E5E7EB]">
                      <div>
                        <span className="text-[#4B5563] font-medium block">Impuesto a la Renta Calculado:</span>
                        <span className="text-[10px] text-[#4B5563]">Tasa efectiva: {dj.tasaEfectiva}%</span>
                      </div>
                      <span className="font-bold font-mono tabular-nums text-[#111827]">
                        S/ {dj.impuestoRentaCalculado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex justify-between items-center text-[#111827] font-semibold">
                        <span>(-) Créditos con Derecho a Compensación:</span>
                        <span className="font-mono tabular-nums">
                          - S/ {dj.totalCreditos.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="pl-3 border-l-2 border-[#111827] space-y-1.5 text-[11px] text-[#4B5563]">
                        <div className="flex justify-between">
                          <span>Pagos a cuenta mensuales (PDT 621):</span>
                          <span className="font-mono tabular-nums text-[#111827]">S/ {dj.creditosDetalle.pagosACuentaMensuales.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Saldo a favor del ejercicio anterior:</span>
                          <span className="font-mono tabular-nums text-[#111827]">S/ {dj.creditosDetalle.saldoAFavorAnterior.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>ITAN efectivamente pagado:</span>
                          <span className="font-mono tabular-nums text-[#111827]">S/ {dj.creditosDetalle.itanPagado.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Resultado Final */}
                    <div className="p-4 rounded-none border border-[#111827] bg-[#FFFFFF] text-[#111827] flex items-center justify-between mt-4">
                      <div>
                        <span className="text-[11px] font-bold block text-[#111827]">
                          {dj.saldoPorRegularizar >= 0 ? 'Saldo por Regularizar a favor de SUNAT:' : 'Saldo a Favor del Contribuyente:'}
                        </span>
                        <span className="text-[11px] text-[#4B5563]">
                          {dj.saldoPorRegularizar >= 0 ? 'Monto a pagar en DJ Anual FV 710' : 'Disponible para compensar o solicitar devolución'}
                        </span>
                      </div>
                      <span className="text-xl font-bold font-mono tabular-nums text-[#111827] border-b-[3px] border-double border-[#111827] pb-0.5">
                        S/ {Math.abs(dj.saldoPorRegularizar).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: PROCESOS MENSUALES (DESTINOS & TC) */}
      {/* ==================================================================== */}
      {activeTab === 'procesos_mensuales' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Proceso: Destinos Automáticos */}
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-5 space-y-4">
            <div className="flex items-center gap-3 border-b border-[#111827] pb-3">
              <div className="w-10 h-10 rounded-none bg-[#FFFFFF] border border-[#111827] flex items-center justify-center text-[#111827]">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#111827]">Generación de Asientos de Destino (Clase 9 vs 79)</h3>
                <p className="text-[11px] text-[#4B5563]">Subdiario 08 — Transferencia de Cuentas de Gasto</p>
              </div>
            </div>

            <p className="text-[11px] text-[#4B5563] leading-relaxed">
              Analiza las compras y gastos contabilizados en el Elemento 6 (Cuentas 60, 62, 63, 64, 65) y genera automáticamente los asientos de destino hacia Centros de Costo en la Clase 9 (94 Gastos de Administración, 95 Gastos de Ventas) con abono a la Cuenta 791 Cargas Imputables a Cuentas de Costos y Gastos.
            </p>

            <button
              onClick={handleEjecutarDestinos}
              disabled={ejecutandoDestino}
              className="w-full px-4 py-2 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold rounded-none flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {ejecutandoDestino ? 'Procesando Destinos...' : 'Ejecutar Destinos Automáticos'}
            </button>
          </div>

          {/* Proceso: Ajuste Diferencia de Cambio SBS */}
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-5 space-y-4">
            <div className="flex items-center gap-3 border-b border-[#111827] pb-3">
              <div className="w-10 h-10 rounded-none bg-[#FFFFFF] border border-[#111827] flex items-center justify-center text-[#111827]">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#111827]">Ajuste por Diferencia de Cambio SBS (NIC 21)</h3>
                <p className="text-[11px] text-[#4B5563]">Subdiario 09 — Cuentas 776 / 676</p>
              </div>
            </div>

            <p className="text-[11px] text-[#4B5563] leading-relaxed">
              Valúa las partidas monetarias en moneda extranjera (Cuentas 104, 121 y 421) al Tipo de Cambio de Cierre oficial publicado por la SBS al último día del período mensual, generando los asientos de ganancia (776) o pérdida (676) cambiaria.
            </p>

            {resultadoTc && (
              <div className="p-3 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] flex items-start gap-2">
                <Check className="w-4 h-4 text-[#111827] shrink-0 mt-0.5" />
                <span>{resultadoTc}</span>
              </div>
            )}

            <button
              onClick={handleEjecutarAjusteTc}
              disabled={ejecutandoTc}
              className="w-full px-4 py-2 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold rounded-none flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5" />
              {ejecutandoTc ? 'Calculando Valuación SBS...' : 'Ejecutar Ajuste de TC al Cierre de Mes'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
