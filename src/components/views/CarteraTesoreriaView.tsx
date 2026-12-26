import { tablaSunat } from '../../../shared/catalogoSunat';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useEffect, useMemo, useState } from 'react';
import {filtrarCartera,resumirCartera,diasVencidos,type DocumentoCartera} from '../cartera/analisisCartera';
import {agruparCartera,definirReporteCartera} from '../../services/reports/formato_estandar/carteraReporte';
import {VisorReporteModal} from '../modals/VisorReporteModal';
import { useQuery } from '@tanstack/react-query';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { operacionesApi } from '../../api/operacionesApi';
import { useCuentasFinancieras, useRegistrarMovimientoTesoreria } from '../../hooks/useTesoreriaPlanilla';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { useToast } from '../../context/ToastContext';
import { BotonCuentasFinancieras } from '../tesoreria/BotonCuentasFinancieras';

const control = 'h-8 px-2.5 border border-black/10 rounded-md bg-white text-[12px] focus:outline-none focus:ring-1 focus:ring-black/30';
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
const importe = (n: number) => Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function CarteraTesoreriaView({ tipo }: { tipo: 'CXC'|'CXP' }) {
  const { empresaId, empresaActiva, rolEnEmpresa, isPeriodoCerrado } = useEmpresaPeriodo();
  const { success } = useToast();
  const cobrar = tipo === 'CXC';
  const [moneda, setMoneda] = useState<'PEN'|'USD'>('PEN');
  const [estado, setEstado] = useState('PENDIENTES');
  const [busqueda, setBusqueda] = useState('');
  const [anexoId,setAnexoId]=useState(''),[desde,setDesde]=useState(''),[hasta,setHasta]=useState('');
  const [vencimiento,setVencimiento]=useState('TODOS'),[orden,setOrden]=useState('VENCIMIENTO');
  const [agrupado,setAgrupado]=useState(false),[reporteAbierto,setReporteAbierto]=useState(false);
  const [columnasVisibles,setColumnasVisibles]=useState(['anexoRuc','anexoNombre','comprobante','fechaEmision','fechaVencimiento','importeOriginal','saldo']);
  const [seleccion, setSeleccion] = useState<DocumentoCartera|null>(null);
  const [cuentaId, setCuentaId] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [monto, setMonto] = useState('');
  const [tc, setTc] = useState('');
  const [medioManual, setMedioManual] = useState('');
  const [referencia, setReferencia] = useState('');
  const [errorFormulario, setErrorFormulario] = useState('');
  const consulta = useQuery<DocumentoCartera[]>({
    queryKey: [cobrar ? 'cuentasPorCobrar' : 'cuentasPorPagar', empresaId, { estado: 'TODOS' }],
    queryFn: async () => {
      const datos = await (cobrar ? operacionesApi.listarCxC : operacionesApi.listarCxP)(empresaId!, { estado: 'TODOS' });
      if (!Array.isArray(datos)) throw new Error('No se pudo leer la cartera.');
      return datos;
    }, enabled: !!empresaId
  });
  const cuentas = useCuentasFinancieras(empresaId || '');
  const registrar = useRegistrarMovimientoTesoreria(empresaId || '');
  useEffect(() => { setSeleccion(null); setErrorFormulario('');setReporteAbierto(false);setAnexoId(''); }, [empresaId, tipo]);
  const fechaReferencia=hoy();
  const documentos=useMemo(()=>filtrarCartera(consulta.data||[],{moneda,estado,busqueda,anexoId,desde,hasta,vencimiento,orden,fechaReferencia}),[consulta.data,moneda,estado,busqueda,anexoId,desde,hasta,vencimiento,orden,fechaReferencia]);
  const terceros=useMemo(()=>[...new Map((consulta.data||[]).filter(d=>d.moneda===moneda).map(d=>[d.anexoId,{id:d.anexoId,nombre:d.anexoNombre}])).values()].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')),[consulta.data,moneda]);
  const grupos=useMemo(()=>agruparCartera(documentos,fechaReferencia,orden),[documentos,fechaReferencia,orden]);
  const rangoInvalido=!!(desde&&hasta&&desde>hasta);
  const reporteListo=consulta.isSuccess&&!consulta.isFetching&&!consulta.isError&&!rangoInvalido;
  useEffect(()=>{if(!reporteListo)setReporteAbierto(false);},[reporteListo]);
  const cuentasDisponibles = (cuentas.data || []).filter(c => c.activa && c.tipo !== 'DETRACCIONES_BN' && c.moneda === seleccion?.moneda);
  const medioPago = medioManual || (cuentasDisponibles.find(c => c.id === cuentaId)?.tipo === 'CAJA' ? '008' : '003');
  const simbolo = moneda === 'PEN' ? 'S/' : 'US$';
  const puedeRegistrar = rolEnEmpresa !== 'AUDITOR' && !isPeriodoCerrado;
  const {saldo,vencido}=resumirCartera(documentos,fechaReferencia);
  const fechaTexto = (s: string) => s ? String(s).slice(0,10).split('-').reverse().join('/') : '—';
  const abrir = (d: DocumentoCartera) => {
    setSeleccion(d); setMonto(String(d.saldo)); setFecha(hoy()); setCuentaId(''); setMedioManual(''); setTc(''); setReferencia(''); setErrorFormulario(''); registrar.reset();
  };
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seleccion || registrar.isPending) return;
    setErrorFormulario('');
    if (!(Number(monto) > 0) || Number(monto) > seleccion.saldo) { setErrorFormulario('El importe debe ser mayor a cero y no superar el saldo.'); return; }
    if (!cuentasDisponibles.some(c => c.id === cuentaId)) { setErrorFormulario('Seleccione una cuenta de la misma moneda.'); return; }
    try {
      await registrar.mutateAsync({ periodoId: fecha.slice(0,7), fecha, cuentaFinancieraId: cuentaId,
        tipo: cobrar ? 'INGRESO' : 'EGRESO', medioPago, numeroOperacion: referencia || undefined,
        moneda: seleccion.moneda, tipoCambio: seleccion.moneda === 'USD' ? Number(tc) : 1,
        anexoId: seleccion.anexoId, importe: Number(monto),
        glosa: `${cobrar ? 'Cobranza' : 'Pago'} ${seleccion.serie}-${seleccion.numero} ${seleccion.anexoNombre}`,
        aplicaciones: [{ documentoId: seleccion.id, importeAplicado: Number(monto) }] });
      setSeleccion(null); success(cobrar ? 'Cobranza registrada.' : 'Pago registrado.');
    } catch (err: any) { setErrorFormulario(err.message || 'No se pudo registrar la operación.'); }
  };
  return <div className="flex flex-col h-full bg-white">
    <BarraHerramientasLocal titulo={cobrar ? 'Cuentas por cobrar' : 'Cuentas por pagar'} subtitulo="Saldos actuales · Las fechas filtran emisión; no representan un corte histórico" acciones={[{id:'reporte',label:'Reporte',primario:true,disabled:!reporteListo,onClick:()=>{if(reporteListo)setReporteAbierto(true);}}]} onRefrescar={() => { void consulta.refetch(); }} derecha={!cuentas.isLoading&&!cuentas.data?.length?<BotonCuentasFinancieras />:undefined} />
    <div className="px-3 pb-3 space-y-3 overflow-auto">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[180px] text-[11px] text-[#6E6E73]">Buscar
          <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="RUC, nombre o comprobante" className={`${control} block w-full mt-1`} /></label>
        <label className="text-[11px] text-[#6E6E73]">Estado<SelectorEmergente value={estado} onChange={e => setEstado(e.target.value)} className={`${control} block mt-1`}>
          <option value="PENDIENTES">Pendientes</option><option value="PARCIALES">Parciales</option><option value="CANCELADOS">Cancelados</option><option value="TODOS">Todos</option></SelectorEmergente></label>
        <label className="text-[11px] text-[#6E6E73]">Moneda<SelectorEmergente value={moneda} onChange={e => setMoneda(e.target.value as 'PEN'|'USD')} className={`${control} block mt-1`}>
          <option value="PEN">Soles</option><option value="USD">Dólares</option></SelectorEmergente></label>
      </div>
      <details className="text-[12px] border-b border-black/10 pb-2">
        <summary className="cursor-pointer font-medium py-1">Opciones de análisis</summary>
        <div className="flex flex-wrap items-end gap-3 pt-3">
          <label>Tercero<SelectorEmergente value={anexoId} onChange={e=>setAnexoId(e.target.value)} className={control+' block mt-1 max-w-[250px]'}><option value="">Todos</option>{terceros.map(t=><option key={t.id} value={t.id}>{t.nombre}</option>)}</SelectorEmergente></label>
          <label>Emisión desde<input type="date" value={desde} onChange={e=>setDesde(e.target.value)} className={control+' block mt-1'}/></label>
          <label>Emisión hasta<input type="date" value={hasta} onChange={e=>setHasta(e.target.value)} className={control+' block mt-1'}/></label>
          <label>Vencimiento<SelectorEmergente value={vencimiento} onChange={e=>setVencimiento(e.target.value)} className={control+' block mt-1'}>{[['TODOS','Todos'],['VENCIDOS','Vencidos'],['POR_VENCER','Por vencer'],['0_30','1–30 días vencidos'],['31_60','31–60 días'],['61_90','61–90 días'],['MAS_90','Más de 90 días'],['SIN_FECHA','Sin fecha']].map(([v,t])=><option key={v} value={v}>{t}</option>)}</SelectorEmergente></label>
          <label>Vista<SelectorEmergente value={agrupado?'TERCEROS':'DOCUMENTOS'} onChange={e=>setAgrupado(e.target.value==='TERCEROS')} className={control+' block mt-1'}><option value="DOCUMENTOS">Documentos</option><option value="TERCEROS">Resumen por tercero</option></SelectorEmergente></label>
          <label>Orden<SelectorEmergente value={orden} onChange={e=>setOrden(e.target.value)} className={control+' block mt-1'}>{[['VENCIMIENTO','Vencimiento'],['EMISION','Emisión'],['SALDO','Mayor saldo'],['CLIENTE','Tercero']].map(([v,t])=><option key={v} value={v}>{t}</option>)}</SelectorEmergente></label>
        </div>
        {!agrupado&&<fieldset className="flex flex-wrap gap-x-4 gap-y-2 mt-3"><legend className="mb-2 text-[#6E6E73]">Columnas del detalle y del reporte</legend>{[['anexoRuc','RUC / DNI'],['fechaEmision','Emisión'],['fechaVencimiento','Vencimiento'],['importeOriginal','Importe'],['aplicado','Aplicado'],['dias','Días vencidos'],['estado','Estado']].map(([id,t])=><label key={id} className="flex gap-1.5 items-center"><input type="checkbox" checked={columnasVisibles.includes(id)} onChange={e=>setColumnasVisibles(c=>e.target.checked?[...c,id]:c.filter(v=>v!==id))}/>{t}</label>)}</fieldset>}
      </details>
      {rangoInvalido&&<AvisoBanner variante="aviso">La fecha inicial debe ser anterior o igual a la fecha final.</AvisoBanner>}
      {agrupado?<TablaDensa datos={grupos} rowKey={g=>g.id} cargando={consulta.isLoading} mensajeError={consulta.error?.message} columnas={[
        {key:'anexoRuc',header:'RUC / DNI'}, {key:'anexoNombre',header:cobrar?'Cliente':'Proveedor'}, {key:'documentos',header:'Documentos',numeric:true},
        {key:'importeOriginal',header:'Importe '+simbolo,numeric:true,render:g=>importe(g.importeOriginal)}, {key:'aplicado',header:'Aplicado '+simbolo,numeric:true,render:g=>importe(g.aplicado)},
        {key:'saldo',header:'Saldo '+simbolo,numeric:true,render:g=><strong>{importe(g.saldo)}</strong>}, {key:'vencido',header:'Vencido '+simbolo,numeric:true,render:g=>importe(g.vencido)},
        {key:'detalle',header:'',render:g=><button type="button" className={control} onClick={()=>{setAnexoId(g.id);setAgrupado(false);}}>Ver documentos</button>}
      ]}/>:<TablaDensa datos={documentos} rowKey={d => d.id} cargando={consulta.isLoading} mensajeError={consulta.error?.message}
        columnas={[
          { key: 'anexoRuc', header: 'RUC / DNI', width: '110px' },
          { key: 'anexoNombre', header: cobrar ? 'Cliente' : 'Proveedor' },
          { key: 'comprobante', header: 'Comprobante', render: (d:DocumentoCartera) => `${d.serie}-${d.numero}` },
          { key: 'fechaEmision', header: 'Emisión', render: (d:DocumentoCartera) => fechaTexto(d.fechaEmision) },
          { key: 'fechaVencimiento', header: 'Vencimiento', render: (d:DocumentoCartera) => <span className={d.saldo > 0 && String(d.fechaVencimiento).slice(0,10) < hoy() ? 'text-red-700' : ''}>{fechaTexto(d.fechaVencimiento)}</span> },
          { key: 'importeOriginal', header: `Importe ${simbolo}`, numeric: true, render: (d:DocumentoCartera) => importe(d.importeOriginal) },
          { key: 'saldo', header: `Saldo ${simbolo}`, numeric: true, render: (d:DocumentoCartera) => <strong>{importe(d.saldo)}</strong> },
          {key:'aplicado',header:'Aplicado '+simbolo,numeric:true,render: (d:DocumentoCartera) =>importe(d.importeOriginal-d.saldo)},
          {key:'dias',header:'Días vencidos',numeric:true,render: (d:DocumentoCartera) =>diasVencidos(d,fechaReferencia)},
          {key:'estado',header:'Estado',render: (d:DocumentoCartera) =>d.saldo<=0?'Cancelado':d.saldo<d.importeOriginal?'Parcial':'Pendiente'},
          { key: 'accion', header: '', width: '110px', render: (d:DocumentoCartera) => d.saldo > 0 ? <button type="button" disabled={!puedeRegistrar} onClick={() => abrir(d)} className={`${control} disabled:opacity-40`}>{cobrar ? 'Cobrar' : 'Pagar'}</button> : null },
        ].filter(c=>['anexoNombre','comprobante','saldo','accion'].includes(c.key)||columnasVisibles.includes(c.key))} />}
      {!consulta.error && !consulta.isLoading && <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-[#6E6E73]">
        <span>{documentos.length} documentos</span><span>Pendiente: {simbolo} {importe(saldo)}</span><span>Vencido: {simbolo} {importe(vencido)}</span>
      </div>}
    </div>
    {reporteAbierto&&empresaActiva&&reporteListo&&<VisorReporteModal isOpen={reporteAbierto} onClose={()=>setReporteAbierto(false)} definicion={definirReporteCartera(empresaActiva,tipo,documentos,{fecha:fechaReferencia,moneda,agrupado,columnas:columnasVisibles,orden,filtros:[estado,anexoId?'Tercero: '+(terceros.find(t=>t.id===anexoId)?.nombre||'Selección actual'):'',desde?'Emisión desde '+desde:'',hasta?'hasta '+hasta:'',vencimiento!=='TODOS'?'Vencimiento: '+vencimiento:'',busqueda?'Buscar: '+busqueda:''].filter(Boolean).join(' · ')})}/>}
    <VentanaModal isOpen={!!seleccion} onClose={() => { if (!registrar.isPending) setSeleccion(null); }} titulo={cobrar ? 'Registrar cobranza' : 'Registrar pago'} ancho="sm">
      {seleccion && <form onSubmit={guardar} className="space-y-3 text-[12px]">
        <p className="font-medium">{seleccion.anexoNombre} · {seleccion.serie}-{seleccion.numero}</p>
        <p>Saldo: {seleccion.moneda} {importe(seleccion.saldo)}</p>
        <label className="block">Cuenta financiera<SelectorEmergente required value={cuentaId} onChange={e => {setCuentaId(e.target.value); setMedioManual('');}} className={`${control} block w-full mt-1`}>
          <option value="">Seleccione cuenta</option>{cuentasDisponibles.map(c => <option key={c.id} value={c.id}>{c.banco} · {c.numero} · {c.moneda}</option>)}</SelectorEmergente></label>
        {cuentas.error && <AvisoBanner variante="error">No se pudieron cargar las cuentas.</AvisoBanner>}
        {!cuentas.isLoading && !cuentas.error && !cuentasDisponibles.length && <AvisoBanner variante="aviso">Configure una cuenta financiera en {seleccion.moneda}.</AvisoBanner>}
        <div className="grid grid-cols-2 gap-3">
          <label>Fecha<input required type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={`${control} block w-full mt-1`} /></label>
          <label>Importe ({seleccion.moneda})<input required type="number" min="0.01" max={seleccion.saldo} step="0.01" value={monto} onChange={e => setMonto(e.target.value)} className={`${control} block w-full mt-1 text-right`} /></label>
        </div>
        {seleccion.moneda === 'USD' && <label className="block">Tipo de cambio<input required type="number" min="0.000001" step="0.000001" value={tc} onChange={e => setTc(e.target.value)} className={`${control} block w-full mt-1`} /></label>}
        <label className="block">Medio de pago · Tabla 1
          <SelectorEmergente aria-label="Medio de pago" value={medioPago} onChange={e=>setMedioManual(e.target.value)} className={control+' mt-1 w-full'}>
            {tablaSunat(1).map(o=><option key={o.codigo} value={o.codigo}>{o.codigo} · {o.descripcion}</option>)}
          </SelectorEmergente>
        </label>
        <label className="block">N.º de operación<input value={referencia} onChange={e => setReferencia(e.target.value)} className={`${control} block w-full mt-1`} /></label>
        {errorFormulario && <AvisoBanner variante="error">{errorFormulario}</AvisoBanner>}
        <div className="flex justify-end gap-2 pt-2 border-t border-black/10">
          <button type="button" disabled={registrar.isPending} onClick={() => setSeleccion(null)} className={control}>Cancelar</button>
          <button type="submit" disabled={registrar.isPending || !puedeRegistrar || !cuentaId} className={`${control.replace('bg-white','')} bg-[#1D1D1F] text-white disabled:opacity-40`}>{registrar.isPending ? 'Registrando…' : 'Registrar y contabilizar'}</button>
        </div>
      </form>}
    </VentanaModal>
  </div>;
}
