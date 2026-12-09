import { Router } from 'express';
import { backupEmpresaController } from '../controllers/backupEmpresaController';
import { requireAuth, requireEmpresaMembership, requireRol } from '../middlewares/auth';

export const backupEmpresaRoutes = Router();

backupEmpresaRoutes.use(requireAuth);

backupEmpresaRoutes.post('/respaldos/empresa-nueva/vista-previa', requireRol(['ADMINISTRADOR']), backupEmpresaController.vistaPreviaEmpresaNueva);
backupEmpresaRoutes.post('/respaldos/empresa-nueva', requireRol(['ADMINISTRADOR']), backupEmpresaController.restaurarEmpresaNueva);

backupEmpresaRoutes.get(
  '/empresas/:empresaId/backups',
  requireEmpresaMembership(),
  backupEmpresaController.listar
);

backupEmpresaRoutes.get('/empresas/:empresaId/backups/programacion', requireEmpresaMembership(['ADMINISTRADOR']), backupEmpresaController.leerProgramacion);
backupEmpresaRoutes.put('/empresas/:empresaId/backups/programacion', requireEmpresaMembership(['ADMINISTRADOR']), backupEmpresaController.guardarProgramacion);

backupEmpresaRoutes.post(
  '/empresas/:empresaId/backups/generar',
  requireEmpresaMembership(['ADMINISTRADOR']),
  backupEmpresaController.generar
);

backupEmpresaRoutes.post(
  '/empresas/:empresaId/backups/auto-check',
  requireEmpresaMembership(['ADMINISTRADOR']),
  backupEmpresaController.autoCheck
);

backupEmpresaRoutes.get(
  '/empresas/:empresaId/backups/:backupId/descargar',
  requireEmpresaMembership(),
  backupEmpresaController.descargar
);

backupEmpresaRoutes.post(
  '/empresas/:empresaId/backups/verificar',
  requireEmpresaMembership(['ADMINISTRADOR']),
  backupEmpresaController.verificar
);

backupEmpresaRoutes.post(
  '/empresas/:empresaId/backups/restaurar',
  requireEmpresaMembership(['ADMINISTRADOR']),
  backupEmpresaController.restaurar
);
