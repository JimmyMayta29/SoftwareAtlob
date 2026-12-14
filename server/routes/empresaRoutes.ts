import { Router } from 'express';
import { empresaController, crearEmpresaSchema, credencialesSunatSchema } from '../controllers/empresaController';
import { requireAuth, requireEmpresaMembership, requireRol } from '../middlewares/auth';
import { validateBody } from '../middlewares/validate';
import { consultarControlCalidad } from '../services/controlCalidadService';
import { successResponse, errorResponse } from '../utils/response';
import { sanitizarMensaje } from '../utils/seguridadDatos';

const router = Router();

router.use(requireAuth);

router.get('/', empresaController.listar);
router.get('/:id/control-calidad', requireEmpresaMembership(), async (req, res) => {
  const periodo = String(req.query.periodo || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return errorResponse(res, 'PERIODO_INVALIDO', 400);
  try { return successResponse(res, await consultarControlCalidad(req.empresaId!, periodo, req.user!.id)); }
  catch (error) { return errorResponse(res, sanitizarMensaje(error), 503); }
});
router.get('/:id', requireEmpresaMembership(), empresaController.obtener);
router.get('/:id/verificar-acceso', requireEmpresaMembership(), (req, res) => {
  res.json({
    permitida: true,
    empresaId: req.empresaId,
    rolEnEmpresa: req.userRolEnEmpresa,
    usuarioId: req.user?.id
  });
});
router.post('/', requireRol(['ADMINISTRADOR']), validateBody(crearEmpresaSchema), empresaController.crear);

router.post(
  '/:id/credenciales-sunat',
  requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']),
  validateBody(credencialesSunatSchema),
  empresaController.actualizarCredencialesSunat
);

router.put(
  '/:id/metodo-inventario',
  requireEmpresaMembership(['ADMINISTRADOR']),
  empresaController.actualizarMetodoInventario
);

router.put(
  '/:id',
  requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']),
  empresaController.actualizar
);

export const empresaRoutes = router;
