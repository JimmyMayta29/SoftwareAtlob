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
    <div className="bg-[#FFFFFF] text-[#111827] px-2.5 py-1 text-[10px] font-mono flex flex-wrap items-center justify-between border-t border-[#111827] rounded-none select-none gap-2">
      {/* Sección Izquierda: Empresa, Periodo y Usuario */}
      <div className="flex items-center gap-3">
        <span className="text-[#111827] font-bold">
          {empresaRuc} — {empresaRazonSocial.slice(0, 32)}
        </span>
        <span className="text-[#CBD5E1]">|</span>
        <span className="text-[#111827] font-bold">
          PERIODO: {periodo}
        </span>
        <span className="text-[#CBD5E1]">|</span>
        <span className="text-[#4B5563]">
          USER: <strong className="text-[#111827]">{usuarioNombre}</strong> ({usuarioRol})
        </span>
        <span className="text-[#CBD5E1]">|</span>
        <span className="text-[#4B5563]">
          TC SBS: <strong className="text-[#111827]">{tipoCambioVenta.toFixed(3)}</strong>
        </span>
      </div>

      {/* Sección Central: Mensaje de error o estado en tiempo real */}
      <div className="flex-1 px-3 text-center truncate">
        {primerErrorValidacion ? (
          <span className="text-[#B91C1C] font-bold flex items-center justify-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0 inline" />
            {primerErrorValidacion}
          </span>
        ) : mensajeEstado ? (
          <span className="text-[#111827] font-bold flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#111827] shrink-0 inline" />
            {mensajeEstado}
          </span>
        ) : (
          <span className="text-[#4B5563]">
            Listo para captura contable. Enter o Tab avanza celdas; F2 abre catálogo PCGE.
          </span>
        )}
      </div>

      {/* Sección Derecha: Atajos de Función Visibles */}
      <div className="flex items-center gap-2 text-[#111827]">
        <span className="bg-[#FFFFFF] border border-[#111827] px-1 text-[#111827] font-bold rounded-none">[F2] Catálogo</span>
        <span className="bg-[#FFFFFF] border border-[#111827] px-1 text-[#111827] font-bold rounded-none">[F8] Contabilizar</span>
        <span className="bg-[#FFFFFF] border border-[#111827] px-1 text-[#111827] font-bold rounded-none">[F10] Nuevo</span>
        <span className="bg-[#FFFFFF] border border-[#111827] px-1 text-[#111827] font-bold rounded-none">[Ctrl+S] Guardar</span>
        <span className="bg-[#FFFFFF] border border-[#111827] px-1 text-[#4B5563] rounded-none">[Esc] Salir</span>
      </div>
    </div>
  );
};

