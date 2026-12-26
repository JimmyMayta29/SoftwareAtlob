import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { generarAsientoCompra, generarAsientoVenta } from '../../services/accountingEngine';
import type { Comprobante } from '../../types';
import { LockKeyhole, MessageCircle } from 'lucide-react';
import { PERIODO_DEMO, NOMBRE_PERIODO_DEMO } from '../../../shared/periodoDemo';

const empresa = 'Comercial Horizonte · Empresa demo';
const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
type Operacion = 'Compra' | 'Venta';

function ejemplo(tipo: Operacion, baseCentimos: number, numero: number, dia: number) {
  if (!Number.isInteger(dia) || dia < 1 || dia > 30) throw new Error('Día fuera del período de demostración');
  const compra = tipo === 'Compra';
  const fecha = `${PERIODO_DEMO}-${String(dia).padStart(2, '0')}`;
  const igv = Math.round(baseCentimos * 18 / 100);
  const documento: Comprobante = {
    id: String(numero), car: '', tipoDoc: '01', serie: 'F001', numero: String(numero).padStart(6, '0'),
    fechaEmision: fecha, fechaVencimiento: fecha, moneda: 'PEN', tipoCambio: 1,
    razonSocialEmisor: compra ? 'Proveedor de ejemplo' : empresa, rucEmisor: '',
    razonSocialReceptor: compra ? empresa : 'Cliente de ejemplo', rucReceptor: '',
    baseImponibleGravada: baseCentimos / 100, igv: igv / 100, total: (baseCentimos + igv) / 100,
    adquisicionesNoGravadas: 0, isc: 0, icbper: 0, otrosTributos: 0, sujetoADetraccion: false,
    clasificacionBienServicio: 'MERCADERIA', categoriaGasto: '6011', asientoGenerado: true,
    estadoSunat: 'PENDIENTE', origen: 'MANUAL',
  };
  const asiento = (compra ? generarAsientoCompra : generarAsientoVenta)(documento, numero);
  return { tipo, documento, asiento };
}

function iniciales() {
  return [ejemplo('Compra', 100000, 1, 2), ejemplo('Venta', 150000, 2, 5)];
}

// Simulador explícito sin sesión, persistencia, credenciales ni llamadas a las API del estudio.
export function EmpresaDemo({ salir }: { salir: () => void }) {
  const [movimientos, setMovimientos] = useState(iniciales);
  const [seleccion, setSeleccion] = useState(1);
  const [tipo, setTipo] = useState<Operacion>('Compra');
  const [base, setBase] = useState('250.00');
  const [dia, setDia] = useState('10');
  const [contacto, setContacto] = useState('Copiar WhatsApp');
  const { asiento } = movimientos[seleccion];
  const centimos = Math.round(Number(base) * 100);
  const valido = Number.isInteger(Number(dia)) && Number(dia) >= 1 && Number(dia) <= 30 && Number.isSafeInteger(centimos) && centimos > 0 && centimos <= 999999999;
  const boton = 'rounded-md border px-4 py-2 font-semibold hover:bg-blue-50';
  return <main className="h-screen overflow-auto bg-slate-100 text-slate-800 text-sm">
    <header className="bg-[#01172C] text-white flex flex-wrap justify-between items-center gap-3 px-6 py-4">
      <strong>ATLOB ERP　 /　 {empresa}</strong>
      <button onClick={salir} className="rounded border border-slate-400 px-3 py-1.5">Volver al inicio de sesión</button>
    </header>
    <div className="mx-auto max-w-5xl p-5 space-y-4">
      <h1 className="font-bold text-xl">Practica la contabilización de mercaderías</h1>
      <p>Simulación gratuita con datos ficticios. Los cambios se descartan al salir. No se emiten comprobantes ni se envían datos a SUNAT.</p>
      <section aria-label="Período de demostración" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4">
        <div>
          <h2 className="font-semibold text-blue-950">Período habilitado · {NOMBRE_PERIODO_DEMO}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-blue-900"><LockKeyhole size={14}/>Los demás meses requieren una licencia.</p>
        </div>
        <div className="flex flex-wrap gap-3 items-center text-sm">
          <span>Ventas · +51 940 781 298</span>
          {window.atlobDesktop ? (
            <button className={boton + ' bg-white'} type="button" onClick={async () => {
              try { await navigator.clipboard.writeText('+51940781298'); setContacto('Número copiado'); }
              catch { setContacto('Copia el número de ventas'); }
            }}>{contacto}</button>
          ) : (
            <a className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-3 py-2 font-semibold text-white hover:bg-emerald-800"
              href="https://wa.me/51940781298?text=Quiero%20informaci%C3%B3n%20sobre%20la%20licencia%20de%20ATLOB%20ERP" target="_blank" rel="noopener noreferrer">
              <MessageCircle size={16}/>Solicitar licencia
            </a>
          )}
        </div>
      </section>
      <form className="flex flex-wrap items-end gap-4 rounded-lg border bg-white p-4" onSubmit={e => {
        e.preventDefault();
        if (!valido) return;
        setMovimientos([...movimientos, ejemplo(tipo, centimos, movimientos.length + 1, Number(dia))]);
        setSeleccion(movimientos.length);
      }}>
        <label>Operación<SelectorEmergente className="block mt-1 border rounded p-2" value={tipo} onChange={e=>setTipo(e.target.value as Operacion)}>
          <option>Compra</option><option>Venta</option>
        </SelectorEmergente></label>
        <label>Día de septiembre<input className="block mt-1 border rounded p-2 w-28" type="number" min="1" max="30" step="1" required value={dia} onChange={e=>setDia(e.target.value)}/></label>
        <label>Base imponible (S/)<input className="block mt-1 border rounded p-2 w-40" type="number" min="0.01" max="9999999.99" step="0.01" required value={base} onChange={e=>setBase(e.target.value)}/></label>
        <span className="py-2">IGV 18%　{valido ? soles.format(Math.round(centimos * 18 / 100) / 100) : '—'}</span>
        <button disabled={!valido} className="rounded-md px-4 py-2 text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50">Contabilizar en demo</button>
        <button type="button" className={boton} onClick={()=>{setMovimientos(iniciales());setSeleccion(1);setBase('250.00');setDia('10');setTipo('Compra');}}>Reiniciar</button>
      </form>
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <section className="border bg-white rounded-lg p-3 max-h-96 overflow-auto">
          <h2 className="font-semibold p-2">Operaciones ({movimientos.length})</h2>
          {movimientos.map(({tipo,documento},i)=><button key={documento.id} aria-pressed={i===seleccion} onClick={()=>setSeleccion(i)}
            className="block w-full text-left p-3 border-t aria-pressed:bg-blue-50 aria-pressed:text-blue-900 hover:bg-slate-50">
            {tipo} · F001-{documento.numero}<strong className="block">{soles.format(documento.total)}</strong>
          </button>)}
        </section>
        <section className="border bg-white rounded-lg p-4 overflow-auto">
          <h2 className="font-semibold mb-3">Asiento simulado · {asiento.fecha.split('-').reverse().join('/')} · {asiento.numeroAsiento}</h2>
          <table className="w-full text-right tabular-nums text-xs"><thead><tr className="bg-slate-100"><th className="text-left p-2">Cuenta</th><th>Debe</th><th>Haber</th></tr></thead>
            <tbody>{asiento.items.map(item=><tr key={item.id} className="border-b"><td className="text-left py-3">{item.codigoCuenta}　{item.denominacionCuenta}</td><td>{soles.format(item.debe)}</td><td>{soles.format(item.haber)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td className="text-left py-3">{asiento.cuadrado ? 'Asiento cuadrado' : 'Revisar asiento'}</td><td>{soles.format(asiento.totalDebe)}</td><td>{soles.format(asiento.totalHaber)}</td></tr></tfoot>
          </table>
        </section>
      </div>
    </div>
  </main>;
}
