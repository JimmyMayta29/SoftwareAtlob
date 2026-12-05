import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  FolderTree,
  FileText,
  Search,
  RefreshCw,
  Coins,
  Building2,
  Calendar,
  Check,
  X,
  ArrowLeftRight,
} from 'lucide-react';
import { subdiariosApi, SubdiarioItem } from '../../api/subdiariosApi';
import { EmpresaCliente } from '../../types';
import { useToast } from '../../context/ToastContext';

// Vistas operativas de registro exclusivas por tipo de subdiario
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

function obtenerCategoria(sub: SubdiarioItem): {
  cat: CategoriaSubdiario;
  etiqueta: string;
  icon: React.ComponentType<any>;
} {
  switch (sub.tipoOperacion) {
    case 'COMPRAS':
    case 'VENTAS':
      return { cat: 'OPERATIVOS', etiqueta: 'Compras y Ventas', icon: Building2 };
    case 'CAJA':
    case 'BANCO':
      return { cat: 'TESORERIA', etiqueta: 'Tesorería y Caja', icon: Coins };
    case 'HONORARIOS':
    case 'PLANILLA':
      return { cat: 'PERSONAL', etiqueta: 'Personal y Honorarios', icon: FileText };
    case 'APERTURA':
    case 'AJUSTES':
    case 'CIERRE':
    case 'DIARIO':
    case 'PROVISIONES':
    default:
      return { cat: 'DIARIO_CIERRE', etiqueta: 'Diario y Cierres', icon: FolderTree };
  }
}

export const SubdiariosView: React.FC<SubdiariosViewProps> = ({
  empresaId,
  periodo,
  empresa,
  usuarioRol = 'ADMIN_ESTUDIO',
  usuarioNombre = 'ADMINISTRADOR',
  isPeriodoCerrado = false,
}) => {
  const { error } = useToast();
  const [subdiarios, setSubdiarios] = useState<SubdiarioItem[]>([]);
  const [subdiarioSeleccionadoId, setSubdiarioSeleccionadoId] = useState<string | null>(null);
  const [selectorAbierto, setSelectorAbierto] = useState<boolean>(true);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<CategoriaSubdiario>('TODOS');
  const [busquedaSubdiario, setBusquedaSubdiario] = useState('');
  const [indiceFoco, setIndiceFoco] = useState(0);
  const [loading, setLoading] = useState(true);

  const inputFiltroRef = useRef<HTMLInputElement>(null);

  const cargarSubdiarios = async () => {
    try {
      setLoading(true);
      const data = await subdiariosApi.listar(empresaId, { soloActivos: true });
      setSubdiarios(data);
    } catch (err: any) {
      error(err.message || 'Error al cargar subdiarios');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void cargarSubdiarios();
  }, [empresaId]);

  useEffect(() => {
    if (selectorAbierto) {
      setIndiceFoco(0);
      setTimeout(() => inputFiltroRef.current?.focus(), 40);
    }
  }, [selectorAbierto]);

  const subdiariosFiltrados = useMemo(() => {
    return subdiarios.filter((s) => {
      const info = obtenerCategoria(s);
      if (categoriaSeleccionada !== 'TODOS' && info.cat !== categoriaSeleccionada) {
        return false;
      }
      if (busquedaSubdiario.trim()) {
        const q = busquedaSubdiario.toLowerCase().trim();
        return (
          s.codigo.toLowerCase().includes(q) ||
          s.nombre.toLowerCase().includes(q) ||
          s.tipoOperacion.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [subdiarios, categoriaSeleccionada, busquedaSubdiario]);

  useEffect(() => {
    setIndiceFoco(0);
  }, [busquedaSubdiario, categoriaSeleccionada]);

  const subdiarioActual = useMemo(() => {
    if (!subdiarioSeleccionadoId) return null;
    return subdiarios.find((s) => s.codigo === subdiarioSeleccionadoId) || null;
  }, [subdiarios, subdiarioSeleccionadoId]);

  const seleccionarSubdiario = (sub: SubdiarioItem) => {
    setSubdiarioSeleccionadoId(sub.codigo);
    setSelectorAbierto(false);
    setBusquedaSubdiario('');
  };

  const handleKeyDownModal = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (subdiarioActual) {
        e.preventDefault();
        setSelectorAbierto(false);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndiceFoco((prev) => Math.min(prev + 1, Math.max(subdiariosFiltrados.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndiceFoco((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && subdiariosFiltrados[indiceFoco]) {
      e.preventDefault();
      seleccionarSubdiario(subdiariosFiltrados[indiceFoco]);
    }
  };

  const renderPanelRegistroExclusivo = () => {
    if (!subdiarioActual) return null;

    switch (subdiarioActual.tipoOperacion) {
      case 'COMPRAS':
        return <RegistroComprasView compras={[]} empresa={empresa as any} periodo={periodo} />;
      case 'VENTAS':
        return <RegistroVentasView ventas={[]} empresa={empresa as any} periodo={periodo} />;
      case 'HONORARIOS':
        return <HonorariosView empresa={empresa as any} periodo={periodo} soloRegistro />;
      case 'PLANILLA':
        return <PlanillaPlameView empresaId={empresaId} periodo={periodo} />;
      case 'CAJA':
      case 'BANCO':
        return (
          <CajaBancosView
            empresaId={empresaId}
            periodo={periodo}
            subdiarioCodigo={subdiarioActual.codigo}
            soloRegistro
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
            key={subdiarioActual.codigo}
            empresaId={empresaId}
            periodo={periodo}
            isPeriodoCerrado={isPeriodoCerrado}
            empresa={empresa}
            usuarioNombre={usuarioNombre}
            usuarioRol={usuarioRol}
            subdiarioFijo={subdiarioActual.codigo}
            soloRegistro
          />
        );
    }
  };

  const modalSelector = selectorAbierto ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar libro o subdiario para registro"
      className="fixed inset-0 z-[110] bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && subdiarioActual) {
          setSelectorAbierto(false);
        }
      }}
    >
      <div
        onKeyDown={handleKeyDownModal}
        className="w-full max-w-xl bg-[#FFFFFF] border border-black/[0.08] rounded-xl shadow-2xl max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden text-[#1D1D1F] font-sans"
      >
        {/* Cabecera limpia del modal emergente */}
        <div className="shrink-0 px-4 py-3 border-b border-black/[0.08] bg-white/95 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-semibold text-[#1D1D1F] truncate">
                Seleccionar Libro o Subdiario de Registro
              </h3>
              <p className="text-[11px] text-[#6E6E73] truncate">
                Elija el módulo donde registrará operaciones — Período {periodo}
              </p>
            </div>
          </div>
          {subdiarioActual && (
            <button
              type="button"
              onClick={() => setSelectorAbierto(false)}
              aria-label="Cerrar selector"
              className="p-1.5 rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" strokeWidth={1.6} />
            </button>
          )}
        </div>

        {/* Buscador y categorías discretas */}
        <div className="shrink-0 p-3 border-b border-black/[0.08] space-y-2.5 bg-white">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.6} />
              <input
                ref={inputFiltroRef}
                type="text"
                value={busquedaSubdiario}
                onChange={(e) => setBusquedaSubdiario(e.target.value)}
                placeholder="Buscar por código o libro (ej. 00 Apertura, 01 Compras, 04 Pagos)..."
                className="w-full h-9 pl-9 pr-3 text-[12.5px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void cargarSubdiarios()}
              title="Actualizar subdiarios"
              className="h-9 px-2.5 rounded-md border border-black/[0.10] hover:bg-black/[0.04] text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.6} />
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {[
              { id: 'TODOS', label: 'Todos' },
              { id: 'OPERATIVOS', label: 'Compras y Ventas' },
              { id: 'TESORERIA', label: 'Tesorería y Caja' },
              { id: 'PERSONAL', label: 'Personal y Honorarios' },
              { id: 'DIARIO_CIERRE', label: 'Apertura, Diario y Cierre' },
            ].map((cat) => {
              const activa = categoriaSeleccionada === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoriaSeleccionada(cat.id as CategoriaSubdiario)}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] whitespace-nowrap transition-colors cursor-pointer border-0 ${
                    activa
                      ? 'bg-black/[0.07] text-[#1D1D1F] font-medium'
                      : 'bg-transparent text-[#6E6E73] font-normal hover:text-[#1D1D1F] hover:bg-black/[0.03]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista limpia de subdiarios */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-black/[0.06] bg-white">
          {loading ? (
            <div className="py-10 text-center text-[12px] text-[#6E6E73]">
              Cargando catálogo de subdiarios...
            </div>
          ) : subdiariosFiltrados.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-[#6E6E73]">
              No se encontraron subdiarios que coincidan con &quot;{busquedaSubdiario}&quot;.
            </div>
          ) : (
            subdiariosFiltrados.map((sub, idx) => {
              const info = obtenerCategoria(sub);
              const Icon = info.icon;
              const esActual = sub.codigo === subdiarioSeleccionadoId;
              const esFoco = idx === indiceFoco;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => seleccionarSubdiario(sub)}
                  onMouseEnter={() => setIndiceFoco(idx)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer border-0 ${
                    esActual
                      ? 'bg-black/[0.06]'
                      : esFoco
                        ? 'bg-black/[0.03]'
                        : 'bg-white hover:bg-black/[0.025]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-7 rounded-md bg-black/[0.05] font-mono text-[12px] font-semibold text-[#1D1D1F] flex items-center justify-center shrink-0">
                      {sub.codigo}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[#1D1D1F] truncate">
                        {sub.nombre}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] flex items-center gap-1.5">
                        <Icon className="w-3 h-3 opacity-70" strokeWidth={1.6} />
                        <span>{info.etiqueta}</span>
                        <span>·</span>
                        <span className="uppercase">{sub.tipoOperacion}</span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    {esActual && <Check className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.8} />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Pie de atajos */}
        <div className="shrink-0 px-4 py-2 border-t border-black/[0.08] bg-[#FBFBFD] flex items-center justify-between text-[11px] text-[#6E6E73]">
          <span className="font-mono">[▲/▼] Navegar · [Enter] Abrir registro</span>
          <span className="text-[#6E6E73]">Para verificación o consulta use Reportes</span>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#FFFFFF] font-sans text-[12px] text-[#1D1D1F]">
      {/* Barra contextual mínima del subdiario activo (solo registro, sin casillas ni lista duplicada) */}
      <div className="shrink-0 bg-[#FFFFFF] border-b border-black/[0.08] px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {subdiarioActual ? (
            <>
              <span className="px-2 py-1 rounded-md bg-[#1D1D1F] text-white font-mono font-medium text-[11.5px] shrink-0">
                {subdiarioActual.codigo}
              </span>
              <div className="min-w-0">
                <h2 className="text-[13.5px] font-semibold text-[#1D1D1F] truncate leading-tight">
                  {subdiarioActual.nombre}
                </h2>
                <p className="text-[11px] text-[#6E6E73] truncate">
                  Modo registro exclusivo · {subdiarioActual.tipoOperacion}
                </p>
              </div>
            </>
          ) : (
            <span className="text-[12.5px] text-[#6E6E73]">
              Seleccione un libro o subdiario para iniciar el registro contable
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11.5px] text-[#6E6E73] font-mono tabular-nums">
            <Calendar className="w-3.5 h-3.5" strokeWidth={1.6} />
            Período {periodo}
          </span>

          <button
            type="button"
            onClick={() => setSelectorAbierto(true)}
            className="px-3 py-2 rounded-md border border-black/[0.10] bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] text-[12px] font-normal inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>{subdiarioActual ? 'Cambiar subdiario' : 'Seleccionar subdiario'}</span>
          </button>
        </div>
      </div>

      {/* Área exclusiva de registro del subdiario seleccionado */}
      <div className="flex-1 min-h-0 overflow-auto pt-3">
        {subdiarioActual ? (
          renderPanelRegistroExclusivo()
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3">
            <BookOpen className="w-8 h-8 text-[#6E6E73] opacity-60" strokeWidth={1.5} />
            <div className="space-y-1">
              <p className="text-[14px] font-medium text-[#1D1D1F]">
                Elija el subdiario donde registrará operaciones
              </p>
              <p className="text-[12px] text-[#6E6E73] max-w-md">
                Cada subdiario abre exclusivamente su formulario de captura (Apertura, Compras, Ventas, Cobranzas, Pagos, Honorarios, Planilla o Diario).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectorAbierto(true)}
              className="px-4 py-2 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-white text-[12px] font-medium transition-colors cursor-pointer"
            >
              Seleccionar subdiario
            </button>
          </div>
        )}
      </div>

      {modalSelector &&
        (typeof document !== 'undefined' ? createPortal(modalSelector, document.body) : modalSelector)}
    </div>
  );
};
