import React, { useEffect, useId, useRef, useState } from 'react';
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
  const botonRef=useRef<HTMLButtonElement>(null);
  const menuRef=useRef<HTMLDivElement>(null);
  const abrirAlFinal=useRef(false);
  const menuId=useId();

  useEffect(() => {
    if (!abierto) return;
    const habilitados=menuRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)');
    if(habilitados?.length)habilitados[abrirAlFinal.current?habilitados.length-1:0].focus();
    const onMouseDown = (e: MouseEvent) => {
      if (contRef.current && !contRef.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setAbierto(false);
        botonRef.current?.focus();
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
    <div ref={contRef} className={`relative inline-block ${className}`} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setAbierto(false);}}>
      <button
        ref={botonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto?menuId:undefined}
        aria-label={ariaLabel || label}
        title={ariaLabel || label}
        onClick={() => {abrirAlFinal.current=false;setAbierto((prev) => !prev);}}
        onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault();abrirAlFinal.current=e.key==='ArrowUp';
          if(abierto){const opciones=menuRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)');if(opciones?.length)opciones[abrirAlFinal.current?opciones.length-1:0].focus();}
          else setAbierto(true);
        }}}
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
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={ariaLabel||label}
          onKeyDown={e=>{
            if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
            e.preventDefault();
            const botones=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'));
            if(!botones.length)return;
            const actual=botones.indexOf(document.activeElement as HTMLButtonElement);
            const siguiente=e.key==='Home'?0:e.key==='End'?botones.length-1:e.key==='ArrowDown'?(actual+1)%botones.length:(actual-1+botones.length)%botones.length;
            botones[siguiente].focus();
          }}
          className={`absolute z-50 mt-1.5 w-max min-w-[210px] max-w-[calc(100vw-32px)] max-h-[min(70vh,480px)] overflow-y-auto rounded-lg bg-[#FFFFFF] border border-black/[0.10] shadow-lg py-1 text-[12px] ${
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
                    botonRef.current?.focus();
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
