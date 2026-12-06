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

/**
 * Muestra únicamente validaciones activas o mensajes de confirmación del asiento,
 * evitando barras fijas de atajos de teclado al pie de la pantalla.
 */
export const VoucherStatusBar: React.FC<VoucherStatusBarProps> = ({
  mensajeEstado,
  primerErrorValidacion,
}) => {
  if (!primerErrorValidacion && !mensajeEstado) {
    return null;
  }

  return (
    <div className="bg-[#FFFFFF] text-[#1D1D1F] px-4 py-2 text-[11.5px] flex items-center border-t border-black/[0.06] select-none">
      {primerErrorValidacion ? (
        <span className="text-red-700 font-medium inline-flex items-center gap-1.5 truncate">
          <AlertCircle className="w-3.5 h-3.5 text-red-700 shrink-0" strokeWidth={1.6} />
          <span className="truncate">{primerErrorValidacion}</span>
        </span>
      ) : (
        <span className="text-emerald-800 font-medium inline-flex items-center gap-1.5 truncate">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" strokeWidth={1.6} />
          <span className="truncate">{mensajeEstado}</span>
        </span>
      )}
    </div>
  );
};
