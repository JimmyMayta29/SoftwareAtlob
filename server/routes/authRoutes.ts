import { licenciaFirmadaConfigurada } from '../services/licenciaFirmada';
import { licenciaService } from '../services/licenciaService';
import { esWeb } from '../services/accesoWeb';
import { Router, Request, Response } from 'express';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { authJwtService } from '../services/authJwtService';
import { auditoriaChainService } from '../services/auditoriaChainService';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { cryptoService } from '../services/cryptoService';
import { requireAuth, requireEmpresaMembership, requireMfa, requireRol } from '../middlewares/auth';
import { successResponse, errorResponse } from '../utils/response';
import { sireService, CONEXIONES_SUNAT_MEMORIA } from '../services/sireService';

const router = Router();

/**
 * POST /api/auth/login
 * Autenticación de usuario con contraseña, TOTP para ADMINISTRADOR y emisión de JWT
 */
router.post('/login', async (req: Request, res: Response) => {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || req.socket.remoteAddress || '127.0.0.1';
  const { email, usuario, password, totpCode, empresaPreferencia } = req.body;
  const identificador = typeof email === 'string' && email.trim() ? email : usuario;
  if (!identificador || !password) {
    return errorResponse(res, 'El usuario y la contraseña son obligatorios.', 400);
  }
  const datosAcceso = { identificador: String(identificador), direccionIp: ip, userAgent: req.get('user-agent') };

  try {
    // Un puesto imposible se rechaza sin consultar identidades. La reserva
    // definitiva sigue validando la licencia bajo bloqueo tras autenticar.
    if (process.env.ATLOB_PILOTO_WEB === '1' && licenciaFirmadaConfigurada()) {
      const { numero } = req.body;
      const licencia = await licenciaService.obtenerLicencia();
      if (!licencia || !Number.isSafeInteger(numero) || numero < 1 || numero > licencia.maxUsuarios) {
        throw new Error('NUMERO_INVALIDO: Revise el número de usuario de su licencia.');
      }
    }
    const resultado = await authJwtService.login(identificador, password, totpCode, empresaPreferencia, ip, req.body.numero);
    await auditoriaRepository.registrarAcceso({ ...datosAcceso, usuario: resultado.usuario })
      .catch(error => console.error('Error al registrar el ingreso:', sanitizarMensaje(error)));
    return successResponse(res, resultado, 'Autenticación exitosa.');
  } catch (err: any) {
    const codigoError = String(err.message || '').split(':')[0].trim();
    await auditoriaRepository.registrarAcceso({ ...datosAcceso, razon: codigoError })
      .catch(error => console.error('Error al registrar el intento de ingreso:', sanitizarMensaje(error)));
    const status = err.message.includes('CUENTA_BLOQUEADA_TEMPORALMENTE')
      ? 429
      : err.message.includes('MFA_')
        ? 403
        : err.message.includes('CREDENCIALES_')
          ? 401
          : 400;
    if (esWeb() && !['MFA_REQUERIDO','MFA_CODIGO_INVALIDO','CUENTA_BLOQUEADA_TEMPORALMENTE'].includes(codigoError))
      return errorResponse(res, 'Acceso denegado. Revise sus datos o consulte al administrador.', 401);
    return errorResponse(res, err.message, status);
  }
});

/**
 * POST /api/auth/refresh
 * Renovación de Access Token mediante Refresh Token
 */
router.post('/refresh', async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;
    if (typeof refreshToken !== 'string' || !refreshToken) {
      return errorResponse(res, 'El refresh token es obligatorio.', 400);
    }

    const resultado = await authJwtService.refreshAccessToken(refreshToken);
    return successResponse(res, resultado, 'Token renovado exitosamente.');
  } catch (err: any) {
    return errorResponse(res, err.message, 401);
  }
});

router.post('/logout', requireAuth, async (req: Request, res: Response) => {
  try {
    if (typeof req.body.refreshToken !== 'string') return errorResponse(res, 'El refresh token es obligatorio.', 400);
    await authJwtService.revocarRefreshToken(req.body.refreshToken, req.user!.id);
    return successResponse(res, { sesionRevocada: true });
  } catch {
    return errorResponse(res, 'No se pudo revocar la sesión indicada.', 400);
  }
});

/**
 * POST /api/auth/seleccionar-empresa
 * Cambia la empresa activa en el servidor y emite nuevo Access Token
 */
router.post('/seleccionar-empresa', requireAuth, async (req: Request, res: Response) => {
  try {
    const { empresaId } = req.body;
    if (typeof empresaId !== 'string' || !empresaId) {
      return errorResponse(res, 'Debe especificar el identificador de la empresa.', 400);
    }

    const resultado = await authJwtService.cambiarEmpresaActiva(req.user!.id, empresaId, req.user!.mfaVerificado === true, req.user!.puesto);
    return successResponse(res, resultado, `Empresa activa actualizada a '${empresaId}'.`);
  } catch (err: any) {
    return errorResponse(res, err.message, 403);
  }
});

/**
 * GET /api/auth/perfil
 * Retorna los datos del usuario y sus permisos asignados
 */
router.get('/sesion', requireAuth, (_req, res) => res.sendStatus(204));

router.get('/perfil', requireAuth, async (req: Request, res: Response) => {
  try {
    const usuario = await authJwtService.obtenerUsuarioPorId(req.user!.id);
    if (!usuario) return errorResponse(res, 'SESION_INVALIDA', 401);
    const membresias = await authJwtService.obtenerMembresias(usuario.id);
    const membresia = membresias.find(m => m.empresaId === req.empresaId);
    return successResponse(res, {
      usuario: { id: usuario.id, email: usuario.email, nombre: usuario.nombre, rolGlobal: usuario.rolGlobal },
      empresaActivaId: membresia?.empresaId || '',
      rolEnEmpresa: membresia?.rolEnEmpresa || usuario.rolGlobal,
      empresasPermitidas: membresias.map(m => m.empresaId)
    });
  } catch {
    return errorResponse(res, 'No se pudo consultar el perfil actual.', 503);
  }
});

/**
 * GET /api/auditoria/verificar-integridad
 * Valida la integridad criptográfica de la cadena de auditoría (Fase 7.5)
 */
router.get('/auditoria/verificar-integridad', requireAuth, requireEmpresaMembership(), async (req: Request, res: Response) => {
  try {
    const empresaId = req.empresaId!;
    const resultado = await auditoriaChainService.verificarIntegridad(empresaId);
    return successResponse(res, resultado, resultado.mensaje);
  } catch (err: any) {
    return errorResponse(res, err.message, 500);
  }
});

/**
 * POST /api/sunat/recifrar-v2
 * Job de migración para recifrar credenciales de v1 a v2 con Envelope Encryption y AAD (Fase 7.4)
 */
router.post('/sunat/recifrar-v2', requireAuth, requireEmpresaMembership(['ADMINISTRADOR']), requireRol(['ADMINISTRADOR']), requireMfa(), async (req: Request, res: Response) => {
  try {
    const empresaId = req.empresaId!;
    const conexion = CONEXIONES_SUNAT_MEMORIA[empresaId];
    if (!conexion) {
      return errorResponse(res, 'No existen credenciales registradas para esta empresa.', 404);
    }

    const reporte = await cryptoService.reencriptarV1aV2(empresaId, {
      usuarioSol: conexion.usuarioSolEncrypted,
      claveSol: conexion.claveSolEncrypted,
      clientId: conexion.clientIdEncrypted,
      clientSecret: conexion.clientSecretEncrypted
    });

    // Actualizar registro en memoria/BD
    if (reporte.resultados.usuarioSol) conexion.usuarioSolEncrypted = reporte.resultados.usuarioSol;
    if (reporte.resultados.claveSol) conexion.claveSolEncrypted = reporte.resultados.claveSol;
    if (reporte.resultados.clientId) conexion.clientIdEncrypted = reporte.resultados.clientId;
    if (reporte.resultados.clientSecret) conexion.clientSecretEncrypted = reporte.resultados.clientSecret;

    return successResponse(res, {
      empresaId,
      migrados: reporte.migrados,
      yaEnV2: reporte.yaEnV2,
      estado: 'COMPLETADO_SIN_DOWNTIME'
    }, 'Credenciales migradas exitosamente a Envelope Encryption v2.');
  } catch (err: any) {
    return errorResponse(res, sanitizarMensaje(err), 500);
  }
});

/**
 * GET /api/sunat/recomendacion-seguridad
 * Documentación y perfil recomendado para usuario secundario SOL
 */
router.get('/sunat/recomendacion-seguridad', (req: Request, res: Response) => {
  const recomendacion = cryptoService.obtenerRecomendacionSeguridadSol();
  return successResponse(res, recomendacion);
});

export const authRoutes = router;
