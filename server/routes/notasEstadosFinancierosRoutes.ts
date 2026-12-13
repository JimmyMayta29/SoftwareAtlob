import {Router} from 'express';
import {z} from 'zod';
import {requireRol} from '../middlewares/auth';
import {notasEstadosFinancierosService as notas,entradaNotaEstadoSchema} from '../services/notasEstadosFinancierosService';
import {sanitizarMensaje} from '../utils/seguridadDatos';
export const notasEstadosFinancierosRoutes=Router({mergeParams:true});
const escritura=requireRol(['ADMINISTRADOR','CONTADOR_SENIOR','ASISTENTE_CONTABLE']);
function error(res:any,e:any){const mensaje=sanitizarMensaje(e);const status=e instanceof z.ZodError?400:mensaje.includes('VERSION_DESACTUALIZADA')||mensaje.includes('DUPLICADO')?409:mensaje.includes('NO_ENCONTRADA')?404:400;return res.status(status).json({success:false,error:e instanceof z.ZodError?'DATOS_NOTA_INVALIDOS: Revise número, título, texto y cuentas.':mensaje});}
notasEstadosFinancierosRoutes.get('/',async(req,res)=>{try{return res.json({success:true,data:await notas.listar(req.empresaId!,String(req.query.periodo||''))});}catch(e){return error(res,e);}});
notasEstadosFinancierosRoutes.post('/',escritura,async(req,res)=>{try{return res.status(201).json({success:true,data:await notas.guardar(req.empresaId!,entradaNotaEstadoSchema.parse(req.body),req.user!.id)});}catch(e){return error(res,e);}});
notasEstadosFinancierosRoutes.delete('/:id',escritura,async(req,res)=>{try{const id=z.string().uuid().parse(req.params.id),version=z.coerce.number().int().positive().parse(req.query.version);return res.json({success:true,data:await notas.eliminar(req.empresaId!,id,version,req.user!.id)});}catch(e){return error(res,e);}});
