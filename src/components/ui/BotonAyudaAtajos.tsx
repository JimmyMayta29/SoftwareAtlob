import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Keyboard, X } from 'lucide-react';

export interface AtajoAyudaItem {
  tecla: string;
  descripcion: string;
}

export interface BotonAyudaAtajosProps {
  titulo?: string;
  atajos: AtajoAyudaItem[];
  alineacion?: 'left' | 'right';
  className?: string;
}

/**
 * Botón discreto de ayuda (cerrado por defecto) para consultar atajos de teclado
 * bajo demanda sin mostrar barras de atajos fijas en pantalla.
 */
export const BotonAyudaAtajos: React.FC<BotonAyudaAtajosProps> = ({
  titulo = 'Atajos de teclado',
  atajos,
  alineacion = 'right',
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
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [abierto]);

  if (!atajos || atajos.length === 0) return null;

  return (
    <div ref={contRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={titulo}
        aria-expanded={abierto}
        title={titulo}
        onClick={() => setAbierto((prev) => !prev)}
        className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-black/[0.10] bg-transparent hover:bg-black/[0.04] text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.6} />
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-label={titulo}
          className={`absolute z-50 mt-1.5 w-72 rounded-lg bg-[#FFFFFF] border border-black/[0.10] shadow-lg p-3 text-[12px] ${
            alineacion === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-black/[0.08]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F]">
              <Keyboard className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
              {titulo}
            </span>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar ayuda"
              className="p-0.5 rounded text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </div>

          <ul className="space-y-1.5">
            {atajos.map((a) => (
              <li key={`${a.tecla}-${a.descripcion}`} className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[#6E6E73]">{a.descripcion}</span>
                <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded border border-black/[0.10] bg-black/[0.03] text-[#1D1D1F] shrink-0">
                  {a.tecla}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
