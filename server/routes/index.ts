import {cargarFuentesReporte} from '../services/fuentesReporteService';
import { consultarContribuyente } from '../services/consultaContribuyente';
import { successResponse, errorResponse } from '../utils/response';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { Router } from 'express';
import { empresaRoutes } from './empresaRoutes';
import { parametroRoutes } from './parametroRoutes';
import { migrationRoutes } from './migrationRoutes';
import { asientoRoutes } from './asientoRoutes';
import { operacionesRoutes } from './operacionesRoutes';
import { tesoreriaPlanillaRoutes } from './tesoreriaPlanillaRoutes';
import { sireRoutes } from './sireRoutes';
import { pleRoutes } from './pleRoutes';
import { tributarioAnualRoutes } from './tributarioAnualRoutes';
import { activosKardexRoutes } from './activosKardexRoutes';
import { sistemaAuditRoutes } from './sistemaAuditRoutes';
import { liquidacionIgvRoutes } from './liquidacionIgvRoutes';
import { prorrataIgvRoutes } from './prorrataIgvRoutes';
import { djRentaAnualRoutes } from './djRentaAnualRoutes';
import { daotRoutes } from './daotRoutes';
import { cronogramaVencimientosRoutes } from './cronogramaVencimientosRoutes';
import { descargaPrivada } from '../services/descargaPrivada';
import { authRoutes } from './authRoutes';
import { setupRoutes } from './setupRoutes';
import { usuariosRoutes } from './usuariosRoutes';
import { importacionRoutes } from './importacionRoutes';
import { backupEmpresaRoutes } from './backupEmpresaRoutes';
import { consolidacionRoutes } from './consolidacionRoutes';
import { pcgeRoutes } from './pcgeRoutes';
import { subdiarioRoutes } from './subdiarioRoutes';
import { tipoCambioRoutes } from './tipoCambioRoutes';
import { analisisCuentaRoutes } from './analisisCuentaRoutes';
import {notasEstadosFinancierosRoutes} from './notasEstadosFinancierosRoutes';
import { conciliacionV2Routes } from './conciliacionV2Routes';
import { centrosCostoRoutes } from './centrosCostoRoutes';
import { accesoVerificado, requireAuth, requireEmpresaMembership, requireRol } from '../middlewares/auth';
import { empresaGuard } from '../middlewares/empresaGuard';
import { empresaController } from '../controllers/empresaController';
import { xmlImportController } from '../controllers/xmlImportController';
import { db } from '../config/database';
import { licenciaService } from '../services/licenciaService';
import { licenciaFirmadaConfigurada, permiteOperacionConLicenciaVencida } from '../services/licenciaFirmada';
import {
  MODULOS_SOLO_MEMORIA,
  esPeticionEscrituraBloqueableMemoria,
  estaBloqueoMemoriaActivo,
  obtenerEstadoPersistencia
} from '../config/persistencia';

const router = Router();

router.get('/health', (req, res) => {
  const isPostgres = db.isPostgresConnected();
  const disponible = isPostgres || (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test');
  res.status(disponible ? 200 : 503).json({
    status: disponible ? 'UP' : 'DOWN',
    database: isPostgres ? 'POSTGRESQL_CONNECTED' : (disponible ? 'IN_MEMORY_FALLBACK' : 'UNAVAILABLE'),
    environment: process.env.NODE_ENV || 'development',
    version: process.env.npm_package_version || '0.0.0',
    persistenciaCompleta: MODULOS_SOLO_MEMORIA.length === 0,
    timestamp: new Date().toISOString()
  });
});

// Guard de acceso por empresa para rutas /e/:empresaId/...
router.get('/e/:empresaId/verificar-acceso', requireAuth, empresaGuard(), (req, res) => {
  res.json({
    permitida: true,
    empresaId: req.empresaId,
    rolEnEmpresa: req.userRolEnEmpresa,
    usuarioId: req.user?.id
  });
});

router.use('/auth', authRoutes);
router.use('/setup', setupRoutes);
router.use(requireAuth);
router.get('/reportes/fuentes',(_req,res)=>{
 try{res.setHeader('Cache-Control','private, max-age=86400');return successResponse(res,cargarFuentesReporte());}
 catch{return errorResponse(res,'La fuente Arial Narrow no está instalada en el servidor.',503);}
});
router.use(async (req, res, next) => {
  if (!licenciaFirmadaConfigurada() || permiteOperacionConLicenciaVencida(req.method, req.path)) return next();
  if (req.method === 'PATCH' && /^\/usuarios\/[0-9a-f-]+\/estado\/?$/i.test(req.path) && req.body?.activo === false) return next();
  try {
    const acceso = accesoVerificado(req);
    const licencia = acceso?.licencia ?? await licenciaService.obtenerLicencia();
    if (!licencia || !licenciaService.estaVigente(licencia)) {
      return res.status(403).json({ success: false, error: 'LICENCIA_VENCIDA: Contacta a soporte para renovar.' });
    }
    if ((acceso?.activos ?? await licenciaService.usuariosActivos()) > licencia.maxUsuarios) {
      return res.status(403).json({ success: false, error: 'LIMITE_LICENCIA_ALCANZADO: Desactiva usuarios o amplía el cupo.' });
    }
    return next();
  } catch {
    return res.status(503).json({ success: false, error: 'LICENCIA_INVALIDA: Revisa la licencia de la instalación.' });
  }
});
router.get('/sistema/persistencia', (_req, res) => {
  res.json(obtenerEstadoPersistencia());
});
router.use((req, res, next) => {
  if (!estaBloqueoMemoriaActivo()) {
    return next();
  }
  const modulo = esPeticionEscrituraBloqueableMemoria(req.method, req.path);
  if (!modulo) {
    return next();
  }
  return res.status(503).json({
    success: false,
    codigo: 'MODULO_SIN_PERSISTENCIA',
    modulo: modulo.id,
    error: `El módulo '${modulo.nombreVisible}' opera temporalmente en memoria y las escrituras están bloqueadas en producción (ATLOB_BLOQUEAR_MEMORIA=1).`
  });
});
router.use('/descargas', descargaPrivada);
router.use('/', usuariosRoutes);
router.post('/empresas/demo/restablecer', requireRol(['ADMINISTRADOR']), empresaController.restablecerDemo);
router.get('/consultas/ruc/:ruc', requireRol(['ADMINISTRADOR']), async (req, res) => {
  try { return successResponse(res, { ...await consultarContribuyente(req.params.ruc), origen: 'API_SUNAT' }); }
  catch (error) { return errorResponse(res, sanitizarMensaje(error), 400); }
});
router.use('/empresas/:empresaId', requireEmpresaMembership());
router.get('/empresas/:empresaId/comprobantes-xml', xmlImportController.listar);
router.post('/empresas/:empresaId/comprobantes-xml/importar', xmlImportController.importar);
router.use('/empresas/:empresaId/plan-cuentas', pcgeRoutes);
router.use('/empresas/:empresaId/subdiarios', subdiarioRoutes);
router.use('/empresas/:empresaId/analisis-cuentas', analisisCuentaRoutes);
router.use('/empresas/:empresaId/notas-estados-financieros',notasEstadosFinancierosRoutes);
router.use('/empresas/:empresaId/conciliacion-v2', conciliacionV2Routes);
router.use('/empresas/:empresaId/centros-costo', centrosCostoRoutes);
router.use('/importacion', importacionRoutes);
router.use('/tipo-cambio', tipoCambioRoutes);
router.use('/', backupEmpresaRoutes);
router.use('/empresas', empresaRoutes);
router.use('/parametros', parametroRoutes);
router.use('/tributos/pdt621', liquidacionIgvRoutes);
router.use('/tributos/prorrata-igv', prorrataIgvRoutes);
router.use('/tributos/renta-anual', djRentaAnualRoutes);
router.use('/tributos/daot', daotRoutes);
router.use('/tributos/cronograma', cronogramaVencimientosRoutes);
router.use('/migration', migrationRoutes);
router.use('/', consolidacionRoutes);
router.use('/', asientoRoutes);
router.use('/', operacionesRoutes);
router.use('/', tesoreriaPlanillaRoutes);
router.use('/', sireRoutes);
router.use('/', pleRoutes);
router.use('/', tributarioAnualRoutes);
router.use('/', activosKardexRoutes);
router.use('/', sistemaAuditRoutes);

export const apiRoutes = router;
