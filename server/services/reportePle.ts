import { createHash } from 'node:crypto';
import { db } from '../config/database';
import { empresaRepository } from '../repositories/empresaRepository';
import { generarFilas } from './fuentesPle';
import {
  complementarios,
  conTxtERP,
  fechaLibro,
  libroPle,
  nombrePle,
  periodoLibro,
  separarTxt,
  verificarPle,
  type ReportePle,
} from '../../shared/registroPle';
import { archivoValidadorService } from './archivoValidadorService';

export async function reportePle(
  id: string,
  periodo: string,
  codigo: string,
  manual = false,
  entrada?: { nombre: string; txt: string; actor: string },
): Promise<ReportePle> {
  if (!db.isPostgresConnected()) throw Error('DATABASE_NO_DISPONIBLE');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(periodo)) throw Error('Período inválido.');
  const libro = libroPle(codigo);
  const empresa = await empresaRepository.obtenerPorId(id);
  if (!empresa) throw Error('EMPRESA_NO_ENCONTRADA');
  const { ruc, razonSocial } = empresa;
  periodo = periodoLibro(codigo, periodo);
  const avisos: string[] = [];
  const rubros: Record<string, string> = {};
  let filas: string[][];
  let nombre = '';
  let txt: string | undefined;
  let fuente = 'Contabilidad';
  if (entrada || manual || complementarios.has(codigo)) {
    if (conTxtERP.has(codigo) || codigo === '032300')
      throw Error('Este libro se consulta directamente en la empresa.');
    fuente = 'TXT complementario';
    const prefijo = 'LE' + ruc + fechaLibro(codigo, periodo) + codigo;
    const patron = codigo.startsWith('03') ? /^0[1-7][012]1[12]1\.txt$/i : /^00[012]1[12]1\.txt$/i;
    if (entrada) {
      nombre = entrada.nombre;
      txt = entrada.txt.replace(/^\uFEFF/, '');
      if (
        !nombre.startsWith(prefijo) ||
        !patron.test(nombre.slice(prefijo.length)) ||
        !txt.trim() ||
        /[\u0000\ufffd]/.test(txt)
      )
        throw Error('Revise el RUC, período, código, indicadores y contenido UTF-8 del TXT.');
    } else {
      const { rows } = await db.query(
        "SELECT nombre_archivo,contenido_txt FROM ple_exportaciones WHERE empresa_id=$1 AND periodo=$2 AND codigo_libro=$3 AND NOT es_oficial AND detalle_validaciones->>'origen'='complementario' ORDER BY created_at DESC LIMIT 1",
        [id, periodo, codigo],
      );
      if (!rows.length) avisos.push('Falta cargar el TXT complementario de este período.');
      else {
        nombre = rows[0].nombre_archivo;
        txt = rows[0].contenido_txt;
        if (!nombre.startsWith(prefijo)) throw Error('El RUC del archivo no corresponde a esta empresa.');
      }
    }
    filas = txt ? separarTxt(txt) : [];
  } else filas = await generarFilas(id, periodo, codigo, avisos, rubros);
  const control = verificarPle(libro, filas, periodo, txt);
  if (conTxtERP.has(codigo) && filas.length) {
    const revision = archivoValidadorService.validarArchivoTxt(
      filas.map((f) => f.join('|') + '|').join('\r\n'),
      codigo,
    );
    control.errores.push(...revision.errores.slice(0, 100 - control.errores.length));
    control.totalErrores += revision.totalErrores;
    avisos.push(...revision.advertencias);
  }
  if (entrada) {
    if (!control.totalErrores) {
      await db.query(
        `INSERT INTO ple_exportaciones (empresa_id,periodo,codigo_libro,nombre_archivo,contenido_txt,
        hash_sha256,total_filas,es_oficial,validaciones_superadas,detalle_validaciones,usuario_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,false,true,$8,$9)`,
        [
          id,
          periodo,
          codigo,
          nombre,
          txt,
          createHash('sha256').update(txt!).digest('hex'),
          filas.length,
          JSON.stringify({ origen: 'complementario' }),
          entrada.actor,
        ],
      );
    } else avisos.unshift('No se guardó el TXT. Corrija las observaciones e intente nuevamente.');
  }
  return {
    codigo,
    periodo,
    ruc,
    empresa: razonSocial,
    nombre: nombre || nombrePle(ruc, periodo, codigo, !!filas.length),
    fuente,
    filas,
    rubros,
    avisos,
    ...control,
  };
}
