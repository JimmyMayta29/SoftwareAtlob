import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Check, AlertCircle, BookOpen } from 'lucide-react';
import { PLAN_CONTABLE_PCGE, CuentaPCGE } from '../../data/pcgeAccounts';
import { pcgeApi } from '../../api/pcgeApi';

interface CatalogoCuentasDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCuenta: (cuenta: CuentaPCGE) => void;
  empresaId?: string;
  initialQuery?: string;
  filtroPrefijo?: string;
  permitirMayor?: boolean;
}

export const CatalogoCuentasDialog: React.FC<CatalogoCuentasDialogProps> = ({
  isOpen,
  onClose,
  onSelectCuenta,
  empresaId,
  initialQuery = '',
  filtroPrefijo = '',
  permitirMayor = false,
}) => {
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [cuentasDb, setCuentasDb] = useState<CuentaPCGE[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && empresaId) {
      pcgeApi.obtenerPlanCuentas(empresaId)
        .then((res) => {
          if (res?.cuentas && Array.isArray(res.cuentas) && res.cuentas.length > 0) {
            const adaptadas: CuentaPCGE[] = res.cuentas.map((c) => ({
              codigo: c.codigo,
              denominacion: c.nombre,
              nombre: c.nombre,
              elemento: c.elemento,
              nivel: c.nivel,
              tipo: (c.tipoCuenta as any) || 'BALANCE',
              tipoNormativo: (c.tipoCuenta as any) || 'ACTIVO',
              monedaCuenta: 'MULTI',
              naturaleza: c.naturalezaSaldo === 'ACREEDORA' ? 'ACREEDORA' : 'DEUDORA',
              permiteMovimiento: c.permiteMovimiento,
              requiereAnexo: ['12', '14', '16', '17', '41', '42', '43', '44', '45', '46', '47'].some(p => c.codigo.startsWith(p)),
              requiereDocumento: ['12', '16', '42', '46', '40'].some(p => c.codigo.startsWith(p)),
              requiereCentroCosto: ['62', '63', '64', '65', '67', '68', '91', '92', '94', '95'].some(p => c.codigo.startsWith(p)),
              requiereVencimiento: ['12', '42'].some(p => c.codigo.startsWith(p)),
            }));
            setCuentasDb(adaptadas);
          }
        })
        .catch(() => {
          // Si falla o no hay conexión, conserva el catálogo PCGE base
        });
    }
  }, [isOpen, empresaId]);

  useEffect(() => {
    if (isOpen) {
      setSearchTerm(initialQuery);
      setSelectedIndex(0);
      setErrorValidacion(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen, initialQuery]);

  const catalogoActivo = cuentasDb && cuentasDb.length > 0 ? cuentasDb : PLAN_CONTABLE_PCGE;

  const cuentasFiltradas = catalogoActivo.filter((c) => {
    if (filtroPrefijo && !c.codigo.startsWith(filtroPrefijo) && !searchTerm.trim()) {
      return false;
    }
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase().trim();
    return c.codigo.toLowerCase().includes(q) || (c.denominacion || c.nombre || '').toLowerCase().includes(q);
  }).slice(0, 100);

  useEffect(() => {
    setSelectedIndex(0);
  }, [searchTerm]);

  if (!isOpen) return null;

  const handleSelect = (cuenta: CuentaPCGE) => {
    if (!permitirMayor && !cuenta.permiteMovimiento) {
      setErrorValidacion(`La cuenta ${cuenta.codigo} (${cuenta.denominacion || cuenta.nombre}) es cuenta de mayor no imputable. Debe seleccionar una subcuenta analítica de último nivel.`);
      return;
    }
    setErrorValidacion(null);
    onSelectCuenta(cuenta);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, cuentasFiltradas.length - 1));
      scrollActiveIntoView(selectedIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, 0));
      scrollActiveIntoView(selectedIndex - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (cuentasFiltradas[selectedIndex]) {
        handleSelect(cuentasFiltradas[selectedIndex]);
      }
    }
  };

  const scrollActiveIntoView = (idx: number) => {
    if (!listRef.current) return;
    const items = listRef.current.children;
    if (items[idx]) {
      (items[idx] as HTMLElement).scrollIntoView({ block: 'nearest' });
    }
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Catálogo de cuentas PCGE"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-[#FFFFFF] rounded-xl border border-black/[0.08] shadow-2xl w-full max-w-3xl flex flex-col max-h-[calc(100dvh-2rem)] overflow-hidden font-sans text-[12px] select-none"
        onKeyDown={handleKeyDown}
      >
        {/* Barra de Título limpia y siempre visible */}
        <div className="shrink-0 bg-white/95 backdrop-blur-md text-[#1D1D1F] border-b border-black/[0.08] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
            <span className="font-medium text-[13px] truncate">
              Catálogo de Cuentas — Plan Contable General Empresarial (PCGE)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar catálogo PCGE"
            className="p-1.5 rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] transition-colors cursor-pointer shrink-0"
            title="Cerrar [Esc]"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Input de Búsqueda Rápida */}
        <div className="shrink-0 px-4 py-2.5 bg-[#FFFFFF] border-b border-black/[0.08] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
          <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Escriba código o nombre de la cuenta para filtrar... (ej: 1212, facturas, compras)"
            className="flex-1 h-8 bg-[#FFFFFF] border border-black/[0.10] focus:border-[#1D1D1F] px-2.5 text-[#1D1D1F] focus:outline-none font-mono text-[12px] rounded-md"
          />
          <span className="text-[11px] text-[#6E6E73] tabular-nums shrink-0">
            {cuentasFiltradas.length} cuentas
          </span>
        </div>

        {/* Aviso de Validación / Restricción */}
        {errorValidacion && (
          <div className="shrink-0 bg-red-500/[0.08] border-b border-black/[0.06] text-red-900 px-4 py-2 flex items-center gap-2 text-[12px]">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" strokeWidth={1.6} />
            <span className="font-medium">{errorValidacion}</span>
          </div>
        )}

        {/* Cabecera Tabular de Cuentas */}
        <div className="shrink-0 bg-[#FFFFFF] border-b border-black/[0.08] grid grid-cols-12 px-4 py-2 font-medium text-[11px] text-[#6E6E73] uppercase tracking-wider">
          <div className="col-span-2">Código</div>
          <div className="col-span-6">Denominación PCGE</div>
          <div className="col-span-2 text-center">Nivel / Estado</div>
          <div className="col-span-2 text-right">Requisitos</div>
        </div>

        {/* Lista Scrolleable adaptable al alto de la pantalla */}
        <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-black/[0.06] bg-[#FFFFFF]">
          {cuentasFiltradas.length === 0 ? (
            <div className="p-8 text-center text-[#6E6E73] text-[12px]">
              No se encontraron cuentas contables que coincidan con &quot;{searchTerm}&quot;
            </div>
          ) : (
            cuentasFiltradas.map((c, idx) => {
              const isSelected = idx === selectedIndex;
              const esImputable = c.permiteMovimiento;
              return (
                <div
                  key={c.codigo}
                  onClick={() => handleSelect(c)}
                  className={`grid grid-cols-12 px-4 py-2 items-center cursor-pointer text-[12px] transition-colors ${
                    isSelected
                      ? 'bg-black/[0.06] text-[#1D1D1F] font-medium'
                      : esImputable
                      ? 'hover:bg-black/[0.025] text-[#1D1D1F]'
                      : 'bg-[#FFFFFF] text-[#6E6E73] italic'
                  }`}
                >
                  <div className="col-span-2 font-mono font-medium tracking-wider">
                    {c.codigo}
                  </div>
                  <div className="col-span-6 truncate pr-2">
                    {c.denominacion}
                  </div>
                  <div className="col-span-2 text-center text-[10.5px]">
                    {esImputable ? (
                      <span className="px-2 py-0.5 rounded bg-black/[0.05] text-[#1D1D1F] font-medium">
                        Imputable
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-black/[0.025] text-[#6E6E73]">
                        Mayor (N{c.nivel})
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 text-right text-[11px] text-[#6E6E73] truncate">
                    {c.requiereAnexo && <span className="mr-1.5">Anexo</span>}
                    {c.requiereDocumento && <span className="mr-1.5">Doc</span>}
                    {c.requiereCentroCosto && <span>C.Costo</span>}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pie con Teclas Rápidas */}
        <div className="shrink-0 bg-[#FBFBFD] border-t border-black/[0.08] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
          <div className="flex items-center gap-3 font-mono">
            <span>[▲/▼] Navegar</span>
            <span>[Enter] Seleccionar</span>
            <span>[Esc] Cerrar</span>
          </div>
          <div>
            <span className="text-[#6E6E73]">
              Solo cuentas imputables pueden registrar movimientos
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
