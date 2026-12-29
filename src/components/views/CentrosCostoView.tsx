import React, {useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {Pencil, List} from 'lucide-react';
import {apiClient} from '../../api/client';
import {useEmpresaPeriodo} from '../../context/EmpresaPeriodoContext';
import {BarraHerramientasLocal} from '../ui/BarraHerramientasLocal';
import {TablaDensa} from '../ui/TablaDensa';
import {VentanaModal} from '../ui/VentanaModal';
import {SelectorEmergente} from '../ui/SelectorEmergente';
import {useToast} from '../../context/ToastContext';

type Tipo='AREA'|'GRUPO'|'DETALLE';
interface Centro {
  id:string; codigo:string; descripcion:string; tipo:Tipo; superiorId:string|null; padre:string|null;
  cuentas:string; origen:string; destino:string|null; isActive:boolean;
}
interface Movimiento {
  id:string; periodo:string; numero:string; cuenta:string; nombre:string; subcodigo:string|null;
  descripcion:string|null; area:string|null; amarre:string|null; debe:number; haber:number; glosa:string;
}
interface Mayor { cantidad:number; neto:string; sin_regla:number; movimientos:Movimiento[] }
const nuevo:Centro={id:'',codigo:'',descripcion:'',tipo:'AREA',superiorId:null,padre:null,cuentas:'',origen:'TODOS',destino:null,isActive:true};
const niveles={AREA:'Grupo general (área)',GRUPO:'Tipo de gasto',DETALLE:'Regla de cuenta'};
const origenes:Record<string,string>={TODOS:'Todos',PLANILLA:'Planillas',HONORARIO:'Honorarios',COMPRA:'Compras'};
const campo='block w-full mt-1 px-2.5 py-2 border border-black/15 rounded-md bg-white';
const boton='px-3 py-1.5 border border-black/15 rounded-md bg-white hover:bg-gray-50 disabled:opacity-40';
const dinero=(valor:number|string)=>Number(valor).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const mensaje=(e:any)=>e?.response?.data?.error||e?.message||'No se pudo completar la operación.';
async function leer<T>(ruta:string):Promise<T>{const r=await apiClient.get(ruta);return r.data.data??r.data;}

export function CentrosCostoView(){
  const {empresaId,periodo}=useEmpresaPeriodo();
  return empresaId ? <Catalogo key={empresaId} empresa={empresaId} anio={periodo.slice(0,4)}/> : null;
}
function Catalogo({empresa,anio}:{empresa:string;anio:string}){
  const qc=useQueryClient(), toast=useToast();
  const ruta='/empresas/'+empresa+'/centros-costo';
  const [ficha,editar]=useState<Centro|null>(null),[guardando,guardarEstado]=useState(false);
  const [vista,cambiarVista]=useState<'catalogo'|'reglas'|'movimientos'>('catalogo');
  const [tipoGasto,filtrarGasto]=useState('');
  const [filtro,filtrar]=useState(''),[offset,paginar]=useState(0);
  const centros=useQuery({queryKey:['centrosCosto',empresa],queryFn:()=>leer<Centro[]>(ruta)});
  const mayor=useQuery({queryKey:['mayorCentros',empresa,anio,filtro,tipoGasto,offset],enabled:vista==='movimientos',
    queryFn:()=>leer<Mayor>(ruta+'/movimientos?anio='+anio+'&offset='+offset+(filtro?'&centro='+filtro:'')+(tipoGasto?'&grupo='+encodeURIComponent(tipoGasto):''))});
  const items=centros.data||[];
  function movimientos(id='',g=''){filtrar(id);filtrarGasto(g);paginar(0);cambiarVista('movimientos');}
  function actualizar(k:Partial<Centro>){editar(f=>f?{...f,...k}:null);}
  async function guardar(e:React.FormEvent){
    e.preventDefault();if(!ficha||guardando)return;guardarEstado(true);
    const {codigo,descripcion,tipo,superiorId,cuentas,origen,isActive}=ficha;
    try{
      const datos={codigo,descripcion,tipo,superiorId,cuentas,origen,isActive};
      if(ficha.id)await apiClient.put(ruta+'/'+ficha.id,datos);else await apiClient.post(ruta,datos);
      await Promise.all([qc.invalidateQueries({queryKey:['centrosCosto',empresa]}),qc.invalidateQueries({queryKey:['mayorCentros',empresa]}),
        qc.invalidateQueries({predicate:q=>q.queryKey.includes(empresa)&&q.queryKey.some(k=>typeof k==='string'&&/asiento|reporte|diario/i.test(k))})]);
      editar(null);toast.success('Centro guardado.');
    }catch(err){toast.error(mensaje(err));}finally{guardarEstado(false);}
  }
  const jerarquia=items.filter(c=>c.tipo==='AREA').sort((a,b)=>a.codigo.localeCompare(b.codigo)).flatMap(area=>[
    {codigo:area.codigo,nombre:area.descripcion,area,gasto:null as Centro|null,cuentas:'',destino:''},
    ...items.filter(c=>c.tipo==='GRUPO').sort((a,b)=>a.codigo.localeCompare(b.codigo)).map(g=>{
      const reglas=items.filter(c=>c.superiorId===g.id && c.isActive);
      return {codigo:area.codigo+'.'+g.codigo,nombre:g.descripcion,area,gasto:g,
        cuentas:[...new Set(reglas.flatMap(c=>c.cuentas.split(',')))].join(', '),
        destino:[...new Set(reglas.map(c=>c.destino||'Sin par configurado'))].join(' · ')};
    })
  ]);
  return <div className="space-y-3 bg-white text-black text-xs">
    <BarraHerramientasLocal tituloModulo="Centros de costo" onNuevo={()=>editar({...nuevo})} labelNuevo="Nuevo centro"
      onRefrescar={()=>{void centros.refetch();if(vista==='movimientos')void mayor.refetch();}}/>
    <nav className="flex gap-2" aria-label="Centros de costo">
      <button className={boton} aria-pressed={vista==='catalogo'} onClick={()=>cambiarVista('catalogo')}>Catálogo</button>
      <button className={boton} aria-pressed={vista==='reglas'} onClick={()=>cambiarVista('reglas')}>Reglas de cuentas</button>
      <button className={boton} aria-pressed={vista==='movimientos'} onClick={()=>movimientos()}>Contabilidad registrada · {anio}</button>
    </nav>
    {vista==='catalogo'?<TablaDensa datos={jerarquia} cargando={centros.isLoading} mensajeError={centros.error?mensaje(centros.error):null} rowKey={r=>r.area.id+':'+(r.gasto?.id||'')} columnas={[
      {key:'codigo',header:'Código',render:r=><strong className={'font-mono '+(r.gasto?'pl-5':'')}>{r.codigo}</strong>},
      {key:'nombre',header:'Centro de costo',render:r=>r.gasto?<span className="pl-4">{r.nombre}</span>:<strong>{r.nombre}</strong>},
      {key:'nivel',header:'Nivel',render:r=>r.gasto?'Subcódigo':'Grupo general'},
      {key:'cuentas',header:'Cuentas de origen',render:r=>r.cuentas||'—'},
      {key:'destino',header:'Destino del plan (Debe / Haber)',render:r=>r.destino||'—'},
      {key:'estado',header:'Estado',render:r=>r.area.isActive && (r.gasto?.isActive??true)?'Activo':'Inactivo'},
      {key:'ver',header:'Acciones',render:r=><div className="flex gap-3">
        <button title={r.gasto?'Editar tipo de gasto compartido':'Editar grupo general'} aria-label={'Editar '+r.codigo} onClick={()=>editar(r.gasto||r.area)}><Pencil size={15}/></button>
        <button aria-label={'Movimientos de '+r.codigo} title="Ver movimientos" onClick={()=>movimientos(r.area.id,r.gasto?.codigo)}><List size={16}/></button></div>}
    ]}/>:vista==='reglas'?<TablaDensa datos={items.filter(c=>c.tipo!=='AREA')} rowKey={c=>c.id} cargando={centros.isLoading} mensajeError={centros.error?mensaje(centros.error):null}
      columnas={[
        {key:'codigo',header:'Código',render:c=><strong className={'font-mono '+(c.tipo==='DETALLE'?'pl-4':'')}>{c.codigo}</strong>},
        {key:'descripcion',header:'Centro de costo',render:c=>c.descripcion},
        {key:'tipo',header:'Nivel',render:c=>niveles[c.tipo]},
        {key:'cuentas',header:'Cuentas de origen',render:c=><span className="font-mono">{c.cuentas||'—'}</span>},
        {key:'origen',header:'Registro',render:c=>c.tipo==='DETALLE'?origenes[c.origen]:'—'},
        {key:'destino',header:'Destino del plan (Debe / Haber)',render:c=>c.tipo==='DETALLE'?c.destino||'Sin par configurado':'—'},
        {key:'isActive',header:'Estado',render:c=>c.isActive?'Activo':'Inactivo'},
        {key:'acciones',header:'Acciones',render:c=><div className="flex gap-3">
          <button title={'Editar '+c.codigo} aria-label={'Editar '+c.codigo} onClick={()=>editar({...c})}><Pencil size={15}/></button>
          <button title={'Movimientos de '+c.codigo} aria-label={'Movimientos de '+c.codigo} onClick={()=>movimientos(c.id)}><List size={16}/></button>
        </div>}
      ]}/>:<>
      <div className="flex gap-3 items-center"><SelectorEmergente aria-label="Filtrar por centro" className={boton} value={filtro} onChange={e=>movimientos(e.target.value)}>
        <option value="">Todos los centros</option>{items.map(c=><option key={c.id} value={c.id}>{c.codigo} · {c.descripcion}</option>)}</SelectorEmergente>
        {mayor.data&&<span>{mayor.data.cantidad} líneas · Gasto neto S/ {dinero(mayor.data.neto)} · {mayor.data.sin_regla} sin subcódigo</span>}</div>
      <TablaDensa datos={mayor.data?.movimientos||[]} rowKey={m=>m.id} cargando={mayor.isLoading} mensajeError={mayor.error?mensaje(mayor.error):null} columnas={[
        {key:'periodo',header:'Período',render:m=>m.periodo},{key:'numero',header:'Asiento',render:m=>m.numero},
        {key:'cuenta',header:'Cuenta de origen',render:m=>m.cuenta+' · '+m.nombre},
        {key:'subcodigo',header:'Subcódigo aplicado',render:m=>m.subcodigo?m.area+'.'+m.subcodigo+' · '+m.descripcion:'Sin regla'},
        {key:'area',header:'Área registrada',render:m=>m.area||'—'},
        {key:'debe',header:'Debe S/',align:'right',render:m=>dinero(m.debe)},{key:'haber',header:'Haber S/',align:'right',render:m=>dinero(m.haber)},
        {key:'amarre',header:'Destino contabilizado (cuenta · asiento)',render:m=>m.amarre||'Sin destino vinculado'},
      ]}/>
      <div className="flex gap-3 items-center"><button className={boton} disabled={!offset} onClick={()=>paginar(Math.max(0,offset-100))}>Anterior</button>
        <span>Página {1+offset/100}</span><button className={boton} disabled={!mayor.data||offset+100>=mayor.data.cantidad} onClick={()=>paginar(offset+100)}>Siguiente</button></div>
    </>}
    <VentanaModal isOpen={!!ficha} onClose={()=>{if(!guardando)editar(null);}} titulo={ficha?.id?'Editar centro de costo':'Nuevo centro de costo'} ancho="md">
      {ficha&&<form onSubmit={guardar} className="space-y-3 text-xs">
        {ficha.tipo!=='AREA'&&<p>Esta regla de gasto se comparte entre los grupos generales.</p>}
        <label className="block">Nivel<SelectorEmergente className={campo} value={ficha.tipo} disabled={!!ficha.id} onChange={e=>actualizar({tipo:e.target.value as Tipo,superiorId:null,cuentas:'',origen:'TODOS',codigo:''})}>
          {Object.entries(niveles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</SelectorEmergente></label>
        {ficha.tipo==='DETALLE'&&<label className="block">Tipo de gasto<SelectorEmergente value={ficha.superiorId||''} className={campo}
          onChange={e=>{const p=items.find(c=>c.id===e.target.value);actualizar({superiorId:p?.id||null,codigo:p?p.codigo+'.'+(ficha.codigo.split('.')[1]||''):''});}}>
          <option value="">Seleccione un tipo de gasto</option>{items.filter(c=>c.tipo==='GRUPO').map(c=><option key={c.id} value={c.id}>{c.codigo} · {c.descripcion}</option>)}</SelectorEmergente></label>}
        <div className="grid grid-cols-[1fr_2fr] gap-2"><label>Código<input required maxLength={20} className={campo} value={ficha.codigo} onChange={e=>actualizar({codigo:e.target.value.toUpperCase()})}/></label>
          <label>Descripción<input required maxLength={120} className={campo} value={ficha.descripcion} onChange={e=>actualizar({descripcion:e.target.value})}/></label></div>
        {ficha.tipo==='DETALLE'&&<>
          <label className="block">Cuentas o prefijos PCGE<input required className={campo} placeholder="Ej. 6211, 6212" value={ficha.cuentas} onChange={e=>actualizar({cuentas:e.target.value})}/></label>
          <label className="block">Registro de origen<SelectorEmergente className={campo} value={ficha.origen} onChange={e=>actualizar({origen:e.target.value})}>
            {Object.entries(origenes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</SelectorEmergente></label>
        </>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={ficha.isActive} onChange={e=>actualizar({isActive:e.target.checked})}/>Activo</label>
        <div className="flex justify-end gap-2"><button type="button" className={boton} onClick={()=>editar(null)} disabled={guardando}>Cancelar</button>
          <button className="px-4 py-2 rounded-md bg-black text-white" disabled={guardando}>{guardando?'Guardando…':'Guardar'}</button></div>
      </form>}
    </VentanaModal>
  </div>;
}
