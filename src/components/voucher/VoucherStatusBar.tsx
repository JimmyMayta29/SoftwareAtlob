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
  empresaRuc,
  empresaRazonSocial,
  periodo,
  usuarioNombre,
  usuarioRol,
  tipoCambioVenta,
  mensajeEstado,
  primerErrorValidacion,
}) => {
  return (
    <div className="bg-[#FFFFFF] text-[#1D1D1F] px-4 py-2 text-[10.5px] font-mono flex flex-wrap items-center justify-between border-t border-black/[0.08] select-none gap-2">
      {/* Sección Izquierda: Empresa, Periodo y Usuario */}
      <div className="flex items-center gap-2.5">
        <span className="text-[#1D1D1F] font-medium">
          {empresaRuc} — {empresaRazonSocial.slice(0, 32)}
        </span>
        <span className="text-black/[0.15]">|</span>
        <span className="text-[#1D1D1F] font-medium">
          PERIODO: {periodo}
        </span>
        <span className="text-black/[0.15]">|</span>
        <span className="text-[#6E6E73]">
          USER: <strong className="font-medium text-[#1D1D1F]">{usuarioNombre}</strong> ({usuarioRol})
        </span>
        <span className="text-black/[0.15]">|</span>
        <span className="text-[#6E6E73]">
          TC SBS: <strong className="font-medium text-[#1D1D1F] tabular-nums">{tipoCambioVenta.toFixed(3)}</strong>
        </span>
      </div>

      {/* Sección Central: Mensaje de error o estado en tiempo real */}
      <div className="flex-1 px-3 text-center truncate font-sans text-[11px]">
        {primerErrorValidacion ? (
          <span className="text-red-700 font-medium flex items-center justify-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-red-700 shrink-0 inline" strokeWidth={1.6} />
            {primerErrorValidacion}
          </span>
        ) : mensajeEstado ? (
          <span className="text-emerald-800 font-medium flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 inline" strokeWidth={1.6} />
            {mensajeEstado}
          </span>
        ) : (
          <span className="text-[#6E6E73]">
            Listo para captura contable. Enter o Tab avanza celdas; F2 abre catálogo PCGE.
          </span>
        )}
      </div>

      {/* Sección Derecha: Atajos de Función Visibles */}
      <div className="flex items-center gap-1.5 text-[#1D1D1F]">
        <span className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 text-[#1D1D1F] font-medium rounded">[F2] Catálogo</span>
        <span className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 text-[#1D1D1F] font-medium rounded">[F8] Contabilizar</span>
        <span className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 text-[#1D1D1F] font-medium rounded">[F10] Nuevo</span>
        <span className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 text-[#1D1D1F] font-medium rounded">[Ctrl+S] Guardar</span>
        <span className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 text-[#6E6E73] rounded">[Esc] Salir</span>
      </div>
    </div>
  );
};

