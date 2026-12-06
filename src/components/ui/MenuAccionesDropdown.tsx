import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, MoreHorizontal } from 'lucide-react';

export interface ItemMenuAccion {
  id: string;
  label: string;
  icono?: React.ComponentType<any>;
  onClick: () => void;
  disabled?: boolean;
  destructor?: boolean;
  separadorAntes?: boolean;
  title?: string;
}

export interface MenuAccionesDropdownProps {
  label?: string;
  ariaLabel?: string;
  icono?: React.ComponentType<any>;
  items: ItemMenuAccion[];
  alineacion?: 'left' | 'right';
  soloIcono?: boolean;
  disabled?: boolean;
  className?: string;
}

export const MenuAccionesDropdown: React.FC<MenuAccionesDropdownProps> = ({
  label = 'Más acciones',
  ariaLabel,
  icono: Icono = MoreHorizontal,
  items,
  alineacion = 'right',
  soloIcono = false,
  disabled = false,
  className = '',
}) => {
  const [abierto, setAbierto] = useState(false);
  const contRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const onMouseDown = (e: MouseEvent) => {
      if (contRef.current && !contRef.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [abierto]);

  if (!items || items.length === 0) return null;

  return (
    <div ref={contRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={ariaLabel || label}
        title={ariaLabel || label}
        onClick={() => setAbierto((prev) => !prev)}
        className={`py-2 text-[12px] inline-flex items-center gap-1.5 rounded-md border border-black/[0.10] bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] font-normal transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          soloIcono ? 'px-2.5' : 'px-3'
        }`}
      >
        <Icono className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
        {!soloIcono && <span>{label}</span>}
        {!soloIcono && <ChevronDown className="w-3 h-3 text-[#6E6E73]" strokeWidth={1.6} />}
      </button>

      {abierto && (
        <div
          role="menu"
          className={`absolute z-50 mt-1.5 min-w-[210px] rounded-lg bg-[#FFFFFF] border border-black/[0.10] shadow-lg py-1 text-[12px] ${
            alineacion === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {items.map((item) => {
            const ItemIcon = item.icono;
            return (
              <React.Fragment key={item.id}>
                {item.separadorAntes && <div className="my-1 border-t border-black/[0.08]" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.title || item.label}
                  onClick={() => {
                    setAbierto(false);
                    item.onClick();
                  }}
                  className={`w-full text-left px-3 py-2 flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    item.destructor
                      ? 'text-red-700 hover:bg-red-500/[0.06]'
                      : 'text-[#1D1D1F] hover:bg-black/[0.04]'
                  }`}
                >
                  {ItemIcon && (
                    <ItemIcon
                      className={`w-3.5 h-3.5 shrink-0 ${item.destructor ? 'text-red-600' : 'text-[#6E6E73]'}`}
                      strokeWidth={1.6}
                    />
                  )}
                  <span className="truncate">{item.label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
