import type { PoolClient } from 'pg';
import { conContextoEmpresa, db, establecerContextoUsuario } from '../config/database';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { authJwtService } from './authJwtService';
import { backupEmpresaService } from './backupEmpresaService';

const BLOQUEO_PROGRAMACION = 868139413;
const siguiente = `((
  CASE WHEN (now() AT TIME ZONE $3)::date + $2::time > now() AT TIME ZONE $3
    THEN (now() AT TIME ZONE $3)::date ELSE (now() AT TIME ZONE $3)::date + 1 END
  ) + $2::time) AT TIME ZONE $3`;

type Programacion = { empresa_id: string; usuario_id: string; hora: string; zona: string; clave_cifrada: string; proxima: Date };

async function exigirAdministrador(empresaId: string, usuarioId: string) {
  const membresias = await authJwtService.obtenerMembresias(usuarioId);
  if (!membresias.some(m => m.empresaId === empresaId && m.estado === 'ACTIVO' && m.rolEnEmpresa === 'ADMINISTRADOR')) {
    throw new Error('PERMISO_INSUFICIENTE');
  }
}

function descifrarClave(cifrada: string) {
  return backupEmpresaService.descifrarBufferAesGcm(Buffer.from(cifrada, 'base64'), backupEmpresaService.derivarClave()).toString('utf8');
}

export async function claveRespaldoProgramado(empresaId: string) {
  const { rows: [programa] } = await db.queryControl<{ clave_cifrada: string }>('SELECT clave_cifrada FROM respaldo_programacion WHERE empresa_id = $1', [empresaId]);
  return programa ? descifrarClave(programa.clave_cifrada) : undefined;
}

export async function leerProgramacionRespaldo(empresaId: string) {
  const { rows: [programa] } = await db.queryControl(`SELECT to_char(hora, 'HH24:MI') AS hora, zona, proxima,
    ultima_ejecucion AS "ultimaEjecucion", ultimo_resultado AS "ultimoResultado"
    FROM respaldo_programacion WHERE empresa_id = $1`, [empresaId]);
  return programa ?? null;
}

export async function programarRespaldo(empresaId: string, usuarioId: string, configuracion: { hora: string; zona: string; clave: string } | null) {
  await exigirAdministrador(empresaId, usuarioId);
  const client = await db.getControlClient();
  try {
    await client.query('BEGIN');
    await establecerContextoUsuario(client, usuarioId);
    await client.query('SELECT pg_advisory_xact_lock($1)', [BLOQUEO_PROGRAMACION]);
    if (configuracion) {
      const { hora, zona, clave } = configuracion;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora) || !clave.trim() || clave.length > 256) throw new Error('PROGRAMACION_RESPALDO_INVALIDA');
      const validada = await client.query('SELECT 1 FROM pg_timezone_names WHERE name = $1', [zona]);
      if (!validada.rowCount) throw new Error('ZONA_HORARIA_INVALIDA');
      const cifrada = backupEmpresaService.cifrarBufferAesGcm(Buffer.from(clave), backupEmpresaService.derivarClave()).toString('base64');
      await client.query(`INSERT INTO respaldo_programacion (empresa_id, hora, zona, clave_cifrada, usuario_id, proxima)
        VALUES ($1, $2, $3, $4, $5, ${siguiente}) ON CONFLICT (empresa_id) DO UPDATE SET
        hora=EXCLUDED.hora, zona=EXCLUDED.zona, clave_cifrada=EXCLUDED.clave_cifrada, usuario_id=EXCLUDED.usuario_id,
        proxima=EXCLUDED.proxima, reintentar_desde=NULL`, [empresaId, hora, zona, cifrada, usuarioId]);
    } else {
      await client.query('DELETE FROM respaldo_programacion WHERE empresa_id = $1', [empresaId]);
    }
    const { rows: [empresa] } = await client.query('SELECT tenant_id FROM empresas WHERE id = $1', [empresaId]);
    await auditoriaRepository.registrar({ tenantId: empresa.tenant_id, usuarioId, tablaAfectada: 'respaldo_programacion',
      registroId: empresaId, accion: 'UPDATE', datosNuevos: { activa: Boolean(configuracion) } }, client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  return leerProgramacionRespaldo(empresaId);
}

async function ejecutarProgramacion(client: PoolClient, programa: Programacion) {
  const { empresa_id: empresaId, usuario_id: usuarioId, zona, hora, proxima } = programa;
  try {
    await exigirAdministrador(empresaId, usuarioId);
    const periodoProgramado = proxima.toISOString();
    const existente = backupEmpresaService.listarBackupsEmpresa(empresaId).some(r => r.periodoProgramado === periodoProgramado);
    if (!existente) {
      await conContextoEmpresa(empresaId, usuarioId, () => backupEmpresaService.generarBackupZip(
        empresaId, 'PROGRAMADO', usuarioId, descifrarClave(programa.clave_cifrada), { incluirBuffer: false, periodoProgramado }));
    }
    await client.query(`UPDATE respaldo_programacion SET proxima = ${siguiente}, ultima_ejecucion=now(),
      ultimo_resultado='COMPLETADO', reintentar_desde=NULL WHERE empresa_id=$1`, [empresaId, hora, zona]);
  } catch {
    await client.query(`UPDATE respaldo_programacion SET reintentar_desde=now() + interval '15 minutes',
      ultima_ejecucion=now(), ultimo_resultado='ERROR' WHERE empresa_id=$1`, [empresaId]);
  }
}

export async function ejecutarRespaldosProgramados() {
  if (!db.isPostgresConnected()) return;
  const client = await db.getControlClient();
  try {
    const { rows: [bloqueo] } = await client.query<{ libre: boolean }>('SELECT pg_try_advisory_lock($1) AS libre', [BLOQUEO_PROGRAMACION]);
    if (!bloqueo.libre) return;
    const { rows } = await client.query<Programacion>(`SELECT * FROM respaldo_programacion WHERE proxima + CASE WHEN $1::boolean
        THEN (abs(hashtext(current_database())::bigint) % 240) * interval '1 second'
        ELSE interval '0 seconds' END <= now()
      AND (reintentar_desde IS NULL OR reintentar_desde <= now()) ORDER BY proxima, empresa_id LIMIT 1`, [process.env.ATLOB_PILOTO_WEB === '1']);
    for (const programa of rows) await ejecutarProgramacion(client, programa);
  } finally {
    client.release(true);
  }
}
