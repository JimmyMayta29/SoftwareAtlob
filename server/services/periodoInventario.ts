import type { PoolClient } from 'pg';

export function finMes(periodo: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) throw new Error('Seleccione un mes contable válido.');
  const [anio, mes] = periodo.split('-').map(Number);
  return `${periodo}-${new Date(Date.UTC(anio, mes, 0)).getUTCDate()}`;
}

export async function bloquearPeriodoInventario(client: PoolClient, empresaId: string, periodo: string) {
  finMes(periodo);
  const { rows: [mes] } = await client.query<{ id: string; estado: string }>(
    'SELECT id, estado FROM periodos WHERE empresa_id=$1 AND codigo_periodo=$2 FOR SHARE', [empresaId, periodo]);
  if (!mes) throw new Error('El período contable no existe.');
  if (mes.estado !== 'ABIERTO') throw new Error('El período contable no está abierto.');
  return mes.id;
}
