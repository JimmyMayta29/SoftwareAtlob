import { centroSinAsignar } from './destinoPendiente';
import { db } from '../config/database';
import type { LoteImportadoRegistro } from './importacionService';

interface FilaTrabajadorCsv {
  tipodoc: string;
  numerodoc: string;
  nombres: string;
  apellidos?: string;
  apellidopaterno?: string;
  apellidomaterno?: string;
  cargo?: string;
  centrocosto?: string;
  sueldobasico: string;
  asignacionfamiliar?: string;
  regimenpensionario?: string;
  fechaingreso?: string;
  _repetida?: boolean;
}

type ResultadoLote = { insertados: number; actualizados: number; omitidos: number };

function resultadoLote(loteId: string, { insertados, actualizados, omitidos }: ResultadoLote) {
  return {
    loteId, insertados, actualizados, omitidos,
    mensaje: `Lote ${loteId} procesado exitosamente: ${insertados} insertados, ${actualizados} actualizados, ${omitidos} omitidos.`
  };
}

export const esIdLoteTrabajadores = (id: unknown): id is string =>
  typeof id === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export async function buscarResultadoTrabajadores(empresaId: string, loteId: string) {
  if (!esIdLoteTrabajadores(loteId) || !db.isPostgresConnected()) return;
  const lote = await db.withEmpresaTransaction(empresaId, async client => (await client.query<ResultadoLote & { revertido_en: Date | null }>(
    `SELECT insertados, actualizados, omitidos, revertido_en FROM lotes_importacion_trabajadores WHERE empresa_id=$1 AND id=$2`,
    [empresaId, loteId]
  )).rows[0]);
  if (lote?.revertido_en) throw new Error('LOTE_YA_DESHECHO: Este lote ya fue revertido.');
  if (lote) return resultadoLote(loteId, lote);
}

export async function confirmarTrabajadoresCsv(
  empresaId: string, loteId: string, usuarioId: string, filas: FilaTrabajadorCsv[], actualizar: boolean
) {
  return db.withEmpresaTransaction(empresaId, async client => {
    const reservado = await client.query(`INSERT INTO lotes_importacion_trabajadores (id,empresa_id,usuario_id)
      VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING RETURNING id`, [loteId, empresaId, usuarioId]);
    if (!reservado.rowCount) {
      const { rows: [lote] } = await client.query<ResultadoLote & { revertido_en: Date | null }>(
        `SELECT insertados, actualizados, omitidos, revertido_en FROM lotes_importacion_trabajadores WHERE empresa_id=$1 AND id=$2`,
        [empresaId, loteId]);
      if (!lote || lote.revertido_en) throw new Error('LOTE_NO_DISPONIBLE: El lote ya fue revertido o corresponde a otra empresa.');
      return resultadoLote(loteId, lote);
    }

    const centroDefault = await centroSinAsignar(client, empresaId);
    let insertados = 0;
    let actualizados = 0;
    let omitidos = 0;
    // Adquirir los bloqueos en el mismo orden en lotes simultáneos.
    const ordenadas = [...filas].sort((a, b) => `${a.tipodoc}:${a.numerodoc}`.localeCompare(`${b.tipodoc}:${b.numerodoc}`));
    for (const fila of ordenadas) {
      if (fila._repetida) {
        omitidos++;
        continue;
      }
      const sueldo = fila.sueldobasico.replace(',', '.');
      const clave = [empresaId, fila.numerodoc, [fila.tipodoc, `0${fila.tipodoc}`]];
      const buscar = () => client.query<{ id: string }>(`SELECT id FROM trabajadores
        WHERE empresa_id=$1 AND numero_documento=$2 AND tipo_documento=ANY($3::text[]) FOR UPDATE`, clave);
      let { rows: existentes } = await buscar();
      if (!existentes.length) {
        const apellidos = fila.apellidos || `${fila.apellidopaterno || ''} ${fila.apellidomaterno || ''}`.trim() || 'NO ESPECIFICADO';
        const pension = fila.regimenpensionario || 'ONP';
        const asignacion = fila.asignacionfamiliar === 'SI';
        const creado = await client.query(`INSERT INTO trabajadores
          (empresa_id,lote_importacion_id,tipo_documento,numero_documento,nombres,apellidos,cargo,centro_costo,
          sueldo_base,tiene_asignacion_familiar,cargas_familiares,sistema_pensiones,afp_administradora,fecha_ingreso,fecha_inicio_contrato)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,
            COALESCE($14::date,(CURRENT_TIMESTAMP AT TIME ZONE 'America/Lima')::date),
            COALESCE($14::date,(CURRENT_TIMESTAMP AT TIME ZONE 'America/Lima')::date))
          ON CONFLICT (empresa_id,tipo_documento,numero_documento) DO NOTHING RETURNING id`, [
            empresaId, loteId, fila.tipodoc, fila.numerodoc, fila.nombres, apellidos,
            fila.cargo || 'EMPLEADO', fila.centrocosto || centroDefault, sueldo, asignacion, asignacion ? 1 : 0,
            pension === 'ONP' ? 'ONP' : 'AFP', pension.startsWith('AFP_') ? pension.slice(4) : null, fila.fechaingreso || null
          ]);
        if (creado.rowCount === 1) {
          insertados++;
          continue;
        }
        ({ rows: existentes } = await buscar());
      }
      if (!actualizar) {
        omitidos++;
        continue;
      }
      if (existentes.length !== 1) throw new Error('TRABAJADOR_DOCUMENTO_AMBIGUO: Revise los registros existentes.');
      await client.query(`UPDATE trabajadores SET nombres=$1, sueldo_base=$2, version=version+1, updated_at=CURRENT_TIMESTAMP
        WHERE empresa_id=$3 AND id=$4`, [fila.nombres, sueldo, empresaId, existentes[0].id]);
      actualizados++;
    }
    await client.query(`UPDATE lotes_importacion_trabajadores SET insertados=$1, actualizados=$2, omitidos=$3
      WHERE empresa_id=$4 AND id=$5`, [insertados, actualizados, omitidos, empresaId, loteId]);
    return resultadoLote(loteId, { insertados, actualizados, omitidos });
  });
}

export async function listarLotesTrabajadores(empresaId: string) {
  return db.withEmpresaTransaction(empresaId, async client => (await client.query<LoteImportadoRegistro>(`
    SELECT lote.id AS "loteId", lote.empresa_id AS "empresaId", 'TRABAJADORES' AS "tipoMaestro",
      lote.insertados AS "totalRegistros", lote.creado_en AS "fechaImportacion", lote.usuario_id AS "usuarioId",
      lote.revertido_en IS NULL AS activo,
      ARRAY(SELECT t.id FROM trabajadores t WHERE t.empresa_id=lote.empresa_id AND t.lote_importacion_id=lote.id) AS "idsRegistros"
    FROM lotes_importacion_trabajadores lote WHERE lote.empresa_id=$1 ORDER BY lote.creado_en DESC`, [empresaId])).rows);
}

export async function deshacerTrabajadoresCsv(empresaId: string, loteId: string) {
  return db.withEmpresaTransaction(empresaId, async client => {
    const { rows: [lote] } = await client.query<{ insertados: number; revertido_en: Date | null }>(
      `SELECT insertados,revertido_en FROM lotes_importacion_trabajadores WHERE empresa_id=$1 AND id=$2 FOR UPDATE`, [empresaId,loteId]);
    if (!lote) throw new Error('LOTE_NO_ENCONTRADO: El lote no existe o pertenece a otra empresa.');
    if (lote.revertido_en) throw new Error('LOTE_YA_DESHECHO: Este lote ya fue revertido.');
    if (!lote.insertados) throw new Error('LOTE_SIN_ALTAS: No hay trabajadores incorporados por este lote.');

    const { rows: trabajadores } = await client.query<{ id: string; version: number }>(`SELECT id,version FROM trabajadores
      WHERE empresa_id=$1 AND lote_importacion_id=$2 ORDER BY id FOR UPDATE`, [empresaId, loteId]);
    if (trabajadores.length !== lote.insertados || trabajadores.some(t => t.version !== 1)) {
      throw new Error('LOTE_MODIFICADO: Hay fichas del lote que ya cambiaron. Revise los trabajadores antes de revertir.');
    }
    const ids = trabajadores.map(t => t.id);
    const uso = await client.query(`SELECT 1 FROM (
      SELECT 1 FROM planilla_lineas linea JOIN planillas planilla ON planilla.id=linea.planilla_id
        WHERE planilla.empresa_id=$1 AND linea.trabajador_id=ANY($2::uuid[])
      UNION ALL SELECT 1 FROM planilla_cts WHERE empresa_id=$1 AND trabajador_id=ANY($2::uuid[])
      UNION ALL SELECT 1 FROM planilla_gratificaciones WHERE empresa_id=$1 AND trabajador_id=ANY($2::uuid[])
      UNION ALL SELECT 1 FROM liquidaciones_beneficios WHERE empresa_id=$1 AND trabajador_id=ANY($2::uuid[])
      UNION ALL SELECT 1 FROM provisiones_sociales WHERE empresa_id=$1 AND trabajador_id=ANY($2::uuid[])
      UNION ALL SELECT 1 FROM tregistro_movimientos WHERE empresa_id=$1 AND trabajador_id=ANY($2::uuid[])
    ) referencias LIMIT 1`, [empresaId, ids]);
    if (uso.rowCount) throw new Error('LOTE_EN_USO: Hay trabajadores del lote con movimientos laborales o de planilla.');
    await client.query('DELETE FROM trabajadores WHERE empresa_id=$1 AND lote_importacion_id=$2', [empresaId, loteId]);
    await client.query(`UPDATE lotes_importacion_trabajadores SET revertido_en=CURRENT_TIMESTAMP
      WHERE empresa_id=$1 AND id=$2`, [empresaId, loteId]);
    return { exito: true, mensaje: `Lote revertido. Se eliminaron ${lote.insertados} trabajadores incorporados.` };
  });
}
