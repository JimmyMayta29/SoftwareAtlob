import { consultarContribuyente } from '../services/consultaContribuyente';
import { successResponse, errorResponse } from '../utils/response';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { Router } from 'express';
import { empresaController, crearEmpresaSchema, credencialesSunatSchema } from '../controllers/empresaController';
import { requireAuth, requireEmpresaMembership, requireRol } from '../middlewares/auth';
import { validateBody } from '../middlewares/validate';

const router = Router();

router.use(requireAuth);

router.get('/consulta-ruc/:ruc', requireRol(['ADMINISTRADOR']), async (req, res) => {
  try { return successResponse(res, { ...await consultarContribuyente(req.params.ruc), origen: 'API_SUNAT' }); }
  catch (error) { return errorResponse(res, sanitizarMensaje(error), 400); }
});
router.get('/', empresaController.listar);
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
