import React, { useState, useEffect, useRef } from 'react';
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3">
      <div 
        className="bg-[#FFFFFF] rounded-none border border-[#111827] w-full max-w-3xl flex flex-col max-h-[85vh] font-mono text-[11px] select-none"
        onKeyDown={handleKeyDown}
      >
        {/* Barra de Título Desktop Clásica */}
        <div className="bg-[#FFFFFF] text-[#111827] border-b border-[#111827] px-3 py-1.5 flex items-center justify-between font-bold text-[12px]">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#111827]" />
            <span>CATÁLOGO DE CUENTAS DEL PLAN CONTABLE GENERAL EMPRESARIAL (PCGE)</span>
          </div>
          <button
            onClick={onClose}
            className="text-[#111827] hover:bg-[#F3F4F6] px-1.5 py-0.5 border border-[#111827] rounded-none cursor-pointer"
            title="Cerrar [Esc]"
          >
            ✕
          </button>
        </div>

        {/* Input de Búsqueda Rápida */}
        <div className="p-2.5 bg-[#FFFFFF] border-b border-[#CBD5E1] flex items-center gap-2">
          <Search className="w-4 h-4 text-[#4B5563] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Escriba código o nombre de la cuenta para filtrar... (ej: 1212, facturas, compras)"
            className="flex-1 h-6 bg-[#FFFFFF] border border-[#CBD5E1] focus:border-[#111827] px-2 text-[#111827] focus:outline-none font-mono text-[11px] rounded-none"
          />
          <span className="text-[10px] text-[#4B5563] font-sans">
            {cuentasFiltradas.length} cuentas
          </span>
        </div>

        {/* Aviso de Validación / Restricción */}
        {errorValidacion && (
          <div className="bg-[#FFFFFF] border-b border-[#B91C1C] text-[#B91C1C] px-3 py-1.5 flex items-center gap-2 text-[11px] font-sans">
            <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
            <span className="font-semibold">{errorValidacion}</span>
          </div>
        )}

        {/* Lista Tabular de Cuentas */}
        <div className="bg-[#FFFFFF] border-b border-[#111827] grid grid-cols-12 px-2 py-1 font-bold text-[10.5px] text-[#111827] uppercase">
          <div className="col-span-2">Código</div>
          <div className="col-span-6">Denominación PCGE</div>
          <div className="col-span-2 text-center">Nivel / Estado</div>
          <div className="col-span-2 text-right">Requisitos</div>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto divide-y divide-[#E5E7EB] bg-[#FFFFFF] min-h-[280px]">
          {cuentasFiltradas.length === 0 ? (
            <div className="p-6 text-center text-[#4B5563] font-sans text-[11px]">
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
                  className={`grid grid-cols-12 px-2 py-1 items-center cursor-pointer text-[11px] ${
                    isSelected
                      ? 'bg-[#F3F4F6] text-[#111827] font-bold'
                      : esImputable
                      ? 'hover:bg-[#F8FAFC] text-[#111827]'
                      : 'bg-[#FFFFFF] text-[#4B5563] italic'
                  }`}
                >
                  <div className="col-span-2 font-bold tracking-wider">
                    {c.codigo}
                  </div>
                  <div className="col-span-6 truncate font-sans text-[11px]">
                    {c.denominacion}
                  </div>
                  <div className="col-span-2 text-center text-[10px]">
                    {esImputable ? (
                      <span className="px-1.5 py-0.2 border border-[#111827] text-[#111827] bg-[#FFFFFF] font-bold rounded-none">
                        IMPUTABLE
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.2 border border-[#CBD5E1] text-[#4B5563] bg-[#FFFFFF] rounded-none">
                        MAYOR (NIVEL {c.nivel})
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 text-right text-[10px] text-[#4B5563] font-sans truncate">
                    {c.requiereAnexo && <span className="mr-1">Anexo</span>}
                    {c.requiereDocumento && <span className="mr-1">Doc</span>}
                    {c.requiereCentroCosto && <span>C.Costo</span>}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Barra de Estado Inferior con Teclas Rápidas */}
        <div className="bg-[#FFFFFF] border-t border-[#111827] px-3 py-1.5 flex items-center justify-between text-[11px] text-[#4B5563]">
          <div className="flex items-center gap-3">
            <span>[▲/▼] Navegar</span>
            <span>[Enter] Seleccionar</span>
            <span>[Esc] Cerrar</span>
          </div>
          <div>
            <span className="font-semibold text-[#111827]">
              * Solo cuentas de último nivel (Imputables) pueden registrar movimientos
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
