import { ocuparPuesto, verificarPuesto, type Puesto } from './sesionLicencia';
import { licenciaFirmadaConfigurada } from './licenciaFirmada';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import type { PoolClient } from 'pg';
import { db, establecerContextoUsuario } from '../config/database';
import { env } from '../config/env';
import { consumirSegundoFactor, comprobarEquipo, equipoWeb, esWeb } from './accesoWeb';
import { totpService } from './totpService';

export type RolEstudio = 'ADMINISTRADOR' | 'CONTADOR_SENIOR' | 'ASISTENTE_CONTABLE' | 'AUDITOR_REVISOR';

export interface UsuarioEstudioModel {
  id: string;
  email: string;
  passwordHash: string;
  nombre: string;
  rolGlobal: RolEstudio;
  mfaSecret?: string;
  mfaActivado: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface UsuarioEmpresaModel {
  esDemo?: boolean;
  id: string;
  usuarioId: string;
  empresaId: string;
  rolEnEmpresa: RolEstudio;
  estado: 'ACTIVO' | 'INACTIVO' | 'REVOCADO';
  createdAt: string;
}

export interface AccessTokenClaims {
  puesto?: Puesto;
  tokenType: 'access';
  sub: string; // userId
  email: string;
  nombre: string;
  rolGlobal: RolEstudio;
  empresaId: string; // Empresa activa actual
  rolEnEmpresa: RolEstudio;
  mfaVerificado: boolean;
  empresasPermitidas: string[];
}

export interface RefreshTokenModel {
  tokenId: string;
  usuarioId: string;
  empresaId: string;
  expiresAt: number;
  revoked: boolean;
  mfaVerificado: boolean;
}

export interface SesionUsuario {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  usuario: { id: string; email: string; nombre: string; rolGlobal: RolEstudio };
  empresaActivaId: string;
  empresasPermitidas: string[];
  rolEnEmpresa: RolEstudio;
}

// --------------------------------------------------------------------------
// Almacén en Memoria Transaccional para Autenticación y Membresías (Fase 13)
// --------------------------------------------------------------------------
export const USUARIOS_ESTUDIO_MEMORIA: UsuarioEstudioModel[] = [];
export const USUARIOS_EMPRESA_MEMORIA: UsuarioEmpresaModel[] = [];
let MFA_REQUERIDO_ESTUDIO_MEMORIA: boolean | null = null;

interface RegistroIntentosLogin {
  fallos: number;
  ultimoFalloMs: number;
  bloqueadoHastaMs: number;
}
const INTENTOS_FALLIDOS_LOGIN = new Map<string, RegistroIntentosLogin>();
const MAX_INTENTOS_FALLIDOS = 5;
const VENTANA_INTENTOS_MS = 5 * 60 * 1000;
const DURACION_BLOQUEO_BASE_MS = 60 * 1000; // Base 1 minuto progresivo

// Hash bcrypt precalculado para respuesta en tiempo constante ante usuarios inexistentes (previene timing attacks)
const DUMMY_BCRYPT_HASH = '$2a$10$e8kZ1qP6mX7rT9uV3wY5z.A1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P';

export function establecerMfaRequeridoMemoria(requerido: boolean | null): void {
  MFA_REQUERIDO_ESTUDIO_MEMORIA = requerido;
}

export function obtenerMfaRequeridoMemoria(): boolean | null {
  return MFA_REQUERIDO_ESTUDIO_MEMORIA;
}

export function limpiarIntentosFallidosLogin(): void {
  INTENTOS_FALLIDOS_LOGIN.clear();
}

/**
 * Fixture exclusivo para pruebas automatizadas (Fase 7, 7B, 13)
 * Solo se invoca en contextos de testing, nunca en arranque de producción.
 */
export function sembrarUsuariosPrueba(passwordPlano: string) {
  if (env.NODE_ENV === 'production') throw new Error('FIXTURE_NO_PERMITIDO');
  if (USUARIOS_ESTUDIO_MEMORIA.length > 0) return;
  MFA_REQUERIDO_ESTUDIO_MEMORIA = true;
  const HASH_DEFAULT = bcrypt.hashSync(passwordPlano, 8);
  const mfaSecret = totpService.encodeBase32(Buffer.from(env.MFA_SEED_SECRET, 'hex'));

  USUARIOS_ESTUDIO_MEMORIA.push(
    {
      id: 'usr-admin-01',
      email: 'admin@atlob.pe',
      passwordHash: HASH_DEFAULT,
      nombre: 'Administrador General',
      rolGlobal: 'ADMINISTRADOR',
      mfaSecret,
      mfaActivado: true,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'usr-contador-01',
      email: 'contador@atlob.pe',
      passwordHash: HASH_DEFAULT,
      nombre: 'Contador Senior',
      rolGlobal: 'CONTADOR_SENIOR',
      mfaActivado: false,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'usr-asistente-01',
      email: 'asistente@atlob.pe',
      passwordHash: HASH_DEFAULT,
      nombre: 'Asistente Contable',
      rolGlobal: 'ASISTENTE_CONTABLE',
      mfaActivado: false,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'usr-auditor-01',
      email: 'auditor@atlob.pe',
      passwordHash: HASH_DEFAULT,
      nombre: 'Auditor Tributario Revisor',
      rolGlobal: 'AUDITOR_REVISOR',
      mfaActivado: false,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z'
    }
  );

  USUARIOS_EMPRESA_MEMORIA.push(
    { id: 'ue-01', usuarioId: 'usr-admin-01', empresaId: 'emp-01', rolEnEmpresa: 'ADMINISTRADOR', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ue-02', usuarioId: 'usr-admin-01', empresaId: '00000000-0000-0000-0000-000000000001', rolEnEmpresa: 'ADMINISTRADOR', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ue-03', usuarioId: 'usr-admin-01', empresaId: '00000000-0000-0000-0000-000000000002', rolEnEmpresa: 'ADMINISTRADOR', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ue-04', usuarioId: 'usr-contador-01', empresaId: 'emp-01', rolEnEmpresa: 'CONTADOR_SENIOR', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ue-05', usuarioId: 'usr-contador-01', empresaId: '00000000-0000-0000-0000-000000000001', rolEnEmpresa: 'CONTADOR_SENIOR', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ue-06', usuarioId: 'usr-asistente-01', empresaId: 'emp-01', rolEnEmpresa: 'ASISTENTE_CONTABLE', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ue-07', usuarioId: 'usr-asistente-01', empresaId: '00000000-0000-0000-0000-000000000001', rolEnEmpresa: 'ASISTENTE_CONTABLE', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'ue-08', usuarioId: 'usr-auditor-01', empresaId: 'emp-01', rolEnEmpresa: 'AUDITOR_REVISOR', estado: 'ACTIVO', createdAt: '2026-01-01T00:00:00.000Z' }
  );
}

export const REFRESH_TOKENS_MEMORIA: RefreshTokenModel[] = [];

const ACCESS_SECRET = env.JWT_SECRET;
const REFRESH_SECRET = env.JWT_REFRESH_SECRET;
const COLUMNAS_USUARIO = `id, email, password_hash AS "passwordHash", nombre, rol_global AS "rolGlobal",
  mfa_secret AS "mfaSecret", mfa_activado AS "mfaActivado", is_active AS "isActive", created_at AS "createdAt"`;

function consultarControl(sql: string, parametros: any[], client?: PoolClient) {
  return client ? client.query(sql, parametros) : db.queryControl(sql, parametros);
}

function exigirAlmacenDisponible() {
  if (!db.isPostgresConnected() && (env.NODE_ENV === 'production' || env.DATABASE_URL)) throw new Error('DATABASE_NO_DISPONIBLE');
}

export function normalizarRol(rol: string): RolEstudio {
  const roles: Record<string, RolEstudio> = {
    ADMINISTRADOR: 'ADMINISTRADOR', ADMIN_ESTUDIO: 'ADMINISTRADOR',
    CONTADOR: 'CONTADOR_SENIOR', CONTADOR_SENIOR: 'CONTADOR_SENIOR',
    ASISTENTE: 'ASISTENTE_CONTABLE', ASISTENTE_CONTABLE: 'ASISTENTE_CONTABLE',
    AUDITOR: 'AUDITOR_REVISOR', AUDITOR_REVISOR: 'AUDITOR_REVISOR'
  };
  if (!roles[rol]) throw new Error('ROL_INVALIDO: El usuario no tiene un rol reconocido.');
  return roles[rol];
}

export const authJwtService = {
  ACCESS_EXPIRATION_SECONDS: 15 * 60,
  REFRESH_EXPIRATION_DAYS: 7,

  async obtenerUsuarioPorId(id: string, client?: PoolClient): Promise<UsuarioEstudioModel | null> {
    exigirAlmacenDisponible();
    if (db.isPostgresConnected()) {
      const resultado = await consultarControl(
        `SELECT ${COLUMNAS_USUARIO} FROM usuarios_estudio WHERE id = $1 AND is_active = TRUE`, [id], client
      );
      const usuario = resultado.rows[0];
      return usuario ? { ...usuario, rolGlobal: normalizarRol(usuario.rolGlobal) } : null;
    }
    return USUARIOS_ESTUDIO_MEMORIA.find(u => u.id === id && u.isActive) || null;
  },

  async obtenerMembresias(usuarioId: string, client?: PoolClient, empresaId?: string): Promise<UsuarioEmpresaModel[]> {
    exigirAlmacenDisponible();
    if (db.isPostgresConnected()) {
      const leer = async (conexion: PoolClient) => {
        const resultado = await consultarControl(`
          SELECT COALESCE(ue.id, e.id) AS id, u.id AS "usuarioId", e.id AS "empresaId", e.es_demo AS "esDemo",
                 CASE WHEN u.rol_global = 'ADMINISTRADOR' THEN 'ADMINISTRADOR' ELSE ue.rol_en_empresa END AS "rolEnEmpresa",
                 'ACTIVO' AS estado, COALESCE(ue.created_at, e.created_at) AS "createdAt"
          FROM empresas e JOIN usuarios_estudio u ON u.id = $1 AND u.is_active = TRUE
          LEFT JOIN usuario_empresa ue ON ue.empresa_id = e.id AND ue.usuario_id = u.id
          WHERE e.is_active = TRUE ${empresaId ? 'AND e.id = $2' : ''} AND (ue.estado = 'ACTIVO' OR (
            u.rol_global = 'ADMINISTRADOR' AND e.tenant_id = (SELECT tenant_id FROM estudio_configuracion WHERE id = TRUE)
          ))
          ORDER BY COALESCE(ue.created_at, e.created_at), e.id
        `, empresaId ? [usuarioId, empresaId] : [usuarioId], conexion);
        return resultado.rows.map(m => ({ ...m, rolEnEmpresa: normalizarRol(m.rolEnEmpresa) }));
      };
      // La transaccion nueva ya aplica el contexto de usuario antes de la consulta.
      if (!client) return db.withUsuarioTransaction(usuarioId, leer);
      await establecerContextoUsuario(client, usuarioId);
      return leer(client);
    }
    const membresias = USUARIOS_EMPRESA_MEMORIA.filter(m => m.usuarioId === usuarioId && m.estado === 'ACTIVO');
    if (USUARIOS_ESTUDIO_MEMORIA.some(u => u.id === usuarioId && u.isActive && u.rolGlobal === 'ADMINISTRADOR')) {
      const { empresaRepository } = await import('../repositories/empresaRepository');
      const { setupService } = await import('./setupService');
      const { estudio } = await setupService.obtenerEstadoSetup();
      const empresas = await empresaRepository.listarPorUsuario(usuarioId);
      for (const empresa of empresas.filter(e => e.tenantId === estudio?.tenantId && !membresias.some(m => m.empresaId === e.id))) {
        membresias.push({ id: empresa.id, usuarioId, empresaId: empresa.id, rolEnEmpresa: 'ADMINISTRADOR', estado: 'ACTIVO', createdAt: empresa.createdAt });
      }
      return membresias.map(m => ({ ...m, rolEnEmpresa: 'ADMINISTRADOR' }));
    }
    return membresias;
  },

  async emitirSesion(usuario: UsuarioEstudioModel, mfaVerificado: boolean, empresaPreferencia?: string, client?: PoolClient, puesto?: Puesto): Promise<SesionUsuario> {
    if (db.isPostgresConnected() && !client) {
      return db.withUsuarioTransaction(usuario.id, conexion => this.emitirSesion(usuario, mfaVerificado, empresaPreferencia, conexion, puesto));
    }
    const membresias = await this.obtenerMembresias(usuario.id, client);
    if (!membresias.length && usuario.rolGlobal !== 'ADMINISTRADOR') {
      throw new Error('SIN_EMPRESAS_ASIGNADAS: El usuario no tiene empresas asignadas en el estudio contable.');
    }
    const empresasPermitidas = membresias.map(m => m.empresaId);
    const empresaActivaId = empresaPreferencia && empresasPermitidas.includes(empresaPreferencia)
      ? empresaPreferencia : empresasPermitidas[0] || '';
    const rolEnEmpresa = membresias.find(m => m.empresaId === empresaActivaId)?.rolEnEmpresa || usuario.rolGlobal;
    const claims: AccessTokenClaims = {
      puesto,
      tokenType: 'access', sub: usuario.id, email: usuario.email, nombre: usuario.nombre,
      rolGlobal: usuario.rolGlobal, empresaId: empresaActivaId, rolEnEmpresa, mfaVerificado, empresasPermitidas
    };
    const accessToken = jwt.sign(claims, ACCESS_SECRET, { algorithm: 'HS256', expiresIn: this.ACCESS_EXPIRATION_SECONDS });
    const tokenId = crypto.randomUUID();
    const expiresAt = Date.now() + this.REFRESH_EXPIRATION_DAYS * 24 * 3600 * 1000;
    const refreshToken = jwt.sign(
      { puesto, tokenType: 'refresh', sub: usuario.id, jti: tokenId, empresaId: empresaActivaId },
      REFRESH_SECRET, { algorithm: 'HS256', expiresIn: `${this.REFRESH_EXPIRATION_DAYS}d` }
    );
    if (db.isPostgresConnected()) {
      await consultarControl(`
        INSERT INTO refresh_tokens (token_id, usuario_id, empresa_id, expires_at, revoked, mfa_verificado)
        VALUES ($1, $2, $3, $4, FALSE, $5)
      `, [tokenId, usuario.id, empresaActivaId, new Date(expiresAt), mfaVerificado], client);
    } else {
      REFRESH_TOKENS_MEMORIA.push({ tokenId, usuarioId: usuario.id, empresaId: empresaActivaId, expiresAt, revoked: false, mfaVerificado });
    }
    return {
      accessToken, refreshToken, expiresIn: this.ACCESS_EXPIRATION_SECONDS,
      usuario: { id: usuario.id, email: usuario.email, nombre: usuario.nombre, rolGlobal: usuario.rolGlobal },
      empresaActivaId, empresasPermitidas, rolEnEmpresa
    };
  },

  async obtenerMfaRequeridoEstudio(client?: PoolClient): Promise<boolean> {
    exigirAlmacenDisponible();
    if (db.isPostgresConnected()) {
      const resultado = await consultarControl(
        `SELECT mfa_requerido AS "mfaRequerido" FROM estudio_configuracion WHERE id = TRUE LIMIT 1`,
        [],
        client
      );
      return resultado.rows[0]?.mfaRequerido === true;
    }
    if (MFA_REQUERIDO_ESTUDIO_MEMORIA !== null) return MFA_REQUERIDO_ESTUDIO_MEMORIA;
    return USUARIOS_ESTUDIO_MEMORIA.some(u => u.rolGlobal === 'ADMINISTRADOR' && u.isActive && u.mfaActivado);
  },

  async login(email: string, passwordPlano: string, totpCode?: string, empresaPreferencia?: string, origenIp?: string, numero?: number): Promise<SesionUsuario> {
    exigirAlmacenDisponible();
    if (typeof email !== 'string' || typeof passwordPlano !== 'string') {
      throw new Error('CREDENCIALES_INVALIDAS: Usuario o contraseña incorrectos.');
    }
    const emailNormalizado = email.toLowerCase().trim();
    const claveIp = esWeb() ? equipoWeb.getStore()?.huella : origenIp ? `ip:${origenIp.trim()}` : '';
    const ahora = Date.now();

    const regUsuario = INTENTOS_FALLIDOS_LOGIN.get(emailNormalizado);
    const regIp = claveIp ? INTENTOS_FALLIDOS_LOGIN.get(claveIp) : undefined;
    const registroBloqueante = (regUsuario && regUsuario.bloqueadoHastaMs > ahora)
      ? regUsuario
      : (regIp && regIp.bloqueadoHastaMs > ahora)
        ? regIp
        : null;

    if (registroBloqueante) {
      const segundosRestantes = Math.max(1, Math.ceil((registroBloqueante.bloqueadoHastaMs - ahora) / 1000));
      throw new Error(`CUENTA_BLOQUEADA_TEMPORALMENTE: Demasiados intentos fallidos. Espere ${segundosRestantes} segundos antes de volver a intentar.`);
    }

    let usuario: UsuarioEstudioModel | undefined;
    if (db.isPostgresConnected()) {
      const resultado = await db.query(`SELECT ${COLUMNAS_USUARIO} FROM usuarios_estudio WHERE lower(email) = $1 AND is_active = TRUE`, [emailNormalizado]);
      if (resultado.rows[0]) usuario = { ...resultado.rows[0], rolGlobal: normalizarRol(resultado.rows[0].rolGlobal) };
    } else {
      usuario = USUARIOS_ESTUDIO_MEMORIA.find(u => u.email.toLowerCase() === emailNormalizado && u.isActive);
    }

    // Tiempo constante: evaluar bcrypt tanto si el usuario existe como si no existe
    const hashAComparar = usuario ? usuario.passwordHash : DUMMY_BCRYPT_HASH;
    const passwordValida = await bcrypt.compare(passwordPlano, hashAComparar);

    if (!usuario || !passwordValida) {
      const registrarFallo = (clave: string) => {
        const reg = INTENTOS_FALLIDOS_LOGIN.get(clave);
        const dentroVentana = reg && (ahora - reg.ultimoFalloMs) <= VENTANA_INTENTOS_MS;
        const fallos = dentroVentana ? reg.fallos + 1 : 1;
        let bloqueadoHastaMs = 0;
        if (fallos >= MAX_INTENTOS_FALLIDOS) {
          const exceso = fallos - MAX_INTENTOS_FALLIDOS;
          const factor = Math.min(15, Math.pow(2, exceso)); // 1m, 2m, 4m, 8m... max 15m
          bloqueadoHastaMs = ahora + (DURACION_BLOQUEO_BASE_MS * factor);
        }
        INTENTOS_FALLIDOS_LOGIN.set(clave, { fallos, ultimoFalloMs: ahora, bloqueadoHastaMs });
      };

      registrarFallo(emailNormalizado);
      if (claveIp) registrarFallo(claveIp);

      throw new Error('CREDENCIALES_INVALIDAS: Usuario o contraseña incorrectos.');
    }

    // Login con contraseña correcta: limpiar historial de fallos
    INTENTOS_FALLIDOS_LOGIN.delete(emailNormalizado);
    if (claveIp) INTENTOS_FALLIDOS_LOGIN.delete(claveIp);

    const mfaRequeridoEstudio = await this.obtenerMfaRequeridoEstudio();
    const exigeMfa = esWeb() || usuario.mfaActivado || (mfaRequeridoEstudio && usuario.rolGlobal === 'ADMINISTRADOR');
    let mfaVerificado = false;
    if (exigeMfa) {
      if ((esWeb() && !usuario.mfaActivado) || !usuario.mfaSecret) throw new Error('MFA_NO_CONFIGURADO: El usuario requiere configuración inicial de MFA.');
      if (!totpCode) throw new Error('MFA_REQUERIDO: Ingrese código TOTP de 6 dígitos para completar la autenticación.');
      if (!totpService.validarToken(usuario.mfaSecret, totpCode)) throw new Error('MFA_CODIGO_INVALIDO: Código de autenticación TOTP incorrecto o expirado.');
      mfaVerificado = true;
    }
    comprobarEquipo(usuario.id, mfaVerificado, equipoWeb.getStore()?.huella);
    if (esWeb() && !consumirSegundoFactor(usuario.id, totpCode!)) throw Error('MFA_CODIGO_INVALIDO: Espere un nuevo código.');
    if (licenciaFirmadaConfigurada()) {
      return db.withUsuarioTransaction(usuario.id, async client => {
        const puesto = await ocuparPuesto(client, numero ?? 0, usuario.id);
        return this.emitirSesion(usuario, mfaVerificado, empresaPreferencia, client, puesto);
      });
    }
    return this.emitirSesion(usuario, mfaVerificado, empresaPreferencia);
  },

  async cambiarEmpresaActiva(userId: string, nuevaEmpresaId: string, mfaVerificado = false, puesto?: Puesto): Promise<SesionUsuario> {
    const usuario = await this.obtenerUsuarioPorId(userId);
    if (!usuario) throw new Error('USUARIO_NO_ENCONTRADO: Usuario no existe o está inactivo.');
    if (!(await this.obtenerMembresias(userId)).some(m => m.empresaId === nuevaEmpresaId)) {
      throw new Error(`ACCESO_DENEGADO_EMPRESA: El usuario no tiene permisos asignados para la empresa '${nuevaEmpresaId}'.`);
    }
    return this.emitirSesion(usuario, mfaVerificado, nuevaEmpresaId, undefined, puesto);
  },

  async refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresIn: number }> {
    exigirAlmacenDisponible();
    try {
      const decoded = jwt.verify(refreshToken, REFRESH_SECRET, { algorithms: ['HS256'] });
      if (typeof decoded === 'string' || decoded.tokenType !== 'refresh' || !decoded.sub || !decoded.jti) throw new Error('REFRESH_TOKEN_INVALIDO: Estructura de sesión inválida.');
      const usuarioId = decoded.sub;
      const renovar = async (client?: PoolClient) => {
        await verificarPuesto(decoded.puesto, usuarioId, client);
        let tokenStored: RefreshTokenModel | undefined;
        if (client) {
          const resultado = await client.query(`
            SELECT token_id AS "tokenId", usuario_id AS "usuarioId", empresa_id AS "empresaId",
                   expires_at AS "expiresAt", revoked, mfa_verificado AS "mfaVerificado"
            FROM refresh_tokens WHERE token_id = $1 AND usuario_id = $2 AND revoked = FALSE
          `, [decoded.jti, usuarioId]);
          if (resultado.rows[0]) tokenStored = { ...resultado.rows[0], expiresAt: new Date(resultado.rows[0].expiresAt).getTime() };
        } else {
          tokenStored = REFRESH_TOKENS_MEMORIA.find(r => r.tokenId === decoded.jti && r.usuarioId === decoded.sub && !r.revoked);
        }
        if (!tokenStored || tokenStored.expiresAt <= Date.now() || tokenStored.empresaId !== decoded.empresaId) throw new Error('REFRESH_TOKEN_INVALIDO: Sesión expirada o revocada.');
        const usuario = await this.obtenerUsuarioPorId(usuarioId, client);
        if (!usuario) throw new Error('USUARIO_INACTIVO: El usuario ha sido dado de baja.');
        comprobarEquipo(usuario.id, tokenStored.mfaVerificado && usuario.mfaActivado, decoded.puesto?.huella);
        const membresias = await this.obtenerMembresias(usuario.id, client);
        const empresasPermitidas = membresias.map(m => m.empresaId);
        if (tokenStored.empresaId && !empresasPermitidas.includes(tokenStored.empresaId)) throw new Error('REFRESH_TOKEN_INVALIDO: Se ha revocado el acceso a la empresa de esta sesión.');
        if (!tokenStored.empresaId && usuario.rolGlobal !== 'ADMINISTRADOR') throw new Error('SIN_EMPRESAS_ASIGNADAS: El usuario no tiene empresa activa.');
        const rolEnEmpresa = membresias.find(m => m.empresaId === tokenStored.empresaId)?.rolEnEmpresa || usuario.rolGlobal;
        const claims: AccessTokenClaims = {
          puesto: decoded.puesto, tokenType: 'access', sub: usuario.id, email: usuario.email, nombre: usuario.nombre, rolGlobal: usuario.rolGlobal,
          empresaId: tokenStored.empresaId, rolEnEmpresa, mfaVerificado: tokenStored.mfaVerificado, empresasPermitidas
        };
        return {
          accessToken: jwt.sign(claims, ACCESS_SECRET, { algorithm: 'HS256', expiresIn: this.ACCESS_EXPIRATION_SECONDS }),
          expiresIn: this.ACCESS_EXPIRATION_SECONDS
        };
      };
      return db.isPostgresConnected() ? await db.withUsuarioTransaction(usuarioId, renovar) : await renovar();
    } catch (err: any) {
      throw new Error(`REFRESH_FALLIDO: ${err.message || 'Token de refresco inválido'}`);
    }
  },

  async revocarRefreshToken(refreshToken: string, usuarioId: string): Promise<void> {
    exigirAlmacenDisponible();
    const decoded = jwt.verify(refreshToken, REFRESH_SECRET, { algorithms: ['HS256'] });
    if (typeof decoded === 'string' || decoded.tokenType !== 'refresh' || decoded.sub !== usuarioId || !decoded.jti) throw new Error('REFRESH_TOKEN_INVALIDO: La sesión no pertenece al usuario autenticado.');
    if (db.isPostgresConnected()) {
      await db.withUsuarioTransaction(usuarioId, async client => {
        if (decoded.puesto) {
          await client.query(`UPDATE licencia SET sesiones = sesiones - $1::text
            WHERE sesiones -> $1::text ->> 'id' = $2`, [String(decoded.puesto.numero), decoded.puesto.id]);
        }
        await client.query('UPDATE refresh_tokens SET revoked = TRUE WHERE token_id = $1 AND usuario_id = $2', [decoded.jti, usuarioId]);
      });
    } else {
      const registro = REFRESH_TOKENS_MEMORIA.find(r => r.tokenId === decoded.jti && r.usuarioId === usuarioId);
      if (registro) registro.revoked = true;
    }
  },

  verificarAccessToken(token: string): AccessTokenClaims {
    try {
      const decoded = jwt.verify(token, ACCESS_SECRET, { algorithms: ['HS256'] });
      if (typeof decoded === 'string' || decoded.tokenType !== 'access' || typeof decoded.sub !== 'string' ||
          typeof decoded.email !== 'string' || typeof decoded.nombre !== 'string' ||
          typeof decoded.empresaId !== 'string' || typeof decoded.mfaVerificado !== 'boolean' ||
          !Array.isArray(decoded.empresasPermitidas) || !decoded.empresasPermitidas.every(e => typeof e === 'string')) throw new Error('Estructura de sesión inválida.');
      return { ...decoded, rolGlobal: normalizarRol(decoded.rolGlobal), rolEnEmpresa: normalizarRol(decoded.rolEnEmpresa) } as AccessTokenClaims;
    } catch (err: any) {
      if (err.name === 'TokenExpiredError') throw new Error('TOKEN_EXPIRADO: El token de sesión ha expirado.');
      throw new Error('TOKEN_INVALIDO: Firma o estructura de token no válida.');
    }
  },

  validarSegregacionContabilizacion(creadorBorradorId: string, usuarioActualId: string, rolActual: RolEstudio): void {
    if (creadorBorradorId && creadorBorradorId === usuarioActualId) throw new Error('SEGREGACION_FUNCIONES: El usuario que registró el borrador no puede contabilizarlo.');
    if (rolActual === 'ASISTENTE_CONTABLE' || rolActual === 'AUDITOR_REVISOR') throw new Error(`PERMISO_DENEGADO: El rol '${rolActual}' no está autorizado para contabilizar asientos ni comprobantes.`);
  },

  validarCierrePeriodo(usuarioActualId: string, rolActual: RolEstudio, usuariosBorradoresCreados: string[]): void {
    if (rolActual === 'ASISTENTE_CONTABLE' || rolActual === 'AUDITOR_REVISOR') throw new Error(`PERMISO_DENEGADO: El rol '${rolActual}' no puede realizar cierres contables de período.`);
    if (usuariosBorradoresCreados.includes(usuarioActualId)) throw new Error('SEGREGACION_FUNCIONES: Quien registra borradores en el período no puede ejecutar el cierre contable del mismo.');
  },

  verificarTotp(secret: string, code: string): boolean {
    return totpService.validarToken(secret, code);
  }
};
