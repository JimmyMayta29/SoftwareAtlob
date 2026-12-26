import React from 'react';
import { especialPorFecha, porcentajeIgv } from '../../data/comprobantesRegistro';

export function TasaIgv({
  fecha,
  valor,
  cambiar,
}: {
  fecha: string;
  valor: number;
  cambiar: (n: number) => void;
}) {
  const especial = especialPorFecha(fecha);
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs" role="group" aria-label="Tasa IGV">
      <span className="text-[#59616e]">Tasa IGV</span>
      {(especial ? [0.18, especial] : [0.18]).map((t) => (
        <label
          key={t}
          className="inline-flex cursor-pointer items-center gap-1.5 py-1 font-medium"
          title={
            t === 0.18
              ? 'Tasa general'
              : 'Solo para MYPE de restaurantes, hoteles y alojamientos turísticos que cumplan los requisitos'
          }
        >
          <input
            type="checkbox"
            checked={valor === t}
            className="size-4 accent-[#006bdc]"
            onChange={() => {
              if (valor !== t) cambiar(t);
            }}
          />
          {porcentajeIgv(t)} {t === 0.18 ? 'general' : 'especial'}
        </label>
      ))}
    </div>
  );
}
