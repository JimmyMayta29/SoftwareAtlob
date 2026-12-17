import { equipoWeb } from './accesoWeb';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { db } from '../config/database';
import { licenciaFirmadaConfigurada } from './licenciaFirmada';
import { licenciaService } from './licenciaService';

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
    WHERE value->>'usuario' <> $1 AND key::bigint <= $2
  ), '{}'::jsonb) || jsonb_build_object($3::text, jsonb_build_object('usuario', $1::text, 'id', $4::text))`,
    [usuario, licencia.maxUsuarios, numero, id]);
  return { numero, id, huella: equipoWeb.getStore()?.huella };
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
