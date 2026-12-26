import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useEffect, useState } from 'react';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useCuentasFinancieras, useCrearCuentaFinanciera } from '../../hooks/useTesoreriaPlanilla';
import { useCuentasContablesDisponiblesV2 } from '../../hooks/useConciliacionV2';
import { VentanaModal } from '../ui/VentanaModal';
import { TablaDensa } from '../ui/TablaDensa';
import { AvisoBanner } from '../ui/AvisoBanner';

const campo = 'block w-full h-8 px-2 border border-black/10 rounded-md mt-1 bg-white';
export function BotonCuentasFinancieras() {
  const { empresaId, rolEnEmpresa } = useEmpresaPeriodo();
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<'BANCO'|'CAJA'|'DETRACCIONES_BN'>('BANCO');
  const [moneda, setMoneda] = useState<'PEN'|'USD'>('PEN');
  const [banco, setBanco] = useState(''), [numero, setNumero] = useState(''), [codigo, setCodigo] = useState(''), [saldo, setSaldo] = useState('0');
  const cuentas = useCuentasFinancieras(empresaId || '');
  const puedeEditar = rolEnEmpresa !== 'AUDITOR';
  const contables = useCuentasContablesDisponiblesV2(empresaId, abierto && puedeEditar);
  const crear = useCrearCuentaFinanciera(empresaId || '');
  useEffect(() => { setAbierto(false); setBanco(''); setNumero(''); setCodigo(''); setSaldo('0'); crear.reset(); }, [empresaId]);
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (crear.isPending) return;
    try {
      await crear.mutateAsync({tipo,moneda,banco:banco.trim(),numero:numero.trim(),cuentaContableCodigo:codigo,saldoInicial:Number(saldo),activa:true});
      setBanco('');setNumero('');setCodigo('');setSaldo('0');
    } catch { /* El formulario conserva los datos y muestra el error de la mutación. */ }
  };
  return <>
    <button type="button" className="h-8 px-3 border border-black/10 rounded-md text-[12px] hover:bg-black/[0.04]" onClick={() => { crear.reset();setAbierto(true); }}>Cuentas financieras</button>
    <VentanaModal isOpen={abierto} onClose={() => { if (!crear.isPending) setAbierto(false); }} titulo="Cuentas financieras" ancho="lg">
      <div className="space-y-4 text-[12px]">
        <TablaDensa datos={cuentas.data || []} rowKey={c=>c.id} cargando={cuentas.isLoading} mensajeError={cuentas.error?.message} columnas={[
          {key:'cuenta',header:'Cuenta',render:c=><div><div className="font-medium">{c.banco}</div><div className="text-[11px] text-[#6E6E73]">{c.numero}{c.cuentaContableCodigo ? ` · ${c.cuentaContableCodigo}` : ''}</div></div>}, {key:'moneda',header:'Moneda'},
          {key:'saldoActual',header:'Saldo',numeric:true,render:c=>Number(c.saldoActual).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2})}
        ]}/>
        {puedeEditar && <form onSubmit={guardar} className="space-y-3 border-t border-black/10 pt-3">
          <h3 className="font-medium">Nueva cuenta</h3>
          <div className="grid grid-cols-2 gap-3">
            <label>Tipo<SelectorEmergente className={campo} value={tipo} onChange={e=>setTipo(e.target.value as typeof tipo)}><option value="BANCO">Banco</option><option value="CAJA">Caja</option><option value="DETRACCIONES_BN">Detracciones</option></SelectorEmergente></label>
            <label>Moneda<SelectorEmergente className={campo} value={moneda} onChange={e=>setMoneda(e.target.value as typeof moneda)}><option value="PEN">Soles</option><option value="USD">Dólares</option></SelectorEmergente></label>
            <label>Banco / nombre<input required maxLength={100} className={campo} value={banco} onChange={e=>setBanco(e.target.value)} /></label>
            <label>Número<input required maxLength={50} className={campo} value={numero} onChange={e=>setNumero(e.target.value)} /></label>
            <label>Cuenta contable<SelectorEmergente required className={campo} value={codigo} onChange={e=>setCodigo(e.target.value)}><option value="">Seleccione cuenta</option>{(contables.data || []).map(c=><option key={c.id} value={c.codigo}>{c.codigo} · {c.nombre}</option>)}</SelectorEmergente></label>
            <label>Saldo inicial<input required type="number" step="0.01" className={campo} value={saldo} onChange={e=>setSaldo(e.target.value)} /></label>
          </div>
          {contables.error && <AvisoBanner variante="error">No se pudo cargar el plan contable.</AvisoBanner>}
          {crear.error && <AvisoBanner variante="error">{crear.error.message}</AvisoBanner>}
          <div className="flex justify-end gap-2"><button type="button" disabled={crear.isPending} onClick={()=>setAbierto(false)} className="h-8 px-3 border border-black/10 rounded-md">Cerrar</button><button type="submit" disabled={crear.isPending || !codigo} className="h-8 px-3 bg-[#1D1D1F] text-white rounded-md disabled:opacity-40">{crear.isPending?'Guardando…':'Guardar cuenta'}</button></div>
        </form>}
      </div>
    </VentanaModal>
  </>;
}
