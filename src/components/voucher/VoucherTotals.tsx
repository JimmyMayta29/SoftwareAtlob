import React from 'react';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';

interface VoucherTotalsProps {
  totalDebePen: number;
  totalHaberPen: number;
  diferenciaPen: number;
  totalDebeUsd: number;
  totalHaberUsd: number;
  diferenciaUsd: number;
  moneda: 'PEN' | 'USD';
  estaCuadrado: boolean;
  cantidadLineas: number;
}

export const VoucherTotals: React.FC<VoucherTotalsProps> = ({
  totalDebePen,
  totalHaberPen,
  diferenciaPen,
  totalDebeUsd,
  totalHaberUsd,
  diferenciaUsd,
  estaCuadrado,
  cantidadLineas,
}) => {
  return (
    <div className="bg-[#FFFFFF] border-t border-black/[0.08] px-4 py-2.5 flex flex-wrap items-center justify-between font-mono text-xs select-none gap-3">
      {/* Indicador de Cuadre de Partida Doble */}
      <div className="flex items-center gap-2.5">
        {cantidadLineas === 0 || (totalDebePen === 0 && totalHaberPen === 0) ? (
          <div className="flex items-center gap-1.5 bg-black/[0.03] text-[#6E6E73] px-2.5 py-1 font-medium text-[11.5px] rounded-md font-sans">
            <Info className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>PENDIENTE DE IMPORTES (INGRESE DEBE Y HABER)</span>
          </div>
        ) : estaCuadrado ? (
          <div className="flex items-center gap-1.5 bg-emerald-500/[0.08] text-emerald-950 px-2.5 py-1 font-medium text-[11.5px] rounded-md font-sans">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" strokeWidth={1.6} />
            <span>PARTIDA DOBLE EXACTA (DIF: S/ 0.00)</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 bg-red-500/[0.08] text-red-900 px-2.5 py-1 font-medium text-[11.5px] rounded-md font-sans">
            <AlertTriangle className="w-3.5 h-3.5 text-red-700" strokeWidth={1.6} />
            <span>DESCUADRE DE ASIENTO: S/ {Math.abs(diferenciaPen).toFixed(2)}</span>
          </div>
        )}
        <span className="text-[#6E6E73] font-sans text-[11.5px]">
          ({cantidadLineas} líneas)
        </span>
      </div>

      {/* Totales Numéricos PEN y USD */}
      <div className="flex items-center gap-5">
        {/* Soles */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-[#6E6E73] font-sans font-medium uppercase">Soles (S/):</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#6E6E73] font-sans">Debe:</span>
            <span className="font-semibold text-[#1D1D1F] bg-[#FFFFFF] px-2 py-0.5 border-t border-black/[0.16] border-b-[3px] border-double border-b-black/[0.22] min-w-[74px] text-right tabular-nums">
              {totalDebePen.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#6E6E73] font-sans">Haber:</span>
            <span className="font-semibold text-[#1D1D1F] bg-[#FFFFFF] px-2 py-0.5 border-t border-black/[0.16] border-b-[3px] border-double border-b-black/[0.22] min-w-[74px] text-right tabular-nums">
              {totalHaberPen.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#6E6E73] font-sans">Dif:</span>
            <span
              className={`font-semibold bg-[#FFFFFF] px-2 py-0.5 border-t border-b-[3px] border-double min-w-[64px] text-right tabular-nums ${
                estaCuadrado
                  ? 'border-t-black/[0.16] border-b-black/[0.22] text-[#1D1D1F]'
                  : 'border-t-red-400 border-b-red-600 text-red-700'
              }`}
            >
              {diferenciaPen.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Dólares */}
        <div className="hidden lg:flex items-center gap-3 border-l border-black/[0.08] pl-4">
          <span className="text-[11px] text-[#6E6E73] font-sans font-medium uppercase">USD ($):</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#6E6E73] font-sans">Debe:</span>
            <span className="font-semibold text-[#1D1D1F] bg-[#FFFFFF] px-1.5 py-0.5 border-t border-black/[0.16] border-b-[3px] border-double border-b-black/[0.22] min-w-[64px] text-right tabular-nums">
              {totalDebeUsd.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#6E6E73] font-sans">Haber:</span>
            <span className="font-semibold text-[#1D1D1F] bg-[#FFFFFF] px-1.5 py-0.5 border-t border-black/[0.16] border-b-[3px] border-double border-b-black/[0.22] min-w-[64px] text-right tabular-nums">
              {totalHaberUsd.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#6E6E73] font-sans">Dif:</span>
            <span
              className={`font-semibold bg-[#FFFFFF] px-1.5 py-0.5 border-t border-b-[3px] border-double min-w-[54px] text-right tabular-nums ${
                Math.abs(diferenciaUsd) < 0.01
                  ? 'border-t-black/[0.16] border-b-black/[0.22] text-[#1D1D1F]'
                  : 'border-t-red-400 border-b-red-600 text-red-700'
              }`}
            >
              {diferenciaUsd.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

