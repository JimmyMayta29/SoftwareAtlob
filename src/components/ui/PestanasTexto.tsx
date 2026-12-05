import React from 'react';

export interface ItemPestanaTexto<T extends string = string> {
  id: T;
  label: string;
  contador?: number;
  disabled?: boolean;
}

export interface PestanasTextoProps<T extends string = string> {
  items: Array<ItemPestanaTexto<T>>;
  activa: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  derecha?: React.ReactNode;
  className?: string;
}

export function PestanasTexto<T extends string = string>({
  items,
  activa,
  onChange,
  ariaLabel = 'Secciones del módulo',
  derecha,
  className = '',
}: PestanasTextoProps<T>) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.08] bg-white px-4 ${className}`}
    >
      <nav role="tablist" aria-label={ariaLabel} className="flex items-center gap-6 overflow-x-auto no-scrollbar">
        {items.map((item) => {
          const isActive = item.id === activa;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={item.disabled}
              onClick={() => onChange(item.id)}
              className={`relative py-2.5 text-[12.5px] whitespace-nowrap bg-transparent border-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isActive
                  ? 'text-[#1D1D1F] font-medium'
                  : 'text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
              }`}
            >
              <span>{item.label}</span>
              {item.contador !== undefined && (
                <span className="ml-1.5 text-[11px] text-[#6E6E73] tabular-nums">
                  ({item.contador})
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#1D1D1F] rounded-full"
                />
              )}
            </button>
          );
        })}
      </nav>
      {derecha && <div className="flex items-center gap-2 py-1.5 shrink-0">{derecha}</div>}
    </div>
  );
}
