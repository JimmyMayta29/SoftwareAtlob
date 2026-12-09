import { Pool } from 'pg';
import { env } from '../config/env';
import { abrirBasesEmpresas, BLOQUEO_MANTENIMIENTO_EMPRESAS } from '../config/almacenamientoEmpresas';
import { runMigrations } from './migrate';

export async function actualizarEsquemasInstalacion() {
  const connectionString = process.env.DATABASE_URL ?? env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL_REQUERIDA');
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 5000 });
  let bases = new Map<string, Pool>();
  try {
    const control = await pool.connect();
    try {
      const { rows: [rol] } = await control.query<{ seguro: boolean }>(`SELECT rolname = session_user AND
        NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication) AS seguro
        FROM pg_roles WHERE rolname = current_user`);
      if (!rol?.seguro) throw Object.assign(new Error('La actualización requiere un rol de aplicación restringido.'), { code: 'PG_ROLE_UNSAFE' });
      const { rows: [bloqueo] } = await control.query<{ libre: boolean }>(
        'SELECT pg_try_advisory_lock($1) AS libre', [BLOQUEO_MANTENIMIENTO_EMPRESAS]);
      if (!bloqueo.libre) throw Object.assign(new Error('MIGRACION_REQUIERE_SERVIDOR_DETENIDO'), { code: 'MIGRATIONS_PENDING' });
      bases = await abrirBasesEmpresas(control, process.env.EMPRESA_DATABASE_CONFIG, undefined, true);

      // Revisar todas las huellas antes de escribir en alguna base.
      for (const verificarPrevias of [true, false]) {
        await runMigrations({ externo: control, verificarPrevias });
        for (const base of bases.values()) {
          const cliente = await base.connect();
          try { await runMigrations({ externo: cliente, verificarPrevias }); }
          finally { cliente.release(); }
        }
      }
    } finally {
      control.release(true);
    }
  } finally {
    await Promise.allSettled([pool.end(), ...[...bases.values()].map(base => base.end())]);
  }
}
