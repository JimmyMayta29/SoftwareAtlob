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
  const [seleccion, setSeleccion] = useState(0);
  const secciones=['Registrar','Registro de compras','Registro de ventas','Libro Diario','Libro Mayor','Kardex','Planillas','Estados financieros'] as const;
  const [vista,ir]=useState<typeof secciones[number]>('Registrar');
  const [cuenta,elegir]=useState('40111');
  const [persona,mostrar]=useState(0);
  const [valorizado,valorar]=useState(false);
  const [tipo, setTipo] = useState<Operacion>('Compra');
  const [base, setBase] = useState('250.00');
  const [dia, setDia] = useState('10');
  const [contacto, setContacto] = useState('Copiar WhatsApp');
  const { asiento } = movimientos[seleccion];
  const centimos = Math.round(Number(base) * 100);
  const valido = Number.isInteger(Number(dia)) && Number(dia) >= 1 && Number(dia) <= 30 && Number.isSafeInteger(centimos) && centimos > 0 && centimos <= 999999999;
  const abrir=(i:number)=>{
    setSeleccion(i);setTipo(movimientos[i].tipo);ir('Registrar');
  };
  const actual=movimientos[seleccion];
  const ordenados=movimientos.map((m,i)=>({...m,i})).sort((a,b)=>a.asiento.fecha.localeCompare(b.asiento.fecha)||a.i-b.i);
  const lineas=ordenados.flatMap(m=>m.asiento.items.map(x=>({...x,i:m.i,fecha:m.asiento.fecha,numero:m.asiento.numeroAsiento})));
  const cuentas=Array.from(new Set(lineas.map(x=>x.codigoCuenta))).sort();
  const total=(campo:'debe'|'haber',codigo?:string)=>lineas.reduce((n,x)=>!codigo||x.codigoCuenta===codigo?n+Math.round(x[campo]*100):n,0)/100;
  const porTipo=(t:Operacion)=>ordenados.filter(m=>m.tipo===t);
  const suma=(t:Operacion,c:'baseImponibleGravada'|'igv'|'total')=>porTipo(t).reduce((n,m)=>n+Math.round(m.documento[c]*100),0)/100;
  const saldo=(c:string)=>total('debe',c)-total('haber',c);
  const activos=saldo('1212')+saldo('20111')+Math.max(saldo('40111'),0);
  const pasivos=-saldo('4212')+Math.max(-saldo('40111'),0);
  const resultado=-saldo('70111')-saldo('6011')-saldo('6111');
  const nomina=[['Andrea · Administración',2200,260],['Luis · Ventas',1850,210]] as const;
  const ejemploInventario=[[1,'Saldo inicial',10,0,10],[5,'Compra',20,0,30],[8,'Venta',0,12,18]] as const;
  const boton = 'rounded-md border px-4 py-2 font-semibold hover:bg-blue-50';
  return <main className="empresa-demo h-screen overflow-auto bg-slate-100 text-slate-800 text-sm">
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
      <nav className="guia-links border-b pb-2" aria-label="Secciones de la empresa demo">{secciones.map(x=>
        <button key={x} aria-pressed={vista===x} className="px-2 rounded aria-pressed:bg-blue-100" onClick={()=>ir(x)}>{x}</button>)}</nav>
      {vista==='Registrar'?<>
      <p className="text-xs">1. Registra una compra o venta　 2. Comprueba el asiento　 3. Abre el registro para ver el documento</p>
      <form className="flex flex-wrap items-end gap-4 rounded-lg border bg-white p-4" onSubmit={e => {
        e.preventDefault();
        if (!valido) return;
        setMovimientos([...movimientos, ejemplo(tipo, centimos, movimientos.length + 1, Number(dia))]);
        setSeleccion(movimientos.length);
      }}>
        <label>Operación<SelectorEmergente className="block mt-1 border rounded p-2" value={tipo} onChange={e=>abrir(movimientos.map(x=>x.tipo).lastIndexOf(e.target.value as Operacion))}>
          <option>Compra</option><option>Venta</option>
        </SelectorEmergente></label>
        <label>Día de septiembre<input className="block mt-1 border rounded p-2 w-28" type="number" min="1" max="30" step="1" required value={dia} onChange={e=>setDia(e.target.value)}/></label>
        <label>Base imponible (S/)<input className="block mt-1 border rounded p-2 w-40" type="number" min="0.01" max="9999999.99" step="0.01" required value={base} onChange={e=>setBase(e.target.value)}/></label>
        <span className="py-2">IGV 18%　{valido ? soles.format(Math.round(centimos * 18 / 100) / 100) : '—'}</span>
        <button disabled={!valido} className="rounded-md px-4 py-2 text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50">Contabilizar en demo</button>
        <button type="button" className={boton} onClick={()=>{setMovimientos(iniciales());setSeleccion(0);setBase('250.00');setDia('10');setTipo('Compra');}}>Reiniciar</button>
      </form>
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <section className="border bg-white rounded-lg p-3 max-h-96 overflow-auto">
          <h2 className="font-semibold p-2">Operaciones ({movimientos.length})</h2>
          {movimientos.map(({tipo,documento},i)=><button key={documento.id} aria-pressed={i===seleccion} onClick={()=>abrir(i)}
            className="block w-full text-left p-3 border-t aria-pressed:bg-blue-50 aria-pressed:text-blue-900 hover:bg-slate-50">
            {tipo} · F001-{documento.numero}<strong className="block">{soles.format(documento.total)}</strong>
          </button>)}
        </section>
        <section className="border bg-white rounded-lg p-4 overflow-auto">
          <h2 className="font-semibold mb-3">{actual.tipo} F001-{actual.documento.numero} · Asiento simulado · {asiento.fecha.split('-').reverse().join('/')} · {asiento.numeroAsiento}</h2>
          <table className="w-full text-right tabular-nums text-xs"><thead><tr className="bg-slate-100"><th className="text-left p-2">Cuenta</th><th>Debe</th><th>Haber</th></tr></thead>
            <tbody>{asiento.items.map(item=><tr key={item.id} className="border-b"><td className="text-left py-3">{item.codigoCuenta}　{item.denominacionCuenta}</td><td>{soles.format(item.debe)}</td><td>{soles.format(item.haber)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td className="text-left py-3">{asiento.cuadrado ? 'Asiento cuadrado' : 'Revisar asiento'}</td><td>{soles.format(asiento.totalDebe)}</td><td>{soles.format(asiento.totalHaber)}</td></tr></tfoot>
          </table>
          <button className={boton+' mt-3'} onClick={()=>ir(actual.tipo==='Compra'?'Registro de compras':'Registro de ventas')}>Ver documento en el registro →</button>
        </section>
      </div></>:<section className="bg-white p-4 border rounded-lg overflow-auto space-y-3">
        <h2 className="text-base font-semibold">{vista} · {NOMBRE_PERIODO_DEMO}</h2>
        {vista==='Registro de compras'||vista==='Registro de ventas'?(()=>{
          const t=vista==='Registro de compras'?'Compra':'Venta';
          return <table><thead><tr><th>Fecha</th><th>Documento</th><th>Base</th><th>IGV</th><th>Total</th><th>Asiento</th></tr></thead>
          <tbody>{porTipo(t).map(({documento:d,i,asiento:a})=><tr key={i} className={i===seleccion?'bg-blue-50':''}>
            <td>{a.fecha}</td><td>F001-{d.numero}</td><td>{soles.format(d.baseImponibleGravada)}</td><td>{soles.format(d.igv)}</td><td>{soles.format(d.total)}</td>
            <td><button className="text-blue-800 underline" onClick={()=>abrir(i)}>{a.numeroAsiento}</button></td></tr>)}</tbody>
          <tfoot><tr><th colSpan={2}>Total del mes</th><th>{soles.format(suma(t,'baseImponibleGravada'))}</th><th>{soles.format(suma(t,'igv'))}</th><th>{soles.format(suma(t,'total'))}</th><th/></tr></tfoot></table>
        })():vista==='Libro Diario'||vista==='Libro Mayor'?<>
          {vista==='Libro Mayor'&&<div className="guia-links">Cuenta {cuentas.map(c=><button className="px-2 rounded aria-pressed:bg-blue-100" key={c} aria-pressed={cuenta===c} onClick={()=>elegir(c)}>{c}</button>)}</div>}
          <table><thead><tr><th>Fecha</th><th>Asiento</th><th>Cuenta</th><th>Debe</th><th>Haber</th></tr></thead>
          <tbody>{lineas.filter(x=>vista==='Libro Diario'||x.codigoCuenta===cuenta).map(x=><tr key={x.id}><td>{x.fecha}</td><td><button className="text-blue-800 underline" onClick={()=>abrir(x.i)}>{x.numero}</button></td><td>{x.codigoCuenta} · {x.denominacionCuenta}</td><td>{soles.format(x.debe)}</td><td>{soles.format(x.haber)}</td></tr>)}</tbody>
          <tfoot><tr><th colSpan={3}>Totales</th><th>{soles.format(total('debe',vista==='Libro Mayor'?cuenta:undefined))}</th><th>{soles.format(total('haber',vista==='Libro Mayor'?cuenta:undefined))}</th></tr></tfoot></table></>:
        vista==='Kardex'?<>
          <p>Ejemplo independiente · Café en grano, kg · Costo unitario S/ 20.00</p>
          <button className={boton} onClick={()=>valorar(!valorizado)}>{valorizado?'Ver unidades físicas':'Ver inventario valorizado'}</button>
          <table><thead><tr><th>Día</th><th>Movimiento</th><th>Entrada</th><th>Salida</th><th>Saldo</th>{valorizado&&<th>Valor del saldo</th>}</tr></thead><tbody>
          {ejemploInventario.map(([d,t,e,s,n])=><tr key={d}><td>{d}</td><td>{t}</td><td>{e}</td><td>{s}</td><td>{n}</td>{valorizado&&<td>{soles.format(n*20)}</td>}</tr>)}</tbody></table></>:
        vista==='Planillas'?<>
          <p>Ejemplo independiente con importes ficticios. Selecciona una persona para revisar el neto.</p>
          <div className="guia-links">{nomina.map(([n],i)=><button className="px-2 rounded aria-pressed:bg-blue-100" key={n} aria-pressed={i===persona} onClick={()=>mostrar(i)}>{n}</button>)}</div>
          <p>Ingresos {soles.format(nomina[persona][1])} − descuentos {soles.format(nomina[persona][2])} = <strong>neto {soles.format(nomina[persona][1]-nomina[persona][2])}</strong></p></>:
        <>
          <p>Estado de situación simplificado de la simulación. Solo incluye las compras y ventas registradas aquí. El costo de ventas, los pagos y las planillas no se integran en este ejemplo.</p>
          <table><tbody>
            <tr><td>Activo · Cuentas por cobrar, existencias y saldo deudor de IGV</td><td>{soles.format(activos)}</td></tr>
            <tr><td>Pasivo · Proveedores y saldo acreedor de IGV</td><td>{soles.format(pasivos)}</td></tr>
            <tr><td>Patrimonio · Resultado parcial del ejercicio simulado</td><td>{soles.format(resultado)}</td></tr>
            <tr><th>Pasivo y patrimonio</th><th>{soles.format(pasivos+resultado)}</th></tr>
          </tbody></table>
          <h3>Detalle de saldos</h3>
          <table><tbody>{cuentas.map(c=><tr key={c}><td><button className="text-blue-800 underline" onClick={()=>{elegir(c);ir('Libro Mayor')}}>{c} · {lineas.find(x=>x.codigoCuenta===c)?.denominacionCuenta}</button></td><td>{soles.format(total('debe',c)-total('haber',c))}</td></tr>)}</tbody></table>
          <p>Saldo por cuenta en soles · Debe menos haber. Abre una cuenta para revisar sus movimientos.</p>
        </>}
      </section>}
    </div>
  </main>;
}
