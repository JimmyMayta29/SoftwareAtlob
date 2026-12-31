import { reportePle } from '../services/reportePle';
import { conTurno } from '../services/turnosEstudio';
import { successResponse } from '../utils/response';
import { z } from 'zod';
import { Request, Router } from 'express';
import { pleController } from '../controllers/pleController';
import { requireEmpresaMembership } from '../middlewares/auth';
import { pleExportService } from '../services/pleExportService';
import { empresaRepository } from '../repositories/empresaRepository';
import { empresaDemoService } from '../services/empresaDemoService';
import { errorResponse } from '../utils/response';
import { sanitizarMensaje } from '../utils/seguridadDatos';

const router = Router();
const asegurarMembresia = requireEmpresaMembership();

function codigoLibroSolicitado(req: Request) {
  return (req.query.codigoLibro as string) || (req.body?.codigoLibro as string) || '080100';
}

// Submódulo Independiente: PLE (Programa de Libros Electrónicos 5.2)

// 0. Generación directa compatible (/api/sunat/ple/generar)
router.all('/sunat/ple/generar', (req, res, next) => {
  if (req.query.empresaId !== undefined) {
    if (typeof req.query.empresaId !== 'string') return errorResponse(res, 'EMPRESA_NO_ESPECIFICADA', 400);
    req.empresaId = req.query.empresaId;
  }
  return asegurarMembresia(req, res, next);
}, async (req: any, res) => {
  try {
    const empresaId = req.empresaId;
    if (!empresaId) return errorResponse(res, 'EMPRESA_NO_ESPECIFICADA', 400);
    const periodo = (req.query.periodo as string) || (req.body?.periodo as string) || '2026-03';
    const codigoLibro = codigoLibroSolicitado(req);
    const userId = req.user.id;
    await empresaDemoService.validarOperacionOficialPermitida(empresaId, 'PLE_ENVIO');
    const empresa = await empresaRepository.obtenerPorId(empresaId);
    if (!empresa) return errorResponse(res, 'EMPRESA_NO_ENCONTRADA', 404);

    const exp = await pleExportService.exportarLibro(
      empresaId as string,
      periodo,
      codigoLibro,
      empresa.ruc,
      userId,
      { sinMovimiento: false, esOficial: true }
    );

    return res.status(200).json({
      status: 'success',
      data: {
        contenidoTxt: exp.contenidoTxt,
        nombreArchivo: exp.nombreArchivo,
        ...(codigoLibro === '050200' ? { borradores: exp.detalleValidaciones.asientosBorrador } : {})
      }
    });
  } catch (err: any) {
    const mensaje = sanitizarMensaje(err);
    return errorResponse(res, mensaje, codigoLibroSolicitado(req) === '050100' && mensaje === 'DATABASE_NO_DISPONIBLE' ? 503 : 400);
  }
});

const consulta = z.object({periodo:z.string(),codigo:z.string().regex(/^\d{6}$/),manual:z.literal('1').optional()});
router.get('/empresas/:id/ple/reporte', async(req,res)=>{
  try{
    const {periodo,codigo,manual}=consulta.parse(req.query);
    const datos=await conTurno('exportacion',()=>reportePle(req.params.id,periodo,codigo,!!manual));
    return successResponse(res,datos);
  }catch(err){return errorResponse(res,sanitizarMensaje(err),400);}
});
router.post('/empresas/:id/ple/complemento',requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']),async(req,res)=>{
  try{
    const data=consulta.extend({nombre:z.string().max(37),txt:z.string().max(8000000)}).parse(req.body);
    const reporte=await reportePle(req.params.id,data.periodo,data.codigo,true,{nombre:data.nombre,txt:data.txt,actor:req.user!.id});
    return successResponse(res,reporte);
  }catch(err){return errorResponse(res,sanitizarMensaje(err),400);}
});

// 1. Catálogo y prevalidación de libros PLE
router.get('/empresas/:id/ple/libros', pleController.listarLibros);
router.get('/empresas/:id/ple/prevalidar', pleController.prevalidar);

// 2. Exportación directa y en cola asíncrona
router.post('/empresas/:id/ple/exportar', pleController.exportar);
router.post('/empresas/:id/ple/exportar-job', pleController.exportarJob);
router.get('/sunat-jobs/:id', requireEmpresaMembership(), pleController.consultarJob);

// 3. Consulta de archivos generados
router.get('/empresas/:id/ple/exportaciones', pleController.listarExportaciones);
router.get('/ple-exportaciones/:id', requireEmpresaMembership(), pleController.obtenerExportacion);

// 4. Lector y validador de archivos TXT PLE informando errores por línea y columna
router.post('/ple/validar-txt', pleController.validarTxt);

// 5. Historial de generaciones PLE con hash SHA-256
router.get('/empresas/:id/ple/historial', pleController.listarHistorial);

export const pleRoutes = router;

