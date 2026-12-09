import 'dotenv/config';
import { Pool } from 'pg';
import { runMigrations } from '../server/db/migrate';

async function ejecutar() {
  const [alias, ...otros] = process.argv.slice(2);
  if (!alias || otros.length || !/^EMPRESA_DATABASE_URL_[A-Z0-9_]+$/.test(alias) || !process.env[alias]) {
    throw new Error('Indique una variable de destino EMPRESA_DATABASE_URL_* configurada.');
  }
  const pool = new Pool({ connectionString: process.env[alias], connectionTimeoutMillis: 5000 });
  try {
    const client = await pool.connect();
    try {
      const { rows: [rol] } = await client.query<{ restringido: boolean }>(`
        SELECT NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb) AND rolname = session_user AS restringido
        FROM pg_roles WHERE rolname = current_user`);
      if (!rol?.restringido) throw new Error('La base de empresa requiere un rol restringido.');
      await runMigrations({ externo: client });
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

ejecutar().catch(() => {
  console.error('No se pudo preparar la base. Revise la variable, el rol de PostgreSQL y las migraciones.');
  process.exitCode = 1;
});
