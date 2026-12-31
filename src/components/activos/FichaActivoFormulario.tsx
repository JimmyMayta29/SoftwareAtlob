import React, { useState } from 'react';
import type { ActivoFijoModel } from '../../api/activosKardexApi';
import { CUENTAS_ACTIVO_CATEGORIA, categoriaPorCuentaActivo, cuentaNormalmenteDepreciable,
  type CategoriaActivo, type CuentaRegistroActivo, type DatosFichaActivo, type RegistroActivosDesdeDiario } from '../../../shared/activosFijos';
import { AvisoBanner } from '../ui/AvisoBanner';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import { botonInventario, botonPrincipalInventario, campoInventario, importeInventario } from '../views/LibroInventariosBoton';

export const CATEGORIAS_ACTIVO: Record<CategoriaActivo, string> = {
  EDIFICIOS: 'Edificaciones', VEHICULOS: 'Vehículos', MAQUINARIA: 'Maquinaria',
  EQUIPOS_COMPUTO: 'Equipos de cómputo', MUEBLES_ENSERES: 'Muebles y enseres', OTROS: 'Otros',
};
const tasas: Record<CategoriaActivo, number> = { EDIFICIOS:5, VEHICULOS:20, MAQUINARIA:10, EQUIPOS_COMPUTO:25, MUEBLES_ENSERES:10, OTROS:10 };

export function borradorFichaActivo(activo: ActivoFijoModel | undefined, grupo: CuentaRegistroActivo | undefined, registro: RegistroActivosDesdeDiario, fichas: ActivoFijoModel[]): DatosFichaActivo {
  if (activo) return { ...activo, marca: activo.marca ?? '', modelo: activo.modelo ?? '', seriePlaca: activo.seriePlaca ?? '',
    depreciacionInicialFinanciera: activo.depreciacionInicialFinanciera || 0,
    depreciacionInicialTributaria: activo.depreciacionInicialTributaria || 0 };
  const cuenta = grupo?.cuentasActivo.length === 1 ? grupo.cuentasActivo[0].codigo : '';
  const categoria = categoriaPorCuentaActivo(cuenta);
  const inicial = cuenta && !grupo?.depreciacionCompartida
    ? Math.max(0, Math.round(((grupo?.depreciacionContable || 0) - (grupo?.depreciacionEnFichas || 0)) * 100) / 100) : 0;
  const [anio, mes] = registro.periodo.split('-').map(Number);
  const corte = new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0,10);
  return {
    codigoActivo: '', descripcion: '', categoria, cuentaActivoPCGE: cuenta,
    cuentaDepreciacionPCGE: grupo?.cuentasDepreciacion.length === 1 ? grupo.cuentasDepreciacion[0].codigo : CUENTAS_ACTIVO_CATEGORIA[categoria].acumulada,
    fechaAdquisicion: '', fechaInicioUso: '', moneda: 'PEN', tipoCambio: 1,
    valorAdquisicion: cuenta ? Math.max(0, Math.round(((grupo?.costoContable || 0) - fichas.filter(f => f.cuentaActivoPCGE === cuenta && f.estado !== 'BAJA').reduce((s,f)=>s+f.valorAdquisicionSoles,0))*100)/100) : 0,
    vidaUtilMesesFinanciera: 1200 / tasas[categoria], tasaDepreciacionTributariaAnual: tasas[categoria],
    depreciable: cuenta ? cuentaNormalmenteDepreciable(cuenta) : true,
    depreciacionInicialFinanciera: inicial, depreciacionInicialTributaria: 0,
    fechaCorteDepreciacionInicial: inicial ? corte : null, centroCosto: 'CC-ADMINISTRACION',
  };
}

export function FichaActivoFormulario({ activo, grupo, registro, fichas, pendiente, error, guardar, cancelar }: {
  activo?: ActivoFijoModel; grupo?: CuentaRegistroActivo; registro: RegistroActivosDesdeDiario;
  fichas: ActivoFijoModel[]; pendiente: boolean; error: string;
  guardar: (datos: DatosFichaActivo) => Promise<void>; cancelar: () => void;
}) {
  const [datos, setDatos] = useState(() => borradorFichaActivo(activo,grupo,registro,fichas));
  const cambiar = <K extends keyof DatosFichaActivo>(clave: K, valor: DatosFichaActivo[K]) => setDatos(d => ({ ...d, [clave]:valor }));
  const protegida = Boolean(activo?.tieneDepreciaciones);
  const texto = (clave: 'codigoActivo'|'descripcion'|'marca'|'modelo'|'seriePlaca'|'centroCosto', titulo: string, requerido=false) =>
    <label>{titulo}<input name={clave} value={datos[clave] || ''} onChange={e=>cambiar(clave,e.target.value)} required={requerido} maxLength={clave==='descripcion'?255:clave==='codigoActivo'||clave==='centroCosto'?50:80} className={campoInventario} /></label>;
  const numero = (clave: 'valorAdquisicion'|'tipoCambio'|'vidaUtilMesesFinanciera'|'tasaDepreciacionTributariaAnual'|'depreciacionInicialFinanciera'|'depreciacionInicialTributaria', titulo: string, opciones: React.InputHTMLAttributes<HTMLInputElement>={}) =>
    <label>{titulo}<input name={clave} type="number" step=".01" min="0" value={datos[clave] ?? 0} onChange={e=>cambiar(clave,Number(e.target.value))} className={campoInventario} {...opciones} /></label>;
  const opcionesCuenta = (prefijo: string, actual?: string) => {
    const lista = registro.cuentasDisponibles.filter(c=>c.codigo.startsWith(prefijo));
    return <><option value="">Seleccione una cuenta</option>
      {actual && !lista.some(c=>c.codigo===actual) && <option value={actual}>{actual} · Configurada</option>}
      {lista.map(c=><option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nombre}</option>)}</>;
  };
  return <form onSubmit={e=>{e.preventDefault();void guardar(datos);}} className="space-y-4 text-[12px]">
    {grupo && <p className="text-[#6E6E73]">Cuenta {grupo.grupo}: costo contable S/ {importeInventario(grupo.costoContable)} · Depreciación {grupo.depreciacionContable === null ? 'compartida; requiere revisión' : `S/ ${importeInventario(grupo.depreciacionContable)}`}.</p>}
    <fieldset disabled={pendiente} className="grid gap-3 sm:grid-cols-3">
      {texto('codigoActivo','Código del activo',true)}
      <div className="sm:col-span-2">{texto('descripcion','Descripción',true)}</div>
      <label className="sm:col-span-3">Cuenta del activo<SelectorEmergente name="cuentaActivoPCGE" required disabled={protegida} value={datos.cuentaActivoPCGE || ''} className={campoInventario} onChange={e=>{
        const cuenta=e.target.value, categoria=categoriaPorCuentaActivo(cuenta);
        setDatos(d=>({...d,cuentaActivoPCGE:cuenta,categoria,depreciable:cuentaNormalmenteDepreciable(cuenta),
          cuentaDepreciacionPCGE:CUENTAS_ACTIVO_CATEGORIA[categoria].acumulada,
          vidaUtilMesesFinanciera:1200/tasas[categoria],tasaDepreciacionTributariaAnual:tasas[categoria]}));
      }}>{opcionesCuenta('33',datos.cuentaActivoPCGE)}</SelectorEmergente></label>
      <label>Categoría<SelectorEmergente name="categoria" value={datos.categoria} className={campoInventario} onChange={e=>{
        const categoria=e.target.value as CategoriaActivo;
        setDatos(d=>({...d,categoria,tasaDepreciacionTributariaAnual:tasas[categoria]}));
      }}>{Object.entries(CATEGORIAS_ACTIVO).map(([v,t])=><option key={v} value={v}>{t}</option>)}</SelectorEmergente></label>
      <label>Adquisición<input required disabled={protegida} name="fechaAdquisicion" type="date" value={datos.fechaAdquisicion} onChange={e=>cambiar('fechaAdquisicion',e.target.value)} className={campoInventario} /></label>
      <label>Inicio de uso<input required disabled={protegida} name="fechaInicioUso" type="date" value={datos.fechaInicioUso} onChange={e=>cambiar('fechaInicioUso',e.target.value)} className={campoInventario} /></label>
      <label>Moneda<SelectorEmergente disabled={protegida} name="moneda" value={datos.moneda || 'PEN'} onChange={e=>cambiar('moneda',e.target.value as 'PEN'|'USD')} className={campoInventario}><option value="PEN">Soles</option><option value="USD">Dólares</option></SelectorEmergente></label>
      {numero('valorAdquisicion','Costo de adquisición',{required:true,min:0.01,disabled:protegida})}
      {datos.moneda==='USD' && numero('tipoCambio','Tipo de cambio',{required:true,min:0.0001,step:0.0001,disabled:protegida})}
      {texto('centroCosto','Centro de costo')}
      <label className="sm:col-span-3 flex gap-2 items-center"><input name="depreciable" type="checkbox" checked={datos.depreciable!==false} onChange={e=>cambiar('depreciable',e.target.checked)} />Calcular depreciación de este activo</label>
      <label className="sm:col-span-3">Cuenta de depreciación acumulada<SelectorEmergente required disabled={protegida || datos.depreciable===false} name="cuentaDepreciacionPCGE" value={datos.cuentaDepreciacionPCGE || ''} onChange={e=>cambiar('cuentaDepreciacionPCGE',e.target.value)} className={campoInventario}>{opcionesCuenta('39',datos.cuentaDepreciacionPCGE)}</SelectorEmergente>{datos.depreciable===false && <span className="text-[#6E6E73]">No se aplica mientras este activo no calcule depreciación.</span>}</label>
      {numero('vidaUtilMesesFinanciera','Vida útil contable (meses)',{required:true,min:1,max:1200,step:1})}
      {numero('tasaDepreciacionTributariaAnual','Tasa tributaria anual (%)',{max:tasas[datos.categoria]})}
      <div />
      {numero('depreciacionInicialFinanciera','Depreciación contable inicial',{disabled:protegida})}
      {numero('depreciacionInicialTributaria','Depreciación tributaria inicial',{disabled:protegida})}
      <label>Corte de saldos iniciales<input disabled={protegida} required={Boolean(datos.depreciacionInicialFinanciera || datos.depreciacionInicialTributaria)} name="fechaCorteDepreciacionInicial" type="date" value={datos.fechaCorteDepreciacionInicial || ''} onChange={e=>cambiar('fechaCorteDepreciacionInicial',e.target.value || null)} className={campoInventario} /></label>
      {texto('marca','Marca')}{texto('modelo','Modelo')}{texto('seriePlaca','Serie o placa')}
    </fieldset>
    <p className="text-[#6E6E73]">El Diario aporta el saldo contable. Revise el saldo tributario inicial y las fechas reales del activo. Guardar la ficha no genera otro asiento de adquisición ni de depreciación histórica.</p>
    {protegida && <AvisoBanner variante="info">La ficha tiene depreciaciones registradas. Sus importes, cuentas y fechas de origen se conservan; puede ajustar identificación, vida útil, tasa y demás detalles para los cálculos siguientes.</AvisoBanner>}
    {error && <AvisoBanner variante="error" role="alert">{error}</AvisoBanner>}
    <div className="flex justify-end gap-2 pt-3 border-t border-black/10">
      <button type="button" className={botonInventario} disabled={pendiente} onClick={cancelar}>Cancelar</button>
      <button type="submit" className={botonPrincipalInventario} disabled={pendiente}>{pendiente?'Guardando…':'Guardar ficha'}</button>
    </div>
  </form>;
}
