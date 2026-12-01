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
  useMovimientosTesoreria, 
  useRegistrarMovimientoTesoreria,
  useAnularMovimientoTesoreria,
  useConciliacionBancaria,
  useImportarExtracto,
  useConciliarPartida,
  useDesconciliarPartida,
  useCerrarConciliacion
} from '../../hooks/useTesoreriaPlanilla';
import { useCuentasPorCobrar, useCuentasPorPagar, useAnexosList } from '../../hooks/useOperaciones';
import { useToast } from '../../context/ToastContext';

interface CajaBancosViewProps {
  empresaId?: string;
  periodo?: string;
  subdiarioCodigo?: string;
  movimientos?: MovimientoCajaBanco[];
  onAddMovimiento?: (mov: MovimientoCajaBanco) => void;
}

export const CajaBancosView: React.FC<CajaBancosViewProps> = ({
  empresaId = '00000000-0000-0000-0000-000000000001',
  periodo = '2026-09',
  subdiarioCodigo,
  movimientos = [],
  onAddMovimiento
}) => {
  const { success, error } = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'digitacion' | 'movimientos' | 'conciliacion'>(
    subdiarioCodigo ? 'digitacion' : 'movimientos'
  );
  const [cuentaSeleccionadaId, setCuentaSeleccionadaId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isModalExtractoOpen, setIsModalExtractoOpen] = useState(false);
  const [modalAnular, setModalAnular] = useState<{ open: boolean; id: string; motivo: string }>({
    open: false,
    id: '',
    motivo: 'Anulación de movimiento bancario por error operativo'
  });

  // Queries
  const { data: cuentas = [], isLoading: loadingCuentas } = useCuentasFinancieras(empresaId);
  const ctaActiva = cuentas.find(c => c.id === cuentaSeleccionadaId) || cuentas[0];

  const { data: movsData, isLoading: loadingMovs } = useMovimientosTesoreria(empresaId, {
    cuentaFinancieraId: ctaActiva?.id,
    tipo: filtroTipo !== 'TODOS' ? filtroTipo : undefined
  });

  const { data: cxcList = [] } = useCuentasPorCobrar(empresaId);
  const { data: cxpList = [] } = useCuentasPorPagar(empresaId);
  const { data: anexos = [] } = useAnexosList(empresaId);

  // Mutations
  const regMovMutation = useRegistrarMovimientoTesoreria(empresaId);
  const anularMovMutation = useAnularMovimientoTesoreria(empresaId);
  const importarExtractoMutation = useImportarExtracto(empresaId);
  const conciliarMutation = useConciliarPartida(empresaId);
  const desconciliarMutation = useDesconciliarPartida(empresaId);
  const cerrarConcilMutation = useCerrarConciliacion(empresaId);

  // Conciliación Query
  const { data: conciliacionData, refetch: refetchConciliacion } = useConciliacionBancaria(
    empresaId,
    ctaActiva?.id || '',
    `per-${periodo}`,
    /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) ? obtenerRangoMesPeriodo(periodo).fechaFin : ''
  );

  // Form Movimiento State
  const [formTipo, setFormTipo] = useState<'INGRESO' | 'EGRESO'>('INGRESO');
  const [formFecha, setFormFecha] = useState<string>(new Date().toISOString().split('T')[0]);
  const [formMonto, setFormMonto] = useState<number>(0);
  const [formGlosa, setFormGlosa] = useState<string>('');
  const [formOperacion, setFormOperacion] = useState<string>('');
  const [formAnexoId, setFormAnexoId] = useState<string>('');
  const [docSeleccionadoId, setDocSeleccionadoId] = useState<string>('');
  const [montoAplicar, setMontoAplicar] = useState<number>(0);

  // Form Extracto State
  const [extractoCsvTexto, setExtractoCsvTexto] = useState<string>('');
  const [nombreArchivoExtracto, setNombreArchivoExtracto] = useState<string>('extracto_banco.csv');

  // Contexto y Estado para Digitación Rápida de Tesorería por Subdiario
  const codigoSubdiarioActivo = subdiarioCodigo || (ctaActiva?.tipo === 'CAJA' ? '03' : '04');
  const [formModo, setFormModo] = useState<string>(
    codigoSubdiarioActivo === '03'
      ? 'COBRANZA_FACTURA'
      : (codigoSubdiarioActivo === '05' ? 'DEPOSITO_DETRACCION' : 'PAGO_PROVEEDOR')
  );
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
        medioPago: formModo === 'COBRO_EFECTIVO' || formModo === 'PAGO_CAJA_CHICA' ? '008' : (formModo === 'COBRO_CHEQUE' || formModo === 'DEPOSITO_CHEQUE' ? '001' : '003'),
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
      setFormOperacion('');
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
  const esModoIngreso = activeSubTab === 'digitacion'
    ? (codigoSubdiarioActivo === '03' || formModo.startsWith('COBRO') || formModo.startsWith('COBRANZA') || formModo === 'AUTODETRACCION' || formModo === 'LIBERACION_DETRACCION')
    : formTipo === 'INGRESO';

  const docsDisponibles = esModoIngreso
    ? cxcList.filter((d: any) => d.estado !== 'CANCELADO' && (!formAnexoId || d.clienteId === formAnexoId || d.anexoId === formAnexoId))
    : cxpList.filter((d: any) => d.estado !== 'CANCELADO' && (!formAnexoId || d.proveedorId === formAnexoId || d.anexoId === formAnexoId));

  const itemsMovimientos = movsData?.items || [];

  const handleCrearMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctaActiva || formMonto <= 0 || !formGlosa) return;

    try {
      const aplicaciones = docSeleccionadoId && montoAplicar > 0
        ? [{ documentoId: docSeleccionadoId, importeAplicado: Math.min(montoAplicar, formMonto) }]
        : undefined;

      await regMovMutation.mutateAsync({
        periodoId: `per-${periodo}`,
        cuentaFinancieraId: ctaActiva.id,
        fecha: formFecha,
        tipo: formTipo,
        medioPago: '003',
        numeroOperacion: formOperacion || `OP-${Date.now().toString().slice(-6)}`,
        anexoId: formAnexoId || undefined,
        importe: formMonto,
        glosa: formGlosa,
        aplicaciones
      });

      setIsModalOpen(false);
      setFormMonto(0);
      setFormGlosa('');
      setFormOperacion('');
      setDocSeleccionadoId('');
      setMontoAplicar(0);
      success('Movimiento de tesorería registrado y contabilizado con éxito.', 'Operación Exitosa');
    } catch (err: any) {
      error('Error registrando movimiento: ' + (err?.response?.data?.error || err.message), 'Fallo al Guardar');
    }
  };

  const handleSolicitarAnular = (id: string) => {
    setModalAnular({ open: true, id, motivo: 'Anulación de movimiento bancario por error operativo' });
  };

  const handleConfirmarAnular = async () => {
    if (!modalAnular.id || !modalAnular.motivo) return;
    try {
      await anularMovMutation.mutateAsync({ id: modalAnular.id, motivo: modalAnular.motivo });
      setModalAnular({ open: false, id: '', motivo: '' });
      success('Movimiento de tesorería anulado conforme a auditoría.', 'Movimiento Anulado');
    } catch (err: any) {
      error('Error anulando movimiento: ' + (err?.response?.data?.error || err.message), 'Fallo al Anular');
    }
  };

  const handleImportarExtracto = async () => {
    if (!ctaActiva) return;
    try {
      // Parsear líneas CSV de ejemplo o pegadas (Fecha, Descripción, Referencia, Monto, Saldo)
      const filas = extractoCsvTexto.trim().split('\n');
      const lineas: any[] = [];

      for (const fila of filas) {
        const partes = fila.split(',').map(s => s.trim());
        if (partes.length >= 4) {
          lineas.push({
            fecha: partes[0],
            descripcion: partes[1],
            referencia: partes[2],
            monto: parseFloat(partes[3]),
            saldo: partes[4] ? parseFloat(partes[4]) : undefined
          });
        }
      }

      if (lineas.length === 0) {
        // Cargar lote demostrativo si el campo estaba vacío
        lineas.push(
          { fecha: `${periodo}-05`, descripcion: 'TRANSF BANCARIA COBRO', referencia: 'OP-10291', monto: 3500.00, saldo: 53500.00 },
          { fecha: `${periodo}-12`, descripcion: 'PAGO PROVEEDOR SERVICIOS', referencia: 'TRANS-8891', monto: -1200.00, saldo: 52300.00 },
          { fecha: `${periodo}-18`, descripcion: 'ABONO CLIENTE MAYORISTA', referencia: 'DEP-9988', monto: 4500.00, saldo: 56800.00 },
          { fecha: `${periodo}-25`, descripcion: 'CARGO MANTENIMIENTO CTA', referencia: 'COM-001', monto: -45.00, saldo: 56755.00 }
        );
      }

      await importarExtractoMutation.mutateAsync({
        cuentaFinancieraId: ctaActiva.id,
        nombreArchivo: nombreArchivoExtracto,
        lineas
      });

      setIsModalExtractoOpen(false);
      setExtractoCsvTexto('');
      refetchConciliacion();
      success('Extracto bancario importado exitosamente.', 'Extracto Bancario');
    } catch (err: any) {
      error('Error importando extracto: ' + (err?.response?.data?.error || err.message), 'Error');
    }
  };

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#111827] p-3">
      {/* Top Header & Account Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#111827] pb-2.5">
        <div>
          <h2 className="text-[14px] font-bold text-[#111827] flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
            Tesorería, Caja y Bancos (Libro 1.1 y 1.2)
          </h2>
          <p className="text-[11px] text-[#4B5563] mt-0.5">
            Control de cuentas financieras, movimientos bancarizados, conciliación y flujo de efectivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-tabs switch */}
          <div className="bg-[#FFFFFF] p-0.5 rounded-none flex items-center gap-1 border border-[#111827]">
            <button
              type="button"
              onClick={() => setActiveSubTab('digitacion')}
              className={`h-6 px-2.5 rounded-none text-[11px] flex items-center gap-1.5 cursor-pointer ${
                activeSubTab === 'digitacion'
                  ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] font-semibold'
                  : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'
              }`}
            >
              <FileCheck className="w-3.5 h-3.5" />
              Digitación Rápida
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('movimientos')}
              className={`h-6 px-2.5 rounded-none text-[11px] cursor-pointer ${
                activeSubTab === 'movimientos'
                  ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] font-semibold'
                  : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'
              }`}
            >
              Movimientos en Libros
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('conciliacion')}
              className={`h-6 px-2.5 rounded-none text-[11px] flex items-center gap-1.5 cursor-pointer ${
                activeSubTab === 'conciliacion'
                  ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] font-semibold'
                  : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Conciliación Bancaria
            </button>
          </div>

          {activeSubTab === 'movimientos' && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="h-7 px-3 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo Movimiento
            </button>
          )}

          {activeSubTab === 'conciliacion' && (
            <button
              type="button"
              onClick={() => setIsModalExtractoOpen(true)}
              className="h-7 px-3 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar Extracto Bancario
            </button>
          )}
        </div>
      </div>

      {/* Account Cards Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {cuentas.map(c => {
          const isSelected = ctaActiva?.id === c.id;
          return (
            <div
              key={c.id}
              onClick={() => setCuentaSeleccionadaId(c.id)}
              className={`p-3 rounded-none border border-[#111827] cursor-pointer ${
                isSelected
                  ? 'bg-[#F3F4F6] text-[#111827]'
                  : 'bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[#111827]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#111827] flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-[#111827]" />
                  {c.banco} ({c.moneda})
                </span>
                <span className="px-1.5 py-0.5 rounded-none border border-[#111827] text-[10px] font-bold bg-[#FFFFFF] text-[#111827]">
                  Cta {c.cuentaContableCodigo}
                </span>
              </div>
              <div className="text-[16px] font-bold text-[#111827] mt-1.5 font-mono tabular-nums">
                {c.moneda === 'USD' ? '$' : 'S/'} {c.saldoActual.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-[#4B5563] mt-0.5 truncate font-mono">
                N° {c.numero}
              </div>
            </div>
          );
        })}
      </div>

      {/* SUB-TAB 0: DIGITACIÓN RÁPIDA DE TESORERÍA (SUBDIARIOS 03, 04, 05) */}
      {activeSubTab === 'digitacion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Columna Izquierda: Formulario de Digitación Estructurado */}
          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-none border border-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#111827] pb-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#111827]" />
                <div>
                  <h3 className="text-[12px] font-bold text-[#111827]">
                    Digitación Rápida de Tesorería — Subdiario {codigoSubdiarioActivo}
                  </h3>
                  <p className="text-[11px] text-[#4B5563]">
                    {codigoSubdiarioActivo === '03'
                      ? 'Registro de Cobranzas, Ingresos a Caja y Recuperaciones'
                      : (codigoSubdiarioActivo === '05'
                        ? 'Cuentas Corrientes Bancarias, Operaciones SPOT y Detracciones BN'
                        : 'Registro de Pagos a Proveedores, Honorarios y Salidas de Tesorería')}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-none bg-[#FFFFFF] text-[#111827] border border-[#111827]">
                SD: {codigoSubdiarioActivo}
              </span>
            </div>

            {/* Selector de Modo Operacional según Subdiario */}
            <div>
              <label className="block text-[11px] font-bold text-[#111827] mb-1">
                Tipo de Operación / Modo Contable
              </label>
              <select
                value={formModo}
                onChange={(e) => setFormModo(e.target.value)}
                className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
              >
                {codigoSubdiarioActivo === '03' && (
                  <>
                    <option value="COBRANZA_FACTURA">ESC-COB-3.01: Cobranza de Facturas / Boletas Comerciales (10411 / 1212)</option>
                    <option value="COBRO_EFECTIVO">ESC-COB-3.02: Cobro en Efectivo a Caja Central (1011 / 1212)</option>
                    <option value="COBRO_USD">ESC-COB-3.03: Cobro en Moneda Extranjera USD con Tipo de Cambio (10412 / 1212 / 776-676)</option>
                    <option value="COBRO_CHEQUE">ESC-COB-3.04: Cobro con Cheque recibido en Cartera (1031 / 1212)</option>
                    <option value="DEPOSITO_CHEQUE">ESC-COB-3.04B: Depósito Bancario de Cheque en Cartera (10411 / 1031)</option>
                    <option value="ANTICIPO_CLIENTE">ESC-COB-3.05: Cobro de Anticipo de Clientes (10411 / 1221)</option>
                    <option value="APERTURA_CAJA_CHICA">ESC-COB-3.06: Apertura y Constitución de Fondo Fijo Caja Chica (1021 / 10411)</option>
                  </>
                )}
                {codigoSubdiarioActivo === '04' && (
                  <>
                    <option value="PAGO_PROVEEDOR">ESC-PAG-4.01: Pago a Proveedor con Transferencia Cta Cte (4212 / 10411)</option>
                    <option value="PAGO_RETENCION_CRE">ESC-PAG-4.02: Pago con Retención Electrónica CRE 3% (4212 / 40114 / 10411)</option>
                    <option value="PAGO_CAJA_CHICA">ESC-PAG-4.03: Pago de Compras Menores con Caja Chica (4212 / 1021)</option>
                    <option value="PAGO_USD">ESC-PAG-4.04: Pago en Dólares USD con Tipo de Cambio (4212 / 10412 / 676-776)</option>
                    <option value="PAGO_TRIBUTOS_1662">ESC-PAG-4.05: Pago de Tributos Guía Pago Fácil FV 1662 (40111-40171 / 10411)</option>
                    <option value="TRANSFERENCIA_CUENTAS">ESC-PAG-4.06: Transferencia entre Cuentas Bancarias Propias (10412 / 10411)</option>
                    <option value="REEMBOLSO_CAJA_CHICA">ESC-PAG-4.07: Rendición y Reembolso / Reposición de Caja Chica (1021 / 10411)</option>
                  </>
                )}
                {codigoSubdiarioActivo === '05' && (
                  <>
                    <option value="DEPOSITO_DETRACCION">ESC-SPOT-5.01: Depósito de Detracción SPOT al Banco de la Nación Proveedor (4213 / 10411)</option>
                    <option value="AUTODETRACCION">ESC-SPOT-5.02: Autodetracción Abonada en Cuenta BN del Titular (1071 / 1212)</option>
                    <option value="PAGO_TRIBUTOS_DETRACCION">ESC-SPOT-5.03: Pago de Tributos con Fondos de Detracciones SPOT BN (40111 / 1071)</option>
                    <option value="LIBERACION_DETRACCION">ESC-SPOT-5.04: Liberación y Traslado de Fondos SPOT a Cta Operativa (10411 / 1071)</option>
                  </>
                )}
              </select>
            </div>

            {/* Cuenta Financiera y Fecha */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#111827] mb-1">
                  Cuenta Financiera / Fondo
                </label>
                <select
                  value={cuentaSeleccionadaId || ctaActiva?.id}
                  onChange={(e) => setCuentaSeleccionadaId(e.target.value)}
                  className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
                >
                  {cuentas.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.banco} ({c.moneda}) - Cta: {c.cuentaContableCodigo} (N° {c.numero})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#111827] mb-1">
                  Fecha de Operación
                </label>
                <input
                  type="date"
                  value={formFecha}
                  onChange={(e) => setFormFecha(e.target.value)}
                  className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
                />
              </div>
            </div>

            {/* Moneda, Tipo de Cambio y N° Operación */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#111827] mb-1">Moneda</label>
                <select
                  value={formMoneda}
                  onChange={(e) => setFormMoneda(e.target.value as any)}
                  className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
                >
                  <option value="PEN">Soles (PEN)</option>
                  <option value="USD">Dólares (USD)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#111827] mb-1">Tipo de Cambio</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={formTipoCambio}
                  onChange={(e) => setFormTipoCambio(Number(e.target.value))}
                  className="w-full h-7 px-2 text-[11px] font-mono text-right font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#111827] mb-1">N° Operación / Constancia</label>
                <input
                  type="text"
                  placeholder="Ej. OP-98231 o Constancia SPOT"
                  value={formOperacion}
                  onChange={(e) => setFormOperacion(e.target.value)}
                  className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] font-mono focus:outline-none"
                />
              </div>
            </div>

            {/* Anexo y Documento Pendiente */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#111827] mb-1">
                  {codigoSubdiarioActivo === '03' ? 'Cliente / Anexo' : 'Proveedor / Entidad Anexo'}
                </label>
                <select
                  value={formAnexoId}
                  onChange={(e) => setFormAnexoId(e.target.value)}
                  className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
                >
                  <option value="">-- Sin anexo específico / Varios --</option>
                  {anexos.map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.numeroDocumento} - {a.razonSocial}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#111827] mb-1">
                  Documento Pendiente Relacionado
                </label>
                <select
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
                  className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
                >
                  <option value="">-- Selección libre / Sin documento previo --</option>
                  {docsDisponibles.map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.tipoComprobante} {d.serie}-{d.numero} (Saldo: {d.moneda === 'USD' ? '$' : 'S/'} {(d.saldoPendiente || d.total).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Importe y Parámetros Específicos */}
            <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#111827] mb-1">
                    Importe Principal ({formMoneda})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={formMonto || ''}
                    onChange={(e) => setFormMonto(Number(e.target.value))}
                    className="w-full h-7 px-2 text-[12px] font-mono text-right font-bold border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] tabular-nums focus:outline-none"
                  />
                </div>

                {/* Tributo si es pago de impuestos */}
                {(formModo === 'PAGO_TRIBUTOS_1662' || formModo === 'PAGO_TRIBUTOS_DETRACCION') && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#111827] mb-1">Tributo a Cancelar</label>
                    <select
                      value={formTipoTributo}
                      onChange={(e) => setFormTipoTributo(e.target.value as any)}
                      className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827]"
                    >
                      <option value="IGV">IGV Cuenta Propia (Cta 40111)</option>
                      <option value="RENTA">Impuesto a la Renta 3ra Cat (Cta 40171)</option>
                      <option value="ESSALUD">Contribución EsSalud 9% (Cta 4031)</option>
                      <option value="ONP">Sistema Nacional Pensiones ONP (Cta 4032)</option>
                    </select>
                  </div>
                )}

                {/* Retención si es pago con CRE */}
                {formModo === 'PAGO_RETENCION_CRE' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#111827] mb-1">Retención CRE (3%)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={formMontoRetencion || Number((formMonto * 0.03).toFixed(2))}
                        onChange={(e) => setFormMontoRetencion(Number(e.target.value))}
                        className="w-full h-7 px-2 text-[11px] font-mono text-right font-bold border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827]"
                      />
                      <span className="text-[11px] text-[#4B5563] whitespace-nowrap tabular-nums">Neto: S/ {(formMonto - (formMontoRetencion || Number((formMonto * 0.03).toFixed(2)))).toFixed(2)}</span>
                    </div>
                  </div>
                )}

                {/* Diferencia de cambio si es USD */}
                {(formModo === 'COBRO_USD' || formModo === 'PAGO_USD') && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#111827] mb-1">Ajuste por Diferencia de Cambio</label>
                    <div className="flex items-center gap-2">
                      <select
                        value={formTipoDiferencia}
                        onChange={(e) => setFormTipoDiferencia(e.target.value as any)}
                        className="h-7 px-2 text-[11px] border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827]"
                      >
                        <option value="NINGUNA">Sin diferencia</option>
                        <option value="GANANCIA">Ganancia (776)</option>
                        <option value="PERDIDA">Pérdida (676)</option>
                      </select>
                      {formTipoDiferencia !== 'NINGUNA' && (
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Monto dif."
                          value={formDiferenciaCambio || ''}
                          onChange={(e) => setFormDiferenciaCambio(Number(e.target.value))}
                          className="w-28 h-7 px-2 text-[11px] font-mono text-right font-bold border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827]"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Glosa */}
            <div>
              <label className="block text-[11px] font-bold text-[#111827] mb-1">Glosa Contable</label>
              <input
                type="text"
                placeholder="Descripción concisa de la operación contable"
                value={formGlosa}
                onChange={(e) => setFormGlosa(e.target.value)}
                className="w-full h-7 px-2 text-[11px] font-medium border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] focus:outline-none"
              />
            </div>
          </div>

          {/* Columna Derecha: Panel de Previsualización Contable PCGE */}
          <div className="lg:col-span-5 bg-[#FFFFFF] rounded-none border border-[#111827] p-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#111827] pb-2">
                <span className="text-[12px] font-bold text-[#111827] flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[#111827]" />
                  Previsualización de Asiento PCGE
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-none border border-[#111827] bg-[#FFFFFF] text-[#111827] uppercase">
                  Partida Doble
                </span>
              </div>

              {/* Glosa Automática */}
              <div className="bg-[#FFFFFF] p-2 rounded-none border border-[#111827]">
                <div className="text-[10px] font-bold text-[#4B5563] uppercase tracking-wider">Glosa Automática</div>
                <div className="text-[11px] text-[#111827] font-medium truncate mt-0.5">
                  {formGlosa || `${formModo} - Operación ${formOperacion || 'SD' + codigoSubdiarioActivo}`}
                </div>
              </div>

              {/* Grilla de Cuentas */}
              <div className="overflow-x-auto border border-[#111827] rounded-none">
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
                        <td colSpan={3} className="p-4 text-center text-[#4B5563] text-[11px]">
                          Ingrese el importe y seleccione la operación para ver el asiento contable.
                        </td>
                      </tr>
                    ) : (
                      previsualizacion.lineas.map((l) => (
                        <tr key={l.linea} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                          <td>
                            <span className="font-mono font-bold text-[#111827]">{l.codigoCuenta}</span>
                            <div className="text-[10.5px] text-[#4B5563] truncate max-w-[200px]">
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
              <div className="flex items-center justify-between p-2.5 rounded-none border bg-[#FFFFFF] border-[#111827]">
                <span className="text-[11px] font-bold text-[#111827]">Partida Doble:</span>
                {formMonto <= 0 || previsualizacion.lineas.length === 0 ? (
                  <span className="text-[11px] font-medium text-[#4B5563] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#4B5563]" />
                    Pendiente de datos (ingrese importe y contrapartida)
                  </span>
                ) : previsualizacion.cuadrado ? (
                  <span className="text-[11px] font-bold text-[#111827] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#111827]" />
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
            <div className="pt-3 border-t border-[#111827] flex flex-col gap-1.5 mt-3">
              <button
                type="button"
                onClick={handleRegistrarDigitacion}
                disabled={!previsualizacion.cuadrado || previsualizacion.lineas.length === 0}
                className="w-full h-7 px-3 bg-[#111827] hover:bg-[#1F2937] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] disabled:border-[#CBD5E1] disabled:cursor-not-allowed text-[#FFFFFF] border border-[#111827] font-semibold text-[11px] rounded-none flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileCheck className="w-3.5 h-3.5" />
                Registrar y Contabilizar (Ctrl+Enter)
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormMonto(0);
                  setFormGlosa('');
                  setFormOperacion('');
                  setDocSeleccionadoId('');
                }}
                className="w-full h-7 text-[11px] bg-[#FFFFFF] text-[#111827] border border-[#111827] hover:bg-[#F3F4F6] rounded-none text-center cursor-pointer"
              >
                Limpiar Formulario (Ctrl+N)
              </button>
            </div>
          </div>
        </div>
      )}
      {activeSubTab === 'movimientos' && (
        <div className="bg-[#FFFFFF] rounded-none border border-[#111827] overflow-hidden">
          {/* Filters Bar */}
          <div className="p-2.5 border-b border-[#111827] flex flex-wrap items-center justify-between gap-3 bg-[#FFFFFF]">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#111827]">Filtro de Tipo:</span>
              <select
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value)}
                className="h-6 text-[11px] border border-[#111827] rounded-none px-2 bg-[#FFFFFF] text-[#111827] focus:outline-none"
              >
                <option value="TODOS">Todos los tipos</option>
                <option value="INGRESO">Ingresos (+)</option>
                <option value="EGRESO">Egresos (-)</option>
                <option value="DEPOSITO_DETRACCION">Depósito Detracción SPOT</option>
                <option value="COMISION">Comisiones Bancarias</option>
              </select>
            </div>

            <div className="text-[11px] text-[#4B5563] font-medium">
              Cuenta activa: <strong className="text-[#111827]">{ctaActiva?.banco} - {ctaActiva?.numero}</strong>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="tabla-densa">
              <thead>
                <tr>
                  <th className="text-left">Fecha</th>
                  <th className="text-left">Tipo</th>
                  <th className="text-left">N° Operación</th>
                  <th className="text-left">Glosa / Concepto</th>
                  <th className="text-right tabular-nums">Importe</th>
                  <th className="text-left">Estado</th>
                  <th className="text-left">Conciliado</th>
                  <th className="text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {itemsMovimientos.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-[#4B5563]">
                      No hay movimientos registrados para esta cuenta financiera en el período.
                    </td>
                  </tr>
                ) : (
                  itemsMovimientos.map(m => {
                    const isIngreso = m.tipo === 'INGRESO';
                    const isAnulado = m.estado === 'ANULADO';
                    return (
                      <tr key={m.id} className={isAnulado ? 'bg-[#FFFFFF] text-[#9CA3AF] line-through' : 'bg-[#FFFFFF] hover:bg-[#F8FAFC]'}>
                        <td className="font-mono">{m.fecha}</td>
                        <td>
                          <span className="px-1.5 py-0.5 rounded-none border border-[#111827] bg-[#FFFFFF] text-[#111827] text-[10px] font-bold">
                            {m.tipo}
                          </span>
                        </td>
                        <td className="font-mono">{m.numeroOperacion || '-'}</td>
                        <td className="max-w-xs truncate">{m.glosa}</td>
                        <td className="text-right font-mono font-bold tabular-nums text-[#111827]">
                          {isIngreso ? '+' : '-'} {m.moneda === 'USD' ? '$' : 'S/'} {m.importe.toFixed(2)}
                        </td>
                        <td>
                          <span className={`px-1.5 py-0.5 rounded-none border text-[10px] font-bold bg-[#FFFFFF] ${
                            isAnulado ? 'border-[#B91C1C] text-[#B91C1C]' : 'border-[#111827] text-[#111827]'
                          }`}>
                            {m.estado}
                          </span>
                        </td>
                        <td>
                          {m.conciliado ? (
                            <span className="text-[#111827] font-bold flex items-center gap-1 text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Conciliado
                            </span>
                          ) : (
                            <span className="text-[#4B5563] text-[11px]">En tránsito</span>
                          )}
                        </td>
                        <td className="text-center">
                          {!isAnulado && (
                            <button
                              type="button"
                              onClick={() => handleSolicitarAnular(m.id)}
                              className="h-5 px-2 bg-[#FFFFFF] hover:bg-[#FEF2F2] text-[#B91C1C] border border-[#111827] rounded-none text-[11px] cursor-pointer"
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
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CONCILIACIÓN BANCARIA */}
      {activeSubTab === 'conciliacion' && (
        <div className="space-y-3">
          {/* Summary Box */}
          {conciliacionData && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <div className="p-2.5 bg-[#FFFFFF] rounded-none border border-[#111827]">
                <span className="text-[11px] text-[#4B5563] font-bold">1. Saldo Según Libros</span>
                <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums mt-0.5">
                  S/ {conciliacionData.resumen.saldoSegunLibros.toFixed(2)}
                </div>
              </div>
              <div className="p-2.5 bg-[#FFFFFF] rounded-none border border-[#111827]">
                <span className="text-[11px] text-[#4B5563] font-bold">2. Saldo Según Banco</span>
                <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums mt-0.5">
                  S/ {conciliacionData.resumen.saldoSegunBanco.toFixed(2)}
                </div>
              </div>
              <div className="p-2.5 bg-[#FFFFFF] rounded-none border border-[#111827]">
                <span className="text-[11px] text-[#4B5563] font-bold">3. Partidas en Tránsito</span>
                <div className="text-[16px] font-bold text-[#111827] font-mono tabular-nums mt-0.5">
                  S/ {conciliacionData.resumen.partidasEnTransito.toFixed(2)}
                </div>
              </div>
              <div className={`p-2.5 rounded-none border bg-[#FFFFFF] ${
                conciliacionData.resumen.cuadrado ? 'border-[#111827]' : 'border-[#B91C1C]'
              }`}>
                <span className="text-[11px] font-bold text-[#4B5563]">Diferencia de Cuadre</span>
                <div className={`text-[16px] font-bold font-mono tabular-nums mt-0.5 ${
                  conciliacionData.resumen.cuadrado ? 'text-[#111827]' : 'text-[#B91C1C]'
                }`}>
                  S/ {conciliacionData.resumen.diferencia.toFixed(2)}
                </div>
                <div className={`text-[10px] font-bold mt-0.5 ${
                  conciliacionData.resumen.cuadrado ? 'text-[#111827]' : 'text-[#B91C1C]'
                }`}>
                  {conciliacionData.resumen.cuadrado ? 'VERDE / CUADRADO' : 'ROJO / DESCUADRE'}
                </div>
              </div>
            </div>
          )}

          {/* Coincidencias Sugeridas */}
          {conciliacionData?.coincidenciasSugeridas && conciliacionData.coincidenciasSugeridas.length > 0 && (
            <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3">
              <h3 className="text-[12px] font-bold text-[#111827] flex items-center gap-1.5 mb-2 border-b border-[#111827] pb-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#111827]" />
                Coincidencias Automáticas Sugeridas ({conciliacionData.coincidenciasSugeridas.length})
              </h3>
              <div className="space-y-1.5">
                {conciliacionData.coincidenciasSugeridas.map((cs, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 bg-[#FFFFFF] rounded-none border border-[#111827] text-[11px]">
                    <span className="text-[#111827] font-medium">{cs.motivo}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await conciliarMutation.mutateAsync({ extractoLineaId: cs.lineaExtractoId, movimientoId: cs.movimientoId });
                        refetchConciliacion();
                      }}
                      className="h-6 px-2.5 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none font-semibold text-[11px] cursor-pointer"
                    >
                      Aceptar y Conciliar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Two-Column Comparison View */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Extracto Bancario */}
            <div className="bg-[#FFFFFF] rounded-none border border-[#111827] overflow-hidden">
              <div className="px-3 py-1.5 bg-[#FFFFFF] font-bold text-[12px] text-[#111827] border-b border-[#111827] flex items-center justify-between">
                <span>Extracto Bancario (Importado)</span>
                <span className="text-[10.5px] font-mono text-[#4B5563]">
                  {conciliacionData?.extractoLineas?.length || 0} líneas
                </span>
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-[#E5E7EB] text-[11px]">
                {conciliacionData?.extractoLineas?.map(l => (
                  <div key={l.id} className="p-2.5 flex items-center justify-between bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                    <div>
                      <div className="font-mono text-[10.5px] text-[#4B5563]">{l.fecha} | Ref: {l.referencia || '-'}</div>
                      <div className="font-medium text-[#111827]">{l.descripcion}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold tabular-nums text-[#111827]">
                        S/ {l.monto.toFixed(2)}
                      </div>
                      <span className={`text-[10px] font-bold ${l.conciliada ? 'text-[#111827]' : 'text-[#4B5563]'}`}>
                        {l.conciliada ? 'Conciliada' : 'Pendiente'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Libros de la Empresa */}
            <div className="bg-[#FFFFFF] rounded-none border border-[#111827] overflow-hidden">
              <div className="px-3 py-1.5 bg-[#FFFFFF] font-bold text-[12px] text-[#111827] border-b border-[#111827] flex items-center justify-between">
                <span>Libros de Tesorería (Registrados)</span>
                <span className="text-[10.5px] font-mono text-[#4B5563]">
                  {conciliacionData?.movimientosLibros?.length || 0} movimientos
                </span>
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-[#E5E7EB] text-[11px]">
                {conciliacionData?.movimientosLibros?.map(m => (
                  <div key={m.id} className="p-2.5 flex items-center justify-between bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                    <div>
                      <div className="font-mono text-[10.5px] text-[#4B5563]">{m.fecha} | Op: {m.numeroOperacion || '-'}</div>
                      <div className="font-medium text-[#111827] truncate max-w-xs">{m.glosa}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold tabular-nums text-[#111827]">
                        {m.tipo === 'INGRESO' ? '+' : '-'} S/ {m.importe.toFixed(2)}
                      </div>
                      <span className={`text-[10px] font-bold ${m.conciliado ? 'text-[#111827]' : 'text-[#4B5563]'}`}>
                        {m.conciliado ? 'Conciliado' : 'En tránsito'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL NUEVO MOVIMIENTO CON APLICACIÓN A CARTERA */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4">
          <div className="bg-[#FFFFFF] rounded-none border border-[#111827] max-w-lg w-full p-4 space-y-3 text-[11px]">
            <h3 className="text-[12px] font-bold text-[#111827] border-b border-[#111827] pb-2 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#111827]" />
              Registrar Movimiento de Tesorería
            </h3>

            <form onSubmit={handleCrearMovimiento} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-[#111827]">Tipo de Movimiento</label>
                  <select
                    value={formTipo}
                    onChange={(e: any) => setFormTipo(e.target.value)}
                    className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 mt-1 bg-[#FFFFFF] text-[#111827]"
                  >
                    <option value="INGRESO">INGRESO (Cobro a Clientes)</option>
                    <option value="EGRESO">EGRESO (Pago a Proveedores)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[#111827]">Fecha Operación</label>
                  <input
                    type="date"
                    value={formFecha}
                    onChange={(e) => setFormFecha(e.target.value)}
                    className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 mt-1 bg-[#FFFFFF] text-[#111827]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-[#111827]">Importe Total ({ctaActiva?.moneda})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formMonto || ''}
                    onChange={(e) => setFormMonto(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 mt-1 font-mono text-right font-bold text-[#111827] tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[#111827]">N° de Operación / Voucher</label>
                  <input
                    type="text"
                    value={formOperacion}
                    onChange={(e) => setFormOperacion(e.target.value)}
                    placeholder="Ej: OP-982182"
                    className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 mt-1 font-mono text-[#111827]"
                  />
                </div>
              </div>

              {/* Selector de Anexo */}
              <div>
                <label className="text-[11px] font-bold text-[#111827]">
                  {formTipo === 'INGRESO' ? 'Cliente' : 'Proveedor'} (Anexo)
                </label>
                <select
                  value={formAnexoId}
                  onChange={(e) => {
                    setFormAnexoId(e.target.value);
                    setDocSeleccionadoId('');
                  }}
                  className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 mt-1 bg-[#FFFFFF] text-[#111827]"
                >
                  <option value="">Seleccione o deje general...</option>
                  {anexos.map((a: any) => (
                    <option key={a.id} value={a.id}>{a.numeroDocumento} - {a.razonSocial}</option>
                  ))}
                </select>
              </div>

              {/* Selector de Documento de Cartera */}
              {docsDisponibles.length > 0 && (
                <div className="p-2.5 bg-[#FFFFFF] rounded-none border border-[#111827] space-y-2">
                  <span className="text-[11px] font-bold text-[#111827] block">
                    Aplicar directamente a factura pendiente en cartera:
                  </span>
                  <select
                    value={docSeleccionadoId}
                    onChange={(e) => {
                      setDocSeleccionadoId(e.target.value);
                      const d = docsDisponibles.find((x: any) => x.id === e.target.value);
                      if (d) setMontoAplicar(Math.min(d.saldo, formMonto || d.saldo));
                    }}
                    className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 bg-[#FFFFFF] text-[#111827]"
                  >
                    <option value="">-- No aplicar a documento (dejar como anticipo) --</option>
                    {docsDisponibles.map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.serieNumero} (Saldo: S/ {d.saldo.toFixed(2)}) - Vence: {d.fechaVencimiento}
                      </option>
                    ))}
                  </select>

                  {docSeleccionadoId && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#111827] font-medium">Monto a aplicar:</span>
                      <input
                        type="number"
                        step="0.01"
                        max={formMonto}
                        value={montoAplicar || ''}
                        onChange={(e) => setMontoAplicar(parseFloat(e.target.value) || 0)}
                        className="w-32 h-7 text-[11px] border border-[#111827] rounded-none px-2 font-mono text-right font-bold bg-[#FFFFFF] text-[#111827]"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-[#111827]">Glosa / Concepto Contable</label>
                <input
                  type="text"
                  value={formGlosa}
                  onChange={(e) => setFormGlosa(e.target.value)}
                  placeholder="Ej: Cobranza factura F001-209 en BCP Soles"
                  className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 mt-1 text-[#111827]"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#111827]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-7 px-3 border border-[#111827] bg-[#FFFFFF] rounded-none text-[11px] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={regMovMutation.isPending}
                  className="h-7 px-3 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {regMovMutation.isPending ? 'Contabilizando...' : 'Registrar y Contabilizar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL IMPORTAR EXTRACTO */}
      {isModalExtractoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4">
          <div className="bg-[#FFFFFF] rounded-none border border-[#111827] max-w-lg w-full p-4 space-y-3 text-[11px]">
            <h3 className="text-[12px] font-bold text-[#111827] border-b border-[#111827] pb-2 flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#111827]" />
              Importar Extracto Bancario CSV
            </h3>
            <p className="text-[11px] text-[#4B5563]">
              Pegue las líneas del extracto emitido por su banco (Fecha, Descripción, Referencia, Monto, Saldo) o use las filas de prueba por defecto.
            </p>

            <div>
              <label className="text-[11px] font-bold text-[#111827]">Nombre del Archivo</label>
              <input
                type="text"
                value={nombreArchivoExtracto}
                onChange={(e) => setNombreArchivoExtracto(e.target.value)}
                className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 mt-1 text-[#111827] font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-[#111827]">Líneas CSV (opcional, deje vacío para demo)</label>
              <textarea
                value={extractoCsvTexto}
                onChange={(e) => setExtractoCsvTexto(e.target.value)}
                placeholder="2026-09-10, PAGO SERVICIOS, OP-99182, -450.00, 49550.00"
                rows={5}
                className="w-full text-[11px] border border-[#111827] rounded-none p-2 mt-1 font-mono text-[#111827]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#111827]">
              <button
                type="button"
                onClick={() => setIsModalExtractoOpen(false)}
                className="h-7 px-3 border border-[#111827] bg-[#FFFFFF] rounded-none text-[11px] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleImportarExtracto}
                disabled={importarExtractoMutation.isPending}
                className="h-7 px-3 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {importarExtractoMutation.isPending ? 'Importando...' : 'Importar Extracto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Anular Movimiento */}
      {modalAnular.open && (
        <div className="fixed inset-0 bg-[#111827]/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-none max-w-md w-full p-4 space-y-3 border border-[#111827] text-[11px]">
            <h3 className="text-[12px] font-bold text-[#111827] border-b border-[#111827] pb-2">Anular Movimiento de Tesorería</h3>
            <p className="text-[11px] text-[#4B5563]">
              Indique el motivo que quedará registrado en la pista de auditoría contable:
            </p>
            <input
              type="text"
              value={modalAnular.motivo}
              onChange={(e) => setModalAnular({ ...modalAnular, motivo: e.target.value })}
              placeholder="Ej: Cheque devuelto, error en importe..."
              className="w-full h-7 text-[11px] border border-[#111827] rounded-none px-2 text-[#111827] focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-[#111827]">
              <button
                type="button"
                onClick={() => setModalAnular({ open: false, id: '', motivo: '' })}
                className="h-7 px-3 text-[11px] bg-[#FFFFFF] text-[#111827] border border-[#111827] hover:bg-[#F3F4F6] rounded-none cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarAnular}
                disabled={anularMovMutation.isPending}
                className="h-7 px-3 text-[11px] font-semibold bg-[#FFFFFF] text-[#B91C1C] border border-[#111827] hover:bg-[#FEF2F2] rounded-none cursor-pointer"
              >
                {anularMovMutation.isPending ? 'Anulando...' : 'Confirmar Anulación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
