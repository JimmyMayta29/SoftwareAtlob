import React, { useState, useEffect } from 'react';
import { Printer, FileText, Calculator, Eye } from 'lucide-react';
import { BoletaPagoR08 } from '../planillas/BoletaPagoR08';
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
  useEffect(()=>{setBoletaPreview(null);setPlanilla(null);setMes(ctxPeriodo || '');},[empresaId,ctxPeriodo]);


  useEffect(() => {
    if (planillas && planillas.length > 0 && planillas[0]) {
      setPlanilla(planillas[0]);
    } else setPlanilla(null);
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
    const ficha=l.detalleCalculo?.trabajador || trab;
    return {
      tipoDocumento: ficha?.tipoDocumento,
      situacionLaboral: ficha?.activo===undefined ? undefined : ficha.activo ? "ACTIVO O SUBSIDIADO" : "BAJA / CESADO",
      diasSubsidiados:(l.detalleCalculo?.mensual?.diasSubsidioEnfermedad || 0)+(l.detalleCalculo?.mensual?.diasSubsidioMaternidad || 0),
      diasVacaciones:l.detalleCalculo?.mensual?.diasVacaciones,
      detalleMensual:l.detalleCalculo?.mensual,
      otrosDescuentos:l.otrosDescuentos,
      detalleConstruccion:l.detalleCalculo?.construccion,
      diasSuspensionPerfecta:l.detalleCalculo?.novedades?.diasSuspensionPerfecta,
      trabajadorNombre: l.trabajadorNombre,
      trabajadorDocumento: l.trabajadorDocumento,
      cargo: ficha?.cargo || 'COLABORADOR',
      regimenLaboral: ficha?.regimenLaboral || 'GENERAL',
      fechaIngreso: ficha?.fechaIngreso,
      cuspp: ficha?.cuspp,
      sistemaPensiones: l.sistemaPensiones,
      afpAdministradora: ficha?.afpAdministradora,
      afpTipoComision: ficha?.afpTipoComision,
      centroCosto: trab?.centroCosto || 'ADMINISTRACION',
      bancoSueldo: trab?.bancoSueldo,
      cuentaBancoSueldo: trab?.cuentaBancoSueldo,
      diasTrabajados: l.diasTrabajados ?? l.diasLaborados ?? 0,
      diasFaltas: l.diasFaltas || 0,
      horasOrdinarias: l.horasOrdinarias ?? 0,
      horasExtras25: l.horasExtras25 || 0,
      horasExtras35: l.horasExtras35 || 0,
      sueldoBasico: l.sueldoBasico || 0,
      asignacionFamiliar: l.asignacionFamiliar || 0,
      montoHorasExtras25: l.montoHorasExtras25 || 0,
      montoHorasExtras35: l.montoHorasExtras35 || 0,
      bonificacionesGravadas: l.otrosIngresos ?? l.bonificacionesGravadas ?? 0,
      conceptosNoGravados: l.conceptosNoGravados || 0,
      totalRemuneracion: l.totalRemuneracion || 0,
      aporteObligatorioPension: l.aporteObligatorioPension || 0,
      comisionAfp: l.comisionAfp || 0,
      primaSeguroAfp: l.primaSeguroAfp || 0,
      retencionQuintaCategoria: l.retencionQuintaCategoria ?? l.retencionQuinta ?? 0,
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
        titulo="Boletas de pago"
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
        titulo="Vista previa — Boleta R08 PLAME"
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
            {boletaPreview && <button type="button" className="py-2 px-4 text-[12px] bg-[#1D1D1F] text-white rounded-md" onClick={()=>{
              if(empresaActiva) exportarBoletaPagoEstandarPdf({empresa:empresaActiva,periodo:mes,boleta:boletaPreview});
            }}>Descargar PDF</button>}
          </>
        }
      >
        {boletaPreview && empresaActiva && <BoletaPagoR08 empresa={empresaActiva} periodo={mes} boleta={boletaPreview}/>}
      </VentanaModal>
    </div>
  );
};
