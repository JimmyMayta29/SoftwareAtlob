import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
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

  const enfocarOpcion=(alFinal=false)=>{
    const habilitados=menuRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)');
    if(habilitados?.length)habilitados[alFinal?habilitados.length-1:0].focus();
    else menuRef.current?.focus();
  };
  const abrirMenu=(alFinal=false)=>{
    abrirAlFinal.current=alFinal;
    if(abierto)enfocarOpcion(alFinal);
    else setAbierto(true);
  };
  const cerrarConFoco=()=>{
    setAbierto(false);
    botonRef.current?.focus({preventScroll:true});
  };

  useLayoutEffect(()=>{
    if(abierto)enfocarOpcion(abrirAlFinal.current);
  },[abierto]);

  useEffect(() => {
    if (!abierto) return;
    const onMouseDown = (e: MouseEvent) => {
      if (contRef.current && !contRef.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [abierto]);

  if (!items || items.length === 0) return null;

  return (
    <div ref={contRef} className={`relative inline-block ${className}`}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setAbierto(false);}}
      onKeyDown={e=>{if(abierto&&e.key==='Escape'){e.preventDefault();e.stopPropagation();cerrarConFoco();}}}>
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
          e.preventDefault();e.stopPropagation();abrirMenu(e.key==='ArrowUp');
        }}}
        className={`py-2 text-[12px] inline-flex items-center gap-1.5 rounded-md border border-black/[0.10] bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] font-normal transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2457D6] disabled:opacity-40 disabled:cursor-not-allowed ${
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
          tabIndex={-1}
          aria-label={ariaLabel||label}
          onKeyDown={e=>{
            if(e.key==='Tab'){
              e.stopPropagation();
              // El avance nativo parte del botón; Shift+Tab vuelve a él sin saltarlo.
              if(e.shiftKey)e.preventDefault();
              cerrarConFoco();return;
            }
            if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
            e.preventDefault();e.stopPropagation();
            const botones=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'));
            if(!botones.length)return;
            const actual=botones.indexOf(document.activeElement as HTMLButtonElement);
            const siguiente=e.key==='Home'?0:e.key==='End'?botones.length-1:e.key==='ArrowDown'?(actual+1)%botones.length:(actual-1+botones.length)%botones.length;
            botones[siguiente].focus();
          }}
          className="fixed z-[10000] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(380px,92vw)] max-h-[75dvh] overflow-y-auto rounded-xl bg-white border border-black/10 shadow-[0_0_0_100vmax_#10182860] p-2 text-[13px]"
        >
          <div className="font-semibold px-3 py-2 border-b border-black/10">{ariaLabel||label}</div>
          {items.map((item) => {
            const ItemIcon = item.icono;
            return (
              <React.Fragment key={item.id}>
                {item.separadorAntes && <div className="my-1 border-t border-black/[0.08]" />}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={item.disabled}
                  title={item.title || item.label}
                  onClick={() => {
                    cerrarConFoco();
                    item.onClick();
                  }}
                  className={`w-full text-left px-3 py-2 flex items-center gap-2 transition-colors cursor-pointer focus:bg-[#EAF0FF] focus:outline-2 focus:outline-offset-[-2px] focus:outline-[#2457D6] disabled:opacity-40 disabled:cursor-not-allowed ${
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
