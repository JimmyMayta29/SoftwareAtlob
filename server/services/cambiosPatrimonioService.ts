import Decimal from 'decimal.js';
import {db} from '../config/database';
import {librosEEFFService} from './librosEEFFService';
import {COMPONENTES_PATRIMONIO,type ComponentePatrimonio,type EstadoCambiosPatrimonio,type ImportesPatrimonio,type MovimientoPatrimonio} from '../../src/types/patrimonio';
const n=(v:Decimal)=>{const r=v.toDecimalPlaces(2).toNumber();return r===0?0:r;};
const vacio=()=>Object.fromEntries([...COMPONENTES_PATRIMONIO.map(c=>c.id),'total'].map(k=>[k,0])) as ImportesPatrimonio;
const agregar=(a:ImportesPatrimonio,b:ImportesPatrimonio)=>{for(const c of COMPONENTES_PATRIMONIO)a[c.id]=n(new Decimal(a[c.id]).plus(b[c.id]));a.total=COMPONENTES_PATRIMONIO.reduce((s,c)=>n(new Decimal(s).plus(a[c.id])),0);};
export function construirCambiosPatrimonio(empresaId:string,periodo:string,asientos:any[]):EstadoCambiosPatrimonio{
 if(!/^\d{4}-(0\d|1[0-3])$/.test(periodo))throw Error('PERIODO_INVALIDO');
 const saldoInicial=vacio(),saldoFinal=vacio(),movimientos:MovimientoPatrimonio[]=[];let resultado=new Decimal(0),balance=new Decimal(0);
 for(const a of asientos){
  const importes=vacio();let tienePatrimonio=false;
  for(const d of a.items||a.detalles||[]){
   const codigo=String(d.codigoCuenta||d.cuentaCodigo||''),debe=new Decimal(d.debe||0),haber=new Decimal(d.haber||0),delta=haber.minus(debe);
   if(!/^\d{2,10}$/.test(codigo))throw Error('CUENTA_CONTABLE_INVALIDA');
   if(/^[1-4]/.test(codigo))balance=balance.plus(debe).minus(haber);
   if(codigo.startsWith('5')){const c=COMPONENTES_PATRIMONIO.find(c=>(c.cuentas as readonly string[]).includes(codigo.slice(0,2)));if(!c)throw Error('COMPONENTE_PATRIMONIO_NO_IDENTIFICADO');importes[c.id]=n(new Decimal(importes[c.id]).plus(delta));tienePatrimonio=true;}
   else if(/^[6-9]/.test(codigo))importes.resultado=n(new Decimal(importes.resultado).plus(delta));
  }
  importes.total=COMPONENTES_PATRIMONIO.reduce((s,c)=>n(new Decimal(s).plus(importes[c.id])),0);
  const apertura=a.origen==='APERTURA'||String(a.periodo||'').endsWith('-00')||a.subdiario==='00';
  if(apertura)agregar(saldoInicial,importes);
  else if(tienePatrimonio&&COMPONENTES_PATRIMONIO.some(c=>importes[c.id]!==0))movimientos.push({id:a.id,fecha:String(a.fecha instanceof Date?a.fecha.toISOString():a.fecha||'').slice(0,10),cuo:a.cuo||a.asientoNumero||a.numero||'',glosa:a.glosa||'',importes});
  else resultado=resultado.plus(importes.resultado);
 }
 agregar(saldoFinal,saldoInicial);const anual=vacio();anual.resultado=n(resultado);agregar(saldoFinal,anual);for(const m of movimientos)agregar(saldoFinal,m.importes);
 return {empresaId,periodo,saldoInicial,movimientos:movimientos.sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.cuo.localeCompare(b.cuo)),resultadoDelEjercicio:n(resultado),saldoFinal,totalSegunDiario:n(balance),diferenciaConciliacion:n(new Decimal(saldoFinal.total).minus(balance)),asientosConsultados:asientos.length};
}
export const cambiosPatrimonioService={async generar(empresa:string,periodo:string){if(!db.isPostgresConnected())throw Error('DATABASE_NO_DISPONIBLE');if(!/^\d{4}-(0\d|1[0-3])$/.test(periodo))throw Error('PERIODO_INVALIDO');return construirCambiosPatrimonio(empresa,periodo,await librosEEFFService.obtenerAsientosContabilizados(empresa,periodo,true));}};
