import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  Calculator, 
  ListFilter, 
  Search, 
  Plus, 
  Lock, 
  CheckCircle2, 
  AlertCircle, 
  Copy, 
  RotateCcw, 
  Ban,
  Eye,
  Printer,
  Edit3
} from 'lucide-react';
import { EmpresaCliente, CodigoSubdiario } from '../../types';
import { 
  useAsientosList, 
  useCrearAsiento, 
  useContabilizarAsiento, 
  useAnularAsiento, 
  useDuplicarAsiento 
} from '../../hooks/useAsientos';
import { useToast } from '../../context/ToastContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { 
  VoucherHeader, 
  VoucherGrid, 
  VoucherTotals, 
  VoucherStatusBar, 
  CatalogoCuentasDialog,
  FilaVoucherGrid,
  PlantillaAsiento,
  PLANTILLAS_ASIENTOS
} from '../voucher';
import { CuentaPCGE, buscarCuentaPCGE } from '../../data/pcgeAccounts';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { ModalTipoCambioManual } from '../modals/ModalTipoCambioManual';
import { PestanasTexto } from '../ui/PestanasTexto';
import { tipoCambioApi, TipoCambioDTO } from '../../api/tipoCambioApi';
import { operacionesApi } from '../../api/operacionesApi';
import { subdiariosApi } from '../../api/subdiariosApi';
import { construirDefinicionVoucherContableEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';

interface VouchersViewProps {
  empresaId: string;
  periodo: string;
  isPeriodoCerrado?: boolean;
  empresa?: EmpresaCliente;
  usuarioNombre?: string;
  usuarioRol?: string;
  subdiarioFijo?: string;
  soloRegistro?: boolean;
}

export const VouchersView: React.FC<VouchersViewProps> = ({
  empresaId,
  periodo,
  isPeriodoCerrado = false,
  empresa,
  usuarioNombre,
  usuarioRol,
  subdiarioFijo,
  soloRegistro = false
}) => {
  const { success, error, warning, info } = useToast();
  const { usuario, rolEnEmpresa } = useEmpresaPeriodo();
  const nombreOperador = usuarioNombre || usuario?.nombre || usuario?.email || 'Administrador';
  const rolOperador = usuarioRol || rolEnEmpresa || usuario?.rolGlobal || 'ADMINISTRADOR';
  const empresaActual = empresa || {
    id: empresaId,
    razonSocial: 'Empresa Principal',
    ruc: '20000000001'
  };

  // Modo de vista: 'CAPTURA' (ventana de escritorio de alta densidad) o 'HISTORIAL' (lista de asientos)
  const [vistaModo, setVistaModo] = useState<'CAPTURA' | 'HISTORIAL'>(soloRegistro || subdiarioFijo ? 'CAPTURA' : 'HISTORIAL');
  const modoEfectivo: 'CAPTURA' | 'HISTORIAL' = soloRegistro ? 'CAPTURA' : vistaModo;

  // Queries del Backend
  const { data: asientosResponse, isLoading: loadingAsientos, refetch } = useAsientosList(empresaId, { limit: 1000 });
  const crearMutation = useCrearAsiento(empresaId);
  const contabilizarMutation = useContabilizarAsiento(empresaId);
  const anularMutation = useAnularAsiento(empresaId);
  const duplicarMutation = useDuplicarAsiento(empresaId);

  const listaAsientos = asientosResponse?.data || [];

  // Filtros del Historial de Asientos
  const [filtroSubdiario, setFiltroSubdiario] = useState<string>('TODOS');
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'BORRADOR' | 'CONTABILIZADO' | 'ANULADO'>('TODOS');
  const [busquedaTexto, setBusquedaTexto] = useState<string>('');

  const listaAsientosFiltrados = useMemo(() => {
    return listaAsientos.filter((a: any) => {
      const aSub = (a.subdiario || a.subdiarioCodigo || a.subdiarioId || '').replace(/^sub-/, '').padStart(2, '0');
      if (filtroSubdiario !== 'TODOS' && aSub !== filtroSubdiario) return false;
      if (filtroEstado !== 'TODOS' && a.estado !== filtroEstado) return false;
      if (busquedaTexto.trim()) {
        const q = busquedaTexto.toLowerCase().trim();
        const num = (a.numero || '').toLowerCase();
        const glo = (a.glosa || a.glosaGeneral || '').toLowerCase();
        const cuo = (a.cuo || '').toLowerCase();
        if (!num.includes(q) && !glo.includes(q) && !cuo.includes(q)) return false;
      }
      return true;
    });
  }, [listaAsientos, filtroSubdiario, filtroEstado, busquedaTexto]);

  // Estado del Voucher en Edición (Escritorio)
  const [ejercicioVoucher, mesVoucher] = periodo.split('-');
  const fechaInicialCalculada = `${ejercicioVoucher}-${mesVoucher === '00' ? '01-01' : mesVoucher === '13' ? '12-31' : `${mesVoucher}-15`}`;
  const { data: subdiarios = [], error: errorSubdiarios } = useQuery({
    queryKey: ['subdiarios', empresaId, 'manuales'],
    queryFn: () => subdiariosApi.listar(empresaId, { soloActivos: true, permiteManual: true }),
    enabled: Boolean(empresaId && !subdiarioFijo)
  });
  const [asientoId, setAsientoId] = useState<string | null>(null);
  const [subdiarioElegido, setSubdiario] = useState('');
  const subdiarioPreferido = mesVoucher === '00' ? '00' : mesVoucher === '13' ? '09' : '08';
  const subdiario = subdiarioFijo || subdiarioElegido || subdiarios.find(s => s.codigo === subdiarioPreferido)?.codigo || subdiarios[0]?.codigo || '';
  const [numeroVoucher, setNumeroVoucher] = useState('');
  const [fechaContable, setFechaContable] = useState<string>(fechaInicialCalculada);
  const [fechaEmisionDocRef, setFechaEmisionDocRef] = useState<string>(fechaInicialCalculada);
  const [moneda, setMoneda] = useState<'PEN' | 'USD'>('PEN');
  const [tipoCambioCompra, setTipoCambioCompra] = useState<number>(0);
  const [tipoCambioVenta, setTipoCambioVenta] = useState<number>(0);
  const [isModalTcOpen, setIsModalTcOpen] = useState(false);
  const [isGuardando, setIsGuardando] = useState(false);

  // Helper para generar líneas iniciales vacías listas para Debe y Haber
  const crearLineasIniciales = (fContable: string, glosa: string = ''): FilaVoucherGrid[] => [
    {
      linea: 1,
      codigoCuenta: '',
      denominacion: '',
      centroCosto: '',
      anexoTipoDoc: '',
      anexoNumDoc: '',
      anexoNombre: '',
      tipoComprobante: '01',
      serieComprobante: '',
      numeroComprobante: '',
      fechaEmisionDoc: fContable,
      fechaVencimientoDoc: '',
      glosaLinea: glosa,
      debe: 0,
      haber: 0,
      debeUsd: 0,
      haberUsd: 0,
    },
    {
      linea: 2,
      codigoCuenta: '',
      denominacion: '',
      centroCosto: '',
      anexoTipoDoc: '',
      anexoNumDoc: '',
      anexoNombre: '',
      tipoComprobante: '01',
      serieComprobante: '',
      numeroComprobante: '',
      fechaEmisionDoc: fContable,
      fechaVencimientoDoc: '',
      glosaLinea: glosa,
      debe: 0,
      haber: 0,
      debeUsd: 0,
      haberUsd: 0,
    }
  ];

  useEffect(() => {
    let activo = true;
    tipoCambioApi.obtenerPorFecha(fechaContable).then((tc) => {
      if (!activo) return;
      if (tc) {
        setTipoCambioCompra(tc.compra);
        setTipoCambioVenta(tc.venta);
      } else {
        tipoCambioApi.obtenerVigente(fechaContable).then((vig) => {
          if (!activo) return;
          if (vig) {
            setTipoCambioCompra(vig.compra);
            setTipoCambioVenta(vig.venta);
          } else {
            setTipoCambioCompra(0);
            setTipoCambioVenta(0);
          }
        });
      }
    }).catch(() => {
      if (activo) {
        setTipoCambioCompra(0);
        setTipoCambioVenta(0);
      }
    });
    return () => { activo = false; };
  }, [fechaContable]);
  const [glosaGeneral, setGlosaGeneral] = useState<string>('');
  const [estadoVoucher, setEstadoVoucher] = useState<'BORRADOR' | 'CONTABILIZADO' | 'ANULADO'>('BORRADOR');
  const [cuoVoucher, setCuoVoucher] = useState<string | undefined>(undefined);

  // Filas del Voucher: siempre inicia con 2 líneas editables limpias para Debe y Haber
  const [filas, setFilas] = useState<FilaVoucherGrid[]>(() => crearLineasIniciales(fechaInicialCalculada, ''));

  // Celda activa y navegación
  const [activeCell, setActiveCell] = useState<{ rowIndex: number; colKey: string } | null>(null);

  // Diálogo de Catálogo PCGE (F2)
  const [isCatalogoOpen, setIsCatalogoOpen] = useState(false);
  const [catalogoRowIndex, setCatalogoRowIndex] = useState(0);

  // Modal de Impresión Estándar
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Cálculo de Totales y Cuadre de Partida Doble
  const totalDebePen = useMemo(() => Math.round(filas.reduce((acc, f) => acc + (Number(f.debe) || 0), 0) * 100) / 100, [filas]);
  const totalHaberPen = useMemo(() => Math.round(filas.reduce((acc, f) => acc + (Number(f.haber) || 0), 0) * 100) / 100, [filas]);
  const diferenciaPen = useMemo(() => Math.round((totalDebePen - totalHaberPen) * 100) / 100, [totalDebePen, totalHaberPen]);

  const totalDebeUsd = useMemo(() => Math.round(filas.reduce((acc, f) => acc + (Number(f.debeUsd) || 0), 0) * 100) / 100, [filas]);
  const totalHaberUsd = useMemo(() => Math.round(filas.reduce((acc, f) => acc + (Number(f.haberUsd) || 0), 0) * 100) / 100, [filas]);
  const diferenciaUsd = useMemo(() => Math.round((totalDebeUsd - totalHaberUsd) * 100) / 100, [totalDebeUsd, totalHaberUsd]);

  const estaCuadrado = Math.abs(diferenciaPen) < 0.001 && totalDebePen > 0;

  // Validación de Reglas SUNAT en Tiempo Real por Fila
  const { erroresPorFila, primerError } = useMemo(() => {
    const errs: Record<number, Record<string, string>> = {};
    let first: string | null = null;

    filas.forEach((f, idx) => {
      const rowErrs: Record<string, string> = {};
      const cod = (f.codigoCuenta || '').trim();

      if (!cod) {
        rowErrs.codigoCuenta = `Línea ${idx + 1}: Ingrese cuenta contable PCGE.`;
      } else if (cod.length <= 2) {
        rowErrs.codigoCuenta = `Línea ${idx + 1}: CUENTA_NO_IMPUTABLE — La cuenta ${cod} es cuenta mayor. Elija una subcuenta analítica.`;
      } else {
        const cta = buscarCuentaPCGE(cod);
        if (cta && !cta.permiteMovimiento) {
          rowErrs.codigoCuenta = `Línea ${idx + 1}: CUENTA_NO_IMPUTABLE — La cuenta ${cod} no permite movimiento.`;
        }
      }

      if (f.requiereAnexo && !f.anexoNumDoc) {
        rowErrs.anexoNumDoc = `Línea ${idx + 1}: La cuenta ${f.codigoCuenta} exige anexo RUC/DNI.`;
      }

      if (f.requiereDocumento && (!f.tipoComprobante || !f.numeroComprobante)) {
        rowErrs.numeroComprobante = `Línea ${idx + 1}: La cuenta ${f.codigoCuenta} exige tipo y número de comprobante.`;
      }

      if (f.requiereCentroCosto && !f.centroCosto) {
        rowErrs.centroCosto = `Línea ${idx + 1}: La cuenta ${f.codigoCuenta} exige centro de costo.`;
      }

      if (Object.keys(rowErrs).length > 0) {
        errs[idx] = rowErrs;
        if (!first) {
          first = Object.values(rowErrs)[0];
        }
      }
    });

    return { erroresPorFila: errs, primerError: first };
  }, [filas]);

  const puedeContabilizar = !!subdiario && estaCuadrado && !primerError && estadoVoucher !== 'CONTABILIZADO' && !isPeriodoCerrado;

  // Atajos de Teclado Globales del Voucher
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Si hay un modal abierto, no interceptar
      if (isCatalogoOpen || isPrintModalOpen) return;

      if (e.key === 'F10') {
        e.preventDefault();
        handleNuevoVoucher();
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (puedeContabilizar) handleContabilizar();
        else if (!estaCuadrado) warning(`No se puede contabilizar: Asiento descuadrado (Diferencia: S/ ${diferenciaPen.toFixed(2)})`);
        else if (primerError) warning(`No se puede contabilizar: ${primerError}`);
      } else if (e.key === 'F3') {
        e.preventDefault();
        setVistaModo((prev) => (prev === 'CAPTURA' ? 'HISTORIAL' : 'CAPTURA'));
      } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleGuardarBorrador();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCatalogoOpen, isPrintModalOpen, puedeContabilizar, estaCuadrado, primerError, diferenciaPen]);

  // Handlers de la Cuadrícula
  const handleFilaChange = (rowIndex: number, campo: keyof FilaVoucherGrid, valor: any) => {
    setFilas((prev) => {
      const copy = [...prev];
      copy[rowIndex] = { ...copy[rowIndex], [campo]: valor };

      // Si se ingresó RUC o DNI, inferir tipo de documento
      if (campo === 'anexoNumDoc') {
        const val = String(valor || '').trim();
        if (val.length === 11) {
          copy[rowIndex].anexoTipoDoc = '6';
        } else if (val.length === 8) {
          copy[rowIndex].anexoTipoDoc = '1';
        }
      }

      return copy;
    });

    // Búsqueda inteligente de anexo en tiempo real contra PostgreSQL
    if (campo === 'anexoNumDoc') {
      const val = String(valor || '').trim();
      if (val.length >= 8) {
        operacionesApi.listarAnexos(empresaId, val)
          .then((lista: any) => {
            const anexos = Array.isArray(lista) ? lista : (lista?.data || []);
            const match = anexos.find((a: any) => a.numeroDocumento === val);
            if (match) {
              setFilas((curr) => {
                const next = [...curr];
                if (next[rowIndex] && next[rowIndex].anexoNumDoc === val) {
                  next[rowIndex] = {
                    ...next[rowIndex],
                    anexoNombre: match.razonSocial || match.nombre || next[rowIndex].anexoNombre,
                    anexoTipoDoc: match.tipoDocumento || (val.length === 11 ? '6' : '1')
                  };
                }
                return next;
              });
            }
          })
          .catch(() => {});
      }
    }
  };

  const handleAgregarFila = () => {
    setFilas((prev) => [
      ...prev,
      {
        linea: prev.length + 1,
        codigoCuenta: '',
        denominacion: '',
        centroCosto: '',
        anexoTipoDoc: '',
        anexoNumDoc: '',
        anexoNombre: '',
        tipoComprobante: '',
        serieComprobante: '',
        numeroComprobante: '',
        fechaEmisionDoc: fechaContable,
        fechaVencimientoDoc: '',
        glosaLinea: glosaGeneral || '',
        debe: 0,
        haber: 0,
        debeUsd: 0,
        haberUsd: 0,
      },
    ]);
  };

  const handleEliminarFila = (rowIndex: number) => {
    setFilas((prev) => {
      const filtered = prev.filter((_, idx) => idx !== rowIndex);
      return filtered.map((f, idx) => ({ ...f, linea: idx + 1 }));
    });
  };

  const handleOpenF2Catalogo = (rowIndex: number) => {
    setCatalogoRowIndex(rowIndex);
    setIsCatalogoOpen(true);
  };

  const handleSelectCuenta = (cuenta: CuentaPCGE) => {
    handleFilaChange(catalogoRowIndex, 'codigoCuenta', cuenta.codigo);
    handleFilaChange(catalogoRowIndex, 'denominacion', cuenta.denominacion);
    handleFilaChange(catalogoRowIndex, 'permiteMovimiento', cuenta.permiteMovimiento);
    handleFilaChange(catalogoRowIndex, 'requiereAnexo', cuenta.requiereAnexo);
    handleFilaChange(catalogoRowIndex, 'requiereDocumento', cuenta.requiereDocumento);
    handleFilaChange(catalogoRowIndex, 'requiereCentroCosto', cuenta.requiereCentroCosto);
    handleFilaChange(catalogoRowIndex, 'requiereVencimiento', cuenta.requiereVencimiento);
  };

  const handleSeleccionarPlantilla = (p: PlantillaAsiento) => {
    setSubdiario(p.subdiario);
    setGlosaGeneral(p.glosaGeneralSugerida);
    setFilas(
      p.lineas.map((l, idx) => ({
        linea: idx + 1,
        codigoCuenta: l.codigoCuenta,
        denominacion: l.denominacion,
        permiteMovimiento: true,
        requiereAnexo: !!l.requiereAnexo,
        requiereDocumento: !!l.requiereDocumento,
        requiereCentroCosto: !!l.centroCostoSugerido,
        requiereVencimiento: false,
        centroCosto: l.centroCostoSugerido || '',
        anexoTipoDoc: '6',
        anexoNumDoc: '',
        anexoNombre: '',
        tipoComprobante: '01',
        serieComprobante: '',
        numeroComprobante: '',
        fechaEmisionDoc: fechaContable,
        fechaVencimientoDoc: '',
        glosaLinea: l.glosaSugerida || p.glosaGeneralSugerida,
        debe: 0,
        haber: 0,
        debeUsd: 0,
        haberUsd: 0,
      }))
    );
    info(`Plantilla cargada: ${p.nombre}. * Nota: ${p.avisoNormativo}`);
  };

  const handleNuevoVoucher = () => {
    setAsientoId(null);
    setEstadoVoucher('BORRADOR');
    setCuoVoucher(undefined);
    setNumeroVoucher('');
    setGlosaGeneral('');
    setFilas(crearLineasIniciales(fechaContable, ''));
    setActiveCell({ rowIndex: 0, colKey: 'codigoCuenta' });
    success('Nuevo voucher iniciado en Asistente de Registro. Ingrese cuentas en Debe y Haber.');
  };

  const handleGuardarBorrador = async () => {
    if (isGuardando) return;
    if (!subdiario) { warning('Seleccione un subdiario habilitado para el registro manual.'); return; }

    if (filas.length < 2) {
      warning('Se requieren al menos 2 líneas para registrar el asiento contable (partida doble).');
      return;
    }
    if (!glosaGeneral || glosaGeneral.trim().length < 3) {
      warning('Ingrese una glosa descriptiva para el voucher (mínimo 3 caracteres).');
      return;
    }
    if (moneda === 'USD' && (!tipoCambioVenta || tipoCambioVenta <= 0)) {
      warning('Para operaciones en moneda extranjera (USD) debe ingresar un tipo de cambio venta válido.');
      setIsModalTcOpen(true);
      return;
    }

    for (let i = 0; i < filas.length; i++) {
      const f = filas[i];
      if (!f.codigoCuenta || !f.codigoCuenta.trim()) {
        warning(`La línea ${i + 1} no tiene una cuenta contable asignada.`);
        return;
      }
      if (Number(f.debe || 0) <= 0 && Number(f.haber || 0) <= 0) {
        warning(`La línea ${i + 1} (${f.codigoCuenta}) debe tener un importe mayor a cero en Debe o Haber.`);
        return;
      }
    }

    setIsGuardando(true);
    try {
      const tc = moneda === 'USD' ? tipoCambioVenta : (tipoCambioVenta > 0 ? tipoCambioVenta : 1.0);
      const payload = {
        subdiarioId: subdiario,
        subdiario,
        periodoId: periodo,
        periodo,
        origen: 'VOUCHER_LIBRE',
        validarSubdiarioManual: true,
        fecha: fechaContable,
        fechaContable,
        fechaDocumento: fechaEmisionDocRef,
        moneda,
        tipoCambio: tc,
        glosa: glosaGeneral.trim(),
        glosaGeneral: glosaGeneral.trim(),
        detalles: filas.map((f, idx) => ({
          linea: idx + 1,
          cuentaId: f.codigoCuenta,
          cuentaCodigo: f.codigoCuenta,
          cuentaDenominacion: f.denominacion,
          centroCostoId: f.centroCosto || undefined,
          anexoTipoDoc: f.anexoTipoDoc || (f.anexoNumDoc?.length === 11 ? '6' : (f.anexoNumDoc?.length === 8 ? '1' : undefined)),
          anexoNumero: f.anexoNumDoc || undefined,
          anexoNumDoc: f.anexoNumDoc || undefined,
          anexoNombre: f.anexoNombre || undefined,
          docTipo: f.tipoComprobante || undefined,
          tipoComprobante: f.tipoComprobante || undefined,
          docSerie: f.serieComprobante || undefined,
          serieComprobante: f.serieComprobante || undefined,
          docNumero: f.numeroComprobante || undefined,
          numeroComprobante: f.numeroComprobante || undefined,
          fechaEmision: f.fechaEmisionDoc || fechaContable,
          fechaEmisionDoc: f.fechaEmisionDoc || fechaContable,
          fechaVencimiento: f.fechaVencimientoDoc || undefined,
          fechaVencimientoDoc: f.fechaVencimientoDoc || undefined,
          debe: Number(f.debe) || 0,
          haber: Number(f.haber) || 0,
          glosaLinea: f.glosaLinea || glosaGeneral.trim(),
        })),
      };

      const res = await crearMutation.mutateAsync(payload);
      if (res && res.id) {
        setAsientoId(res.id);
        if (res.numero) setNumeroVoucher(res.numero);
      }
      refetch();
      success(`Asiento guardado exitosamente en base de datos.`);
    } catch (err: any) {
      error(`Error guardando borrador: ${err.message}`);
    } finally {
      setIsGuardando(false);
    }
  };

  const handleContabilizar = async () => {
    if (isGuardando) return;

    if (!puedeContabilizar) {
      warning('El asiento debe cuadrar a cero y tener todas las cuentas imputables completas para contabilizar.');
      return;
    }
    if (filas.length < 2) {
      warning('Se requieren al menos 2 líneas para registrar el asiento contable.');
      return;
    }
    if (!glosaGeneral || glosaGeneral.trim().length < 3) {
      warning('Ingrese una glosa descriptiva para el voucher (mínimo 3 caracteres).');
      return;
    }
    if (moneda === 'USD' && (!tipoCambioVenta || tipoCambioVenta <= 0)) {
      warning('Para operaciones en moneda extranjera (USD) debe ingresar un tipo de cambio venta válido.');
      setIsModalTcOpen(true);
      return;
    }

    setIsGuardando(true);
    try {
      let idTarget = asientoId;
      if (!idTarget) {
        const tc = moneda === 'USD' ? tipoCambioVenta : (tipoCambioVenta > 0 ? tipoCambioVenta : 1.0);
        const payload = {
          subdiarioId: subdiario,
          subdiario,
          periodoId: periodo,
          periodo,
          origen: 'VOUCHER_LIBRE',
          validarSubdiarioManual: true,
          contabilizarDirecto: true,
          fecha: fechaContable,
          fechaContable,
          fechaDocumento: fechaEmisionDocRef,
          moneda,
          tipoCambio: tc,
          glosa: glosaGeneral.trim(),
          glosaGeneral: glosaGeneral.trim(),
          detalles: filas.map((f, idx) => ({
            linea: idx + 1,
            cuentaId: f.codigoCuenta,
            cuentaCodigo: f.codigoCuenta,
            cuentaDenominacion: f.denominacion,
            centroCostoId: f.centroCosto || undefined,
            anexoTipoDoc: f.anexoTipoDoc || (f.anexoNumDoc?.length === 11 ? '6' : (f.anexoNumDoc?.length === 8 ? '1' : undefined)),
            anexoNumero: f.anexoNumDoc || undefined,
            anexoNumDoc: f.anexoNumDoc || undefined,
            anexoNombre: f.anexoNombre || undefined,
            docTipo: f.tipoComprobante || undefined,
            tipoComprobante: f.tipoComprobante || undefined,
            docSerie: f.serieComprobante || undefined,
            serieComprobante: f.serieComprobante || undefined,
            docNumero: f.numeroComprobante || undefined,
            numeroComprobante: f.numeroComprobante || undefined,
            fechaEmision: f.fechaEmisionDoc || fechaContable,
            fechaEmisionDoc: f.fechaEmisionDoc || fechaContable,
            fechaVencimiento: f.fechaVencimientoDoc || undefined,
            fechaVencimientoDoc: f.fechaVencimientoDoc || undefined,
            debe: Number(f.debe) || 0,
            haber: Number(f.haber) || 0,
            glosaLinea: f.glosaLinea || glosaGeneral.trim(),
          })),
        };
        const res = await crearMutation.mutateAsync(payload);
        setAsientoId(res.id);
        setNumeroVoucher(res.numero || numeroVoucher);
        setEstadoVoucher('CONTABILIZADO');
        setCuoVoucher(res.cuo || `CUO-${res.numero || numeroVoucher}`);
        setFilas((prev) => prev.map((f) => ({ ...f, cuo: res.cuo || `CUO-${res.numero || numeroVoucher}` })));
        refetch();
        success(`Voucher contabilizado formalmente con N° ${res.numero} y CUO ${res.cuo || res.numero}.`);
        return;
      }

      const resCont = await contabilizarMutation.mutateAsync(idTarget);
      setEstadoVoucher('CONTABILIZADO');
      setNumeroVoucher(resCont.numero || numeroVoucher);
      setCuoVoucher(resCont.cuo || `CUO-${resCont.numero || numeroVoucher}`);
      setFilas((prev) => prev.map((f) => ({ ...f, cuo: resCont.cuo || `CUO-${resCont.numero || numeroVoucher}` })));
      refetch();
      success(`Voucher contabilizado formalmente con N° ${resCont.numero} y CUO ${resCont.cuo || resCont.numero}. Correlativo inmutable.`);
    } catch (err: any) {
      error(`Error contabilizando asiento: ${err.message}`);
    } finally {
      setIsGuardando(false);
    }
  };

  const handleContabilizarAsientoId = async (id: string) => {
    try {
      const res = await contabilizarMutation.mutateAsync(id);
      success(`Asiento contabilizado exitosamente con N° ${res.numero}`);
      refetch();
    } catch (err: any) {
      error(`Error al contabilizar asiento: ${err.message}`);
    }
  };

  const handleAnularAsiento = async (id: string, numero?: string) => {
    if (isPeriodoCerrado) {
      warning('No se pueden extornar asientos en un período contable cerrado.');
      return;
    }
    const motivo = window.prompt(`Ingrese el motivo de anulación / extorno para el voucher ${numero || id}:`);
    if (!motivo || motivo.trim().length < 5) {
      warning('Debe ingresar un motivo válido de al menos 5 caracteres.');
      return;
    }
    try {
      await anularMutation.mutateAsync({ id, motivo: motivo.trim() });
      success(`Asiento ${numero || id} extornado formalmente.`);
      refetch();
    } catch (err: any) {
      error(`Error al extornar asiento: ${err.message}`);
    }
  };

  const handleDuplicarAsiento = async (id: string) => {
    try {
      await duplicarMutation.mutateAsync(id);
      success(`Asiento duplicado como borrador.`);
      refetch();
    } catch (err: any) {
      error(`Error al duplicar asiento: ${err.message}`);
    }
  };

  // Asiento para el Visor de Reporte Estándar
  const definicionVoucherReporte = useMemo(() => {
    return construirDefinicionVoucherContableEstandar(empresaActual as any as EmpresaCliente, {
      numeroAsiento: numeroVoucher,
      subdiario,
      fechaContable,
      periodo,
      glosaGeneral,
      lineas: filas.map((f) => ({
        linea: f.linea,
        cuentaCodigo: f.codigoCuenta,
        cuentaDenominacion: f.denominacion,
        centroCosto: f.centroCosto,
        docSerie: f.serieComprobante,
        docNumero: f.numeroComprobante,
        anexoNumDoc: f.anexoNumDoc,
        glosa: f.glosaLinea,
        debe: f.debe,
        haber: f.haber,
      })),
    });
  }, [empresaActual, numeroVoucher, subdiario, fechaContable, periodo, glosaGeneral, filas]);

  const { totalDebeLista, totalHaberLista } = useMemo(() => {
    let debe = 0;
    let haber = 0;
    for (const a of listaAsientosFiltrados as any[]) {
      debe += Number(a.totalDebe || 0);
      haber += Number(a.totalHaber || 0);
    }
    return {
      totalDebeLista: Math.round(debe * 100) / 100,
      totalHaberLista: Math.round(haber * 100) / 100,
    };
  }, [listaAsientosFiltrados]);

  return (
    <div className="flex flex-col h-full min-h-[460px] bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-hidden">
      {/* Selector de Modo: oculto cuando está en modo soloRegistro (Registro por Subdiario) */}
      {!soloRegistro && (
        <PestanasTexto
          ariaLabel="Modos del módulo de Asientos Contables"
          activa={modoEfectivo}
          onChange={setVistaModo}
          items={[
            { id: 'CAPTURA', label: 'Asistente de Registro' },
            { id: 'HISTORIAL', label: 'Lista de Asientos', contador: listaAsientos.length },
          ]}
          derecha={
            <div className="flex items-center gap-2.5 text-[11.5px] font-mono">
              <span className="font-medium text-[#1D1D1F]">ATLOB ERP CONTABLE</span>
              <span className="text-black/[0.15]">|</span>
              <span className="text-[#6E6E73]">ASISTENTE DE REGISTRO UNIFICADO</span>
            </div>
          }
        />
      )}

      {/* Vista de Captura de Voucher (Ventana de Escritorio de Alta Densidad) */}
      {modoEfectivo === 'CAPTURA' ? (
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* 1. Header con Toolbar */}
          <VoucherHeader
            empresaRazonSocial={empresaActual.razonSocial}
            empresaRuc={empresaActual.ruc}
            periodo={periodo}
            usuarioNombre={nombreOperador}
            subdiario={subdiario}
            subdiarioFijo={subdiarioFijo}
            numeroVoucher={numeroVoucher}
            fechaContable={fechaContable}
            fechaEmisionDocRef={fechaEmisionDocRef}
            moneda={moneda}
            tipoCambioCompra={tipoCambioCompra}
            tipoCambioVenta={tipoCambioVenta}
            glosaGeneral={glosaGeneral}
            estado={estadoVoucher}
            cuo={cuoVoucher}
            isPeriodoCerrado={isPeriodoCerrado}
            onSubdiarioChange={setSubdiario}
            subdiariosDisponibles={subdiarios}
            errorSubdiarios={Boolean(errorSubdiarios)}
            onNumeroVoucherChange={setNumeroVoucher}
            onFechaContableChange={setFechaContable}
            onFechaEmisionDocRefChange={setFechaEmisionDocRef}
            onMonedaChange={setMoneda}
            onActualizarTipoCambio={() => setIsModalTcOpen(true)}
            onGlosaGeneralChange={setGlosaGeneral}
            onNuevo={handleNuevoVoucher}
            onGuardarBorrador={handleGuardarBorrador}
            onContabilizar={handleContabilizar}
            onImprimirVoucher={() => setIsPrintModalOpen(true)}
            onBuscar={() => setVistaModo('HISTORIAL')}
            onSeleccionarPlantilla={handleSeleccionarPlantilla}
            puedeContabilizar={puedeContabilizar}
          />

          {/* 2. Cuadrícula de 16 Columnas (Alta Densidad: 22-24px) */}
          <VoucherGrid
            filas={filas}
            moneda={moneda}
            tipoCambioVenta={tipoCambioVenta}
            readOnly={estadoVoucher === 'CONTABILIZADO'}
            activeCell={activeCell}
            onActiveCellChange={setActiveCell}
            onFilaChange={handleFilaChange}
            onEliminarFila={handleEliminarFila}
            onAgregarFila={handleAgregarFila}
            onOpenF2Catalogo={handleOpenF2Catalogo}
            erroresValidacionPorFila={erroresPorFila}
          />

          {/* 3. Totales de Partida Doble */}
          <VoucherTotals
            totalDebePen={totalDebePen}
            totalHaberPen={totalHaberPen}
            diferenciaPen={diferenciaPen}
            totalDebeUsd={totalDebeUsd}
            totalHaberUsd={totalHaberUsd}
            diferenciaUsd={diferenciaUsd}
            moneda={moneda}
            estaCuadrado={estaCuadrado}
            cantidadLineas={filas.length}
          />

          {/* 4. Barra de Estado de Escritorio */}
          <VoucherStatusBar
            empresaRuc={empresaActual.ruc}
            empresaRazonSocial={empresaActual.razonSocial}
            periodo={periodo}
            usuarioNombre={nombreOperador}
            usuarioRol={rolOperador}
            tipoCambioVenta={tipoCambioVenta}
            primerErrorValidacion={primerError}
            mensajeEstado={
              estadoVoucher === 'CONTABILIZADO'
                ? `Voucher contabilizado con CUO ${cuoVoucher || numeroVoucher}. Correlativo inmutable.`
                : undefined
            }
          />

          <ModalTipoCambioManual
            isOpen={isModalTcOpen}
            onClose={() => setIsModalTcOpen(false)}
            fechaInicial={fechaContable}
            onGuardado={(tc) => {
              setTipoCambioCompra(tc.compra);
              setTipoCambioVenta(tc.venta);
            }}
          />
        </div>
      ) : (
        /* Vista de Historial de Asientos */
        <div className="flex-1 p-4 bg-[#FFFFFF] overflow-y-auto">
          {/* Cabecera y Barra de Filtros */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-3 border-b border-black/[0.08] pb-3">
            <div className="flex items-center gap-2.5">
              <Calculator className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.6} />
              <div>
                <h2 className="font-medium text-[#1D1D1F] text-[14px] tracking-[-0.01em]">
                  Lista de Asientos Registrados — Período {periodo}
                </h2>
                <p className="text-[11.5px] text-[#6E6E73]">
                  Mostrando {listaAsientosFiltrados.length} de {listaAsientos.length} asientos registrados
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  handleNuevoVoucher();
                  setVistaModo('CAPTURA');
                }}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" strokeWidth={1.6} />
                <span>Nuevo asiento</span>
              </button>
            </div>
          </div>

          {/* Filtros de subdiario, estado y búsqueda */}
          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-3 mb-3 flex flex-wrap items-center justify-between gap-3 text-[12px]">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-[#6E6E73]">Subdiario:</span>
                <SelectorEmergente
                  value={filtroSubdiario}
                  onChange={(e) => setFiltroSubdiario(e.target.value)}
                  className="py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] rounded-md px-2.5 text-[12px] text-[#1D1D1F] focus:outline-none"
                >
                  <option value="TODOS">Todos los subdiarios</option>
                  <option value="00">00 - Apertura</option>
                  <option value="01">01 - Compras</option>
                  <option value="02">02 - Ventas</option>
                  <option value="03">03 - Cobranzas y Caja</option>
                  <option value="04">04 - Pagos a Proveedores</option>
                  <option value="05">05 - Cuentas Corrientes</option>
                  <option value="06">06 - Honorarios</option>
                  <option value="07">07 - Planilla</option>
                  <option value="08">08 - Ajustes</option>
                  <option value="09">09 - Cierre</option>
                  <option value="10">10 - Diario General</option>
                  <option value="11">11 - Provisiones Varias</option>
                </SelectorEmergente>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-medium text-[#6E6E73]">Estado:</span>
                <SelectorEmergente
                  value={filtroEstado}
                  onChange={(e) => setFiltroEstado(e.target.value as any)}
                  className="py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] rounded-md px-2.5 text-[12px] text-[#1D1D1F] focus:outline-none"
                >
                  <option value="TODOS">Todos los estados</option>
                  <option value="CONTABILIZADO">Contabilizados</option>
                  <option value="BORRADOR">Borradores</option>
                  <option value="ANULADO">Anulados / Extornados</option>
                </SelectorEmergente>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.6} />
              <input
                type="text"
                value={busquedaTexto}
                onChange={(e) => setBusquedaTexto(e.target.value)}
                placeholder="Buscar por glosa, voucher, CUO..."
                className="py-1.5 pl-8 pr-3 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] rounded-md text-[12px] text-[#1D1D1F] placeholder-[#6E6E73] w-64 focus:outline-none"
              />
            </div>
          </div>

          <div className="border border-black/[0.08] rounded-lg overflow-hidden">
          <table className="tabla-densa font-mono">
            <thead>
              <tr>
                <th className="text-center w-24">Nº Voucher</th>
                <th className="text-center w-14">Subd</th>
                <th className="text-center w-24">Fecha</th>
                <th className="text-left">Glosa General</th>
                <th className="text-right w-28">Debe (S/)</th>
                <th className="text-right w-28">Haber (S/)</th>
                <th className="text-center w-28">Estado</th>
                <th className="text-center w-36">CUO</th>
                <th className="text-center w-36">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {listaAsientosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#6E6E73] font-sans">
                    No se encontraron asientos con los filtros seleccionados. Haga clic en &quot;Nuevo asiento&quot; para registrar operaciones.
                  </td>
                </tr>
              ) : (
                listaAsientosFiltrados.map((a: any) => {
                  const subCod = (a.subdiario || a.subdiarioCodigo || a.subdiarioId || '').replace(/^sub-/, '').padStart(2, '0');
                  const fechaStr = String(a.fechaContable || a.fecha || '').slice(0, 10);
                  const glosaStr = a.glosaGeneral || a.glosa || '';
                  const esBorrador = a.estado === 'BORRADOR';
                  const esContabilizado = a.estado === 'CONTABILIZADO';

                  return (
                    <tr key={a.id} className="hover:bg-black/[0.025] transition-colors">
                      <td className="text-center font-medium text-[#1D1D1F]">{a.numero || 'PROVISIONAL'}</td>
                      <td className="text-center">
                        <span className="px-1.5 py-0.5 bg-black/[0.03] border border-black/[0.08] text-[#1D1D1F] font-medium rounded-md text-[10.5px]">
                          {subCod}
                        </span>
                      </td>
                      <td className="text-center text-[#6E6E73]">{fechaStr}</td>
                      <td className="font-sans text-[#1D1D1F] truncate max-w-xs">{glosaStr}</td>
                      <td className="text-right font-medium text-[#1D1D1F] tabular-nums">{Number(a.totalDebe || 0).toFixed(2)}</td>
                      <td className="text-right font-medium text-[#1D1D1F] tabular-nums">{Number(a.totalHaber || 0).toFixed(2)}</td>
                      <td className="text-center">
                        <span className={`px-2 py-0.5 text-[10.5px] font-medium rounded-md border ${
                          esContabilizado
                            ? 'bg-emerald-500/[0.08] text-emerald-900 border-emerald-500/20'
                            : a.estado === 'ANULADO'
                            ? 'bg-red-500/[0.08] text-red-800 border-red-500/20'
                            : 'bg-black/[0.03] text-[#6E6E73] border-black/[0.08]'
                        }`}>
                          {a.estado}
                        </span>
                      </td>
                      <td className="text-center text-[#6E6E73] text-[11px]">{a.cuo || '—'}</td>
                      <td className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Ver Reporte */}
                          <button
                            type="button"
                            onClick={() => {
                              setNumeroVoucher(a.numero || 'PROVISIONAL');
                              setSubdiario(subCod);
                              setFechaContable(fechaStr);
                              setGlosaGeneral(glosaStr);
                              if (a.detalles && a.detalles.length > 0) {
                                setFilas(
                                  a.detalles.map((d: any, idx: number) => ({
                                    linea: idx + 1,
                                    codigoCuenta: d.cuentaCodigo || d.cuentaId,
                                    denominacion: d.cuentaDenominacion || d.cuentaNombre || '',
                                    centroCosto: d.centroCosto || '',
                                    anexoTipoDoc: d.anexoTipoDoc || '6',
                                    anexoNumDoc: d.anexoNumDoc || '',
                                    anexoNombre: d.anexoNombre || '',
                                    tipoComprobante: d.tipoComprobante || '01',
                                    serieComprobante: d.serieComprobante || '',
                                    numeroComprobante: d.numeroComprobante || '',
                                    fechaEmisionDoc: d.fechaEmisionDoc || fechaStr,
                                    fechaVencimientoDoc: d.fechaVencimientoDoc || '',
                                    glosaLinea: d.glosaLinea || glosaStr,
                                    debe: Number(d.debe) || 0,
                                    haber: Number(d.haber) || 0,
                                    debeUsd: 0,
                                    haberUsd: 0,
                                    cuo: a.cuo,
                                  }))
                                );
                              }
                              setIsPrintModalOpen(true);
                            }}
                            className="p-1.5 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] rounded-md text-[#1D1D1F] cursor-pointer transition-colors"
                            title="Ver voucher contable / imprimir"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#6E6E73]" />
                          </button>

                          {/* Editar Borrador */}
                          {esBorrador && !isPeriodoCerrado && (
                            <button
                              type="button"
                              onClick={() => {
                                setAsientoId(a.id);
                                setSubdiario(subCod);
                                setNumeroVoucher(a.numero || 'PROVISIONAL');
                                setFechaContable(fechaStr);
                                setGlosaGeneral(glosaStr);
                                setEstadoVoucher(a.estado);
                                setCuoVoucher(a.cuo);
                                if (a.detalles && a.detalles.length > 0) {
                                  setFilas(
                                    a.detalles.map((d: any, idx: number) => ({
                                      linea: idx + 1,
                                      codigoCuenta: d.cuentaCodigo || d.cuentaId,
                                      denominacion: d.cuentaDenominacion || d.cuentaNombre || '',
                                      centroCosto: d.centroCosto || '',
                                      anexoTipoDoc: d.anexoTipoDoc || '6',
                                      anexoNumDoc: d.anexoNumDoc || '',
                                      anexoNombre: d.anexoNombre || '',
                                      tipoComprobante: d.tipoComprobante || '01',
                                      serieComprobante: d.serieComprobante || '',
                                      numeroComprobante: d.numeroComprobante || '',
                                      fechaEmisionDoc: d.fechaEmisionDoc || fechaStr,
                                      fechaVencimientoDoc: d.fechaVencimientoDoc || '',
                                      glosaLinea: d.glosaLinea || glosaStr,
                                      debe: Number(d.debe) || 0,
                                      haber: Number(d.haber) || 0,
                                      debeUsd: 0,
                                      haberUsd: 0,
                                      cuo: a.cuo,
                                    }))
                                  );
                                }
                                setVistaModo('CAPTURA');
                              }}
                              className="p-1.5 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] rounded-md text-[#1D1D1F] cursor-pointer transition-colors"
                              title="Editar borrador en captura de voucher"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[#6E6E73]" />
                            </button>
                          )}

                          {/* Contabilizar Borrador */}
                          {esBorrador && !isPeriodoCerrado && (
                            <button
                              type="button"
                              onClick={() => handleContabilizarAsientoId(a.id)}
                              className="p-1.5 bg-transparent hover:bg-emerald-500/[0.08] border border-black/[0.10] rounded-md text-emerald-700 cursor-pointer transition-colors"
                              title="Contabilizar directamente este borrador"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Anular con extorno */}
                          {esContabilizado && !isPeriodoCerrado && (
                            <button
                              type="button"
                              onClick={() => handleAnularAsiento(a.id, a.numero)}
                              className="p-1.5 bg-transparent hover:bg-red-500/[0.06] border border-black/[0.10] rounded-md text-red-700 cursor-pointer transition-colors"
                              title="Anular asiento con extorno inmutable"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Duplicar */}
                          <button
                            type="button"
                            onClick={() => handleDuplicarAsiento(a.id)}
                            className="p-1.5 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] rounded-md text-[#1D1D1F] cursor-pointer transition-colors"
                            title="Duplicar como nuevo borrador"
                          >
                            <Copy className="w-3.5 h-3.5 text-[#6E6E73]" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {listaAsientosFiltrados.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={4} className="text-right font-sans uppercase text-[11px] font-medium text-[#6E6E73]">
                    Totales del listado ({listaAsientosFiltrados.length} asientos):
                  </td>
                  <td className="text-right tabular-nums">{totalDebeLista.toFixed(2)}</td>
                  <td className="text-right tabular-nums">{totalHaberLista.toFixed(2)}</td>
                  <td colSpan={3}></td>
                </tr>
              </tfoot>
            )}
          </table>
          </div>
        </div>
      )}

      {/* Diálogo F2 de Catálogo PCGE */}
      <CatalogoCuentasDialog
        isOpen={isCatalogoOpen}
        onClose={() => setIsCatalogoOpen(false)}
        onSelectCuenta={handleSelectCuenta}
        empresaId={empresaId}
      />

      {/* Modal de Impresión Oficial en Formato Estándar */}
      {isPrintModalOpen && (
        <VisorReporteModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          definicion={definicionVoucherReporte}
        />
      )}
    </div>
  );
};
