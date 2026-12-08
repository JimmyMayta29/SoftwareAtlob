import React, { useState } from 'react';
import { 
  Boxes, 
  Package, 
  Percent, 
  Plus, 
  Play, 
  Download, 
  TrendingUp, 
  Clock, 
  Building2, 
  Car, 
  Cpu, 
  Wrench, 
  FileSpreadsheet, 
  ArrowRightLeft, 
  CheckCircle2, 
  Scale, 
  Layers, 
  Calendar,
  X
} from 'lucide-react';
import { EmpresaCliente } from '../../types';
import { useToast } from '../../context/ToastContext';
import { 
  useActivosFijos, 
  useCalcularDepreciacion, 
  useGenerarAsientoDepreciacion, 
  useKardexProductos, 
  useKardexTarjeta, 
  useRegistrarProductoKardex, 
  useRegistrarMovimientoKardex, 
  useGenerarAsientoCostoVentas, 
  useProrrataIgv 
} from '../../hooks/useActivosKardex';
import { PestanasTexto } from '../ui/PestanasTexto';

interface ActivosKardexViewProps {
  empresa: EmpresaCliente;
  periodo: string;
}

export const ActivosKardexView: React.FC<ActivosKardexViewProps> = ({ empresa, periodo }) => {
  const { success, error, info } = useToast();
  const [activeTab, setActiveTab] = useState<'activos' | 'kardex' | 'prorrata'>('activos');

  // Modales
  const [isModalActivoOpen, setIsModalActivoOpen] = useState(false);
  const [isModalProdOpen, setIsModalProdOpen] = useState(false);
  const [isModalMovOpen, setIsModalMovOpen] = useState(false);
  const [selectedProdId, setSelectedProdId] = useState<string>('');

  // Form Activo
  const [codigoActivo, setCodigoActivo] = useState('');
  const [descripcionActivo, setDescripcionActivo] = useState('');
  const [categoriaActivo, setCategoriaActivo] = useState<'EDIFICIOS' | 'VEHICULOS' | 'MAQUINARIA' | 'EQUIPOS_COMPUTO' | 'MUEBLES_ENSERES'>('EQUIPOS_COMPUTO');
  const [fechaAdquisicion, setFechaAdquisicion] = useState(`${periodo}-01`);
  const [valorAdquisicion, setValorAdquisicion] = useState<number>(3500);

  // Form Producto
  const [codigoProd, setCodigoProd] = useState('');
  const [descProd, setDescProd] = useState('');
  const [umProd, setUmProd] = useState('NIU');

  // Form Movimiento
  const [cantMov, setCantMov] = useState<number>(10);
  const [cuMov, setCuMov] = useState<number>(50);
  const [tipoOperacionMov, setTipoOperacionMov] = useState('02'); // 02 Compra, 01 Venta

  // Queries
  const activosQuery = useActivosFijos(empresa.id);
  const deprecQuery = useCalcularDepreciacion(empresa.id, periodo);
  const generarDeprecMutation = useGenerarAsientoDepreciacion(empresa.id);

  const productosQuery = useKardexProductos(empresa.id);
  const selectedProduct = selectedProdId || (productosQuery.data && productosQuery.data[0]?.id) || '';
  const tarjetaQuery = useKardexTarjeta(empresa.id, selectedProduct);
  const regProdMutation = useRegistrarProductoKardex(empresa.id);
  const regMovMutation = useRegistrarMovimientoKardex(empresa.id);
  const generarCvMutation = useGenerarAsientoCostoVentas(empresa.id);

  const prorrataQuery = useProrrataIgv(empresa.id, periodo);

  // Handlers
  const handleCrearActivo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoActivo || !descripcionActivo || valorAdquisicion <= 0) {
      error('Complete todos los campos obligatorios del activo fijo.');
      return;
    }
    try {
      await fetch(`/api/empresas/${empresa.id}/activos-fijos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigoActivo,
          descripcion: descripcionActivo,
          categoria: categoriaActivo,
          fechaAdquisicion,
          fechaInicioUso: fechaAdquisicion,
          valorAdquisicion,
          moneda: 'PEN'
        })
      });
      activosQuery.refetch();
      deprecQuery.refetch();
      setIsModalActivoOpen(false);
      setCodigoActivo('');
      setDescripcionActivo('');
      success('Activo fijo registrado con éxito en el inventario patrimonial.', 'Activo Creado');
    } catch (err: any) {
      error('Error al registrar el activo fijo: ' + err.message);
    }
  };

  const handleGenerarAsientoDepreciacion = async () => {
    try {
      const res = await generarDeprecMutation.mutateAsync(periodo);
      success(res.mensaje, 'Asiento de Depreciación');
    } catch (err: any) {
      error('Error al generar la depreciación: ' + (err?.response?.data?.error || err.message));
    }
  };

  const handleDescargarPle71 = () => {
    const anio = periodo.split('-')[0];
    const link = document.createElement('a');
    link.href = `/api/empresas/${empresa.id}/activos-fijos/ple-71?anio=${anio}`;
    link.download = `LE${empresa.ruc}${anio}0000070100001111.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Archivo PLE Libro 7.1 descargado.', 'PLE Exportado');
  };

  const handleCrearProducto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoProd || !descProd) {
      error('Ingrese código y descripción del producto.');
      return;
    }
    try {
      await regProdMutation.mutateAsync({
        codigoProducto: codigoProd,
        descripcion: descProd,
        unidadMedidaSUNAT: umProd,
        tipoExistenciaSUNAT: '01',
        metodoValuacion: 'PROMEDIO_PONDERADO'
      });
      setIsModalProdOpen(false);
      setCodigoProd('');
      setDescProd('');
      success('Producto incorporado al catálogo de inventarios.', 'Producto Creado');
    } catch (err: any) {
      error('Error al registrar producto: ' + err.message);
    }
  };

  const handleRegistrarMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || cantMov <= 0) {
      error('Seleccione un producto y cantidad válida.');
      return;
    }
    try {
      await regMovMutation.mutateAsync({
        productoId: selectedProduct,
        periodo,
        fecha: `${periodo}-15`,
        tipoOperacionSUNAT: tipoOperacionMov,
        cantidad: cantMov,
        costoUnitario: cuMov
      });
      setIsModalMovOpen(false);
      success('Movimiento de Kardex registrado y valuado exitosamente.', 'Kardex Actualizado');
    } catch (err: any) {
      error('Error al registrar movimiento: ' + (err?.response?.data?.error || err.message));
    }
  };

  const handleGenerarAsientoCostoVentas = async () => {
    try {
      const res = await generarCvMutation.mutateAsync(periodo);
      success(res.mensaje, 'Costo de Ventas Generado');
    } catch (err: any) {
      error('Error al generar costo de ventas: ' + (err?.response?.data?.error || err.message));
    }
  };

  const handleDescargarPle131 = () => {
    const link = document.createElement('a');
    link.href = `/api/empresas/${empresa.id}/kardex/ple-131?periodo=${periodo}`;
    link.download = `LE${empresa.ruc}${periodo.replace('-', '')}00130100001111.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Archivo PLE Libro 13.1 descargado.', 'Kardex PLE Exportado');
  };

  const getCategoriaIcon = (cat: string) => {
    switch (cat) {
      case 'EDIFICIOS': return <Building2 className="w-4 h-4 text-[#6E6E73]" />;
      case 'VEHICULOS': return <Car className="w-4 h-4 text-[#6E6E73]" />;
      case 'EQUIPOS_COMPUTO': return <Cpu className="w-4 h-4 text-[#6E6E73]" />;
      default: return <Wrench className="w-4 h-4 text-[#6E6E73]" />;
    }
  };

  return (
    <div className="space-y-6 bg-[#FFFFFF] text-[#1D1D1F]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/[0.04] text-[#6E6E73] border border-black/[0.08]">
              FASE 11 — GESTIÓN PATRIMONIAL & LOGÍSTICA
            </span>
            <span className="text-[11px] text-[#6E6E73] font-mono">Período: {periodo}</span>
          </div>
          <h2 className="text-xl font-semibold text-[#1D1D1F] tracking-tight flex items-center gap-2 mt-1">
            <Boxes className="w-5 h-5 text-[#1D1D1F]" />
            Activos Fijos (Libro 7.1), Kardex (Libro 13.1) & Prorrata IGV
          </h2>
          <p className="text-[12px] text-[#6E6E73] mt-0.5">
            Depreciación financiera (NIC 16) vs tributaria (LIR Art. 22), control valorado de existencias (Promedio/PEPS) y prorrata de crédito fiscal común.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <PestanasTexto<'activos' | 'kardex' | 'prorrata'>
        ariaLabel="Secciones de Activos Fijos, Kardex y Prorrata"
        activa={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'activos', label: 'Activos Fijos & Depreciación (Libro 7.1)' },
          { id: 'kardex', label: 'Kardex Valorado (Libro 13.1)' },
          { id: 'prorrata', label: 'Prorrata Crédito Fiscal IGV (Art. 23 LIGV)' },
        ]}
      />

      {/* ==================================================================== */}
      {/* TAB 1: ACTIVOS FIJOS */}
      {/* ==================================================================== */}
      {activeTab === 'activos' && (
        <div className="space-y-6">
          {/* Card Resumen Depreciación */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-4">
              <span className="text-[11px] text-[#6E6E73] font-medium block">Activos en Explotación</span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-semibold font-mono tabular-nums text-[#1D1D1F]">{activosQuery.data?.length || 0}</span>
                <span className="text-[11px] text-[#6E6E73]">bienes</span>
              </div>
              <span className="text-[11px] text-[#6E6E73] font-normal block mt-1">Tasa LIR promedio: 18.5%</span>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-4">
              <span className="text-[11px] text-[#6E6E73] font-medium block">Deprec. Financiera Mes</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-semibold font-mono tabular-nums text-[#1D1D1F]">
                  S/ {(deprecQuery.data?.totalDepreciacionFinanciera || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <span className="text-[11px] text-[#6E6E73] block mt-1">NIC 16 / NIIF</span>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-4">
              <span className="text-[11px] text-[#6E6E73] font-medium block">Deprec. Tributaria Mes</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-semibold font-mono tabular-nums text-[#1D1D1F]">
                  S/ {(deprecQuery.data?.totalDepreciacionTributaria || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <span className="text-[11px] text-[#6E6E73] block mt-1">Art. 22 Regl. LIR</span>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-4">
              <span className="text-[11px] text-[#6E6E73] font-medium block">IR Diferido (NIC 12)</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-2xl font-semibold font-mono tabular-nums text-[#1D1D1F]">
                  S/ {(deprecQuery.data?.totalIrDiferido || 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <span className="text-[11px] text-[#6E6E73] block mt-1">Tasa 29.5% s/ Dif. Temporal</span>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#FFFFFF] p-3 rounded-lg border border-black/[0.08]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsModalActivoOpen(true)}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar Nuevo Activo
              </button>
              <button
                onClick={handleGenerarAsientoDepreciacion}
                disabled={generarDeprecMutation.isPending}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {generarDeprecMutation.isPending ? 'Contabilizando...' : 'Contabilizar Depreciación (Subdiario 08)'}
              </button>
            </div>

            <button
              onClick={handleDescargarPle71}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#6E6E73]" />
              Descargar PLE Libro 7.1 (.txt)
            </button>
          </div>

          {/* Tabla de Activos */}
          <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-[#FFFFFF] border-b border-black/[0.08] flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-[#1D1D1F]">Catálogo de Propiedades, Planta y Equipo (Libro 7.1)</h4>
                <p className="text-[11px] text-[#6E6E73]">Control de vida útil, cuentas PCGE, depreciación acumulada y valor neto en libros.</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse bg-[#FFFFFF]">
                <thead className="bg-[#FFFFFF] text-[#6E6E73] font-medium text-[11px] border-b border-black/[0.08]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Código</th>
                    <th className="py-2.5 px-3 font-medium">Descripción</th>
                    <th className="py-2.5 px-3 font-medium">Categoría</th>
                    <th className="py-2.5 px-3 font-medium">Cta PCGE</th>
                    <th className="py-2.5 px-3 text-right font-medium">Valor Adq. (S/)</th>
                    <th className="py-2.5 px-3 text-center font-medium">Tasa LIR</th>
                    <th className="py-2.5 px-3 text-right font-medium">Deprec. Acum.</th>
                    <th className="py-2.5 px-3 text-right font-medium">Valor Neto Libros</th>
                    <th className="py-2.5 px-3 text-center font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[12px]">
                  {activosQuery.data?.map((a) => (
                    <tr key={a.id} className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                      <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">{a.codigoActivo}</td>
                      <td className="py-2.5 px-3 font-sans font-medium text-[#1D1D1F]">{a.descripcion}</td>
                      <td className="py-2.5 px-3 font-sans text-[#6E6E73] flex items-center gap-1.5">
                        {getCategoriaIcon(a.categoria)}
                        <span className="text-[12px] capitalize">{a.categoria.toLowerCase()}</span>
                      </td>
                      <td className="py-2.5 px-3 text-[#1D1D1F] font-medium">{a.cuentaActivoPCGE}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-[#1D1D1F]">
                        S/ {a.valorAdquisicionSoles.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums text-[#1D1D1F] font-sans">
                        {a.tasaDepreciacionTributariaAnual}%
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-[#6E6E73]">
                        S/ {a.depreciacionAcumuladaTributaria.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-medium text-[#1D1D1F]">
                        S/ {a.valorNetoEnLibrosTributario.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          a.estado === 'BAJA'
                            ? 'bg-[#FEF2F2] border-[#EF4444]/25 text-[#B91C1C]'
                            : 'bg-black/[0.04] border-black/[0.08] text-[#1D1D1F]'
                        }`}>
                          {a.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(!activosQuery.data || activosQuery.data.length === 0) && (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-[#6E6E73] font-sans text-[12px]">
                        No hay activos fijos registrados en el catálogo. Haga clic en "Registrar Nuevo Activo".
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: KARDEX VALORADO (LIBRO 13.1) */}
      {/* ==================================================================== */}
      {activeTab === 'kardex' && (
        <div className="space-y-6">
          {/* Card Resumen Kardex */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#FFFFFF] p-4 rounded-lg border border-black/[0.08]">
            <div className="flex items-center gap-3">
              <label className="text-[12px] font-medium text-[#1D1D1F]">Producto a Inspeccionar:</label>
              <select
                value={selectedProduct}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="text-[12px] bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 font-normal text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
              >
                {productosQuery.data?.map(p => (
                  <option key={p.id} value={p.id}>
                    [{p.codigoProducto}] {p.descripcion} (Stock: {p.stockActual} {p.unidadMedidaSUNAT})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsModalProdOpen(true)}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nuevo Producto
              </button>
              <button
                onClick={() => setIsModalMovOpen(true)}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Registrar Movimiento
              </button>
              <button
                onClick={handleGenerarAsientoCostoVentas}
                disabled={generarCvMutation.isPending}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Contabilizar Costo de Ventas (69 vs 20)
              </button>
              <button
                onClick={handleDescargarPle131}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#6E6E73]" />
                PLE 13.1 (.txt)
              </button>
            </div>
          </div>

          {/* Tarjeta de Kardex del Producto */}
          {tarjetaQuery.data && (
            <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-[#FFFFFF] border-b border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#1D1D1F]">
                      [{tarjetaQuery.data.producto.codigoProducto}] {tarjetaQuery.data.producto.descripcion}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/[0.04] text-[#6E6E73] border border-black/[0.08]">
                      {tarjetaQuery.data.producto.metodoValuacion}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6E6E73]">
                    Unidad: {tarjetaQuery.data.producto.unidadMedidaSUNAT} | Cuenta PCGE: {tarjetaQuery.data.producto.cuentaExistenciasPCGE}
                  </p>
                </div>

                <div className="flex items-center gap-4 text-[12px] font-mono tabular-nums">
                  <div>
                    <span className="text-[10px] text-[#6E6E73] block font-sans">Stock Físico:</span>
                    <span className="font-semibold text-[#1D1D1F]">{tarjetaQuery.data.producto.stockActual} unid</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#6E6E73] block font-sans">Costo Unitario:</span>
                    <span className="font-semibold text-[#1D1D1F]">S/ {tarjetaQuery.data.producto.costoUnitarioActual.toFixed(4)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#6E6E73] block font-sans">Saldo Valorado:</span>
                    <span className="font-semibold text-[#1D1D1F]">S/ {tarjetaQuery.data.saldoFinalValorado.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Tabla de Movimientos Kardex */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse bg-[#FFFFFF]">
                  <thead className="bg-[#FFFFFF] text-[#6E6E73] font-medium text-[11px] border-b border-black/[0.08]">
                    <tr>
                      <th rowSpan={2} className="py-2.5 px-3 font-medium">Fecha</th>
                      <th rowSpan={2} className="py-2.5 px-3 font-medium">Operación</th>
                      <th colSpan={3} className="py-2 px-3 text-center text-[#6E6E73] font-medium">Entradas</th>
                      <th colSpan={3} className="py-2 px-3 text-center text-[#6E6E73] font-medium">Salidas</th>
                      <th colSpan={3} className="py-2 px-3 text-center text-[#6E6E73] font-medium">Saldo Final</th>
                    </tr>
                    <tr className="border-t border-black/[0.06]">
                      <th className="py-2 px-3 text-right font-medium">Cant</th>
                      <th className="py-2 px-3 text-right font-medium">C.U.</th>
                      <th className="py-2 px-3 text-right font-medium">Total (S/)</th>
                      <th className="py-2 px-3 text-right font-medium">Cant</th>
                      <th className="py-2 px-3 text-right font-medium">C.U.</th>
                      <th className="py-2 px-3 text-right font-medium">Total (S/)</th>
                      <th className="py-2 px-3 text-right font-medium">Cant</th>
                      <th className="py-2 px-3 text-right font-medium">C.U.</th>
                      <th className="py-2 px-3 text-right font-medium">Total (S/)</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-[12px]">
                    {tarjetaQuery.data.movimientos.map((m) => (
                      <tr key={m.id} className="border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors">
                        <td className="py-2.5 px-3 text-[#1D1D1F]">{m.fecha}</td>
                        <td className="py-2.5 px-3 font-sans text-[#6E6E73] text-[12px]">{m.glosa}</td>
                        {/* ENTRADAS */}
                        <td className="py-2.5 px-3 text-right tabular-nums text-[#1D1D1F]">{m.cantidadEntrada > 0 ? m.cantidadEntrada : '-'}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-[#6E6E73]">{m.costoUnitarioEntrada > 0 ? m.costoUnitarioEntrada.toFixed(4) : '-'}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium text-[#1D1D1F]">
                          {m.costoTotalEntrada > 0 ? m.costoTotalEntrada.toFixed(2) : '-'}
                        </td>
                        {/* SALIDAS */}
                        <td className="py-2.5 px-3 text-right tabular-nums text-[#1D1D1F]">{m.cantidadSalida > 0 ? m.cantidadSalida : '-'}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-[#6E6E73]">{m.costoUnitarioSalida > 0 ? m.costoUnitarioSalida.toFixed(4) : '-'}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium text-[#1D1D1F]">
                          {m.costoTotalSalida > 0 ? m.costoTotalSalida.toFixed(2) : '-'}
                        </td>
                        {/* SALDOS */}
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#1D1D1F]">{m.saldoCantidad}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-[#6E6E73]">{m.saldoCostoUnitario.toFixed(4)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#1D1D1F]">{m.saldoCostoTotal.toFixed(2)}</td>
                      </tr>
                    ))}
                    {tarjetaQuery.data.movimientos.length === 0 && (
                      <tr>
                        <td colSpan={11} className="p-8 text-center text-[#6E6E73] font-sans text-[12px]">
                          No hay movimientos registrados para este producto. Registre una entrada inicial o compra.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: PRORRATA IGV */}
      {/* ==================================================================== */}
      {activeTab === 'prorrata' && (
        <div className="space-y-6">
          {prorrataQuery.data && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Coeficiente */}
              <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/[0.04] text-[#6E6E73] border border-black/[0.08]">
                    Art. 23 TUO Ley del IGV
                  </span>
                  <span className="text-[11px] text-[#6E6E73] font-mono">Regla de Prorrata</span>
                </div>
                <h3 className="text-base font-semibold text-[#1D1D1F]">Determinación del Coeficiente de Prorrata</h3>
                <p className="text-[12px] text-[#6E6E73] leading-relaxed">
                  Para contribuyentes que realizan simultáneamente operaciones gravadas y operaciones no gravadas (exoneradas o inafectas) con adquisiciones de destino común (Tipo 2).
                </p>

                <div className="p-4 bg-[#FAFAFB] rounded-md space-y-3 font-mono text-[12px] border border-black/[0.06]">
                  <div className="flex justify-between">
                    <span className="text-[#6E6E73] font-sans">Ventas Gravadas del Período:</span>
                    <span className="font-medium tabular-nums text-[#1D1D1F]">S/ {prorrataQuery.data.ventasGravadas.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6E73] font-sans">Ventas No Gravadas (Exoneradas/Inafectas):</span>
                    <span className="font-medium tabular-nums text-[#1D1D1F]">S/ {prorrataQuery.data.ventasNoGravadas.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between pt-2.5 border-t border-black/[0.08] font-semibold text-[#1D1D1F]">
                    <span className="font-sans">Ventas Totales:</span>
                    <span className="tabular-nums">S/ {prorrataQuery.data.ventasTotales.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 bg-[#FFFFFF] border border-black/[0.08] rounded-md">
                  <div>
                    <span className="text-[12px] font-semibold text-[#1D1D1F] block">Coeficiente de Prorrata Obtenido:</span>
                    <span className="text-[11px] text-[#6E6E73]">Factor aplicable al crédito fiscal</span>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-semibold font-mono tabular-nums text-[#1D1D1F]">{prorrataQuery.data.coeficienteProrrata}</span>
                    <span className="text-[11px] font-medium tabular-nums text-[#6E6E73] block">({prorrataQuery.data.porcentajeProrrata}%)</span>
                  </div>
                </div>
              </div>

              {/* Distribución del IGV */}
              <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5 space-y-4">
                <h3 className="text-base font-semibold text-[#1D1D1F]">Distribución de Compras de Destino Común (Tipo 2)</h3>
                <p className="text-[12px] text-[#6E6E73] leading-relaxed">
                  El IGV de las adquisiciones comunes se segrega: el porcentaje admitido se utiliza como crédito fiscal y la porción no admitida se deduce como gasto o costo para el Impuesto a la Renta.
                </p>

                <div className="space-y-3 text-[12px]">
                  <div className="flex justify-between p-3 rounded-md bg-[#FAFAFB] border border-black/[0.06] font-mono">
                    <span className="font-sans text-[#6E6E73]">Base Imponible Común (Tipo 2):</span>
                    <span className="font-medium tabular-nums text-[#1D1D1F]">S/ {prorrataQuery.data.totalBaseComprasDestinoComun.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between p-3 rounded-md bg-[#FAFAFB] border border-black/[0.06] font-mono">
                    <span className="font-sans text-[#6E6E73]">IGV Total Común (18%):</span>
                    <span className="font-medium tabular-nums text-[#1D1D1F]">S/ {prorrataQuery.data.totalIgvDestinoComun.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</span>
                  </div>

                  <div className="p-3 rounded-md bg-[#FFFFFF] border border-black/[0.08] flex justify-between font-mono">
                    <div>
                      <span className="font-sans font-semibold text-[#1D1D1F] block">Crédito Fiscal Admitido ({prorrataQuery.data.porcentajeProrrata}%):</span>
                      <span className="text-[11px] text-[#6E6E73] font-sans">A deducir en la casilla 107 del PDT 621</span>
                    </div>
                    <span className="font-semibold tabular-nums text-base text-[#1D1D1F]">
                      S/ {prorrataQuery.data.igvCreditoFiscalPermitido.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="p-3 rounded-md bg-[#FFFFFF] border border-black/[0.08] flex justify-between font-mono">
                    <div>
                      <span className="font-sans font-semibold text-[#1D1D1F] block">IGV Gasto / Costo No Admitido:</span>
                      <span className="text-[11px] text-[#6E6E73] font-sans">Transferido a Cuenta PCGE 6411 (Gasto Deducible LIR)</span>
                    </div>
                    <span className="font-semibold tabular-nums text-base text-[#1D1D1F]">
                      S/ {prorrataQuery.data.igvGastoCostoNoAdmitido.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Registrar Activo Fijo */}
      {isModalActivoOpen && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg max-w-md w-full overflow-hidden border border-black/[0.10] shadow-lg">
            <div className="px-4 py-3 border-b border-black/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1D1D1F]">Alta de Activo Fijo (Libro 7.1)</h3>
              <button onClick={() => setIsModalActivoOpen(false)} aria-label="Cerrar" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] p-1.5 rounded-md cursor-pointer"><X className="w-4 h-4" strokeWidth={1.6} /></button>
            </div>
            <form onSubmit={handleCrearActivo} className="p-4 space-y-4 text-[12px]">
              <div>
                <label className="font-medium text-[#1D1D1F] block mb-1">Código de Activo / Placa / Serie:</label>
                <input
                  type="text"
                  value={codigoActivo}
                  onChange={(e) => setCodigoActivo(e.target.value)}
                  placeholder="Ej: ACT-001 o LAPTOP-DELL-01"
                  className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 font-mono text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  required
                />
              </div>

              <div>
                <label className="font-medium text-[#1D1D1F] block mb-1">Descripción del Bien:</label>
                <input
                  type="text"
                  value={descripcionActivo}
                  onChange={(e) => setDescripcionActivo(e.target.value)}
                  placeholder="Ej: Laptop Dell XPS 15 32GB RAM"
                  className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  required
                />
              </div>

              <div>
                <label className="font-medium text-[#1D1D1F] block mb-1">Categoría / Tipo de Bien LIR:</label>
                <select
                  value={categoriaActivo}
                  onChange={(e) => setCategoriaActivo(e.target.value as any)}
                  className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                >
                  <option value="EQUIPOS_COMPUTO">Equipos de Cómputo (25% anual LIR)</option>
                  <option value="VEHICULOS">Vehículos de Transporte (20% anual LIR)</option>
                  <option value="MAQUINARIA">Maquinaria y Equipo (10% anual LIR)</option>
                  <option value="EDIFICIOS">Edificios y Construcciones (5% anual LIR)</option>
                  <option value="MUEBLES_ENSERES">Muebles y Enseres (10% anual LIR)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#1D1D1F] block mb-1">Fecha Adquisición:</label>
                  <input
                    type="date"
                    value={fechaAdquisicion}
                    onChange={(e) => setFechaAdquisicion(e.target.value)}
                    className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 font-mono text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                    required
                  />
                </div>
                <div>
                  <label className="font-medium text-[#1D1D1F] block mb-1">Valor Adquisición (S/):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={valorAdquisicion}
                    onChange={(e) => setValorAdquisicion(Number(e.target.value))}
                    className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 font-mono tabular-nums text-right text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-black/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsModalActivoOpen(false)}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer"
                >
                  Registrar Activo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar Producto Kardex */}
      {isModalProdOpen && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg max-w-md w-full overflow-hidden border border-black/[0.10] shadow-lg">
            <div className="px-4 py-3 border-b border-black/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1D1D1F]">Nuevo Producto / Existencia (Libro 13.1)</h3>
              <button onClick={() => setIsModalProdOpen(false)} aria-label="Cerrar" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] p-1.5 rounded-md cursor-pointer"><X className="w-4 h-4" strokeWidth={1.6} /></button>
            </div>
            <form onSubmit={handleCrearProducto} className="p-4 space-y-4 text-[12px]">
              <div>
                <label className="font-medium text-[#1D1D1F] block mb-1">Código del Producto (SKU):</label>
                <input
                  type="text"
                  value={codigoProd}
                  onChange={(e) => setCodigoProd(e.target.value)}
                  placeholder="Ej: PROD-001 o MFR-550"
                  className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 font-mono text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  required
                />
              </div>

              <div>
                <label className="font-medium text-[#1D1D1F] block mb-1">Descripción Comercial:</label>
                <input
                  type="text"
                  value={descProd}
                  onChange={(e) => setDescProd(e.target.value)}
                  placeholder="Ej: Resma Papel Bond A4 75g"
                  className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                  required
                />
              </div>

              <div>
                <label className="font-medium text-[#1D1D1F] block mb-1">Unidad de Medida SUNAT (Tabla 6):</label>
                <select
                  value={umProd}
                  onChange={(e) => setUmProd(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                >
                  <option value="NIU">NIU — Unidades</option>
                  <option value="KGM">KGM — Kilogramos</option>
                  <option value="LTR">LTR — Litros</option>
                  <option value="BX">BX — Cajas</option>
                  <option value="MTQ">MTQ — Metros cúbicos</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-black/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsModalProdOpen(false)}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer"
                >
                  Guardar Producto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar Movimiento Kardex */}
      {isModalMovOpen && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg max-w-md w-full overflow-hidden border border-black/[0.10] shadow-lg">
            <div className="px-4 py-3 border-b border-black/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1D1D1F]">Registrar Entrada / Salida en Kardex</h3>
              <button onClick={() => setIsModalMovOpen(false)} aria-label="Cerrar" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] p-1.5 rounded-md cursor-pointer"><X className="w-4 h-4" strokeWidth={1.6} /></button>
            </div>
            <form onSubmit={handleRegistrarMovimiento} className="p-4 space-y-4 text-[12px]">
              <div>
                <label className="font-medium text-[#1D1D1F] block mb-1">Tipo de Movimiento:</label>
                <select
                  value={tipoOperacionMov}
                  onChange={(e) => setTipoOperacionMov(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                >
                  <option value="02">02 — Compra / Ingreso a Almacén</option>
                  <option value="16">16 — Saldo Inicial de Inventario</option>
                  <option value="01">01 — Venta / Salida Valorada</option>
                  <option value="05">05 — Devolución de Cliente</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#1D1D1F] block mb-1">Cantidad:</label>
                  <input
                    type="number"
                    step="1"
                    value={cantMov}
                    onChange={(e) => setCantMov(Number(e.target.value))}
                    className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 font-mono tabular-nums text-right text-[#1D1D1F] focus:outline-none focus:border-black/[0.30]"
                    required
                  />
                </div>
                <div>
                  <label className="font-medium text-[#1D1D1F] block mb-1">Costo Unitario (S/):</label>
                  <input
                    type="number"
                    step="0.01"
                    disabled={tipoOperacionMov === '01'}
                    value={cuMov}
                    onChange={(e) => setCuMov(Number(e.target.value))}
                    placeholder={tipoOperacionMov === '01' ? 'Automático por promedio' : ''}
                    className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 font-mono tabular-nums text-right text-[#1D1D1F] focus:outline-none focus:border-black/[0.30] disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-black/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsModalMovOpen(false)}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer"
                >
                  Procesar Movimiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
