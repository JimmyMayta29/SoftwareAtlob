import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calculator,
  CheckCircle2,
  FileText,
  Printer,
  Sliders,
  Eye,
  BookOpen,
  Edit3,
  Save,
  RotateCcw,
  Plus,
  Trash2
} from 'lucide-react';
import { TrabajadorPlanilla } from '../../types';
import {
  useTrabajadores,
  usePlanillas,
  useCalcularPlanilla,
  useActualizarPlanillaLineas,
  useContabilizarPlanilla,
  useAnularPlanilla
} from '../../hooks/useTesoreriaPlanilla';
import { tesoreriaPlanillaApi } from '../../api/tesoreriaPlanillaApi';
import { useToast } from '../../context/ToastContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { SelectorCuentaContable } from '../common/SelectorCuentaContable';
import { DetallePlanillaMensual } from '../planillas/DetallePlanillaMensual';
import { NovedadesPlanillaMensual } from '../planillas/NovedadesPlanillaMensual';
import { prepararBorradorPlanilla, recalcularBorradorPlanilla } from '../planillas/borradorPlanilla';
import '../planillas/planillaMensual.css';
import { buscarCuentaPCGE } from '../../data/pcgeAccounts';
import {
  exportarBoletaPagoEstandarPdf,
  exportarLoteBoletasPagoEstandarPdf,
  BoletaPagoPdfItem
} from '../../services/reports/formato_estandar/formatoEstandarEngine';

interface PlanillaPlameViewProps {
  onPrepararExportacion?: (contexto:{empresaId:string;periodo:string;planillaId:string})=>void;
  empresaId?: string;
  periodo?: string;
  trabajadores?: TrabajadorPlanilla[];
}

interface LineaAsientoEditable {
  id: string;
  codigoCuenta: string;
  denominacionCuenta: string;
  centroCostoId?: string;
  glosa: string;
  debe: number;
  haber: number;
}

const PLANILLAS_VACIAS: any[] = [];
const redondear2 = (n: number) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export const PlanillaPlameView: React.FC<PlanillaPlameViewProps> = ({
  empresaId: propEmpresaId,
  periodo: propPeriodo,
  onPrepararExportacion
}) => {
  const { empresaActiva, periodo: ctxPeriodo } = useEmpresaPeriodo();
  const empresaId = propEmpresaId || empresaActiva?.id || '00000000-0000-0000-0000-000000000001';
  const [mesSeleccionado, setMesSeleccionado] = useState(propPeriodo || ctxPeriodo || '2026-09');
  const contextoRef=useRef('');
  contextoRef.current=empresaId+':'+mesSeleccionado;
  const novedadesEditadas=useRef(false);
  const { success, error, warning } = useToast();

  useEffect(() => {
    const nuevoMes = propPeriodo || ctxPeriodo;
    if (nuevoMes) setMesSeleccionado(nuevoMes);
  }, [propPeriodo, ctxPeriodo]);

  const { data: trabajadores = [] } = useTrabajadores(empresaId);
  const { data: planillasDelMes = PLANILLAS_VACIAS, refetch: refetchPlanillas, isLoading:cargandoPlanillas, isError:errorPlanillas } = usePlanillas(empresaId, mesSeleccionado);
  const calcularPlanillaMutation = useCalcularPlanilla(empresaId);
  const actualizarLineasMutation = useActualizarPlanillaLineas(empresaId);
  const contabilizarPlanillaMutation = useContabilizarPlanilla(empresaId);
  const anularPlanillaMutation = useAnularPlanilla(empresaId);

  const [planillaActual, setPlanillaActual] = useState<any>(null);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [lineasBorrador, setLineasBorrador] = useState<any[]>([]);
  const [modalNovedadesAbierto, setModalNovedadesAbierto] = useState(false);
  const [modalQuintaLinea, setModalQuintaLinea] = useState<any | null>(null);
  const [modalAsientoAbierto, setModalAsientoAbierto] = useState(false);
  const [modalReabrirAbierto, setModalReabrirAbierto] = useState(false);
  const [motivoReapertura, setMotivoReapertura] = useState('Ajuste de montos o cuentas contables de planilla');

  // Estado del editor del asiento contable
  const [asientoFecha, setAsientoFecha] = useState(`${mesSeleccionado}-28`);
  const [asientoSubdiario, setAsientoSubdiario] = useState('07');
  const [asientoGlosa, setAsientoGlosa] = useState(`Planilla de sueldos y aportes patronales por centro de costos - ${mesSeleccionado}`);
  const [asientoLineas, setAsientoLineas] = useState<LineaAsientoEditable[]>([]);
  const [cargandoPropuesta, setCargandoPropuesta] = useState(false);

  // Estado de novedades del mes por trabajador
  const [novedadesMap, setNovedadesMap] = useState<
    Record<
      string,
      {
        [campo:string]:number|boolean|undefined;
        diasLaborados?: number;
        diasDescanso?: number;
        diasFeriados?: number;
        pagarBeneficiosCc?: boolean;
        horasExtras25: number;
        horasExtras35: number;
        diasFaltas: number;
        minutosTardanza: number;
        bonificacionesGravadas: number;
        conceptosNoGravados: number;
        adelantosPrestamos: number;
      }
    >
  >({});

  useEffect(() => {
    setModoEdicion(false);
    setLineasBorrador([]);
    setNovedadesMap({});novedadesEditadas.current=false;
    setModalNovedadesAbierto(false);setModalQuintaLinea(null);
    setPlanillaActual(null);
  },[mesSeleccionado,empresaId]);

  useEffect(() => {
    if(modoEdicion) return;
    const recibida=planillasDelMes[0];
    if(recibida && (recibida.empresaId!==empresaId || recibida.mes!==mesSeleccionado)) return;
    if(recibida && planillaActual?.id===recibida.id && Number(planillaActual.version || 0)>Number(recibida.version || 0)) return;
    if(!novedadesEditadas.current) setNovedadesMap(Object.fromEntries((recibida?.lineas || []).map((l:any)=>[l.trabajadorId,{horasExtras25:0,horasExtras35:0,diasFaltas:0,minutosTardanza:0,bonificacionesGravadas:0,conceptosNoGravados:0,adelantosPrestamos:0,...l.detalleCalculo?.novedades}])));
    if (planillasDelMes && planillasDelMes.length > 0 && planillasDelMes[0]) {
      setPlanillaActual(planillasDelMes[0]);
    } else {
      setPlanillaActual(null);
    }
  }, [planillasDelMes, mesSeleccionado, empresaId,modoEdicion]);

  const recalcularLinea = recalcularBorradorPlanilla;

  const iniciarEdicion = () => {
    if (!planillaActual?.lineas?.length) return;
    if (planillaActual.estado === 'CONTABILIZADA' || planillaActual.estado === 'PAGADA') {
      warning('Debe anular/reabrir la planilla antes de modificar los montos.', 'Planilla contabilizada');
      return;
    }
    setLineasBorrador(planillaActual.lineas.map(prepararBorradorPlanilla));
    setModoEdicion(true);
  };

  const actualizarCampoBorrador = (lineaId: string, campo: string, valor: any) => {
    setLineasBorrador((prev) =>
      prev.map((l) => {
        if (l.id !== lineaId) return l;
        const actualizado = { ...l, [campo]: valor };
        if (campo === 'diasLaborados') {
          const d = Math.max(0, Math.min(30, Math.round(Number(valor) || 0)));
          actualizado.diasLaborados = d;
          actualizado.diasTrabajados = d;
        }
        return recalcularLinea(actualizado);
      })
    );
  };

  const handleGuardarEdicion = async () => {
    if (!planillaActual?.id || lineasBorrador.length === 0) return;
    const contexto=contextoRef.current;
    const invalida = lineasBorrador.find((l) => l.netoPagar < 0);
    if (invalida) {
      error(`El neto a pagar de ${invalida.trabajadorNombre} no puede ser negativo.`, 'Validación');
      return;
    }
    try {
      const payload = lineasBorrador.map((l) => l.regimenLaboral === 'CONSTRUCCION' ? { id: l.id, trabajadorId: l.trabajadorId, retencionQuinta: Number(l.retencionQuinta || 0), adelantosPrestamos: Number(l.adelantosPrestamos || 0), otrosDescuentos: Number(l.otrosDescuentos || 0), centroCosto: l.centroCosto } : ({
        id: l.id,
        trabajadorId: l.trabajadorId,
        diasLaborados: Number(l.diasLaborados ?? 30),
        sueldoBasico: Number(l.sueldoBasico || 0),
        asignacionFamiliar: Number(l.asignacionFamiliar || 0),
        montoHorasExtras25: Number(l.montoHorasExtras25 || 0),
        montoHorasExtras35: Number(l.montoHorasExtras35 || 0),
        bonificacionesGravadas: Number(l.bonificacionesGravadas || 0),
        otrosIngresos: Number(l.otrosIngresos || 0),
        conceptosNoGravados: Number(l.conceptosNoGravados || 0),
        descuentoFaltasTardanzas: Number(l.descuentoFaltasTardanzas || 0),
        aporteObligatorioPension: Number(l.aporteObligatorioPension || 0),
        comisionAfp: Number(l.comisionAfp || 0),
        primaSeguroAfp: Number(l.primaSeguroAfp || 0),
        retencionQuinta: Number(l.retencionQuinta || 0),
        adelantosPrestamos: Number(l.adelantosPrestamos || 0),
        otrosDescuentos: Number(l.otrosDescuentos || 0),
        aporteEssalud: Number(l.aporteEssalud || 0),
        centroCosto: String(l.centroCosto || 'ADMINISTRACION').toUpperCase()
      }));
      const actualizada = await actualizarLineasMutation.mutateAsync({
        planillaId: planillaActual.id,
        lineas: payload
      });
      if(contextoRef.current!==contexto) return;
      setPlanillaActual(actualizada);
      setModoEdicion(false);
      setLineasBorrador([]);
      success('Montos de planilla actualizados y guardados.', 'Planilla Actualizada');
    } catch (err: any) {
      if(contextoRef.current!==contexto) return;
      error('Error al guardar cambios: ' + (err?.response?.data?.error || err.message), 'Error');
    }
  };

  const obtenerNovedad = (trabId: string) => {
    return (
      novedadesMap[trabId] || {
        horasExtras25: 0,
        horasExtras35: 0,
        diasFaltas: 0,
        minutosTardanza: 0,
        bonificacionesGravadas: 0,
        conceptosNoGravados: 0,
        adelantosPrestamos: 0
      }
    );
  };

  const actualizarNovedad = (trabId: string, campo: string, valor: number | boolean | undefined) => {
    novedadesEditadas.current=true;
    setNovedadesMap((prev) => ({
      ...prev,
      [trabId]: {
        ...obtenerNovedad(trabId),
        [campo]: valor === undefined || typeof valor === 'boolean' ? valor : Math.max(0, valor)
      }
    }));
  };

  const handleCalcularPlanilla = async () => {
    const contexto=contextoRef.current;
    try {
      const listaNovedades = Object.entries(novedadesMap).map(([trabajadorId, nov]) => ({
        trabajadorId,
        ...nov
      }));
      const res = await calcularPlanillaMutation.mutateAsync({
        periodoId: `per-${mesSeleccionado}`,
        mes: mesSeleccionado,
        novedades: listaNovedades
      });
      if(contextoRef.current!==contexto) return;
      novedadesEditadas.current=false;
      setNovedadesMap(Object.fromEntries(res.lineas.map(l=>[l.trabajadorId,{horasExtras25:0,horasExtras35:0,diasFaltas:0,minutosTardanza:0,bonificacionesGravadas:0,conceptosNoGravados:0,adelantosPrestamos:0,...l.detalleCalculo?.novedades}])));
      setPlanillaActual(res);
      setModoEdicion(false);
      setModalNovedadesAbierto(false);
      success(
        `Planilla mensual ${mesSeleccionado} procesada con proyección de 5ta categoría y aportes ONP/AFP/EsSalud.`,
        'Planilla Calculada'
      );
    } catch (err: any) {
      if(contextoRef.current!==contexto) return;
      error('Error al calcular planilla: ' + (err?.response?.data?.error || err.message), 'Error');
    }
  };

  const construirPropuestaLocalFallback = (lineasSrc: any[]): LineaAsientoEditable[] => {
    const porCc = new Map<string, any[]>();
    for (const l of lineasSrc) {
      const trab = trabajadores.find((t: any) => t.id === l.trabajadorId);
      const cc = String(l.centroCosto || trab?.centroCosto || 'ADMINISTRACION').toUpperCase();
      if (!porCc.has(cc)) porCc.set(cc, []);
      porCc.get(cc)!.push(l);
    }
    const resultado: LineaAsientoEditable[] = [];
    let idx = 1;
    let totalDest = 0;
    const dests: Array<{ cc: string; cuenta: string; monto: number }> = [];
    for (const [cc, items] of porCc.entries()) {
      const rem = redondear2(items.reduce((s, x) => s + Number(x.totalRemuneracion || 0), 0));
      const ess = redondear2(items.reduce((s, x) => s + Number(x.aporteEssalud || 0), 0));
      if (rem > 0) {
        resultado.push({
          id: `prop-${idx++}`,
          codigoCuenta: '6211',
          denominacionCuenta: buscarCuentaPCGE('6211')?.nombre || 'Sueldos y salarios',
          centroCostoId: cc,
          glosa: `Remuneraciones del personal - CC: ${cc} (${mesSeleccionado})`,
          debe: rem,
          haber: 0
        });
      }
      if (ess > 0) {
        resultado.push({
          id: `prop-${idx++}`,
          codigoCuenta: '6271',
          denominacionCuenta: buscarCuentaPCGE('6271')?.nombre || 'Régimen de prestaciones de salud',
          centroCostoId: cc,
          glosa: `Aporte patronal EsSalud 9% - CC: ${cc} (${mesSeleccionado})`,
          debe: ess,
          haber: 0
        });
      }
      const sub = redondear2(rem + ess);
      totalDest = redondear2(totalDest + sub);
      const cta9 = cc.includes('VENTA') || cc.includes('COMERC') ? '951' : cc.includes('PROD') || cc.includes('OPER') || cc.includes('PLANTA') ? '921' : '941';
      dests.push({ cc, cuenta: cta9, monto: sub });
    }
    const totEss = redondear2(lineasSrc.reduce((s, x) => s + Number(x.aporteEssalud || 0), 0));
    const totOnp = redondear2(lineasSrc.filter((x) => (x.sistemaPensiones || 'ONP') === 'ONP').reduce((s, x) => s + Number(x.aporteObligatorioPension || 0), 0));
    const totAfp = redondear2(lineasSrc.filter((x) => x.sistemaPensiones === 'AFP').reduce((s, x) => s + Number(x.aporteObligatorioPension || 0) + Number(x.comisionAfp || 0) + Number(x.primaSeguroAfp || 0), 0));
    const tot5ta = redondear2(lineasSrc.reduce((s, x) => s + Number(x.retencionQuinta ?? x.retencionQuintaCategoria ?? 0), 0));
    const totOtros = redondear2(lineasSrc.reduce((s, x) => s + Number(x.otrosDescuentos || 0), 0));
    const totNeto = redondear2(lineasSrc.reduce((s, x) => s + Number(x.netoPagar || 0), 0));
    if (totEss > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: '4031', denominacionCuenta: buscarCuentaPCGE('4031')?.nombre || 'EsSalud', glosa: `EsSalud 9% por pagar - ${mesSeleccionado}`, debe: 0, haber: totEss });
    if (totOnp > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: '4032', denominacionCuenta: buscarCuentaPCGE('4032')?.nombre || 'ONP', glosa: `ONP 13% por pagar - ${mesSeleccionado}`, debe: 0, haber: totOnp });
    if (totAfp > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: '407', denominacionCuenta: buscarCuentaPCGE('407')?.nombre || 'Administradoras de fondos de pensiones', glosa: `AFP por pagar - ${mesSeleccionado}`, debe: 0, haber: totAfp });
    if (tot5ta > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: '40173', denominacionCuenta: buscarCuentaPCGE('40173')?.nombre || 'Renta de quinta categoría', glosa: `Retención 5ta categoría - ${mesSeleccionado}`, debe: 0, haber: tot5ta });
    if (totOtros > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: '1411', denominacionCuenta: buscarCuentaPCGE('1411')?.nombre || 'Préstamos al personal', glosa: `Adelantos y descuentos al personal - ${mesSeleccionado}`, debe: 0, haber: totOtros });
    if (totNeto > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: '4111', denominacionCuenta: buscarCuentaPCGE('4111')?.nombre || 'Sueldos y salarios por pagar', glosa: `Remuneraciones netas por pagar - ${mesSeleccionado}`, debe: 0, haber: totNeto });
    for (const d of dests) {
      if (d.monto > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: d.cuenta, denominacionCuenta: buscarCuentaPCGE(d.cuenta)?.nombre || 'Gastos por función', centroCostoId: d.cc, glosa: `Destino de planilla CC ${d.cc}`, debe: d.monto, haber: 0 });
    }
    if (totalDest > 0) resultado.push({ id: `prop-${idx++}`, codigoCuenta: '791', denominacionCuenta: buscarCuentaPCGE('791')?.nombre || 'Cargas imputables a cuentas de costos y gastos', glosa: `Cargas imputables - Planilla ${mesSeleccionado}`, debe: 0, haber: totalDest });
    return resultado;
  };

  const abrirEditorAsiento = async () => {
    if (!planillaActual?.id) return;
    if (modoEdicion) {
      warning('Guarde o descarte los cambios de montos en la grilla antes de abrir el editor de asiento.', 'Edición Activa');
      return;
    }
    setModalAsientoAbierto(true);
    setCargandoPropuesta(true);
    try {
      const prop = await tesoreriaPlanillaApi.obtenerPropuestaAsientoPlanilla(empresaId, planillaActual.id);
      setAsientoFecha(prop.fecha || `${mesSeleccionado}-28`);
      setAsientoSubdiario(prop.subdiario || '07');
      setAsientoGlosa(prop.glosa || `Planilla de sueldos y aportes patronales por centro de costos - ${mesSeleccionado}`);
      setAsientoLineas(
        (prop.lineas || []).map((l: any, idx: number) => ({
          id: `lin-${idx}-${Date.now()}`,
          codigoCuenta: String(l.codigoCuenta || ''),
          denominacionCuenta: l.denominacionCuenta || buscarCuentaPCGE(String(l.codigoCuenta || ''))?.nombre || '',
          centroCostoId: l.centroCostoId || '',
          glosa: l.glosa || '',
          debe: Number(l.debe || 0),
          haber: Number(l.haber || 0)
        }))
      );
    } catch (err:any) {
      setAsientoLineas([]);setModalAsientoAbierto(false);
      error(err?.response?.data?.error || err.message || 'No se pudo obtener la propuesta de asiento guardada.');
    } finally {
      setCargandoPropuesta(false);
    }
  };

  const totalesAsientoEditor = useMemo(() => {
    const totalDebe = redondear2(asientoLineas.reduce((s, l) => s + Number(l.debe || 0), 0));
    const totalHaber = redondear2(asientoLineas.reduce((s, l) => s + Number(l.haber || 0), 0));
    const diferencia = redondear2(Math.abs(totalDebe - totalHaber));
    const lineasValidas = asientoLineas.length >= 2 && asientoLineas.every(
      (l) => l.codigoCuenta.trim().length > 0 && ((l.debe > 0 && l.haber === 0) || (l.haber > 0 && l.debe === 0))
    );
    return {
      totalDebe,
      totalHaber,
      diferencia,
      cuadrado: diferencia < 0.01 && totalDebe > 0 && lineasValidas
    };
  }, [asientoLineas]);

  const handleContabilizar = async (conAsientoEditor = false) => {
    if (!planillaActual?.id) return;
    if (modoEdicion) {
      warning('Guarde o descarte los cambios de montos antes de contabilizar.', 'Edición Activa');
      return;
    }
    try {
      const payload = conAsientoEditor
        ? {
            fecha: asientoFecha,
            subdiario: asientoSubdiario,
            glosa: asientoGlosa,
            lineas: asientoLineas.map((l) => ({
              codigoCuenta: l.codigoCuenta.trim(),
              debe: redondear2(l.debe),
              haber: redondear2(l.haber),
              glosa: l.glosa.trim() || asientoGlosa,
              centroCostoId: l.centroCostoId?.trim() || undefined
            }))
          }
        : undefined;

      const res: any = await contabilizarPlanillaMutation.mutateAsync(
        payload ? { planillaId: planillaActual.id, payload } : planillaActual.id
      );
      setPlanillaActual((prev: any) => ({
        ...prev,
        estado: 'CONTABILIZADA',
        asientoId: res.asientoId,
        asientoNumero: res.asientoNumero
      }));
      setModalAsientoAbierto(false);
      success(
        `Asiento de planilla por centro de costos generado en Subdiario ${asientoSubdiario} (Voucher ${res.asientoNumero || res.asientoId}).`,
        'Asiento Contabilizado'
      );
    } catch (err: any) {
      error('Error al contabilizar planilla: ' + (err?.response?.data?.error || err.message), 'Error');
    }
  };

  const handleAnularYReabrir = async () => {
    if (!planillaActual?.id) return;
    try {
      await anularPlanillaMutation.mutateAsync({
        planillaId: planillaActual.id,
        motivo: motivoReapertura.trim() || 'Ajuste de planilla mensual'
      });
      setModalReabrirAbierto(false);
      await refetchPlanillas();
      success('Asiento extornado y planilla reabierta. Ya puede editar los montos y volver a contabilizar.', 'Planilla Reabierta');
    } catch (err: any) {
      error('Error al anular/reabrir planilla: ' + (err?.response?.data?.error || err.message), 'Error');
    }
  };

  const construirBoletaItem = (l: any): BoletaPagoPdfItem => {
    const trab = trabajadores.find((t: any) => t.id === l.trabajadorId);
    const ficha = l.detalleCalculo?.trabajador || trab;
    return {
      tipoDocumento:ficha?.tipoDocumento,
      situacionLaboral:ficha?.activo===undefined ? undefined : ficha.activo ? 'ACTIVO O SUBSIDIADO' : 'BAJA / CESADO',
      diasSubsidiados:(l.detalleCalculo?.mensual?.diasSubsidioEnfermedad || 0)+(l.detalleCalculo?.mensual?.diasSubsidioMaternidad || 0),
      diasVacaciones:l.detalleCalculo?.mensual?.diasVacaciones,
      detalleMensual:l.detalleCalculo?.mensual,
      diasSuspensionPerfecta:l.detalleCalculo?.novedades?.diasSuspensionPerfecta,
      trabajadorNombre: l.trabajadorNombre,
      trabajadorDocumento: l.trabajadorDocumento,
      cargo: ficha?.cargo || l.trabajadorCargo || 'COLABORADOR',
      regimenLaboral: ficha?.regimenLaboral || l.regimenLaboral || 'GENERAL',
      fechaIngreso: ficha?.fechaIngreso,
      cuspp: ficha?.cuspp || l.cuspp,
      sistemaPensiones: l.sistemaPensiones,
      afpAdministradora: ficha?.afpAdministradora || l.afpAdministradora,
      afpTipoComision: ficha?.afpTipoComision,
      centroCosto: l.centroCosto || trab?.centroCosto || 'ADMINISTRACION',
      bancoSueldo: trab?.bancoSueldo,
      cuentaBancoSueldo: trab?.cuentaBancoSueldo,
      diasTrabajados: l.diasTrabajados ?? l.diasLaborados ?? 30,
      diasFaltas: l.diasFaltas || 0,
      horasOrdinarias: l.horasOrdinarias ?? 0,
      horasExtras25: l.horasExtras25 || 0,
      horasExtras35: l.horasExtras35 || 0,
      sueldoBasico: l.sueldoBasico || 0,
      asignacionFamiliar: l.asignacionFamiliar || 0,
      montoHorasExtras25: l.montoHorasExtras25 || l.horasExtras || 0,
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
      otrosDescuentos: l.otrosDescuentos,
      detalleConstruccion: l.detalleCalculo?.construccion,
      netoPagar: l.netoPagar || 0
    };
  };

  const planillaEnContexto=planillaActual?.empresaId===empresaId && planillaActual?.mes===mesSeleccionado;
  const lineasPlanilla = planillaEnContexto ? (modoEdicion ? lineasBorrador : (planillaActual?.lineas || [])) : [];

  const resumenKpis = useMemo(() => {
    if (!modoEdicion && planillaActual) {
      return {
        totalIngresos: Number(planillaActual.totalIngresos || 0),
        totalDescuentos: Number(planillaActual.totalDescuentos || 0),
        totalAportesEmpleador: Number(planillaActual.totalAportesEmpleador || 0),
        totalNeto: Number(planillaActual.totalNeto || 0)
      };
    }
    return {
      totalIngresos: redondear2(lineasBorrador.reduce((s, l) => s + Number(l.totalRemuneracion || 0), 0)),
      totalDescuentos: redondear2(lineasBorrador.reduce((s, l) => s + Number(l.totalDescuentos || 0), 0)),
      totalAportesEmpleador: redondear2(lineasBorrador.reduce((s, l) => s + Number(l.aporteEssalud || 0)+Number(l.otrosAportesEmpleador || 0), 0)),
      totalNeto: redondear2(lineasBorrador.reduce((s, l) => s + Number(l.netoPagar || 0), 0))
    };
  }, [modoEdicion, planillaActual, lineasBorrador]);



  const estaContabilizada = planillaActual?.estado === 'CONTABILIZADA' || planillaActual?.estado === 'PAGADA';

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <div className="px-4 pt-3 pb-1 flex flex-wrap gap-2 text-[11px] text-[#526f8b]"><strong className="font-semibold text-[#1e577f]">{empresaActiva?.razonSocial || 'Seleccione una empresa'}</strong>{empresaActiva?.ruc&&<span>· RUC {empresaActiva.ruc}</span>}<span>· Período {mesSeleccionado}</span></div>
      <BarraHerramientasLocal
        titulo="Planilla mensual"
        derecha={
          <div className="flex items-center gap-2">
            <label className="text-[11.5px] font-medium text-[#6E6E73]">Período:</label>
            <input
              type="month"
              value={mesSeleccionado}
              onChange={(e) => setMesSeleccionado(e.target.value)}
              className="py-1.5 px-2.5 font-mono text-[11.5px] border border-black/[0.10] focus:border-black/[0.25] bg-[#FFFFFF] text-[#1D1D1F] rounded-md focus:outline-none"
            />
          </div>
        }
        acciones={[
          {
            id: 'novedades-mes',
            label: 'Jornada / Horas extras / Bonos',
            disabled: estaContabilizada,
            icono: Sliders,
            onClick: () => setModalNovedadesAbierto(true)
          },
          {
            id: 'calcular-planilla',
            label: calcularPlanillaMutation.isPending ? 'Calculando...' : 'Calcular Planilla Mensual',
            disabled: calcularPlanillaMutation.isPending || estaContabilizada,
            icono: Calculator,
            primario: !modoEdicion,
            onClick: handleCalcularPlanilla
          },
          ...(onPrepararExportacion && planillaActual && planillaEnContexto && !modoEdicion ? [{
            id:'preparar-exportacion',label:'Preparar exportación',icono:FileText,
            onClick:()=>onPrepararExportacion({empresaId,periodo:mesSeleccionado,planillaId:planillaActual.id})
          }] : []),
          ...(planillaActual && !estaContabilizada && !modoEdicion && lineasPlanilla.length > 0
            ? [
                {
                  id: 'editar-montos',
                  label: 'Editar Montos',
                  icono: Edit3,
                  onClick: iniciarEdicion
                }
              ]
            : []),
          ...(modoEdicion
            ? [
                {
                  id: 'guardar-montos',
                  label: actualizarLineasMutation.isPending ? 'Guardando...' : 'Guardar Cambios',
                  icono: Save,
                  primario: true,
                  onClick: handleGuardarEdicion
                },
                {
                  id: 'descartar-montos',
                  label: 'Descartar',
                  icono: RotateCcw,
                  onClick: () => {
                    setModoEdicion(false);
                    setLineasBorrador([]);
                  }
                }
              ]
            : []),
          ...(lineasPlanilla.length > 0 && !modoEdicion
            ? [
                {
                  id: 'ver-asiento',
                  label: estaContabilizada ? 'Ver Asiento (62/40/41)' : 'Editar / Contabilizar Asiento (62/40/41)',
                  icono: BookOpen,
                  onClick: abrirEditorAsiento
                },
                {
                  id: 'boletas-lote',
                  label: 'Imprimir Boletas PDF (Lote)',
                  icono: Printer,
                  onClick: () => {
                    exportarLoteBoletasPagoEstandarPdf({
                      empresa: {
                        ruc: empresaActiva?.ruc || '20601234567',
                        razonSocial: empresaActiva?.razonSocial || 'ATLOB CONSULTORES S.A.C.'
                      },
                      periodo: mesSeleccionado,
                      boletas: lineasPlanilla.map(construirBoletaItem)
                    });
                    success('Lote de Boletas de Pago exportado en Formato estándar Atlob.', 'Boletas PDF');
                  }
                }
              ]
            : [])
        ]}
      />

      {/* Resumen de totales de la planilla */}
      {planillaActual && planillaEnContexto && (
        <div className="px-4 py-2.5 bg-[#FFFFFF] border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-3 text-[12px]">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <span className="text-[#6E6E73] text-[11.5px]">Ingresos: </span>
              <span className="font-mono font-semibold text-[#1D1D1F] tabular-nums">
                S/ {resumenKpis.totalIngresos.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] text-[11.5px]">Descuentos: </span>
              <span className="font-mono font-semibold text-[#1D1D1F] tabular-nums">
                - S/ {resumenKpis.totalDescuentos.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] text-[11.5px]">Aportes: </span>
              <span className="font-mono font-semibold text-[#1D1D1F] tabular-nums">
                S/ {resumenKpis.totalAportesEmpleador.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] text-[11.5px]">Neto a pagar: </span>
              <span className="font-mono font-semibold text-[#1D1D1F] tabular-nums">
                S/ {resumenKpis.totalNeto.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {modoEdicion && (
              <span className="px-2 py-0.5 text-[10.5px] font-medium border border-amber-500/30 bg-amber-500/[0.09] text-amber-950 rounded-md">
                MODO EDICIÓN ACTIVO
              </span>
            )}
            <span className="px-2 py-0.5 text-[10.5px] font-medium border border-black/[0.08] bg-black/[0.03] text-[#1D1D1F] rounded-md">
              {planillaActual.estado}
            </span>
            {!estaContabilizada ? (
              <button
                type="button"
                onClick={abrirEditorAsiento}
                disabled={contabilizarPlanillaMutation.isPending || modoEdicion}
                className="py-1.5 px-3 bg-transparent hover:bg-black/[0.04] disabled:opacity-40 text-[#1D1D1F] border border-black/[0.10] text-[12px] font-normal inline-flex items-center gap-1.5 rounded-md cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
                Contabilizar Asiento (Subdiario 07)
              </button>
            ) : (
              <>
                <span className="font-mono text-[11.5px] font-medium text-emerald-800">
                  Voucher Subdiario 07 Registrado
                </span>
                <button
                  type="button"
                  onClick={() => setModalReabrirAbierto(true)}
                  className="py-1.5 px-3 border border-black/[0.10] bg-transparent hover:bg-red-500/[0.06] text-red-700 text-[12px] font-normal inline-flex items-center gap-1.5 rounded-md cursor-pointer transition-colors"
                  title="Extorna el asiento contable actual y reabre la planilla para ajustar montos o cuentas"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
                  Anular / Reabrir
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <DetallePlanillaMensual
        lineas={lineasPlanilla} bloqueada={estaContabilizada} edicion={modoEdicion}
        guardando={actualizarLineasMutation.isPending} cargando={cargandoPlanillas}
        mensajeError={errorPlanillas ? 'No se pudo cargar la planilla desde el servidor. Vuelva a intentar.' : undefined}
        onCambio={actualizarCampoBorrador} onQuinta={setModalQuintaLinea}
        onBoleta={linea => { if (!empresaActiva) return; exportarBoletaPagoEstandarPdf({empresa:{ruc:empresaActiva.ruc,razonSocial:empresaActiva.razonSocial},periodo:mesSeleccionado,boleta:construirBoletaItem(linea)}); }}
        onRevision={async (linea,revisado)=>{
          if(!planillaActual?.id) return;
          const contexto=contextoRef.current,id=planillaActual.id;
          try {
            const actualizada=await actualizarLineasMutation.mutateAsync({planillaId:id,lineas:[{id:linea.id,revisado}]});
            if(contextoRef.current===contexto) setPlanillaActual((prev:any)=>prev?.id===id?actualizada:prev);
          } catch(err:any) { if(contextoRef.current===contexto) error(err.message || 'No se pudo guardar la revisión.'); }
        }}
      />

      <VentanaModal abierto={modalNovedadesAbierto} onCerrar={()=>setModalNovedadesAbierto(false)} titulo={`Jornada e ingresos del período ${mesSeleccionado}`} ancho="xl"
        footer={<><button type="button" onClick={()=>setModalNovedadesAbierto(false)} className="px-3 py-2 text-[12px] border border-black/15 rounded-md">Cerrar</button><button type="button" disabled={calcularPlanillaMutation.isPending || estaContabilizada} onClick={handleCalcularPlanilla} className="px-3 py-2 text-[12px] bg-[#123755] text-white rounded-md disabled:opacity-40">{calcularPlanillaMutation.isPending?'Calculando…':'Calcular y guardar planilla'}</button></>}>
        <NovedadesPlanillaMensual trabajadores={trabajadores.filter((t:any)=>t.activo || planillaActual?.lineas.some((l:any)=>l.trabajadorId===t.id))}
          novedades={novedadesMap} onCambio={actualizarNovedad} guardando={calcularPlanillaMutation.isPending}/>
      </VentanaModal>

      {/* MODAL DETALLE PROYECCIÓN ANUAL DE 5TA CATEGORÍA (ART. 40° RGTO. LIR) */}
      <VentanaModal
        abierto={Boolean(modalQuintaLinea)}
        onCerrar={() => setModalQuintaLinea(null)}
        titulo="Hoja de Trabajo — Retención de Renta de 5ta Categoría con Proyección Anual (Art. 40° Rgto. LIR)"
        ancho="md"
        footer={
          <button
            type="button"
            onClick={() => setModalQuintaLinea(null)}
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        }
      >
        {modalQuintaLinea && (
          <div className="space-y-3 text-[12px]">
            <div className="p-3 bg-black/[0.025] border border-black/[0.08] rounded-md">
              <strong className="font-medium text-[#1D1D1F]">Trabajador:</strong> {modalQuintaLinea.trabajadorNombre} (DNI: {modalQuintaLinea.trabajadorDocumento})
              <span className="block text-[11px] text-[#6E6E73] mt-0.5">
                Período: {mesSeleccionado} | Escala progresiva acumulativa: 8% (hasta 5 UIT), 14% (5–20 UIT), 17% (20–35 UIT), 20% (35–45 UIT), 30% (&gt;45 UIT) tras deducir 7 UIT.
              </span>
            </div>
            {modalQuintaLinea.proyeccionQuinta ? (
              <div className="border border-black/[0.08] bg-[#FFFFFF] rounded-lg overflow-hidden">
                <table className="tabla-densa">
                  <tbody>
                    <tr>
                      <td>1. Remuneración Bruta Anual Proyectada (Inc. Gratificaciones Jul/Dic + Variables)</td>
                      <td className="text-right font-mono font-medium tabular-nums">
                        S/ {Number(modalQuintaLinea.proyeccionQuinta.remuneracionBrutaAnualProyectada || 0).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td>2. (-) Deducción Legal de 7 UIT (Inafecto Art. 46° LIR)</td>
                      <td className="text-right font-mono tabular-nums text-[#1D1D1F]">
                        - S/ {Number(modalQuintaLinea.proyeccionQuinta.deduccion7Uit || 0).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="font-medium text-[#1D1D1F]">3. Renta Neta Anual de Quinta Categoría Afecta</td>
                      <td className="text-right font-mono font-medium text-[#1D1D1F] tabular-nums">
                        S/ {Number(modalQuintaLinea.proyeccionQuinta.rentaNetaAnualQuinta || 0).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td>4. Impuesto Anual Proyectado según Escala Progresiva (8% al 30%)</td>
                      <td className="text-right font-mono font-medium tabular-nums">
                        S/ {Number(modalQuintaLinea.proyeccionQuinta.impuestoAnualProyectado || 0).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td>5. Divisor Oficial del Mes (Art. 40° Rgto. LIR)</td>
                      <td className="text-right font-mono tabular-nums">
                        ÷ {modalQuintaLinea.proyeccionQuinta.divisorMes}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="font-semibold text-[#1D1D1F]">
                        6. RETENCIÓN MENSUAL DE 5TA CATEGORÍA (CÓD. PLAME 0605)
                      </td>
                      <td className="text-right font-mono font-semibold text-[#1D1D1F] tabular-nums">
                        S/ {Number(modalQuintaLinea.retencionQuintaCategoria || 0).toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="p-3 text-center text-[#6E6E73] border border-black/[0.08] bg-[#FFFFFF] rounded-md">
                Retención del período: S/ {Number(modalQuintaLinea.retencionQuintaCategoria || 0).toFixed(2)}
              </div>
            )}
          </div>
        )}
      </VentanaModal>

      {/* MODAL EDITOR DE ASIENTO CONTABLE DE PLANILLA POR CENTRO DE COSTOS */}
      <VentanaModal
        abierto={modalAsientoAbierto}
        onCerrar={() => setModalAsientoAbierto(false)}
        titulo={`Asiento Contable de Planilla por Centro de Costos — Subdiario ${asientoSubdiario} (${mesSeleccionado})`}
        ancho="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalAsientoAbierto(false)}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer transition-colors"
            >
              Cerrar
            </button>
            {!estaContabilizada && (
              <button
                type="button"
                disabled={!totalesAsientoEditor.cuadrado || contabilizarPlanillaMutation.isPending}
                onClick={() => handleContabilizar(true)}
                className="bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-40 text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                {contabilizarPlanillaMutation.isPending ? 'Contabilizando...' : 'Contabilizar Asiento en Libro Diario'}
              </button>
            )}
          </>
        }
      >
        <div className="space-y-3 text-[12px]">
          <AvisoBanner
            variante="info"
            titulo="PCGE 2019 Modificado"
            className="rounded-md"
            accion={
              !estaContabilizada ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAsientoLineas(construirPropuestaLocalFallback(planillaActual?.lineas || []))}
                    className="py-1.5 px-2.5 border border-black/[0.10] bg-white hover:bg-black/[0.04] text-[#1D1D1F] text-[11.5px] font-normal inline-flex items-center gap-1 rounded-md cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3 text-[#6E6E73]" strokeWidth={1.6} />
                    Restablecer Automático
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAsientoLineas((prev) => [
                        ...prev,
                        {
                          id: `manual-${Date.now()}`,
                          codigoCuenta: '',
                          denominacionCuenta: '',
                          centroCostoId: '',
                          glosa: asientoGlosa,
                          debe: 0,
                          haber: 0
                        }
                      ])
                    }
                    className="py-1.5 px-2.5 border border-black/[0.10] bg-white hover:bg-black/[0.04] text-[#1D1D1F] text-[11.5px] font-normal inline-flex items-center gap-1 rounded-md cursor-pointer transition-colors"
                  >
                    <Plus className="w-3 h-3 text-[#6E6E73]" strokeWidth={1.6} />
                    Agregar Línea
                  </button>
                </div>
              ) : undefined
            }
          >
            Edite cuentas, glosas, centros de costo o montos Debe/Haber antes de registrar en Libro Diario. La partida doble debe cuadrar al céntimo.
          </AvisoBanner>

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-[#FFFFFF] p-3 border border-black/[0.08] rounded-lg">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha Contable</label>
              <input
                type="date"
                value={asientoFecha}
                disabled={estaContabilizada}
                onChange={(e) => setAsientoFecha(e.target.value)}
                className="w-full py-1.5 px-2 font-mono text-[11.5px] border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] disabled:bg-black/[0.03] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Subdiario</label>
              <input
                type="text"
                value={asientoSubdiario}
                disabled={estaContabilizada}
                onChange={(e) => setAsientoSubdiario(e.target.value)}
                className="w-full py-1.5 px-2 font-mono text-[11.5px] border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] disabled:bg-black/[0.03] rounded-md"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Glosa General del Voucher</label>
              <input
                type="text"
                value={asientoGlosa}
                disabled={estaContabilizada}
                onChange={(e) => setAsientoGlosa(e.target.value)}
                className="w-full py-1.5 px-2.5 text-[11.5px] border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] disabled:bg-black/[0.03] rounded-md"
              />
            </div>
          </div>

          {cargandoPropuesta ? (
            <div className="p-4 text-center text-[#6E6E73]">Cargando propuesta contable...</div>
          ) : (
            <div className="max-h-80 overflow-auto border border-black/[0.08] bg-[#FFFFFF] rounded-lg">
              <table className="tabla-captura text-left">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="text-left w-44">Cuenta PCGE</th>
                    <th className="text-left">Denominación</th>
                    <th className="text-left w-28">C. Costo</th>
                    <th className="text-left">Glosa de Línea</th>
                    <th className="text-right w-28">Debe (S/)</th>
                    <th className="text-right w-28">Haber (S/)</th>
                    {!estaContabilizada && <th className="text-center w-10"></th>}
                  </tr>
                </thead>
                <tbody>
                  {asientoLineas.map((lin) => (
                    <tr key={lin.id}>
                      <td>
                        {estaContabilizada ? (
                          <span className="font-mono font-medium text-[#1D1D1F]">{lin.codigoCuenta}</span>
                        ) : (
                          <SelectorCuentaContable
                            value={lin.codigoCuenta}
                            tamano="compacto"
                            mostrarDenominacion={false}
                            onChange={(codigo, denom) =>
                              setAsientoLineas((prev) =>
                                prev.map((x) =>
                                  x.id === lin.id
                                    ? {
                                        ...x,
                                        codigoCuenta: codigo,
                                        denominacionCuenta: denom || buscarCuentaPCGE(codigo)?.nombre || ''
                                      }
                                    : x
                                )
                              )
                            }
                          />
                        )}
                      </td>
                      <td className="text-[#6E6E73] truncate max-w-[180px]" title={lin.denominacionCuenta}>
                        {lin.denominacionCuenta || buscarCuentaPCGE(lin.codigoCuenta)?.nombre || '—'}
                      </td>
                      <td>
                        <input
                          type="text"
                          value={lin.centroCostoId || ''}
                          disabled={estaContabilizada}
                          onChange={(e) =>
                            setAsientoLineas((prev) =>
                              prev.map((x) => (x.id === lin.id ? { ...x, centroCostoId: e.target.value } : x))
                            )
                          }
                          placeholder="-"
                          className="w-full py-1 px-1.5 font-mono text-[11px] border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] disabled:bg-black/[0.03] rounded-md"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={lin.glosa}
                          disabled={estaContabilizada}
                          onChange={(e) =>
                            setAsientoLineas((prev) =>
                              prev.map((x) => (x.id === lin.id ? { ...x, glosa: e.target.value } : x))
                            )
                          }
                          className="w-full py-1 px-1.5 text-[11.5px] border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] disabled:bg-black/[0.03] rounded-md"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={lin.debe}
                          disabled={estaContabilizada}
                          onChange={(e) => {
                            const val = Math.max(0, parseFloat(e.target.value) || 0);
                            setAsientoLineas((prev) =>
                              prev.map((x) => (x.id === lin.id ? { ...x, debe: val, haber: val > 0 ? 0 : x.haber } : x))
                            );
                          }}
                          className="w-full py-1 px-1.5 font-mono text-[11.5px] text-right border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] disabled:bg-black/[0.03] rounded-md tabular-nums"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={lin.haber}
                          disabled={estaContabilizada}
                          onChange={(e) => {
                            const val = Math.max(0, parseFloat(e.target.value) || 0);
                            setAsientoLineas((prev) =>
                              prev.map((x) => (x.id === lin.id ? { ...x, haber: val, debe: val > 0 ? 0 : x.debe } : x))
                            );
                          }}
                          className="w-full py-1 px-1.5 font-mono text-[11.5px] text-right border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] disabled:bg-black/[0.03] rounded-md tabular-nums"
                        />
                      </td>
                      {!estaContabilizada && (
                        <td className="text-center">
                          <button
                            type="button"
                            onClick={() => setAsientoLineas((prev) => prev.filter((x) => x.id !== lin.id))}
                            className="p-1 text-red-700 hover:bg-red-500/[0.08] rounded-md cursor-pointer transition-colors"
                            title="Eliminar línea"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <AvisoBanner
            variante={totalesAsientoEditor.cuadrado ? 'exito' : 'error'}
            titulo={totalesAsientoEditor.cuadrado ? 'PARTIDA DOBLE CUADRADA' : 'ASIENTO DESCUADRADO O INCOMPLETO'}
            className="rounded-md"
          >
            <span className="inline-flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <span>TOTAL DEBE: <strong>S/ {totalesAsientoEditor.totalDebe.toFixed(2)}</strong></span>
              <span>TOTAL HABER: <strong>S/ {totalesAsientoEditor.totalHaber.toFixed(2)}</strong></span>
              <span>DIFERENCIA: <strong>S/ {totalesAsientoEditor.diferencia.toFixed(2)}</strong></span>
            </span>
          </AvisoBanner>
        </div>
      </VentanaModal>

      {/* MODAL ANULAR Y REABRIR PLANILLA CONTABILIZADA */}
      <VentanaModal
        abierto={modalReabrirAbierto}
        onCerrar={() => setModalReabrirAbierto(false)}
        titulo={`Anular Asiento y Reabrir Planilla — ${mesSeleccionado}`}
        ancho="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalReabrirAbierto(false)}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={anularPlanillaMutation.isPending}
              onClick={handleAnularYReabrir}
              className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer disabled:opacity-40 transition-colors"
            >
              {anularPlanillaMutation.isPending ? 'Procesando...' : 'Extornar Asiento y Reabrir'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-[12px]">
          <p className="text-[#1D1D1F]">
            Al reabrir una planilla contabilizada se generará un <strong className="font-medium">contra-asiento de extorno</strong> en el Libro Diario y la planilla regresará a estado editable (<strong className="font-medium">BORRADOR</strong>) para que pueda corregir los montos o volver a contabilizarla.
          </p>
          <div>
            <label className="block text-[11.5px] font-medium text-[#6E6E73] mb-1">Motivo de reapertura / ajuste:</label>
            <input
              type="text"
              value={motivoReapertura}
              onChange={(e) => setMotivoReapertura(e.target.value)}
              className="w-full py-1.5 px-2.5 border border-black/[0.10] focus:border-black/[0.25] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] rounded-md focus:outline-none"
            />
          </div>
        </div>
      </VentanaModal>
    </div>
  );
};
