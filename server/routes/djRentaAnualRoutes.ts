import { Router, Request, Response } from 'express';
import { requireAuth, ROLES_ESCRITURA, ROLES_LECTURA } from '../middlewares/auth';
import { empresaGuard } from '../middlewares/empresaGuard';
import { djRentaAnualService } from '../services/djRentaAnualService';
import { successResponse, errorResponse } from '../utils/response';
import {rentaAnualReporteService} from '../services/rentaAnualReporteService';
import {sanitizarMensaje} from '../utils/seguridadDatos';

const router = Router();

router.use(requireAuth);

router.get('/', empresaGuard({ rolesPermitidos: ROLES_LECTURA, bloquearPeriodoCerrado: false }), async (req: Request, res: Response) => {
  try {
    const empresaId = req.empresaId!;
    const anio = Number(req.query.anio);
    const resultado = await djRentaAnualService.obtenerGuardado(empresaId, anio);
    return successResponse(res, resultado);
  } catch (err: any) {
    return errorResponse(res, sanitizarMensaje(err, 'Error consultando Declaración Anual de Renta'), 400);
  }
});

router.get('/reporte',empresaGuard({rolesPermitidos:ROLES_LECTURA,bloquearPeriodoCerrado:false}),async(req:Request,res:Response)=>{
  try{
    const empresa=req.empresaId!,anio=Number(req.query.anio);
    const estados=await rentaAnualReporteService.generar(empresa,anio);
    const declaracion=await djRentaAnualService.obtenerGuardado(empresa,anio);
    return successResponse(res,{estados,declaracion});
  }catch(e:any){return errorResponse(res,sanitizarMensaje(e),400);}
});

router.post('/calcular', empresaGuard({ rolesPermitidos: ROLES_ESCRITURA }), async (req: Request, res: Response) => {
  try {
    const empresaId = req.empresaId!;
    const {
      anio,
      regimen,
      utilidadContableOverride,
      adicionesManuales,
      reemplazarAdicionesBase,
      deduccionesManuales,
      reemplazarDeduccionesBase,
      sistemaCompensacionPerdidas,
      perdidaArrastrableDeclarada,
      pagosACuentaMensualesOverride,
      saldoAFavorAnterior,
      itanPagado
    } = req.body || {};

    const resultado = await djRentaAnualService.calcularDjAnual(empresaId, Number(anio), {
      regimen,
      utilidadContableOverride: utilidadContableOverride !== undefined ? Number(utilidadContableOverride) : undefined,
      adicionesManuales,
      reemplazarAdicionesBase,
      deduccionesManuales,
      reemplazarDeduccionesBase,
      sistemaCompensacionPerdidas,
      perdidaArrastrableDeclarada: perdidaArrastrableDeclarada !== undefined ? Number(perdidaArrastrableDeclarada) : undefined,
      pagosACuentaMensualesOverride: pagosACuentaMensualesOverride !== undefined ? Number(pagosACuentaMensualesOverride) : undefined,
      saldoAFavorAnterior: saldoAFavorAnterior !== undefined ? Number(saldoAFavorAnterior) : undefined,
      itanPagado: itanPagado !== undefined ? Number(itanPagado) : undefined
    });
    return successResponse(res, resultado);
  } catch (err: any) {
    return errorResponse(res, sanitizarMensaje(err, 'Error procesando Declaración Anual de Renta'), 400);
  }
});

export const djRentaAnualRoutes = router;
