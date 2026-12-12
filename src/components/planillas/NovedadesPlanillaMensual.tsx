import React from 'react';
import type { TrabajadorApi } from '../../api/tesoreriaPlanillaApi';

const campos:Array<{id:string;titulo:string;tipo?:'dias'|'horas';solo?:'GENERAL'|'CONSTRUCCION';requeridoCon?:string}>=[
  {id:'diasLaborados',titulo:'Días efectivos CC',tipo:'dias',solo:'CONSTRUCCION'},
  {id:'diasDescanso',titulo:'Descansos CC',tipo:'dias',solo:'CONSTRUCCION'},
  {id:'diasFeriados',titulo:'Feriados CC',tipo:'dias',solo:'CONSTRUCCION'},
  {id:'horasExtras25',titulo:'Horas extra 25% / 60%',tipo:'horas'},
  {id:'horasExtras35',titulo:'Horas extra 35% / 100%',tipo:'horas'},
  {id:'diasFaltas',titulo:'Faltas',tipo:'dias'},
  {id:'diasSuspensionPerfecta',titulo:'Licencia sin goce',tipo:'dias',solo:'GENERAL'},
  {id:'minutosTardanza',titulo:'Tardanza (min)',tipo:'horas'},
  {id:'diasVacaciones',titulo:'Vacaciones (días)',tipo:'dias',solo:'GENERAL'},
  {id:'remuneracionVacacional',titulo:'Remun. vacacional S/',solo:'GENERAL',requeridoCon:'diasVacaciones'},
  {id:'diasSubsidioEnfermedad',titulo:'Subsidio incap. (días)',tipo:'dias',solo:'GENERAL'},
  {id:'subsidioEnfermedad',titulo:'Subsidio incap. S/',solo:'GENERAL',requeridoCon:'diasSubsidioEnfermedad'},
  {id:'diasSubsidioMaternidad',titulo:'Subsidio matern. (días)',tipo:'dias',solo:'GENERAL'},
  {id:'subsidioMaternidad',titulo:'Subsidio matern. S/',solo:'GENERAL',requeridoCon:'diasSubsidioMaternidad'},
  {id:'comisiones',titulo:'Comisiones S/',solo:'GENERAL'},
  {id:'comisionesEventuales',titulo:'Comis. eventuales S/',solo:'GENERAL'},
  {id:'montoFeriadosTrabajados',titulo:'Feriado trabajado S/',solo:'GENERAL'},
  {id:'bonificacionesGravadas',titulo:'Bonos adicionales S/'},
  {id:'conceptosNoGravados',titulo:'Otros no gravados S/'},
  {id:'adelantosPrestamos',titulo:'Adelantos / préstamos S/'},
];
export function NovedadesPlanillaMensual({trabajadores,novedades,onCambio,guardando}:{
  trabajadores:TrabajadorApi[]; novedades:Record<string,Record<string,any>>;
  onCambio:(trabajador:string,campo:string,valor:number|boolean|undefined)=>void;guardando:boolean;
}) {
 return <div className="space-y-3 text-[12px]">
  <p className="text-[#53677d]">Registre días e importes reales. Vacaciones y subsidios requieren su importe: el cálculo separa esos días del básico y conserva el concepto correspondiente.</p>
  <div className="overflow-auto max-h-[60vh] border border-[#cfdeec] rounded-lg" tabIndex={0} aria-label="Novedades mensuales con desplazamiento">
   <table className="tabla-captura text-left"><thead><tr><th className="sticky left-0 z-10 min-w-60">Trabajador / Régimen</th>{campos.map(c=><th key={c.id}>{c.titulo}</th>)}<th>Beneficios de construcción</th></tr></thead>
    <tbody>{trabajadores.map(t=>{const nov=novedades[t.id] || {};const construccion=t.regimenLaboral==='CONSTRUCCION';return <tr key={t.id}>
     <th scope="row" className="sticky left-0 bg-white min-w-60 px-3 py-2 border-b border-black/10 text-[11px] font-medium">{t.apellidos}, {t.nombres}<span className="block text-[#64788e] text-[10px] font-normal">{t.numeroDocumento} · {t.regimenLaboral}</span></th>
     {campos.map(c=>{const aplicable=!c.solo || (c.solo==='CONSTRUCCION')===construccion;return <td key={c.id}><input type="number" min={0} max={c.tipo==='dias'?31:undefined} step={c.tipo==='dias'?c.id==='diasDescanso'?'0.01':'1':'0.01'}
       value={nov[c.id] ?? ''} placeholder={!aplicable?'—':c.id==='diasDescanso'?'Auto':c.requeridoCon && nov[c.requeridoCon]>0?'Importe real':'0'} disabled={guardando||!aplicable}
       required={Boolean(c.requeridoCon&&nov[c.requeridoCon]>0)} aria-label={`${c.titulo}: ${t.apellidos}, ${t.nombres}`}
       onChange={e=>onCambio(t.id,c.id,e.target.value===''?undefined:Number(e.target.value))}
       className="w-24 min-w-20 p-1.5 border border-[#ccd9e7] rounded-md text-right font-mono disabled:bg-[#f1f4f7] disabled:text-[#8998a7] focus:outline-2 focus:outline-[#1a6b9f]"/></td>;})}
     <td>{construccion?<label className="flex gap-2 min-w-52 text-[11px]"><input type="checkbox" checked={Boolean(nov.pagarBeneficiosCc)} disabled={guardando} onChange={e=>onCambio(t.id,'pagarBeneficiosCc',e.target.checked)}/>Pagar CTS, utilidades, vacaciones y gratificación proporcional</label>:<span className="text-[#64788e]">No aplica</span>}</td>
    </tr>;})}</tbody>
   </table>
  </div>
  <p className="text-[#64788e] text-[11px]">Construcción civil conserva su jornada, tasas y beneficios propios. Recalcular sustituye los importes calculados y deja las filas pendientes de revisión.</p>
 </div>;
}
