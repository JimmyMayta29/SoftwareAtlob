import type { PoolClient } from 'pg';
import { REGISTRO_DATOS_EMPRESA, type RegistroTablaEmpresa } from './registroDatosEmpresa';

export const TABLAS_RESPALDO = REGISTRO_DATOS_EMPRESA.filter(t => t.exportar && t.ambito === 'empresa');
export type FilaRespaldo = Record<string, any>;
export type FilasRespaldo = Map<string, FilaRespaldo[]>;

export async function leerFilasEmpresa(client: PoolClient, empresaId: string, tablas = TABLAS_RESPALDO) {
  const filas: FilasRespaldo = new Map();
  for (const reg of tablas) {
    const { rows } = reg.columnaEmpresa === 'empresa_id'
      ? await client.query<FilaRespaldo>(`SELECT * FROM "${reg.tabla}" WHERE empresa_id = $1`, [empresaId])
      : await leerFilasHijas(client, reg, empresaId);
    filas.set(reg.tabla, rows);
  }
  return filas;
}

function leerFilasHijas(client: PoolClient, reg: RegistroTablaEmpresa, empresaId: string) {
  if (!reg.empresaDesde) throw new Error(`BACKUP_TABLA_SIN_EMPRESA: ${reg.tabla}`);
  return client.query<FilaRespaldo>(`SELECT c.* FROM "${reg.tabla}" c
    JOIN "${reg.empresaDesde.tabla}" p ON c."${reg.empresaDesde.columna}" = p.id WHERE p.empresa_id = $1`, [empresaId]);
}

export function comprobarReferenciasRespaldo(filas: FilasRespaldo, empresaId: string) {
  const indices = new Map<string, Set<unknown>>();
  for (const reg of TABLAS_RESPALDO) {
    for (const fila of filas.get(reg.tabla) ?? []) {
      if (reg.columnaEmpresa === 'empresa_id' && fila.empresa_id !== empresaId) throw new Error(`BACKUP_FILA_DE_OTRA_EMPRESA: ${reg.tabla}`);
      for (const ref of reg.referencias) {
        const destino = filas.get(ref.tabla);
        const valor = fila[ref.columna];
        if (ref.remapeo !== 'identificador' || !destino || valor == null) continue;
        const clave = `${ref.tabla}.${ref.columnaDestino}`;
        if (!indices.has(clave)) indices.set(clave, new Set(destino.map(r => r[ref.columnaDestino])));
        if (!indices.get(clave)!.has(valor)) throw new Error(`BACKUP_REFERENCIA_INVALIDA: ${reg.tabla}.${ref.columna}`);
      }
    }
  }
}

export async function escribirFilasEmpresa(client: PoolClient, filas: FilasRespaldo, empresaId: string, tablas = TABLAS_RESPALDO) {
  const { rows: metadatos } = await client.query<{ table_name: string; column_name: string; is_generated: string }>(
    "SELECT table_name, column_name, is_generated FROM information_schema.columns WHERE table_schema = 'public'"
  );
  const columnas = new Map(metadatos.map(r => [`${r.table_name}.${r.column_name}`, r.is_generated]));
  let total = 0;
  for (const { tabla, referencias } of tablas) {
    const registros = filas.get(tabla) ?? [];
    if (!registros.length) continue;
    const enlacesPropios = referencias.filter(ref => ref.tabla === tabla && ref.remapeo === 'identificador');
    const pendientes: Array<{ id: string; columna: string; valor: unknown }> = [];
    const claves = Object.keys(registros[0]).sort();
    const seleccion = claves.filter(col => {
      const generada = columnas.get(`${tabla}.${col}`);
      if (!generada) throw new Error(`BACKUP_COLUMNA_INVALIDA: ${tabla}`);
      return generada === 'NEVER';
    }).map(col => `"${col.replaceAll('"', '""')}"`).join(', ');
    if (!seleccion) throw new Error(`BACKUP_FILA_INVALIDA: ${tabla}`);
    try {
      for (let i = 0; i < registros.length; i += 100) {
        const lote = registros.slice(i, i + 100).map(fila => {
          if (Object.keys(fila).sort().join('\0') !== claves.join('\0')) throw new Error('BACKUP_COLUMNAS_INCONSISTENTES');
          const copia = { ...fila };
          for (const ref of enlacesPropios) {
            if (copia[ref.columna] == null) continue;
            pendientes.push({ id: copia.id, columna: ref.columna, valor: copia[ref.columna] });
            copia[ref.columna] = null;
          }
          return copia;
        });
        const { rowCount } = await client.query(`INSERT INTO "${tabla}" (${seleccion})
          SELECT ${seleccion} FROM jsonb_populate_recordset(NULL::"${tabla}", $1::jsonb)`, [JSON.stringify(lote)]);
        if (rowCount !== lote.length) throw new Error('BACKUP_FILAS_OMITIDAS');
        total += rowCount;
      }
      for (const { id, columna, valor } of pendientes) {
        const actualizada = await client.query(`UPDATE "${tabla}" SET "${columna}" = $1 WHERE id = $2 AND empresa_id = $3`,
          [valor, id, empresaId]);
        if (actualizada.rowCount !== 1) throw new Error(`BACKUP_REFERENCIA_NO_RESTAURADA: ${tabla}`);
      }
    } catch (error) {
      throw new Error(`BACKUP_RESTAURACION_FALLIDA: ${tabla}.`, { cause: error });
    }
  }
  return total;
}
