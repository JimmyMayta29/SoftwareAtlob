import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { tesoreriaPlanillaApi } from '../../api/tesoreriaPlanillaApi';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { AvisoBanner } from '../ui/AvisoBanner';

export const FlujoCajaProyectadoView: React.FC = () => {
  const { empresaId } = useEmpresaPeriodo();
  const [moneda, setMoneda] = useState<'PEN'|'USD'>('PEN');
  const consulta = useQuery({ queryKey: ['flujoCajaProyectado', empresaId, moneda],
    queryFn: () => tesoreriaPlanillaApi.obtenerProyeccionCaja(empresaId!, moneda), enabled: !!empresaId });
  const datos = consulta.data;
  const simbolo = moneda === 'PEN' ? 'S/' : 'US$';
  const fecha = (s: string) => s.slice(8,10) + '/' + s.slice(5,7);
  const filas = [
    { id: 'saldoInicial', concepto: 'Saldo disponible', total: true },
    { id: 'cobros', concepto: 'Cobros por vencimiento' },
    { id: 'pagos', concepto: 'Pagos por vencimiento' },
    { id: 'saldoFinal', concepto: 'Saldo proyectado', total: true }
  ] as const;
  return <div className="flex flex-col h-full bg-white">
    <BarraHerramientasLocal titulo="Flujo de caja proyectado" onRefrescar={() => { void consulta.refetch(); }}
      derecha={<label className="flex items-center gap-2 text-[12px]">Moneda
        <SelectorEmergente className="h-8 px-2 border border-black/10 rounded-md" value={moneda} onChange={e => setMoneda(e.target.value as 'PEN'|'USD')}>
          <option value="PEN">Soles</option><option value="USD">Dólares</option>
        </SelectorEmergente></label>} />
    <div className="px-3 pb-3 space-y-3 overflow-auto">
      {datos && <p className="text-[12px] text-[#6E6E73]">Desde {datos.fecha.split('-').reverse().join('/')} · {simbolo} · 4 semanas</p>}
      <TablaDensa datos={datos ? [...filas] : []} rowKey={r => r.id} cargando={consulta.isLoading}
        mensajeError={consulta.error?.message} columnas={[
          { key: 'concepto', header: 'Concepto', render: r => <span className={'total' in r ? 'font-semibold' : ''}>{r.concepto}</span> },
          ...(datos?.semanas || []).map((semana, i) => ({ key: String(i), header: `${fecha(semana.desde)} – ${fecha(semana.hasta)}`,
            align: 'right' as const, numeric: true, render: (r: typeof filas[number]) => {
              const valor = semana[r.id];
              return <span className={r.id === 'saldoFinal' ? `font-semibold ${valor < 0 ? 'text-red-700' : ''}` : ''}>
                {Number(r.id === 'pagos' && valor > 0 ? -valor : valor).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>;
            } }))
        ]} />
      {datos && <p className="text-[11px] text-[#6E6E73]">Según saldos actuales y vencimientos de cartera; los vencidos se incluyen en la primera semana.</p>}
      {datos && (datos.sinVencimiento.cobrar > 0 || datos.sinVencimiento.pagar > 0) &&
        <AvisoBanner variante="aviso">Sin vencimiento: cobrar {simbolo} {datos.sinVencimiento.cobrar.toFixed(2)} · pagar {simbolo} {datos.sinVencimiento.pagar.toFixed(2)}. No incluidos.</AvisoBanner>}
    </div>
  </div>;
};
