import React, { useEffect, useState } from 'react';
import type { EmpresaCliente } from '../../types';
import type { ActivoFijoModel } from '../../api/activosKardexApi';
import type { CuentaRegistroActivo, DatosFichaActivo } from '../../../shared/activosFijos';
import { useActivosFijos, useRegistrarActivoFijo, useRegistroActivosDiario, useActualizarActivoFijo } from '../../hooks/useActivosKardex';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import { FichaActivoFormulario, CATEGORIAS_ACTIVO } from '../activos/FichaActivoFormulario';
import { LibroInventariosBoton, campoInventario, importeInventario } from './LibroInventariosBoton';

export function ActivosFijosView({ empresa, periodo }: { empresa: EmpresaCliente; periodo: string }) {
  const consulta = useActivosFijos(empresa.id);
  const registro = useRegistroActivosDiario(empresa.id,periodo);
  const crear = useRegistrarActivoFijo(empresa.id);
  const actualizar = useActualizarActivoFijo(empresa.id);
  const { rolEnEmpresa } = useEmpresaPeriodo();
  const [abierto,setAbierto] = useState(false);
  const [vista,setVista] = useState('cuentas');
  const [busqueda,setBusqueda] = useState('');
  const [anio,setAnio] = useState(periodo.slice(0,4));
  const [error,setError] = useState('');
  const [grupo,setGrupo] = useState<CuentaRegistroActivo>();
  const [fichaId,setFichaId] = useState('');
  const soloLectura = /AUDITOR/.test(rolEnEmpresa || '');
  const puedeEditar = /ADMIN|CONTADOR/.test(rolEnEmpresa || '');
  const listo = registro.isSuccess && consulta.isSuccess && !registro.isFetching && !consulta.isFetching && !registro.isError && !consulta.isError;
  const pendiente = crear.isPending || actualizar.isPending;
  useEffect(()=>{setAbierto(false);setGrupo(undefined);setFichaId('');setAnio(periodo.slice(0,4));},[empresa.id,periodo]);
  const fichas = consulta.data || [];
  const activa = fichas.find(a=>a.id===fichaId);
  const q = busqueda.trim().toLowerCase();
  const cuentas = listo ? registro.data.cuentas.filter(c=>`${c.grupo} ${c.nombre} ${c.cuentasActivo.map(a=>a.codigo+' '+a.nombre).join(' ')}`.toLowerCase().includes(q)) : [];
  const visibles = listo ? fichas.filter(a=>`${a.codigoActivo} ${a.descripcion} ${a.cuentaActivoPCGE} ${a.seriePlaca || ''}`.toLowerCase().includes(q)) : [];
  const abrir = (cuenta?: CuentaRegistroActivo, ficha?: ActivoFijoModel) => {
    if (!listo) return;
    setError('');setGrupo(cuenta);
    const vinculadas = cuenta ? fichas.filter(f=>f.cuentaActivoPCGE.slice(0,3)===cuenta.grupo) : [];
    setFichaId(ficha?.id || (puedeEditar && vinculadas.length===1 ? vinculadas[0].id : ''));
    setAbierto(true);
  };
  const guardar = async (datos: DatosFichaActivo) => {
    setError('');
    try {
      if (activa) await actualizar.mutateAsync({id:activa.id,datos:{...datos,version:activa.version!}});
      else await crear.mutateAsync(datos);
      setAbierto(false);
    } catch (err) {setError((err as Error).message);}
  };
  const fallo = registro.error?.message || consulta.error?.message;
  const fichasGrupo = grupo ? fichas.filter(f=>f.cuentaActivoPCGE.slice(0,3)===grupo.grupo) : [];
  return <div className="bg-white h-full flex flex-col">
    <BarraHerramientasLocal titulo="Activos fijos" subtitulo={`${empresa.razonSocial} · Corte ${registro.data?.periodo || periodo}`}
      onRefrescar={()=>{void consulta.refetch();void registro.refetch();}}
      onNuevo={soloLectura || !listo ? undefined : ()=>abrir()} labelNuevo="Registrar activo"
      derecha={<div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-[12px]">Ejercicio
          <input aria-label="Ejercicio del formato 7.1" className="h-8 w-20 rounded-md border border-black/15 px-2" inputMode="numeric" maxLength={4} value={anio} onChange={e=>setAnio(e.target.value)} />
        </label>
        <LibroInventariosBoton empresaId={empresa.id} ruc={empresa.ruc} formato="7.1" periodo={anio} disabled={!listo || !/^\d{4}$/.test(anio)} />
      </div>} />
    <div className="px-3 pb-3 space-y-3 overflow-auto">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-[12px]">Vista<SelectorEmergente aria-label="Vista del registro de activos" value={vista} onChange={e=>setVista(e.target.value)} className={`${campoInventario} min-w-44`}><option value="cuentas">Cuentas del Diario</option><option value="fichas">Fichas de activos</option></SelectorEmergente></label>
        <label className="text-[12px] flex-1 max-w-sm">Buscar<input aria-label="Buscar activo" className={campoInventario} placeholder="Cuenta, activo, código o serie" value={busqueda} onChange={e=>setBusqueda(e.target.value)} /></label>
      </div>
      {!listo ? <AvisoBanner variante={fallo?'error':'info'} role={fallo?'alert':'status'}>{fallo || 'Consultando movimientos contables y fichas de la empresa…'}</AvisoBanner> : <>
        {vista==='cuentas' ? <>
          <p className="text-[12px] text-[#6E6E73]">Carga automática desde los movimientos contabilizados de la cuenta 33 y su depreciación. Complete las fichas físicas desde Configurar.</p>
          <TablaDensa datos={cuentas} rowKey={c=>c.grupo} mensajeVacio={q?'No hay cuentas que coincidan.':'No hay movimientos de activos fijos ni fichas al corte seleccionado.'}
            columnas={[
              {key:'grupo',header:'Cuenta / Activo',width:'280px',render:c=><div><strong>{c.grupo} · {c.nombre}</strong><div className="text-[#6E6E73]">{c.cuentasActivo.map(a=>a.codigo).join(' · ') || 'Ficha sin movimiento al corte'}</div></div>},
              {key:'cuentasDepreciacion',header:'Depreciación acumulada',render:c=>c.cuentasDepreciacion.map(d=>d.codigo).join(' · ') || 'Sin movimiento'},
              {key:'costoContable',header:'Costo S/',numeric:true,render:c=>importeInventario(c.costoContable)},
              {key:'depreciacionContable',header:'Depreciación S/',numeric:true,render:c=>c.depreciacionContable===null?'Compartida':importeInventario(c.depreciacionContable)},
              {key:'netoContable',header:'Neto S/',numeric:true,render:c=>c.netoContable===null?'Por revisar':importeInventario(c.netoContable)},
              {key:'cantidadFichas',header:'Fichas',render:c=><span>{c.cantidadFichas}{c.diferenciaCosto!==0&&<span className="block text-amber-800">{c.diferenciaCosto>0?'Por detallar':'Exceso en fichas'} S/ {importeInventario(Math.abs(c.diferenciaCosto))}</span>}</span>},
              ...(!soloLectura ? [{key:'configurar',header:'',render:(c:CuentaRegistroActivo)=><button type="button" className="underline underline-offset-2" onClick={()=>abrir(c)}>Configurar</button>}] : []),
            ]}
            totales={{grupo:'TOTAL EMPRESA',costoContable:importeInventario(registro.data.totales.costo),depreciacionContable:importeInventario(registro.data.totales.depreciacion),netoContable:importeInventario(registro.data.totales.neto)}} />
          {registro.data.depreciacionesSinAsignar.length>0 && <AvisoBanner variante="info">Depreciaciones pendientes de vincular: {registro.data.depreciacionesSinAsignar.map(c=>`${c.codigo} (S/ ${importeInventario(c.saldo)})`).join('; ')}. Seleccione su cuenta en la ficha correspondiente.</AvisoBanner>}
          {cuentas.some(c=>c.depreciacionCompartida) && <AvisoBanner variante="info">Hay depreciación compartida por más de una cuenta de activo. El total se cuenta una sola vez; revise la distribución en las fichas.</AvisoBanner>}
        </> : <TablaDensa datos={visibles} rowKey={a=>a.id} mensajeVacio={q?'Ningún activo coincide con la búsqueda.':'Aún no hay fichas. Configure las cuentas detectadas en el Diario.'} columnas={[
          {key:'codigoActivo',header:'Código'},
          {key:'descripcion',header:'Activo',render:a=><div><strong>{a.descripcion}</strong>{a.seriePlaca&&<div className="text-[#6E6E73]">{a.seriePlaca}</div>}</div>},
          {key:'categoria',header:'Categoría',render:a=>CATEGORIAS_ACTIVO[a.categoria]},
          {key:'cuentaActivoPCGE',header:'Cuenta'},
          {key:'cuentaDepreciacionPCGE',header:'Depreciación',render:a=>a.depreciable===false?'No aplica':a.cuentaDepreciacionPCGE},
          {key:'valorAdquisicionSoles',header:'Costo S/',numeric:true,render:a=>importeInventario(a.valorAdquisicionSoles)},
          {key:'depreciacionAcumuladaFinanciera',header:'Acumulada S/',numeric:true,render:a=>importeInventario(a.depreciacionAcumuladaFinanciera)},
          {key:'valorNetoEnLibrosFinanciero',header:'Neto S/',numeric:true,render:a=>importeInventario(a.valorNetoEnLibrosFinanciero)},
          ...(puedeEditar?[{key:'editar',header:'',render:(a:ActivoFijoModel)=><button type="button" className="underline underline-offset-2" onClick={()=>abrir(registro.data.cuentas.find(c=>c.grupo===a.cuentaActivoPCGE.slice(0,3)),a)}>Configurar</button>}]:[]),
        ]} />}
      </>}
    </div>
    <VentanaModal isOpen={abierto} onClose={()=>!pendiente&&setAbierto(false)} titulo={activa?'Configurar activo fijo':'Completar ficha de activo'} ancho="lg">
      {abierto && registro.data && <>
        {puedeEditar && fichasGrupo.length>0 && <label className="block text-[12px] mb-4">Ficha<SelectorEmergente aria-label="Ficha del activo" className={campoInventario} disabled={pendiente} value={fichaId} onChange={e=>{setFichaId(e.target.value);setError('');}}><option value="">Nueva ficha</option>{fichasGrupo.map(f=><option key={f.id} value={f.id}>{f.codigoActivo} · {f.descripcion}</option>)}</SelectorEmergente></label>}
        <FichaActivoFormulario key={`${empresa.id}:${grupo?.grupo || ''}:${fichaId}`} activo={activa} grupo={grupo} registro={registro.data} fichas={fichas} pendiente={pendiente} error={error} guardar={guardar} cancelar={()=>setAbierto(false)} />
      </>}
    </VentanaModal>
  </div>;
}
