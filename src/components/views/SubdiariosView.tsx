import React, { useState, useEffect, useMemo } from 'react';
import { 
  BookOpen, 
  FolderTree, 
  Plus, 
  FileText, 
  Search, 
  Eye, 
  RotateCcw, 
  RefreshCw,
  Coins,
  Building2,
  Calendar,
  Layers,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Copy
} from 'lucide-react';
import { subdiariosApi, SubdiarioItem } from '../../api/subdiariosApi';
import { useAsientosList, useAnularAsiento, useContabilizarAsiento, useDuplicarAsiento } from '../../hooks/useAsientos';
import { EmpresaCliente } from '../../types';
import { useToast } from '../../context/ToastContext';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { construirDefinicionVoucherContableEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';

// Vistas operativas integradas según tipo de subdiario
import { RegistroComprasView } from './RegistroComprasView';
import { RegistroVentasView } from './RegistroVentasView';
import { HonorariosView } from './HonorariosView';
import { PlanillaPlameView } from './PlanillaPlameView';
import { CajaBancosView } from './CajaBancosView';
import { VouchersView } from './VouchersView';

interface SubdiariosViewProps {
  empresaId: string;
  periodo: string;
  empresa?: EmpresaCliente;
  usuarioRol?: string;
  usuarioNombre?: string;
  isPeriodoCerrado?: boolean;
}

type CategoriaSubdiario = 'TODOS' | 'OPERATIVOS' | 'TESORERIA' | 'PERSONAL' | 'DIARIO_CIERRE';

export const SubdiariosView: React.FC<SubdiariosViewProps> = ({
  empresaId,
  periodo,
  empresa,
  usuarioRol = 'ADMIN_ESTUDIO',
  usuarioNombre = 'ADMINISTRADOR',
  isPeriodoCerrado = false
}) => {
  const { success, error, warning } = useToast();
  const [subdiarios, setSubdiarios] = useState<SubdiarioItem[]>([]);
  const [subdiarioSeleccionadoId, setSubdiarioSeleccionadoId] = useState<string>('01');
  const [pestañaActiva, setPestañaActiva] = useState<'REGISTRAR' | 'ASIENTOS'>('REGISTRAR');
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<CategoriaSubdiario>('TODOS');
  const [busquedaSubdiario, setBusquedaSubdiario] = useState('');
  const [loading, setLoading] = useState(true);

  // Filtros de pestaña "Asientos del subdiario"
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'BORRADOR' | 'CONTABILIZADO' | 'ANULADO'>('TODOS');
  const [busquedaAsiento, setBusquedaAsiento] = useState('');

  // Modal Visor de Voucher
  const [voucherParaVer, setVoucherParaVer] = useState<any | null>(null);
  const [visorModalOpen, setVisorModalOpen] = useState(false);

  // Queries del backend
  const { data: asientosResponse, refetch: refetchAsientos, isLoading: loadingAsientos } = useAsientosList(empresaId, { limit: 1000 });
  const anularMutation = useAnularAsiento(empresaId);
  const contabilizarMutation = useContabilizarAsiento(empresaId);
  const duplicarMutation = useDuplicarAsiento(empresaId);

  const handleContabilizarAsiento = async (asientoId: string) => {
    try {
      const res = await contabilizarMutation.mutateAsync(asientoId);
      success(`Asiento contabilizado exitosamente con N° ${res.numero}`);
      refetchAsientos();
    } catch (err: any) {
      error(err.message || 'Error al contabilizar asiento.');
    }
  };

  const handleDuplicar = async (asientoId: string) => {
    try {
      await duplicarMutation.mutateAsync(asientoId);
      success('Asiento duplicado como nuevo borrador.');
      refetchAsientos();
    } catch (err: any) {
      error(err.message || 'Error al duplicar asiento.');
    }
  };

  const cargarSubdiarios = async () => {
    try {
      setLoading(true);
      const data = await subdiariosApi.listar(empresaId, { soloActivos: true });
      setSubdiarios(data);
      if (data.length > 0 && !data.some(s => s.codigo === subdiarioSeleccionadoId)) {
        setSubdiarioSeleccionadoId(data[0].codigo);
      }
    } catch (err: any) {
      error(err.message || 'Error al cargar subdiarios');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarSubdiarios();
  }, [empresaId]);

  const subdiarioActual = useMemo(() => {
    return subdiarios.find(s => s.codigo === subdiarioSeleccionadoId) || subdiarios[0] || null;
  }, [subdiarios, subdiarioSeleccionadoId]);

  // Conteo de vouchers por subdiario en el periodo actual
  const todosAsientos = asientosResponse?.data || [];
  const conteoPorSubdiario = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const a of todosAsientos) {
      const cod = ((a as any).subdiarioCodigo || (a as any).subdiario || a.subdiarioId || '').replace(/^sub-/, '').padStart(2, '0');
      mapa[cod] = (mapa[cod] || 0) + 1;
    }
    return mapa;
  }, [todosAsientos]);

  // Helper de categorías y estilos
  const getCategoriaInfo = (sub: SubdiarioItem) => {
    switch (sub.tipoOperacion) {
      case 'COMPRAS':
      case 'VENTAS':
        return {
          cat: 'OPERATIVOS' as CategoriaSubdiario,
          badgeBg: 'bg-[#FFFFFF] text-[#111827] border-[#111827]',
          accentColor: '#111827',
          icon: Building2
        };
      case 'CAJA':
      case 'BANCO':
        return {
          cat: 'TESORERIA' as CategoriaSubdiario,
          badgeBg: 'bg-[#FFFFFF] text-[#111827] border-[#111827]',
          accentColor: '#111827',
          icon: Coins
        };
      case 'HONORARIOS':
      case 'PLANILLA':
        return {
          cat: 'PERSONAL' as CategoriaSubdiario,
          badgeBg: 'bg-[#FFFFFF] text-[#111827] border-[#111827]',
          accentColor: '#111827',
          icon: FileText
        };
      case 'APERTURA':
      case 'AJUSTES':
      case 'CIERRE':
      case 'DIARIO':
      case 'PROVISIONES':
      default:
        return {
          cat: 'DIARIO_CIERRE' as CategoriaSubdiario,
          badgeBg: 'bg-[#FFFFFF] text-[#111827] border-[#111827]',
          accentColor: '#111827',
          icon: FolderTree
        };
    }
  };

  // Filtrado de subdiarios por categoría y texto
  const subdiariosFiltrados = useMemo(() => {
    return subdiarios.filter((s) => {
      const info = getCategoriaInfo(s);
      if (categoriaSeleccionada !== 'TODOS' && info.cat !== categoriaSeleccionada) {
        return false;
      }
      if (busquedaSubdiario.trim()) {
        const q = busquedaSubdiario.toLowerCase().trim();
        const coincide =
          s.codigo.toLowerCase().includes(q) ||
          s.nombre.toLowerCase().includes(q) ||
          s.tipoOperacion.toLowerCase().includes(q);
        if (!coincide) return false;
      }
      return true;
    });
  }, [subdiarios, categoriaSeleccionada, busquedaSubdiario]);

  // Asientos pertenecientes a este subdiario y periodo
  const asientosDelSubdiario = useMemo(() => {
    if (!subdiarioActual) return [];
    const cod = subdiarioActual.codigo;

    return todosAsientos.filter((a: any) => {
      const aSub = ((a as any).subdiarioCodigo || (a as any).subdiario || a.subdiarioId || '').replace(/^sub-/, '').padStart(2, '0');
      if (aSub !== cod && a.subdiarioId !== subdiarioActual.id) return false;

      // Filtro de estado
      if (filtroEstado !== 'TODOS' && a.estado !== filtroEstado) return false;

      // Búsqueda
      if (busquedaAsiento.trim()) {
        const q = busquedaAsiento.toLowerCase();
        const coincide =
          (a.glosa || a.glosaGeneral || '').toLowerCase().includes(q) ||
          (a.numero || a.numeroAsiento || '').toLowerCase().includes(q) ||
          (a.cuo || '').toLowerCase().includes(q);
        if (!coincide) return false;
      }

      return true;
    });
  }, [todosAsientos, subdiarioActual, filtroEstado, busquedaAsiento]);

  const handleVerVoucher = (asiento: any) => {
    setVoucherParaVer(asiento);
    setVisorModalOpen(true);
  };

  const handleExtornar = async (asiento: any) => {
    if (isPeriodoCerrado) {
      warning('No se puede extornar asientos en un período contable cerrado.');
      return;
    }
    const motivo = window.prompt(`Ingrese el motivo de extorno para el voucher ${asiento.numero || asiento.id}:`);
    if (!motivo || motivo.trim().length < 5) {
      warning('Debe ingresar un motivo de extorno válido (mínimo 5 caracteres).');
      return;
    }

    try {
      await anularMutation.mutateAsync({ id: asiento.id, motivo: motivo.trim() });
      success(`Asiento ${asiento.numero || asiento.id} extornado exitosamente.`);
      refetchAsientos();
    } catch (err: any) {
      error(err.message || 'Error al extornar el asiento contable.');
    }
  };

  const renderComponenteRegistro = () => {
    if (!subdiarioActual) return null;

    switch (subdiarioActual.tipoOperacion) {
      case 'COMPRAS':
        return <RegistroComprasView compras={[]} empresa={empresa as any} periodo={periodo} />;
      case 'VENTAS':
        return <RegistroVentasView ventas={[]} empresa={empresa as any} periodo={periodo} />;
      case 'HONORARIOS':
        return <HonorariosView empresa={empresa as any} periodo={periodo} />;
      case 'PLANILLA':
        return <PlanillaPlameView empresaId={empresaId} periodo={periodo} />;
      case 'CAJA':
      case 'BANCO':
        return (
          <CajaBancosView
            empresaId={empresaId}
            periodo={periodo}
            subdiarioCodigo={subdiarioActual.codigo}
          />
        );
      case 'APERTURA':
      case 'DIARIO':
      case 'PROVISIONES':
      case 'AJUSTES':
      case 'CIERRE':
      default:
        return (
          <VouchersView
            empresaId={empresaId}
            periodo={periodo}
            isPeriodoCerrado={isPeriodoCerrado}
            empresa={empresa}
            usuarioNombre={usuarioNombre}
            usuarioRol={usuarioRol}
            subdiarioFijo={subdiarioActual.codigo}
          />
        );
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] font-sans text-[11px] text-[#111827]">
      {/* 1. Panel Dinámico y Responsivo de Subdiarios */}
      <div className="bg-[#FFFFFF] border-b border-[#111827] px-3 py-2.5">
        {/* Fila 1: Filtro por categorías y buscador */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 mb-2">
          {/* Pills de categorías */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {[
              { id: 'TODOS', label: 'Todos', icon: BookOpen, count: subdiarios.length },
              { id: 'OPERATIVOS', label: 'Compras y Ventas', icon: Building2 },
              { id: 'TESORERIA', label: 'Tesorería y Caja', icon: Coins },
              { id: 'PERSONAL', label: 'Personal y Honorarios', icon: FileText },
              { id: 'DIARIO_CIERRE', label: 'Diario y Cierres', icon: FolderTree }
            ].map((cat) => {
              const activa = categoriaSeleccionada === cat.id;
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  onClick={() => setCategoriaSeleccionada(cat.id as CategoriaSubdiario)}
                  className={`px-2.5 py-1 rounded-none border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    activa
                      ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
                      : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Buscador de subdiarios y botón de recarga */}
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#4B5563] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
              <input
                type="text"
                value={busquedaSubdiario}
                onChange={(e) => setBusquedaSubdiario(e.target.value)}
                placeholder="Filtrar por código o nombre..."
                className="pl-8 pr-2.5 py-1 border border-[#111827] rounded-none text-[11px] bg-[#FFFFFF] text-[#111827] placeholder-[#6B7280] focus:outline-none w-56"
              />
            </div>
            <button
              onClick={cargarSubdiarios}
              className="p-1.5 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] rounded-none text-[#111827] cursor-pointer"
              title="Actualizar catálogo de subdiarios"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Fila 2: Carrusel / Grid Dinámico de Subdiarios */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1">
          {subdiariosFiltrados.map((sub) => {
            const isSelected = sub.codigo === subdiarioSeleccionadoId;
            const info = getCategoriaInfo(sub);
            const numVouchers = conteoPorSubdiario[sub.codigo] || 0;

            return (
              <button
                key={sub.id}
                onClick={() => setSubdiarioSeleccionadoId(sub.codigo)}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-none text-left cursor-pointer shrink-0 border ${
                  isSelected
                    ? 'bg-[#F3F4F6] border-[#111827]'
                    : 'bg-[#FFFFFF] border-[#CBD5E1] hover:border-[#111827] hover:bg-[#F8FAFC]'
                }`}
              >
                {/* Badge Código */}
                <span className={`px-1.5 py-0.5 rounded-none font-mono font-bold text-[11px] border ${info.badgeBg}`}>
                  {sub.codigo}
                </span>

                {/* Nombre y metadatos */}
                <div className="flex flex-col min-w-[130px] max-w-[190px]">
                  <span className={`font-semibold text-[11px] truncate ${isSelected ? 'text-[#111827] font-bold' : 'text-[#111827]'}`}>
                    {sub.nombre}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] text-[#4B5563] mt-0.5 tabular-nums">
                    <span>{sub.tipoOperacion}</span>
                    <span>•</span>
                    <span className={numVouchers > 0 ? 'font-bold text-[#111827]' : 'text-[#4B5563]'}>
                      {numVouchers} {numVouchers === 1 ? 'asiento' : 'asientos'}
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#111827] shrink-0 ml-1" strokeWidth={1.5} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Cabecera y Navegación del Subdiario Activo */}
      {subdiarioActual && (
        <div className="bg-[#FFFFFF] border-b border-[#111827] px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
          {/* Datos del Subdiario Activo */}
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-none bg-[#111827] text-[#FFFFFF] border border-[#111827] flex items-center justify-center font-mono font-bold text-[12px]">
              {subdiarioActual.codigo}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-[#111827] text-[13px]">{subdiarioActual.nombre}</h2>
                <span className="px-1.5 py-0.5 rounded-none border border-[#111827] text-[10px] font-bold bg-[#FFFFFF] text-[#111827] uppercase">
                  {subdiarioActual.tipoOperacion}
                </span>
              </div>
              <p className="text-[10.5px] text-[#4B5563]">
                Registro Contable: <strong className="text-[#111827]">
                  {subdiarioActual.permiteAsientoManual ? 'Permite Asiento Manual y Asistido' : 'Automático por Módulo'}
                </strong>
              </p>
            </div>
          </div>

          {/* Selector de Modos de Trabajo (Pestañas) */}
          <div className="flex items-center gap-1 bg-[#FFFFFF] p-0.5 rounded-none border border-[#111827]">
            <button
              onClick={() => setPestañaActiva('REGISTRAR')}
              className={`px-2.5 py-1 font-semibold text-[11px] rounded-none cursor-pointer flex items-center gap-1.5 border ${
                pestañaActiva === 'REGISTRAR'
                  ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
                  : 'bg-[#FFFFFF] text-[#111827] border-transparent hover:bg-[#F3F4F6]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Asistente de Registro</span>
            </button>

            <button
              onClick={() => setPestañaActiva('ASIENTOS')}
              className={`px-2.5 py-1 font-semibold text-[11px] rounded-none cursor-pointer flex items-center gap-1.5 border ${
                pestañaActiva === 'ASIENTOS'
                  ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
                  : 'bg-[#FFFFFF] text-[#111827] border-transparent hover:bg-[#F3F4F6]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Lista de Asientos ({asientosDelSubdiario.length})</span>
            </button>
          </div>

          {/* Contexto de Período */}
          <div className="flex items-center gap-1.5 text-[11px] text-[#4B5563] font-mono tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} />
            <span>Período: <strong className="text-[#111827] font-bold">{periodo}</strong></span>
          </div>
        </div>
      )}

      {/* 3. Contenido Principal según el Modo de Trabajo */}
      <div className="flex-1 overflow-auto">
        {pestañaActiva === 'REGISTRAR' ? (
          <div className="h-full">
            {renderComponenteRegistro()}
          </div>
        ) : (
          <div className="p-3 flex flex-col h-full gap-2.5">
            {/* Barra de Filtros de Asientos del Subdiario */}
            <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-bold text-[#111827]">Estado:</label>
                  <select
                    value={filtroEstado}
                    onChange={(e) => setFiltroEstado(e.target.value as any)}
                    className="border border-[#111827] rounded-none px-2 py-1 text-[11px] bg-[#FFFFFF] text-[#111827] focus:outline-none"
                  >
                    <option value="TODOS">Todos los Estados</option>
                    <option value="CONTABILIZADO">Contabilizados</option>
                    <option value="BORRADOR">Borradores</option>
                    <option value="ANULADO">Anulados / Extornados</option>
                  </select>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#4B5563] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
                  <input
                    type="text"
                    value={busquedaAsiento}
                    onChange={(e) => setBusquedaAsiento(e.target.value)}
                    placeholder="Buscar por glosa, voucher, CUO..."
                    className="pl-8 pr-2.5 py-1 border border-[#111827] rounded-none bg-[#FFFFFF] text-[#111827] placeholder-[#6B7280] text-[11px] w-64 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPestañaActiva('REGISTRAR')}
                  className="px-2.5 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] font-semibold text-[11px] rounded-none flex items-center gap-1.5 cursor-pointer"
                  title="Abrir Asistente de Registro para este subdiario"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Nuevo Asiento en este Subdiario</span>
                </button>
                <button
                  onClick={() => refetchAsientos()}
                  className="px-2.5 py-1 bg-[#FFFFFF] border border-[#111827] hover:bg-[#F3F4F6] text-[#111827] font-semibold text-[11px] rounded-none flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} />
                  <span>Refrescar</span>
                </button>
              </div>
            </div>

            {/* Listado de Asientos del Subdiario */}
            <div className="flex-1 bg-[#FFFFFF] border border-[#111827] rounded-none overflow-auto">
              <table className="w-full text-left border-collapse bg-[#FFFFFF]">
                <thead>
                  <tr className="bg-[#FFFFFF] text-[#111827] text-[10.5px] font-bold border-b border-[#111827] sticky top-0 z-10">
                    <th className="py-1.5 px-2.5 w-24 text-center">Nº Voucher</th>
                    <th className="py-1.5 px-2.5 w-36 font-mono">CUO SUNAT</th>
                    <th className="py-1.5 px-2.5 w-24 text-center">Fecha</th>
                    <th className="py-1.5 px-2.5">Glosa de Operación</th>
                    <th className="py-1.5 px-2.5 w-28 text-right font-mono tabular-nums">Debe (S/)</th>
                    <th className="py-1.5 px-2.5 w-28 text-right font-mono tabular-nums">Haber (S/)</th>
                    <th className="py-1.5 px-2.5 w-28 text-center">Estado</th>
                    <th className="py-1.5 px-2.5 w-28 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] text-[11px]">
                  {loadingAsientos ? (
                    <tr>
                      <td colSpan={8} className="text-center p-6 text-[#4B5563]">
                        Cargando asientos del subdiario {subdiarioActual?.codigo}...
                      </td>
                    </tr>
                  ) : asientosDelSubdiario.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center p-8 text-[#4B5563]">
                        <FileText className="w-7 h-7 text-[#4B5563] mx-auto mb-2" strokeWidth={1.5} />
                        <p className="font-semibold text-[#111827]">No se registran asientos en el subdiario {subdiarioActual?.codigo} - {subdiarioActual?.nombre} para este período.</p>
                        <p className="text-[10.5px] text-[#4B5563] mt-1">Use la pestaña "Asistente de Registro" para generar el primer voucher.</p>
                      </td>
                    </tr>
                  ) : (
                    asientosDelSubdiario.map((a: any) => {
                      const esContab = a.estado === 'CONTABILIZADO';
                      const esAnulado = a.estado === 'ANULADO';

                      return (
                        <tr key={a.id} className="bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[11px]">
                          <td className="py-1.5 px-2.5 font-mono font-bold text-center text-[#111827] tabular-nums">
                            {a.numero || a.numeroAsiento || '—'}
                          </td>
                          <td className="py-1.5 px-2.5 font-mono text-[11px] text-[#4B5563] tabular-nums">
                            {a.cuo || '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-center text-[#4B5563] font-mono tabular-nums">
                            {a.fecha || a.fechaContable || '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-[#111827] font-medium truncate max-w-xs">
                            {a.glosa || a.glosaGeneral || '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono font-bold text-[#111827] tabular-nums">
                            {Number(a.totalDebe || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono font-bold text-[#111827] tabular-nums">
                            {Number(a.totalHaber || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-1.5 px-2.5 text-center">
                            {esContab ? (
                              <span className="px-1.5 py-0.5 rounded-none text-[10px] font-bold bg-[#FFFFFF] text-[#111827] border border-[#111827]">
                                CONTABILIZADO
                              </span>
                            ) : esAnulado ? (
                              <span className="px-1.5 py-0.5 rounded-none text-[10px] font-bold bg-[#FFFFFF] text-[#B91C1C] border border-[#111827]">
                                ANULADO
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-none text-[10px] font-bold bg-[#FFFFFF] text-[#4B5563] border border-[#111827]">
                                BORRADOR
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleVerVoucher(a)}
                                className="p-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] rounded-none text-[#111827] cursor-pointer"
                                title="Ver voucher contable / reporte estándar"
                              >
                                <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                              {!esContab && !esAnulado && !isPeriodoCerrado && (
                                <button
                                  onClick={() => handleContabilizarAsiento(a.id)}
                                  className="p-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] rounded-none text-[#111827] cursor-pointer"
                                  title="Contabilizar directamente borrador"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </button>
                              )}
                              {esContab && !isPeriodoCerrado && (
                                <button
                                  onClick={() => handleExtornar(a)}
                                  className="p-1 bg-[#FFFFFF] hover:bg-[#FEF2F2] border border-[#111827] rounded-none text-[#B91C1C] cursor-pointer"
                                  title="Extornar asiento contable"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </button>
                              )}
                              <button
                                onClick={() => handleDuplicar(a.id)}
                                className="p-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] rounded-none text-[#111827] cursor-pointer"
                                title="Duplicar como nuevo borrador"
                              >
                                <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                            </div>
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
      </div>

      {/* Modal Visor de Reporte Estándar de Voucher */}
      {visorModalOpen && voucherParaVer && (
        <VisorReporteModal
          isOpen={visorModalOpen}
          onClose={() => setVisorModalOpen(false)}
          definicion={construirDefinicionVoucherContableEstandar(
            empresa || ({ razonSocial: 'EMPRESA DEMO S.A.C.', ruc: '20100035392' } as EmpresaCliente),
            voucherParaVer
          )}
        />
      )}
    </div>
  );
};
