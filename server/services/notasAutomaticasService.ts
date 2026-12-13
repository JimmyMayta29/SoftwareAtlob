import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import Decimal from 'decimal.js';
import {db} from '../config/database';
import {ASIENTO_CONTABILIZADO_SQL} from '../utils/asientoContabilizadoSql';
import type {NotaEstadoFinanciero,DetalleNotaEstado} from '../../src/types/notasEstados';

export function idNotaAutomatica(empresa:string,periodo:string,grupo:string){
 const b=createHash('sha256').update(['nota-financiera',empresa,periodo,grupo].join(':')).digest();b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;
 const h=b.subarray(0,16).toString('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
type Fila={grupo:string;nombre_principal:string;tipo_cuenta:string;codigo:string;nombre:string;anexo_documento:string;anexo_nombre:string;tipo:string;serie:string;numero:string;fecha:string;actual:string;anterior:string;creada:Date;actualizada:Date};
export async function completarNotasDesdeDiario(empresa:string,periodo:string,guardadas:NotaEstadoFinanciero[],cliente?:PoolClient):Promise<NotaEstadoFinanciero[]>{
 const consulta=cliente?cliente.query.bind(cliente):db.query.bind(db),anio=Number(periodo.slice(0,4)),anterior=`${anio-1}${periodo.slice(4)}`;
 const {rows}=await consulta(`WITH lineas AS (
  SELECT left(pc.codigo,2) grupo,left(pc.codigo,5) codigo,
   COALESCE(pp.nombre,'Cuenta '||left(pc.codigo,2)) nombre_principal,COALESCE(pp.tipo_cuenta,pc.tipo_cuenta) tipo_cuenta,
   COALESCE(ps.nombre,CASE WHEN length(pc.codigo)<=5 THEN pc.nombre ELSE 'Subcuenta '||left(pc.codigo,5) END) nombre,
   CASE WHEN left(pc.codigo,2) IN('12','14','16','17','41','42','43','44','45','46','47') THEN COALESCE(an.numero_documento,'') ELSE '' END anexo_documento,
   CASE WHEN left(pc.codigo,2) IN('12','14','16','17','41','42','43','44','45','46','47') THEN COALESCE(an.razon_social,'') ELSE '' END anexo_nombre,
   CASE WHEN left(pc.codigo,2) IN('12','42') THEN upper(trim(COALESCE(d.doc_tipo,''))) ELSE '' END tipo,
   CASE WHEN left(pc.codigo,2) IN('12','42') THEN upper(trim(COALESCE(d.doc_serie,''))) ELSE '' END serie,
   CASE WHEN left(pc.codigo,2) NOT IN('12','42') THEN '' WHEN trim(COALESCE(d.doc_numero,''))~'^[0-9]+$'
     THEN COALESCE(NULLIF(ltrim(trim(d.doc_numero),'0'),''),'0') ELSE upper(trim(COALESCE(d.doc_numero,''))) END numero,
   a.fecha fecha,
   CASE WHEN p.anio=$3 THEN d.debe-d.haber ELSE 0 END actual,
   CASE WHEN p.anio=$3-1 THEN d.debe-d.haber ELSE 0 END anterior,a.created_at creada,a.updated_at actualizada
  FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id
   JOIN periodos p ON p.id=a.periodo_id AND p.empresa_id=a.empresa_id
   JOIN plan_cuentas pc ON pc.id=d.cuenta_id AND pc.empresa_id=d.empresa_id
   LEFT JOIN plan_cuentas pp ON pp.empresa_id=pc.empresa_id AND pp.codigo=left(pc.codigo,2)
   LEFT JOIN plan_cuentas ps ON ps.empresa_id=pc.empresa_id AND ps.codigo=left(pc.codigo,5)
   LEFT JOIN anexos an ON an.id=d.anexo_id AND an.empresa_id=d.empresa_id
  WHERE d.empresa_id=$1 AND ${ASIENTO_CONTABILIZADO_SQL} AND pc.codigo~'^[1-9][0-9]'
   AND ((p.anio=$3 AND p.codigo_periodo<=$2) OR(p.anio=$3-1 AND p.codigo_periodo<=$4))
 ) SELECT grupo,codigo,nombre_principal,tipo_cuenta,nombre,anexo_documento,anexo_nombre,tipo,serie,numero,
  to_char(min(fecha),'YYYY-MM-DD') fecha,sum(actual)::text actual,sum(anterior)::text anterior,min(creada) creada,max(actualizada) actualizada
 FROM lineas GROUP BY grupo,codigo,nombre_principal,tipo_cuenta,nombre,anexo_documento,anexo_nombre,tipo,serie,numero
 ORDER BY grupo,codigo,anexo_documento,tipo,serie,numero`,[empresa,periodo,anio,anterior]);
 const numero=(n:Decimal)=>{const v=n.toDecimalPlaces(2).toNumber();return v===0?0:v;};
 const datos=rows as Fila[],suma=(filas:Fila[],campo:'actual'|'anterior',factor:number)=>numero(filas.reduce((s,f)=>s.plus(f[campo]),new Decimal(0)).mul(factor));
 const detalle=(filas:Fila[],factor:number):DetalleNotaEstado[]=>filas.filter(f=>!new Decimal(f.actual).isZero()||!new Decimal(f.anterior).isZero()).map(f=>({codigoCuenta:f.codigo,nombreCuenta:f.nombre,anexoDocumento:f.anexo_documento,anexoNombre:f.anexo_nombre,documento:[f.tipo,f.serie,f.numero].filter(Boolean).join('-'),fecha:f.numero?f.fecha:'',importeActual:numero(new Decimal(f.actual).mul(factor)),importeAnterior:numero(new Decimal(f.anterior).mul(factor))}));
 const cubiertas=new Set<string>(),usados=new Set(guardadas.map(n=>n.numero));
 const resultado=guardadas.map(n=>{
  const grupos=[...new Set(n.cuentas.map(c=>c.slice(0,2)))],principal=grupos.length===1&&n.cuentas.includes(grupos[0])?grupos[0]:undefined;
  if(principal)cubiertas.add(principal);
  const filas=datos.filter(f=>n.cuentas.some(c=>f.codigo.startsWith(c)||c.startsWith(f.codigo)&&c.length>5));
  // Los prefijos mayores de cinco dígitos conservan sus saldos calculados en la consulta de la nota.
  const completa=n.cuentas.every(c=>c.length<=5),factor=n.naturaleza==='ACREEDORA'?-1:1;
  return {...n,generada:false,grupoPrincipal:principal,detalle:completa?detalle(filas,factor):[],importeActual:n.cuentas.length&&completa?suma(filas,'actual',factor):n.importeActual,importeAnterior:n.cuentas.length&&completa?suma(filas,'anterior',factor):n.importeAnterior};
 });
 for(const grupo of [...new Set(datos.map(f=>f.grupo))]){
  if(cubiertas.has(grupo))continue;const filas=datos.filter(f=>f.grupo===grupo),primera=filas[0];
  const factor=['PASIVO','PATRIMONIO','INGRESO'].includes(primera.tipo_cuenta)?-1:1;
  let numero=1;while(usados.has(numero))numero++;usados.add(numero);
  resultado.push({id:idNotaAutomatica(empresa,periodo,grupo),version:0,periodo,numero,titulo:grupo+' - '+primera.nombre_principal,contenido:`Detalle de la cuenta ${grupo} según los movimientos contabilizados hasta ${periodo}.`,cuentas:[grupo],naturaleza:factor===-1?'ACREEDORA':'DEUDORA',importeActual:suma(filas,'actual',factor),importeAnterior:suma(filas,'anterior',factor),createdAt:new Date(filas.reduce((v,f)=>Math.min(v,new Date(f.creada).getTime()),Infinity)).toISOString(),updatedAt:new Date(filas.reduce((v,f)=>Math.max(v,new Date(f.actualizada).getTime()),0)).toISOString(),generada:true,grupoPrincipal:grupo,detalle:detalle(filas,factor)});
 }
 return resultado.sort((a,b)=>a.numero-b.numero||a.id.localeCompare(b.id));
}
