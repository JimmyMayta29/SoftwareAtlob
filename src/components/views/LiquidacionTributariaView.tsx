import {useQuery} from '@tanstack/react-query';
import {asientosApi} from '../../api/asientosApi';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import {importeComprobanteSoles} from '../../utils/importesComprobante';
import React, { useState, useMemo, useEffect } from 'react';
import { apiClient } from '../../api/client';
import {
  Calculator,
  Printer,
  CheckCircle2,
  FileCheck,
  RefreshCw,
  ShieldAlert,
  History,
  Sliders,
  FileText,
  Layers,
  Info,
  Building2,
  Receipt,
  Coins,
  FileSpreadsheet
} from 'lucide-react';
import Decimal from 'decimal.js';
import { LiquidacionPDT621, EmpresaCliente, Comprobante } from '../../types';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';
import {
  exportarResumenPdt621EstandarPdf,
  descargarPdt621Excel,
  Pdt621ResumenPdfParams
} from '../../services/reports/formato_estandar/formatoEstandarEngine';

interface LiquidacionTributariaViewProps {
  liquidacion: LiquidacionPDT621;
  empresa: EmpresaCliente;
  compras: Comprobante[];
  ventas: Comprobante[];
  onUpdateSaldoAnterior: (nuevoSaldo: number) => void;
  periodo?: string;
  rolUsuario?: string;
}

type EstadoDeclaracionPdt621 = 'BORRADOR' | 'PRELIQUIDADO' | 'PRESENTADO' | 'SUSTITUIDA';
type PaginaVista = 'PAGINA_1' | 'PAGINA_2' | 'COMPLETO';

interface VersionHistoricaPdt621 {
  version: number;
  tipoDeclaracion: 'ORIGINAL' | 'RECTIFICATORIA';
  estado: EstadoDeclaracionPdt621;
  numeroOrden?: string;
  fechaPresentacion?: string;
  asientoNumero?: string;
  igvPorPagar: number;
  pagoCuentaRenta: number;
  totalDeudaTributaria: number;
}

export const LiquidacionTributariaView: React.FC<LiquidacionTributariaViewProps> = ({
  liquidacion,
  empresa,
  compras,
  ventas,
  onUpdateSaldoAnterior,
  periodo = '2026-09',
  rolUsuario = 'ADMIN_ESTUDIO',
}) => {
  const { success, error, info } = useToast();
  const esRolAuditor = rolUsuario === 'AUDITOR_REVISOR' || rolUsuario === 'AUDITOR';

  // Navegación de páginas oficiales (Pág 1, Pág 2, o Continuo)
  const [paginaActiva, setPaginaActiva] = useState<PaginaVista>('COMPLETO');
  const [panelParametrosAbierto, setPanelParametrosAbierto] = useState(false);

  // Estado del flujo de declaración PDT 621
  const [versionActual, setVersionActual] = useState<number>(1);
  const [tipoDeclaracion, setTipoDeclaracion] = useState<'ORIGINAL' | 'RECTIFICATORIA'>('ORIGINAL');
  const [estadoDeclaracion, setEstadoDeclaracion] = useState<EstadoDeclaracionPdt621>('BORRADOR');
  const [asientoDeterminacion, setAsientoDeterminacion] = useState<string | null>(null);
  const [numeroOrdenPresentado, setNumeroOrdenPresentado] = useState<string>('');
  const [fechaPresentacionManual, setFechaPresentacionManual] = useState<string>('');
  const [historialVersiones, setHistorialVersiones] = useState<VersionHistoricaPdt621[]>([]);
  const [guardandoPdt, setGuardandoPdt] = useState(false);

  // Modal de presentación manual
  const [modalPresentarOpen, setModalPresentarOpen] = useState(false);
  const [inputNumeroOrden, setInputNumeroOrden] = useState('');
  const [inputFechaPresentacion, setInputFechaPresentacion] = useState(new Date().toISOString().slice(0, 10));

  const normalizarFechaIso = (val: string): string => {
    const clean = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
    const match = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (match) return `${match[3]}-${match[2]}-${match[1]}`;
    return new Date().toISOString().slice(0, 10);
  };

  // Hidratar estado persistido e historial (/api/tributos/pdt621)
  useEffect(() => {
    let cancelado = false;
    const cargarEstadoPersistido = async () => {
      if (!empresa?.id || !/^\d{4}-\d{2}$/.test(periodo)) return;
      try {
        const res: any = await apiClient.get('/tributos/pdt621', { params: { periodo } });
        if (cancelado) return;
        const payload = res?.data ?? res;
        const hist = Array.isArray(payload?.historial) ? payload.historial : [];
        if (hist.length > 0) {
          const mapeado: VersionHistoricaPdt621[] = hist.map((h: any) => ({
            version: Number(h.version || 1),
            tipoDeclaracion: h.esRectificatoria ? 'RECTIFICATORIA' : 'ORIGINAL',
            estado: (h.estado || 'BORRADOR') as EstadoDeclaracionPdt621,
            numeroOrden: h.numeroOrden || undefined,
            fechaPresentacion: h.fechaPresentacion || undefined,
            asientoNumero: h.asientoNumero || undefined,
            igvPorPagar: Number(h.igvPorPagar ?? h.totalDeudaIgv ?? 0),
            pagoCuentaRenta: Number(h.pagoCuentaRenta ?? 0),
            totalDeudaTributaria: Number(h.totalPagarSunat ?? h.totalDeudaTributaria ?? 0),
          }));
          setHistorialVersiones(mapeado);
          const vigente = hist[0];
          setVersionActual(Number(vigente.version || 1));
          setTipoDeclaracion(vigente.esRectificatoria ? 'RECTIFICATORIA' : 'ORIGINAL');
          setEstadoDeclaracion((vigente.estado || 'BORRADOR') as EstadoDeclaracionPdt621);
          setAsientoDeterminacion(vigente.asientoDeterminacionId || null);
          setNumeroOrdenPresentado(vigente.numeroOrden || '');
          setFechaPresentacionManual(vigente.fechaPresentacion || '');
        }
      } catch {
        // Mantiene cálculo local en curso si no existe declaración previa
      }
    };
    void cargarEstadoPersistido();
    return () => {
      cancelado = true;
    };
  }, [empresa?.id, periodo]);

  // Parámetros y tributos aplicables del mes
  const [regimenSeleccionado, setRegimenSeleccionado] = useState<string>(
    empresa.regimenTributario || 'MYPE_TRIBUTARIO'
  );

  // Parámetros numéricos editables con valores base
  const [saldoAnteriorInput, setSaldoAnteriorInput] = useState<string>(
    String(liquidacion.saldoFavorPeriodoAnterior || 0)
  );
  const [percepcionesPeriodoInput, setPercepcionesPeriodoInput] = useState<string>('0.00');
  const [percepcionesAnterioresInput, setPercepcionesAnterioresInput] = useState<string>('0.00');
  const [retencionesPeriodoInput, setRetencionesPeriodoInput] = useState<string>('0.00');
  const [retencionesAnterioresInput, setRetencionesAnterioresInput] = useState<string>('0.00');
  const [retencionesTerceraInput, setRetencionesTerceraInput] = useState<string>('0.00');
  const [retencionesTerceraAnterioresInput, setRetencionesTerceraAnterioresInput] = useState<string>('0.00');
  const [compensacionExportadorInput, setCompensacionExportadorInput] = useState<string>('0.00');
  const [itanInput, setItanInput] = useState<string>('0.00');
  const [pagosPreviosIgvInput, setPagosPreviosIgvInput] = useState<string>('0.00');
  const [pagosPreviosRentaInput, setPagosPreviosRentaInput] = useState<string>('0.00');
  const [interesMoratorioIgvInput, setInteresMoratorioIgvInput] = useState<string>('0.00');
  const [interesMoratorioRentaInput, setInteresMoratorioRentaInput] = useState<string>('0.00');

  // Compras y Ventas especiales
  const [ventasLey31556Input, setVentasLey31556Input] = useState<string>('0.00');
  const [ventasExportacionFactInput, setVentasExportacionFactInput] = useState<string>('0.00');
  const [ventasExportacionEmbInput, setVentasExportacionEmbInput] = useState<string>('0.00');
  const [ventasNoGravadasInput, setVentasNoGravadasInput] = useState<string>('0.00');
  const [comprasLey31556Input, setComprasLey31556Input] = useState<string>('0.00');
  const [comprasUsoComunBaseInput, setComprasUsoComunBaseInput] = useState<string>('0.00');
  const [comprasNoGravadasInput, setComprasNoGravadasInput] = useState<string>('0.00');
  const [comprasInternasNoGravadasInput, setComprasInternasNoGravadasInput] = useState<string>('0.00');
  const [proporcionProrrataPct, setProporcionProrrataPct] = useState<string>('100.00');
  const [coeficienteRentaInput, setCoeficienteRentaInput] = useState<string>(
    empresa.regimenTributario === 'REGIMEN_GENERAL' ? '0.0150' : '0.0000'
  );
  const [saldoFavorRentaAnteriorInput, setSaldoFavorRentaAnteriorInput] = useState<string>('0.00');

  // Cálculos de Casillas SUNAT Oficiales (Pág. 1 y Pág. 2)
  const calculo = useMemo(() => {
    const tasaIgvGeneral = new Decimal('0.18');
    const tasaIgvEspecial = new Decimal('0.10'); // Ley 31556

    // Notas de crédito emitidas (ventas)
    const ncVentas = ventas.filter((v) => v.tipoDoc === '07' && v.estadoSunat !== 'ANULADO');
    const cas102 = ncVentas
      .reduce((acc, v) => acc.plus(new Decimal(Math.abs(importeComprobanteSoles(v,Number(v.baseImponibleGravada || 0))))), new Decimal(0))
      .toDecimalPlaces(2);
    const cas103 = ncVentas
      .reduce((acc, v) => acc.plus(new Decimal(Math.abs(importeComprobanteSoles(v,Number(v.igv || 0))))), new Decimal(0))
      .toDecimalPlaces(2);

    // =========================================================================
    // 1. IGV VENTAS (Pág. 1)
    // =========================================================================
    const cas100 = new Decimal(liquidacion.ventasNetasGravadas || 0).plus(cas102).toDecimalPlaces(2);
    const cas101 = new Decimal(liquidacion.debitoFiscalIgv || 0).plus(cas103).toDecimalPlaces(2);

    const cas154 = new Decimal(ventasLey31556Input || '0').toDecimalPlaces(2);
    const cas155 = cas154.mul(tasaIgvEspecial).toDecimalPlaces(2);

    const cas160 = new Decimal(0);
    const cas161 = new Decimal(0);
    const cas162 = new Decimal(0);
    const cas163 = new Decimal(0);

    const cas106 = new Decimal(ventasExportacionFactInput || '0').toDecimalPlaces(2);
    const cas127 = new Decimal(ventasExportacionEmbInput || '0').toDecimalPlaces(2);
    const cas105 = new Decimal(ventasNoGravadasInput || '0').toDecimalPlaces(2);
    const cas109 = new Decimal(0);
    const cas112 = new Decimal(0);

    // Casilla 131: Total Débito Fiscal
    const cas131 = Decimal.max(0, cas101.plus(cas155).minus(cas103)).toDecimalPlaces(2);

    // =========================================================================
    // 2. IGV COMPRAS (Pág. 1)
    // =========================================================================
    const cas107 = new Decimal(liquidacion.comprasNetasGravadas || 0).toDecimalPlaces(2);
    const cas108 = new Decimal(liquidacion.creditoFiscalIgv || 0).toDecimalPlaces(2);

    const cas156 = new Decimal(comprasLey31556Input || '0').toDecimalPlaces(2);
    const cas157 = cas156.mul(tasaIgvEspecial).toDecimalPlaces(2);

    const cas110 = new Decimal(comprasUsoComunBaseInput || '0').toDecimalPlaces(2);
    const pctProrrata = Decimal.min(100, Decimal.max(0, new Decimal(proporcionProrrataPct || '100')));
    const cas173 = pctProrrata.div(100).toDecimalPlaces(4);
    const cas111 = cas110.mul(tasaIgvGeneral).mul(cas173).toDecimalPlaces(2);

    const cas113 = new Decimal(comprasNoGravadasInput || '0').toDecimalPlaces(2);
    const cas114 = new Decimal(0);
    const cas115 = new Decimal(0);
    const cas116 = new Decimal(0);
    const cas117 = new Decimal(0);
    const cas119 = new Decimal(0);
    const cas120 = new Decimal(comprasInternasNoGravadasInput || '0').toDecimalPlaces(2);
    const cas122 = new Decimal(0);

    // Casilla 178: Total Crédito Fiscal
    const cas178 = cas108.plus(cas157).plus(cas111).plus(cas115).plus(cas117).toDecimalPlaces(2);
    const cas172 = new Decimal(0); // Crédito Fiscal Especial

    // =========================================================================
    // 3. IVAP (Pág. 1)
    // =========================================================================
    const cas340 = new Decimal(0);
    const cas341 = new Decimal(0);
    const cas182 = new Decimal(0);

    // =========================================================================
    // 4. RENTA (Pág. 1)
    // =========================================================================
    const cas301 = Decimal.max(0, cas100.plus(cas154).minus(cas102)).toDecimalPlaces(2);
    const coefInput = Decimal.max(0, new Decimal(coeficienteRentaInput || '0'));
    let tasaRentaFraccion = new Decimal('0.01');
    let pctRentaAplicado = new Decimal('1.00');

    if (regimenSeleccionado === 'REGIMEN_GENERAL') {
      const tasaMinRg = new Decimal('0.015');
      tasaRentaFraccion = Decimal.max(tasaMinRg, coefInput);
      pctRentaAplicado = tasaRentaFraccion.mul(100);
    } else if (regimenSeleccionado === 'REGIMEN_ESPECIAL') {
      tasaRentaFraccion = new Decimal('0.015');
      pctRentaAplicado = new Decimal('1.50');
    } else if (regimenSeleccionado === 'NRUS') {
      tasaRentaFraccion = new Decimal(0);
      pctRentaAplicado = new Decimal(0);
    } else {
      tasaRentaFraccion = new Decimal('0.01');
      pctRentaAplicado = new Decimal('1.00');
    }

    const cas380 = coefInput.toDecimalPlaces(4);
    const cas315 = pctRentaAplicado.toDecimalPlaces(2);
    const cas894 = tasaRentaFraccion.toDecimalPlaces(4);

    const cas312 =
      regimenSeleccionado === 'NRUS'
        ? cas301.lte(5000)
          ? new Decimal(20)
          : new Decimal(50)
        : cas301.mul(tasaRentaFraccion).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const cas336 = new Decimal(0);

    // =========================================================================
    // 5. DETERMINACIÓN DE LA DEUDA (Pág. 2)
    // =========================================================================
    // Fila 1: Impuesto Resultante o Saldo a Favor
    const cas140 = cas131.minus(cas178).toDecimalPlaces(2); // IGV (>0 impuesto, <0 saldo a favor)
    const cas353 = cas341.minus(cas182).toDecimalPlaces(2); // IVAP
    const cas302 = cas312; // RENTA

    // Fila 2: Saldo a Favor del Período anterior
    const cas145 = Decimal.max(0, new Decimal(saldoAnteriorInput || '0')).toDecimalPlaces(2);
    const cas351 = new Decimal(0);
    const cas303 = Decimal.max(0, new Decimal(saldoFavorRentaAnteriorInput || '0')).toDecimalPlaces(2);

    // Fila 3: Tributo a Pagar o Saldo a Favor
    let cas184 = new Decimal(0);
    if (cas140.gte(0)) {
      cas184 = cas140.minus(cas145).toDecimalPlaces(2);
    } else {
      cas184 = cas140.minus(cas145).toDecimalPlaces(2); // Saldo a favor negativo acumulado
    }
    const cas352 = cas353.minus(cas351).toDecimalPlaces(2);
    const cas304 = Decimal.max(0, cas302.minus(cas303)).toDecimalPlaces(2);

    // Fila 4 a 6: Percepciones
    const cas171 = Decimal.max(0, new Decimal(percepcionesPeriodoInput || '0')).toDecimalPlaces(2);
    const cas168 = Decimal.max(0, new Decimal(percepcionesAnterioresInput || '0')).toDecimalPlaces(2);
    const totalPercepciones = cas171.plus(cas168);

    // Fila 7 a 9: Retenciones
    const cas179 = Decimal.max(0, new Decimal(retencionesPeriodoInput || '0')).toDecimalPlaces(2);
    const cas176 = Decimal.max(0, new Decimal(retencionesAnterioresInput || '0')).toDecimalPlaces(2);
    const totalRetenciones = cas179.plus(cas176);

    // Aplicación de percepciones y retenciones sobre IGV por pagar (si cas184 > 0)
    let remanentePorPagar = Decimal.max(0, cas184);
    const percepcionesAplicadas = Decimal.min(remanentePorPagar, totalPercepciones);
    remanentePorPagar = remanentePorPagar.minus(percepcionesAplicadas);
    const retencionesAplicadas = Decimal.min(remanentePorPagar, totalRetenciones);
    remanentePorPagar = remanentePorPagar.minus(retencionesAplicadas);

    const cas164 = totalPercepciones.minus(percepcionesAplicadas).toDecimalPlaces(2); // Percepciones no aplicadas
    const cas165 = totalRetenciones.minus(retencionesAplicadas).toDecimalPlaces(2);   // Retenciones no aplicadas

    // Renta Retenciones de Tercera e ITAN
    const cas326 = Decimal.max(0, new Decimal(retencionesTerceraInput || '0')).toDecimalPlaces(2);
    const cas327 = Decimal.max(0, new Decimal(retencionesTerceraAnterioresInput || '0')).toDecimalPlaces(2);
    const cas347 = new Decimal(0);
    const cas305 = Decimal.max(0, new Decimal(compensacionExportadorInput || '0')).toDecimalPlaces(2);
    const cas328 = Decimal.max(0, new Decimal(itanInput || '0')).toDecimalPlaces(2);

    // Sub Total (Fila 14)
    const cas681 = remanentePorPagar.toDecimalPlaces(2);
    const cas683 = Decimal.max(0, cas352).toDecimalPlaces(2);
    const deduccionesRenta = cas326.plus(cas327).plus(cas305).plus(cas328);
    const cas682 = Decimal.max(0, cas304.minus(deduccionesRenta)).toDecimalPlaces(2);

    // Pagos previos e intereses (Filas 15 y 16)
    const cas185 = Decimal.max(0, new Decimal(pagosPreviosIgvInput || '0')).toDecimalPlaces(2);
    const cas342 = new Decimal(0);
    const cas317 = Decimal.max(0, new Decimal(pagosPreviosRentaInput || '0')).toDecimalPlaces(2);

    const cas187 = Decimal.max(0, new Decimal(interesMoratorioIgvInput || '0')).toDecimalPlaces(2);
    const cas343 = new Decimal(0);
    const cas319 = Decimal.max(0, new Decimal(interesMoratorioRentaInput || '0')).toDecimalPlaces(2);

    // Total Deuda Tributaria (Fila 17)
    const cas188 = Decimal.max(0, cas681.minus(cas185)).plus(cas187).toDecimalPlaces(2);
    const cas344 = Decimal.max(0, cas683.minus(cas342)).plus(cas343).toDecimalPlaces(2);
    const cas324 = Decimal.max(0, cas682.minus(cas317)).plus(cas319).toDecimalPlaces(2);

    // Saldo a favor arrastrable al mes siguiente (si cas184 es negativo)
    const saldoFavorArrastrable = cas184.lt(0) ? cas184.abs().toDecimalPlaces(2) : new Decimal(0);

    const totalDeudaGeneral = cas188.plus(cas324).plus(cas344).toDecimalPlaces(2);

    // Lista estructurada para PDF oficial
    const listaPdf = [
      { seccion: 'IGV VENTAS', casillaBase: '100', montoBase: cas100.toNumber(), casillaTributo: '101', concepto: 'Ventas Netas Gravadas', montoTributo: cas101.toNumber(), enteroSunat: Math.round(cas101.toNumber()) },
      { seccion: 'IGV VENTAS', casillaBase: '154', montoBase: cas154.toNumber(), casillaTributo: '155', concepto: 'Ventas Netas Gravadas Ley N° 31556 y modif.', montoTributo: cas155.toNumber(), enteroSunat: Math.round(cas155.toNumber()) },
      { seccion: 'IGV VENTAS', casillaBase: '102', montoBase: cas102.toNumber(), casillaTributo: '103', concepto: '(-) Descuentos concedidos y/o devoluciones de ventas', montoTributo: cas103.toNumber(), enteroSunat: Math.round(cas103.toNumber()) },
      { seccion: 'IGV VENTAS', casillaBase: '—', montoBase: null, casillaTributo: '131', concepto: 'TOTAL DÉBITO FISCAL DEL PERÍODO', montoTributo: cas131.toNumber(), enteroSunat: Math.round(cas131.toNumber()) },
      { seccion: 'IGV COMPRAS', casillaBase: '107', montoBase: cas107.toNumber(), casillaTributo: '108', concepto: 'Compras netas destinada a vtas gravadas exclusivas', montoTributo: cas108.toNumber(), enteroSunat: Math.round(cas108.toNumber()) },
      { seccion: 'IGV COMPRAS', casillaBase: '156', montoBase: cas156.toNumber(), casillaTributo: '157', concepto: 'Compras Netas destinadas a vtas gravadas Ley N° 31556', montoTributo: cas157.toNumber(), enteroSunat: Math.round(cas157.toNumber()) },
      { seccion: 'IGV COMPRAS', casillaBase: '110', montoBase: cas110.toNumber(), casillaTributo: '111', concepto: 'Compras netas destinada a vtas gravadas y no gravadas', montoTributo: cas111.toNumber(), enteroSunat: Math.round(cas111.toNumber()) },
      { seccion: 'IGV COMPRAS', casillaBase: '120', montoBase: cas120.toNumber(), casillaTributo: '—', concepto: 'Compras internas no gravadas', montoTributo: 0, enteroSunat: 0 },
      { seccion: 'IGV COMPRAS', casillaBase: '—', montoBase: null, casillaTributo: '178', concepto: 'TOTAL CRÉDITO FISCAL DEL PERÍODO', montoTributo: cas178.toNumber(), enteroSunat: Math.round(cas178.toNumber()) },
      { seccion: 'DETERMINACIÓN', casillaBase: '—', montoBase: null, casillaTributo: '140', concepto: 'Impuesto Resultante o Saldo a Favor', montoTributo: cas140.toNumber(), enteroSunat: Math.round(cas140.toNumber()) },
      { seccion: 'DETERMINACIÓN', casillaBase: '—', montoBase: null, casillaTributo: '145', concepto: 'Saldo a Favor del Período anterior', montoTributo: cas145.toNumber(), enteroSunat: Math.round(cas145.toNumber()) },
      { seccion: 'DETERMINACIÓN', casillaBase: '—', montoBase: null, casillaTributo: '184', concepto: 'Tributo a Pagar o Saldo a Favor', montoTributo: cas184.toNumber(), enteroSunat: Math.round(cas184.toNumber()) },
      { seccion: 'DETERMINACIÓN', casillaBase: '—', montoBase: null, casillaTributo: '171', concepto: 'Percepciones declaradas en el período', montoTributo: cas171.toNumber(), enteroSunat: Math.round(cas171.toNumber()) },
      { seccion: 'DETERMINACIÓN', casillaBase: '—', montoBase: null, casillaTributo: '168', concepto: 'Saldo de percepciones de períodos anteriores', montoTributo: cas168.toNumber(), enteroSunat: Math.round(cas168.toNumber()) },
      { seccion: 'DETERMINACIÓN', casillaBase: '—', montoBase: null, casillaTributo: '164', concepto: 'Saldo de percepciones no aplicadas', montoTributo: cas164.toNumber(), enteroSunat: Math.round(cas164.toNumber()) },
      { seccion: 'DETERMINACIÓN', casillaBase: '—', montoBase: null, casillaTributo: '188', concepto: 'TOTAL DEUDA TRIBUTARIA IGV POR PAGAR', montoTributo: cas188.toNumber(), enteroSunat: Math.round(cas188.toNumber()) },
      { seccion: 'RENTA', casillaBase: '301', montoBase: cas301.toNumber(), casillaTributo: '312', concepto: 'Ingresos Netos Mensuales — Renta 3ra', montoTributo: cas312.toNumber(), enteroSunat: Math.round(cas312.toNumber()) },
      { seccion: 'RENTA', casillaBase: '—', montoBase: null, casillaTributo: '304', concepto: 'TOTAL DEUDA PAGO A CUENTA RENTA', montoTributo: cas324.toNumber(), enteroSunat: Math.round(cas324.toNumber()) }
    ];

    return {
      cas100, cas101, cas154, cas155, cas102, cas103, cas160, cas161, cas162, cas163,
      cas106, cas127, cas105, cas109, cas112, cas131,
      cas107, cas108, cas156, cas157, cas110, cas111, cas113, cas114, cas115, cas116, cas117, cas119,
      cas120, cas122, cas178, cas172, cas173,
      cas340, cas341, cas182, cas353, cas351, cas352, cas347, cas683, cas342, cas343, cas344,
      cas301, cas380, cas315, cas894, cas312, cas336, cas302, cas303, cas304, cas326, cas327, cas305, cas328, cas682, cas317, cas319, cas324,
      cas140, cas145, cas184, cas171, cas168, cas164, cas179, cas176, cas165, cas681, cas185, cas187, cas188,
      saldoFavorArrastrable,
      totalDeudaGeneral,
      listaPdf
    };
  }, [
    liquidacion,
    ventas,
    compras,
    ventasLey31556Input,
    ventasExportacionFactInput,
    ventasExportacionEmbInput,
    ventasNoGravadasInput,
    comprasLey31556Input,
    comprasUsoComunBaseInput,
    comprasNoGravadasInput,
    comprasInternasNoGravadasInput,
    proporcionProrrataPct,
    coeficienteRentaInput,
    regimenSeleccionado,
    saldoAnteriorInput,
    saldoFavorRentaAnteriorInput,
    percepcionesPeriodoInput,
    percepcionesAnterioresInput,
    retencionesPeriodoInput,
    retencionesAnterioresInput,
    retencionesTerceraInput,
    retencionesTerceraAnterioresInput,
    compensacionExportadorInput,
    itanInput,
    pagosPreviosIgvInput,
    pagosPreviosRentaInput,
    interesMoratorioIgvInput,
    interesMoratorioRentaInput,
  ]);

  // Formateador estándar de montos
  const fmt = (num: Decimal | number | undefined, mostrarCero = true): string => {
    if (num === undefined || num === null) return '';
    const val = typeof num === 'number' ? new Decimal(num) : num;
    if (val.isZero() && !mostrarCero) return '';
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val.toNumber());
  };

  const fmtRatio = (num: Decimal | number | undefined): string => {
    if (num === undefined || num === null) return '';
    const val = typeof num === 'number' ? new Decimal(num) : num;
    return val.toFixed(4);
  };

  const handleApplySaldoAnterior = () => {
    const val = parseFloat(saldoAnteriorInput) || 0;
    onUpdateSaldoAnterior(val);
  };

  const [revisando,revisar]=useState(false);
  const comprobacion=useQuery({
    queryKey:['asiento-pdt621',empresa.id,periodo,asientoDeterminacion],
    enabled:!!asientoDeterminacion && /^[a-f0-9-]{36}$/i.test(asientoDeterminacion),
    queryFn:()=>asientosApi.obtener(asientoDeterminacion!),retry:false,gcTime:0
  });
  const registro=comprobacion.data;
  const asientoReal=registro && registro.empresaId===empresa.id && registro.id===asientoDeterminacion &&
    (registro.periodoCodigo||registro.fecha?.slice(0,7))===periodo?registro:undefined;
  const [viendoAsiento,verAsiento]=useState(false);
  const handlePreliquidar = async () => {
    if (esRolAuditor) {
      error('PERMISO_DENEGADO: El rol AUDITOR solo tiene permisos de lectura.', 'Acceso Restringido');
      return;
    }
    setGuardandoPdt(true);
    try {
      const regimenValido = ['MYPE_TRIBUTARIO', 'REGIMEN_GENERAL', 'REGIMEN_ESPECIAL', 'NRUS'].includes(regimenSeleccionado)
        ? regimenSeleccionado
        : 'MYPE_TRIBUTARIO';
      const res: any = await apiClient.post('/tributos/pdt621/preliquidar', {
        periodo,
        saldoAnteriorAFavor: Math.max(0, Number(saldoAnteriorInput) || 0),
        retencionesPeriodo: Math.max(0, Number(retencionesPeriodoInput) || 0),
        percepcionesPeriodo: Math.max(0, Number(percepcionesPeriodoInput) || 0),
        regimenOverride: regimenValido,
        coeficienteRentaOverride: Math.min(1, Math.max(0, (Number(coeficienteRentaInput) || 1) / 100)),
        saldoFavorRentaAnterior: Math.max(0, Number(saldoFavorRentaAnteriorInput) || 0),
        porcentajeProrrataOverride: Math.min(100, Math.max(0, Number(proporcionProrrataPct) || 100)),
      });
      const data = res?.data ?? res;
      const numeroVoucher = data?.asientoDeterminacionId || null;
      setEstadoDeclaracion('PRELIQUIDADO');
      setAsientoDeterminacion(numeroVoucher);
      success(
        `Declaración PDT 621 (${periodo} v${data?.version || versionActual}) guardada. ${numeroVoucher?'Consulta el asiento vinculado.':'Referencia del asiento pendiente de verificar.'} Sin envío a SUNAT.`,
        'Cálculo registrado'
      );
    } catch (err: any) {
      error(err?.message || 'Error al persistir la preliquidación PDT 621.', 'Error PDT 621');
    } finally {
      setGuardandoPdt(false);
    }
  };

  const handleConfirmarPresentacion = async () => {
    if (!inputNumeroOrden.trim() || !inputFechaPresentacion.trim()) {
      error('Ingrese el Número de Orden SUNAT y la Fecha de Presentación.', 'Datos Requeridos');
      return;
    }
    setGuardandoPdt(true);
    try {
      const fechaIso = normalizarFechaIso(inputFechaPresentacion);
      await apiClient.post('/tributos/pdt621/presentar', {
        periodo,
        numeroOrden: inputNumeroOrden.trim(),
        fechaPresentacion: fechaIso,
      });
      setEstadoDeclaracion('PRESENTADO');
      setNumeroOrdenPresentado(inputNumeroOrden.trim());
      setFechaPresentacionManual(fechaIso);
      setModalPresentarOpen(false);
      success(
        `Declaración PDT 621 guardada como PRESENTADA (N° Orden ${inputNumeroOrden.trim()}).`,
        'Declaración Presentada'
      );
    } catch (err: any) {
      error(err?.message || 'Error registrando presentación PDT 621 en el servidor.', 'Error PDT 621');
    } finally {
      setGuardandoPdt(false);
    }
  };

  const handleGenerarRectificatoria = async () => {
    if (esRolAuditor) {
      error('PERMISO_DENEGADO: El rol AUDITOR no puede generar rectificatorias.', 'Acceso Restringido');
      return;
    }
    setGuardandoPdt(true);
    try {
      const res: any = await apiClient.post('/tributos/pdt621/rectificar', {
        periodo,
        motivoRectificatoria: `Rectificatoria iniciada desde PDT 621 período ${periodo}`,
        saldoAnteriorAFavor: Math.max(0, Number(saldoAnteriorInput) || 0),
        retencionesPeriodo: Math.max(0, Number(retencionesPeriodoInput) || 0),
        percepcionesPeriodo: Math.max(0, Number(percepcionesPeriodoInput) || 0),
      });
      const data = res?.data ?? res;
      setHistorialVersiones((prev) => [
        {
          version: versionActual,
          tipoDeclaracion,
          estado: 'SUSTITUIDA',
          numeroOrden: numeroOrdenPresentado || undefined,
          fechaPresentacion: fechaPresentacionManual || undefined,
          asientoNumero: asientoReal?.numero || undefined,
          igvPorPagar: calculo.cas188.toNumber(),
          pagoCuentaRenta: calculo.cas324.toNumber(),
          totalDeudaTributaria: calculo.totalDeudaGeneral.toNumber(),
        },
        ...prev,
      ]);
      const nuevaVer = Number(data?.version || versionActual + 1);
      setVersionActual(nuevaVer);
      setTipoDeclaracion('RECTIFICATORIA');
      setEstadoDeclaracion((data?.estado || 'BORRADOR') as EstadoDeclaracionPdt621);
      setAsientoDeterminacion(data?.asientoDeterminacionId || null);
      setNumeroOrdenPresentado('');
      setFechaPresentacionManual('');
      info(`Declaración Rectificatoria v${nuevaVer} registrada.`, 'Rectificatoria');
    } catch (err: any) {
      error(err?.message || 'Error generando rectificatoria PDT 621.', 'Error PDT 621');
    } finally {
      setGuardandoPdt(false);
    }
  };

  const construirParamsPdt621 = (): Pdt621ResumenPdfParams => ({
    empresa: {
      razonSocial: empresa.razonSocial,
      ruc: empresa.ruc,
      direccion: empresa.direccionFiscal,
      regimenTributario: regimenSeleccionado,
    },
    periodo,
    version: versionActual,
    esRectificatoria: tipoDeclaracion === 'RECTIFICATORIA',
    estado: estadoDeclaracion,
    numeroOrden: numeroOrdenPresentado || null,
    fechaPresentacion: fechaPresentacionManual || null,
    asientoNumero: asientoReal?.numero || null,
    totalDeudaIgv: calculo.cas188.toNumber(),
    nuevoSaldoFavorIgv: calculo.saldoFavorArrastrable.toNumber(),
    pagoCuentaRenta: calculo.cas324.toNumber(),
    totalPagarSunat: calculo.totalDeudaGeneral.toNumber(),
    filasCasillas: calculo.listaPdf,
    casillasOficiales: {
      cas100: calculo.cas100.toNumber(), cas101: calculo.cas101.toNumber(),
      cas154: calculo.cas154.toNumber(), cas155: calculo.cas155.toNumber(),
      cas102: calculo.cas102.toNumber(), cas103: calculo.cas103.toNumber(),
      cas160: calculo.cas160.toNumber(), cas161: calculo.cas161.toNumber(),
      cas162: calculo.cas162.toNumber(), cas163: calculo.cas163.toNumber(),
      cas106: calculo.cas106.toNumber(), cas127: calculo.cas127.toNumber(),
      cas105: calculo.cas105.toNumber(), cas109: calculo.cas109.toNumber(), cas112: calculo.cas112.toNumber(),
      cas131: calculo.cas131.toNumber(),
      cas107: calculo.cas107.toNumber(), cas108: calculo.cas108.toNumber(),
      cas156: calculo.cas156.toNumber(), cas157: calculo.cas157.toNumber(),
      cas110: calculo.cas110.toNumber(), cas111: calculo.cas111.toNumber(), cas113: calculo.cas113.toNumber(),
      cas114: calculo.cas114.toNumber(), cas115: calculo.cas115.toNumber(),
      cas116: calculo.cas116.toNumber(), cas117: calculo.cas117.toNumber(), cas119: calculo.cas119.toNumber(),
      cas120: calculo.cas120.toNumber(), cas122: calculo.cas122.toNumber(),
      cas178: calculo.cas178.toNumber(), cas172: calculo.cas172.toNumber(), cas173: calculo.cas173.toNumber(),
      cas340: calculo.cas340.toNumber(), cas341: calculo.cas341.toNumber(), cas182: calculo.cas182.toNumber(),
      cas301: calculo.cas301.toNumber(), cas312: calculo.cas312.toNumber(),
      cas380: calculo.cas380.toNumber(), cas315: calculo.cas315.toNumber(), cas894: calculo.cas894.toNumber(), cas336: calculo.cas336.toNumber(),
      cas140: calculo.cas140.toNumber(), cas353: calculo.cas353.toNumber(), cas302: calculo.cas302.toNumber(),
      cas145: calculo.cas145.toNumber(), cas351: calculo.cas351.toNumber(), cas303: calculo.cas303.toNumber(),
      cas184: calculo.cas184.toNumber(), cas352: calculo.cas352.toNumber(), cas304: calculo.cas304.toNumber(),
      cas171: calculo.cas171.toNumber(), cas168: calculo.cas168.toNumber(), cas164: calculo.cas164.toNumber(),
      cas179: calculo.cas179.toNumber(), cas176: calculo.cas176.toNumber(), cas165: calculo.cas165.toNumber(),
      cas326: calculo.cas326.toNumber(), cas327: calculo.cas327.toNumber(),
      cas347: calculo.cas347.toNumber(), cas305: calculo.cas305.toNumber(),
      cas328: calculo.cas328.toNumber(),
      cas681: calculo.cas681.toNumber(), cas683: calculo.cas683.toNumber(), cas682: calculo.cas682.toNumber(),
      cas185: calculo.cas185.toNumber(), cas342: calculo.cas342.toNumber(), cas317: calculo.cas317.toNumber(),
      cas187: calculo.cas187.toNumber(), cas343: calculo.cas343.toNumber(), cas319: calculo.cas319.toNumber(),
      cas188: calculo.cas188.toNumber(), cas344: calculo.cas344.toNumber(), cas324: calculo.cas324.toNumber(),
      saldoFavorArrastrable: calculo.saldoFavorArrastrable.toNumber(),
      totalDeudaGeneral: calculo.totalDeudaGeneral.toNumber(),
    },
  });

  const handleImprimirResumenPdf = () => {
    exportarResumenPdt621EstandarPdf(construirParamsPdt621());
    success('Declaración PDT 621 exportada en PDF A4 Oficial (2 páginas idénticas al sistema).', 'PDF Generado');
  };

  const handleExportarExcelPdt621 = async () => {
    try {
      await descargarPdt621Excel(construirParamsPdt621());
      success('Declaración PDT 621 exportada a Excel (.xlsx) con formato oficial de 2 páginas.', 'Excel Generado');
    } catch (err: any) {
      error(`No se pudo generar el archivo Excel: ${err?.message || 'error interno'}`, 'Error de Exportación');
    }
  };

  // Componente de Casilla con Borde Fino
  const CeldaCasilla: React.FC<{
    casilla?: string;
    monto?: Decimal | number;
    ratio?: Decimal | number;
    esNegativo?: boolean;
    destacado?: boolean;
    editable?: boolean;
    valueInput?: string;
    onChangeInput?: (val: string) => void;
  }> = ({ casilla, monto, ratio, esNegativo, destacado, editable, valueInput, onChangeInput }) => {
    return (
      <div className="flex items-center w-full h-[26px] border border-black/[0.10] bg-[#FFFFFF] rounded-md overflow-hidden">
        {casilla ? (
          <div className="w-9 h-full flex items-center justify-center font-mono text-[10px] font-medium text-[#6E6E73] bg-[#FAFAFB] border-r border-black/[0.08] shrink-0 select-none">
            {casilla}
          </div>
        ) : (
          <div className="w-9 h-full bg-[#FAFAFB] border-r border-black/[0.06] shrink-0" />
        )}

        <div className="flex-1 h-full flex items-center justify-end px-2 font-mono tabular-nums text-[11px]">
          {editable ? (
            <input
              type="number"
              step="0.01"
              value={valueInput || ''}
              onChange={(e) => onChangeInput?.(e.target.value)}
              disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
              className="w-full h-full text-right font-mono tabular-nums text-[11px] font-medium text-[#1D1D1F] bg-[#FFFFFF] focus:outline-none"
              placeholder="0.00"
            />
          ) : (
            <span
              className={`truncate ${
                esNegativo
                  ? 'text-[#B91C1C] font-semibold'
                  : destacado
                  ? 'text-[#1D1D1F] font-semibold'
                  : 'text-[#1D1D1F] font-normal'
              }`}
            >
              {ratio !== undefined ? fmtRatio(ratio) : fmt(monto, false)}
            </span>
          )}
        </div>
      </div>
    );
  };

  // Componente de Encabezado Oficial SUNAT PDT 621 (Idéntico a PDF)
  const EncabezadoOficialSunat: React.FC<{ paginaNum: number }> = ({ paginaNum }) => (
    <div className="border border-black/[0.08] bg-[#FFFFFF] rounded-lg mb-4 text-[#1D1D1F] overflow-hidden">
      <div className="grid grid-cols-12 divide-x divide-black/[0.08]">
        {/* Columna Izquierda: Logo SUNAT y 0621 */}
        <div className="col-span-3 p-3 flex flex-col justify-between items-center text-center bg-[#FAFAFB]">
          <div>
            <span className="text-base font-semibold tracking-tight block text-[#1D1D1F]">SUNAT</span>
            <span className="text-[10px] font-medium tracking-tight text-[#6E6E73] block">
              DECLARACIÓN PAGO
            </span>
          </div>
          <div className="text-2xl font-semibold font-mono tracking-widest text-[#1D1D1F] my-1">
            0621
          </div>
        </div>

        {/* Columna Centro: Metadatos de la Declaración */}
        <div className="col-span-7 flex flex-col">
          <div className="py-1.5 px-3 text-center border-b border-black/[0.08] bg-[#FFFFFF] font-semibold text-xs tracking-wide text-[#1D1D1F]">
            PDT IGV - RENTA MENSUAL
          </div>
          <div className="p-2.5 grid grid-cols-12 gap-y-1.5 gap-x-2 text-[11px]">
            <div className="col-span-2 font-medium text-[#6E6E73]">RUC</div>
            <div className="col-span-10 font-mono font-medium text-[#1D1D1F]">{empresa.ruc}</div>

            <div className="col-span-2 font-medium text-[#6E6E73]">Razón Social</div>
            <div className="col-span-10 font-medium text-[#1D1D1F] truncate" title={empresa.razonSocial}>
              {empresa.razonSocial}
            </div>

            <div className="col-span-2 font-medium text-[#6E6E73]">N° de Orden</div>
            <div className="col-span-4 font-mono font-medium text-[#1D1D1F]">
              {numeroOrdenPresentado || 'Pendiente'}
            </div>
            <div className="col-span-3 font-medium text-[#6E6E73]">Período</div>
            <div className="col-span-3 font-mono font-medium text-[#1D1D1F]">{periodo.replace('-', '')}</div>

            <div className="col-span-2 font-medium text-[#6E6E73]">Declaración</div>
            <div className="col-span-4 font-medium text-[#1D1D1F]">
              {tipoDeclaracion === 'ORIGINAL' ? 'Original' : 'Rectificatoria'}
            </div>
            <div className="col-span-3 font-medium text-[#6E6E73]">F. Presentación</div>
            <div className="col-span-3 font-mono font-medium text-[#1D1D1F]">
              {fechaPresentacionManual || 'Pendiente'}
            </div>

            <div className="col-span-2 font-medium text-[#6E6E73]">Moneda</div>
            <div className="col-span-4 font-medium text-[#1D1D1F]">Soles</div>
            <div className="col-span-3 font-medium text-[#6E6E73]">Estado</div>
            <div className="col-span-3 font-medium text-[#1D1D1F]">{estadoDeclaracion} (v{versionActual})</div>
          </div>
        </div>

        {/* Columna Derecha: Copia para contribuyente */}
        <div className="col-span-2 p-2.5 flex flex-col justify-between items-center text-center bg-[#FAFAFB]">
          <div className="text-[10px] font-medium text-[#6E6E73]">Copia para el contribuyente</div>
          <div className="text-[11px] font-mono font-medium text-[#1D1D1F] mt-2">
            (Pag. {paginaNum})
          </div>
          <div className="text-[9px] font-mono text-[#6E6E73] mt-2">
            ATLOB ERP
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#1D1D1F]">
      {/* ========================================================================= */}
      {/* 1. BARRA SUPERIOR DE HERRAMIENTAS Y ACCIONES                              */}
      {/* ========================================================================= */}
      <BarraHerramientasLocal
        titulo={`Declaración Mensual IGV - Renta (PDT 621) — Período ${periodo}`}

        acciones={[
          {
            id: 'btn-preliquidar',
            label: 'Revisar cálculo',
            icono: Calculator,
            primario: estadoDeclaracion === 'BORRADOR',
            secundaria: estadoDeclaracion !== 'BORRADOR',
            disabled: estadoDeclaracion !== 'BORRADOR' || esRolAuditor,
            onClick: ()=>revisar(true),
          },
          {
            id: 'btn-presentar',
            label: 'Registrar constancia de presentación',
            icono: FileCheck,
            primario: estadoDeclaracion === 'PRELIQUIDADO',
            secundaria: estadoDeclaracion !== 'PRELIQUIDADO',
            disabled: (estadoDeclaracion !== 'PRELIQUIDADO' && estadoDeclaracion !== 'BORRADOR') || esRolAuditor,
            onClick: () => setModalPresentarOpen(true),
          },
          {
            id: 'btn-rectificatoria',
            label: 'Generar Rectificatoria',
            icono: RefreshCw,
            primario: estadoDeclaracion === 'PRESENTADO',
            secundaria: estadoDeclaracion !== 'PRESENTADO',
            disabled: (estadoDeclaracion !== 'PRESENTADO' && estadoDeclaracion !== 'PRELIQUIDADO') || esRolAuditor,
            onClick: handleGenerarRectificatoria,
          },
          {
            id: 'btn-imprimir-pdf',
            label: 'Imprimir PDF Oficial',
            icono: Printer,
            primario: estadoDeclaracion === 'SUSTITUIDA',
            secundaria: estadoDeclaracion !== 'SUSTITUIDA',
            onClick: handleImprimirResumenPdf,
          },
          {
            id: 'btn-exportar-excel',
            label: 'Exportar Excel (.xlsx)',
            icono: FileSpreadsheet,
            secundaria: true,
            onClick: handleExportarExcelPdt621,
          },
        ]}
        accionesSecundarias={[{
          id:'parametros-pdt621',label:panelParametrosAbierto?'Ocultar parámetros':'Parámetros del período',icono:Sliders,
          onClick:()=>setPanelParametrosAbierto(!panelParametrosAbierto),
        }]}
        derecha={
          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <label className="flex items-center gap-2 text-[#6E6E73]">Vista
              <SelectorEmergente aria-label="Vista del PDT 621" value={paginaActiva} onChange={e=>setPaginaActiva(e.target.value as PaginaVista)} className="px-2.5 py-1.5 rounded-md border border-black/10 bg-white text-[#1D1D1F] max-w-full">
                <option value="COMPLETO">Declaración completa</option>
                <option value="PAGINA_1">Página 1 · Bases</option>
                <option value="PAGINA_2">Página 2 · Deuda</option>
              </SelectorEmergente>
            </label>

            <span className="font-mono font-medium text-[11px] px-2 py-1 bg-black/[0.04] border border-black/[0.08] text-[#1D1D1F] rounded-md">
              v{versionActual} · {tipoDeclaracion}
            </span>
            <span
              className={`font-mono font-medium text-[11px] px-2 py-1 border rounded-md ${
                estadoDeclaracion === 'SUSTITUIDA'
                  ? 'bg-[#FEF2F2] border-[#EF4444]/25 text-[#B91C1C]'
                  : 'bg-[#FFFFFF] border-black/[0.10] text-[#1D1D1F]'
              }`}
            >
              {estadoDeclaracion}
            </span>
            {asientoReal?.numero?<button className="text-blue-800 underline" onClick={()=>verAsiento(true)}>Ver asiento {asientoReal.numero}</button>:
              (asientoDeterminacion||estadoDeclaracion==='PRELIQUIDADO')&&<span>Referencia pendiente de verificar</span>}
          </div>
        }
      />

      <VentanaModal isOpen={revisando} onClose={()=>revisar(false)} titulo="Revisar cálculo del PDT 621">
        <div className="p-4 space-y-3 text-sm">
          <strong>{empresa.razonSocial} · {periodo}</strong>
          <p>IGV a pagar S/ {calculo.cas188.toFixed(2)} · Renta S/ {calculo.cas324.toFixed(2)}</p>
          <p>Deuda total estimada S/ {calculo.totalDeudaGeneral.toFixed(2)}</p>
          <p>Al confirmar, el ERP recalculará con los documentos guardados y registrará la determinación en el Diario. Si cambia un asiento anterior, podrá sustituirlo. Esta acción no presenta la declaración ante SUNAT.</p>
          <div className="guia-links"><button onClick={()=>revisar(false)}>Volver al borrador</button>
            <button disabled={guardandoPdt||esRolAuditor||estadoDeclaracion!=='BORRADOR'} onClick={()=>{revisar(false);void handlePreliquidar();}}>Confirmar y contabilizar</button></div>
        </div>
      </VentanaModal>
      <VentanaModal isOpen={viendoAsiento&&!!asientoReal} onClose={()=>verAsiento(false)} titulo={'Asiento '+(asientoReal?.numero||'')}>
        <p>{asientoReal?.glosa} · {asientoReal?.estado}</p>
        <table className="w-full text-sm text-left"><thead><tr><th>Cuenta</th><th>Debe</th><th>Haber</th></tr></thead>
        <tbody>{asientoReal?.detalles?.map((x,i)=><tr key={i}><td>{x.cuentaCodigo} {x.cuentaNombre}</td><td>{Number(x.debe).toFixed(2)}</td><td>{Number(x.haber).toFixed(2)}</td></tr>)}</tbody></table>
      </VentanaModal>
      {esRolAuditor && (
        <AvisoBanner variante="aviso">
          Modo Solo Lectura (Rol AUDITOR): Acceso de consulta sin permisos de preliquidación o presentación.
        </AvisoBanner>
      )}

      {/* ========================================================================= */}
      {/* 2. PANEL DESPLEGABLE DE PARÁMETROS TRIBUTARIOS DEL MES                     */}
      {/* ========================================================================= */}
      {panelParametrosAbierto && (
        <div className="bg-[#FAFAFB] border-b border-black/[0.08] px-6 py-4">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold text-[#1D1D1F] uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#6E6E73]" />
                Parámetros Tributarios y Coeficientes del Mes ({periodo})
              </span>
              <span className="text-[11px] text-[#6E6E73]">
                Los cambios recalculan las casillas del PDT 621 en tiempo real
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 text-[11px]">
              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Régimen Tributario:</label>
                <SelectorEmergente
                  value={regimenSeleccionado}
                  onChange={(e) => setRegimenSeleccionado(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                >
                  <option value="MYPE_TRIBUTARIO">MYPE Tributario (1.0% / 1.5%)</option>
                  <option value="REGIMEN_GENERAL">Régimen General (Coef. / 1.5%)</option>
                  <option value="REGIMEN_ESPECIAL">Régimen Especial RER (1.5%)</option>
                  <option value="NRUS">Nuevo RUS (Cuota S/ 20 / 50)</option>
                </SelectorEmergente>
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Saldo Favor Ant. [145]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={saldoAnteriorInput}
                  onChange={(e) => setSaldoAnteriorInput(e.target.value)}
                  onBlur={handleApplySaldoAnterior}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Percep. Mes [171]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={percepcionesPeriodoInput}
                  onChange={(e) => setPercepcionesPeriodoInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Saldo Percep. Ant. [168]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={percepcionesAnterioresInput}
                  onChange={(e) => setPercepcionesAnterioresInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Retenc. Mes [179]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={retencionesPeriodoInput}
                  onChange={(e) => setRetencionesPeriodoInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Saldo Retenc. Ant. [176]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={retencionesAnterioresInput}
                  onChange={(e) => setRetencionesAnterioresInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Compras Comunes [110]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={comprasUsoComunBaseInput}
                  onChange={(e) => setComprasUsoComunBaseInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">% Prorrata IGV [173]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={proporcionProrrataPct}
                  onChange={(e) => setProporcionProrrataPct(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Compras No Grav. [120]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={comprasInternasNoGravadasInput}
                  onChange={(e) => setComprasInternasNoGravadasInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Coef. Renta [380]:</label>
                <input
                  type="number"
                  step="0.0001"
                  value={coeficienteRentaInput}
                  onChange={(e) => setCoeficienteRentaInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Saldo Renta Ant. [303]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={saldoFavorRentaAnteriorInput}
                  onChange={(e) => setSaldoFavorRentaAnteriorInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>

              <div>
                <label className="block text-[#6E6E73] font-medium mb-1">Pagos Previos Renta [317]:</label>
                <input
                  type="number"
                  step="0.01"
                  value={pagosPreviosRentaInput}
                  onChange={(e) => setPagosPreviosRentaInput(e.target.value)}
                  disabled={estadoDeclaracion === 'PRESENTADO' || esRolAuditor}
                  className="w-full px-2.5 py-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-mono tabular-nums font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. LIENZO DEL FORMULARIO SUNAT PDT 621 (ESTRUCTURA EXACTA A PDF)          */}
      {/* ========================================================================= */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 bg-[#FFFFFF]">
        <div className="max-w-5xl mx-auto space-y-8">

          {/* --------------------------------------------------------------------- */}
          {/* SECCIÓN PÁGINA 1: BASES IMPONIBLES Y TRIBUTOS                         */}
          {/* --------------------------------------------------------------------- */}
          {(paginaActiva === 'PAGINA_1' || paginaActiva === 'COMPLETO') && (
            <div className="bg-[#FFFFFF] p-5 border border-black/[0.08] rounded-lg">
              <EncabezadoOficialSunat paginaNum={1} />

              {/* TABLA 1: IGV VENTAS */}
              <div className="border border-black/[0.08] rounded-lg overflow-hidden mb-5 bg-[#FFFFFF]">
                <div className="flex items-center justify-between px-3 py-2 bg-[#FAFAFB] border-b border-black/[0.08] text-[12px] font-semibold text-[#1D1D1F]">
                  <span>IGV VENTAS</span>
                  <span className="text-[11px] text-[#6E6E73] font-medium">IGV CUENTA PROPIA</span>
                </div>

                <table className="w-full text-[12px] border-collapse bg-[#FFFFFF]">
                  <thead>
                    <tr className="border-b border-black/[0.08] bg-[#FFFFFF] text-[11px] font-medium text-[#6E6E73]">
                      <th className="py-2.5 px-3 text-left font-medium" colSpan={2}>
                        Concepto
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Base
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Tributo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Gravadas: Span de 5 filas */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td
                        rowSpan={5}
                        className="w-6 text-center bg-[#FAFAFB] text-[10px] font-medium text-[#6E6E73] select-none p-1"
                        style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                      >
                        Gravadas
                      </td>
                      <td className="py-2 px-3 text-[#1D1D1F]">Ventas Netas</td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="100" monto={calculo.cas100} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="101" monto={calculo.cas101} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Ventas Netas Gravadas Ley N° 31556 y modificatorias
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="154" monto={calculo.cas154} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="155" monto={calculo.cas155} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Descuentos Concedidos y/o devoluciones de Ventas
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="102" monto={calculo.cas102} esNegativo={calculo.cas102.gt(0)} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="103" monto={calculo.cas103} esNegativo={calculo.cas103.gt(0)} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Ventas de bienes (ley 27037 inc. 11.1, 12.1, 12.3 y 12.4)
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="160" monto={calculo.cas160} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="161" monto={calculo.cas161} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Descuentos y devoluciones (ley 27037)
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="162" monto={calculo.cas162} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="163" monto={calculo.cas163} />
                      </td>
                    </tr>

                    {/* Exportaciones */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td
                        rowSpan={2}
                        className="w-6 text-center bg-[#FAFAFB] text-[9px] font-medium text-[#6E6E73] select-none p-1"
                        style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                      >
                        Exportación
                      </td>
                      <td className="py-2 px-3 text-[#1D1D1F]">Facturadas en el período</td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="106" monto={calculo.cas106} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">Embarcadas en el período</td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="127" monto={calculo.cas127} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>

                    {/* Ventas no gravadas */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td colSpan={2} className="py-2 px-3 text-[#1D1D1F]">
                        Ventas no Gravadas (Sin Considerar exportaciones)
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="105" monto={calculo.cas105} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td colSpan={2} className="py-2 px-3 text-[#1D1D1F]">
                        Ventas no Gravadas (Sin efecto en ratio)
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="109" monto={calculo.cas109} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td colSpan={2} className="py-2 px-3 text-[#1D1D1F]">
                        Otras ventas (inciso ii), numeral 6.2 - art. 6 del Reglamento
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="112" monto={calculo.cas112} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>

                    {/* Fila Total Débito Fiscal */}
                    <tr className="bg-[#FAFAFB] font-semibold border-t border-black/[0.10]">
                      <td colSpan={2} className="py-2.5 px-3 text-[#1D1D1F] uppercase">
                        Total
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="131" monto={calculo.cas131} destacado={true} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* TABLA 2: IGV COMPRAS */}
              <div className="border border-black/[0.08] rounded-lg overflow-hidden mb-5 bg-[#FFFFFF]">
                <div className="flex items-center justify-between px-3 py-2 bg-[#FAFAFB] border-b border-black/[0.08] text-[12px] font-semibold text-[#1D1D1F]">
                  <span>IGV COMPRAS</span>
                  <span className="text-[11px] text-[#6E6E73] font-medium">IGV CUENTA PROPIA</span>
                </div>

                <table className="w-full text-[12px] border-collapse bg-[#FFFFFF]">
                  <thead>
                    <tr className="border-b border-black/[0.08] bg-[#FFFFFF] text-[11px] font-medium text-[#6E6E73]">
                      <th className="py-2.5 px-3 text-left font-medium" colSpan={2}>
                        Concepto
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Base
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Tributo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Nacionales: Span de 4 filas */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td
                        rowSpan={4}
                        className="w-6 text-center bg-[#FAFAFB] text-[10px] font-medium text-[#6E6E73] select-none p-1"
                        style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                      >
                        Nacionales
                      </td>
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compras netas destinada a ventas gravadas exclusivamente
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="107" monto={calculo.cas107} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="108" monto={calculo.cas108} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compras Netas destinadas a Vtas Gravadas Ley N° 31556 y modificatorias
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="156" monto={calculo.cas156} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="157" monto={calculo.cas157} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compras netas destinada a ventas gravadas y no gravadas
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="110" monto={calculo.cas110} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="111" monto={calculo.cas111} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compras netas destinada a ventas no gravadas exclusivamente
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="113" monto={calculo.cas113} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>

                    {/* Importadas: Span de 3 filas */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td
                        rowSpan={3}
                        className="w-6 text-center bg-[#FAFAFB] text-[10px] font-medium text-[#6E6E73] select-none p-1"
                        style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                      >
                        Importadas
                      </td>
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compras netas destinada a ventas gravadas exclusivamente
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="114" monto={calculo.cas114} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="115" monto={calculo.cas115} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compras netas destinada a ventas gravadas y no gravadas
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="116" monto={calculo.cas116} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="117" monto={calculo.cas117} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compras netas destinada a ventas no gravadas exclusivamente
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="119" monto={calculo.cas119} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>

                    {/* Compras no gravadas */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td colSpan={2} className="py-2 px-3 text-[#1D1D1F]">
                        Compras internas no gravadas
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="120" monto={calculo.cas120} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td colSpan={2} className="py-2 px-3 text-[#1D1D1F]">
                        Compras importadas no gravadas
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="122" monto={calculo.cas122} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>

                    {/* Totales y Coeficiente de Compras */}
                    <tr className="bg-[#FAFAFB] font-semibold border-t border-b border-black/[0.10]">
                      <td colSpan={2} className="py-2.5 px-3 text-[#1D1D1F] uppercase">
                        TOTAL
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="178" monto={calculo.cas178} destacado={true} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td colSpan={2} className="py-2 px-3 font-medium text-[#1D1D1F] uppercase">
                        CRÉDITO FISCAL ESPECIAL
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="172" monto={calculo.cas172} />
                      </td>
                    </tr>
                    <tr className="hover:bg-black/[0.025] transition-colors">
                      <td colSpan={2} className="py-2 px-3 font-medium text-[#1D1D1F] uppercase">
                        COEFICIENTE
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="173" ratio={calculo.cas173} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* TABLA 3: IVAP */}
              <div className="border border-black/[0.08] rounded-lg overflow-hidden mb-5 bg-[#FFFFFF]">
                <div className="flex items-center justify-between px-3 py-2 bg-[#FAFAFB] border-b border-black/[0.08] text-[12px] font-semibold text-[#1D1D1F]">
                  <span>IVAP</span>
                  <span className="text-[11px] text-[#6E6E73] font-medium">IVAP</span>
                </div>

                <table className="w-full text-[12px] border-collapse bg-[#FFFFFF]">
                  <thead>
                    <tr className="border-b border-black/[0.08] bg-[#FFFFFF] text-[11px] font-medium text-[#6E6E73]">
                      <th className="py-2.5 px-3 text-left font-medium">Concepto</th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Base
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Tributo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">Ventas Gravadas</td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="340" monto={calculo.cas340} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="341" monto={calculo.cas341} />
                      </td>
                    </tr>
                    <tr className="hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">Otros Créditos IVAP</td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="182" monto={calculo.cas182} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* TABLA 4: RENTA */}
              <div className="border border-black/[0.08] rounded-lg overflow-hidden bg-[#FFFFFF]">
                <div className="flex items-center justify-between px-3 py-2 bg-[#FAFAFB] border-b border-black/[0.08] text-[12px] font-semibold text-[#1D1D1F]">
                  <span>RENTA</span>
                  <span className="text-[11px] text-[#6E6E73] font-medium">RENTA</span>
                </div>

                <table className="w-full text-[12px] border-collapse bg-[#FFFFFF]">
                  <thead>
                    <tr className="border-b border-black/[0.08] bg-[#FFFFFF] text-[11px] font-medium text-[#6E6E73]">
                      <th className="py-2.5 px-3 text-left font-medium">Concepto</th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Base
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-48" colSpan={2}>
                        Tributo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">Ingresos Netos</td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="301" monto={calculo.cas301} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="312" monto={calculo.cas312} destacado={true} />
                      </td>
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">Coeficiente</td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="380" ratio={calculo.cas380} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">Porcentaje</td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="315" monto={calculo.cas315} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Coeficiente Calculado (aplicado para el Cálculo de la Cas312)
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="894" ratio={calculo.cas894} />
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                    </tr>
                    <tr className="hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Pagos a Cuenta en Exceso del Presente Ejercicio
                      </td>
                      <td className="w-48 py-2 px-2" colSpan={2} />
                      <td className="w-48 py-2 px-2" colSpan={2}>
                        <CeldaCasilla casilla="336" monto={calculo.cas336} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* --------------------------------------------------------------------- */}
          {/* SECCIÓN PÁGINA 2: DETERMINACIÓN DE LA DEUDA                           */}
          {/* --------------------------------------------------------------------- */}
          {(paginaActiva === 'PAGINA_2' || paginaActiva === 'COMPLETO') && (
            <div className="bg-[#FFFFFF] p-5 border border-black/[0.08] rounded-lg">
              <EncabezadoOficialSunat paginaNum={2} />

              <div className="border border-black/[0.08] rounded-lg overflow-hidden mb-5 bg-[#FFFFFF]">
                <div className="flex items-center justify-between px-3 py-2 bg-[#FAFAFB] border-b border-black/[0.08] text-[12px] font-semibold text-[#1D1D1F]">
                  <span>DETERMINACIÓN DE LA DEUDA</span>
                  <span className="text-[11px] text-[#6E6E73] font-medium">DETERMINACIÓN DE LA DEUDA</span>
                </div>

                <table className="w-full text-[12px] border-collapse bg-[#FFFFFF]">
                  <thead>
                    <tr className="border-b border-black/[0.08] bg-[#FFFFFF] text-[11px] font-medium text-[#6E6E73]">
                      <th className="py-2.5 px-3 text-left font-medium">Concepto</th>
                      <th className="py-2.5 px-3 text-right font-medium w-40">
                        IGV
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-36">
                        IVAP
                      </th>
                      <th className="py-2.5 px-3 text-right font-medium w-40">
                        Renta
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Fila 1: Impuesto Resultante o Saldo a Favor */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F] font-medium">
                        Impuesto Resultante o Saldo a Favor
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="140" monto={calculo.cas140} esNegativo={calculo.cas140.lt(0)} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="353" monto={calculo.cas353} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="302" monto={calculo.cas302} />
                      </td>
                    </tr>

                    {/* Fila 2: Saldo a Favor del Período anterior */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Saldo a Favor del Período anterior
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="145" monto={calculo.cas145} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="351" monto={calculo.cas351} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="303" monto={calculo.cas303} />
                      </td>
                    </tr>

                    {/* Fila 3: Tributo a Pagar o Saldo a Favor */}
                    <tr className="bg-[#FAFAFB] font-medium border-b border-black/[0.10] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F] font-semibold">
                        Tributo a Pagar o Saldo a Favor
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="184" monto={calculo.cas184} esNegativo={calculo.cas184.lt(0)} destacado={true} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="352" monto={calculo.cas352} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="304" monto={calculo.cas304} destacado={true} />
                      </td>
                    </tr>

                    {/* Fila 4: Percepciones declaradas en el período */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Percepciones declaradas en el período
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="171" monto={calculo.cas171} />
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                    </tr>

                    {/* Fila 5: Saldo de percepciones de períodos anteriores */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Saldo de percepciones de períodos anteriores
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="168" monto={calculo.cas168} />
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                    </tr>

                    {/* Fila 6: Saldo de percepciones no aplicadas */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Saldo de percepciones no aplicadas
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="164" monto={calculo.cas164} />
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                    </tr>

                    {/* Fila 7: Retenciones declaradas en el período */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Retenciones declaradas en el período
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="179" monto={calculo.cas179} />
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                    </tr>

                    {/* Fila 8: Saldo de retenciones de períodos anteriores */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Saldo de retenciones de períodos anteriores
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="176" monto={calculo.cas176} />
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                    </tr>

                    {/* Fila 9: Saldo de Retenciones no aplicadas */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Saldo de Retenciones no aplicadas
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="165" monto={calculo.cas165} />
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                    </tr>

                    {/* Fila 10: Retenciones de tercera declaradas en período */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Retenciones de tercera declaradas en período
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="326" monto={calculo.cas326} />
                      </td>
                    </tr>

                    {/* Fila 11: Retenciones de tercera declaradas en periodos anteriores */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Retenciones de tercera declaradas en periodos anteriores
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="327" monto={calculo.cas327} />
                      </td>
                    </tr>

                    {/* Fila 12: Compensación Saldo a Favor del Exportador */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Compensación Saldo a Favor del Exportador
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="347" monto={calculo.cas347} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="305" monto={calculo.cas305} />
                      </td>
                    </tr>

                    {/* Fila 13: Impuesto Temporal a los Activos Netos */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Impuesto Temporal a los Activos Netos
                      </td>
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2" />
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="328" monto={calculo.cas328} />
                      </td>
                    </tr>

                    {/* Fila 14: Sub Total */}
                    <tr className="bg-[#FAFAFB] font-semibold border-t border-b border-black/[0.10]">
                      <td className="py-2.5 px-3 text-[#1D1D1F] uppercase">
                        Sub Total
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="681" monto={calculo.cas681} destacado={true} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="683" monto={calculo.cas683} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="682" monto={calculo.cas682} destacado={true} />
                      </td>
                    </tr>

                    {/* Fila 15: Pagos previos */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Pagos previos
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="185" monto={calculo.cas185} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="342" monto={calculo.cas342} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="317" monto={calculo.cas317} />
                      </td>
                    </tr>

                    {/* Fila 16: Interés moratorio */}
                    <tr className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2 px-3 text-[#1D1D1F]">
                        Interés moratorio
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="187" monto={calculo.cas187} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="343" monto={calculo.cas343} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="319" monto={calculo.cas319} />
                      </td>
                    </tr>

                    {/* Fila 17: Total Deuda Tributaria */}
                    <tr className="bg-[#FAFAFB] font-semibold border-t border-black/[0.12] text-[#1D1D1F]">
                      <td className="py-2.5 px-3 uppercase text-[12px]">
                        Total deuda tributaria
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="188" monto={calculo.cas188} destacado={true} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="344" monto={calculo.cas344} />
                      </td>
                      <td className="py-2 px-2">
                        <CeldaCasilla casilla="324" monto={calculo.cas324} destacado={true} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* ========================================================================= */}
              {/* RESUMEN EJECUTIVO — ESTILO ATLOB CONSULTORES                              */}
              {/* ========================================================================= */}
              <div className="border border-black/[0.08] bg-[#FFFFFF] text-[#1D1D1F] rounded-lg p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[11px] uppercase tracking-wider text-[#6E6E73] font-medium block">
                      Atlob Consultores · Resumen Ejecutivo de Obligación Mensual
                    </span>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[12px]">
                      <div>
                        <span className="text-[#6E6E73]">IGV Propio (1011): </span>
                        <strong className="font-mono tabular-nums text-[#1D1D1F] font-semibold">S/ {fmt(calculo.cas188)}</strong>
                      </div>
                      <div>
                        <span className="text-[#6E6E73]">Renta 3ra Cat (3031): </span>
                        <strong className="font-mono tabular-nums text-[#1D1D1F] font-semibold">S/ {fmt(calculo.cas324)}</strong>
                      </div>
                      {calculo.cas344.gt(0) && (
                        <div>
                          <span className="text-[#6E6E73]">IVAP (1021): </span>
                          <strong className="font-mono tabular-nums text-[#1D1D1F] font-semibold">S/ {fmt(calculo.cas344)}</strong>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[11px] uppercase font-medium text-[#6E6E73] tracking-wider block">
                      Total a Pagar SUNAT (Guía 1662 / NPS)
                    </span>
                    <span className="text-2xl font-semibold font-mono tabular-nums text-[#1D1D1F] tracking-tight inline-block">
                      S/ {fmt(calculo.totalDeudaGeneral)}
                    </span>
                  </div>
                </div>

                {/* Sub-tarjetas de créditos y saldos no aplicados */}
                <div className="mt-4 pt-4 border-t border-black/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px] text-[#1D1D1F]">
                  <div className="bg-[#FAFAFB] p-3 border border-black/[0.06] rounded-md">
                    <span className="text-[#6E6E73] text-[11px] block">Saldo a Favor IGV Próximo Mes:</span>
                    <strong className="font-mono tabular-nums text-[#1D1D1F] font-semibold">
                      {calculo.saldoFavorArrastrable.gt(0) ? `S/ ${fmt(calculo.saldoFavorArrastrable)}` : 'S/ 0.00'}
                    </strong>
                  </div>
                  <div className="bg-[#FAFAFB] p-3 border border-black/[0.06] rounded-md">
                    <span className="text-[#6E6E73] text-[11px] block">Saldo Percepciones no aplicadas [164]:</span>
                    <strong className="font-mono tabular-nums text-[#1D1D1F] font-semibold">S/ {fmt(calculo.cas164)}</strong>
                  </div>
                  <div className="bg-[#FAFAFB] p-3 border border-black/[0.06] rounded-md">
                    <span className="text-[#6E6E73] text-[11px] block">Saldo Retenciones no aplicadas [165]:</span>
                    <strong className="font-mono tabular-nums text-[#1D1D1F] font-semibold">S/ {fmt(calculo.cas165)}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* HISTORIAL DE VERSIONES CONSERVADAS ANTE RECTIFICATORIAS               */}
          {/* ===================================================================== */}
          {historialVersiones.length > 0 && (
            <div className="bg-[#FFFFFF] p-5 border border-black/[0.08] rounded-lg">
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-black/[0.08]">
                <History className="w-4 h-4 text-[#6E6E73]" />
                <h4 className="text-[12px] font-semibold text-[#1D1D1F] uppercase tracking-wider">
                  Historial de Versiones Anteriores (Conservadas como Sustituidas)
                </h4>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse bg-[#FFFFFF]">
                  <thead>
                    <tr className="bg-[#FFFFFF] border-b border-black/[0.08] text-[#6E6E73] text-[11px] font-medium">
                      <th className="py-2.5 px-3 font-medium">Versión</th>
                      <th className="py-2.5 px-3 font-medium">Tipo</th>
                      <th className="py-2.5 px-3 font-medium">Estado</th>
                      <th className="py-2.5 px-3 font-medium">N° Orden</th>
                      <th className="py-2.5 px-3 font-medium">Fecha</th>
                      <th className="py-2.5 px-3 text-right font-medium">IGV S/</th>
                      <th className="py-2.5 px-3 text-right font-medium">Renta S/</th>
                      <th className="py-2.5 px-3 text-right font-medium">Total Deuda S/</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-[12px]">
                    {historialVersiones.map((h) => (
                      <tr key={h.version} className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                        <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">v{h.version}</td>
                        <td className="py-2.5 px-3 text-[#1D1D1F]">{h.tipoDeclaracion}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 bg-black/[0.04] border border-black/[0.08] text-[#1D1D1F] rounded-md text-[11px] font-medium">
                            {h.estado}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[#1D1D1F]">{h.numeroOrden || '—'}</td>
                        <td className="py-2.5 px-3 text-[#6E6E73]">{h.fechaPresentacion || '—'}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-[#1D1D1F]">{fmt(h.igvPorPagar)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-[#1D1D1F]">{fmt(h.pagoCuentaRenta)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#1D1D1F]">{fmt(h.totalDeudaTributaria)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL PARA REGISTRAR CONSTANCIA DE PRESENTACIÓN SUNAT                     */}
      {/* ========================================================================= */}
      <VentanaModal
        abierto={modalPresentarOpen}
        onCerrar={() => setModalPresentarOpen(false)}
        titulo={`Registrar Presentación Oficial PDT 621 — Período ${periodo} (v${versionActual})`}
        ancho="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalPresentarOpen(false)}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmarPresentacion}
              className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition cursor-pointer"
            >
              Confirmar Presentación
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-[12px]">
          <p className="text-[#6E6E73]">
            Ingrese los datos de la constancia de presentación emitida por SUNAT Operaciones en Línea (Formulario Virtual 621):
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#1D1D1F] mb-1">
                Número de Orden SUNAT
              </label>
              <input
                type="text"
                value={inputNumeroOrden}
                onChange={(e) => setInputNumeroOrden(e.target.value)}
                placeholder="Ej. 1212488542"
                className="w-full px-3 py-2 font-mono font-medium text-[#1D1D1F] border border-black/[0.10] rounded-md bg-[#FFFFFF] focus:outline-none focus:border-black/[0.30]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#1D1D1F] mb-1">
                Fecha de Presentación
              </label>
              <input
                type="text"
                value={inputFechaPresentacion}
                onChange={(e) => setInputFechaPresentacion(e.target.value)}
                placeholder="DD/MM/YYYY"
                className="w-full px-3 py-2 font-mono text-[#1D1D1F] border border-black/[0.10] rounded-md bg-[#FFFFFF] focus:outline-none focus:border-black/[0.30]"
              />
            </div>
          </div>
        </div>
      </VentanaModal>
    </div>
  );
};
