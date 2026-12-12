import React,{useId} from 'react';
interface Props {moneda:'PEN'|'USD';tipoCambio:number;onMoneda:(valor:'PEN'|'USD')=>void;onTipoCambio:(valor:number)=>void}
export function MonedaTipoCambio({moneda,tipoCambio,onMoneda,onTipoCambio}:Props) {
 const id=useId();
 const campo='w-full min-w-0 h-8 px-2.5 text-[12px] font-medium border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none';
 return <div className="grid min-w-0 grid-cols-[minmax(110px,0.9fr)_minmax(90px,1fr)] gap-2">
  <div className="min-w-0"><label htmlFor={`${id}-moneda`} className="block text-[11px] font-medium text-[#6E6E73] mb-1">Moneda</label><select id={`${id}-moneda`} value={moneda} onChange={e=>onMoneda(e.target.value as 'PEN'|'USD')} className={campo}><option value="PEN">PEN (S/)</option><option value="USD">USD ($)</option></select></div>
  <div className="min-w-0"><label htmlFor={`${id}-tc`} className="block text-[11px] font-medium text-[#6E6E73] mb-1">Tipo de cambio</label><input id={`${id}-tc`} type="number" step="0.001" value={tipoCambio} onChange={e=>onTipoCambio(parseFloat(e.target.value)||1.0)} placeholder="1.000" className={`${campo} font-mono tabular-nums text-right`} title="Tipo de cambio aplicable"/></div>
 </div>;
}
