import {SelectorCuentaContable} from '../common/SelectorCuentaContable';
import {useGuia,PasosSire} from '../guia/Guia';
import {fechaLima,fechaEnPeriodo} from '../guia/periodo';
import { tiposVenta, especialPorFecha, porcentajeIgv } from '../../data/comprobantesRegistro';
import { TABLA_10_TIPO_COMPROBANTE } from '../../data/sunatCatalogos';
import { TasaIgv } from '../ui/TasaIgv';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  AlertCircle,
  FileText,
  Plus,
  Copy,
  Ban,
  Keyboard,
  RefreshCw,
  Sparkles,
  Building2,
  ShieldCheck,
  ShieldAlert,
  Info,
  Loader2,
  FileSpreadsheet,
  Download,
  Coins,
  Split,
  Layers,
  Receipt
} from 'lucide-react';
import { Comprobante, EmpresaCliente } from '../../types';
import { 
  useVentasList, 
  useRegistroVentasLibro, 
  useCrearVenta, 
  useAnularVenta, 
  useDuplicarVenta, 
  useAnexosList, 
  useCrearAnexo,
  useConsultarRuc
} from '../../hooks/useOperaciones';
import { operacionesApi } from '../../api/operacionesApi';
import { generarSireRvieTxt, exportarComprobantesCsv } from '../../services/sireTxtGenerator';
import { CATALOGO_OFICIAL_DETRACCIONES_SUNAT, buscarDetraccionPorCodigo } from '../../data/detraccionesCatalogo';
import { construirDefinicionRegistroVentasEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { useToast } from '../../context/ToastContext';
import { EmptyStateInstructivo } from '../common/EmptyStateInstructivo';
import { ImportadorSireView } from '../sire/ImportadorSireView';
import { AvisoBanner } from '../ui/AvisoBanner';
import { PestanasTexto } from '../ui/PestanasTexto';
import { SelectorEntidadModal, type EntidadAnexo } from '../common/SelectorEntidadModal';
import { BotonAyudaAtajos } from '../ui/BotonAyudaAtajos';

interface RegistroVentasViewProps {
  ventas: Comprobante[];
  empresa: EmpresaCliente;
  periodo: string;
}

export const RegistroVentasView: React.FC<RegistroVentasViewProps> = ({
  empresa,
  periodo
}) => {
  const { success } = useToast();
  const {guiada,destino}=useGuia();
  const [avanzado,cambiarVista]=useState(!guiada);
  const [activeTab, setActiveTab] = useState<'DIGITACION' | 'IMPORTAR'>(destino==='IMPORTAR'?'IMPORTAR':'DIGITACION');
  const [registradosSesion, setRegistradosSesion] = useState<number>(0);

  // Hooks API (solo lo necesario para registro e importación; sin sobrecargar con consulta del libro)
  const { data: anexosList = [] } = useAnexosList(empresa.id, undefined, 'CLIENTE');
  const crearVentaMutation = useCrearVenta(empresa.id);

  // Cliente seleccionado (objeto completo para ficha tributaria inmediata)
  const [clienteObjeto, setClienteObjeto] = useState<EntidadAnexo | null>(null);

  // Formulario Digitación Rápida
  const [formTipo, setFormTipo] = useState<string>('01');
  const [formSerie, setFormSerie] = useState('F001');
  const [formNumero, setFormNumero] = useState('');
  const [formFechaEmision, setFormFechaEmision] = useState(fechaLima);
  const [formFechaVencimiento, setFormFechaVencimiento] = useState(fechaLima);
  const [formFechaContable, setFormFechaContable] = useState(()=>fechaEnPeriodo(fechaLima(),periodo)?fechaLima():'');
  const [formClienteId, setFormClienteId] = useState('');
  const [formGlosa, setFormGlosa] = useState('');

  // Bases imponibles y tributos
  const [formBase, setFormBase] = useState<number>(0);
  const [formTasaIgv, setFormTasaIgv] = useState<number>(0.18);
  const [formIgv, setFormIgv] = useState<number>(0);
  const [formBaseExonerada, setFormBaseExonerada] = useState<number>(0);
  const [formBaseInafecta, setFormBaseInafecta] = useState<number>(0);
  const [formBaseExportacion, setFormBaseExportacion] = useState<number>(0);
  const [formIsc, setFormIsc] = useState<number>(0);
  const [formIcbper, setFormIcbper] = useState<number>(0);
  const [formOtrosTributos, setFormOtrosTributos] = useState<number>(0);
  const [formTotal, setFormTotal] = useState<number>(0);

  // Moneda y Forma de Pago
  const [formMoneda, setFormMoneda] = useState<'PEN' | 'USD'>('PEN');
  const [formTipoCambio, setFormTipoCambio] = useState<number>(1.0);
  const [formFormaPago, setFormFormaPago] = useState<'CONTADO' | 'CREDITO'>('CONTADO');
  const [formDiasCredito, setFormDiasCredito] = useState<number>(30);

  // Regímenes y Condiciones Especiales
  const [formTieneDetraccion, setFormTieneDetraccion] = useState(false);
  const [formCodigoBienDetraccion, setFormCodigoBienDetraccion] = useState<string>('022');
  const [formPctDetraccion, setFormPctDetraccion] = useState<number>(12);
  const [formMontoDetraccion, setFormMontoDetraccion] = useState<number>(0);
  const [formJustificacionTasaDetraccion, setFormJustificacionTasaDetraccion] = useState('');

  const [formTienePercepcion, setFormTienePercepcion] = useState(false);
  const [formPctPercepcion, setFormPctPercepcion] = useState<number>(2.0);
  const [formMontoPercepcion, setFormMontoPercepcion] = useState<number>(0);

  const [formTieneRetencion, setFormTieneRetencion] = useState(false);
  const [formPctRetencion, setFormPctRetencion] = useState<number>(3.0);
  const [formMontoRetencion, setFormMontoRetencion] = useState<number>(0);

  const [formAnticipoDeducido, setFormAnticipoDeducido] = useState<number>(0);
  const [formEsAnticipo, setFormEsAnticipo] = useState(false);
  const [formEsGratuito, setFormEsGratuito] = useState(false);
  const [formDescuentoGlobal, setFormDescuentoGlobal] = useState<number>(0);
  const [formDescuentoFueraFactura, setFormDescuentoFueraFactura] = useState<number>(0);
  const [formCostoVenta, setFormCostoVenta] = useState<number>(0);
  const [formCuentaVenta, setFormCuentaVenta] = useState<string>('70121');
  const [formCuentaCosto, setFormCuentaCosto] = useState<string>('69121');
  const [formMotivoNota, setFormMotivoNota] = useState('');

  // Previsualización de Asiento
  const [previewAsiento, setPreviewAsiento] = useState<any | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const clienteSeleccionado = clienteObjeto || anexosList.find((a: any) => a.id === formClienteId);

  // Cálculo automático y sincronización
  const recalcularTotales = (
    baseGrav: number,
    baseExon: number,
    baseInaf: number,
    baseExp: number,
    isc: number,
    icb: number,
    otros: number,
    tasa: number,
    descGlob: number = formDescuentoGlobal,
    anticipo: number = formAnticipoDeducido
  ) => {
    const baseNeta = descGlob > 0 ? Math.max(0, baseGrav - descGlob) : baseGrav;
    const calcIgv = Number((baseNeta * tasa).toFixed(2));
    let calcTotal = Number((baseGrav + baseExon + baseInaf + baseExp + isc + icb + otros + calcIgv).toFixed(2));
    if (anticipo > 0) {
      calcTotal = Math.max(0, Number((calcTotal - anticipo).toFixed(2)));
    }
    setFormIgv(calcIgv);
    setFormTotal(calcTotal);

    if (formTieneDetraccion) {
      setFormMontoDetraccion(Number((calcTotal * (formPctDetraccion / 100)).toFixed(2)));
    }
    if (formTienePercepcion) {
      setFormMontoPercepcion(Number((calcTotal * (formPctPercepcion / 100)).toFixed(2)));
    }
  };

  const cambiarTasa = (tasa:number) => {
    setFormTasaIgv(tasa);
    recalcularTotales(formBase, formBaseExonerada, formBaseInafecta, formBaseExportacion, formIsc, formIcbper, formOtrosTributos, tasa);
  };

  const handleBaseChange = (valor: number) => {
    setFormBase(valor);
    recalcularTotales(valor, formBaseExonerada, formBaseInafecta, formBaseExportacion, formIsc, formIcbper, formOtrosTributos, formTasaIgv);
  };

  const handleTotalChange = (valor: number) => {
    setFormTotal(valor);
    const tasa = formTasaIgv || 0.18;
    const calcBase = Number((valor / (1 + tasa)).toFixed(2));
    const calcIgv = Number((valor - calcBase).toFixed(2));
    setFormBase(calcBase);
    setFormIgv(calcIgv);
  };

  useEffect(() => {
    if (formTotal > 0 || formEsGratuito) {
      setLoadingPreview(true);
      const timer = setTimeout(async () => {
        try {
          const res = await operacionesApi.previsualizarAsiento(empresa.id, 'VENTA', {
            total: formTotal,
            baseImponible: formBase,
            tasaIgv: formTasaIgv,
            baseExonerada: formBaseExonerada,
            baseInafecta: formBaseInafecta,
            baseExportacion: formBaseExportacion,
            igv: formIgv,
            isc: formIsc,
            icbper: formIcbper,
            otrosTributos: formOtrosTributos,
            docTipo: formTipo,
            docSerie: formSerie,
            docNumero: formNumero || '00000001',
            anexoId: formClienteId || 'anx-01',
            cuentaVenta: formCuentaVenta || (formBaseExportacion > 0 ? '70111' : (formBaseExonerada > 0 ? '70122' : (formBaseInafecta > 0 ? '70123' : '70121'))),
            costoVenta: formCostoVenta,
            cuentaCosto: formCuentaCosto,
            moneda: formMoneda,
            tipoCambio: formTipoCambio,
            tieneDetraccion: formTieneDetraccion,
            montoDetraccion: formMontoDetraccion,
            porcentajeDetraccion: formPctDetraccion,
            codigoDetraccion: formCodigoBienDetraccion,
            tienePercepcion: formTienePercepcion,
            montoPercepcion: formMontoPercepcion,
            porcentajePercepcion: formPctPercepcion,
            tieneRetencion: formTieneRetencion,
            montoRetencion: formMontoRetencion,
            anticipoDeducido: formAnticipoDeducido,
            esAnticipo: formEsAnticipo,
            esGratuito: formEsGratuito,
            descuentoGlobal: formDescuentoGlobal,
            descuentoFueraFactura: formDescuentoFueraFactura,
            motivoNota: formMotivoNota,
            glosa: formGlosa
          });
          setPreviewAsiento(res);
        } catch {
          // ignore
        } finally {
          setLoadingPreview(false);
        }
      }, 250);
      return () => clearTimeout(timer);
    } else {
      setPreviewAsiento(null);
    }
  }, [
    formTotal, formBase, formTasaIgv, formBaseExonerada, formBaseInafecta, formBaseExportacion,
    formIgv, formIsc, formIcbper, formOtrosTributos, formTipo, formSerie, formNumero,
    formClienteId, formCuentaVenta, formCostoVenta, formCuentaCosto, formMoneda, formTipoCambio,
    formTieneDetraccion, formMontoDetraccion, formPctDetraccion, formCodigoBienDetraccion,
    formTienePercepcion, formMontoPercepcion, formPctPercepcion, formTieneRetencion, formMontoRetencion,
    formAnticipoDeducido, formEsAnticipo, formEsGratuito, formDescuentoGlobal, formDescuentoFueraFactura,
    formMotivoNota, formGlosa
  ]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRegistrar();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        limpiarFormulario();
        setActiveTab('DIGITACION');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const limpiarFormulario = () => {
    setFormNumero('');
    setFormBase(0);
    setFormIgv(0);
    setFormBaseExonerada(0);
    setFormBaseInafecta(0);
    setFormBaseExportacion(0);
    setFormIsc(0);
    setFormIcbper(0);
    setFormOtrosTributos(0);
    setFormTotal(0);
    setFormTieneDetraccion(false);
    setFormMontoDetraccion(0);
    setFormTienePercepcion(false);
    setFormMontoPercepcion(0);
    setFormTieneRetencion(false);
    setFormMontoRetencion(0);
    setFormAnticipoDeducido(0);
    setFormEsAnticipo(false);
    setFormEsGratuito(false);
    setFormDescuentoGlobal(0);
    setFormDescuentoFueraFactura(0);
    setFormCostoVenta(0);
    setFormMotivoNota('');
    setBannerError(null);
  };

  const conDetalles=Boolean(formTieneDetraccion||formTienePercepcion||formTieneRetencion||formIsc||formIcbper||formOtrosTributos||formBaseExonerada||formBaseInafecta||formBaseExportacion||formAnticipoDeducido||formCostoVenta||formEsAnticipo||formEsGratuito||formCuentaCosto!=='69121'||formDescuentoGlobal);
  const completo=avanzado||conDetalles||!!bannerError;
  const fechaValida=fechaEnPeriodo(formFechaContable,periodo);
  const handleRegistrar = async (comoBorrador = false) => {
    if(activeTab!=='DIGITACION'||crearVentaMutation.isPending||document.querySelector('[role="dialog"][aria-modal="true"]'))return;
    if(!fechaValida){
      setBannerError('Elige una fecha contable del período '+periodo+' antes de guardar.');
      document.getElementById('registro-fecha-contable')?.focus();
      return;
    }
    setBannerError(null);
    if (!formSerie || !formNumero) {
      setBannerError('Debe ingresar la serie y el número correlativo.');
      return;
    }
    if (!formClienteId && !formEsGratuito) {
      setBannerError('Debe seleccionar o registrar un cliente.');
      return;
    }
    if (formTotal <= 0 && !formEsGratuito) {
      setBannerError('El total debe ser mayor a cero.');
      return;
    }

    if (formTienePercepcion && formTieneRetencion) {
      setBannerError('Un comprobante no puede estar sujeto simultáneamente a Percepción y Retención.');
      return;
    }

    try {
      await crearVentaMutation.mutateAsync({
        periodoId: periodo,
        fechaEmision: formFechaEmision,
        fechaVencimiento: formFormaPago === 'CREDITO' ? formFechaVencimiento : formFechaEmision,
        fechaContable: formFechaContable,
        tipoComprobante: formTipo,
        serie: formSerie.toUpperCase(),
        numero: formNumero,
        clienteId: formClienteId || '00000000-0000-0000-0000-000000000001',
        moneda: formMoneda,
        tipoCambio: formTipoCambio,
        baseGravada: formBase,
        igv: formIgv,
        tasaIgv: formTasaIgv,
        baseNoGravada: formBaseInafecta,
        exonerado: formBaseExonerada,
        baseExportacion: formBaseExportacion,
        isc: formIsc,
        icbper: formIcbper,
        otrosTributos: formOtrosTributos,
        total: formTotal,
        tipoOperacion: formBaseExportacion > 0 ? 'EXPORTACION' : 'VENTA_INTERNA',
        formaPago: formFormaPago,
        diasCredito: formDiasCredito,
        tieneDetraccion: formTieneDetraccion,
        codigoBienDetraccion: formCodigoBienDetraccion,
        porcentajeDetraccion: formPctDetraccion,
        montoDetraccion: formMontoDetraccion,
        justificacionTasaDetraccion: formJustificacionTasaDetraccion,
        tienePercepcion: formTienePercepcion,
        porcentajePercepcion: formPctPercepcion,
        montoPercepcion: formMontoPercepcion,
        tieneRetencion: formTieneRetencion,
        montoRetencion: formMontoRetencion,
        anticipoDeducido: formAnticipoDeducido,
        esAnticipo: formEsAnticipo,
        esGratuito: formEsGratuito,
        descuentoGlobal: formDescuentoGlobal,
        descuentoFueraFactura: formDescuentoFueraFactura,
        costoVenta: formCostoVenta,
        cuentaVenta: formCuentaVenta,
        cuentaCosto: formCuentaCosto,
        motivoNota: formMotivoNota,
        glosa: formGlosa,
        estado: comoBorrador ? 'BORRADOR' : 'REGISTRADO'
      });

      limpiarFormulario();
      setRegistradosSesion((n) => n + 1);
      success(
        comoBorrador ? 'Comprobante de venta guardado como borrador.' : 'Comprobante de venta registrado y contabilizado.',
        'Registro Exitoso'
      );
    } catch (err: any) {
      setBannerError(err?.response?.data?.message || err.message);
    }
  };

  return (
    <div className="space-y-4 bg-[#FFFFFF] text-[#1D1D1F]">
      {/* Encabezado limpio: solo Registro e Importación */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#1D1D1F] flex items-center gap-2 tracking-[-0.01em]">
              <TrendingUp className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
              Registro de Ventas (RVIE)
            </h2>

          </div>
          {registradosSesion > 0 && (
            <span className="text-[11.5px] text-emerald-800 bg-emerald-500/[0.08] px-2.5 py-1 rounded-md font-medium tabular-nums self-start sm:self-auto">
              {registradosSesion} {registradosSesion === 1 ? 'venta registrada' : 'ventas registradas'} en esta sesión
            </span>
          )}
        </div>

        <PestanasTexto
          ariaLabel="Secciones de Registro de Ventas"
          activa={activeTab}
          onChange={setActiveTab}
          className="px-0"
          items={[
            { id: 'DIGITACION', label: 'Registro de ventas' },
            { id: 'IMPORTAR', label: 'Importación masiva' },
          ]}
        />
      </div>

      {/* DIGITACIÓN RÁPIDA DE VENTAS */}
      {activeTab==='IMPORTAR'?<PasosSire venta={true}/>:<div className="guia-campos">
        <strong>{completo?'Registro avanzado':'Registro rápido'} · Período {periodo}</strong>
        {!fechaValida&&<span role={formFechaContable?"alert":"status"}>Elige una fecha contable de {periodo}. La emisión puede ser de otro mes.</span>}
        {conDetalles?<span>Hay opciones adicionales con datos.</span>:!bannerError&&<button type="button" onClick={()=>cambiarVista(!avanzado)}>
          {avanzado?'Usar registro rápido':'Ver opciones avanzadas · otras bases, impuestos y regímenes'}</button>}
      </div>}
      {activeTab === 'DIGITACION' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-2.5 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
                <h3 className="font-medium text-[#1D1D1F] text-[13px] tracking-[-0.01em]">Digitación Rápida de Comprobante de Venta (RVIE - Subdiario 02)</h3>
              </div>
              <BotonAyudaAtajos
                atajos={[
                  { tecla: 'Ctrl+Enter', descripcion: 'Registrar y contabilizar' },
                  { tecla: 'Ctrl+N', descripcion: 'Limpiar / nuevo comprobante' },
                ]}
              />
            </div>

            {bannerError && (
              <AvisoBanner variante="error" className="rounded-md border border-black/[0.06]">
                {bannerError}
              </AvisoBanner>
            )}

            {/* Fila 1: Comprobante y Numeración */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Tipo Comprobante</label>
                <SelectorEmergente aria-label="Tipo de comprobante"
                  value={formTipo}
                  onChange={(e) => {
                    const tipo = e.target.value;
                    setFormTipo(tipo);
                    if (tipo === '03' && !formSerie.startsWith('B')) setFormSerie('B001');
                    else if (tipo === '01' && !formSerie.startsWith('F')) setFormSerie('F001');
                    else if (tipo === '07' && !formSerie.startsWith('FC') && !formSerie.startsWith('BC')) setFormSerie('FC01');
                    else if (tipo === '08' && !formSerie.startsWith('FD') && !formSerie.startsWith('BD')) setFormSerie('FD01');
                  }}
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                >
                  {tiposVenta.map(codigo=><option key={codigo} value={codigo}>{codigo} - {TABLA_10_TIPO_COMPROBANTE.find(t=>t.codigo===codigo)!.descripcion}</option>)}
                </SelectorEmergente>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Serie</label>
                <input
                  type="text"
                  maxLength={4}
                  value={formSerie}
                  onChange={(e) => setFormSerie(e.target.value.toUpperCase())}
                  placeholder="F001"
                  className="w-full h-8 px-2.5 text-[12px] font-mono font-medium border border-black/[0.10] focus:border-[#1D1D1F] rounded-md uppercase bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Número Correlativo</label>
                <input
                  type="text"
                  value={formNumero}
                  onChange={(e) => setFormNumero(e.target.value)}
                  placeholder="00000123"
                  className="w-full h-8 px-2.5 text-[12px] font-mono font-medium border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>
            </div>

            {/* Fila 2: Fechas y Moneda */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha Emisión</label>
                <input
                  type="date"
                  value={formFechaEmision}
                  onChange={(e) =>  {setFormFechaEmision(e.target.value); if(formTasaIgv!==0.18 && formTasaIgv!==especialPorFecha(e.target.value)) cambiarTasa(0.18);}}
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha Contable</label>
                <input
                  type="date"
                  id="registro-fecha-contable" required aria-invalid={!!formFechaContable&&!fechaValida} aria-label="Fecha contable" value={formFechaContable}
                  onChange={(e) => setFormFechaContable(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Moneda</label>
                <SelectorEmergente
                  value={formMoneda}
                  onChange={(e) => setFormMoneda(e.target.value as any)}
                  className="w-full h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                >
                  <option value="PEN">PEN (Soles - S/)</option>
                  <option value="USD">USD (Dólares - $)</option>
                </SelectorEmergente>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Tipo Cambio (SUNAT Compra)</label>
                <input
                  type="number"
                  step="0.001"
                  value={formTipoCambio}
                  onChange={(e) => setFormTipoCambio(parseFloat(e.target.value) || 1.0)}
                  disabled={formMoneda === 'PEN'}
                  className={`w-full h-8 px-2.5 text-[12px] font-mono font-medium tabular-nums border border-black/[0.10] focus:border-[#1D1D1F] rounded-md text-right outline-none ${
                    formMoneda === 'PEN' ? 'bg-black/[0.02] text-[#6E6E73]' : 'bg-[#FFFFFF] text-[#1D1D1F]'
                  }`}
                />
              </div>
            </div>

            {/* Fila 3: Cliente (Modal Emergente con Búsqueda y Consulta RUC SUNAT) */}
            <div className="p-4 rounded-lg bg-[#FFFFFF] border border-black/[0.08] space-y-3">
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-[#6E6E73]">
                  <Building2 className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.7} />
                  <span>Cliente y Validación SUNAT</span>
                </div>
              </div>

              <SelectorEntidadModal
                empresaId={empresa.id}
                value={formClienteId}
                onChange={(id, entidad) => {
                  setFormClienteId(id);
                  setClienteObjeto(entidad || null);
                }}
                tipoEntidad="CLIENTE"
                anexos={anexosList}
                placeholder="Clic para buscar cliente o consultar RUC en SUNAT..."
                mostrarDetalleFiscal
              />

              {clienteSeleccionado && (
                <div className="p-3 bg-black/[0.02] border border-black/[0.06] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-[11.5px] text-[#6E6E73] truncate">
                      <span className="font-medium text-[#1D1D1F]">Dirección Fiscal: </span>
                      {clienteSeleccionado.direccion || 'Sin dirección registrada en padrón'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded text-[10.5px] font-medium ${
                      (clienteSeleccionado.estadoSunat || 'ACTIVO') === 'ACTIVO'
                        ? 'bg-emerald-500/[0.09] text-emerald-800'
                        : 'bg-red-500/[0.10] text-red-700'
                    }`}>
                      {clienteSeleccionado.estadoSunat || 'ACTIVO'}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10.5px] font-medium ${
                      (clienteSeleccionado.condicionSunat || 'HABIDO') === 'HABIDO'
                        ? 'bg-emerald-500/[0.09] text-emerald-800'
                        : 'bg-red-500/[0.10] text-red-700'
                    }`}>
                      {clienteSeleccionado.condicionSunat || 'HABIDO'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <SelectorCuentaContable label="Cuenta contable de venta" value={formCuentaVenta} onChange={codigo=>setFormCuentaVenta(codigo)} filtroPrefijo="70" tamano="compacto" />
            {/* Fila 4: Desglose Completo de Bases Imponibles y Tributos (RVIE) */}
            <div className="p-4 bg-[#FFFFFF] border border-black/[0.08] rounded-lg space-y-3">
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-2 flex-wrap gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-[#6E6E73] flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.7} />
                  Bases Imponibles y Liquidación Tributaria (RVIE)
                </span>
                <TasaIgv fecha={formFechaEmision} valor={formTasaIgv} cambiar={cambiarTasa}/>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Base Gravada</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formBase || ''}
                    onChange={(e) => handleBaseChange(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">IGV Débito Fiscal</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formIgv || ''}
                    onChange={(e) => setFormIgv(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

              {completo && <>
                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Venta Exonerada (70122)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formBaseExonerada || ''}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setFormBaseExonerada(v);
                      recalcularTotales(formBase, v, formBaseInafecta, formBaseExportacion, formIsc, formIcbper, formOtrosTributos, formTasaIgv);
                    }}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Venta Inafecta (70123)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formBaseInafecta || ''}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setFormBaseInafecta(v);
                      recalcularTotales(formBase, formBaseExonerada, v, formBaseExportacion, formIsc, formIcbper, formOtrosTributos, formTasaIgv);
                    }}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Exportación (70111)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formBaseExportacion || ''}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setFormBaseExportacion(v);
                      recalcularTotales(formBase, formBaseExonerada, formBaseInafecta, v, formIsc, formIcbper, formOtrosTributos, formTasaIgv);
                    }}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">ISC (40121)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formIsc || ''}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setFormIsc(v);
                      recalcularTotales(formBase, formBaseExonerada, formBaseInafecta, formBaseExportacion, v, formIcbper, formOtrosTributos, formTasaIgv);
                    }}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">ICBPER Bolsas (401891)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formIcbper || ''}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setFormIcbper(v);
                      recalcularTotales(formBase, formBaseExonerada, formBaseInafecta, formBaseExportacion, formIsc, v, formOtrosTributos, formTasaIgv);
                    }}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

              </>}
                <div>
                  <label className="block text-[11px] font-medium text-[#1D1D1F] mb-1">Total Comprobante</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formTotal || ''}
                    onChange={(e) => handleTotalChange(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12.5px] font-mono font-semibold tabular-nums text-right text-[#1D1D1F] border border-black/[0.20] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] outline-none"
                  />
                </div>
              </div>
            </div>

              {completo && <>
            {/* Fila 5: Regímenes Tributarios Avanzados (SPOT, Percepción, Anticipo, Gratuito) */}
            <div className="p-4 bg-[#FFFFFF] border border-black/[0.08] rounded-lg space-y-3">
              <div className="text-[11px] font-medium uppercase tracking-wide text-[#6E6E73] border-b border-black/[0.08] pb-2 flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.7} />
                Regímenes Tributarios y Opciones Contables
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Detracción SPOT Clientes */}
                <div className={`p-3 rounded-md border bg-[#FFFFFF] ${
                  formTieneDetraccion ? 'border-black/[0.16]' : 'border-black/[0.08]'
                }`}>
                  <label className="flex items-center gap-2 text-[12px] font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formTieneDetraccion}
                      onChange={(e) => {
                        const check = e.target.checked;
                        setFormTieneDetraccion(check);
                        if (check) {
                          const item = buscarDetraccionPorCodigo(formCodigoBienDetraccion);
                          const pct = item ? item.porcentaje : 12;
                          setFormPctDetraccion(pct);
                          setFormMontoDetraccion(Number((formTotal * (pct / 100)).toFixed(2)));
                        } else {
                          setFormMontoDetraccion(0);
                        }
                      }}
                      className="accent-[#1D1D1F] rounded"
                    />
                    Sujeto a Detracción SPOT Clientes (12121 / 12122)
                  </label>

                  {formTieneDetraccion && (
                    <div className="mt-2.5 space-y-2 text-xs">
                      <div>
                        <span className="text-[10.5px] text-[#6E6E73] font-medium">Bien o Servicio Sujeto:</span>
                        <SelectorEmergente aria-label="Bien o servicio sujeto a detracción"
                          value={formCodigoBienDetraccion}
                          onChange={(e) => {
                            const cod = e.target.value;
                            setFormCodigoBienDetraccion(cod);
                            const item = buscarDetraccionPorCodigo(cod);
                            if (item) {
                              setFormPctDetraccion(item.porcentaje);
                              setFormMontoDetraccion(Number((formTotal * (item.porcentaje / 100)).toFixed(2)));
                            }
                          }}
                          className="w-full h-8 px-2 mt-1 border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-[12px] outline-none"
                        >
                          {CATALOGO_OFICIAL_DETRACCIONES_SUNAT.map((it) => (
                            <option key={it.codigo} value={it.codigo}>
                              {it.codigo} - {it.descripcion} ({it.porcentaje}%)
                            </option>
                          ))}
                        </SelectorEmergente>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="w-1/2">
                          <span className="text-[10.5px] text-[#6E6E73] font-medium">Tasa SPOT (%):</span>
                          <input
                            type="number"
                            value={formPctDetraccion}
                            onChange={(e) => {
                              const pct = parseFloat(e.target.value) || 0;
                              setFormPctDetraccion(pct);
                              setFormMontoDetraccion(Number((formTotal * (pct / 100)).toFixed(2)));
                            }}
                            className="w-full h-8 px-2 mt-1 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                          />
                        </div>
                        <div className="w-1/2">
                          <span className="text-[10.5px] text-[#6E6E73] font-medium">Monto Detracción (S/):</span>
                          <input
                            type="number"
                            step="0.01"
                            value={formMontoDetraccion}
                            onChange={(e) => setFormMontoDetraccion(parseFloat(e.target.value) || 0)}
                            className="w-full h-8 px-2 mt-1 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Percepción de IGV */}
                <div className={`p-3 rounded-md border bg-[#FFFFFF] ${
                  formTienePercepcion ? 'border-black/[0.16]' : 'border-black/[0.08]'
                }`}>
                  <label className="flex items-center gap-2 text-[12px] font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formTienePercepcion}
                      onChange={(e) => {
                        const check = e.target.checked;
                        if (check && formTieneRetencion) {
                          setBannerError('Incompatibilidad normativa: No se puede aplicar Percepción y Retención simultáneamente.');
                          return;
                        }
                        setFormTienePercepcion(check);
                        if (check) {
                          setFormMontoPercepcion(Number((formTotal * (formPctPercepcion / 100)).toFixed(2)));
                        } else {
                          setFormMontoPercepcion(0);
                        }
                      }}
                      className="accent-[#1D1D1F] rounded"
                    />
                    Agente de Percepción de IGV (40113 al Haber)
                  </label>

                  {formTienePercepcion && (
                    <div className="mt-2.5 space-y-2 text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-1/2">
                          <span className="text-[10.5px] text-[#6E6E73] font-medium">Tasa Percepción (%):</span>
                          <SelectorEmergente
                            value={formPctPercepcion}
                            onChange={(e) => {
                              const pct = parseFloat(e.target.value) || 2.0;
                              setFormPctPercepcion(pct);
                              setFormMontoPercepcion(Number((formTotal * (pct / 100)).toFixed(2)));
                            }}
                            className="w-full h-8 px-2 mt-1 border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-[12px] outline-none"
                          >
                            <option value={2.0}>2% Venta Interna de Bienes</option>
                            <option value={0.5}>0.5% Combustibles y Derivados</option>
                          </SelectorEmergente>
                        </div>
                        <div className="w-1/2">
                          <span className="text-[10.5px] text-[#6E6E73] font-medium">Monto Percepción:</span>
                          <input
                            type="number"
                            step="0.01"
                            value={formMontoPercepcion}
                            onChange={(e) => setFormMontoPercepcion(parseFloat(e.target.value) || 0)}
                            className="w-full h-8 px-2 mt-1 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <SelectorCuentaContable label="Cuenta de costo de ventas" value={formCuentaCosto} onChange={codigo=>setFormCuentaCosto(codigo)} filtroPrefijo="69" tamano="compacto" />
              {/* Opciones Adicionales: Anticipo, Gratuito, Costo Kardex */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2.5 border-t border-black/[0.06]">
                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Deducción de Anticipo (1221)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formAnticipoDeducido || ''}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setFormAnticipoDeducido(v);
                      recalcularTotales(formBase, formBaseExonerada, formBaseInafecta, formBaseExportacion, formIsc, formIcbper, formOtrosTributos, formTasaIgv, formDescuentoGlobal, v);
                    }}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Costo de Ventas (Kardex 69/20)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formCostoVenta || ''}
                    onChange={(e) => setFormCostoVenta(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="w-full h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-right border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>

                <div className="flex flex-col justify-center space-y-1.5 pt-2">
                  <label className="flex items-center gap-2 text-[12px] font-normal text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formEsGratuito}
                      onChange={(e) => setFormEsGratuito(e.target.checked)}
                      className="accent-[#1D1D1F] rounded"
                    />
                    Operación a Título Gratuito (659)
                  </label>
                  <label className="flex items-center gap-2 text-[12px] font-normal text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formEsAnticipo}
                      onChange={(e) => setFormEsAnticipo(e.target.checked)}
                      className="accent-[#1D1D1F] rounded"
                    />
                    Emisión de Factura de Anticipo (1221)
                  </label>
                </div>
              </div>
            </div>

              </>}
            {/* Fila 6: Forma de Pago */}
            <div className="p-4 bg-[#FFFFFF] border border-black/[0.08] rounded-lg space-y-2.5">
              <label className="text-[11px] font-medium uppercase tracking-wide text-[#6E6E73] block border-b border-black/[0.08] pb-2">Forma de Pago</label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-[12px] font-normal text-[#1D1D1F] cursor-pointer">
                  <input
                    type="radio"
                    name="formaPagoVenta"
                    checked={formFormaPago === 'CONTADO'}
                    onChange={() => setFormFormaPago('CONTADO')}
                    className="accent-[#1D1D1F]"
                  />
                  Contado
                </label>
                <label className="flex items-center gap-2 text-[12px] font-normal text-[#1D1D1F] cursor-pointer">
                  <input
                    type="radio"
                    name="formaPagoVenta"
                    checked={formFormaPago === 'CREDITO'}
                    onChange={() => setFormFormaPago('CREDITO')}
                    className="accent-[#1D1D1F]"
                  />
                  Crédito (Genera CxC en Cartera)
                </label>
              </div>
              {formFormaPago === 'CREDITO' && (
                <div className="pt-1 flex items-center gap-2 text-[12px]">
                  <span className="text-[#6E6E73]">Plazo en días:</span>
                  <input
                    type="number"
                    value={formDiasCredito}
                    onChange={(e) => setFormDiasCredito(parseInt(e.target.value, 10) || 30)}
                    className="w-20 h-8 px-2 text-[12px] font-mono font-medium tabular-nums text-center border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-[#FFFFFF] text-[#1D1D1F] outline-none"
                  />
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-black/[0.08] flex-wrap gap-2">
              <button
                type="button"
                onClick={limpiarFormulario}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
              >
                Limpiar
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRegistrar(true)}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
                >
                  Guardar Borrador
                </button>
                <button
                  type="button"
                  onClick={() => handleRegistrar(false)}
                  disabled={crearVentaMutation.isPending}
                  className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Registrar y contabilizar</span>
                </button>
              </div>
            </div>
          </div>

          {/* Previsualización Asiento */}
          <div className="lg:col-span-4 bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-4 space-y-3 h-fit sticky top-4">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-2">
              <h3 className="font-medium text-[#6E6E73] text-[11px] uppercase tracking-wide flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.7} />
                Previsualización de Asiento PCGE
              </h3>
              {loadingPreview && <RefreshCw className="w-3.5 h-3.5 text-[#6E6E73] animate-spin" />}
            </div>



            {previewAsiento ? (
              <div className="space-y-3">
                <div className="p-2.5 rounded-md bg-black/[0.02] border border-black/[0.06] text-[11.5px] font-mono">
                  <div className="text-[10px] text-[#6E6E73] uppercase font-medium">Glosa Automática</div>
                  <div className="font-medium text-[#1D1D1F] truncate">{previewAsiento.glosaGeneral}</div>
                </div>

                <div className="border border-black/[0.08] rounded-md overflow-hidden">
                  <table className="w-full text-[11.5px] font-mono border-collapse">
                    <thead className="bg-[#FFFFFF] text-[#6E6E73] font-medium border-b border-black/[0.08] text-[11px]">
                      <tr>
                        <th className="py-2 px-2.5 text-left font-medium">Cuenta</th>
                        <th className="py-2 px-2.5 text-right font-medium">Debe</th>
                        <th className="py-2 px-2.5 text-right font-medium">Haber</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewAsiento.lineas.map((l: any, idx: number) => (
                        <tr key={idx} className="border-b border-black/[0.06] bg-[#FFFFFF] hover:bg-black/[0.025]">
                          <td className="py-2 px-2.5">
                            <div className="font-medium text-[#1D1D1F]">{l.codigoCuenta}</div>
                            <div className="text-[10.5px] text-[#6E6E73] font-sans truncate max-w-[140px]">{l.denominacionCuenta || l.glosaLinea}</div>
                          </td>
                          <td className="py-2 px-2.5 text-right font-medium text-[#1D1D1F] tabular-nums">
                            {l.debe > 0 ? Number(l.debe).toFixed(2) : '-'}
                          </td>
                          <td className="py-2 px-2.5 text-right font-medium text-[#1D1D1F] tabular-nums">
                            {l.haber > 0 ? Number(l.haber).toFixed(2) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-black/[0.02] font-medium text-[#1D1D1F] text-[11.5px]">
                      <tr className="border-t border-black/[0.10]">
                        <td className="py-2.5 px-2.5">Total</td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums">{Number(previewAsiento.totalDebe).toFixed(2)}</td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums">{Number(previewAsiento.totalHaber).toFixed(2)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <AvisoBanner
                  variante={previewAsiento.cuadrado ? 'exito' : 'error'}
                  className="rounded-md border border-black/[0.06]"
                  accion={
                    <span className="font-mono text-[11px] tabular-nums font-medium">
                      {previewAsiento.cuadrado ? `CUADRADO (Dif: S/ 0.00)` : `DESCUADRADO (Dif: S/ ${Number(previewAsiento.diferencia).toFixed(2)})`}
                    </span>
                  }
                >
                  Partida Doble
                </AvisoBanner>

                {previewAsiento.metodoInventario && (
                  <div className="p-2.5 rounded-md bg-black/[0.02] border border-black/[0.06] text-[11px] text-[#6E6E73] font-mono">
                    Método de Inventario: <strong className="text-[#1D1D1F] font-medium">{previewAsiento.metodoInventario}</strong>
                    {previewAsiento.metodoInventario === 'PERMANENTE' && ' (Costo integrado en venta)'}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center border border-dashed border-black/[0.12] rounded-md text-[#6E6E73] text-[11.5px]">
                <FileText className="w-7 h-7 mx-auto mb-2 text-[#6E6E73] opacity-60" strokeWidth={1.5} />
                Ingrese un importe o configure la venta para previsualizar el asiento contable en partida doble.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VISTA 2: IMPORTACIÓN ASISTIDA DE REGISTROS SIRE (RVIE)                    */}
      {/* ========================================================================= */}
      {activeTab === 'IMPORTAR' && (
        <ImportadorSireView
          tipo="VENTAS"
          empresa={empresa}
          periodo={periodo}
          onFinalizado={() => {
            setActiveTab('DIGITACION');
            success('Lote de ventas importado correctamente.', 'Importación Completada');
          }}
        />
      )}
    </div>
  );
};
