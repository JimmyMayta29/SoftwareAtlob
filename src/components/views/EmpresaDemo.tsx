import React, { useState } from 'react';
import { generarAsientoCompra, generarAsientoVenta } from '../../services/accountingEngine';
import type { Comprobante } from '../../types';
import { fechaLima } from '../../api/tipoCambioApi';

const empresa = 'Comercial Horizonte · Empresa demo';
const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
type Operacion = 'Compra' | 'Venta';

function ejemplo(tipo: Operacion, baseCentimos: number, numero: number) {
  const compra = tipo === 'Compra';
  const fecha = fechaLima();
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
  return [ejemplo('Compra', 100000, 1), ejemplo('Venta', 150000, 2)];
}

// Simulador explícito sin sesión, persistencia, credenciales ni llamadas a las API del estudio.
export function EmpresaDemo({ salir }: { salir: () => void }) {
  const [movimientos, setMovimientos] = useState(iniciales);
  const [seleccion, setSeleccion] = useState(1);
  const [tipo, setTipo] = useState<Operacion>('Compra');
  const [base, setBase] = useState('250.00');
  const { asiento } = movimientos[seleccion];
  const centimos = Math.round(Number(base) * 100);
  const valido = Number.isSafeInteger(centimos) && centimos > 0 && centimos <= 999999999;
  const boton = 'rounded-md border px-4 py-2 font-semibold hover:bg-blue-50';
  return <main className="h-screen overflow-auto bg-slate-100 text-slate-800 text-sm">
    <header className="bg-[#01172C] text-white flex flex-wrap justify-between items-center gap-3 px-6 py-4">
      <strong>ATLOB ERP　 /　 {empresa}</strong>
      <button onClick={salir} className="rounded border border-slate-400 px-3 py-1.5">Volver al inicio de sesión</button>
    </header>
    <div className="mx-auto max-w-5xl p-5 space-y-4">
      <h1 className="font-bold text-xl">Practica la contabilización de mercaderías</h1>
      <p>Simulación gratuita con datos ficticios. Los cambios se descartan al salir. No se emiten comprobantes ni se envían datos a SUNAT.</p>
      <form className="flex flex-wrap items-end gap-4 rounded-lg border bg-white p-4" onSubmit={e => {
        e.preventDefault();
        if (!valido) return;
        setMovimientos([...movimientos, ejemplo(tipo, centimos, movimientos.length + 1)]);
        setSeleccion(movimientos.length);
      }}>
        <label>Operación<select className="block mt-1 border rounded p-2" value={tipo} onChange={e=>setTipo(e.target.value as Operacion)}>
          <option>Compra</option><option>Venta</option>
        </select></label>
        <label>Base imponible (S/)<input className="block mt-1 border rounded p-2 w-40" type="number" min="0.01" max="9999999.99" step="0.01" required value={base} onChange={e=>setBase(e.target.value)}/></label>
        <span className="py-2">IGV 18%　{valido ? soles.format(Math.round(centimos * 18 / 100) / 100) : '—'}</span>
        <button disabled={!valido} className="rounded-md px-4 py-2 text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50">Contabilizar en demo</button>
        <button type="button" className={boton} onClick={()=>{setMovimientos(iniciales());setSeleccion(1);setBase('250.00');setTipo('Compra');}}>Reiniciar</button>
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
          <h2 className="font-semibold mb-3">Asiento simulado · {asiento.numeroAsiento}</h2>
          <table className="w-full text-right tabular-nums text-xs"><thead><tr className="bg-slate-100"><th className="text-left p-2">Cuenta</th><th>Debe</th><th>Haber</th></tr></thead>
            <tbody>{asiento.items.map(item=><tr key={item.id} className="border-b"><td className="text-left py-3">{item.codigoCuenta}　{item.denominacionCuenta}</td><td>{soles.format(item.debe)}</td><td>{soles.format(item.haber)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td className="text-left py-3">{asiento.cuadrado ? 'Asiento cuadrado' : 'Revisar asiento'}</td><td>{soles.format(asiento.totalDebe)}</td><td>{soles.format(asiento.totalHaber)}</td></tr></tfoot>
          </table>
        </section>
      </div>
    </div>
  </main>;
}
