import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {z} from 'zod';
import {db} from '../config/database';
import {auditoriaRepository} from '../repositories/auditoriaRepository';
import {ASIENTO_CONTABILIZADO_SQL} from '../utils/asientoContabilizadoSql';
import type {EntradaNotaEstado,NotaEstadoFinanciero} from '../../src/types/notasEstados';
import {completarNotasDesdeDiario,idNotaAutomatica} from './notasAutomaticasService';

export const entradaNotaEstadoSchema=z.object({
 id:z.string().uuid().optional(),version:z.number().int().min(0).optional(),
 periodo:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),numero:z.number().int().min(1).max(9999),
 titulo:z.string().trim().min(1).max(160),contenido:z.string().trim().min(1).max(30000),
 cuentas:z.array(z.string().regex(/^\d{1,10}$/)).max(50).default([]),naturaleza:z.enum(['DEUDORA','ACREEDORA']).default('DEUDORA')
});
const periodoValido=(p:string)=>{if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(p))throw Error('PERIODO_INVALIDO');};
async function leer(empresa:string,periodo:string,id?:string,cliente?:PoolClient):Promise<NotaEstadoFinanciero[]>{
 const consulta=cliente?cliente.query.bind(cliente):db.query.bind(db);
 const {rows}=await consulta(`SELECT n.*,
   CASE WHEN cardinality(n.cuentas)>0 THEN coalesce(s.actual,0)*(CASE WHEN n.naturaleza='ACREEDORA' THEN -1 ELSE 1 END) ELSE NULL END importe_actual,
   CASE WHEN cardinality(n.cuentas)>0 THEN coalesce(s.anterior,0)*(CASE WHEN n.naturaleza='ACREEDORA' THEN -1 ELSE 1 END) ELSE NULL END importe_anterior
 FROM notas_estados_financieros n
 LEFT JOIN LATERAL (
  SELECT SUM(CASE WHEN p.anio=left(n.periodo,4)::int AND p.codigo_periodo<=n.periodo THEN d.debe-d.haber ELSE 0 END) actual,
    SUM(CASE WHEN p.anio=left(n.periodo,4)::int-1 AND p.codigo_periodo<=((left(n.periodo,4)::int-1)::text||substring(n.periodo from 5)) THEN d.debe-d.haber ELSE 0 END) anterior
  FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id
  JOIN periodos p ON p.id=a.periodo_id AND p.empresa_id=a.empresa_id
  JOIN plan_cuentas pc ON pc.id=d.cuenta_id AND pc.empresa_id=d.empresa_id
  WHERE d.empresa_id=n.empresa_id AND ${ASIENTO_CONTABILIZADO_SQL}
    AND p.anio IN(left(n.periodo,4)::int,left(n.periodo,4)::int-1)
    AND pc.codigo LIKE ANY(SELECT prefijo||'%' FROM unnest(n.cuentas) prefijo)
 ) s ON true WHERE n.empresa_id=$1 AND n.periodo=$2 ORDER BY n.numero,n.id`,[empresa,periodo]);
 const guardadas=rows.map((r:any)=>({id:r.id,periodo:r.periodo,numero:r.numero,titulo:r.titulo,contenido:r.contenido,cuentas:r.cuentas,naturaleza:r.naturaleza,version:r.version,importeActual:r.importe_actual===null?null:Number(r.importe_actual),importeAnterior:r.importe_anterior===null?null:Number(r.importe_anterior),createdAt:r.created_at,updatedAt:r.updated_at}));
 return (await completarNotasDesdeDiario(empresa,periodo,guardadas,cliente)).filter(n=>!id||n.id===id);
}
export const notasEstadosFinancierosService={
 async listar(empresa:string,periodo:string){periodoValido(periodo);if(!db.isPostgresConnected())throw Error('DATABASE_NO_DISPONIBLE');return leer(empresa,periodo);},
 async guardar(empresa:string,entrada:EntradaNotaEstado,actor:string):Promise<NotaEstadoFinanciero>{
  if(!actor)throw Error('USUARIO_REQUERIDO');if(!db.isPostgresConnected())throw Error('DATABASE_NO_DISPONIBLE');
  const d=entradaNotaEstadoSchema.parse(entrada);d.cuentas=[...new Set(d.cuentas)];
  try{return await db.withTenantAndEmpresa(actor,empresa,async c=>{
   if(!(await c.query('SELECT id FROM periodos WHERE empresa_id=$1 AND codigo_periodo=$2 FOR SHARE',[empresa,d.periodo])).rowCount)throw Error('PERIODO_NO_ENCONTRADO');
   if((await c.query(`SELECT prefijo FROM unnest($2::text[]) prefijo WHERE NOT EXISTS(SELECT 1 FROM plan_cuentas pc WHERE pc.empresa_id=$1 AND pc.codigo LIKE prefijo||'%')`,[empresa,d.cuentas])).rowCount)throw Error('CUENTA_NO_ENCONTRADA');
   const anterior=d.id?(await c.query('SELECT * FROM notas_estados_financieros WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,d.id])).rows[0]:null;
   if(d.id&&!anterior){
    const grupo=d.cuentas.length===1&&/^\d{2}$/.test(d.cuentas[0])?d.cuentas[0]:'';
    if(d.version!==0||!grupo||d.id!==idNotaAutomatica(empresa,d.periodo,grupo)||!(await leer(empresa,d.periodo,d.id,c))[0]?.generada)throw Error('NOTA_NO_ENCONTRADA');
   }
   if(anterior&&(d.version!==anterior.version||d.periodo!==anterior.periodo))throw Error('VERSION_DESACTUALIZADA: Recargue la nota antes de guardar.');
   const id=d.id||randomUUID();
   if(anterior)await c.query(`UPDATE notas_estados_financieros SET numero=$3,titulo=$4,contenido=$5,cuentas=$6,naturaleza=$7,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$1 AND id=$2`,[empresa,id,d.numero,d.titulo,d.contenido,d.cuentas,d.naturaleza]);
   else await c.query(`INSERT INTO notas_estados_financieros(id,empresa_id,periodo,numero,titulo,contenido,cuentas,naturaleza)VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[id,empresa,d.periodo,d.numero,d.titulo,d.contenido,d.cuentas,d.naturaleza]);
   await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'notas_estados_financieros',registroId:id,accion:anterior?'ACTUALIZAR_NOTA_ESTADO':'CREAR_NOTA_ESTADO',valoresAnteriores:anterior||undefined,valoresNuevos:d},c);
   return (await leer(empresa,d.periodo,id,c))[0];
  });}catch(e:any){if(e.code==='23505')throw Error('NUMERO_NOTA_DUPLICADO: El número ya existe en este período.');throw e;}
 },
 async eliminar(empresa:string,id:string,version:number,actor:string){
  if(!actor)throw Error('USUARIO_REQUERIDO');
  if(!db.isPostgresConnected())throw Error('DATABASE_NO_DISPONIBLE');
  return db.withTenantAndEmpresa(actor,empresa,async c=>{
   const n=(await c.query('SELECT * FROM notas_estados_financieros WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,id])).rows[0];
   if(!n)throw Error('NOTA_NO_ENCONTRADA');if(n.version!==version)throw Error('VERSION_DESACTUALIZADA');
   await c.query('DELETE FROM notas_estados_financieros WHERE empresa_id=$1 AND id=$2',[empresa,id]);
   await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'notas_estados_financieros',registroId:id,accion:'ELIMINAR_NOTA_ESTADO',valoresAnteriores:n},c);
   return {id};
  });
 }
};
