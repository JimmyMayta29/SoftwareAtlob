import fs from 'node:fs';
import path from 'node:path';
import type { MetadatosBackupItem } from '../services/backupEmpresaService';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { archivosEmpresaService } from './archivosEmpresa';
import { ARCHIVOS_RESPALDO_EMPRESA } from './registroDatosEmpresa';

type Metadatos = Omit<MetadatosBackupItem, 'archivoZipBuffer'>;

const VERSION_METADATOS = 1;
const RETENCION_MAXIMA_RESPALDOS = 10;
const ID_RESPALDO = /^bkp-\d+-[a-f0-9]{16}$/;
const NOMBRE_ZIP = /^[a-z0-9][a-z0-9_.-]*\.zip$/i;
const { carpeta, contenido } = ARCHIVOS_RESPALDO_EMPRESA;

function rutaRespaldos(empresaId: string): string {
  if (!/^[a-z0-9_-]+$/i.test(empresaId)) throw new Error('EMPRESA_ID_INVALIDO');
  return archivosEmpresaService.obtenerRutaCarpeta(empresaId, carpeta);
}

function archivoAusente(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

export function obtenerRespaldoEmpresa(empresaId: string, id: string) {
  if (!ID_RESPALDO.test(id)) return null;
  const ruta = path.join(rutaRespaldos(empresaId), id);
  try {
    if (!fs.lstatSync(ruta).isDirectory()) return null;
    const rutaMetadatos = path.join(ruta, contenido.metadatos);
    const rutaArchivo = path.join(ruta, contenido.cifrado);
    if (!fs.lstatSync(rutaMetadatos).isFile()) return null;

    const ficha = JSON.parse(fs.readFileSync(rutaMetadatos, 'utf8')) as
      { version: number; metadatos: Metadatos } | null;
    if (!ficha || ficha.version !== VERSION_METADATOS) return null;
    const metadatos = ficha.metadatos;
    if (metadatos?.id !== id || metadatos.empresaId !== empresaId ||
        !NOMBRE_ZIP.test(metadatos.nombreArchivo) ||
        (metadatos.nombreArchivoDescarga && !NOMBRE_ZIP.test(metadatos.nombreArchivoDescarga)) ||
        typeof metadatos.fechaCreacion !== 'string' || !Number.isFinite(Date.parse(metadatos.fechaCreacion)) ||
        !/^[a-f0-9]{64}$/.test(metadatos.hashSha256)) return null;

    const archivo = fs.lstatSync(rutaArchivo);
    if (!archivo.isFile() || archivo.size === 0 || archivo.size !== metadatos.tamanoBytes) return null;
    return { metadatos, rutaArchivo };
  } catch (error) {
    if (archivoAusente(error) || error instanceof SyntaxError) return null;
    throw error;
  }
}

export function listarRespaldosEmpresa(empresaId: string): Metadatos[] {
  try {
    return fs.readdirSync(rutaRespaldos(empresaId), { withFileTypes: true })
      .filter(entrada => entrada.isDirectory() && ID_RESPALDO.test(entrada.name))
      .flatMap(entrada => {
        const respaldo = obtenerRespaldoEmpresa(empresaId, entrada.name);
        return respaldo ? [respaldo.metadatos] : [];
      })
      .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion) || b.id.localeCompare(a.id));
  } catch (error) {
    if (archivoAusente(error)) return [];
    throw error;
  }
}

function eliminarCarpetaRespaldo(ruta: string): void {
  fs.rmSync(path.join(ruta, contenido.metadatos), { force: true });
  fs.rmSync(path.join(ruta, contenido.cifrado), { force: true });
  fs.rmdirSync(ruta);
}

export function guardarRespaldoEmpresa(metadatos: Metadatos, cifrado: Buffer | string): void {
  const { empresaId, id } = metadatos;
  if (!ID_RESPALDO.test(id)) throw new Error('RESPALDO_ID_INVALIDO');
  const raiz = rutaRespaldos(empresaId);
  fs.mkdirSync(raiz, { recursive: true, mode: 0o700 });
  const pendiente = fs.mkdtempSync(path.join(raiz, '.pendiente-'));
  try {
    const destino = path.join(pendiente, contenido.cifrado);
    if (typeof cifrado === 'string') {
      const temporal = path.resolve(cifrado);
      const directorio = archivosEmpresaService.obtenerRutaCarpeta(empresaId, 'temporales');
      if (path.dirname(temporal) !== directorio) throw new Error('RESPALDO_RUTA_TEMPORAL_INVALIDA');
      const archivo = fs.lstatSync(temporal);
      if (!archivo.isFile() || archivo.size === 0 || archivo.size !== metadatos.tamanoBytes) throw new Error('RESPALDO_TEMPORAL_INVALIDO');
      fs.renameSync(temporal, destino);
    } else {
      fs.writeFileSync(destino, cifrado, { flag: 'wx', mode: 0o600, flush: true });
    }
    fs.writeFileSync(path.join(pendiente, contenido.metadatos), JSON.stringify({ version: VERSION_METADATOS, metadatos }),
      { flag: 'wx', mode: 0o600, flush: true });
    // La carpeta aparece en el catálogo cuando ambos archivos están completos.
    fs.renameSync(pendiente, path.join(raiz, id));
  } catch (error) {
    try {
      eliminarCarpetaRespaldo(pendiente);
    } catch (errorLimpieza) {
      console.warn('[Respaldo] Error limpiando una copia incompleta:', sanitizarMensaje(errorLimpieza));
    }
    throw error;
  }

  try {
    for (const anterior of listarRespaldosEmpresa(empresaId).slice(RETENCION_MAXIMA_RESPALDOS)) {
      const ruta = path.join(raiz, anterior.id);
      const descartado = `${ruta}.descartado`;
      try {
        fs.renameSync(ruta, descartado);
        eliminarCarpetaRespaldo(descartado);
      } catch (error) {
        if (!archivoAusente(error)) throw error;
      }
    }
  } catch (error) {
    console.warn('[Respaldo] Error aplicando la retención:', sanitizarMensaje(error));
  }
}
