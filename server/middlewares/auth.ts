import { fueraDePeriodoDemo } from './periodoDemo';
import { AVISO_DEMO } from '../../shared/periodoDemo';
import { comprobarEquipo } from '../services/accesoWeb';
import { leerAccesoCentral, verificarPuesto, type Puesto } from '../services/sesionLicencia';
import { Request, Response, NextFunction } from 'express';
import { conContextoEmpresa, conContextoUsuario } from '../config/database';
import { errorResponse } from '../utils/response';
import { authJwtService, normalizarRol, RolEstudio } from '../services/authJwtService';
import { totpService } from '../services/totpService';

export interface AuthUser {
  puesto?: Puesto;
  id: string;
  email: string;
  tenantId?: string;
  nombres?: string;
  apellidos?: string;
  nombre?: string;
  rolGlobal?: RolEstudio | string;
  mfaVerificado?: boolean;
  empresasPermitidas?: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      empresaId?: string;
      userRolEnEmpresa?: RolEstudio | string;
    }
  }
}

export const ROLES_ESCRITURA: RolEstudio[] = ['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE'];
export const ROLES_LECTURA: RolEstudio[] = [...ROLES_ESCRITURA, 'AUDITOR_REVISOR'];

const accesos = new WeakMap<Request, Pick<NonNullable<Awaited<ReturnType<typeof leerAccesoCentral>>>, 'licencia' | 'activos'>>();
export const accesoVerificado = (req: Request) => accesos.get(req);

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (req.user) return conContextoUsuario(req.user.id, next);
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return errorResponse(res, 'AUTENTICACION_REQUERIDA', 401);
  try {
    const claims = authJwtService.verificarAccessToken(header.slice(7));
    const acceso = process.env.ATLOB_PILOTO_WEB === '1'
      ? await leerAccesoCentral(claims.puesto, claims.sub) : undefined;
    if (!acceso) await verificarPuesto(claims.puesto, claims.sub);
    const usuario = acceso
      ? { ...acceso.usuario, rolGlobal: normalizarRol(acceso.usuario.rol) }
      : await authJwtService.obtenerUsuarioPorId(claims.sub);
    if (acceso) accesos.set(req, { licencia: acceso.licencia, activos: acceso.activos });
    if (!usuario?.isActive) return errorResponse(res, 'SESION_INVALIDA', 401);
    comprobarEquipo(usuario.id, claims.mfaVerificado && usuario.mfaActivado, claims.puesto?.huella);
    req.user = {
      puesto: claims.puesto,
      id: usuario.id, email: usuario.email, nombre: usuario.nombre,
      rolGlobal: usuario.rolGlobal, mfaVerificado: claims.mfaVerificado,
      empresasPermitidas: claims.empresasPermitidas
    };
    req.empresaId = claims.empresaId;
    req.userRolEnEmpresa = undefined;
    return conContextoUsuario(usuario.id, next);
  } catch {
    return errorResponse(res, 'SESION_INVALIDA: Inicie sesión de nuevo.', 401);
  }
}

export function requireRol(roles: Array<RolEstudio | string>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return errorResponse(res, 'AUTENTICACION_REQUERIDA', 401);
    if (!roles.includes(req.user.rolGlobal!)) return errorResponse(res, 'PERMISO_INSUFICIENTE', 403);
    return next();
  };
}

import { agruparLecturas } from '../services/lecturasSimultaneas';
const agruparPermisos = agruparLecturas<Awaited<ReturnType<typeof authJwtService.obtenerMembresias>>>(10);
const permisosSolicitud = new WeakMap<Request, { empresa: string, usuario: string, datos: ReturnType<typeof authJwtService.obtenerMembresias> }>();

export function requireEmpresaMembership(rolesPermitidos?: Array<RolEstudio | string>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return errorResponse(res, 'AUTENTICACION_REQUERIDA', 401);
    const rutaEmpresa = req.route?.path?.startsWith('/empresas/') || req.baseUrl?.endsWith('/empresas');
    const empresaId = req.params?.empresaId || (rutaEmpresa ? req.params?.id : undefined) || req.empresaId;
    if (!empresaId) return errorResponse(res, 'EMPRESA_REQUERIDA', 400);
    try {
      let permisos = permisosSolicitud.get(req);
      if (permisos?.usuario !== req.user.id || permisos.empresa !== empresaId) {
        const empresa = String(empresaId), usuario = req.user.id;
        const datos = agruparPermisos(JSON.stringify([usuario, empresa]),
          () => authJwtService.obtenerMembresias(usuario, undefined, empresa));
        permisos = { empresa, usuario, datos };
        permisosSolicitud.set(req, permisos);
      }
      const membresias = await permisos.datos;
      const membresia = membresias.find(m => m.empresaId === empresaId && m.estado === 'ACTIVO');
      const rol = membresia?.rolEnEmpresa;
      const esLectura = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
      const permitidos = rolesPermitidos ?? (esLectura ? ROLES_LECTURA : ROLES_ESCRITURA);
      if (!rol || !permitidos.includes(rol)) return errorResponse(res, 'PERMISO_INSUFICIENTE', 403);
      if (membresia?.esDemo && [req.params, req.query, req.body].some(fueraDePeriodoDemo)) {
        return errorResponse(res, AVISO_DEMO, 403);
      }
      req.empresaId = String(empresaId);
      req.userRolEnEmpresa = rol;
      return conContextoEmpresa(req.empresaId, req.user.id, next);
    } catch {
      return errorResponse(res, 'No se pudo verificar el acceso a la empresa.', 503);
    }
  };
}

export function requireMfa() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return errorResponse(res, 'AUTENTICACION_REQUERIDA', 401);
    if (req.user.rolGlobal !== 'ADMINISTRADOR') return errorResponse(res, 'PERMISO_INSUFICIENTE', 403);
    try {
      const mfaRequerido = await authJwtService.obtenerMfaRequeridoEstudio();
      const usuario = await authJwtService.obtenerUsuarioPorId(req.user.id);
      if (!mfaRequerido && !usuario?.mfaActivado) return next();
      const codigo = req.headers['x-totp-code'];
      if (!codigo && req.user.mfaVerificado) return next();
      if (typeof codigo !== 'string' || !usuario?.mfaSecret || !totpService.validarToken(usuario.mfaSecret, codigo)) {
        return errorResponse(res, 'MFA_CODIGO_INVALIDO', 403);
      }
      return next();
    } catch {
      return errorResponse(res, 'No se pudo verificar el segundo factor.', 503);
    }
  };
}
