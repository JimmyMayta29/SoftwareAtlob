import { SelectorEmergente } from './SelectorEmergente';
import React from 'react';
import { SelectorPeriodo } from './SelectorPeriodo';

export function FiltrosEstadoFinanciero({ periodo, onPeriodo, acumulado, onAcumulado, modo, onModo }: {
  periodo: string; onPeriodo: (periodo: string) => void; acumulado: boolean; onAcumulado: (acumulado: boolean) => void;
  modo?: 'funcion' | 'naturaleza'; onModo?: (modo: 'funcion' | 'naturaleza') => void;
}) {
  const estilo = 'h-8 px-2 border border-black/10 rounded-md bg-white text-[12px]';
  return <div className="flex flex-wrap items-center gap-3 text-[12px]">
    {onModo && <label className="flex items-center gap-2">Presentación
      <SelectorEmergente aria-label="Presentación del estado" value={modo} onChange={e => onModo(e.target.value as 'funcion' | 'naturaleza')} className={estilo}>
        <option value="funcion">Por función</option><option value="naturaleza">Por naturaleza</option>
      </SelectorEmergente>
    </label>}
    <label className="flex items-center gap-2">Alcance
      <SelectorEmergente aria-label="Alcance del estado" value={acumulado ? 'acumulado' : 'mensual'} onChange={e => onAcumulado(e.target.value === 'acumulado')} className={estilo}>
        <option value="acumulado">Acumulado al mes</option><option value="mensual">Solo el mes</option>
      </SelectorEmergente>
    </label>
    <SelectorPeriodo periodo={periodo} onChange={onPeriodo} />
  </div>;
}
