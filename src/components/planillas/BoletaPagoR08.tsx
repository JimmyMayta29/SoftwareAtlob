import React from 'react';
import { BoletaPagoPdfItem, construirConceptosBoleta, totalAportesBoleta } from '../../services/reports/formato_estandar/formatoEstandarEngine';

export function BoletaPagoR08({ empresa, periodo, boleta: b }: {
  empresa: { ruc: string; razonSocial: string }; periodo: string; boleta: BoletaPagoPdfItem;
}) {
  const conceptos = construirConceptosBoleta(b);
  const aportesTrabajador = conceptos.filter(f => f[3] && ['0601', '0606', '0607', '0608', '0611'].includes(f[0]));
  const ingresos = conceptos.filter(f => f[2]);
  const descuentos = conceptos.filter(f => f[3] && !aportesTrabajador.includes(f));
  const empleador = conceptos.filter(f => f[4]);
  const importe = (v: number) => v.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const horas = (v: number) => { const m = Math.round(v * 60); return `${Math.floor(m / 60)} h / ${m % 60} m`; };
  const documento = ({ '1': 'DNI', '01': 'DNI', '4': 'CE', '04': 'CE', '7': 'PAS', '07': 'PAS' } as Record<string, string>)[b.tipoDocumento || ''] || 'DOC.';
  const suspensiones = [b.diasFaltas ? `07 - Inasistencias (${b.diasFaltas} días)` : '', b.diasSuspensionPerfecta ? `05 - Suspensión perfecta (${b.diasSuspensionPerfecta} días)` : ''].filter(Boolean).join(' · ');
  const celda = 'border border-black/20 px-2 py-1.5';
  const etiqueta = celda + ' bg-black/[0.03] font-semibold text-left';
  const filas = (titulo: string, datos: string[][]) => <React.Fragment key={titulo}>
    <tr><th colSpan={5} className={etiqueta}>{titulo}</th></tr>
    {datos.map((f, i) => <tr key={i}>
      <td className={celda + ' text-center font-mono'}>{f[0]}</td><td className={celda}>{f[1]}</td>
      <td className={celda + ' text-right tabular-nums'}>{f[2]}</td><td className={celda + ' text-right tabular-nums'}>{f[3]}</td><td className={celda}/>
    </tr>)}
  </React.Fragment>;
  return <article className="boleta-r08 overflow-x-auto bg-white text-[#1D1D1F]" aria-label="Boleta R08 PLAME">
    <div className="min-w-[680px] p-4 space-y-4 text-[11px]">
      <header className="flex justify-between gap-4">
        <div><p className="font-bold text-[14px]">{empresa.razonSocial}</p><p>RUC {empresa.ruc}</p></div>
        <div className="text-right">Período: {periodo.slice(5, 7)}/{periodo.slice(0, 4)}<p>Moneda: soles (S/)</p></div>
      </header>
      <div className="text-center"><h3 className="font-bold text-[13px]">R08: TRABAJADOR - DATOS DE BOLETA DE PAGO</h3><p>PDT PLAME 0601 · Formato estándar ATLOB</p></div>
      <table className="w-full border-collapse table-fixed"><tbody>
        <tr><th colSpan={2} className={etiqueta}>Documento de identidad</th><th colSpan={4} className={etiqueta}>Apellidos y nombres</th><th colSpan={2} className={etiqueta}>Situación</th></tr>
        <tr><td colSpan={2} className={celda}>{documento} {b.trabajadorDocumento}</td><td colSpan={4} className={celda}>{b.trabajadorNombre}</td><td colSpan={2} className={celda}>{b.situacionLaboral || 'No consignada'}</td></tr>
        <tr>{['Fecha de ingreso', 'Tipo / régimen laboral', 'Régimen pensionario', 'CUSPP'].map(t => <th key={t} colSpan={2} className={etiqueta}>{t}</th>)}</tr>
        <tr>{[b.fechaIngreso || '-', b.regimenLaboral || '-', b.sistemaPensiones === 'AFP' ? `AFP ${b.afpAdministradora || ''}` : 'ONP - D.L. 19990', b.cuspp || '-'].map((t, i) => <td key={i} colSpan={2} className={celda}>{t}</td>)}</tr>
        <tr>{['Días lab.', 'Días no lab.', 'Días subs.', 'Condición'].map(t => <th key={t} className={etiqueta}>{t}</th>)}<th colSpan={2} className={etiqueta}>Jornada ordinaria (hrs / min)</th><th colSpan={2} className={etiqueta}>Sobretiempo (hrs / min)</th></tr>
        <tr><td className={celda}>{b.diasTrabajados}</td><td className={celda}>{(b.diasFaltas || 0) + (b.diasSuspensionPerfecta || 0)}</td><td className={celda}>{b.diasSubsidiados ?? '-'}</td><td className={celda}>{b.domiciliado === undefined ? '-' : b.domiciliado ? 'Domiciliado' : 'No domiciliado'}</td><td colSpan={2} className={celda}>{horas(b.horasOrdinarias)}</td><td colSpan={2} className={celda}>{horas((b.horasExtras25 || 0) + (b.horasExtras35 || 0))}</td></tr>
        <tr><th colSpan={6} className={etiqueta}>Motivo de suspensión de labores (tipo / motivo / n.º días)</th><th colSpan={2} className={etiqueta}>Otros empleadores 5ta</th></tr>
        <tr><td colSpan={6} className={celda}>{suspensiones || 'Sin suspensiones registradas'}</td><td colSpan={2} className={celda}>{b.otrosEmpleadoresQuinta === undefined ? '-' : b.otrosEmpleadoresQuinta ? 'Sí tiene' : 'No tiene'}</td></tr>
      </tbody></table>
      <table className="w-full border-collapse"><thead className="bg-[#1D1D1F] text-white"><tr>{['Código', 'Conceptos', 'Ingresos S/.', 'Descuentos S/.', 'Neto S/.'].map(t => <th key={t} className={celda + ' text-left'}>{t}</th>)}</tr></thead>
        <tbody>{filas('Ingresos', ingresos)}{filas('Descuentos', descuentos)}{filas('Aportes del trabajador', aportesTrabajador)}
          <tr className="font-bold bg-black/[0.03]"><td colSpan={2} className={celda}>NETO A PAGAR</td>{[b.totalRemuneracion, b.totalDescuentos, b.netoPagar].map((v, i) => <td key={i} className={celda + ' text-right tabular-nums'}>{importe(v)}</td>)}</tr>
        </tbody></table>
      <table className="w-full border-collapse"><thead><tr><th className={etiqueta}>Código</th><th className={etiqueta}>Aportes del empleador</th><th className={etiqueta}>Importe S/.</th></tr></thead><tbody>
        {empleador.map((f, i) => <tr key={i}><td className={celda + ' font-mono'}>{f[0]}</td><td className={celda}>{f[1]}</td><td className={celda + ' text-right tabular-nums'}>{f[4]}</td></tr>)}
        <tr className="font-semibold"><td colSpan={2} className={etiqueta}>TOTAL APORTES DEL EMPLEADOR</td><td className={celda + ' text-right tabular-nums'}>{importe(totalAportesBoleta(b))}</td></tr>
      </tbody></table>
      <footer className="grid grid-cols-2 gap-16 text-center pt-8"><p className="border-t border-black/30 pt-2">FIRMA Y SELLO DEL EMPLEADOR</p><p className="border-t border-black/30 pt-2">RECIBÍ CONFORME (FIRMA DEL TRABAJADOR)</p></footer>
    </div>
  </article>;
}
