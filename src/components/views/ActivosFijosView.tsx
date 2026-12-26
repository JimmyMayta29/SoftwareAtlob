import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { EmpresaCliente } from '../../types';
import { useActivosFijos, useRegistrarActivoFijo } from '../../hooks/useActivosKardex';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { LibroInventariosBoton, botonInventario, botonPrincipalInventario, campoInventario, importeInventario } from './LibroInventariosBoton';

const categorias = {
  EDIFICIOS: 'Edificaciones', VEHICULOS: 'Vehículos', MAQUINARIA: 'Maquinaria',
  EQUIPOS_COMPUTO: 'Equipos de cómputo', MUEBLES_ENSERES: 'Muebles y enseres', OTROS: 'Otros'
};

export function ActivosFijosView({ empresa, periodo }: { empresa: EmpresaCliente; periodo: string }) {
  const consulta = useActivosFijos(empresa.id);
  const guardar = useRegistrarActivoFijo(empresa.id);
  const { rolEnEmpresa } = useEmpresaPeriodo();
  const [abierto,setAbierto] = useState(false);
  const [busqueda,setBusqueda] = useState('');
  const [moneda,setMoneda] = useState('PEN');
  const [anio,setAnio] = useState(periodo.slice(0,4));
  const [error,setError] = useState('');
  const activos = (consulta.data || []).filter(a =>
    `${a.codigoActivo} ${a.descripcion} ${a.seriePlaca || ''}`.toLowerCase().includes(busqueda.trim().toLowerCase()));
  const registrar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const f = new FormData(e.currentTarget);
    const texto = (campo: string) => String(f.get(campo) || '').trim();
    const numero = (campo: string) => Number(texto(campo));
    try {
      await guardar.mutateAsync({
        codigoActivo:texto('codigo'),descripcion:texto('descripcion'),categoria:texto('categoria'),
        fechaAdquisicion:texto('adquisicion'),fechaInicioUso:texto('uso'),moneda,
        valorAdquisicion:numero('valor'),tipoCambio:moneda === 'USD' ? numero('cambio') : undefined,
        vidaUtilMesesFinanciera:numero('vida'),tasaDepreciacionTributariaAnual:texto('tasa') ? numero('tasa') : undefined,
        marca:texto('marca') || undefined,modelo:texto('modelo') || undefined,seriePlaca:texto('serie') || undefined
      });
      setAbierto(false);
    } catch (err) { setError((err as Error).message); }
  };
  return <div className="bg-white">
    <BarraHerramientasLocal titulo="Activos fijos" onRefrescar={() => void consulta.refetch()}
      onNuevo={rolEnEmpresa === 'AUDITOR' ? undefined : () => { setError('');setMoneda('PEN');setAbierto(true); }} labelNuevo="Registrar activo"
      derecha={<div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-[12px]">Ejercicio
          <input className="h-8 w-20 rounded-md border border-black/15 px-2" inputMode="numeric" maxLength={4} value={anio} onChange={e => setAnio(e.target.value)} />
        </label>
        <LibroInventariosBoton empresaId={empresa.id} ruc={empresa.ruc} formato="7.1" periodo={anio} disabled={!/^\d{4}$/.test(anio)} />
      </div>} />
    <div className="px-3 pb-3 space-y-3">
      <input aria-label="Buscar activo" className={`${campoInventario} max-w-sm`} placeholder="Buscar por código, activo o serie" value={busqueda} onChange={e => setBusqueda(e.target.value)} />
      <TablaDensa datos={activos} rowKey={a => a.id} cargando={consulta.isLoading} mensajeError={consulta.error?.message}
        mensajeVacio={busqueda ? 'Ningún activo coincide con la búsqueda.' : 'Aún no hay activos registrados.'}
        columnas={[
          {key:'codigoActivo',header:'Código'},
          {key:'descripcion',header:'Activo',render:a => <div><strong>{a.descripcion}</strong>{a.seriePlaca && <div className="text-[#6E6E73]">{a.seriePlaca}</div>}</div>},
          {key:'categoria',header:'Categoría',render:a=>categorias[a.categoria]},
          {key:'cuentaActivoPCGE',header:'Cuenta'},
          {key:'fechaInicioUso',header:'Inicio de uso'},
          {key:'valorAdquisicionSoles',header:'Costo S/',numeric:true,render:a=>importeInventario(a.valorAdquisicionSoles)},
          {key:'valorNetoEnLibrosFinanciero',header:'Neto contable S/',numeric:true,render:a=>importeInventario(a.valorNetoEnLibrosFinanciero)},
          {key:'estado',header:'Estado',render:a=>a.estado === 'DEPRECIADO_TOTAL' ? 'Depreciado' : a.estado === 'BAJA' ? 'Baja' : 'Activo'}
        ]} />
    </div>
    <VentanaModal isOpen={abierto} onClose={() => !guardar.isPending && setAbierto(false)} titulo="Registrar activo fijo" ancho="lg">
      <form onSubmit={registrar} className="space-y-3 text-[12px]">
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Código<input required maxLength={50} name="codigo" className={campoInventario} /></label>
          <label className="sm:col-span-2">Descripción<input required maxLength={255} name="descripcion" className={campoInventario} /></label>
          <label>Categoría<SelectorEmergente name="categoria" className={campoInventario}>{Object.entries(categorias).map(([v,t])=><option key={v} value={v}>{t}</option>)}</SelectorEmergente></label>
          <label>Fecha de adquisición<input required type="date" name="adquisicion" className={campoInventario} /></label>
          <label>Inicio de uso<input required type="date" name="uso" className={campoInventario} /></label>
          <label>Moneda<SelectorEmergente value={moneda} onChange={e=>setMoneda(e.target.value)} className={campoInventario}><option value="PEN">Soles</option><option value="USD">Dólares</option></SelectorEmergente></label>
          <label>Costo de adquisición<input required type="number" min="0.01" step="0.01" name="valor" className={campoInventario} /></label>
          {moneda === 'USD' && <label>Tipo de cambio<input required type="number" min=".0001" step=".0001" name="cambio" className={campoInventario} /></label>}
          <label>Vida útil contable (meses)<input required type="number" min="1" max="1200" name="vida" className={campoInventario} /></label>
          <label>Tasa tributaria anual (%)<input type="number" min="0" max="100" step=".01" name="tasa" placeholder="Tasa de la categoría" className={campoInventario} /></label>
          <label>Marca<input maxLength={80} name="marca" className={campoInventario} /></label>
          <label>Modelo<input maxLength={80} name="modelo" className={campoInventario} /></label>
          <label>Serie o placa<input maxLength={80} name="serie" className={campoInventario} /></label>
        </div>
        {error && <AvisoBanner variante="error">{error}</AvisoBanner>}
        <div className="flex justify-end gap-2 pt-2 border-t border-black/10">
          <button type="button" className={botonInventario} onClick={()=>setAbierto(false)} disabled={guardar.isPending}>Cancelar</button>
          <button className={botonPrincipalInventario} disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar activo'}</button>
        </div>
      </form>
    </VentanaModal>
  </div>;
}
