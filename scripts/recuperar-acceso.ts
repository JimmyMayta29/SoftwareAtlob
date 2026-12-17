import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import { evaluarFortalezaPassword } from '../server/services/setupService';
import { totpService } from '../server/services/totpService';

// Exclusivo del operador del estudio. Entrada por canal privado del gestor de secretos.
async function recuperar() {
  const id = process.argv[2];
  if (!process.env.CONTROL_RECUPERACION_URL || !/^[0-9a-f-]{36}$/.test(id || '') || process.stdin.isTTY)
    throw Error();
  let entrada = '';
  for await (const parte of process.stdin) {
    entrada += parte;
    if (entrada.length > 4096) throw Error();
  }
  const { password, semilla, codigo } = JSON.parse(entrada);
  if (typeof password !== 'string' || Buffer.byteLength(password) > 72 ||
      typeof semilla !== 'string' || !/^[A-Z2-7]{32}$/.test(semilla) ||
      typeof codigo !== 'string' || !totpService.validarToken(semilla, codigo, 0)) throw Error();
  const cliente = new Client({ connectionString: process.env.CONTROL_RECUPERACION_URL });
  await cliente.connect();
  try {
    await cliente.query('BEGIN');
    const { rows } = await cliente.query('SELECT email, nombre FROM usuarios_estudio WHERE id=$1 AND is_active FOR UPDATE', [id]);
    if (!rows[0] || !evaluarFortalezaPassword(password, { usuario: rows[0].email, nombre: rows[0].nombre }).valida) throw Error();
    await cliente.query('UPDATE usuarios_estudio SET password_hash=$1, mfa_secret=$2, mfa_activado=TRUE, updated_at=now() WHERE id=$3',
      [await bcrypt.hash(password, 12), semilla, id]);
    await cliente.query('UPDATE refresh_tokens SET revoked=TRUE WHERE usuario_id=$1', [id]);
    await cliente.query(`UPDATE licencia SET sesiones=COALESCE((
      SELECT jsonb_object_agg(key,value) FROM jsonb_each(sesiones)
      WHERE value->>'usuario' <> $1::text), '{}'::jsonb)`, [id]);
    await cliente.query('COMMIT');
    console.info(JSON.stringify({ evento: 'recuperacion_acceso', usuario: id, fecha: new Date().toISOString() }));
  } catch {
    await cliente.query('ROLLBACK');
    throw Error();
  } finally { await cliente.end(); }
}
recuperar().catch(() => { console.error('Recuperación rechazada.'); process.exitCode = 1; });
