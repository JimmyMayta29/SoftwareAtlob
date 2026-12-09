import React from 'react';
import { Calendar, Lock, Unlock } from 'lucide-react';

export interface SelectorPeriodoProps {
  periodo: string;
  onChangePeriodo?: (nuevoPeriodo: string) => void;
  onChange?: (nuevoPeriodo: string) => void;
  cerrado?: boolean;
  mostrarEstado?: boolean;
  empresaRuc?: string;
  empresaRazonSocial?: string;
}

const MESES_NOMBRES: Record<string, string> = {
  '01': 'ENERO',
  '02': 'FEBRERO',
  '03': 'MARZO',
  '04': 'ABRIL',
  '05': 'MAYO',
  '06': 'JUNIO',
  '07': 'JULIO',
  '08': 'AGOSTO',
  '09': 'SETIEMBRE',
  '10': 'OCTUBRE',
  '11': 'NOVIEMBRE',
  '12': 'DICIEMBRE',
};

export function formatearPeriodoTexto(periodo: string): string {
  const [anio, mes] = (periodo || '2026-09').split('-');
  return `${MESES_NOMBRES[mes] || 'MES'} ${anio}`;
}

export const SelectorPeriodo: React.FC<SelectorPeriodoProps> = ({
  periodo,
  onChangePeriodo,
  onChange,
  cerrado = false,
  mostrarEstado = true,
  empresaRuc,
  empresaRazonSocial,
}) => {
  const handleCambio = onChangePeriodo || onChange;

  return (
    <div className="inline-flex items-center gap-2.5 px-3 py-1.5 bg-[#FFFFFF] border border-black/[0.08] text-[12px] text-[#1D1D1F] rounded-md">
      {empresaRuc && (
        <span className="tabular-nums font-medium text-[#1D1D1F]">RUC {empresaRuc}</span>
      )}
      {empresaRazonSocial && (
        <span className="truncate max-w-[200px] text-[#6E6E73]">{empresaRazonSocial}</span>
      )}
      <div className="flex items-center gap-1.5">
        <Calendar className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
        {handleCambio ? (
          <input
            type="month"
            aria-label="Período contable"
            value={periodo}
            onChange={(e) => handleCambio(e.target.value)}
            className="bg-transparent border-0 px-1 py-0.5 text-[12px] tabular-nums text-[#1D1D1F] focus:outline-none focus:ring-1 focus:ring-black/15 rounded"
          />
        ) : (
          <span className="font-medium">{formatearPeriodoTexto(periodo)}</span>
        )}
      </div>
      {mostrarEstado && <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium rounded-full ${
          cerrado
            ? 'bg-red-500/[0.08] text-red-700'
            : 'bg-emerald-500/[0.08] text-emerald-800'
        }`}
      >
        {cerrado ? <Lock className="w-2.5 h-2.5" strokeWidth={1.6} /> : <Unlock className="w-2.5 h-2.5" strokeWidth={1.6} />}
        {cerrado ? 'Cerrado' : 'Abierto'}
      </span>}
    </div>
  );
};
