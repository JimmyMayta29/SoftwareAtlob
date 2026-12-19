import { equipoWeb } from './accesoWeb';
import { agruparLecturas } from './lecturasSimultaneas';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { db } from '../config/database';
import { licenciaFirmadaConfigurada } from './licenciaFirmada';
import { interpretarLicencia, licenciaService } from './licenciaService';

export interface Puesto {
  huella?: string;
  numero: number;
  id: string;
}

function validarNumero(numero: number, maximo: number) {
  if (!Number.isSafeInteger(numero) || numero < 1 || numero > maximo) {
    throw new Error(`NUMERO_INVALIDO: Ingrese un número de usuario del 1 al ${maximo}.`);
  }
}

// La fila única de control serializa ingresos incluso entre procesos del servidor.
export async function ocuparPuesto(client: PoolClient, numero: number, usuario: string) {
  const licencia = await licenciaService.obtenerLicencia(client, { bloquear: true });
  if (!licencia) throw new Error('LICENCIA_REQUERIDA');
  validarNumero(numero, licencia.maxUsuarios);
  const id = randomUUID();
  await client.query(`UPDATE licencia SET sesiones = COALESCE((
    SELECT jsonb_object_agg(key, value) FROM jsonb_each(sesiones)
    WHERE key::bigint <= $2 AND key <> $3::text
  ), '{}'::jsonb) || jsonb_build_object($3::text, jsonb_build_object('usuario', $1::text, 'id', $4::text))`,
    [usuario, licencia.maxUsuarios, numero, id]);
  return { numero, id, huella: equipoWeb.getStore()?.huella };
}

async function consultarTitular(usuario: string) {
  const { rows: [fila] } = await db.queryControl(`
    SELECT l.id, l.tipo, l.max_usuarios AS "maxUsuarios", l.vigente_hasta AS "vigenteHasta",
           l.creada_en AS "creadaEn", u.id AS "usuarioId", u.nombre, u.email,
           u.rol_global AS rol, u.mfa_activado AS mfa,
           (SELECT COUNT(*)::int FROM usuarios_estudio WHERE is_active) AS activos,
           (SELECT jsonb_object_agg(p.key, p.value ->> 'id')
            FROM jsonb_each(l.sesiones) p WHERE p.value ->> 'usuario' = u.id::text) AS puestos
    FROM (SELECT * FROM licencia ORDER BY creada_en DESC LIMIT 1) l
    JOIN usuarios_estudio u ON u.id = $1::uuid AND u.is_active
  `, [usuario]);
  if (!fila) throw new Error('SESION_REEMPLAZADA');
  return { fila, licencia: interpretarLicencia(fila) };
}

const agruparTitular = agruparLecturas<Awaited<ReturnType<typeof consultarTitular>>>(30);

export async function leerAccesoCentral(puesto: Puesto | undefined, usuario: string) {
  if (!puesto || !licenciaFirmadaConfigurada() || !db.isPostgresConnected()) return;
  const { fila, licencia } = await agruparTitular(usuario, () => consultarTitular(usuario));
  validarNumero(puesto.numero, licencia.maxUsuarios);
  if (!puesto.id || fila.puestos?.[String(puesto.numero)] !== puesto.id) throw new Error('SESION_REEMPLAZADA');
  return { licencia, activos: Number(fila.activos), usuario: {
    id: String(fila.usuarioId), nombre: fila.nombre, email: fila.email, rol: fila.rol,
    mfaActivado: fila.mfa, isActive: true
  } };
}

export async function verificarPuesto(puesto: Puesto | undefined, usuario: string, client?: PoolClient) {
  if (!puesto && !licenciaFirmadaConfigurada()) return;
  if (!puesto) throw new Error('SESION_REEMPLAZADA');
  const licencia = await licenciaService.obtenerLicencia(client);
  if (!licencia) throw new Error('LICENCIA_REQUERIDA');
  validarNumero(puesto.numero, licencia.maxUsuarios);
  const sql = `SELECT 1 FROM licencia WHERE sesiones -> $1::text ->> 'id' = $2
    AND sesiones -> $1::text ->> 'usuario' = $3`;
  const params = [String(puesto.numero), puesto.id, usuario];
  const resultado = client ? await client.query(sql, params) : await db.queryControl(sql, params);
  if (!resultado.rowCount) throw new Error('SESION_REEMPLAZADA');
}
