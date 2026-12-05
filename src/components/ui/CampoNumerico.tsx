import React from 'react';
import Decimal from 'decimal.js';

export interface CampoNumericoProps {
  label?: string;
  valor?: number | string;
  value?: number | string;
  onChange: ((nuevoValor: any, decimalStr?: string) => void);
  decimales?: number;
  monedaPrefijo?: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  className?: string;
}

export const CampoNumerico: React.FC<CampoNumericoProps> = ({
  label,
  valor,
  value,
  onChange,
  decimales = 2,
  monedaPrefijo = 'S/',
  min,
  max,
  disabled = false,
  className = '',
}) => {
  const esModoString = value !== undefined && valor === undefined;
  const valorActual = valor !== undefined ? valor : value ?? '';

  const emitirCambio = (num: number, str: string) => {
    if (esModoString) {
      onChange(str, str);
    } else {
      onChange(num, str);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    try {
      const limpio = e.target.value.replace(/[^0-9.-]/g, '') || '0';
      let d = new Decimal(limpio);
      if (min !== undefined && d.lessThan(min)) d = new Decimal(min);
      if (max !== undefined && d.greaterThan(max)) d = new Decimal(max);
      const redondeado = d.toDecimalPlaces(decimales, Decimal.ROUND_HALF_UP);
      emitirCambio(redondeado.toNumber(), redondeado.toFixed(decimales));
    } catch {
      emitirCambio(0, new Decimal(0).toFixed(decimales));
    }
  };

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && <label className="text-[11.5px] font-normal text-[#6E6E73]">{label}</label>}
      <div className="relative flex items-center rounded-md border border-black/[0.10] focus-within:border-black/25 bg-[#FFFFFF] overflow-hidden transition-colors">
        {monedaPrefijo && (
          <span className="px-2.5 py-2 bg-black/[0.025] border-r border-black/[0.06] text-[11.5px] text-[#6E6E73] select-none">
            {monedaPrefijo}
          </span>
        )}
        <input
          type="number"
          step={decimales === 3 ? '0.001' : '0.01'}
          min={min}
          max={max}
          disabled={disabled}
          value={valorActual}
          onChange={(e) => {
            const raw = e.target.value;
            const parsed = Number(raw);
            if (!Number.isNaN(parsed)) {
              emitirCambio(parsed, raw);
            } else if (esModoString) {
              onChange(raw, raw);
            }
          }}
          onBlur={handleBlur}
          className="w-full py-2 px-2.5 bg-transparent border-0 focus:outline-none text-right tabular-nums text-[12px] text-[#1D1D1F] disabled:opacity-50"
        />
      </div>
    </div>
  );
};
