import { Pool, type PoolClient } from 'pg';
import { MIGRATION_FILES } from '../db/migration-files';
import { identidadBaseAutomatica, REFERENCIA_AUTOMATICA, urlBaseAutomatica } from './aprovisionarBaseEmpresa';

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const nombreVariable = /^EMPRESA_DATABASE_URL_[A-Z0-9_]+$/;

export const BLOQUEO_MANTENIMIENTO_EMPRESAS = 868139411;

export async function prepararActoresEmpresa(client: PoolClient, actores: string[]) {
  if (!actores.length) return;
  await client.query(`INSERT INTO usuarios_estudio (id, email, password_hash, nombre, rol_global, is_active)
    SELECT id, id::text || '@identidad.invalid', '!SIN_ACCESO', 'Identidad de auditoría', 'AUDITOR_REVISOR', FALSE
    FROM unnest($1::uuid[]) AS referencias(id) ON CONFLICT (id) DO NOTHING`, [actores]);
}

export async function configuracionBasesEmpresas(control: Pool | PoolClient, configuracion: string | undefined) {
  const entradas: unknown = configuracion === undefined ? {} : JSON.parse(configuracion);
  if (!entradas || typeof entradas !== 'object' || Array.isArray(entradas) || (configuracion !== undefined && !Object.keys(entradas).length)) {
    throw new Error('CONFIGURACION_INVALIDA');
  }
  const mapa: Record<string, string> = {};
  for (const [id, variable] of Object.entries(entradas)) {
    if (!uuid.test(id) || typeof variable !== 'string' || !nombreVariable.test(variable) || REFERENCIA_AUTOMATICA.test(variable) || mapa[id.toLowerCase()]) {
      throw new Error('CONFIGURACION_INVALIDA');
    }
    mapa[id.toLowerCase()] = variable;
  }
  const { rows: [catalogo] } = await control.query("SELECT to_regclass('public.almacenamiento_empresas') AS tabla");
  if (catalogo.tabla) {
    const { rows } = await control.query<{ empresa_id: string; variable_entorno: string }>(
      "SELECT empresa_id, variable_entorno FROM almacenamiento_empresas WHERE estado = 'ACTIVO'");
    for (const { empresa_id, variable_entorno } of rows) {
      if (mapa[empresa_id] && mapa[empresa_id] !== variable_entorno) throw new Error('CONFIGURACION_EMPRESA_EN_CONFLICTO');
      mapa[empresa_id] = variable_entorno;
    }
  }
  return mapa;
}

export async function abrirBasesEmpresas(control: Pool | PoolClient, configuracion: string | undefined,
  preparacion?: { id: string; variable: string; recuperar?: boolean }, permitirPendientes = false) {
  const pools = new Map<string, Pool>();
  try {
    const entradas = await configuracionBasesEmpresas(control, configuracion);
    if (preparacion) {
      if (entradas[preparacion.id] || Object.values(entradas).includes(preparacion.variable)) throw new Error('BASE_YA_ASIGNADA');
      entradas[preparacion.id] = preparacion.variable;
    }
    if (!Object.keys(entradas).length) return pools;

    async function identidad(pool: Pool | PoolClient) {
      const { rows: [actual] } = await pool.query<{ base: string; rol: string; seguro: boolean }>(`
        SELECT current_database() AS base, current_user AS rol,
          NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication) AND rolname = session_user AS seguro
        FROM pg_roles WHERE rolname = current_user`);
      if (!actual?.seguro) throw new Error('ROL_NO_RESTRINGIDO');
      return actual;
    }

    const conexiones = [{ pool: control, ...await identidad(control) }];
    for (const [empresaId, variable] of Object.entries(entradas)) {
      if (!uuid.test(empresaId) || typeof variable !== 'string' || !nombreVariable.test(variable)) {
        throw new Error('CONFIGURACION_INVALIDA');
      }
      const id = empresaId.toLowerCase();
      const automatica = REFERENCIA_AUTOMATICA.test(variable);
      if (automatica && identidadBaseAutomatica(id).referencia !== variable) throw new Error('IDENTIDAD_DE_EMPRESA_INCORRECTA');
      const connectionString = automatica ? urlBaseAutomatica(id) : process.env[variable];
      if (!connectionString) throw new Error('CONFIGURACION_INVALIDA');
      if (pools.has(id)) throw new Error('EMPRESA_REPETIDA');
      const preparando = preparacion?.id === id;
      if (!preparando) {
        const { rowCount } = await control.query('SELECT 1 FROM empresas WHERE id = $1 AND is_active', [id]);
        if (!rowCount) throw new Error('EMPRESA_NO_REGISTRADA');
      }

      const pool = new Pool({ connectionString, max: 3, connectionTimeoutMillis: 5000, idleTimeoutMillis: process.env.ATLOB_PILOTO_WEB === '1' ? 210000 : 5000 });
      pool.on('error', () => {});
      pools.set(id, pool);
      const actual = await identidad(pool);
      if (automatica) {
        const esperada = identidadBaseAutomatica(id);
        if (esperada.base !== actual.base || esperada.rol !== actual.rol) throw new Error('IDENTIDAD_DE_EMPRESA_INCORRECTA');
      }
      conexiones.push({ pool, ...actual });
    }
    if (new Set(conexiones.map(c => c.base)).size !== conexiones.length || new Set(conexiones.map(c => c.rol)).size !== conexiones.length) {
      throw new Error('BASE_O_ROL_COMPARTIDO');
    }
    const bases = conexiones.map(c => c.base);
    for (const conexion of conexiones) {
      const { rows: [accesos] } = await conexion.pool.query<{ bases: number; cruzado: boolean }>(`
        SELECT count(*)::int AS bases, COALESCE(bool_or(has_database_privilege(oid, 'CONNECT')) FILTER (WHERE datname <> current_database()), false) AS cruzado
        FROM pg_database WHERE datname = ANY($1::text[])`, [bases]);
      if (accesos.bases !== bases.length || accesos.cruzado) throw new Error('PERMISOS_DE_BASE_INCOMPATIBLES');
    }

    for (const [id, pool] of pools) {
      const preparando = preparacion?.id === id;
      const { rows: [esquema] } = await pool.query<{ empresas: string | null; migraciones: string | null }>(`
        SELECT to_regclass('public.empresas') AS empresas, to_regclass('public.schema_migrations') AS migraciones`);
      const empresas = esquema.empresas ? (await pool.query<{ id: string }>('SELECT id FROM empresas LIMIT 2')).rows : [];
      const identidadCorrecta = empresas.length === 1 && empresas[0].id === id;
      if (preparando ? empresas.length > 0 && !(preparacion.recuperar && identidadCorrecta) : !identidadCorrecta) {
        throw new Error(preparando ? 'BASE_DESTINO_NO_VACIA' : 'IDENTIDAD_DE_EMPRESA_INCORRECTA');
      }
      const aplicadas = new Set(esquema.migraciones
        ? (await pool.query<{ nombre: string }>('SELECT nombre FROM schema_migrations')).rows.map(r => r.nombre) : []);
      if (MIGRATION_FILES.every(nombre => aplicadas.has(nombre))) continue;
      if (permitirPendientes && esquema.migraciones) continue;
      if (!preparando) throw new Error('MIGRACIONES_PENDIENTES');
      if (!esquema.migraciones && (await pool.query(`SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f') LIMIT 1`)).rowCount) throw new Error('BASE_DESTINO_NO_VACIA');
      const cliente = await pool.connect();
      try {
        const { runMigrations } = await import('../db/migrate');
        await runMigrations({ externo: cliente });
      } finally {
        cliente.release();
      }
    }
    return pools;
  } catch (error) {
    await Promise.allSettled([...pools.values()].map(pool => pool.end()));
    const diagnostico = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : 'NO_DISPONIBLE';
    const fallo = new Error(`BASES_EMPRESA_CONFIGURACION_FALLIDA: ${diagnostico}`);
    throw diagnostico === 'MIGRACIONES_PENDIENTES' ? Object.assign(fallo, { code: 'MIGRATIONS_PENDING' }) : fallo;
  }
}
