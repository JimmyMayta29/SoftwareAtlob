import busboy from 'busboy';
import type { IncomingMessage } from 'node:http';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { LIMITE_ARCHIVO_RESPALDO } from './limiteCargaRespaldo';

const CAMPOS_RESPALDO = new Set(['passwordCifrado', 'passwordRespaldoPrevio', 'confirmacionRuc', 'alias']);
const LIMITE_SOLICITUD = LIMITE_ARCHIVO_RESPALDO + 64 * 1024;

export class ErrorCargaRespaldo extends Error {
  constructor(mensaje: string, readonly estado = 400) {
    super(mensaje);
  }
}

const formatoIncorrecto = () => new ErrorCargaRespaldo('La carga del respaldo está incompleta o tiene un formato incorrecto.');
const archivoGrande = () => new ErrorCargaRespaldo('El respaldo supera el límite de 257 MiB.', 413);

export async function cargarRespaldoMultipart(solicitud: IncomingMessage) {
  if (Number(solicitud.headers['content-length']) > LIMITE_SOLICITUD) throw archivoGrande();
  const codificacion = solicitud.headers['content-encoding'];
  if (codificacion && codificacion !== 'identity') throw formatoIncorrecto();
  let parser;
  try {
    parser = busboy({ headers: solicitud.headers, limits: {
      files: 1, fileSize: LIMITE_ARCHIVO_RESPALDO + 1, fields: 4, fieldSize: 1024, parts: 6,
    } });
  } catch {
    throw formatoIncorrecto();
  }

  const directorio = await mkdtemp(join(tmpdir(), 'atlob-respaldo-'));
  const ruta = join(directorio, 'cifrado');
  const campos: Record<string, string> = {};
  let escritura: Promise<void> | undefined;
  let errorCarga: ErrorCargaRespaldo | undefined;
  const camposInvalidos = () => {
    errorCarga ??= new ErrorCargaRespaldo('La carga contiene campos de respaldo inválidos o repetidos.');
  };

  try {
    await new Promise<void>((resolver, rechazar) => {
      let bytes = 0;
      const interrumpir = (error: ErrorCargaRespaldo) => {
        errorCarga ??= error;
        solicitud.unpipe(parser);
        parser.destroy();
        solicitud.resume();
        rechazar(errorCarga);
      };
      const contar = (bloque: Buffer) => {
        bytes += bloque.length;
        if (bytes > LIMITE_SOLICITUD) interrumpir(archivoGrande());
      };
      const cancelar = () => interrumpir(formatoIncorrecto());
      parser.on('file', (nombre, archivo) => {
        if (nombre !== 'archivo') {
          camposInvalidos();
          archivo.resume();
          return;
        }
        archivo.on('limit', () => { errorCarga ??= archivoGrande(); });
        escritura = pipeline(archivo, createWriteStream(ruta, { flags: 'wx', mode: 0o600 })).catch(() => {
          errorCarga ??= new ErrorCargaRespaldo('No se pudo recibir el archivo de respaldo.');
        });
      });
      parser.on('field', (nombre, valor, info) => {
        if (info.nameTruncated || info.valueTruncated || !CAMPOS_RESPALDO.has(nombre) || Object.hasOwn(campos, nombre)) {
          camposInvalidos();
          return;
        }
        campos[nombre] = valor;
      });
      parser.on('fieldsLimit', camposInvalidos);
      parser.on('filesLimit', camposInvalidos);
      parser.on('partsLimit', camposInvalidos);
      parser.on('error', cancelar);
      parser.on('close', () => {
        solicitud.off('data', contar);
        solicitud.off('aborted', cancelar);
        solicitud.off('error', cancelar);
        resolver();
      });
      if (solicitud.destroyed) {
        cancelar();
      } else {
        solicitud.on('data', contar);
        solicitud.once('aborted', cancelar);
        solicitud.once('error', cancelar);
        solicitud.pipe(parser);
      }
    });
    await escritura;
    if (errorCarga) throw errorCarga;
    if (!escritura) throw new ErrorCargaRespaldo('Seleccione un archivo de respaldo.');
    const archivo = await readFile(ruta);
    if (!archivo.length) throw new ErrorCargaRespaldo('Seleccione un archivo de respaldo.');
    return { archivo, campos };
  } finally {
    await escritura;
    await rm(ruta, { force: true });
    await rmdir(directorio);
  }
}
