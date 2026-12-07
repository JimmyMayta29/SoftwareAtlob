import React, { useState, useEffect } from 'react';
import { Printer, FileText, Calculator, Eye } from 'lucide-react';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import {
  useTrabajadores,
  usePlanillas,
  useCalcularPlanilla
} from '../../hooks/useTesoreriaPlanilla';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import {
  exportarBoletaPagoEstandarPdf,
  exportarLoteBoletasPagoEstandarPdf,
  BoletaPagoPdfItem
} from '../../services/reports/formato_estandar/formatoEstandarEngine';

export const BoletasPagoView: React.FC = () => {
  const { empresaActiva, periodo: ctxPeriodo } = useEmpresaPeriodo();
  const empresaId = empresaActiva?.id || '00000000-0000-0000-0000-000000000001';
  const [mes, setMes] = useState(ctxPeriodo || '2026-09');
  const { success, error } = useToast();

  const { data: trabajadores = [] } = useTrabajadores(empresaId);
  const { data: planillas = [] } = usePlanillas(empresaId, mes);
  const calcularMutation = useCalcularPlanilla(empresaId);

  const [planilla, setPlanilla] = useState<any | null>(null);
  const [boletaPreview, setBoletaPreview] = useState<BoletaPagoPdfItem | null>(null);

  useEffect(() => {
    if (planillas && planillas.length > 0 && planillas[0]) {
      setPlanilla(planillas[0]);
    }
  }, [planillas]);

  const handleGenerarPlanillaSiFalta = async () => {
    try {
      const p = await calcularMutation.mutateAsync({
        periodoId: `per-${mes}`,
        mes
      });
      setPlanilla(p);
      success(`Boletas de pago generadas para el período ${mes}.`, 'Boletas Listas');
    } catch (err: any) {
      error(err?.response?.data?.error || err.message || 'Error al generar boletas', 'Error');
    }
  };

  const construirBoleta = (l: any): BoletaPagoPdfItem => {
    const trab = trabajadores.find((t: any) => t.id === l.trabajadorId);
    return {
      trabajadorNombre: l.trabajadorNombre,
      trabajadorDocumento: l.trabajadorDocumento,
      cargo: trab?.cargo || 'COLABORADOR',
      regimenLaboral: trab?.regimenLaboral || 'GENERAL',
      fechaIngreso: trab?.fechaIngreso || '2024-01-01',
      cuspp: trab?.cuspp,
      sistemaPensiones: l.sistemaPensiones,
      afpAdministradora: trab?.afpAdministradora,
      afpTipoComision: trab?.afpTipoComision,
      centroCosto: trab?.centroCosto || 'ADMINISTRACION',
      bancoSueldo: trab?.bancoSueldo,
      cuentaBancoSueldo: trab?.cuentaBancoSueldo,
      diasTrabajados: l.diasTrabajados || 30,
      diasFaltas: l.diasFaltas || 0,
      horasOrdinarias: l.horasOrdinarias || 240,
      horasExtras25: l.horasExtras25 || 0,
      horasExtras35: l.horasExtras35 || 0,
      sueldoBasico: l.sueldoBasico || 0,
      asignacionFamiliar: l.asignacionFamiliar || 0,
      montoHorasExtras25: l.montoHorasExtras25 || 0,
      montoHorasExtras35: l.montoHorasExtras35 || 0,
      bonificacionesGravadas: l.bonificacionesGravadas || 0,
      conceptosNoGravados: l.conceptosNoGravados || 0,
      totalRemuneracion: l.totalRemuneracion || 0,
      aporteObligatorioPension: l.aporteObligatorioPension || 0,
      comisionAfp: l.comisionAfp || 0,
      primaSeguroAfp: l.primaSeguroAfp || 0,
      retencionQuintaCategoria: l.retencionQuintaCategoria || 0,
      descuentoFaltasTardanzas: l.descuentoFaltasTardanzas || 0,
      adelantosPrestamos: l.adelantosPrestamos || 0,
      totalDescuentos: l.totalDescuentos || 0,
      aporteEssalud: l.aporteEssalud || 0,
      netoPagar: l.netoPagar || 0
    };
  };

  const lineas = planilla?.lineas || [];

  const columnas: ColumnaTablaDensa<any>[] = [
    {
      key: 'doc',
      header: 'DNI / C.E.',
      width: '90px',
      render: (r) => <span className="font-mono font-bold text-[#111827]">{r.trabajadorDocumento}</span>
    },
    {
      key: 'nombre',
      header: 'Trabajador',
      render: (r) => <span className="font-bold text-[#111827]">{r.trabajadorNombre}</span>
    },
    {
      key: 'dias',
      header: 'Días / Horas',
      width: '95px',
      align: 'center',
      render: (r) => <span className="font-mono tabular-nums text-[11px] text-[#4B5563]">{r.diasTrabajados}d / {r.horasOrdinarias}h</span>
    },
    {
      key: 'ingresos',
      header: 'Total Ingresos S/',
      width: '120px',
      align: 'right',
      numeric: true,
      render: (r) => <span className="font-mono font-semibold tabular-nums text-[#1D1D1F]">{Number(r.totalRemuneracion || 0).toFixed(2)}</span>
    },
    {
      key: 'descuentos',
      header: 'Total Descuentos S/',
      width: '130px',
      align: 'right',
      numeric: true,
      render: (r) => <span className="font-mono tabular-nums text-[#6E6E73]">- {Number(r.totalDescuentos || 0).toFixed(2)}</span>
    },
    {
      key: 'essalud',
      header: 'EsSalud Emp. S/',
      width: '115px',
      align: 'right',
      numeric: true,
      render: (r) => <span className="font-mono tabular-nums text-[#6E6E73]">{Number(r.aporteEssalud || 0).toFixed(2)}</span>
    },
    {
      key: 'neto',
      header: 'Neto a Pagar S/',
      width: '120px',
      align: 'right',
      numeric: true,
      render: (r) => <span className="font-mono font-semibold tabular-nums text-[#1D1D1F]">{Number(r.netoPagar || 0).toFixed(2)}</span>
    },
    {
      key: 'acciones',
      header: 'Boleta de Pago',
      width: '215px',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setBoletaPreview(construirBoleta(r))}
            className="py-1.5 px-2.5 text-[11.5px] font-normal border border-black/[0.10] bg-transparent text-[#1D1D1F] hover:bg-black/[0.04] rounded-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
            <span>Vista previa</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportarBoletaPagoEstandarPdf({
                empresa: {
                  ruc: empresaActiva?.ruc || '20601234567',
                  razonSocial: empresaActiva?.razonSocial || 'ATLOB CONSULTORES S.A.C.'
                },
                periodo: mes,
                boleta: construirBoleta(r)
              });
              success(`Boleta PDF de ${r.trabajadorNombre} descargada.`, 'Boleta PDF');
            }}
            className="py-1.5 px-2.5 text-[11.5px] font-medium border border-black/[0.12] bg-transparent text-[#1D1D1F] hover:bg-black/[0.05] rounded-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
            <span>PDF</span>
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Emisión de Boletas de Pago de Remuneraciones (D.S. N° 009-2011-TR)"
        subtitulo="Generación individual y masiva en PDF con el Formato estándar Atlob"
        derecha={
          <div className="flex items-center gap-2">
            <label className="text-[11.5px] font-medium text-[#6E6E73]">Período:</label>
            <input
              type="month"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="h-8 px-2.5 font-mono text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>
        }
        acciones={[
          {
            id: 'procesar-boletas',
            label: 'Actualizar desde Planilla del Mes',
            icono: Calculator,
            onClick: handleGenerarPlanillaSiFalta
          },
          {
            id: 'imprimir-todas',
            label: 'Descargar Lote Completo PDF',
            icono: Printer,
            primario: true,
            disabled: lineas.length === 0,
            onClick: () => {
              exportarLoteBoletasPagoEstandarPdf({
                empresa: {
                  ruc: empresaActiva?.ruc || '20601234567',
                  razonSocial: empresaActiva?.razonSocial || 'ATLOB CONSULTORES S.A.C.'
                },
                periodo: mes,
                boletas: lineas.map(construirBoleta)
              });
              success('Archivo PDF con todas las boletas del período descargado.', 'Impresión Masiva');
            }
          }
        ]}
      />

      <div className="flex-1 p-3 overflow-hidden flex flex-col">
        {lineas.length === 0 ? (
          <div className="p-8 text-center border border-black/[0.08] bg-[#FFFFFF] text-[12px] text-[#6E6E73] rounded-lg">
            No hay boletas procesadas para el período <strong className="text-[#1D1D1F]">{mes}</strong>. Pulse{' '}
            <strong className="text-[#1D1D1F]">"Actualizar desde Planilla del Mes"</strong> para generar las boletas de pago de los trabajadores activos.
          </div>
        ) : (
          <TablaDensa columnas={columnas} datos={lineas} rowKey={(r) => r.id} />
        )}
      </div>

      {/* MODAL DE VISTA PREVIA DE BOLETA EN PANTALLA */}
      <VentanaModal
        abierto={Boolean(boletaPreview)}
        onCerrar={() => setBoletaPreview(null)}
        titulo="Vista Previa — Boleta de Pago (Formato estándar Atlob)"
        ancho="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBoletaPreview(null)}
              className="py-2 px-3.5 text-[12px] font-normal border border-black/[0.10] bg-transparent text-[#1D1D1F] hover:bg-black/[0.04] rounded-md transition-colors cursor-pointer"
            >
              Cerrar
            </button>
            {boletaPreview && (
              <button
                type="button"
                onClick={() => {
                  exportarBoletaPagoEstandarPdf({
                    empresa: {
                      ruc: empresaActiva?.ruc || '20601234567',
                      razonSocial: empresaActiva?.razonSocial || 'ATLOB CONSULTORES S.A.C.'
                    },
                    periodo: mes,
                    boleta: boletaPreview
                  });
                }}
                className="py-2 px-4 text-[12px] font-medium bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" strokeWidth={1.6} />
                Descargar PDF
              </button>
            )}
          </>
        }
      >
        {boletaPreview && (
          <div className="p-4 border border-black/[0.08] bg-[#FFFFFF] text-[#1D1D1F] text-[11.5px] font-mono space-y-3 rounded-lg">
            <div className="flex justify-between border-b border-black/[0.08] pb-2.5">
              <div>
                <div className="font-semibold text-[12.5px]">{empresaActiva?.razonSocial || 'ATLOB CONSULTORES S.A.C.'}</div>
                <div className="text-[#6E6E73]">R.U.C.: {empresaActiva?.ruc || '20601234567'}</div>
              </div>
              <div className="text-center">
                <div className="font-semibold text-[13px]">BOLETA DE PAGO DE REMUNERACIONES</div>
                <div className="text-[#6E6E73]">PERÍODO: {mes} — D.S. N° 009-2011-TR</div>
              </div>
              <div className="text-right text-[#6E6E73]">
                <div>Formato estándar Atlob</div>
                <div>C. COSTO: {boletaPreview.centroCosto}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 py-1 border-b border-black/[0.08] font-sans text-[12px]">
              <div><span className="text-[#6E6E73]">Trabajador:</span> <strong className="font-medium">{boletaPreview.trabajadorNombre}</strong></div>
              <div><span className="text-[#6E6E73]">Doc. Identidad:</span> <strong className="font-medium font-mono">{boletaPreview.trabajadorDocumento}</strong></div>
              <div><span className="text-[#6E6E73]">Cargo:</span> <strong className="font-medium">{boletaPreview.cargo}</strong></div>
              <div><span className="text-[#6E6E73]">Sist. Pensión:</span> <strong className="font-medium">{boletaPreview.sistemaPensiones} {boletaPreview.afpAdministradora || ''}</strong></div>
              <div><span className="text-[#6E6E73]">Días Lab.:</span> <strong className="font-medium">{boletaPreview.diasTrabajados} días ({boletaPreview.horasOrdinarias} hrs)</strong></div>
              <div><span className="text-[#6E6E73]">Régimen:</span> <strong className="font-medium">{boletaPreview.regimenLaboral}</strong></div>
            </div>

            <div className="border border-black/[0.08] rounded-lg overflow-hidden">
              <table className="w-full border-collapse text-[11.5px] bg-[#FFFFFF]">
                <thead className="bg-black/[0.02] border-b border-black/[0.08] text-[10.5px] font-medium text-[#6E6E73]">
                  <tr>
                    <th className="py-2 px-2.5 text-left">CÓD.</th>
                    <th className="py-2 px-2.5 text-left">CONCEPTO PLAME</th>
                    <th className="py-2 px-2.5 text-right tabular-nums">INGRESOS S/</th>
                    <th className="py-2 px-2.5 text-right tabular-nums">DESCUENTOS S/</th>
                    <th className="py-2 px-2.5 text-right tabular-nums">APORTES EMP. S/</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  <tr>
                    <td className="py-2 px-2.5">0121</td>
                    <td className="py-2 px-2.5">REMUNERACIÓN O JORNAL BÁSICO</td>
                    <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.sueldoBasico.toFixed(2)}</td>
                    <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    <td className="py-2 px-2.5 text-right tabular-nums"></td>
                  </tr>
                  {boletaPreview.asignacionFamiliar > 0 && (
                    <tr>
                      <td className="py-2 px-2.5">0201</td>
                      <td className="py-2 px-2.5">ASIGNACIÓN FAMILIAR (10% RMV)</td>
                      <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.asignacionFamiliar.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    </tr>
                  )}
                  {boletaPreview.aporteObligatorioPension > 0 && (
                    <tr>
                      <td className="py-2 px-2.5">{boletaPreview.sistemaPensiones === 'ONP' ? '0607' : '0608'}</td>
                      <td className="py-2 px-2.5">APORTE OBLIGATORIO SISTEMA DE PENSIONES ({boletaPreview.sistemaPensiones})</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                      <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.aporteObligatorioPension.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    </tr>
                  )}
                  {boletaPreview.comisionAfp > 0 && (
                    <tr>
                      <td className="py-2 px-2.5">0601</td>
                      <td className="py-2 px-2.5">COMISIÓN PORCENTUAL AFP</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                      <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.comisionAfp.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    </tr>
                  )}
                  {boletaPreview.primaSeguroAfp > 0 && (
                    <tr>
                      <td className="py-2 px-2.5">0606</td>
                      <td className="py-2 px-2.5">PRIMA DE SEGURO AFP</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                      <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.primaSeguroAfp.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    </tr>
                  )}
                  {boletaPreview.retencionQuintaCategoria > 0 && (
                    <tr>
                      <td className="py-2 px-2.5">0605</td>
                      <td className="py-2 px-2.5">RENTA DE QUINTA CATEGORÍA RETENCIONES</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                      <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.retencionQuintaCategoria.toFixed(2)}</td>
                      <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    </tr>
                  )}
                  <tr>
                    <td className="py-2 px-2.5">0804</td>
                    <td className="py-2 px-2.5">ESSALUD SEGURO REGULAR TRABAJADOR (9%)</td>
                    <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    <td className="py-2 px-2.5 text-right tabular-nums"></td>
                    <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.aporteEssalud.toFixed(2)}</td>
                  </tr>
                </tbody>
                <tfoot className="bg-black/[0.02] font-semibold border-t border-black/[0.10]">
                  <tr>
                    <td colSpan={2} className="py-2 px-2.5">TOTALES S/</td>
                    <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.totalRemuneracion.toFixed(2)}</td>
                    <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.totalDescuentos.toFixed(2)}</td>
                    <td className="py-2 px-2.5 text-right tabular-nums">{boletaPreview.aporteEssalud.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="px-3.5 py-2.5 bg-black/[0.03] border border-black/[0.08] rounded-lg flex justify-between font-semibold text-[12px] tabular-nums">
              <span>NETO A PAGAR AL TRABAJADOR</span>
              <span>S/ {boletaPreview.netoPagar.toFixed(2)}</span>
            </div>
          </div>
        )}
      </VentanaModal>
    </div>
  );
};
