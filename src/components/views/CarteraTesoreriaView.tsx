import React, { useEffect, useMemo, useState } from 'react';
import Decimal from 'decimal.js';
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

interface DocumentoCartera {
  id: string; anexoId: string; anexoRuc: string; anexoNombre: string; serie: string; numero: string;
  fechaEmision: string; fechaVencimiento: string; moneda: 'PEN'|'USD'; importeOriginal: number; saldo: number;
}
const control = 'h-8 px-2.5 border border-black/10 rounded-md bg-white text-[12px] focus:outline-none focus:ring-1 focus:ring-black/30';
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
const importe = (n: number) => Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function CarteraTesoreriaView({ tipo }: { tipo: 'CXC'|'CXP' }) {
  const { empresaId, rolEnEmpresa, isPeriodoCerrado } = useEmpresaPeriodo();
  const { success } = useToast();
  const cobrar = tipo === 'CXC';
  const [moneda, setMoneda] = useState<'PEN'|'USD'>('PEN');
  const [estado, setEstado] = useState('PENDIENTES');
  const [busqueda, setBusqueda] = useState('');
  const [seleccion, setSeleccion] = useState<DocumentoCartera|null>(null);
  const [cuentaId, setCuentaId] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [monto, setMonto] = useState('');
  const [tc, setTc] = useState('');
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
  useEffect(() => { setSeleccion(null); setErrorFormulario(''); }, [empresaId, tipo]);
  const documentos = useMemo(() => (consulta.data || []).filter(d => d.moneda === moneda &&
    (estado === 'TODOS' || (estado === 'PENDIENTES' ? d.saldo > 0 : d.saldo <= 0)) &&
    `${d.anexoRuc} ${d.anexoNombre} ${d.serie}-${d.numero}`.toLowerCase().includes(busqueda.toLowerCase())), [consulta.data, moneda, estado, busqueda]);
  const cuentasDisponibles = (cuentas.data || []).filter(c => c.activa && c.tipo !== 'DETRACCIONES_BN' && c.moneda === seleccion?.moneda);
  const simbolo = moneda === 'PEN' ? 'S/' : 'US$';
  const puedeRegistrar = rolEnEmpresa !== 'AUDITOR' && !isPeriodoCerrado;
  const sumar = (docs: DocumentoCartera[]) => docs.reduce((n,d) => n.plus(d.saldo),new Decimal(0)).toNumber();
  const saldo = sumar(documentos);
  const vencido = sumar(documentos.filter(d => d.fechaVencimiento && String(d.fechaVencimiento).slice(0,10) < hoy()));
  const fechaTexto = (s: string) => s ? String(s).slice(0,10).split('-').reverse().join('/') : '—';
  const abrir = (d: DocumentoCartera) => {
    setSeleccion(d); setMonto(String(d.saldo)); setFecha(hoy()); setCuentaId(''); setTc(''); setReferencia(''); setErrorFormulario(''); registrar.reset();
  };
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seleccion || registrar.isPending) return;
    setErrorFormulario('');
    if (!(Number(monto) > 0) || Number(monto) > seleccion.saldo) { setErrorFormulario('El importe debe ser mayor a cero y no superar el saldo.'); return; }
    if (!cuentasDisponibles.some(c => c.id === cuentaId)) { setErrorFormulario('Seleccione una cuenta de la misma moneda.'); return; }
    try {
      await registrar.mutateAsync({ periodoId: fecha.slice(0,7), fecha, cuentaFinancieraId: cuentaId,
        tipo: cobrar ? 'INGRESO' : 'EGRESO', medioPago: cuentasDisponibles.find(c => c.id === cuentaId)?.tipo === 'CAJA' ? '008' : '003', numeroOperacion: referencia || undefined,
        moneda: seleccion.moneda, tipoCambio: seleccion.moneda === 'USD' ? Number(tc) : 1,
        anexoId: seleccion.anexoId, importe: Number(monto),
        glosa: `${cobrar ? 'Cobranza' : 'Pago'} ${seleccion.serie}-${seleccion.numero} ${seleccion.anexoNombre}`,
        aplicaciones: [{ documentoId: seleccion.id, importeAplicado: Number(monto) }] });
      setSeleccion(null); success(cobrar ? 'Cobranza registrada.' : 'Pago registrado.');
    } catch (err: any) { setErrorFormulario(err.message || 'No se pudo registrar la operación.'); }
  };
  return <div className="flex flex-col h-full bg-white">
    <BarraHerramientasLocal titulo={cobrar ? 'Cuentas por cobrar' : 'Cuentas por pagar'} onRefrescar={() => { void consulta.refetch(); }} derecha={<BotonCuentasFinancieras />} />
    <div className="px-3 pb-3 space-y-3 overflow-auto">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[180px] text-[11px] text-[#6E6E73]">Buscar
          <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="RUC, nombre o comprobante" className={`${control} block w-full mt-1`} /></label>
        <label className="text-[11px] text-[#6E6E73]">Estado<select value={estado} onChange={e => setEstado(e.target.value)} className={`${control} block mt-1`}>
          <option value="PENDIENTES">Pendientes</option><option value="CANCELADOS">Cancelados</option><option value="TODOS">Todos</option></select></label>
        <label className="text-[11px] text-[#6E6E73]">Moneda<select value={moneda} onChange={e => setMoneda(e.target.value as 'PEN'|'USD')} className={`${control} block mt-1`}>
          <option value="PEN">Soles</option><option value="USD">Dólares</option></select></label>
      </div>
      <TablaDensa datos={documentos} rowKey={d => d.id} cargando={consulta.isLoading} mensajeError={consulta.error?.message}
        columnas={[
          { key: 'anexoRuc', header: 'Documento', width: '110px' },
          { key: 'anexoNombre', header: cobrar ? 'Cliente' : 'Proveedor' },
          { key: 'comprobante', header: 'Comprobante', render: d => `${d.serie}-${d.numero}` },
          { key: 'fechaEmision', header: 'Emisión', render: d => fechaTexto(d.fechaEmision) },
          { key: 'fechaVencimiento', header: 'Vencimiento', render: d => <span className={d.saldo > 0 && String(d.fechaVencimiento).slice(0,10) < hoy() ? 'text-red-700' : ''}>{fechaTexto(d.fechaVencimiento)}</span> },
          { key: 'importeOriginal', header: `Importe ${simbolo}`, numeric: true, render: d => importe(d.importeOriginal) },
          { key: 'saldo', header: `Saldo ${simbolo}`, numeric: true, render: d => <strong>{importe(d.saldo)}</strong> },
          { key: 'accion', header: '', width: '110px', render: d => d.saldo > 0 ? <button type="button" disabled={!puedeRegistrar} onClick={() => abrir(d)} className={`${control} disabled:opacity-40`}>{cobrar ? 'Cobrar' : 'Pagar'}</button> : 'Cancelado' }
        ]} />
      {!consulta.error && !consulta.isLoading && <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-[#6E6E73]">
        <span>{documentos.length} documentos</span><span>Pendiente: {simbolo} {importe(saldo)}</span><span>Vencido: {simbolo} {importe(vencido)}</span>
      </div>}
    </div>
    <VentanaModal isOpen={!!seleccion} onClose={() => { if (!registrar.isPending) setSeleccion(null); }} titulo={cobrar ? 'Registrar cobranza' : 'Registrar pago'} ancho="sm">
      {seleccion && <form onSubmit={guardar} className="space-y-3 text-[12px]">
        <p className="font-medium">{seleccion.anexoNombre} · {seleccion.serie}-{seleccion.numero}</p>
        <p>Saldo: {seleccion.moneda} {importe(seleccion.saldo)}</p>
        <label className="block">Cuenta financiera<select required value={cuentaId} onChange={e => setCuentaId(e.target.value)} className={`${control} block w-full mt-1`}>
          <option value="">Seleccione cuenta</option>{cuentasDisponibles.map(c => <option key={c.id} value={c.id}>{c.banco} · {c.numero} · {c.moneda}</option>)}</select></label>
        {cuentas.error && <AvisoBanner variante="error">No se pudieron cargar las cuentas.</AvisoBanner>}
        {!cuentas.isLoading && !cuentas.error && !cuentasDisponibles.length && <AvisoBanner variante="aviso">Configure una cuenta financiera en {seleccion.moneda}.</AvisoBanner>}
        <div className="grid grid-cols-2 gap-3">
          <label>Fecha<input required type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={`${control} block w-full mt-1`} /></label>
          <label>Importe ({seleccion.moneda})<input required type="number" min="0.01" max={seleccion.saldo} step="0.01" value={monto} onChange={e => setMonto(e.target.value)} className={`${control} block w-full mt-1 text-right`} /></label>
        </div>
        {seleccion.moneda === 'USD' && <label className="block">Tipo de cambio<input required type="number" min="0.000001" step="0.000001" value={tc} onChange={e => setTc(e.target.value)} className={`${control} block w-full mt-1`} /></label>}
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
