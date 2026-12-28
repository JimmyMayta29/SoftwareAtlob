import { usePaginaRegistro } from '../ui/PaginasRegistro';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { asientosApi } from '../../api/asientosApi';
import { reportesApi } from '../../api/reportesApi';
import { descargarArchivoTxtUtf8 } from '../../api/sireApi';
import {
  BookOpen,
  Search,
  Sparkles,
  FileText,
  Download,
  Upload,
  Eye,
  EyeOff
} from 'lucide-react';
import { AsientoContable, EmpresaCliente } from '../../types';
import {
  calcularLibroDiarioESTANDAR,
  LibroDiarioESTANDARReporte
} from '../../services/reportesEngine';
import { useToast } from '../../context/ToastContext';
import { EmptyStateInstructivo } from '../common/EmptyStateInstructivo';
import { construirDefinicionLibroDiarioEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { ModalImportarDiario } from '../modals/ModalImportarDiario';
import { AvisoBanner } from '../ui/AvisoBanner';
import {MenuAccionesDropdown} from '../ui/MenuAccionesDropdown';

interface LibroDiarioViewProps {
  asientos: AsientoContable[];
  persistente?: boolean;
  puedeImportar?: boolean;
  empresa: EmpresaCliente;
  periodo: string;
  onGenerarAsientosMasivos: () => void;
  onAbrirAsiento?: (asientoId: string) => void;
}

export const LibroDiarioView: React.FC<LibroDiarioViewProps> = ({
  asientos: asientosLocal,
  persistente = false,
  puedeImportar = false,
  empresa,
  periodo,
  onGenerarAsientosMasivos,
  onAbrirAsiento
}) => {
  const { info, success, error } = useToast();
  const libro = useQuery({
    queryKey: ['asientos', empresa.id, 'libro-diario', periodo],
    queryFn: () => asientosApi.obtenerLibroDiario(empresa.id, { periodo }),
    enabled: persistente, refetchOnWindowFocus:false,
  });
  const asientos = useMemo<AsientoContable[]>(() => {
    if (!persistente) return asientosLocal;
    return (libro.data?.asientos ?? []).map(asiento => {
      const operaciones = ['COMPRA', 'VENTA', 'DESTINO', 'PAGO', 'DETRACCION', 'APERTURA', 'AJUSTE', 'PLANILLA'] as const;
      const tipoOperacion = operaciones.find(operacion => operacion === asiento.origen) ?? 'AJUSTE';
      return {
        ...asiento,
        estado: 'CONTABILIZADO',
        numeroAsiento: asiento.asientoNumero,
        glosaGeneral: asiento.glosa,
        fecha: asiento.fecha.slice(0, 10),
        tipoCambio: Number(asiento.tipoCambio),
        tipoOperacion,
        origenAutomatico: asiento.origen !== 'MANUAL',
      };
    });
  }, [persistente, asientosLocal, libro.data]);

  // Filtros y opciones
  const [searchTerm, setSearchTerm] = useState('');
  const [descargandoPle, setDescargandoPle] = useState(false);
  const [modalEstandarOpen, setModalEstandarOpen] = useState(false);
  const [importacionAbierta, setImportacionAbierta] = useState(false);
  const [subdiarioFiltro, setSubdiarioFiltro] = useState<string>('TODOS');
  const [incluirCierre, setIncluirCierre] = useState<boolean>(true);
  const [ocultarGlosa, setOcultarGlosa] = useState<boolean>(false);
  const [formatoFecha, setFormatoFecha] = useState<'DD/MM/AAAA' | 'AAAA-MM-DD'>('DD/MM/AAAA');
  const [voucherDesde, setVoucherDesde] = useState<string>('');
  const [voucherHasta, setVoucherHasta] = useState<string>('');
  
  // Interruptores de exportación / impresión
  const [incluirFechaImpresion, setIncluirFechaImpresion] = useState<boolean>(true);
  const [incluirUsuario, setIncluirUsuario] = useState<boolean>(true);
  const [incluirNumeroPagina, setIncluirNumeroPagina] = useState<boolean>(true);
  const [saltoPaginaPorSubdiario, setSaltoPaginaPorSubdiario] = useState<boolean>(false);

  // Cálculo del reporte en formato estándar
  const reporte: LibroDiarioESTANDARReporte = useMemo(() => {
    return calcularLibroDiarioESTANDAR(asientos, empresa, periodo, {
      incluirAjustesYCierre: incluirCierre,
      formatoFecha,
      voucherDesde: voucherDesde.trim() || undefined,
      voucherHasta: voucherHasta.trim() || undefined,
      ocultarGlosa,
      saltoPaginaSubdiario: saltoPaginaPorSubdiario
    });
  }, [asientos, empresa, periodo, incluirCierre, formatoFecha, voucherDesde, voucherHasta, ocultarGlosa, saltoPaginaPorSubdiario]);

  // Filtrado reactivo en pantalla por búsqueda o subdiario
  const subdiariosVisibles = useMemo(() => {
    let subs = reporte.subdiarios;
    if (subdiarioFiltro !== 'TODOS') {
      subs = subs.filter(s => s.codigo === subdiarioFiltro);
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      subs = subs.map(s => ({
        ...s,
        vouchers: s.vouchers.filter(v => 
          v.numeroVoucher.toLowerCase().includes(q) ||
          v.cuo.toLowerCase().includes(q) ||
          v.glosa.toLowerCase().includes(q) ||
          v.lineas.some(l => l.codigoCuenta.includes(q) || l.nombreCuenta.toLowerCase().includes(q) || l.concepto.toLowerCase().includes(q))
        )
      })).filter(s => s.vouchers.length > 0);
    }
    return subs;
  }, [reporte, subdiarioFiltro, searchTerm]);

  const pagina=usePaginaRegistro(subdiariosVisibles.reduce((n,s)=>n+s.vouchers.length,0),
    JSON.stringify([empresa.id,periodo,incluirCierre,subdiarioFiltro,searchTerm,voucherDesde,voucherHasta]),40);
  let offset=0;
  const gruposPagina=subdiariosVisibles.flatMap(sub=>{
    const desde=Math.max(0,pagina.desde-offset),hasta=Math.min(sub.vouchers.length,pagina.hasta-offset);
    offset+=sub.vouchers.length;
    return hasta>desde?[{...sub,visibles:sub.vouchers.slice(desde,hasta)}]:[];
  });

  const puedeDescargarPle = persistente && !empresa.esDemo;
  const handleDescargarPle = async () => {
    if (!puedeDescargarPle || descargandoPle) return;
    setDescargandoPle(true);
    try {
      const archivo = await reportesApi.descargarPle51Diario(empresa.id, periodo);
      descargarArchivoTxtUtf8(archivo.nombreArchivo, archivo.contenidoTxt);
      success(`Archivo oficial PLE 5.1 descargado: ${archivo.nombreArchivo}`, 'PLE 5.1 Diario');
    } catch (err) {
      error(err instanceof Error ? err.message : 'No se pudo descargar el archivo del Libro Diario.', 'PLE 5.1 Diario');
    } finally {
      setDescargandoPle(false);
    }
  };

  const handleVoucherDoubleClick = (voucherNumero: string) => {
    if (onAbrirAsiento) {
      onAbrirAsiento(voucherNumero);
    } else {
      info(`Abriendo detalle del voucher/asiento ${voucherNumero}...`, 'Asiento Contable');
    }
  };

  if (persistente && libro.isPending) {
    return (
      <AvisoBanner variante="info" role="status" className="rounded-lg">
        Cargando Libro Diario…
      </AvisoBanner>
    );
  }
  if (persistente && libro.isError) {
    return (
      <AvisoBanner
        variante="error"
        role="alert"
        className="rounded-lg"
        accion={
          <button
            type="button"
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-1.5 px-3 rounded-md text-[12px] cursor-pointer transition-colors"
            onClick={() => void libro.refetch()}
          >
            Reintentar
          </button>
        }
      >
        No se pudo cargar el Libro Diario.
      </AvisoBanner>
    );
  }

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F] text-[12px]">
      {/* 1. Encabezado del reporte */}
      <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-black/[0.08] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 border border-black/[0.08] bg-black/[0.03] text-[#1D1D1F] text-[10.5px] font-medium rounded-md">
                Formato estándar (5.1)
              </span>
            </div>
            <h1 className="text-[14px] font-medium tracking-[-0.01em] text-[#1D1D1F] mt-1.5 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.6} />
              Libro Diario Oficial (Periodo {periodo})
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#6E6E73] mt-1 tabular-nums">
              <span><strong className="font-medium text-[#1D1D1F]">Empresa:</strong> {empresa.razonSocial}</span>
              <span>•</span>
              <span><strong className="font-medium text-[#1D1D1F]">RUC:</strong> {empresa.ruc}</span>
              <span>•</span>
              <span><strong className="font-medium text-[#1D1D1F]">Moneda:</strong> PEN (Soles)</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setModalEstandarOpen(true)}
              className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Vista previa e impresión / exportación del Libro Diario"
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Reporte</span>
            </button>
            <button
              type="button"
              onClick={handleDescargarPle}
              disabled={!puedeDescargarPle || descargandoPle}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title={puedeDescargarPle ? 'Descargar archivo oficial TXT para el PLE 5.1 (Libro Diario)' : 'El TXT oficial requiere una empresa real conectada'}
            >
              <Download className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
              {descargandoPle ? 'Descargando…' : 'PLE 5.1 (TXT)'}
            </button>
            <MenuAccionesDropdown items={[
              ...(persistente&&puedeImportar?[{id:'importar-diario',label:'Importar movimientos',icono:Upload,onClick:()=>setImportacionAbierta(true)}]:[]),
              ...(onGenerarAsientosMasivos?[{id:'regenerar-asientos',label:'Regenerar asientos automáticos',icono:Sparkles,onClick:onGenerarAsientosMasivos}]:[]),
            ]}/>
          </div>
        </div>

        {/* 2. Barra de Filtros y Configuración de Presentación */}
        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 text-[12px]">
          {/* Búsqueda */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#6E6E73]" strokeWidth={1.6} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por glosa, CUO o voucher..."
              className="w-full bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] focus:outline-none rounded-md pl-8 pr-3 py-1.5 text-[#1D1D1F] placeholder-[#6E6E73] text-[12px]"
            />
          </div>

          {/* Filtro Subdiario */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#6E6E73] font-medium">Subdiario:</span>
            <SelectorEmergente
              value={subdiarioFiltro}
              onChange={(e) => setSubdiarioFiltro(e.target.value)}
              className="bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1.5 text-[#1D1D1F] cursor-pointer text-[12px] focus:outline-none focus:border-black/[0.25]"
            >
              <option value="TODOS">Todos los Subdiarios</option>
              {reporte.subdiarios.map(s => (
                <option key={s.codigo} value={s.codigo}>
                  {s.codigo}: {s.descripcion}
                </option>
              ))}
            </SelectorEmergente>
          </div>

          {/* Rango de Vouchers */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#6E6E73] font-medium">Vouchers:</span>
            <input
              type="text"
              value={voucherDesde}
              onChange={(e) => setVoucherDesde(e.target.value)}
              placeholder="Desde"
              className="w-20 bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2 py-1.5 text-[#1D1D1F] tabular-nums text-[12px] focus:outline-none focus:border-black/[0.25]"
            />
            <span className="text-[#6E6E73]">-</span>
            <input
              type="text"
              value={voucherHasta}
              onChange={(e) => setVoucherHasta(e.target.value)}
              placeholder="Hasta"
              className="w-20 bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2 py-1.5 text-[#1D1D1F] tabular-nums text-[12px] focus:outline-none focus:border-black/[0.25]"
            />
          </div>

          {/* Formato de Fecha */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#6E6E73] font-medium">Fecha:</span>
            <SelectorEmergente
              value={formatoFecha}
              onChange={(e) => setFormatoFecha(e.target.value as any)}
              className="bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1.5 text-[#1D1D1F] tabular-nums text-[12px] focus:outline-none focus:border-black/[0.25]"
            >
              <option value="DD/MM/AAAA">DD/MM/AAAA</option>
              <option value="AAAA-MM-DD">AAAA-MM-DD</option>
            </SelectorEmergente>
          </div>

          {/* Opciones booleanas */}
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-1.5 cursor-pointer text-[#1D1D1F] select-none">
              <input
                type="checkbox"
                checked={incluirCierre}
                onChange={(e) => setIncluirCierre(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>Incluir ajustes/cierre (00/09)</span>
            </label>

            <button
              type="button"
              onClick={() => setOcultarGlosa(!ocultarGlosa)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] rounded-md text-[12px] font-normal cursor-pointer transition-colors"
            >
              {ocultarGlosa ? <Eye className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} /> : <EyeOff className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />}
              <span>{ocultarGlosa ? 'Mostrar glosa' : 'Ocultar glosa'}</span>
            </button>
          </div>
        </div>

        {/* Interruptores de Impresión */}
        <div className="pt-2.5 mt-3 border-t border-black/[0.06] flex items-center justify-between gap-3 text-[11.5px] text-[#6E6E73]">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="font-medium text-[#1D1D1F]">Opciones de Impresión / PDF:</span>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#1D1D1F]">
              <input
                type="checkbox"
                checked={incluirFechaImpresion}
                onChange={(e) => setIncluirFechaImpresion(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>Fecha y hora</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#1D1D1F]">
              <input
                type="checkbox"
                checked={incluirUsuario}
                onChange={(e) => setIncluirUsuario(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>Usuario</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#1D1D1F]">
              <input
                type="checkbox"
                checked={incluirNumeroPagina}
                onChange={(e) => setIncluirNumeroPagina(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>N° de página</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#1D1D1F]">
              <input
                type="checkbox"
                checked={saltoPaginaPorSubdiario}
                onChange={(e) => setSaltoPaginaPorSubdiario(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>Salto de pág. por subdiario</span>
            </label>
          </div>

          <span className="tabular-nums text-[#1D1D1F] font-medium">
            {reporte.totalVouchers} vouchers contabilizados
          </span>
        </div>
      </div>

      {/* 3. Banner de Cuadre General y Consistencia con Hoja de Trabajo */}
      {subdiariosVisibles.length === 0 || (reporte.totalGeneralDebito === 0 && reporte.totalGeneralCredito === 0) ? (
        <AvisoBanner
          variante="info"
          titulo="Sin movimientos en este período"
          className="rounded-lg"
          accion={
            <div className="flex items-center gap-4 flex-wrap tabular-nums text-[12px]">
              <span>Total Débito: <strong className="font-medium">S/ 0.00</strong></span>
              <span>Total Crédito: <strong className="font-medium">S/ 0.00</strong></span>
              <span className="font-medium bg-white/70 px-2 py-0.5 rounded-md border border-black/[0.08]">
                Diferencia: S/ 0.00
              </span>
            </div>
          }
        >
          No se registran asientos contabilizados con importes para el filtro seleccionado.
        </AvisoBanner>
      ) : (
        <AvisoBanner
          variante={reporte.estaCuadrado ? 'exito' : 'error'}
          titulo={
            reporte.estaCuadrado
              ? 'Libro Diario Cuadrado (Total Débito = Total Crédito)'
              : 'Advertencia: Descuadre en el Libro Diario'
          }
          className="rounded-lg"
          accion={
            <div className="flex items-center gap-4 flex-wrap tabular-nums text-[12px]">
              <span>Total Débito: <strong className="font-medium">S/ {reporte.totalGeneralDebito.toFixed(2)}</strong></span>
              <span>Total Crédito: <strong className="font-medium">S/ {reporte.totalGeneralCredito.toFixed(2)}</strong></span>
              <span
                className={`font-medium px-2 py-0.5 rounded-md border ${
                  reporte.estaCuadrado
                    ? 'bg-white/70 border-black/[0.08] text-[#1D1D1F]'
                    : 'bg-white/80 border-red-300 text-red-800'
                }`}
              >
                Diferencia: S/ {reporte.diferenciaGeneral.toFixed(2)}
              </span>
            </div>
          }
        >
          {reporte.estaCuadrado
            ? 'Consistente con Hoja de Trabajo.'
            : 'Verifique los asientos del período para restablecer la partida doble.'}
        </AvisoBanner>
      )}

      {/* 4. Estructura jerárquica del Libro Diario */}
      {subdiariosVisibles.length === 0 && (
        <EmptyStateInstructivo
          moduloNombre="Libro Diario (Formato 5.1)"
          titulo="No existen asientos contabilizados en el Libro Diario"
          descripcion="El Libro Diario registra cronológicamente los asientos clasificados por subdiario (Apertura, Compras, Ventas, Cobranzas, Pagos, Planilla, Honorarios y Ajustes) cumpliendo partida doble estricta."
          checklist={[
            { titulo: 'Generación de Asiento de Apertura', cumplido: false, descripcion: 'Subdiario 00 con los saldos iniciales del balance de apertura' },
            { titulo: 'Contabilización de Compras y Ventas', cumplido: false, descripcion: 'Subdiarios 01 y 02 con destino automático de gasto y existencias' },
            { titulo: 'Verificación de Partida Doble', cumplido: true, descripcion: 'Total Débito debe ser igual al Total Crédito al céntimo' }
          ]}
          onRegistrarNuevo={onGenerarAsientosMasivos}
          textoRegistrar="Regenerar Asientos Automáticos"
        />
      )}

      <div className="space-y-4">
        {pagina.controles}
        {gruposPagina.map((sub) => (
          <div
            key={sub.codigo}
            className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-hidden"
          >
            {/* Encabezado del Subdiario */}
            <div className="bg-[#FFFFFF] text-[#1D1D1F] px-4 py-2.5 border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 border border-black/[0.08] bg-black/[0.03] font-medium text-[#1D1D1F] text-[11px] rounded-md tabular-nums">
                  SUBDIARIO {sub.codigo}
                </span>
                <span className="font-medium text-[#1D1D1F]">
                  {sub.descripcion}
                </span>
                <span className="text-[#6E6E73] text-[11.5px] tabular-nums">
                  ({sub.vouchers.length} vouchers)
                </span>
              </div>

              <div className="flex items-center gap-4 tabular-nums text-[12px]">
                <span className="text-[#6E6E73]">Débito: <strong className="font-medium text-[#1D1D1F]">S/ {sub.totalDebitoSubdiario.toFixed(2)}</strong></span>
                <span className="text-[#6E6E73]">Crédito: <strong className="font-medium text-[#1D1D1F]">S/ {sub.totalCreditoSubdiario.toFixed(2)}</strong></span>
                <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium ${sub.cuadrado ? 'bg-emerald-500/[0.08] text-emerald-900' : 'bg-red-500/[0.08] text-red-800'}`}>
                  {sub.cuadrado ? 'CUADRADO' : 'DESCUADRADO'}
                </span>
              </div>
            </div>

            {/* Lista de Vouchers del Subdiario */}
            <div className="divide-y divide-black/[0.06]">
              {sub.visibles.map((voucher) => (
                <div
                  key={voucher.numeroVoucher}
                  className="p-4 space-y-2.5 bg-[#FFFFFF] cursor-default"
                  onDoubleClick={() => handleVoucherDoubleClick(voucher.numeroVoucher)}
                  title="Doble clic para ver/editar asiento"
                >
                  {/* Encabezado del Voucher */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] bg-[#FFFFFF] pb-2 border-b border-black/[0.06]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-[#1D1D1F] bg-black/[0.03] px-2 py-0.5 border border-black/[0.08] rounded-md tabular-nums text-[11px]">
                        VOUCHER: {voucher.numeroVoucher}
                      </span>
                      <span className="text-[#6E6E73] text-[11.5px] tabular-nums">
                        CUO: <strong className="font-medium text-[#1D1D1F]">{voucher.cuo}</strong> (PLE 5.1)
                      </span>
                      <span className="text-black/[0.15]">|</span>
                      <span className="text-[#1D1D1F] font-normal">
                        {voucher.glosa}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[#6E6E73] tabular-nums text-[11.5px]">Fecha: {voucher.fecha}</span>
                      <span className="text-[#6E6E73] text-[10.5px]">
                        (Doble clic para abrir)
                      </span>
                    </div>
                  </div>

                  {/* Tabla de Líneas del Asiento */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px] tabular-nums">
                      <thead className="bg-[#FFFFFF] text-[#6E6E73] uppercase text-[10.5px] font-medium border-b border-black/[0.10]">
                        <tr>
                          <th className="py-2.5 px-3 w-24 font-medium">Fecha</th>
                          <th className="py-2.5 px-3 w-28 font-medium">Código PCGE</th>
                          <th className="py-2.5 px-3 font-medium">Denominación de la Cuenta</th>
                          {!ocultarGlosa && <th className="py-2.5 px-3 font-medium">Concepto (Glosa)</th>}
                          <th className="py-2.5 px-3 text-right w-28 font-medium">Débito (S/)</th>
                          <th className="py-2.5 px-3 text-right w-28 font-medium">Crédito (S/)</th>
                        </tr>
                      </thead>
                      <tbody className="text-[#1D1D1F]">
                        {voucher.lineas.map((linea) => (
                          <tr key={linea.linea} className="bg-[#FFFFFF] hover:bg-black/[0.025] border-b border-black/[0.06] transition-colors">
                            <td className="py-2.5 px-3 text-[#6E6E73] text-[11.5px]">
                              {linea.fechaEmision}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-medium text-[#1D1D1F]">
                              {linea.codigoCuenta}
                            </td>
                            <td title={linea.nombreCuenta} className="py-2.5 px-3 text-[#1D1D1F] font-normal truncate max-w-xs">
                              {linea.nombreCuenta}
                            </td>
                            {!ocultarGlosa && (
                              <td className="py-2.5 px-3 text-[#6E6E73] text-[11.5px] truncate max-w-xs">
                                {linea.concepto}
                              </td>
                            )}
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                              {linea.debito > 0 ? linea.debito.toFixed(2) : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                              {linea.credito > 0 ? linea.credito.toFixed(2) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      {/* Fila TOTAL COMPROBANTE */}
                      <tfoot className="bg-[#FFFFFF] border-t border-black/[0.16] border-b-[3px] border-double border-black/[0.22] font-semibold text-[#1D1D1F]">
                        <tr>
                          <td colSpan={ocultarGlosa ? 3 : 4} className="py-2.5 px-3 text-right uppercase text-[11px] font-medium text-[#6E6E73]">
                            TOTAL COMPROBANTE ({voucher.numeroVoucher}):
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#1D1D1F] font-mono tabular-nums">
                            S/ {voucher.totalDebito.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#1D1D1F] font-mono tabular-nums">
                            S/ {voucher.totalCredito.toFixed(2)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              ))}
            </div>

            {/* Fila TOTAL SUBDIARIO */}
            <div className="bg-black/[0.02] px-4 py-2.5 border-t border-black/[0.08] flex items-center justify-between text-[12px] tabular-nums font-semibold text-[#1D1D1F]">
              <span className="uppercase text-[11px] font-medium text-[#6E6E73]">
                TOTAL SUBDIARIO {sub.codigo} — {sub.descripcion}:
              </span>
              <div className="flex items-center gap-6 font-mono">
                <span>Débito: <strong>S/ {sub.totalDebitoSubdiario.toFixed(2)}</strong></span>
                <span>Crédito: <strong>S/ {sub.totalCreditoSubdiario.toFixed(2)}</strong></span>
              </div>
            </div>
          </div>
        ))}

        {/* Fila TOTAL GENERAL DEL MES */}
        <div className="bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.08] border-b-[3px] border-b-black/[0.22] rounded-lg px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4 tabular-nums">
          <div>
            <span className="text-[11px] text-[#6E6E73] uppercase font-medium tracking-wider block">
              Cierre de Movimientos del Período {periodo}
            </span>
            <span className="text-[13.5px] font-semibold text-[#1D1D1F]">
              TOTAL GENERAL DEL LIBRO DIARIO
            </span>
          </div>

          <div className="flex items-center gap-6 text-[12px]">
            <div>
              <span className="text-[11px] text-[#6E6E73] block">Total Débito:</span>
              <span className="text-[#1D1D1F] font-mono font-semibold text-[12.5px]">S/ {reporte.totalGeneralDebito.toFixed(2)}</span>
            </div>
            <div>
              <span className="text-[11px] text-[#6E6E73] block">Total Crédito:</span>
              <span className="text-[#1D1D1F] font-mono font-semibold text-[12.5px]">S/ {reporte.totalGeneralCredito.toFixed(2)}</span>
            </div>
            <div className="border-l border-black/[0.08] pl-4">
              <span className="text-[11px] text-[#6E6E73] block">Estado Cuadre:</span>
              <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium ${reporte.estaCuadrado ? 'bg-emerald-500/[0.08] text-emerald-900' : 'bg-red-500/[0.08] text-red-800'}`}>
                {reporte.estaCuadrado ? 'PARTIDA DOBLE EXACTA' : 'DESCUADRADO'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Vista Previa Formato Estándar */}
      {importacionAbierta && <ModalImportarDiario empresaId={empresa.id} ruc={empresa.ruc}
        onClose={() => setImportacionAbierta(false)} />}
      {modalEstandarOpen && (
        <VisorReporteModal
          isOpen={modalEstandarOpen}
          onClose={() => setModalEstandarOpen(false)}
          definicion={construirDefinicionLibroDiarioEstandar(empresa, asientos, periodo)}
        />
      )}
    </div>
  );
};
