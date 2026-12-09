import { Pool } from 'pg';
import { MIGRATION_FILES } from '../db/migration-files';

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const nombreVariable = /^EMPRESA_DATABASE_URL_[A-Z0-9_]+$/;

export async function abrirBasesEmpresas(control: Pool, configuracion: string | undefined) {
  const pools = new Map<string, Pool>();
  if (configuracion === undefined) return pools;
  try {
    const entradas: unknown = JSON.parse(configuracion);
    if (!entradas || typeof entradas !== 'object' || Array.isArray(entradas) || !Object.keys(entradas).length) {
      throw new Error('CONFIGURACION_INVALIDA');
    }

    async function identidad(pool: Pool) {
      const { rows: [actual] } = await pool.query<{ base: string; rol: string; seguro: boolean }>(`
        SELECT current_database() AS base, current_user AS rol,
          NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb) AND rolname = session_user AS seguro
        FROM pg_roles WHERE rolname = current_user`);
      if (!actual?.seguro) throw new Error('ROL_NO_RESTRINGIDO');
      return actual;
    }

    const conexiones = [{ pool: control, ...await identidad(control) }];
    for (const [empresaId, variable] of Object.entries(entradas)) {
      if (!uuid.test(empresaId) || typeof variable !== 'string' || !nombreVariable.test(variable) || !process.env[variable]) {
        throw new Error('CONFIGURACION_INVALIDA');
      }
      const id = empresaId.toLowerCase();
      if (pools.has(id)) throw new Error('EMPRESA_REPETIDA');
      const { rowCount } = await control.query('SELECT 1 FROM empresas WHERE id = $1 AND is_active', [id]);
      if (!rowCount) throw new Error('EMPRESA_NO_REGISTRADA');

      const pool = new Pool({ connectionString: process.env[variable], max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000 });
      pool.on('error', () => {});
      pools.set(id, pool);
      conexiones.push({ pool, ...await identidad(pool) });
      const { rows } = await pool.query('SELECT id FROM empresas LIMIT 2');
      if (rows.length !== 1 || rows[0].id !== id) throw new Error('IDENTIDAD_DE_EMPRESA_INCORRECTA');
      const migraciones = await pool.query<{ nombre: string }>('SELECT nombre FROM schema_migrations');
      const aplicadas = new Set(migraciones.rows.map(r => r.nombre));
      if (!MIGRATION_FILES.every(nombre => aplicadas.has(nombre))) throw new Error('MIGRACIONES_PENDIENTES');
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
    return pools;
  } catch (error) {
    await Promise.allSettled([...pools.values()].map(pool => pool.end()));
    const diagnostico = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : 'NO_DISPONIBLE';
    throw new Error(`BASES_EMPRESA_CONFIGURACION_FALLIDA: ${diagnostico}`);
  }
}
