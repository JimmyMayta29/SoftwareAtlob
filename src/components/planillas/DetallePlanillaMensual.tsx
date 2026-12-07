import React, { useState } from 'react';
import { PlanillaApi } from '../../api/tesoreriaPlanillaApi';

type Linea = PlanillaApi['lineas'][number];
type Grupo = 'INGRESOS' | 'DESCUENTOS' | 'EMPLEADOR';
const columnas: Array<{ titulo: string; grupo: Grupo; valor: (linea: Linea) => number }> = [
  { titulo: '0121 Básico', grupo: 'INGRESOS', valor: l => l.sueldoBasico },
  { titulo: '0201 Asig. familiar', grupo: 'INGRESOS', valor: l => l.asignacionFamiliar },
  { titulo: '0115 Dominical', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.dominical || 0 },
  { titulo: '0311 BUC', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.buc || 0 },
  { titulo: '0211 Escolaridad', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.escolaridad || 0 },
  { titulo: '0105 HE 25% / 60%', grupo: 'INGRESOS', valor: l => l.montoHorasExtras25 || 0 },
  { titulo: '0106 HE 35% / 100%', grupo: 'INGRESOS', valor: l => l.montoHorasExtras35 || 0 },
  { titulo: '0909 Movilidad CC', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.movilidad || 0 },
  { titulo: '0114 Vac. truncas CC', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.vacaciones || 0 },
  { titulo: '0904 CTS CC', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.cts || 0 },
  { titulo: '0910 Utilidades CC', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.utilidades || 0 },
  { titulo: '0406 Gratificación CC', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.gratificacion || 0 },
  { titulo: '0312 Bonif. extra CC', grupo: 'INGRESOS', valor: l => l.detalleCalculo?.construccion?.bonificacionExtra || 0 },
  { titulo: 'Bonos adicionales', grupo: 'INGRESOS', valor: l => (l.bonificacionesGravadas || 0) - (l.detalleCalculo?.construccion ? l.detalleCalculo.construccion.dominical + l.detalleCalculo.construccion.buc + l.detalleCalculo.construccion.vacaciones : 0) },
  { titulo: 'Otros no remunerativos', grupo: 'INGRESOS', valor: l => (l.conceptosNoGravados || 0) - (l.detalleCalculo?.construccion ? l.detalleCalculo.construccion.movilidad + l.detalleCalculo.construccion.escolaridad + l.detalleCalculo.construccion.cts + (l.detalleCalculo.construccion.utilidades || 0) + l.detalleCalculo.construccion.gratificacion + l.detalleCalculo.construccion.bonificacionExtra : 0) },
  { titulo: '0607 / 0608 Pensión', grupo: 'DESCUENTOS', valor: l => l.aporteObligatorioPension },
  { titulo: '0601 Comisión AFP', grupo: 'DESCUENTOS', valor: l => l.comisionAfp },
  { titulo: '0606 Prima AFP', grupo: 'DESCUENTOS', valor: l => l.primaSeguroAfp },
  { titulo: '0602 CONAFOVICER', grupo: 'DESCUENTOS', valor: l => l.detalleCalculo?.construccion?.conafovicer || 0 },
  { titulo: '0611 AFP complementario', grupo: 'DESCUENTOS', valor: l => l.detalleCalculo?.construccion?.afpComplementarioTrabajador || 0 },
  { titulo: '0605 Quinta', grupo: 'DESCUENTOS', valor: l => l.retencionQuinta },
  { titulo: 'Faltas / tardanzas', grupo: 'DESCUENTOS', valor: l => l.descuentoFaltasTardanzas || 0 },
  { titulo: 'Otros descuentos', grupo: 'DESCUENTOS', valor: l => l.otrosDescuentos - (l.detalleCalculo?.construccion?.conafovicer || 0) - (l.detalleCalculo?.construccion?.afpComplementarioTrabajador || 0) },
  { titulo: '0804 EsSalud', grupo: 'EMPLEADOR', valor: l => l.aporteEssalud },
  { titulo: 'SCTR Salud', grupo: 'EMPLEADOR', valor: l => l.detalleCalculo?.construccion?.sctrSalud || 0 },
  { titulo: 'SCTR Pensión', grupo: 'EMPLEADOR', valor: l => l.detalleCalculo?.construccion?.sctrPension || 0 },
  { titulo: 'AFP complementario empleador', grupo: 'EMPLEADOR', valor: l => l.detalleCalculo?.construccion?.afpComplementarioEmpleador || 0 },
  { titulo: 'Fondo capacitación', grupo: 'EMPLEADOR', valor: l => l.detalleCalculo?.construccion?.fondoCapacitacion || 0 },
];

export function DetallePlanillaMensual({ lineas, bloqueada, guardando, onRevision }: {
  lineas: Linea[]; bloqueada: boolean; guardando: boolean;
  onRevision: (linea: Linea, revisado: boolean) => Promise<void>;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [grupo, setGrupo] = useState<Grupo>('INGRESOS');
  const visibles = columnas.filter(c => c.grupo === grupo);
  const filtradas = lineas.filter(l => `${l.trabajadorNombre} ${l.trabajadorDocumento}`.toLowerCase().includes(busqueda.toLowerCase()));
  return <details className="mx-4 my-3 border border-black/10 rounded-md text-[12px]">
    <summary className="p-3 cursor-pointer font-medium">Detalle por conceptos y revisión · {lineas.filter(l => l.detalleCalculo?.revisado).length}/{lineas.length} revisadas</summary>
    <div className="px-3 pb-3 flex flex-wrap gap-3 items-end">
      <label className="flex-1 min-w-48">Buscar trabajador<input value={busqueda} onChange={e => setBusqueda(e.target.value)} className="block w-full mt-1 p-2 border border-black/15 rounded-md" /></label>
      <label>Conceptos<select value={grupo} onChange={e => setGrupo(e.target.value as Grupo)} className="block mt-1 p-2 border border-black/15 rounded-md"><option value="INGRESOS">Ingresos</option><option value="DESCUENTOS">Descuentos y retenciones</option><option value="EMPLEADOR">Aportes del empleador</option></select></label>
    </div>
    <div className="overflow-x-auto max-h-96">
      <table className="tabla-captura w-full"><thead className="sticky top-0 bg-white"><tr><th>Trabajador</th><th>Revisión</th>{visibles.map(c => <th key={c.titulo} className="whitespace-nowrap text-right">{c.titulo}</th>)}<th>Neto</th></tr></thead>
        <tbody>{filtradas.map(l => <tr key={l.id}>
          <td className="sticky left-0 bg-white whitespace-nowrap">{l.trabajadorNombre}<span className="block text-[#6E6E73]">{l.trabajadorDocumento} · {l.regimenLaboral}</span>{Boolean(l.detalleCalculo?.camposManuales?.length) && <span title={l.detalleCalculo!.camposManuales!.join(', ')} className="text-amber-800">Ajuste manual</span>}</td>
          <td><label className="whitespace-nowrap"><input type="checkbox" checked={Boolean(l.detalleCalculo?.revisado)} disabled={bloqueada || guardando} onChange={e => { void onRevision(l, e.target.checked); }} aria-label={`Revisado: ${l.trabajadorNombre}`} /> {l.detalleCalculo?.revisado ? 'Revisada' : 'Pendiente'}</label></td>
          {visibles.map(c => <td key={c.titulo} className="font-mono text-right tabular-nums">{c.valor(l).toFixed(2)}</td>)}<td className="font-mono text-right font-semibold">{l.netoPagar.toFixed(2)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="p-3 text-[#6E6E73]">Los ajustes manuales quedan identificados. Recalcular o editar vuelve a dejar la fila pendiente. La contabilización se confirma por separado en el editor de asiento.</p>
  </details>;
}
