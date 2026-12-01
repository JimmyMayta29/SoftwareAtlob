import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { asientosApi } from '../../api/asientosApi';
import { 
  BookOpen, 
  CheckCircle2, 
  AlertCircle, 
  Info,
  Search, 
  Printer, 
  Sparkles,
  Layers,
  FileText,
  Download,
  Filter,
  Calendar,
  Eye,
  EyeOff,
  Hash,
  ExternalLink
} from 'lucide-react';
import { AsientoContable, EmpresaCliente } from '../../types';
import { 
  calcularLibroDiarioESTANDAR,
  LibroDiarioESTANDARReporte,
  OpcionesLibroDiarioESTANDAR
} from '../../services/reportesEngine';
import { useToast } from '../../context/ToastContext';
import { EmptyStateInstructivo } from '../common/EmptyStateInstructivo';
import { construirDefinicionLibroDiarioEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { VisorReporteModal } from '../modals/VisorReporteModal';

interface LibroDiarioViewProps {
  asientos: AsientoContable[];
  persistente?: boolean;
  empresa: EmpresaCliente;
  periodo: string;
  onGenerarAsientosMasivos: () => void;
  onAbrirAsiento?: (asientoId: string) => void;
}

export const LibroDiarioView: React.FC<LibroDiarioViewProps> = ({
  asientos: asientosLocal,
  persistente = false,
  empresa,
  periodo,
  onGenerarAsientosMasivos,
  onAbrirAsiento
}) => {
  const { info, success } = useToast();
  const libro = useQuery({
    queryKey: ['asientos', empresa.id, 'libro-diario', periodo],
    queryFn: () => asientosApi.obtenerLibroDiario(empresa.id, { periodo }),
    enabled: persistente,
  });
  const asientos = useMemo<AsientoContable[]>(() => {
    if (!persistente) return asientosLocal;
    return (libro.data?.asientos ?? []).map(asiento => {
      const operaciones = ['COMPRA', 'VENTA', 'DESTINO', 'PAGO', 'DETRACCION', 'APERTURA', 'AJUSTE', 'PLANILLA'] as const;
      const tipoOperacion = operaciones.find(operacion => operacion === asiento.origen) ?? 'AJUSTE';
      return {
        ...asiento,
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
  const [modalEstandarOpen, setModalEstandarOpen] = useState(false);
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

  const handleDescargarPle = () => {
    const blob = new Blob([reporte.ple51ContenidoTxt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = reporte.ple51NombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
    success(`Archivo oficial PLE 5.1 descargado: ${reporte.ple51NombreArchivo}`, 'PLE 5.1 Diario');
  };

  const handleVoucherDoubleClick = (voucherNumero: string) => {
    if (onAbrirAsiento) {
      onAbrirAsiento(voucherNumero);
    } else {
      info(`Abriendo detalle del voucher/asiento ${voucherNumero}...`, 'Asiento Contable');
    }
  };

  if (persistente && libro.isPending) {
    return <p role="status" className="p-4 text-[11px] text-[#4B5563]">Cargando Libro Diario…</p>;
  }
  if (persistente && libro.isError) {
    return (
      <div role="alert" className="p-4 text-[11px] text-[#B91C1C] bg-[#FFFFFF] border border-[#B91C1C]">
        No se pudo cargar el Libro Diario.{' '}
        <button type="button" className="underline font-bold cursor-pointer" onClick={() => void libro.refetch()}>Reintentar</button>
      </div>
    );
  }

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#111827] text-[11px]">
      {/* 1. Encabezado del reporte */}
      <div className="bg-[#FFFFFF] border border-[#111827] p-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#111827] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 border border-[#111827] bg-[#FFFFFF] text-[#111827] text-[10px] font-bold">
                Formato estándar (5.1)
              </span>
              <span className="text-[10.5px] text-[#4B5563] tabular-nums">
                SUBDIARIO → N° VOUCHER → CUO → COMPROBANTE
              </span>
            </div>
            <h1 className="text-[14px] font-bold text-[#111827] mt-1 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
              Libro Diario Oficial (Periodo {periodo})
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#4B5563] mt-1 tabular-nums">
              <span><strong className="text-[#111827]">Empresa:</strong> {empresa.razonSocial}</span>
              <span>•</span>
              <span><strong className="text-[#111827]">RUC:</strong> {empresa.ruc}</span>
              <span>•</span>
              <span><strong className="text-[#111827]">Moneda:</strong> PEN (Soles)</span>
            </div>
          </div>

          {/* Botones de Acción Oficiales */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={handleDescargarPle}
              className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Descargar archivo oficial TXT para el PLE 5.1 (Libro Diario)"
            >
              <Download className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} />
              PLE 5.1 (TXT)
            </button>
            <button
              onClick={() => setModalEstandarOpen(true)}
              className="px-2.5 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Vista previa e impresión / exportación del Libro Diario"
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Reporte</span>
            </button>
            <button
              onClick={onGenerarAsientosMasivos}
              className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Regenerar asientos automáticos de compras y ventas"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} />
              Regenerar
            </button>
          </div>
        </div>

        {/* 2. Barra de Filtros y Configuración de Presentación */}
        <div className="pt-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
          {/* Búsqueda */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#4B5563]" strokeWidth={1.5} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por glosa, CUO o voucher..."
              className="w-full bg-[#FFFFFF] border border-[#111827] focus:outline-none pl-8 pr-2.5 py-1 text-[#111827] placeholder-[#6B7280] text-[11px]"
            />
          </div>

          {/* Filtro Subdiario */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#111827] font-semibold">Subdiario:</span>
            <select
              value={subdiarioFiltro}
              onChange={(e) => setSubdiarioFiltro(e.target.value)}
              className="bg-[#FFFFFF] border border-[#111827] px-2 py-1 text-[#111827] cursor-pointer text-[11px] focus:outline-none"
            >
              <option value="TODOS">Todos los Subdiarios</option>
              {reporte.subdiarios.map(s => (
                <option key={s.codigo} value={s.codigo}>
                  {s.codigo}: {s.descripcion}
                </option>
              ))}
            </select>
          </div>

          {/* Rango de Vouchers */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#111827] font-semibold">Vouchers:</span>
            <input
              type="text"
              value={voucherDesde}
              onChange={(e) => setVoucherDesde(e.target.value)}
              placeholder="Desde"
              className="w-20 bg-[#FFFFFF] border border-[#111827] px-2 py-1 text-[#111827] tabular-nums text-[11px] focus:outline-none"
            />
            <span className="text-[#4B5563]">-</span>
            <input
              type="text"
              value={voucherHasta}
              onChange={(e) => setVoucherHasta(e.target.value)}
              placeholder="Hasta"
              className="w-20 bg-[#FFFFFF] border border-[#111827] px-2 py-1 text-[#111827] tabular-nums text-[11px] focus:outline-none"
            />
          </div>

          {/* Formato de Fecha */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#111827] font-semibold">Fecha:</span>
            <select
              value={formatoFecha}
              onChange={(e) => setFormatoFecha(e.target.value as any)}
              className="bg-[#FFFFFF] border border-[#111827] px-2 py-1 text-[#111827] tabular-nums text-[11px] focus:outline-none"
            >
              <option value="DD/MM/AAAA">DD/MM/AAAA</option>
              <option value="AAAA-MM-DD">AAAA-MM-DD</option>
            </select>
          </div>

          {/* Opciones booleanas */}
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-1.5 cursor-pointer text-[#111827] select-none">
              <input
                type="checkbox"
                checked={incluirCierre}
                onChange={(e) => setIncluirCierre(e.target.checked)}
                className="accent-[#111827]"
              />
              <span>Incluir ajustes/cierre (00/09)</span>
            </label>

            <button
              onClick={() => setOcultarGlosa(!ocultarGlosa)}
              className="flex items-center gap-1 px-2 py-0.5 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] text-[11px] font-semibold cursor-pointer"
            >
              {ocultarGlosa ? <Eye className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} /> : <EyeOff className="w-3.5 h-3.5 text-[#4B5563]" strokeWidth={1.5} />}
              <span>{ocultarGlosa ? 'Mostrar glosa' : 'Ocultar glosa'}</span>
            </button>
          </div>
        </div>

        {/* Interruptores de Impresión */}
        <div className="pt-2 mt-2 border-t border-[#E5E7EB] flex items-center justify-between gap-3 text-[11px] text-[#4B5563]">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="font-semibold text-[#111827]">Opciones de Impresión / PDF:</span>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#111827]">
              <input
                type="checkbox"
                checked={incluirFechaImpresion}
                onChange={(e) => setIncluirFechaImpresion(e.target.checked)}
                className="accent-[#111827]"
              />
              <span>Fecha y hora</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#111827]">
              <input
                type="checkbox"
                checked={incluirUsuario}
                onChange={(e) => setIncluirUsuario(e.target.checked)}
                className="accent-[#111827]"
              />
              <span>Usuario</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#111827]">
              <input
                type="checkbox"
                checked={incluirNumeroPagina}
                onChange={(e) => setIncluirNumeroPagina(e.target.checked)}
                className="accent-[#111827]"
              />
              <span>N° de página</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#111827]">
              <input
                type="checkbox"
                checked={saltoPaginaPorSubdiario}
                onChange={(e) => setSaltoPaginaPorSubdiario(e.target.checked)}
                className="accent-[#111827]"
              />
              <span>Salto de pág. por subdiario</span>
            </label>
          </div>

          <span className="tabular-nums text-[#111827] font-semibold">
            {reporte.totalVouchers} vouchers contabilizados
          </span>
        </div>
      </div>

      {/* 3. Banner de Cuadre General y Consistencia con Hoja de Trabajo */}
      {subdiariosVisibles.length === 0 || (reporte.totalGeneralDebito === 0 && reporte.totalGeneralCredito === 0) ? (
        <div className="px-3 py-2 border border-[#111827] bg-[#FFFFFF] text-[#111827] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#111827] shrink-0" strokeWidth={1.5} />
            <span className="font-bold">
              Sin movimientos en este período
            </span>
          </div>
          <div className="flex items-center gap-4 flex-wrap tabular-nums">
            <span>Total Débito: <strong>S/ 0.00</strong></span>
            <span>Total Crédito: <strong>S/ 0.00</strong></span>
            <span className="font-semibold bg-[#FFFFFF] px-2 py-0.5 border border-[#111827] text-[#111827]">
              Diferencia: S/ 0.00
            </span>
          </div>
        </div>
      ) : (
        <div className={`px-3 py-2 border flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] bg-[#FFFFFF] ${
          reporte.estaCuadrado
            ? 'border-[#111827] text-[#111827]'
            : 'border-[#B91C1C] text-[#B91C1C]'
        }`}>
          <div className="flex items-center gap-2">
            {reporte.estaCuadrado ? (
              <CheckCircle2 className="w-4 h-4 text-[#111827] shrink-0" strokeWidth={1.5} />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" strokeWidth={1.5} />
            )}
            <span className="font-bold">
              {reporte.estaCuadrado 
                ? 'Libro Diario Cuadrado (Total Débito = Total Crédito) — Consistente con Hoja de Trabajo' 
                : 'Advertencia: Descuadre en el Libro Diario'}
            </span>
          </div>

          <div className="flex items-center gap-4 flex-wrap tabular-nums">
            <span>Total Débito: <strong>S/ {reporte.totalGeneralDebito.toFixed(2)}</strong></span>
            <span>Total Crédito: <strong>S/ {reporte.totalGeneralCredito.toFixed(2)}</strong></span>
            <span className={`font-bold bg-[#FFFFFF] px-2 py-0.5 border ${reporte.estaCuadrado ? 'border-[#111827] text-[#111827]' : 'border-[#B91C1C] text-[#B91C1C]'}`}>
              Diferencia: S/ {reporte.diferenciaGeneral.toFixed(2)}
            </span>
          </div>
        </div>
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
        {subdiariosVisibles.map((sub) => (
          <div 
            key={sub.codigo}
            className="bg-[#FFFFFF] border border-[#111827] overflow-hidden"
          >
            {/* Encabezado del Subdiario */}
            <div className="bg-[#FFFFFF] text-[#111827] px-3 py-2 border-b border-[#111827] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2.5">
                <span className="px-1.5 py-0.5 border border-[#111827] bg-[#FFFFFF] font-bold text-[#111827] text-[10.5px] tabular-nums">
                  SUBDIARIO {sub.codigo}
                </span>
                <span className="font-bold text-[11px] text-[#111827] tracking-wide">
                  {sub.descripcion}
                </span>
                <span className="text-[#4B5563] text-[11px] tabular-nums">
                  ({sub.vouchers.length} vouchers)
                </span>
              </div>

              <div className="flex items-center gap-4 tabular-nums text-[11px]">
                <span>Débito: <strong>S/ {sub.totalDebitoSubdiario.toFixed(2)}</strong></span>
                <span>Crédito: <strong>S/ {sub.totalCreditoSubdiario.toFixed(2)}</strong></span>
                <span className={`px-1.5 py-0.5 border text-[10px] font-bold bg-[#FFFFFF] ${sub.cuadrado ? 'border-[#111827] text-[#111827]' : 'border-[#B91C1C] text-[#B91C1C]'}`}>
                  {sub.cuadrado ? 'CUADRADO' : 'DESCUADRADO'}
                </span>
              </div>
            </div>

            {/* Lista de Vouchers del Subdiario */}
            <div className="divide-y divide-[#E5E7EB]">
              {sub.vouchers.map((voucher) => (
                <div 
                  key={voucher.numeroVoucher} 
                  className="p-3 space-y-2 bg-[#FFFFFF] cursor-default"
                  onDoubleClick={() => handleVoucherDoubleClick(voucher.numeroVoucher)}
                  title="Doble clic para ver/editar asiento"
                >
                  {/* Encabezado del Voucher */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#FFFFFF] pb-1.5 border-b border-[#E5E7EB]">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#111827] bg-[#FFFFFF] px-1.5 py-0.5 border border-[#111827] tabular-nums">
                        VOUCHER: {voucher.numeroVoucher}
                      </span>
                      <span className="text-[#4B5563] text-[11px] tabular-nums">
                        CUO: <strong className="text-[#111827]">{voucher.cuo}</strong> (PLE 5.1)
                      </span>
                      <span className="text-[#D1D5DB]">|</span>
                      <span className="text-[#111827] font-medium">
                        {voucher.glosa}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[#4B5563] tabular-nums">Fecha: {voucher.fecha}</span>
                      <span className="text-[#6B7280] text-[10px]">
                        (Doble clic para abrir)
                      </span>
                    </div>
                  </div>

                  {/* Tabla de Líneas del Asiento */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[11px] tabular-nums">
                      <thead className="bg-[#FFFFFF] text-[#111827] uppercase text-[10.5px] font-bold border-b border-[#111827]">
                        <tr>
                          <th className="py-1.5 px-2.5 w-24">Fecha</th>
                          <th className="py-1.5 px-2.5 w-28">Código PCGE</th>
                          <th className="py-1.5 px-2.5">Denominación de la Cuenta</th>
                          {!ocultarGlosa && <th className="py-1.5 px-2.5">Concepto (Glosa)</th>}
                          <th className="py-1.5 px-2.5 text-right w-28">Débito (S/)</th>
                          <th className="py-1.5 px-2.5 text-right w-28">Crédito (S/)</th>
                        </tr>
                      </thead>
                      <tbody className="text-[#111827]">
                        {voucher.lineas.map((linea) => (
                          <tr key={linea.linea} className="bg-[#FFFFFF] hover:bg-[#F9FAFB] border-b border-[#E5E7EB]">
                            <td className="py-1.5 px-2.5 text-[#4B5563] text-[11px]">
                              {linea.fechaEmision}
                            </td>
                            <td className="py-1.5 px-2.5 font-bold text-[#111827]">
                              {linea.codigoCuenta}
                            </td>
                            <td className="py-1.5 px-2.5 text-[#111827] font-medium">
                              {linea.nombreCuenta}
                            </td>
                            {!ocultarGlosa && (
                              <td className="py-1.5 px-2.5 text-[#4B5563] text-[11px] truncate max-w-xs">
                                {linea.concepto}
                              </td>
                            )}
                            <td className="py-1.5 px-2.5 text-right font-medium text-[#111827]">
                              {linea.debito > 0 ? linea.debito.toFixed(2) : '-'}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-medium text-[#111827]">
                              {linea.credito > 0 ? linea.credito.toFixed(2) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      {/* Fila TOTAL COMPROBANTE */}
                      <tfoot className="bg-[#FFFFFF] border-t border-b border-[#111827] font-bold text-[#111827]">
                        <tr>
                          <td colSpan={ocultarGlosa ? 3 : 4} className="py-1.5 px-2.5 text-right uppercase text-[10.5px] text-[#111827]">
                            TOTAL COMPROBANTE ({voucher.numeroVoucher}):
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-[#111827] tabular-nums">
                            S/ {voucher.totalDebito.toFixed(2)}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-[#111827] tabular-nums">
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
            <div className="bg-[#FFFFFF] px-3 py-2 border-t border-b border-[#111827] flex items-center justify-between text-[11px] tabular-nums font-bold text-[#111827]">
              <span className="uppercase">
                TOTAL SUBDIARIO {sub.codigo} — {sub.descripcion}:
              </span>
              <div className="flex items-center gap-6">
                <span>Débito: <strong>S/ {sub.totalDebitoSubdiario.toFixed(2)}</strong></span>
                <span>Crédito: <strong>S/ {sub.totalCreditoSubdiario.toFixed(2)}</strong></span>
              </div>
            </div>
          </div>
        ))}

        {/* Fila TOTAL GENERAL DEL MES */}
        <div className="bg-[#FFFFFF] text-[#111827] border-t border-[#111827] border-b-[3px] border-double border-[#111827] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 tabular-nums">
          <div>
            <span className="text-[10.5px] text-[#4B5563] uppercase font-bold tracking-wider block">
              Cierre de Movimientos del Período {periodo}
            </span>
            <span className="text-[13px] font-bold text-[#111827]">
              TOTAL GENERAL DEL LIBRO DIARIO
            </span>
          </div>

          <div className="flex items-center gap-6 text-[11px]">
            <div>
              <span className="text-[10.5px] text-[#4B5563] block">Total Débito:</span>
              <span className="text-[#111827] font-bold text-[12px]">S/ {reporte.totalGeneralDebito.toFixed(2)}</span>
            </div>
            <div>
              <span className="text-[10.5px] text-[#4B5563] block">Total Crédito:</span>
              <span className="text-[#111827] font-bold text-[12px]">S/ {reporte.totalGeneralCredito.toFixed(2)}</span>
            </div>
            <div className="border-l border-[#111827] pl-4">
              <span className="text-[10.5px] text-[#4B5563] block">Estado Cuadre:</span>
              <span className={`inline-block px-2 py-0.5 border text-[10.5px] font-bold bg-[#FFFFFF] ${reporte.estaCuadrado ? 'border-[#111827] text-[#111827]' : 'border-[#B91C1C] text-[#B91C1C]'}`}>
                {reporte.estaCuadrado ? 'PARTIDA DOBLE EXACTA' : 'DESCUADRADO'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Vista Previa Formato Estándar */}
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
