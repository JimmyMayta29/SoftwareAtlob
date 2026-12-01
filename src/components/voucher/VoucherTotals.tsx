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
    <div className="bg-[#FFFFFF] border-t border-b border-[#111827] px-3 py-1.5 flex flex-wrap items-center justify-between font-mono text-xs select-none rounded-none">
      {/* Indicador de Cuadre de Partida Doble */}
      <div className="flex items-center gap-2">
        {cantidadLineas === 0 || (totalDebePen === 0 && totalHaberPen === 0) ? (
          <div className="flex items-center gap-1.5 bg-[#FFFFFF] border border-[#111827] text-[#4B5563] px-2 py-0.5 font-bold text-[11px] rounded-none">
            <Info className="w-3.5 h-3.5 text-[#4B5563]" />
            <span>PENDIENTE DE IMPORTES (INGRESE DEBE Y HABER)</span>
          </div>
        ) : estaCuadrado ? (
          <div className="flex items-center gap-1.5 bg-[#FFFFFF] border border-[#111827] text-[#111827] px-2 py-0.5 font-bold text-[11px] rounded-none">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#111827]" />
            <span>PARTIDA DOBLE EXACTA (DIF: S/ 0.00)</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] px-2 py-0.5 font-bold text-[11px] rounded-none">
            <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C]" />
            <span>DESCUADRE DE ASIENTO: S/ {Math.abs(diferenciaPen).toFixed(2)}</span>
          </div>
        )}
        <span className="text-[#4B5563] font-sans text-[11px]">
          ({cantidadLineas} líneas)
        </span>
      </div>

      {/* Totales Numéricos PEN y USD */}
      <div className="flex items-center gap-5">
        {/* Soles */}
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-[#4B5563] font-sans font-bold uppercase">Soles (S/):</span>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#4B5563]">Debe:</span>
            <span className="font-bold text-[#111827] bg-[#FFFFFF] px-1.5 py-0.5 border-t border-[#111827] border-b-[3px] border-double border-b-[#111827] min-w-[70px] text-right tabular-nums rounded-none">
              {totalDebePen.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#4B5563]">Haber:</span>
            <span className="font-bold text-[#111827] bg-[#FFFFFF] px-1.5 py-0.5 border-t border-[#111827] border-b-[3px] border-double border-b-[#111827] min-w-[70px] text-right tabular-nums rounded-none">
              {totalHaberPen.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#4B5563]">Dif:</span>
            <span
              className={`font-bold bg-[#FFFFFF] px-1.5 py-0.5 border-t border-b-[3px] border-double min-w-[60px] text-right tabular-nums rounded-none ${
                estaCuadrado
                  ? 'border-[#111827] text-[#111827]'
                  : 'border-[#B91C1C] text-[#B91C1C]'
              }`}
            >
              {diferenciaPen.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Dólares */}
        <div className="hidden lg:flex items-center gap-3 border-l border-[#CBD5E1] pl-4">
          <span className="text-[10px] text-[#4B5563] font-sans font-bold uppercase">USD ($):</span>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#4B5563]">Debe:</span>
            <span className="font-bold text-[#111827] bg-[#FFFFFF] px-1 py-0.5 border-t border-[#111827] border-b-[3px] border-double border-b-[#111827] min-w-[60px] text-right tabular-nums rounded-none">
              {totalDebeUsd.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#4B5563]">Haber:</span>
            <span className="font-bold text-[#111827] bg-[#FFFFFF] px-1 py-0.5 border-t border-[#111827] border-b-[3px] border-double border-b-[#111827] min-w-[60px] text-right tabular-nums rounded-none">
              {totalHaberUsd.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#4B5563]">Dif:</span>
            <span
              className={`font-bold bg-[#FFFFFF] px-1 py-0.5 border-t border-b-[3px] border-double min-w-[50px] text-right tabular-nums rounded-none ${
                Math.abs(diferenciaUsd) < 0.01
                  ? 'border-[#111827] text-[#111827]'
                  : 'border-[#B91C1C] text-[#B91C1C]'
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

