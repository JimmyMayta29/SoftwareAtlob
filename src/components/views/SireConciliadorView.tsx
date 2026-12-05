import React, { useState } from 'react';
import { 
  FileCheck, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  Download, 
  Search, 
  FileSpreadsheet, 
  ArrowRightLeft, 
  Eye, 
  Sparkles,
  FileCode2,
  Check,
  X,
  AlertCircle,
  HelpCircle,
  Clock,
  Layers,
  Settings2,
  Send,
  History,
  RotateCcw,
  Plus,
  ShieldCheck,
  FileArchive
} from 'lucide-react';
import { Comprobante, EmpresaCliente } from '../../types';
import { 
  useSireConexionEstado,
  useSireConciliacion, 
  useDescargarPropuestaSire, 
  useAplicarConciliacionSire,
  useRevertirLineaSire,
  useReglasProveedorSire,
  useGuardarReglaProveedorSire,
  useAceptarPropuestaOficialSire,
  useReemplazarPropuestaOficialSire,
  useRegistrarAjustePosteriorSire
} from '../../hooks/useSire';
import { generarSireRceTxt } from '../../services/sireTxtGenerator';
import { useToast } from '../../context/ToastContext';
import { SelectorCuentaContable } from '../common/SelectorCuentaContable';
import { AvisoBanner } from '../ui/AvisoBanner';
import { PestanasTexto } from '../ui/PestanasTexto';

interface SireConciliadorViewProps {
  compras: Comprobante[];
  empresa: EmpresaCliente;
  periodo: string;
  onImportarComprobanteSunat?: (comprobante: Comprobante) => void;
}

type MainTab = 'CONCILIACION' | 'REGLAS' | 'CIERRE_OFICIAL' | 'AJUSTES_POSTERIORES';

export const SireConciliadorView: React.FC<SireConciliadorViewProps> = ({
  compras,
  empresa,
  periodo: initialPeriodo,
  onImportarComprobanteSunat
}) => {
  const { success, error, info, warning } = useToast();
  const [periodo, setPeriodo] = useState(initialPeriodo || '2026-09');
  const [activeMainTab, setActiveMainTab] = useState<MainTab>('CONCILIACION');
  const [tabRegistro, setTabRegistro] = useState<'COMPRAS' | 'VENTAS'>('COMPRAS');
  const [filtroEstado, setFiltroEstado] = useState<string>('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [lineaDetalle, setLineaDetalle] = useState<any | null>(null);

  // Modals state
  const [motivoModal, setMotivoModal] = useState<{ open: boolean; accion: 'OBSERVAR' | 'IGNORAR'; lineas: string[] }>({
    open: false,
    accion: 'OBSERVAR',
    lineas: []
  });
  const [motivoTexto, setMotivoTexto] = useState('');

  const [revertirModal, setRevertirModal] = useState<{ open: boolean; lineaId: string; comprobante: string }>({
    open: false,
    lineaId: '',
    comprobante: ''
  });
  const [revertirMotivo, setRevertirMotivo] = useState('');

  // Ticket Modal state
  const [ticketModal, setTicketModal] = useState<{ open: boolean; ticket: string; operacion: string; detalle: any } | null>(null);

  // New Rule Form
  const [nuevaRegla, setNuevaRegla] = useState({
    proveedorRuc: '',
    proveedorRazonSocial: '',
    destinoCompra: '1' as '1' | '2' | '3' | '4',
    cuentaContableDefault: '60111',
    centroCostoDefault: 'CC-ADM'
  });

  // Ajuste Posterior Form
  const [nuevoAjuste, setNuevoAjuste] = useState({
    periodoAjuste: '2026-09',
    periodoAfectado: '2026-05',
    serie: 'F001',
    numero: '00004521',
    tipoComprobante: '01',
    rucEmisor: '20555888991',
    razonSocialEmisor: 'PROVEEDOR RECTIFICADO SAC',
    baseImponible: '1500.00',
    igv: '270.00',
    total: '1770.00'
  });

  // Queries & Mutations
  const { data: estadoConexion } = useSireConexionEstado(empresa.id);
  const esModoSimulado = Boolean(estadoConexion ? estadoConexion.modoSimulado : (empresa.esDemo || true));
  const { data: conciliacion, isLoading, refetch } = useSireConciliacion(empresa.id, tabRegistro, periodo);
  const { data: reglasProveedor = [], refetch: refetchReglas } = useReglasProveedorSire(empresa.id);

  const descargarMutation = useDescargarPropuestaSire(empresa.id);
  const aplicarMutation = useAplicarConciliacionSire(empresa.id);
  const revertirMutation = useRevertirLineaSire(empresa.id);
  const guardarReglaMutation = useGuardarReglaProveedorSire(empresa.id);
  const aceptarOficialMutation = useAceptarPropuestaOficialSire(empresa.id);
  const reemplazarOficialMutation = useReemplazarPropuestaOficialSire(empresa.id);
  const ajustePosteriorMutation = useRegistrarAjustePosteriorSire(empresa.id);

  // Handlers
  const handleDescargarPropuesta = async () => {
    try {
      await descargarMutation.mutateAsync({ tipo: tabRegistro, periodo });
      await refetch();
      success(`Propuesta SUNAT SIRE (${tabRegistro}) descargada y conciliada exitosamente.`, 'SIRE Sincronizado');
    } catch (err: any) {
      error(err.message || 'Error de red con servidor SIRE SUNAT', 'Fallo al Descargar');
    }
  };

  const handleAceptarIndividual = async (lineaId: string) => {
    try {
      await aplicarMutation.mutateAsync({
        accion: 'ACEPTAR',
        lineasIds: [lineaId]
      });
      success('Comprobante aceptado e incorporado atómicamente a la contabilidad.', 'Aceptación SIRE');
    } catch (err: any) {
      error(err.message || 'Error al aceptar comprobante', 'Error de Operación');
    }
  };

  const handleConfirmarMotivo = async () => {
    if (!motivoModal.lineas.length) return;
    try {
      await aplicarMutation.mutateAsync({
        accion: motivoModal.accion,
        lineasIds: motivoModal.lineas,
        motivo: motivoTexto || undefined
      });
      success(`Acción ${motivoModal.accion} aplicada a ${motivoModal.lineas.length} comprobante(s).`, 'SIRE Procesado');
      setMotivoModal({ open: false, accion: 'OBSERVAR', lineas: [] });
      setMotivoTexto('');
      setSelectedLines([]);
    } catch (err: any) {
      error(err.message || 'Error aplicando acción', 'Error');
    }
  };

  const handleConfirmarReversion = async () => {
    if (!revertirModal.lineaId) return;
    try {
      const res: any = await revertirMutation.mutateAsync({
        lineaId: revertirModal.lineaId,
        motivo: revertirMotivo || 'Reversión voluntaria de propuesta SIRE por ajuste'
      });
      success(
        `Aceptación revertida con éxito. Contra-asiento de extorno generado ID: ${res.extornoId || 'OK'}`,
        'Extorno Contable Generado'
      );
      setRevertirModal({ open: false, lineaId: '', comprobante: '' });
      setRevertirMotivo('');
    } catch (err: any) {
      error(err.message || 'Error al revertir aceptación', 'Fallo de Extorno');
    }
  };

  const handleCrearRegla = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevaRegla.proveedorRuc || nuevaRegla.proveedorRuc.length !== 11) {
      warning('El RUC del proveedor debe tener exactamente 11 dígitos.', 'Validación');
      return;
    }
    try {
      await guardarReglaMutation.mutateAsync(nuevaRegla);
      success(`Regla para proveedor ${nuevaRegla.proveedorRuc} guardada exitosamente.`, 'Regla Activa');
      setNuevaRegla({
        proveedorRuc: '',
        proveedorRazonSocial: '',
        destinoCompra: '1',
        cuentaContableDefault: '60111',
        centroCostoDefault: 'CC-ADM'
      });
      refetchReglas();
    } catch (err: any) {
      error(err.message || 'Error guardando regla', 'Error');
    }
  };

  const handleAceptarOficialPropuesta = async () => {
    if (esModoSimulado) {
      warning('Operación bloqueada: No se puede enviar a SUNAT una propuesta en modo [SIMULADO]. Configure credenciales SOL reales.', 'Simulación Bloqueada');
      return;
    }
    try {
      const res: any = await aceptarOficialMutation.mutateAsync({ tipo: tabRegistro, periodo });
      setTicketModal({
        open: true,
        ticket: res.ticket,
        operacion: 'ACEPTACION_PROPUESTA_SIRE',
        detalle: res
      });
      success(`Propuesta oficial ${tabRegistro} aceptada. Ticket emitido: ${res.ticket}`, 'Ticket SUNAT Emitido');
    } catch (err: any) {
      error(err.message || 'Error en aceptación oficial', 'Fallo SUNAT');
    }
  };

  const handleReemplazarOficialPropuesta = async () => {
    if (esModoSimulado) {
      warning('Operación bloqueada: No se puede exportar ni enviar reemplazo para SOL en modo [SIMULADO]. Configure credenciales SOL reales.', 'Simulación Bloqueada');
      return;
    }
    try {
      const { nombreArchivo, contenido } = generarSireRceTxt(empresa.ruc, periodo, compras);
      const res: any = await reemplazarOficialMutation.mutateAsync({
        tipo: tabRegistro,
        periodo,
        archivoContenidoTxt: contenido
      });
      setTicketModal({
        open: true,
        ticket: res.ticket,
        operacion: 'REEMPLAZO_PROPUESTA_SIRE',
        detalle: { ...res, archivoNombre: nombreArchivo }
      });
      success(`Archivo de reemplazo enviado. Ticket SUNAT emitido: ${res.ticket}`, 'Reemplazo Registrado');
    } catch (err: any) {
      error(err.message || 'Error reemplazando propuesta', 'Fallo SUNAT');
    }
  };

  const handleGuardarAjustePosterior = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res: any = await ajustePosteriorMutation.mutateAsync({
        tipo: tabRegistro,
        periodoAjuste: nuevoAjuste.periodoAjuste,
        periodoAfectado: nuevoAjuste.periodoAfectado,
        comprobante: {
          serie: nuevoAjuste.serie,
          numero: nuevoAjuste.numero,
          tipoComprobante: nuevoAjuste.tipoComprobante,
          rucEmisor: nuevoAjuste.rucEmisor,
          razonSocialEmisor: nuevoAjuste.razonSocialEmisor,
          baseImponible: parseFloat(nuevoAjuste.baseImponible) || 0,
          igv: parseFloat(nuevoAjuste.igv) || 0,
          total: parseFloat(nuevoAjuste.total) || 0
        }
      });
      success(
        `Ajuste posterior registrado para período ${nuevoAjuste.periodoAfectado}. Seguimiento ID: ${res.ajusteId || res.id}`,
        'Ajuste SIRE Guardado'
      );
    } catch (err: any) {
      error(err.message || 'Error registrando ajuste posterior', 'Fallo');
    }
  };

  const handleDescargarReemplazo = () => {
    if (esModoSimulado) {
      warning('Operación bloqueada: No se puede exportar ni descargar archivos de reemplazo para SOL en modo [SIMULADO].', 'Descarga Bloqueada');
      return;
    }
    const { nombreArchivo, contenido } = generarSireRceTxt(empresa.ruc, periodo, compras);
    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo.replace('000804', '000804_REEMPLAZO');
    a.click();
    URL.revokeObjectURL(url);
    info(`Archivo plano ${a.download} descargado para validación en el cliente SIRE SUNAT.`);
  };

  const lineas = conciliacion?.lineas || [];
  const filtradas = lineas.filter(l => {
    if (filtroEstado !== 'TODOS' && l.estadoConciliacion !== filtroEstado) return false;
    if (searchTerm) {
      const s = searchTerm.toLowerCase();
      return (
        l.serie?.toLowerCase().includes(s) ||
        l.numero?.toLowerCase().includes(s) ||
        l.rucEmisor?.toLowerCase().includes(s) ||
        l.razonSocialEmisor?.toLowerCase().includes(s)
      );
    }
    return true;
  });

  const toggleSelectAll = () => {
    if (selectedLines.length === filtradas.length) {
      setSelectedLines([]);
    } else {
      setSelectedLines(filtradas.map(l => l.id));
    }
  };

  return (
    <div className="space-y-5 bg-[#FFFFFF] text-[#1D1D1F]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] pb-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold text-[#1D1D1F] tracking-tight flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-[#1D1D1F]" />
              Conciliador & Cierre Automatizado SUNAT SIRE (RCE & RVIE)
            </h2>
            {esModoSimulado && (
              <span className="text-[11px] font-medium px-2 py-0.5 bg-[#FFFBEB] border border-[#F59E0B]/30 text-[#92400E] rounded-md flex items-center gap-1.5" title="Modo Simulado: Las operaciones de envío y descarga para SOL están bloqueadas">
                <AlertTriangle className="w-3 h-3 text-[#B45309]" />
                [SIMULADO]
              </span>
            )}
          </div>
          <p className="text-[12px] text-[#6E6E73] mt-0.5">
            Cruce algorítmico por clave única (RUC-Tipo-Serie-Número), clasificación en los 8 estados normativos y cierre oficial con Tickets SUNAT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Selector */}
          <input
            type="month"
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
            className="px-3 py-2 rounded-md border border-black/[0.10] bg-[#FFFFFF] text-[12px] font-medium text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
          />

          <button
            onClick={handleDescargarPropuesta}
            disabled={descargarMutation.isPending}
            className={
              activeMainTab === 'CONCILIACION'
                ? 'bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-50 text-white font-medium py-2 px-3.5 rounded-md text-[12px] flex items-center gap-1.5 transition cursor-pointer'
                : 'bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] disabled:opacity-50 font-normal py-2 px-3 rounded-md text-[12px] flex items-center gap-1.5 transition cursor-pointer'
            }
          >
            <RefreshCw className={`w-3.5 h-3.5 ${descargarMutation.isPending ? 'animate-spin' : ''}`} />
            {descargarMutation.isPending ? 'Descargando...' : 'Descargar Propuesta SIRE'}
          </button>

          <button
            onClick={handleDescargarReemplazo}
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] flex items-center gap-1.5 transition cursor-pointer"
            title="Genera el archivo plano oficial de reemplazo de propuesta SIRE 8.4"
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#6E6E73]" />
            Exportar TXT Reemplazo
          </button>
        </div>
      </div>

      {esModoSimulado && (
        <AvisoBanner variante="aviso" titulo="Conexión SIRE en modo simulado">
          Las operaciones de envío oficial a SUNAT y exportación de archivos de reemplazo para SOL se encuentran bloqueadas mientras el conector opere en modo [SIMULADO].
        </AvisoBanner>
      )}

      {/* Main Feature Tabs */}
      <PestanasTexto<MainTab>
        ariaLabel="Secciones de Conciliador SIRE"
        activa={activeMainTab}
        onChange={setActiveMainTab}
        items={[
          { id: 'CONCILIACION', label: 'Conciliación & Cruce' },
          { id: 'REGLAS', label: 'Reglas de Proveedor', contador: reglasProveedor.length },
          { id: 'CIERRE_OFICIAL', label: 'Cierre Oficial & Tickets' },
          { id: 'AJUSTES_POSTERIORES', label: 'Ajustes Posteriores (Anexos 11-13)' },
        ]}
        derecha={
          <div className="flex items-center gap-4" role="group" aria-label="Tipo de registro SIRE">
            {([
              { id: 'COMPRAS', label: 'RCE (Compras 8.4)' },
              { id: 'VENTAS', label: 'RVIE (Ventas 14.4)' },
            ] as const).map((reg) => {
              const activo = tabRegistro === reg.id;
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => setTabRegistro(reg.id)}
                  aria-pressed={activo}
                  className={`relative bg-transparent border-0 py-2.5 text-[12px] transition-colors cursor-pointer ${
                    activo ? 'font-medium text-[#1D1D1F]' : 'font-normal text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {reg.label}
                  {activo && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#1D1D1F]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        }
      />

      {/* ------------------------------------------------------------- */}
      {/* TAB 1: CONCILIACION & CRUCE ALGORITMICO                       */}
      {/* ------------------------------------------------------------- */}
      {activeMainTab === 'CONCILIACION' && (
        <div className="space-y-4">
          {/* Summary KPI Cards with all 8 normative SIRE states */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            <div
              onClick={() => setFiltroEstado('COINCIDE')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${filtroEstado === 'COINCIDE' ? 'border-[#1D1D1F] bg-black/[0.02]' : 'border-black/[0.08] hover:bg-black/[0.02]'}`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Coinciden</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1D1D1F]" />
              </div>
              <div className="text-xl font-semibold text-[#1D1D1F] font-mono tabular-nums">
                {conciliacion?.totalCoinciden ?? 0}
              </div>
              <span className="text-[10px] text-[#6E6E73] font-normal">Cuadre exacto</span>
            </div>

            <div
              onClick={() => setFiltroEstado('SOLO_EN_SUNAT')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${filtroEstado === 'SOLO_EN_SUNAT' ? 'border-[#1D1D1F] bg-black/[0.02]' : 'border-black/[0.08] hover:bg-black/[0.02]'}`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Solo SUNAT</span>
                <AlertTriangle className="w-3.5 h-3.5 text-[#1D1D1F]" />
              </div>
              <div className="text-xl font-semibold text-[#1D1D1F] font-mono tabular-nums">
                {conciliacion?.totalSoloSunat ?? 0}
              </div>
              <span className="text-[10px] text-[#6E6E73] font-normal">Por incorporar</span>
            </div>

            <div
              onClick={() => setFiltroEstado('SOLO_EN_SISTEMA')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${filtroEstado === 'SOLO_EN_SISTEMA' ? 'border-[#1D1D1F] bg-black/[0.02]' : 'border-black/[0.08] hover:bg-black/[0.02]'}`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Solo ERP</span>
                <Layers className="w-3.5 h-3.5 text-[#1D1D1F]" />
              </div>
              <div className="text-xl font-semibold text-[#1D1D1F] font-mono tabular-nums">
                {conciliacion?.totalSoloSistema ?? 0}
              </div>
              <span className="text-[10px] text-[#6E6E73] font-normal">No en SUNAT</span>
            </div>

            <div
              onClick={() => setFiltroEstado('DIFERENCIA_IMPORTE')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${
                filtroEstado === 'DIFERENCIA_IMPORTE'
                  ? 'border-[#B91C1C] bg-[#FEF2F2]/50'
                  : (conciliacion?.totalDiferencias ?? 0) > 0
                  ? 'border-[#B91C1C]/35 hover:bg-black/[0.02]'
                  : 'border-black/[0.08] hover:bg-black/[0.02]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Diferencia</span>
                <AlertCircle className={`w-3.5 h-3.5 ${(conciliacion?.totalDiferencias ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`} />
              </div>
              <div className={`text-xl font-semibold font-mono tabular-nums ${(conciliacion?.totalDiferencias ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`}>
                {conciliacion?.totalDiferencias ?? 0}
              </div>
              <span className={`text-[10px] font-normal ${(conciliacion?.totalDiferencias ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#6E6E73]'}`}>Importe / IGV</span>
            </div>

            <div
              onClick={() => setFiltroEstado('ANULADO_EN_SUNAT')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${
                filtroEstado === 'ANULADO_EN_SUNAT'
                  ? 'border-[#B91C1C] bg-[#FEF2F2]/50'
                  : (conciliacion?.totalAnuladosSunat ?? 0) > 0
                  ? 'border-[#B91C1C]/35 hover:bg-black/[0.02]'
                  : 'border-black/[0.08] hover:bg-black/[0.02]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Anulado SUNAT</span>
                <X className={`w-3.5 h-3.5 ${(conciliacion?.totalAnuladosSunat ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`} />
              </div>
              <div className={`text-xl font-semibold font-mono tabular-nums ${(conciliacion?.totalAnuladosSunat ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`}>
                {conciliacion?.totalAnuladosSunat ?? 0}
              </div>
              <span className={`text-[10px] font-normal ${(conciliacion?.totalAnuladosSunat ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#6E6E73]'}`}>Baja en SUNAT</span>
            </div>

            <div
              onClick={() => setFiltroEstado('PERIODO_DISTINTO')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${filtroEstado === 'PERIODO_DISTINTO' ? 'border-[#1D1D1F] bg-black/[0.02]' : 'border-black/[0.08] hover:bg-black/[0.02]'}`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Período Distinto</span>
                <Clock className="w-3.5 h-3.5 text-[#1D1D1F]" />
              </div>
              <div className="text-xl font-semibold text-[#1D1D1F] font-mono tabular-nums">
                {conciliacion?.totalPeriodoDistinto ?? 0}
              </div>
              <span className="text-[10px] text-[#6E6E73] font-normal">Otro mes</span>
            </div>

            <div
              onClick={() => setFiltroEstado('DIFERENCIA_OTROS_CAMPOS')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${filtroEstado === 'DIFERENCIA_OTROS_CAMPOS' ? 'border-[#1D1D1F] bg-black/[0.02]' : 'border-black/[0.08] hover:bg-black/[0.02]'}`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Otros Campos</span>
                <ArrowRightLeft className="w-3.5 h-3.5 text-[#1D1D1F]" />
              </div>
              <div className="text-xl font-semibold text-[#1D1D1F] font-mono tabular-nums">
                {conciliacion?.totalDiferenciaOtrosCampos ?? 0}
              </div>
              <span className="text-[10px] text-[#6E6E73] font-normal">Moneda/Fechas</span>
            </div>

            <div
              onClick={() => setFiltroEstado('POSIBLE_DUPLICADO')}
              className={`bg-[#FFFFFF] border rounded-lg p-3 cursor-pointer transition ${
                filtroEstado === 'POSIBLE_DUPLICADO'
                  ? 'border-[#B91C1C] bg-[#FEF2F2]/50'
                  : (conciliacion?.totalPosibleDuplicado ?? 0) > 0
                  ? 'border-[#B91C1C]/35 hover:bg-black/[0.02]'
                  : 'border-black/[0.08] hover:bg-black/[0.02]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] mb-1">
                <span>Duplicado</span>
                <Layers className={`w-3.5 h-3.5 ${(conciliacion?.totalPosibleDuplicado ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`} />
              </div>
              <div className={`text-xl font-semibold font-mono tabular-nums ${(conciliacion?.totalPosibleDuplicado ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`}>
                {conciliacion?.totalPosibleDuplicado ?? 0}
              </div>
              <span className={`text-[10px] font-normal ${(conciliacion?.totalPosibleDuplicado ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#6E6E73]'}`}>Posible doble</span>
            </div>
          </div>

          {/* Batch Actions Bar */}
          {selectedLines.length > 0 && (
            <div className="p-3 bg-[#FAFAFB] border border-black/[0.08] rounded-lg flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-[#1D1D1F]">
                {selectedLines.length} comprobante(s) seleccionado(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => aplicarMutation.mutateAsync({ accion: 'ACEPTAR', lineasIds: selectedLines })}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-medium py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
                >
                  Aceptar en Lote
                </button>
                <button
                  onClick={() => setMotivoModal({ open: true, accion: 'OBSERVAR', lineas: selectedLines })}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
                >
                  Observar en Lote
                </button>
                <button
                  onClick={() => setMotivoModal({ open: true, accion: 'IGNORAR', lineas: selectedLines })}
                  className="bg-transparent border border-black/[0.10] text-[#B91C1C] hover:bg-[#FEF2F2] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
                >
                  Ignorar en Lote
                </button>
              </div>
            </div>
          )}

          {/* Filter and Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.08] pb-1">
            <div className="flex flex-wrap items-center gap-5">
              {[
                { key: 'TODOS', label: 'Todos' },
                { key: 'COINCIDE', label: 'Coinciden' },
                { key: 'SOLO_EN_SUNAT', label: 'Solo SUNAT' },
                { key: 'SOLO_EN_SISTEMA', label: 'Solo ERP' },
                { key: 'DIFERENCIA_IMPORTE', label: 'Diferencia Importe' },
                { key: 'ANULADO_EN_SUNAT', label: 'Anulado SUNAT' }
              ].map(({ key, label }) => {
                const activo = filtroEstado === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFiltroEstado(key)}
                    aria-pressed={activo}
                    className={`relative bg-transparent border-0 py-2.5 text-[12px] transition-colors cursor-pointer ${
                      activo ? 'font-medium text-[#1D1D1F]' : 'font-normal text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {label}
                    {activo && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#1D1D1F]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64 pb-1.5 sm:pb-1">
              <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar por serie, número o RUC..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-[12px] bg-[#FFFFFF] border border-black/[0.10] rounded-md focus:outline-none focus:border-black/[0.30] text-[#1D1D1F]"
              />
            </div>
          </div>

          {/* Comparison Table */}
          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse bg-[#FFFFFF]">
              <thead className="bg-[#FFFFFF] text-[#6E6E73] text-[11px] font-medium border-b border-black/[0.08]">
                <tr>
                  <th className="py-2.5 px-3 w-8 font-medium">
                    <input
                      type="checkbox"
                      checked={selectedLines.length > 0 && selectedLines.length === filtradas.length}
                      onChange={toggleSelectAll}
                      className="rounded border-black/[0.20]"
                    />
                  </th>
                  <th className="py-2.5 px-3 font-medium">Comprobante</th>
                  <th className="py-2.5 px-3 font-medium">Emisión</th>
                  <th className="py-2.5 px-3 font-medium">Proveedor / RUC</th>
                  <th className="py-2.5 px-3 text-right font-medium">Base SUNAT</th>
                  <th className="py-2.5 px-3 text-right font-medium">Total SUNAT</th>
                  <th className="py-2.5 px-3 text-right font-medium">Total ERP</th>
                  <th className="py-2.5 px-3 text-center font-medium">Estado Normativo</th>
                  <th className="py-2.5 px-3 text-center font-medium">Decisión</th>
                  <th className="py-2.5 px-3 text-center font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="text-[12px] text-[#1D1D1F]">
                {filtradas.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-[#6E6E73]">
                      No se encontraron comprobantes para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  filtradas.map((l) => (
                    <tr key={l.id} className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={selectedLines.includes(l.id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedLines(prev => [...prev, l.id]);
                            else setSelectedLines(prev => prev.filter(x => x !== l.id));
                          }}
                          className="rounded border-black/[0.20]"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#1D1D1F] font-mono">
                        {l.serie}-{l.numero}
                        <span className="block text-[10px] font-normal text-[#6E6E73]">Tipo {l.tipoComprobante}</span>
                      </td>
                      <td className="py-2.5 px-3 text-[#6E6E73] font-mono">{l.fechaEmision}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[#1D1D1F] truncate max-w-[200px]">{l.razonSocialEmisor}</div>
                        <span className="text-[10px] text-[#6E6E73] font-mono">{l.rucEmisor}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-normal text-[#1D1D1F]">
                        S/ {(l.baseSunat || 0).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#1D1D1F]">
                        S/ {(l.totalSunat || 0).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#6E6E73]">
                        {l.totalSistema !== undefined ? `S/ ${l.totalSistema.toFixed(2)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {l.estadoConciliacion === 'COINCIDE' && (
                          <span className="text-[11px] font-medium text-[#065F46] bg-[#ECFDF5] border border-[#10B981]/25 px-2 py-0.5 rounded-md">
                            Coincide
                          </span>
                        )}
                        {l.estadoConciliacion === 'SOLO_EN_SUNAT' && (
                          <span className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#F59E0B]/30 px-2 py-0.5 rounded-md">
                            Solo SUNAT
                          </span>
                        )}
                        {l.estadoConciliacion === 'SOLO_EN_SISTEMA' && (
                          <span className="text-[11px] font-medium text-[#1D1D1F] bg-black/[0.04] border border-black/[0.08] px-2 py-0.5 rounded-md">
                            Solo ERP
                          </span>
                        )}
                        {l.estadoConciliacion === 'DIFERENCIA_IMPORTE' && (
                          <span className="text-[11px] font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#EF4444]/25 px-2 py-0.5 rounded-md">
                            Diferencia (S/ {(l.diferenciaTotal || 0).toFixed(2)})
                          </span>
                        )}
                        {l.estadoConciliacion === 'ANULADO_EN_SUNAT' && (
                          <span className="text-[11px] font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#EF4444]/25 px-2 py-0.5 rounded-md">
                            Anulado SUNAT
                          </span>
                        )}
                        {l.estadoConciliacion === 'PERIODO_DISTINTO' && (
                          <span className="text-[11px] font-medium text-[#1D1D1F] bg-black/[0.04] border border-black/[0.08] px-2 py-0.5 rounded-md">
                            Período Distinto
                          </span>
                        )}
                        {l.estadoConciliacion === 'DIFERENCIA_OTROS_CAMPOS' && (
                          <span className="text-[11px] font-medium text-[#1D1D1F] bg-black/[0.04] border border-black/[0.08] px-2 py-0.5 rounded-md">
                            Diferencia Campos
                          </span>
                        )}
                        {l.estadoConciliacion === 'POSIBLE_DUPLICADO' && (
                          <span className="text-[11px] font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#EF4444]/25 px-2 py-0.5 rounded-md">
                            Duplicado
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`text-[11px] px-2 py-0.5 rounded-md font-medium bg-transparent border border-black/[0.10] ${
                          l.decision === 'IGNORADA' ? 'text-[#6E6E73]' : 'text-[#1D1D1F]'
                        }`}>
                          {l.decision}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {l.decision !== 'ACEPTADA' ? (
                            <button
                              onClick={() => handleAceptarIndividual(l.id)}
                              className="p-2 bg-transparent border border-black/[0.10] hover:bg-black/[0.04] text-[#1D1D1F] rounded-md transition cursor-pointer"
                              title="Aceptar comprobante e incorporar a contabilidad aplicando reglas"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() => setRevertirModal({
                                open: true,
                                lineaId: l.id,
                                comprobante: `${l.serie}-${l.numero}`
                              })}
                              className="p-2 bg-transparent border border-black/[0.10] hover:bg-[#FEF2F2] text-[#B91C1C] rounded-md transition cursor-pointer"
                              title="Revertir aceptación con contra-asiento de extorno"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => setMotivoModal({ open: true, accion: 'OBSERVAR', lineas: [l.id] })}
                            className="p-2 bg-transparent border border-black/[0.10] hover:bg-black/[0.04] text-[#1D1D1F] rounded-md transition cursor-pointer"
                            title="Observar comprobante con motivo"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setMotivoModal({ open: true, accion: 'IGNORAR', lineas: [l.id] })}
                            className="p-2 bg-transparent border border-black/[0.10] hover:bg-[#FEF2F2] text-[#B91C1C] rounded-md transition cursor-pointer"
                            title="Ignorar comprobante"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 2: REGLAS INTELIGENTES POR PROVEEDOR (FASE 9.2)           */}
      {/* ------------------------------------------------------------- */}
      {activeMainTab === 'REGLAS' && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5">
            <h3 className="text-base font-semibold text-[#1D1D1F] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#1D1D1F]" />
              Motor de Clasificación y Reglas Automáticas por Proveedor
            </h3>
            <p className="text-[12px] text-[#6E6E73] mt-1 max-w-3xl leading-relaxed">
              Define para cada RUC proveedor su tipo de destino fiscal (Destinos 1 al 4 de la R.S. N° 000112-2021/SUNAT), su cuenta contable de costo o gasto PCGE (60, 63, 65) y centro de costos. Al aceptar una propuesta SIRE en bloque o individualmente, el sistema aplicará automáticamente estas reglas sin intervención manual.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create Rule Form */}
            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5">
              <h4 className="text-sm font-semibold text-[#1D1D1F] mb-3 flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#1D1D1F]" />
                Registrar Nueva Regla
              </h4>
              <form onSubmit={handleCrearRegla} className="space-y-3 text-[12px]">
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">RUC Proveedor (11 dígitos):</label>
                  <input
                    type="text"
                    maxLength={11}
                    required
                    value={nuevaRegla.proveedorRuc}
                    onChange={(e) => setNuevaRegla({ ...nuevaRegla, proveedorRuc: e.target.value })}
                    placeholder="20555888991"
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Razón Social:</label>
                  <input
                    type="text"
                    required
                    value={nuevaRegla.proveedorRazonSocial}
                    onChange={(e) => setNuevaRegla({ ...nuevaRegla, proveedorRazonSocial: e.target.value })}
                    placeholder="COMERCIAL ANDINA SAC"
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Destino Compra (R.S. 112-2021):</label>
                  <select
                    value={nuevaRegla.destinoCompra}
                    onChange={(e) => setNuevaRegla({ ...nuevaRegla, destinoCompra: e.target.value as any })}
                    className="w-full px-3 py-2 border border-black/[0.10] rounded-md text-[#1D1D1F] bg-[#FFFFFF] font-normal focus:outline-none focus:border-black/[0.30]"
                  >
                    <option value="1">Destino 1: Adquisición Gravada (100% Crédito Fiscal)</option>
                    <option value="2">Destino 2: Adquisición Destinada a Ventas Gravadas y No Gravadas (Prorrata)</option>
                    <option value="3">Destino 3: Adquisición Destinada a Ventas No Gravadas (Sin Crédito Fiscal)</option>
                    <option value="4">Destino 4: Adquisición No Gravada (Inafecta / Exonerada)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <SelectorCuentaContable
                      label="Cuenta PCGE:"
                      value={nuevaRegla.cuentaContableDefault}
                      onChange={(c) => setNuevaRegla({ ...nuevaRegla, cuentaContableDefault: c })}
                      placeholder="60111..."
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#1D1D1F] mb-1">Centro Costos:</label>
                    <input
                      type="text"
                      value={nuevaRegla.centroCostoDefault}
                      onChange={(e) => setNuevaRegla({ ...nuevaRegla, centroCostoDefault: e.target.value })}
                      placeholder="CC-ADM"
                      className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={guardarReglaMutation.isPending}
                  className="w-full mt-2 bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-50 text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {guardarReglaMutation.isPending ? 'Guardando...' : 'Guardar Regla'}
                </button>
              </form>
            </div>

            {/* List of Rules */}
            <div className="lg:col-span-2 bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5 space-y-3">
              <h4 className="text-sm font-semibold text-[#1D1D1F] flex items-center justify-between">
                <span>Catálogo de Reglas Activas ({reglasProveedor.length})</span>
                <span className="text-[11px] text-[#6E6E73] font-normal">Aislamiento por Empresa Activo</span>
              </h4>

              {reglasProveedor.length === 0 ? (
                <div className="py-12 text-center text-[#6E6E73] text-[12px]">
                  Aún no se han configurado reglas específicas por proveedor. El sistema utilizará la clasificación predeterminada de Destino 1 (Crédito Fiscal).
                </div>
              ) : (
                <div className="divide-y divide-black/[0.06] text-[12px]">
                  {reglasProveedor.map((regla: any) => (
                    <div key={regla.id || regla.proveedorRuc} className="py-3 flex items-center justify-between gap-4 hover:bg-black/[0.02] px-1 rounded transition-colors">
                      <div>
                        <div className="font-medium text-[#1D1D1F]">{regla.proveedorRazonSocial}</div>
                        <div className="text-[#6E6E73] font-mono text-[11px]">RUC: {regla.proveedorRuc}</div>
                      </div>
                      <div className="text-right">
                        <span className="inline-block px-2 py-0.5 rounded-md font-medium text-[11px] bg-black/[0.04] text-[#1D1D1F] border border-black/[0.08]">
                          Destino {regla.destinoCompra}
                        </span>
                        <div className="text-[11px] text-[#6E6E73] font-mono mt-0.5">
                          Cta: {regla.cuentaContableDefault} | {regla.centroCostoDefault}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 3: CIERRE OFICIAL & TICKETS SUNAT (FASE 9.3)              */}
      {/* ------------------------------------------------------------- */}
      {activeMainTab === 'CIERRE_OFICIAL' && (
        <div className="space-y-6">
          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5">
            <h3 className="text-base font-semibold text-[#1D1D1F] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#1D1D1F]" />
              Cierre Oficial del Ciclo Mensual SIRE (R.S. N° 000112-2021/SUNAT)
            </h3>
            <p className="text-[12px] text-[#6E6E73] mt-1 max-w-3xl leading-relaxed">
              El cierre mensual formaliza la presentación de los Registros de Compras (RCE) y Ventas (RVIE). Puedes optar por aceptar la propuesta de SUNAT tal cual fue presentada o formular el reemplazo integral de la propuesta mediante la carga del archivo TXT normalizado. Ambas operaciones emiten el ticket oficial de recepción de SUNAT con valor tributario probatorio.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Action 1: Aceptar Propuesta */}
            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-black/[0.03] border border-black/[0.08] flex items-center justify-center text-[#1D1D1F]">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-[#1D1D1F]">Aceptar Propuesta Oficial SUNAT</h4>
                  <p className="text-[11px] text-[#6E6E73]">Período tributario activo: {periodo}</p>
                </div>
              </div>

              <p className="text-[12px] text-[#6E6E73] leading-relaxed">
                Confirma la propuesta de SUNAT para el registro de {tabRegistro}. Esta acción formaliza el registro sin observaciones y genera el ticket de constancia electrónica emitido por la plataforma SIRE.
              </p>

              <div className="p-3 bg-[#FAFAFB] rounded-md border border-black/[0.06] text-[12px] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#6E6E73]">Tipo de Registro:</span>
                  <span className="font-medium text-[#1D1D1F]">{tabRegistro === 'COMPRAS' ? 'RCE (Formato 8.4)' : 'RVIE (Formato 14.4)'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73]">Total Comprobantes Propuesta:</span>
                  <span className="font-medium font-mono tabular-nums text-[#1D1D1F]">{conciliacion?.lineas?.length || 0}</span>
                </div>
              </div>

              <button
                onClick={handleAceptarOficialPropuesta}
                disabled={aceptarOficialMutation.isPending}
                className="w-full bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-50 text-white font-medium py-2 px-3.5 rounded-md text-[12px] flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {aceptarOficialMutation.isPending ? 'Enviando a SUNAT...' : 'Aceptar Propuesta Oficial'}
              </button>
            </div>

            {/* Action 2: Reemplazar Propuesta */}
            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-black/[0.03] border border-black/[0.08] flex items-center justify-center text-[#1D1D1F]">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-[#1D1D1F]">Reemplazar Propuesta Oficial SIRE</h4>
                  <p className="text-[11px] text-[#6E6E73]">Estructura normalizada Anexo 8</p>
                </div>
              </div>

              <p className="text-[12px] text-[#6E6E73] leading-relaxed">
                Sustituye íntegramente la propuesta de SUNAT por la información registrada y auditada en tu software contable. Emite un ticket de validación para seguimiento de estado en la cola asíncrona de SUNAT.
              </p>

              <div className="p-3 bg-[#FAFAFB] rounded-md border border-black/[0.06] text-[12px] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#6E6E73]">Comprobantes Internos:</span>
                  <span className="font-medium font-mono tabular-nums text-[#1D1D1F]">{compras.length} comprobantes</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73]">Validación de Esquema:</span>
                  <span className="font-medium text-[#1D1D1F]">Aprobado (Regla R.S. 112)</span>
                </div>
              </div>

              <button
                onClick={handleReemplazarOficialPropuesta}
                disabled={reemplazarOficialMutation.isPending}
                className="w-full bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] disabled:opacity-50 font-normal py-2 px-3 rounded-md text-[12px] flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {reemplazarOficialMutation.isPending ? 'Transmitiendo Reemplazo...' : 'Enviar Reemplazo Oficial con Ticket'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 4: AJUSTES POSTERIORES (ANEXOS 11, 12, 13)                */}
      {/* ------------------------------------------------------------- */}
      {activeMainTab === 'AJUSTES_POSTERIORES' && (
        <div className="space-y-6">
          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5">
            <h3 className="text-base font-semibold text-[#1D1D1F] flex items-center gap-2">
              <History className="w-5 h-5 text-[#1D1D1F]" />
              Módulo de Ajustes Posteriores SIRE (Anexos 11, 12 y 13)
            </h3>
            <p className="text-[12px] text-[#6E6E73] mt-1 max-w-3xl leading-relaxed">
              Permite rectificar y modificar registros de meses ya cerrados en el SIRE conforme a la Resolución de Superintendencia N° 000112-2021/SUNAT. Cada ajuste queda vinculado al período original afectado, garantizando consistencia tributaria en fiscalizaciones posteriores.
            </p>
          </div>

          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5 max-w-2xl">
            <h4 className="text-sm font-semibold text-[#1D1D1F] mb-3">Registrar Rectificatoria / Ajuste Posterior</h4>
            <form onSubmit={handleGuardarAjustePosterior} className="space-y-3 text-[12px]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Período de Ajuste (Actual):</label>
                  <input
                    type="month"
                    required
                    value={nuevoAjuste.periodoAjuste}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, periodoAjuste: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Período Afectado (Anterior):</label>
                  <input
                    type="month"
                    required
                    value={nuevoAjuste.periodoAfectado}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, periodoAfectado: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Tipo Comprobante:</label>
                  <select
                    value={nuevoAjuste.tipoComprobante}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, tipoComprobante: e.target.value })}
                    className="w-full px-3 py-2 border border-black/[0.10] rounded-md text-[#1D1D1F] bg-[#FFFFFF] focus:outline-none focus:border-black/[0.30]"
                  >
                    <option value="01">01 - Factura</option>
                    <option value="03">03 - Boleta</option>
                    <option value="07">07 - Nota de Crédito</option>
                    <option value="08">08 - Nota de Débito</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Serie:</label>
                  <input
                    type="text"
                    required
                    value={nuevoAjuste.serie}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, serie: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-[#1D1D1F] uppercase focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Número:</label>
                  <input
                    type="text"
                    required
                    value={nuevoAjuste.numero}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, numero: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">RUC Emisor:</label>
                  <input
                    type="text"
                    required
                    maxLength={11}
                    value={nuevoAjuste.rucEmisor}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, rucEmisor: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Razón Social:</label>
                  <input
                    type="text"
                    required
                    value={nuevoAjuste.razonSocialEmisor}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, razonSocialEmisor: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Base Imponible:</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={nuevoAjuste.baseImponible}
                    onChange={(e) => {
                      const base = parseFloat(e.target.value) || 0;
                      const igv = (base * 0.18).toFixed(2);
                      const total = (base + parseFloat(igv)).toFixed(2);
                      setNuevoAjuste({ ...nuevoAjuste, baseImponible: e.target.value, igv, total });
                    }}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono tabular-nums text-right text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">IGV (18%):</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={nuevoAjuste.igv}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, igv: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono tabular-nums text-right text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1D1D1F] mb-1">Total:</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={nuevoAjuste.total}
                    onChange={(e) => setNuevoAjuste({ ...nuevoAjuste, total: e.target.value })}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono tabular-nums text-right text-[#1D1D1F] font-medium focus:outline-none focus:border-black/[0.30]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={ajustePosteriorMutation.isPending}
                className="w-full mt-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-50 text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                {ajustePosteriorMutation.isPending ? 'Registrando...' : 'Registrar Ajuste Posterior Anexo 11'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Motivo (Observar / Ignorar) */}
      {motivoModal.open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg max-w-md w-full p-5 space-y-4 border border-black/[0.10] shadow-lg">
            <h3 className="text-sm font-semibold text-[#1D1D1F]">
              {motivoModal.accion === 'OBSERVAR' ? 'Observar Comprobante SIRE' : 'Ignorar Comprobante SIRE'}
            </h3>
            <p className="text-[12px] text-[#6E6E73]">
              Indique el motivo que quedará registrado en la pista de auditoría inmutable del sistema:
            </p>
            <textarea
              value={motivoTexto}
              onChange={(e) => setMotivoTexto(e.target.value)}
              placeholder="Ej: El comprobante corresponde a otro período o servicio no prestado..."
              rows={3}
              className="w-full text-[12px] bg-[#FFFFFF] border border-black/[0.10] rounded-md p-2.5 text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setMotivoModal({ open: false, accion: 'OBSERVAR', lineas: [] })}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmarMotivo}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Revertir con Extorno Contable */}
      {revertirModal.open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg max-w-md w-full p-5 space-y-4 border border-black/[0.10] shadow-lg">
            <div className="flex items-center gap-2 text-[#B91C1C]">
              <RotateCcw className="w-5 h-5" />
              <h3 className="text-sm font-semibold text-[#1D1D1F]">
                Revertir Aceptación de Propuesta SIRE
              </h3>
            </div>
            <p className="text-[12px] text-[#6E6E73] leading-relaxed">
              ¿Está seguro de revertir la aceptación del comprobante <strong className="font-mono text-[#1D1D1F]">{revertirModal.comprobante}</strong>? Se generará automáticamente un <strong>asiento contable de extorno</strong> en el Libro Diario para preservar la partida doble y el cuadre histórico.
            </p>
            <input
              type="text"
              value={revertirMotivo}
              onChange={(e) => setRevertirMotivo(e.target.value)}
              placeholder="Motivo de la reversión (Ej: Error en imputación fiscal)..."
              className="w-full text-[12px] bg-[#FFFFFF] border border-black/[0.10] rounded-md p-2.5 text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRevertirModal({ open: false, lineaId: '', comprobante: '' })}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmarReversion}
                disabled={revertirMutation.isPending}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition cursor-pointer disabled:opacity-50"
              >
                {revertirMutation.isPending ? 'Extornando...' : 'Confirmar y Extornar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ticket SUNAT */}
      {ticketModal && ticketModal.open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg max-w-lg w-full p-6 space-y-4 border border-black/[0.10] shadow-lg">
            <div className="flex items-center gap-3 text-[#1D1D1F] border-b border-black/[0.08] pb-3">
              <ShieldCheck className="w-7 h-7" />
              <div>
                <h3 className="text-base font-semibold text-[#1D1D1F]">Constancia Electrónica SIRE Emitida</h3>
                <p className="text-[12px] text-[#6E6E73]">Operación: {ticketModal.operacion}</p>
              </div>
            </div>

            <div className="bg-[#FAFAFB] border border-black/[0.08] rounded-md p-4 space-y-2 text-[12px]">
              <div className="flex justify-between items-center">
                <span className="text-[#6E6E73]">Ticket SUNAT:</span>
                <span className="font-mono font-semibold text-sm text-[#1D1D1F] bg-[#FFFFFF] px-2.5 py-1 rounded-md border border-black/[0.10]">
                  {ticketModal.ticket}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6E73]">Período:</span>
                <span className="font-medium text-[#1D1D1F]">{periodo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6E73]">Normativa de Referencia:</span>
                <span className="font-normal text-[#1D1D1F]">R.S. N° 000112-2021/SUNAT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6E73]">Estado en Cola SUNAT:</span>
                <span className="font-medium text-[#065F46]">RECEPCIONADO_CONFORME</span>
              </div>
            </div>

            <p className="text-[11px] text-[#6E6E73] italic">
              Este número de ticket certifica ante la Administración Tributaria el cumplimiento de la obligación de presentación de los registros electrónicos en el plazo legal establecido.
            </p>

            <div className="flex justify-end">
              <button
                onClick={() => setTicketModal(null)}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] transition cursor-pointer"
              >
                Cerrar y Continuar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
