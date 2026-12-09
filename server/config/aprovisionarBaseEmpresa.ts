import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { Client, type PoolClient } from 'pg';
import { env } from './env';

export const DESTINO_AUTOMATICO = 'AUTOMATICA';
export const REFERENCIA_AUTOMATICA = /^EMPRESA_DATABASE_URL_AUTO_[A-F0-9]{32}$/;

export function identidadBaseAutomatica(empresaId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(empresaId)) throw new Error('EMPRESA_ID_INVALIDO');
  const id = empresaId.toLowerCase().replaceAll('-', '');
  return { base: `atlob_e_${id}`, rol: `atlob_r_${id}`, referencia: `EMPRESA_DATABASE_URL_AUTO_${id.toUpperCase()}` };
}

export function claveRolBaseAutomatica(empresaId: string) {
  const { rol } = identidadBaseAutomatica(empresaId);
  return createHmac('sha256', Buffer.from(env.BACKUP_ENCRYPTION_KEY, 'hex')).update(`atlob/postgresql/v1/${rol}`).digest('base64url');
}

function urlControl() {
  return new URL(process.env.DATABASE_URL ?? env.DATABASE_URL);
}

export function urlBaseAutomatica(empresaId: string) {
  const { base, rol } = identidadBaseAutomatica(empresaId);
  const url = urlControl();
  for (const parametro of ['user', 'username', 'password', 'database', 'dbname', 'host', 'port', 'options']) url.searchParams.delete(parametro);
  url.pathname = `/${base}`;
  url.username = rol;
  url.password = claveRolBaseAutomatica(empresaId);
  return url.toString();
}

export function aprovisionamientoAutomaticoDisponible() {
  return Boolean(process.env.EMPRESA_DATABASE_PROVISION_URL?.trim() && process.env.BACKUP_ENCRYPTION_KEY &&
    process.env.BACKUP_ENCRYPTION_KEY === env.BACKUP_ENCRYPTION_KEY);
}

function hostPostgres(url: URL) {
  const host = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? 'localhost' : url.hostname;
  return `${host}:${url.port || '5432'}`;
}

async function conAprovisionador<T>(control: PoolClient, empresaId: string, accion: (cliente: Client) => Promise<T>) {
  const conexion = process.env.EMPRESA_DATABASE_PROVISION_URL?.trim();
  if (!conexion) throw new Error('APROVISIONAMIENTO_NO_CONFIGURADO');
  const destino = new URL(conexion);
  if (!['postgresql:', 'postgres:'].includes(destino.protocol) || !destino.hostname || hostPostgres(urlControl()) !== hostPostgres(destino)) {
    throw new Error('APROVISIONAMIENTO_SERVIDOR_INCOMPATIBLE');
  }
  const cliente = new Client({ connectionString: conexion, connectionTimeoutMillis: 5000 });
  try {
    await cliente.connect();
    const { rows: [origen] } = await control.query<{ rol: string; base: string; oid: number }>(
      'SELECT current_user AS rol, datname AS base, oid FROM pg_database WHERE datname = current_database()');
    const { rows: [tecnico] } = await cliente.query<{ rol: string; oid: number; restringido: boolean }>(`
      SELECT current_user AS rol, b.oid, p.rolcreatedb AND p.rolcreaterole AND NOT (p.rolsuper OR p.rolbypassrls)
        AND current_user = session_user AS restringido
      FROM pg_roles p, pg_database b WHERE p.rolname = current_user AND b.datname = $1`, [origen.base]);
    if (!tecnico?.restringido || tecnico.rol === origen.rol || tecnico.oid !== origen.oid) throw new Error('APROVISIONAMIENTO_ROL_INCOMPATIBLE');
    const { base } = identidadBaseAutomatica(empresaId);
    await cliente.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [base]);
    return await accion(cliente);
  } catch (error) {
    if (error instanceof Error && /^(APROVISIONAMIENTO_|EMPRESA_ID_)[A-Z_]+$/.test(error.message)) throw error;
    throw new Error('APROVISIONAMIENTO_NO_DISPONIBLE');
  } finally {
    await cliente.end().catch(() => {});
  }
}

async function consultarBase(cliente: Client, base: string) {
  const { rows: [existente] } = await cliente.query<{ propietario: string }>(`
    SELECT pg_get_userbyid(datdba) AS propietario FROM pg_database WHERE datname = $1`, [base]);
  return existente;
}

async function consultarRol(cliente: Client, rol: string) {
  const { rows: [existente] } = await cliente.query<{ comentario: string | null; restringido: boolean }>(`
    SELECT shobj_description(oid, 'pg_authid') AS comentario,
      rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) AS restringido
    FROM pg_roles WHERE rolname = $1`, [rol]);
  return existente;
}

function verificadorScram(clave: string) {
  const sal = randomBytes(16);
  const iteraciones = 4096;
  const derivada = pbkdf2Sync(clave, sal, iteraciones, 32, 'sha256');
  const autenticacion = createHmac('sha256', derivada).update('Client Key').digest();
  const verificador = createHash('sha256').update(autenticacion).digest('base64');
  const servidor = createHmac('sha256', derivada).update('Server Key').digest('base64');
  return `SCRAM-SHA-256$${iteraciones}:${sal.toString('base64')}$${verificador}:${servidor}`;
}

function marcaRol(empresaId: string) {
  return `atlob/empresa/v1/${createHash('sha256').update(claveRolBaseAutomatica(empresaId)).digest('hex')}`;
}

async function comprobarRecursos(cliente: Client, empresaId: string) {
  const { base, rol } = identidadBaseAutomatica(empresaId);
  const [baseExistente, rolExistente] = await Promise.all([consultarBase(cliente, base), consultarRol(cliente, rol)]);
  const marca = marcaRol(empresaId);
  if ((rolExistente && (rolExistente.comentario !== marca || !rolExistente.restringido)) ||
      (baseExistente && (!rolExistente || baseExistente.propietario !== rol))) throw new Error('APROVISIONAMIENTO_IDENTIDAD_INCOMPATIBLE');
  return { base, rol, baseExistente, rolExistente, marca };
}

export async function verificarAprovisionador(control: PoolClient, empresaId: string) {
  await conAprovisionador(control, empresaId, cliente => comprobarRecursos(cliente, empresaId));
}

export async function aprovisionarBaseAutomatica(control: PoolClient, empresaId: string) {
  await conAprovisionador(control, empresaId, async cliente => {
    const { base, rol, baseExistente, rolExistente, marca } = await comprobarRecursos(cliente, empresaId);

    if (!rolExistente) {
      await cliente.query('BEGIN');
      try {
        const scram = verificadorScram(claveRolBaseAutomatica(empresaId));
        await cliente.query(`CREATE ROLE "${rol}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${scram}'`);
        await cliente.query(`COMMENT ON ROLE "${rol}" IS '${marca}'`);
        await cliente.query(`GRANT "${rol}" TO CURRENT_USER WITH INHERIT TRUE, SET TRUE`);
        await cliente.query('COMMIT');
      } catch (error) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw error;
      }
    }
    if (!baseExistente) await cliente.query(`CREATE DATABASE "${base}" WITH OWNER "${rol}" TEMPLATE template0 ALLOW_CONNECTIONS false`);
    await cliente.query(`REVOKE CONNECT ON DATABASE "${base}" FROM PUBLIC`);
    await cliente.query(`ALTER DATABASE "${base}" ALLOW_CONNECTIONS true`);
  });
}

export async function retirarBaseAutomaticaVacia(control: PoolClient, empresaId: string) {
  await conAprovisionador(control, empresaId, async cliente => {
    const { base, rol, baseExistente, rolExistente } = await comprobarRecursos(cliente, empresaId);
    if (!rolExistente && !baseExistente) return;
    if (baseExistente) {
      const datos = new Client({ connectionString: urlBaseAutomatica(empresaId), connectionTimeoutMillis: 5000 });
      try {
        await datos.connect();
        const { rows: [estado] } = await datos.query<{ empresas: string | null }>("SELECT to_regclass('public.empresas') AS empresas");
        if (estado.empresas && (await datos.query('SELECT 1 FROM empresas LIMIT 1')).rowCount) throw new Error('APROVISIONAMIENTO_BASE_OCUPADA');
      } finally {
        await datos.end().catch(() => {});
      }
      await cliente.query(`DROP DATABASE "${base}"`);
    }
    await cliente.query(`DROP ROLE "${rol}"`);
  });
}
