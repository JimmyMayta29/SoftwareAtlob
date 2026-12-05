import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

interface VoucherStatusBarProps {
  empresaRuc: string;
  empresaRazonSocial: string;
  periodo: string;
  usuarioNombre: string;
  usuarioRol: string;
  tipoCambioVenta: number;
  mensajeEstado?: string;
  primerErrorValidacion?: string | null;
  teclaFoco?: string;
}

export const VoucherStatusBar: React.FC<VoucherStatusBarProps> = ({
  tipoCambioVenta,
  mensajeEstado,
  primerErrorValidacion,
}) => {
  return (
    <div className="bg-[#FFFFFF] text-[#1D1D1F] px-4 py-2 text-[11px] flex flex-wrap items-center justify-between border-t border-black/[0.06] select-none gap-2">
      {/* Estado o validación en tiempo real */}
      <div className="flex-1 min-w-0 truncate font-sans text-[11.5px]">
        {primerErrorValidacion ? (
          <span className="text-red-700 font-medium inline-flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-red-700 shrink-0" strokeWidth={1.6} />
            <span className="truncate">{primerErrorValidacion}</span>
          </span>
        ) : mensajeEstado ? (
          <span className="text-emerald-800 font-medium inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" strokeWidth={1.6} />
            <span className="truncate">{mensajeEstado}</span>
          </span>
        ) : (
          <span className="text-[#6E6E73]">
            Enter o Tab avanza celdas · F2 abre catálogo PCGE · TC SBS {tipoCambioVenta.toFixed(3)}
          </span>
        )}
      </div>

      {/* Atajos de teclado discretos */}
      <div className="flex items-center gap-2 text-[10.5px] font-mono text-[#6E6E73] shrink-0">
        <span>[F2] Catálogo</span>
        <span>[F8] Contabilizar</span>
        <span>[F10] Nuevo</span>
        <span>[Ctrl+S] Guardar</span>
        <span>[Esc] Salir</span>
      </div>
    </div>
  );
};

