import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { db } from '../config/database';
import { requireEmpresaMembership } from '../middlewares/auth';
import { successResponse, errorResponse } from '../utils/response';
import { movimientosCentro } from '../services/movimientosCentro';

const router = Router({mergeParams:true});
const escritura = requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']);
const campos = z.object({
  codigo: z.string().trim().toUpperCase().min(1).max(20),
  descripcion: z.string().trim().min(2).max(120),
  tipo: z.enum(['AREA','GRUPO','DETALLE']),
  superiorId: z.string().uuid().nullable(),
  cuentas: z.string().trim().max(240),
  origen: z.enum(['TODOS','PLANILLA','HONORARIO','COMPRA']),
  isActive: z.boolean(),
});
const vista = `SELECT c.id,c.empresa_id AS "empresaId",coalesce(c.codigo_visible,c.codigo) codigo,
  c.descripcion,c.tipo_centro tipo,c.superior_id AS "superiorId",c.cuentas_origen cuentas,
  c.origen_regla origen,c.is_active AS "isActive",c.created_at AS "createdAt",
  coalesce(p.codigo_visible,p.codigo) padre,
  (SELECT string_agg(distinct concat(pc.cuenta_destino_debe,' / ',pc.cuenta_destino_haber),', ')
   FROM plan_cuentas pc WHERE c.tipo_centro='DETALLE' AND pc.empresa_id=c.empresa_id AND pc.is_active
   AND pc.permite_movimiento AND pc.cuenta_destino_debe IS NOT NULL AND pc.cuenta_destino_haber IS NOT NULL
   AND EXISTS (SELECT 1 FROM unnest(string_to_array(c.cuentas_origen,',')) x WHERE pc.codigo LIKE x||'%')) destino
  FROM centros_costo c
  LEFT JOIN centros_costo p ON p.id=c.superior_id AND p.empresa_id=c.empresa_id WHERE c.empresa_id=$1`;

async function guardar(req:Request,res:Response) {
  try {
    const {empresaId,centroId}=req.params;
    const cambios=campos.partial().strict().parse(req.body);
    const item=await db.withTenantAndEmpresa(req.user!.id,empresaId,async c=>{
      await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['centros:'+empresaId]);
      const previo=centroId ? (await c.query(vista+' AND c.id=$2 FOR UPDATE OF c',[empresaId,centroId])).rows[0] : undefined;
      if(centroId && !previo) throw Error('Centro no encontrado.');
      const f=campos.parse({tipo:'AREA',origen:'TODOS',cuentas:'',isActive:true,superiorId:null,...previo,...cambios});
      if(previo && f.tipo!==previo.tipo) throw Error('Cree otro centro para cambiar de nivel.');
      const prefijos=[...new Set(f.cuentas.split(/[,\s]+/).filter(Boolean))];
      if(f.tipo==='DETALLE'){
        const padre=(await c.query(vista+" AND c.id=$2 AND c.tipo_centro='GRUPO'",[empresaId,f.superiorId])).rows[0];
        if(!padre || !f.codigo.startsWith(padre.codigo+'.') || !/^[A-Z0-9_-]+$/.test(f.codigo.slice(padre.codigo.length+1)))
          throw Error('El subcódigo debe iniciar con el código del grupo seguido de un punto y un sufijo.');
        if(!prefijos.length || prefijos.some(p=>!/^6[2-8]\d{0,8}$/.test(p))) throw Error('Indique cuentas de gasto de los grupos 62 a 68.');
        const {rows}=await c.query('SELECT x FROM unnest($2::text[]) x WHERE NOT EXISTS (SELECT 1 FROM plan_cuentas WHERE empresa_id=$1 AND codigo LIKE x||\'%\')',[empresaId,prefijos]);
        if(rows.length) throw Error('Cuenta ausente en el plan de la empresa: '+rows.map(r=>r.x).join(', '));
        if(f.isActive && (await c.query(`SELECT 1 FROM centros_costo WHERE empresa_id=$1 AND is_active AND tipo_centro='DETALLE'
          AND origen_regla=$2 AND id IS DISTINCT FROM $3 AND string_to_array(cuentas_origen,',') && $4::text[] LIMIT 1`,
          [empresaId,f.origen,centroId||null,prefijos])).rowCount) throw Error('Una cuenta ya tiene un subcódigo activo con el mismo origen.');
      } else if(f.superiorId || prefijos.length || f.origen!=='TODOS') throw Error('Las reglas de cuenta corresponden a los subcódigos.');
      if(f.tipo==='GRUPO' && f.codigo.includes('.')) throw Error('El código general no debe contener puntos.');
      if(previo?.tipo==='GRUPO' && previo.codigo!==f.codigo){
        await c.query(`UPDATE centros_costo SET codigo_visible=$3||substr(coalesce(codigo_visible,codigo),length($4)+1)
          WHERE empresa_id=$1 AND superior_id=$2`,[empresaId,centroId,f.codigo,previo.codigo]);
      }
      const args=[empresaId,f.codigo,f.descripcion,f.isActive,f.tipo,f.superiorId,prefijos.join(','),f.origen];
      const r=previo ? await c.query(`UPDATE centros_costo SET codigo_visible=$2,descripcion=$3,is_active=$4,tipo_centro=$5,
        superior_id=$6,cuentas_origen=$7,origen_regla=$8 WHERE empresa_id=$1 AND id=$9 RETURNING id`,[...args,centroId])
        : await c.query(`INSERT INTO centros_costo(empresa_id,codigo,codigo_visible,descripcion,is_active,tipo_centro,superior_id,cuentas_origen,origen_regla)
          VALUES ($1,$2,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,args);
      return (await c.query(vista+' AND c.id=$2',[empresaId,r.rows[0].id])).rows[0];
    });
    return successResponse(res,item,'Centro guardado',centroId?200:201);
  }catch(e:any){
    return errorResponse(res,e.code==='23505'?'El código ya está ocupado.':e.issues?.[0]?.message||e.message,e.code==='23505'?409:400);
  }
}

router.get('/',requireEmpresaMembership(),async(req,res)=>{
  try{return successResponse(res,(await db.query(vista+' ORDER BY coalesce(p.codigo_visible,p.codigo,c.codigo_visible,c.codigo),c.superior_id NULLS FIRST,codigo',[req.params.empresaId])).rows);}
  catch(e:any){return errorResponse(res,e.message,500);}
});
router.get('/movimientos',requireEmpresaMembership(),async(req,res)=>{
  try{
    const {anio,centro,offset,mes,area,grupo}=z.object({anio:z.string().regex(/^\d{4}$/),centro:z.string().uuid().optional(),
      mes:z.string().regex(/^(0[1-9]|1[0-2])$/).optional(),area:z.string().max(20).optional(),grupo:z.string().max(20).optional(),
      offset:z.coerce.number().int().min(0).default(0)}).parse(req.query);
    return successResponse(res,await db.withTenantAndEmpresa(req.user!.id,req.params.empresaId,
      c=>movimientosCentro(c,req.params.empresaId,anio,centro||null,offset,{mes,area,grupo})));
  }catch(e:any){return errorResponse(res,e.message,400);}
});
router.post('/',requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR','ASISTENTE_CONTABLE']),guardar);
router.put('/:centroId',escritura,guardar);
router.delete('/:centroId',escritura,async(req,res)=>{
  try{
    const r=await db.query('UPDATE centros_costo SET is_active=false WHERE empresa_id=$1 AND id=$2 RETURNING id',[req.params.empresaId,req.params.centroId]);
    if(!r.rowCount) return errorResponse(res,'Centro no encontrado.',404);
    return successResponse(res,{id:req.params.centroId,desactivado:true},'Centro desactivado.');
  }catch(e:any){return errorResponse(res,e.message,400);}
});
export const centrosCostoRoutes=router;
