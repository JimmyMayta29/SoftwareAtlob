import React, { useMemo, useState } from 'react';
import { Search, Eye } from 'lucide-react';
import { columnasPlanilla, gruposPlanilla, sumarColumnasPlanilla, type LineaPlanilla } from './columnasPlanilla';

type Props={
  lineas:LineaPlanilla[]; bloqueada:boolean; guardando:boolean; edicion?:boolean;
  onRevision:(linea:LineaPlanilla,revisado:boolean)=>Promise<void>;
  onCambio?:(id:string,campo:string,valor:number|string)=>void;
  onQuinta?:(linea:LineaPlanilla)=>void;
  cargando?:boolean; mensajeError?:string;
};
const buscar=(v:string)=>v.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const formato=(valor:number|null,unidad:string)=>valor===null ? '—' : !Number.isFinite(valor) ? 'Inválido' : valor.toLocaleString('es-PE',{minimumFractionDigits:unidad==='días'||unidad==='min'?0:2,maximumFractionDigits:2});
const documento=(l:LineaPlanilla)=>{
  const tipo=String(l.detalleCalculo?.trabajador?.tipoDocumento ?? '').trim();
  const etiqueta=({'1':'DNI','01':'DNI','4':'CE','04':'CE','7':'Pasaporte','07':'Pasaporte'} as Record<string,string>)[tipo] || (tipo?`Tipo ${tipo}`:'Tipo no registrado');
  return `${etiqueta} ${l.trabajadorDocumento}`;
};

export function DetallePlanillaMensual({lineas,bloqueada,guardando,edicion=false,onRevision,onCambio,onQuinta,cargando,mensajeError}:Props) {
  const [busqueda,setBusqueda]=useState('');
  const filtradas=useMemo(()=>lineas.filter(l=>buscar(`${l.trabajadorNombre} ${l.trabajadorDocumento} ${l.centroCosto}`).includes(buscar(busqueda))),[lineas,busqueda]);
  const revisadas=lineas.filter(l=>l.detalleCalculo?.revisado).length;
  const historicas=lineas.filter(l=>!l.detalleCalculo?.mensual&&l.regimenLaboral!=='CONSTRUCCION').length;
  const totales=useMemo(()=>{try{return{valores:sumarColumnasPlanilla(lineas),error:''};}catch(err){return{valores:{},error:err instanceof Error?err.message:'Hay importes inválidos.'};}},[lineas]);
  return <section className="planilla-mensual" aria-label="Planilla mensual de columnas fijas">
    <div className="planilla-filtros">
      <label className="planilla-busqueda"><Search size={15} aria-hidden="true"/><span className="sr-only">Buscar trabajador</span><input type="search" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar por trabajador, documento o centro de costo"/></label>
      <div className="planilla-revision"><strong>{revisadas} de {lineas.length}</strong> revisadas <span aria-hidden="true">·</span> {filtradas.length} visibles</div>
    </div>
    {mensajeError&&<p role="alert" className="planilla-error">{mensajeError}</p>}
    {totales.error&&<p role="alert" className="planilla-error">{totales.error}. Revise los datos antes de continuar.</p>}
    <div className="planilla-desplazamiento" tabIndex={0} aria-label="Tabla de planilla, con desplazamiento horizontal y vertical" aria-busy={Boolean(cargando)}>
      <table className="planilla-fija">
        <caption className="sr-only">Planilla mensual: identificación, jornada, ingresos, descuentos, neto y aportes del empleador. Totales del período completo.</caption>
        <colgroup><col style={{width:42}}/><col style={{width:48}}/><col style={{width:290}}/>{columnasPlanilla.map(c=><col key={c.id} style={{width:c.unidad==='S/'?116:92}}/>)}<col style={{width:120}}/></colgroup>
        <thead>
          <tr className="planilla-grupos"><th colSpan={3} scope="colgroup" className="planilla-identidad-grupo">Trabajador · Identificación y pensión</th>{gruposPlanilla.map(g=><th scope="colgroup" colSpan={columnasPlanilla.filter(c=>c.grupo===g.id).length} key={g.id} className={`planilla-grupo-${g.id.toLowerCase()}`}>{g.titulo}</th>)}<th scope="colgroup">Consulta</th></tr>
          <tr className="planilla-cabeceras"><th scope="col" className="planilla-numero">N.°</th><th scope="col" className="planilla-marca">Rev.</th><th scope="col" className="planilla-trabajador">Apellidos y nombres / Documento / Pensión</th>{columnasPlanilla.map(c=><th scope="col" key={c.id} className={`planilla-grupo-${c.grupo.toLowerCase()}`}><span className="planilla-codigo">{c.codigo || c.unidad}</span>{c.titulo}</th>)}<th scope="col">Quinta categoría</th></tr>
        </thead>
        <tbody>
          {cargando||mensajeError||!filtradas.length ? <tr><td colSpan={columnasPlanilla.length+4} className="planilla-vacia">{cargando?'Cargando la planilla guardada…':mensajeError?'No se pudo cargar la planilla.':lineas.length?'No hay trabajadores que coincidan con la búsqueda.':'Registre la jornada y calcule la planilla del período para comenzar.'}</td></tr> : filtradas.map(l=><tr key={l.id} className={l.detalleCalculo?.revisado?'planilla-fila-revisada':''}>
            <td className="planilla-numero">{lineas.indexOf(l)+1}</td>
            <td className="planilla-marca"><input type="checkbox" checked={Boolean(l.detalleCalculo?.revisado)} disabled={bloqueada||guardando||edicion} onChange={e=>void onRevision(l,e.target.checked)} aria-label={`Revisado: ${l.trabajadorNombre}`}/></td>
            <th scope="row" className="planilla-trabajador">
              <span className="planilla-nombre" title={l.trabajadorNombre}>{l.trabajadorNombre}</span>
              <span className="planilla-ficha">{documento(l)} · {l.sistemaPensiones==='AFP'?`AFP ${l.afpAdministradora || 'Sin administradora'}`:l.sistemaPensiones || 'Pensión sin informar'}{l.cuspp?` · ${l.cuspp}`:''}</span>
              <span className="planilla-ficha">{l.regimenLaboral || 'Régimen sin informar'} · {edicion?<input value={l.centroCosto} aria-label={`Centro de costo: ${l.trabajadorNombre}`} onChange={e=>onCambio?.(l.id,'centroCosto',e.target.value)} disabled={guardando}/>:l.centroCosto}</span>
              {Boolean(l.detalleCalculo?.camposManuales?.length)&&<span className="planilla-manual" title={l.detalleCalculo!.camposManuales!.join(', ')}>Ajuste manual</span>}
            </th>
            {columnasPlanilla.map(c=>{
              const valor=c.valor(l),editable=edicion&&Boolean(c.campo)&&Boolean(c.admiteEdicion?.(l));
              return <td key={c.id} className={['ingresos','descuentos','neto','aportes'].includes(c.id)?'planilla-celda-total':''} title={valor===null?'Sin desglose registrado o concepto no aplicable':c.id==='faltasImporte'?'Ya deducido de ingresos. No se vuelve a descontar del neto.':undefined}>
                {editable?<input type="number" min={0} max={c.unidad==='días'?30:undefined} step={c.unidad==='días'?'1':'0.01'} value={valor??''} disabled={guardando} aria-label={`${c.titulo}: ${l.trabajadorNombre}`} onChange={e=>onCambio?.(l.id,c.campo!,Number(e.target.value))}/>:formato(valor,c.unidad)}
              </td>;
            })}
            <td className="planilla-documentos"><button type="button" onClick={()=>onQuinta?.(l)} disabled={!onQuinta||edicion} title={`Ver proyección de quinta de ${l.trabajadorNombre}`}><Eye size={13}/>Quinta</button></td>
          </tr>)}
        </tbody>
        {lineas.length>0&&<tfoot><tr><th scope="row" colSpan={3} className="planilla-total-etiqueta">TOTALES DEL PERÍODO ({lineas.length} trabajadores)</th>{columnasPlanilla.map(c=><td key={c.id}>{formato(totales.valores[c.id]??null,c.unidad)}</td>)}<td/></tr></tfoot>}
      </table>
    </div>
    <div className="planilla-notas"><p>¹ Faltas y tardanzas ya están deducidas del total de ingresos. La revisión se guarda por trabajador; editar o recalcular la deja pendiente.</p><p>«—»: concepto no aplicable o sin desglose. El cero indica un valor registrado.</p>{historicas>0&&<p>{historicas} fila(s) histórica(s) sin desglose mensual: «—» identifica casillas sin información separada; se conservan sus importes originales.</p>}</div>
  </section>;
}
