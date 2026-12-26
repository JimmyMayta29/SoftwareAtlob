import { tablaSunat } from '../../../shared/catalogoSunat';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo, useEffect } from 'react';
import { 
  Landmark, 
  ArrowDownLeft, 
  ArrowUpRight, 
  Plus, 
  Search, 
  Filter, 
  CheckCircle2, 
  CreditCard,
  Building,
  DollarSign,
  Upload,
  RefreshCw,
  AlertCircle,
  FileText,
  Lock,
  XCircle,
  ArrowRightLeft,
  Receipt,
  Coins,
  FileCheck,
  RotateCcw,
  SlidersHorizontal,
  Wallet,
  Clock
} from 'lucide-react';
import { MovimientoCajaBanco } from '../../types';
import { obtenerRangoMesPeriodo } from '../../utils/periodoFecha';
import { 
  useCuentasFinancieras, 
  useRegistrarMovimientoTesoreria
} from '../../hooks/useTesoreriaPlanilla';
import { useCuentasPorCobrar, useCuentasPorPagar, useAnexosList } from '../../hooks/useOperaciones';
import { useToast } from '../../context/ToastContext';
import { SelectorEntidadModal } from '../common/SelectorEntidadModal';

interface CajaBancosViewProps {
  empresaId?: string;
  periodo?: string;
  subdiarioCodigo?: string;
  soloRegistro?: boolean;
  movimientos?: MovimientoCajaBanco[];
  onAddMovimiento?: (mov: MovimientoCajaBanco) => void;
}

export const CajaBancosView: React.FC<CajaBancosViewProps> = ({
  empresaId = '00000000-0000-0000-0000-000000000001',
  periodo = '2026-09',
  subdiarioCodigo,
  soloRegistro = false,
  movimientos = [],
  onAddMovimiento
}) => {
  const { success, error } = useToast();
  const subTabEfectivo = 'digitacion';
  const [cuentaSeleccionadaId, setCuentaSeleccionadaId] = useState<string>('');

  // Queries
  const { data: cuentas = [] } = useCuentasFinancieras(empresaId);
  const ctaActiva = cuentas.find(c => c.id === cuentaSeleccionadaId) || cuentas[0];

  const { data: cxcList = [] } = useCuentasPorCobrar(empresaId);
  const { data: cxpList = [] } = useCuentasPorPagar(empresaId);
  const { data: anexos = [] } = useAnexosList(empresaId);

  // Mutations
  const regMovMutation = useRegistrarMovimientoTesoreria(empresaId);

  // Guarda B3 segura sobre periodo para fecha de corte contable
  const fechaCortePeriodo = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) ? obtenerRangoMesPeriodo(periodo).fechaFin : '';

  // Form Movimiento State
  const [formFecha, setFormFecha] = useState<string>(fechaCortePeriodo || new Date().toISOString().split('T')[0]);
  const [formMonto, setFormMonto] = useState<number>(0);
  const [formGlosa, setFormGlosa] = useState<string>('');
  const [medioManual, setMedioManual] = useState('');
  const [formOperacion, setFormOperacion] = useState<string>('');
  const [formAnexoId, setFormAnexoId] = useState<string>('');
  const [docSeleccionadoId, setDocSeleccionadoId] = useState<string>('');
  const [montoAplicar, setMontoAplicar] = useState<number>(0);

  // Contexto y Estado para Digitación Rápida de Tesorería por Subdiario
  const codigoSubdiarioActivo = subdiarioCodigo || (ctaActiva?.tipo === 'CAJA' ? '03' : '04');
  const [formModo, setFormModo] = useState<string>(
    codigoSubdiarioActivo === '03'
      ? 'COBRANZA_FACTURA'
      : (codigoSubdiarioActivo === '05' ? 'DEPOSITO_DETRACCION' : 'PAGO_PROVEEDOR')
  );
  const medioPago = medioManual || (['COBRO_EFECTIVO','PAGO_CAJA_CHICA'].includes(formModo) ? '008'
    : formModo === 'COBRO_CHEQUE' ? '007' : formModo === 'DEPOSITO_CHEQUE' ? '001' : '003');
  React.useEffect(() => setMedioManual(''), [formModo, ctaActiva?.id]);
  const [formMoneda, setFormMoneda] = useState<'PEN' | 'USD'>(ctaActiva?.moneda || 'PEN');
  const [formTipoCambio, setFormTipoCambio] = useState<number>(3.75);
  const [formTieneRetencion, setFormTieneRetencion] = useState<boolean>(false);
  const [formPctRetencion, setFormPctRetencion] = useState<number>(3.0);
  const [formMontoRetencion, setFormMontoRetencion] = useState<number>(0);
  const [formTipoDiferencia, setFormTipoDiferencia] = useState<'GANANCIA' | 'PERDIDA' | 'NINGUNA'>('NINGUNA');
  const [formDiferenciaCambio, setFormDiferenciaCambio] = useState<number>(0);
  const [formTipoTributo, setFormTipoTributo] = useState<'IGV' | 'RENTA' | 'ESSALUD' | 'ONP'>('IGV');
  const [formCuentaDestinoId, setFormCuentaDestinoId] = useState<string>('');

  useEffect(() => {
    if (ctaActiva?.moneda) {
      setFormMoneda(ctaActiva.moneda);
    }
  }, [ctaActiva?.id]);

  useEffect(() => {
    if (subdiarioCodigo === '03') setFormModo('COBRANZA_FACTURA');
    else if (subdiarioCodigo === '04') setFormModo('PAGO_PROVEEDOR');
    else if (subdiarioCodigo === '05') setFormModo('DEPOSITO_DETRACCION');
  }, [subdiarioCodigo]);

  // Previsualización contable en tiempo real para Tesorería
  const previsualizacion = useMemo(() => {
    const lineas: Array<{
      linea: number;
      codigoCuenta: string;
      denominacionCuenta: string;
      debe: number;
      haber: number;
    }> = [];
    let num = 1;
    const monto = Number(formMonto || 0);

    if (monto <= 0) {
      return {
        lineas: [],
        totalDebe: 0,
        totalHaber: 0,
        cuadrado: false,
        diferencia: 0
      };
    }

    if (formModo === 'COBRANZA_FACTURA' || formModo === 'COBRO_EFECTIVO' || formModo === 'COBRO_CHEQUE' || formModo === 'ANTICIPO_CLIENTE' || formModo === 'COBRO_USD') {
      const ctaFin = formModo === 'COBRO_EFECTIVO'
        ? '1011'
        : (formModo === 'COBRO_CHEQUE'
          ? '1031'
          : (formMoneda === 'USD' ? '10412' : '10411'));
      const nomFin = formModo === 'COBRO_EFECTIVO'
        ? 'Caja central - Efectivo'
        : (formModo === 'COBRO_CHEQUE'
          ? 'Efectivo en tránsito - Cheques en cartera'
          : (formMoneda === 'USD'
            ? 'Cuentas corrientes operativas - Moneda extranjera'
            : 'Cuentas corrientes operativas - Moneda nacional'));

      const ctaCobrar = formModo === 'ANTICIPO_CLIENTE' ? '1221' : '1212';
      const nomCobrar = formModo === 'ANTICIPO_CLIENTE'
        ? 'Anticipos de clientes'
        : 'Facturas por cobrar - Emitidas en cartera';

      if (formTipoDiferencia === 'GANANCIA' && formDiferenciaCambio > 0) {
        const montoOrig = Number((monto - formDiferenciaCambio).toFixed(2));
        lineas.push({ linea: num++, codigoCuenta: ctaFin, denominacionCuenta: nomFin, debe: monto, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: ctaCobrar, denominacionCuenta: nomCobrar, debe: 0, haber: montoOrig });
        lineas.push({ linea: num++, codigoCuenta: '776', denominacionCuenta: 'Ganancia por diferencia de cambio', debe: 0, haber: formDiferenciaCambio });
      } else if (formTipoDiferencia === 'PERDIDA' && formDiferenciaCambio > 0) {
        const montoOrig = Number((monto + formDiferenciaCambio).toFixed(2));
        lineas.push({ linea: num++, codigoCuenta: ctaFin, denominacionCuenta: nomFin, debe: monto, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: '676', denominacionCuenta: 'Pérdida por diferencia de cambio', debe: formDiferenciaCambio, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: ctaCobrar, denominacionCuenta: nomCobrar, debe: 0, haber: montoOrig });
      } else {
        lineas.push({ linea: num++, codigoCuenta: ctaFin, denominacionCuenta: nomFin, debe: monto, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: ctaCobrar, denominacionCuenta: nomCobrar, debe: 0, haber: monto });
      }
    } else if (formModo === 'DEPOSITO_CHEQUE') {
      lineas.push({ linea: num++, codigoCuenta: '10411', denominacionCuenta: 'Cuentas corrientes operativas - Moneda nacional', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '1031', denominacionCuenta: 'Efectivo en tránsito - Cheques en cartera', debe: 0, haber: monto });
    } else if (formModo === 'APERTURA_CAJA_CHICA') {
      lineas.push({ linea: num++, codigoCuenta: '1021', denominacionCuenta: 'Fondos fijos - Caja chica moneda nacional', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '10411', denominacionCuenta: 'Cuentas corrientes operativas - Moneda nacional', debe: 0, haber: monto });
    } else if (formModo === 'PAGO_PROVEEDOR' || formModo === 'PAGO_RETENCION_CRE' || formModo === 'PAGO_CAJA_CHICA' || formModo === 'PAGO_USD') {
      const ctaPasivo = '4212';
      const ctaFin = formModo === 'PAGO_CAJA_CHICA'
        ? '1021'
        : (formMoneda === 'USD' ? '10412' : '10411');
      const nomFin = formModo === 'PAGO_CAJA_CHICA'
        ? 'Fondos fijos - Caja chica'
        : (formMoneda === 'USD'
          ? 'Cuentas corrientes operativas - Moneda extranjera'
          : 'Cuentas corrientes operativas - Moneda nacional');

      if ((formModo === 'PAGO_RETENCION_CRE' || formTieneRetencion) && formMontoRetencion > 0) {
        const neto = Number((monto - formMontoRetencion).toFixed(2));
        lineas.push({ linea: num++, codigoCuenta: ctaPasivo, denominacionCuenta: 'Facturas por pagar - Emitidas (Total)', debe: monto, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: '40114', denominacionCuenta: 'IGV - Régimen de retenciones por pagar (3%)', debe: 0, haber: formMontoRetencion });
        lineas.push({ linea: num++, codigoCuenta: ctaFin, denominacionCuenta: nomFin, debe: 0, haber: neto });
      } else if (formTipoDiferencia === 'PERDIDA' && formDiferenciaCambio > 0) {
        const montoOrig = Number((monto - formDiferenciaCambio).toFixed(2));
        lineas.push({ linea: num++, codigoCuenta: ctaPasivo, denominacionCuenta: 'Facturas por pagar - Emitidas', debe: montoOrig, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: '676', denominacionCuenta: 'Pérdida por diferencia de cambio', debe: formDiferenciaCambio, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: ctaFin, denominacionCuenta: nomFin, debe: 0, haber: monto });
      } else if (formTipoDiferencia === 'GANANCIA' && formDiferenciaCambio > 0) {
        const montoOrig = Number((monto + formDiferenciaCambio).toFixed(2));
        lineas.push({ linea: num++, codigoCuenta: ctaPasivo, denominacionCuenta: 'Facturas por pagar - Emitidas', debe: montoOrig, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: '776', denominacionCuenta: 'Ganancia por diferencia de cambio', debe: 0, haber: formDiferenciaCambio });
        lineas.push({ linea: num++, codigoCuenta: ctaFin, denominacionCuenta: nomFin, debe: 0, haber: monto });
      } else {
        lineas.push({ linea: num++, codigoCuenta: ctaPasivo, denominacionCuenta: 'Facturas por pagar - Emitidas', debe: monto, haber: 0 });
        lineas.push({ linea: num++, codigoCuenta: ctaFin, denominacionCuenta: nomFin, debe: 0, haber: monto });
      }
    } else if (formModo === 'PAGO_TRIBUTOS_1662') {
      const ctaTrib = formTipoTributo === 'RENTA' ? '40171' : (formTipoTributo === 'ESSALUD' ? '4031' : (formTipoTributo === 'ONP' ? '4032' : '40111'));
      const nomTrib = formTipoTributo === 'RENTA' ? 'Impuesto a la renta - 3ra categoría' : (formTipoTributo === 'ESSALUD' ? 'EsSalud por pagar' : (formTipoTributo === 'ONP' ? 'ONP por pagar' : 'IGV cuenta propia por pagar'));
      lineas.push({ linea: num++, codigoCuenta: ctaTrib, denominacionCuenta: nomTrib, debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '10411', denominacionCuenta: 'Cuentas corrientes operativas - Moneda nacional', debe: 0, haber: monto });
    } else if (formModo === 'TRANSFERENCIA_CUENTAS') {
      lineas.push({ linea: num++, codigoCuenta: '10412', denominacionCuenta: 'Cuenta financiera destino (USD / Banco B)', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '10411', denominacionCuenta: 'Cuenta financiera origen (PEN / Banco A)', debe: 0, haber: monto });
    } else if (formModo === 'REEMBOLSO_CAJA_CHICA') {
      lineas.push({ linea: num++, codigoCuenta: '1021', denominacionCuenta: 'Fondos fijos - Caja chica (Reposición)', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '10411', denominacionCuenta: 'Cuentas corrientes operativas - Moneda nacional', debe: 0, haber: monto });
    } else if (formModo === 'DEPOSITO_DETRACCION') {
      lineas.push({ linea: num++, codigoCuenta: '4213', denominacionCuenta: 'Detracciones por pagar Banco de la Nación', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '10411', denominacionCuenta: 'Cuentas corrientes operativas comerciales', debe: 0, haber: monto });
    } else if (formModo === 'AUTODETRACCION') {
      lineas.push({ linea: num++, codigoCuenta: '1071', denominacionCuenta: 'Fondos sujetos a restricción - Banco de la Nación', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '1212', denominacionCuenta: 'Facturas por cobrar clientes - SPOT autodetracción', debe: 0, haber: monto });
    } else if (formModo === 'PAGO_TRIBUTOS_DETRACCION') {
      lineas.push({ linea: num++, codigoCuenta: '40111', denominacionCuenta: 'IGV cuenta propia por pagar', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '1071', denominacionCuenta: 'Fondos sujetos a restricción - Banco de la Nación', debe: 0, haber: monto });
    } else if (formModo === 'LIBERACION_DETRACCION') {
      lineas.push({ linea: num++, codigoCuenta: '10411', denominacionCuenta: 'Cuentas corrientes operativas comerciales', debe: monto, haber: 0 });
      lineas.push({ linea: num++, codigoCuenta: '1071', denominacionCuenta: 'Fondos sujetos a restricción - Banco de la Nación', debe: 0, haber: monto });
    }

    const totalDebe = Number(lineas.reduce((acc, l) => acc + l.debe, 0).toFixed(2));
    const totalHaber = Number(lineas.reduce((acc, l) => acc + l.haber, 0).toFixed(2));
    const dif = Number(Math.abs(totalDebe - totalHaber).toFixed(2));

    return {
      lineas,
      totalDebe,
      totalHaber,
      cuadrado: totalDebe > 0 && dif === 0,
      diferencia: dif
    };
  }, [formModo, formMonto, formMoneda, formTipoDiferencia, formDiferenciaCambio, formTieneRetencion, formMontoRetencion, formTipoTributo, ctaActiva]);

  const handleRegistrarDigitacion = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!ctaActiva || formMonto <= 0 || !formGlosa) {
      error('Complete el importe mayor a 0 y la glosa para registrar el movimiento.', 'Campos Requeridos');
      return;
    }

    try {
      let tipoMov: any = 'INGRESO';
      let esCheque = false;
      let esDepositoCheque = false;
      let esAnticipo = false;
      let cuentaContrapartida: string | undefined = undefined;

      if (formModo === 'COBRANZA_FACTURA' || formModo === 'COBRO_USD') {
        tipoMov = 'INGRESO';
        cuentaContrapartida = '1212';
      } else if (formModo === 'COBRO_EFECTIVO') {
        tipoMov = 'INGRESO';
        cuentaContrapartida = '1212';
      } else if (formModo === 'COBRO_CHEQUE') {
        tipoMov = 'INGRESO';
        esCheque = true;
        cuentaContrapartida = '1212';
      } else if (formModo === 'DEPOSITO_CHEQUE') {
        tipoMov = 'INGRESO';
        esDepositoCheque = true;
        cuentaContrapartida = '1031';
      } else if (formModo === 'ANTICIPO_CLIENTE') {
        tipoMov = 'INGRESO';
        esAnticipo = true;
        cuentaContrapartida = '1221';
      } else if (formModo === 'APERTURA_CAJA_CHICA') {
        tipoMov = 'EGRESO';
        cuentaContrapartida = '1021';
      } else if (formModo === 'PAGO_PROVEEDOR' || formModo === 'PAGO_USD') {
        tipoMov = 'EGRESO';
        cuentaContrapartida = '4212';
      } else if (formModo === 'PAGO_RETENCION_CRE') {
        tipoMov = 'EGRESO';
        cuentaContrapartida = '4212';
      } else if (formModo === 'PAGO_CAJA_CHICA') {
        tipoMov = 'EGRESO';
        cuentaContrapartida = '4212';
      } else if (formModo === 'PAGO_TRIBUTOS_1662') {
        tipoMov = 'EGRESO';
        cuentaContrapartida = formTipoTributo === 'RENTA' ? '40171' : (formTipoTributo === 'ESSALUD' ? '4031' : (formTipoTributo === 'ONP' ? '4032' : '40111'));
      } else if (formModo === 'TRANSFERENCIA_CUENTAS') {
        tipoMov = 'TRANSFERENCIA';
      } else if (formModo === 'REEMBOLSO_CAJA_CHICA') {
        tipoMov = 'EGRESO';
        cuentaContrapartida = '1021';
      } else if (formModo === 'DEPOSITO_DETRACCION') {
        tipoMov = 'DEPOSITO_DETRACCION';
        cuentaContrapartida = '4213';
      } else if (formModo === 'AUTODETRACCION') {
        tipoMov = 'INGRESO';
        cuentaContrapartida = '1212';
      } else if (formModo === 'PAGO_TRIBUTOS_DETRACCION') {
        tipoMov = 'EGRESO';
        cuentaContrapartida = '40111';
      } else if (formModo === 'LIBERACION_DETRACCION') {
        tipoMov = 'INGRESO';
        cuentaContrapartida = '1071';
      }

      const aplicaciones = docSeleccionadoId && montoAplicar > 0
        ? [{ documentoId: docSeleccionadoId, importeAplicado: Math.min(montoAplicar, formMonto) }]
        : undefined;

      await regMovMutation.mutateAsync({
        periodoId: `per-${periodo}`,
        cuentaFinancieraId: ctaActiva.id,
        fecha: formFecha,
        tipo: tipoMov,
        subdiario: codigoSubdiarioActivo,
        medioPago,
        numeroOperacion: formOperacion || `OP-${Date.now().toString().slice(-6)}`,
        anexoId: formAnexoId || undefined,
        moneda: formMoneda,
        tipoCambio: formTipoCambio,
        importe: formMonto,
        glosa: formGlosa,
        cuentaContrapartidaCodigo: cuentaContrapartida,
        tieneRetencion: formModo === 'PAGO_RETENCION_CRE' ? true : formTieneRetencion,
        montoRetencion: formModo === 'PAGO_RETENCION_CRE' ? (formMontoRetencion || Number((formMonto * 0.03).toFixed(2))) : formMontoRetencion,
        porcentajeRetencion: formPctRetencion,
        esCheque,
        esDepositoCheque,
        esAnticipo,
        diferenciaCambio: formDiferenciaCambio,
        tipoDiferencia: formTipoDiferencia,
        aplicaciones
      });

      setFormMonto(0);
      setFormGlosa('');
      setFormOperacion(''); setMedioManual('');
      setDocSeleccionadoId('');
      setMontoAplicar(0);
      setFormDiferenciaCambio(0);
      setFormMontoRetencion(0);
      success(`Movimiento contabilizado exitosamente en Subdiario ${codigoSubdiarioActivo} con partida doble cuadrada.`, 'Asiento Generado');
    } catch (err: any) {
      error('Error al registrar movimiento: ' + (err?.response?.data?.error || err.message), 'Fallo al Guardar');
    }
  };

  // Documentos pendientes filtrados por anexo seleccionado y sentido de tesorería
  const esModoIngreso =
    codigoSubdiarioActivo === '03' ||
    formModo.startsWith('COBRO') ||
    formModo.startsWith('COBRANZA') ||
    formModo === 'AUTODETRACCION' ||
    formModo === 'LIBERACION_DETRACCION';

  const docsDisponibles = esModoIngreso
    ? cxcList.filter((d: any) => d.estado !== 'CANCELADO' && (!formAnexoId || d.clienteId === formAnexoId || d.anexoId === formAnexoId))
    : cxpList.filter((d: any) => d.estado !== 'CANCELADO' && (!formAnexoId || d.proveedorId === formAnexoId || d.anexoId === formAnexoId));

  return (
    <div className="space-y-3.5 bg-[#FFFFFF] text-[#1D1D1F] p-2 sm:p-3">
      {/* Cabecera simple de registro por subdiario (la consulta está en Reportes › Libro Caja y Bancos y la conciliación en Tesorería › Conciliación bancaria) */}
      {!soloRegistro && (
        <div className="border-b border-black/[0.08] pb-2">
          <h2 className="text-[15px] font-semibold text-[#1D1D1F] flex items-center gap-2 tracking-[-0.01em]">
            <Landmark className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
            Registro de Caja y Bancos — Subdiario {codigoSubdiarioActivo}
          </h2>

        </div>
      )}

      {/* Selector único de cuenta financiera / caja (sin duplicar dropdown debajo) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {cuentas.map(c => {
          const isSelected = ctaActiva?.id === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCuentaSeleccionadaId(c.id)}
              className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-black/[0.04] border-[#1D1D1F] text-[#1D1D1F]'
                  : 'bg-[#FFFFFF] border-black/[0.08] hover:bg-black/[0.02] hover:border-black/20 text-[#1D1D1F]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[#1D1D1F] flex items-center gap-1.5 truncate">
                  <Building className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
                  <span className="truncate">{c.banco} ({c.moneda})</span>
                </span>
                <span className="px-1.5 py-0.5 rounded bg-black/[0.04] text-[10.5px] font-mono text-[#6E6E73] shrink-0">
                  Cta {c.cuentaContableCodigo}
                </span>
              </div>
              <div className="text-[15px] font-semibold text-[#1D1D1F] mt-1.5 font-mono tabular-nums">
                {c.moneda === 'USD' ? '$' : 'S/'} {c.saldoActual.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#6E6E73] mt-0.5 truncate font-mono">
                N° {c.numero}
              </div>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 0: DIGITACIÓN RÁPIDA DE TESORERÍA (SUBDIARIOS 03, 04, 05) */}
      {subTabEfectivo === 'digitacion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Columna Izquierda: Formulario de Digitación Estructurado */}
          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-lg border border-black/[0.08] p-4 space-y-3.5">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-2.5 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
                <div className="min-w-0">
                  <h3 className="text-[13px] font-semibold text-[#1D1D1F] truncate">
                    Digitación Rápida de Tesorería — Subdiario {codigoSubdiarioActivo}
                  </h3>
                  <p className="text-[11.5px] text-[#6E6E73] truncate">
                    {ctaActiva
                      ? `Cuenta activa: ${ctaActiva.banco} (${ctaActiva.moneda}) · Cta ${ctaActiva.cuentaContableCodigo} · N° ${ctaActiva.numero}`
                      : 'Seleccione una cuenta bancaria o caja arriba'}
                  </p>
                </div>
              </div>
              <span className="text-[10.5px] font-mono font-medium px-2 py-0.5 rounded bg-black/[0.04] text-[#6E6E73] shrink-0">
                SD: {codigoSubdiarioActivo}
              </span>
            </div>

            {/* Selector de Modo Operacional y Fecha (sin duplicar el selector de cuenta bancaria) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Tipo de Operación / Modo Contable
                </label>
                <SelectorEmergente
                  value={formModo}
                  onChange={(e) => setFormModo(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] font-normal border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] focus:outline-none"
                >
                  {codigoSubdiarioActivo === '03' && (
                    <>
                      <option value="COBRANZA_FACTURA">Cobranza de facturas / boletas comerciales (10411 / 1212)</option>
                      <option value="COBRO_EFECTIVO">Cobro en efectivo a Caja Central (1011 / 1212)</option>
                      <option value="COBRO_USD">Cobro en moneda extranjera USD con tipo de cambio (10412 / 1212)</option>
                      <option value="COBRO_CHEQUE">Cobro con cheque recibido en cartera (1031 / 1212)</option>
                      <option value="DEPOSITO_CHEQUE">Depósito bancario de cheque en cartera (10411 / 1031)</option>
                      <option value="ANTICIPO_CLIENTE">Cobro de anticipo de clientes (10411 / 1221)</option>
                      <option value="APERTURA_CAJA_CHICA">Apertura de fondo fijo Caja Chica (1021 / 10411)</option>
                    </>
                  )}
                  {codigoSubdiarioActivo === '04' && (
                    <>
                      <option value="PAGO_PROVEEDOR">Pago a proveedor con transferencia (4212 / 10411)</option>
                      <option value="PAGO_RETENCION_CRE">Pago con retención electrónica CRE 3% (4212 / 40114 / 10411)</option>
                      <option value="PAGO_CAJA_CHICA">Pago de compras menores con Caja Chica (4212 / 1021)</option>
                      <option value="PAGO_USD">Pago en dólares USD con tipo de cambio (4212 / 10412)</option>
                      <option value="PAGO_TRIBUTOS_1662">Pago de tributos Guía Pago Fácil FV 1662 (40111-40171 / 10411)</option>
                      <option value="TRANSFERENCIA_CUENTAS">Transferencia entre cuentas bancarias propias (10412 / 10411)</option>
                      <option value="REEMBOLSO_CAJA_CHICA">Rendición y reposición de Caja Chica (1021 / 10411)</option>
                    </>
                  )}
                  {codigoSubdiarioActivo === '05' && (
                    <>
                      <option value="DEPOSITO_DETRACCION">Depósito de detracción SPOT al Banco de la Nación (4213 / 10411)</option>
                      <option value="AUTODETRACCION">Autodetracción abonada en cuenta BN del titular (1071 / 1212)</option>
                      <option value="PAGO_TRIBUTOS_DETRACCION">Pago de tributos con fondos de detracciones SPOT (40111 / 1071)</option>
                      <option value="LIBERACION_DETRACCION">Liberación y traslado de fondos SPOT a cuenta operativa (10411 / 1071)</option>
                    </>
                  )}
                </SelectorEmergente>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Fecha de Operación
                </label>
                <input
                  type="date"
                  value={formFecha}
                  onChange={(e) => setFormFecha(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] font-normal border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] focus:outline-none"
                />
              </div>
            </div>

            {/* Moneda, Tipo de Cambio y N° Operación */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Moneda</label>
                <SelectorEmergente
                  value={formMoneda}
                  onChange={(e) => setFormMoneda(e.target.value as any)}
                  className="w-full h-8 px-2.5 text-[12px] font-normal border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] focus:outline-none"
                >
                  <option value="PEN">Soles (PEN)</option>
                  <option value="USD">Dólares (USD)</option>
                </SelectorEmergente>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Tipo de Cambio</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={formTipoCambio}
                  onChange={(e) => setFormTipoCambio(Number(e.target.value))}
                  className="w-full h-8 px-2.5 text-[12px] font-mono text-right font-medium border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] tabular-nums focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">N° Operación / Constancia</label>
                <input
                  type="text"
                  placeholder="Ej. OP-98231 o Constancia SPOT"
                  value={formOperacion}
                  onChange={(e) => setFormOperacion(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] font-mono border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] focus:outline-none"
                />
              </div>
            </div>

            <label className="block text-[11px] font-medium text-[#6E6E73]">
              Medio de pago · Tabla 1
              <SelectorEmergente aria-label="Medio de pago" value={medioPago} onChange={e=>setMedioManual(e.target.value)}
                className="mt-1 h-8 w-full rounded-md border border-black/10 px-2.5 text-xs text-slate-900">
                {tablaSunat(1).map(o=><option key={o.codigo} value={o.codigo}>{o.codigo} · {o.descripcion}</option>)}
              </SelectorEmergente>
            </label>

            {/* Anexo (Modal Emergente con Búsqueda y Consulta RUC) y Documento Pendiente */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SelectorEntidadModal
                empresaId={empresaId}
                value={formAnexoId}
                onChange={(id) => {
                  setFormAnexoId(id);
                  setDocSeleccionadoId('');
                }}
                tipoEntidad={codigoSubdiarioActivo === '03' ? 'CLIENTE' : 'PROVEEDOR'}
                anexos={anexos}
                label={codigoSubdiarioActivo === '03' ? 'Cliente / Anexo' : 'Proveedor / Entidad Anexo'}
                placeholder="Buscar o consultar RUC..."
              />

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Documento Pendiente Relacionado
                </label>
                <SelectorEmergente
                  value={docSeleccionadoId}
                  onChange={(e) => {
                    setDocSeleccionadoId(e.target.value);
                    const d = docsDisponibles.find((x: any) => x.id === e.target.value);
                    if (d) {
                      setMontoAplicar(d.saldoPendiente || d.total);
                      setFormMonto(d.saldoPendiente || d.total);
                      setFormGlosa(`Cobro/Pago ${d.serie}-${d.numero} - ${d.razonSocial || ''}`);
                    }
                  }}
                  className="w-full h-[34px] px-2.5 text-[12px] font-normal border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] focus:outline-none"
                >
                  <option value="">-- Selección libre / Sin documento previo --</option>
                  {docsDisponibles.map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.tipoComprobante} {d.serie}-{d.numero} (Saldo: {d.moneda === 'USD' ? '$' : 'S/'} {(d.saldoPendiente || d.total).toFixed(2)})
                    </option>
                  ))}
                </SelectorEmergente>
              </div>
            </div>

            {/* Importe y Parámetros Específicos */}
            <div className="bg-[#FFFFFF] p-2.5 rounded-md border border-black/[0.10] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Importe Principal ({formMoneda})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={formMonto || ''}
                    onChange={(e) => setFormMonto(Number(e.target.value))}
                    className="w-full h-7 px-2 text-[12px] font-mono text-right font-bold border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] tabular-nums focus:outline-none"
                  />
                </div>

                {/* Tributo si es pago de impuestos */}
                {(formModo === 'PAGO_TRIBUTOS_1662' || formModo === 'PAGO_TRIBUTOS_DETRACCION') && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">Tributo a Cancelar</label>
                    <SelectorEmergente
                      value={formTipoTributo}
                      onChange={(e) => setFormTipoTributo(e.target.value as any)}
                      className="w-full h-7 px-2 text-[11px] font-medium border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]"
                    >
                      <option value="IGV">IGV Cuenta Propia (Cta 40111)</option>
                      <option value="RENTA">Impuesto a la Renta 3ra Cat (Cta 40171)</option>
                      <option value="ESSALUD">Contribución EsSalud 9% (Cta 4031)</option>
                      <option value="ONP">Sistema Nacional Pensiones ONP (Cta 4032)</option>
                    </SelectorEmergente>
                  </div>
                )}

                {/* Retención si es pago con CRE */}
                {formModo === 'PAGO_RETENCION_CRE' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">Retención CRE (3%)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={formMontoRetencion || Number((formMonto * 0.03).toFixed(2))}
                        onChange={(e) => setFormMontoRetencion(Number(e.target.value))}
                        className="w-full h-7 px-2 text-[11px] font-mono text-right font-bold border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]"
                      />
                      <span className="text-[11px] text-[#6E6E73] whitespace-nowrap tabular-nums">Neto: S/ {(formMonto - (formMontoRetencion || Number((formMonto * 0.03).toFixed(2)))).toFixed(2)}</span>
                    </div>
                  </div>
                )}

                {/* Diferencia de cambio si es USD */}
                {(formModo === 'COBRO_USD' || formModo === 'PAGO_USD') && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">Ajuste por Diferencia de Cambio</label>
                    <div className="flex items-center gap-2">
                      <SelectorEmergente
                        value={formTipoDiferencia}
                        onChange={(e) => setFormTipoDiferencia(e.target.value as any)}
                        className="h-7 px-2 text-[11px] border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]"
                      >
                        <option value="NINGUNA">Sin diferencia</option>
                        <option value="GANANCIA">Ganancia (776)</option>
                        <option value="PERDIDA">Pérdida (676)</option>
                      </SelectorEmergente>
                      {formTipoDiferencia !== 'NINGUNA' && (
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Monto dif."
                          value={formDiferenciaCambio || ''}
                          onChange={(e) => setFormDiferenciaCambio(Number(e.target.value))}
                          className="w-28 h-7 px-2 text-[11px] font-mono text-right font-bold border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Glosa */}
            <div>
              <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">Glosa Contable</label>
              <input
                type="text"
                placeholder="Descripción concisa de la operación contable"
                value={formGlosa}
                onChange={(e) => setFormGlosa(e.target.value)}
                className="w-full h-7 px-2 text-[11px] font-medium border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] focus:outline-none"
              />
            </div>
          </div>

          {/* Columna Derecha: Panel de Previsualización Contable PCGE */}
          <div className="lg:col-span-5 bg-[#FFFFFF] rounded-md border border-black/[0.10] p-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-2">
                <span className="text-[12px] font-bold text-[#1D1D1F] flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[#1D1D1F]" />
                  Previsualización de Asiento PCGE
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] uppercase">
                  Partida Doble
                </span>
              </div>

              {/* Glosa Automática */}
              <div className="bg-[#FFFFFF] p-2 rounded-md border border-black/[0.10]">
                <div className="text-[10px] font-bold text-[#6E6E73] uppercase tracking-wider">Glosa Automática</div>
                <div className="text-[11px] text-[#1D1D1F] font-medium truncate mt-0.5">
                  {formGlosa || `${formModo} - Operación ${formOperacion || 'SD' + codigoSubdiarioActivo}`}
                </div>
              </div>

              {/* Grilla de Cuentas */}
              <div className="overflow-x-auto border border-black/[0.10] rounded-md">
                <table className="tabla-densa">
                  <thead>
                    <tr>
                      <th className="text-left">Cuenta</th>
                      <th className="text-right tabular-nums">Debe</th>
                      <th className="text-right tabular-nums">Haber</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previsualizacion.lineas.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-4 text-center text-[#6E6E73] text-[11px]">
                          Ingrese el importe y seleccione la operación para ver el asiento contable.
                        </td>
                      </tr>
                    ) : (
                      previsualizacion.lineas.map((l) => (
                        <tr key={l.linea} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                          <td>
                            <span className="font-mono font-bold text-[#1D1D1F]">{l.codigoCuenta}</span>
                            <div className="text-[10.5px] text-[#6E6E73] truncate max-w-[200px]">
                              {l.denominacionCuenta}
                            </div>
                          </td>
                          <td className="text-right font-mono font-bold tabular-nums">
                            {l.debe > 0 ? l.debe.toFixed(2) : '-'}
                          </td>
                          <td className="text-right font-mono font-bold tabular-nums">
                            {l.haber > 0 ? l.haber.toFixed(2) : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {previsualizacion.lineas.length > 0 && (
                    <tfoot>
                      <tr>
                        <td className="text-[11px] uppercase">Totales</td>
                        <td className="text-right font-mono text-[11px] tabular-nums">
                          {previsualizacion.totalDebe.toFixed(2)}
                        </td>
                        <td className="text-right font-mono text-[11px] tabular-nums">
                          {previsualizacion.totalHaber.toFixed(2)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Estado de Partida Doble */}
              <div className="flex items-center justify-between p-2.5 rounded-md border bg-[#FFFFFF] border-black/[0.10]">
                <span className="text-[11px] font-bold text-[#1D1D1F]">Partida Doble:</span>
                {formMonto <= 0 || previsualizacion.lineas.length === 0 ? (
                  <span className="text-[11px] font-medium text-[#6E6E73] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#6E6E73]" />
                    Pendiente de datos (ingrese importe y contrapartida)
                  </span>
                ) : previsualizacion.cuadrado ? (
                  <span className="text-[11px] font-bold text-[#1D1D1F] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1D1D1F]" />
                    CUADRADO (Dif: S/ 0.00)
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-[#B91C1C] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C]" />
                    DESCUADRADO (Dif: S/ {Math.abs(previsualizacion.diferencia).toFixed(2)})
                  </span>
                )}
              </div>
            </div>

            {/* Acciones de Registro */}
            <div className="pt-3 border-t border-black/[0.08] flex flex-col gap-1.5 mt-3">
              <button
                type="button"
                onClick={handleRegistrarDigitacion}
                disabled={!previsualizacion.cuadrado || previsualizacion.lineas.length === 0}
                className="w-full h-7 px-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] disabled:border-[#CBD5E1] disabled:cursor-not-allowed text-[#FFFFFF] border border-[#1D1D1F] font-semibold text-[11px] rounded-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileCheck className="w-3.5 h-3.5" />
                Registrar y contabilizar
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormMonto(0);
                  setFormGlosa('');
                  setFormOperacion(''); setMedioManual('');
                  setDocSeleccionadoId('');
                }}
                className="w-full h-7 text-[11px] bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] hover:bg-black/[0.04] rounded-md text-center cursor-pointer"
              >
                Limpiar formulario
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
