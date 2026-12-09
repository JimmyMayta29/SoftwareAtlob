import fs from 'node:fs';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { db } from '../config/database';
import { runSeeds } from './seed';
import { runCatalogosSeeds } from './seed_catalogos';
import { MIGRATION_FILES } from './migration-files';

export { MIGRATION_FILES };

export async function runMigrations({ verifyOnly = false, verificarPrevias = false, externo }: {
  verifyOnly?: boolean; verificarPrevias?: boolean; externo?: PoolClient;
} = {}) {
  if (!externo && !db.isPostgresConnected()) {
    return;
  }
  const client = externo ?? await db.getClient();
  try {
    const soloLectura = verifyOnly || verificarPrevias;
    await client.query(soloLectura ? 'BEGIN READ ONLY' : 'BEGIN');
    if (soloLectura) {
      const { rows: [estado] } = await client.query("SELECT to_regclass('public.schema_migrations') AS registro");
      if (!estado.registro) {
        if (!verificarPrevias) throw Object.assign(new Error('Falta el registro de migraciones.'), { code: 'MIGRATIONS_PENDING' });
        const existentes = await client.query(`SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname='public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f') LIMIT 1`);
        if (existentes.rowCount) throw Object.assign(new Error('Falta el historial de un esquema existente.'), { code: 'MIGRATIONS_INVALID' });
        await client.query('COMMIT');
        return;
      }
    } else {
      await client.query('SELECT pg_advisory_xact_lock(738291004)');
      await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (nombre TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    }
    const existing = await client.query<{ nombre: string; sha256: string }>('SELECT nombre, sha256 FROM schema_migrations');
    const applied = new Map(existing.rows.map(row => [row.nombre, row.sha256]));
    if (verificarPrevias && (applied.size > MIGRATION_FILES.length ||
        MIGRATION_FILES.slice(0, applied.size).some(nombre => !applied.has(nombre)))) {
      throw Object.assign(new Error('El esquema registra migraciones desconocidas o fuera de secuencia.'), { code: 'MIGRATIONS_INVALID' });
    }
    const resultados: { file: string; ms: number | null }[] = [];
    for (const file of MIGRATION_FILES) {
      const raw = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
      const normalizedLF = raw.replaceAll('\r', '');
      const normalizedCRLF = normalizedLF.replaceAll('\n', '\r\n');
      const hashLF = createHash('sha256').update(normalizedLF).digest('hex');
      const hashCRLF = createHash('sha256').update(normalizedCRLF).digest('hex');
      const hashRaw = createHash('sha256').update(raw).digest('hex');

      const registrado = applied.get(file);
      if (registrado !== undefined) {
        // Acepta hash histórico registrado en la base de datos (sea variante LF, CRLF o raw original)
        if (registrado !== hashLF && registrado !== hashCRLF && registrado !== hashRaw) {
          throw Object.assign(new Error(`MIGRACION_MODIFICADA: ${file}. Agregue una migración nueva.`), { code: 'MIGRATIONS_INVALID' });
        }
        resultados.push({ file, ms: null });
        continue;
      }
      if (verifyOnly) throw Object.assign(new Error('Faltan migraciones de la aplicación.'), { code: 'MIGRATIONS_PENDING' });
      if (verificarPrevias) continue;
      const started = performance.now();
      await client.query(normalizedLF);
      await client.query('INSERT INTO schema_migrations (nombre, sha256) VALUES ($1, $2)', [file, hashLF]);
      resultados.push({ file, ms: performance.now() - started });
    }
    if (!soloLectura) {
      await runSeeds(client);
      await runCatalogosSeeds(client);
    }
    await client.query('COMMIT');
    if (!verificarPrevias) {
      for (const { file, ms } of resultados) {
        console.log(`[Migración] ${file}: ${ms === null ? 'ya aplicada, huella verificada.' : `aplicada en ${ms.toFixed(1)} ms.`}`);
      }
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    if (!externo) client.release();
  }
}
