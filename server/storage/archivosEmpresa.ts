import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { REGISTRO_ARCHIVOS_EMPRESA } from './registroDatosEmpresa';

const exportables = REGISTRO_ARCHIVOS_EMPRESA.filter(reg => reg.exportar).map(reg => reg.carpeta);
const identificadorSeguro = /^[a-zA-Z0-9_-]+$/;
const nombreSeguro = (nombre: string) => nombre.length > 0 && !/[\\/:*?"<>|\x00-\x1f]/.test(nombre) &&
  !/[. ]$/.test(nombre) && !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(nombre);

function comprobarRuta(ruta: string, directorio: boolean) {
  const estado = fs.lstatSync(ruta, { throwIfNoEntry: false });
  if (estado && (estado.isSymbolicLink() || (directorio ? !estado.isDirectory() : !estado.isFile()))) {
    throw new Error('ARCHIVO_EMPRESA_INVALIDO: El almacenamiento contiene una ruta no admitida.');
  }
  return Boolean(estado);
}

function rutaRestauracion(empresaId: string, id: string) {
  if (!identificadorSeguro.test(id)) throw new Error('RESTAURACION_ID_INVALIDA');
  return path.join(archivosEmpresaService.obtenerRutaCarpeta(empresaId, 'temporales'), `restauracion-${id}`);
}

export interface ArchivoEmpresaItem {
  carpeta: string;
  nombre: string;
  rutaRelativa: string;
  tamanoBytes: number;
  hashSha256: string;
  buffer: Buffer;
}

export const archivosEmpresaService = {
  /**
   * Obtiene la ruta base del almacenamiento físico de archivos de empresas
   */
  obtenerRutaBase(): string {
    const custom = process.env.EMPRESA_STORAGE_ROOT;
    if (custom) return path.resolve(custom);
    return path.resolve(process.cwd(), 'storage', 'empresas');
  },

  /**
   * Obtiene la ruta de una carpeta de empresa específica
   */
  obtenerRutaCarpeta(empresaId: string, subcarpeta?: string): string {
    if (!identificadorSeguro.test(empresaId) || (subcarpeta && !REGISTRO_ARCHIVOS_EMPRESA.some(reg => reg.carpeta === subcarpeta))) {
      throw new Error('RUTA_EMPRESA_INVALIDA');
    }
    const base = path.join(this.obtenerRutaBase(), empresaId);
    comprobarRuta(base, true);
    if (subcarpeta) {
      const ruta = path.join(base, subcarpeta);
      comprobarRuta(ruta, true);
      return ruta;
    }
    return base;
  },

  /**
   * Inicializa la estructura de directorios según REGISTRO_ARCHIVOS_EMPRESA
   */
  asegurarCarpetas(empresaId: string): void {
    for (const reg of REGISTRO_ARCHIVOS_EMPRESA) {
      const ruta = this.obtenerRutaCarpeta(empresaId, reg.carpeta);
      if (!fs.existsSync(ruta)) {
        fs.mkdirSync(ruta, { recursive: true });
      }
    }
  },

  /**
   * Guarda un archivo físico en la carpeta correspondiente de la empresa
   */
  guardarArchivo(empresaId: string, carpeta: string, nombre: string, contenido: Buffer): string {
    if (!nombreSeguro(nombre)) throw new Error('ARCHIVO_EMPRESA_INVALIDO');
    this.asegurarCarpetas(empresaId);
    const rutaCarpeta = this.obtenerRutaCarpeta(empresaId, carpeta);
    const rutaCompleta = path.join(rutaCarpeta, nombre);
    comprobarRuta(rutaCompleta, false);
    const temporal = path.join(this.obtenerRutaCarpeta(empresaId, 'temporales'), `${crypto.randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temporal, contenido, { flag: 'wx' });
      fs.renameSync(temporal, rutaCompleta);
    } finally {
      if (fs.existsSync(temporal)) fs.unlinkSync(temporal);
    }
    return rutaCompleta;
  },

  *iterarRutasExportables(empresaId: string): Generator<{ carpeta: string; nombre: string; ruta: string }> {
    const baseEmpresa = this.obtenerRutaCarpeta(empresaId);
    if (!fs.existsSync(baseEmpresa)) return;

    for (const entrada of fs.readdirSync(baseEmpresa, { withFileTypes: true })) {
      if (!entrada.isDirectory() || !REGISTRO_ARCHIVOS_EMPRESA.some(reg => reg.carpeta === entrada.name)) {
        throw new Error('ARCHIVO_EMPRESA_INVALIDO: La empresa contiene datos en una carpeta sin registrar.');
      }
    }

    for (const reg of REGISTRO_ARCHIVOS_EMPRESA) {
      if (!reg.exportar) continue; // Excluir temporales y respaldos recursivos
      const rutaCarpeta = this.obtenerRutaCarpeta(empresaId, reg.carpeta);
      if (!fs.existsSync(rutaCarpeta)) continue;

      const directorio = fs.opendirSync(rutaCarpeta);
      try {
        let archivo: fs.Dirent | null;
        while ((archivo = directorio.readSync())) {
          if (!archivo.isFile() || !nombreSeguro(archivo.name)) throw new Error('ARCHIVO_EMPRESA_INVALIDO: Existe una entrada no exportable.');
          yield { carpeta: reg.carpeta, nombre: archivo.name, ruta: path.join(rutaCarpeta, archivo.name) };
        }
      } finally {
        directorio.closeSync();
      }
    }
  },

  /** Lista archivos y sus bytes para los consumidores que comparan el contenido. */
  listarArchivosExportables(empresaId: string): ArchivoEmpresaItem[] {
    return Array.from(this.iterarRutasExportables(empresaId), ({ carpeta, nombre, ruta }) => {
      const buffer = fs.readFileSync(ruta);
      return { carpeta, nombre, rutaRelativa: path.posix.join(carpeta, nombre), tamanoBytes: buffer.length,
        hashSha256: crypto.createHash('sha256').update(buffer).digest('hex'), buffer };
    });
  },

  /**
   * Restaura archivos físicos en la estructura de la empresa
   */
  restaurarArchivos(empresaId: string, archivos: Array<{ carpeta: string; nombre: string; buffer: Buffer }>): number {
    this.asegurarCarpetas(empresaId);
    let count = 0;
    for (const arch of archivos) {
      this.guardarArchivo(empresaId, arch.carpeta, arch.nombre, arch.buffer);
      count++;
    }
    return count;
  },

  prepararRestauracion(empresaId: string, id: string, archivos: Array<{ carpeta: string; nombre: string; buffer: Buffer }>) {
    this.asegurarCarpetas(empresaId);
    const raiz = rutaRestauracion(empresaId, id);
    fs.mkdirSync(raiz);
    try {
      fs.mkdirSync(path.join(raiz, 'nuevos'));
      fs.mkdirSync(path.join(raiz, 'anteriores'));
      for (const carpeta of exportables) fs.mkdirSync(path.join(raiz, 'nuevos', carpeta));
      for (const archivo of archivos) {
        if (!exportables.some(c => c === archivo.carpeta) || !nombreSeguro(archivo.nombre)) throw new Error('ARCHIVO_EMPRESA_INVALIDO');
        fs.writeFileSync(path.join(raiz, 'nuevos', archivo.carpeta, archivo.nombre), archivo.buffer, { flag: 'wx', flush: true });
      }
      fs.writeFileSync(path.join(raiz, 'preparado'), '', { flag: 'wx', flush: true });
    } catch (error) {
      fs.rmSync(raiz, { recursive: true, force: true });
      throw error;
    }
  },

  publicarRestauracion(empresaId: string, id: string) {
    const raiz = rutaRestauracion(empresaId, id);
    for (const carpeta of exportables) {
      const destino = this.obtenerRutaCarpeta(empresaId, carpeta);
      fs.renameSync(destino, path.join(raiz, 'anteriores', carpeta));
      fs.renameSync(path.join(raiz, 'nuevos', carpeta), destino);
    }
  },

  finalizarRestauracion(empresaId: string, id: string, confirmada: boolean) {
    const raiz = rutaRestauracion(empresaId, id);
    if (!comprobarRuta(raiz, true)) return;
    if (!confirmada && comprobarRuta(path.join(raiz, 'preparado'), false)) {
      for (const carpeta of exportables) {
        const anterior = path.join(raiz, 'anteriores', carpeta);
        if (!comprobarRuta(anterior, true)) continue;
        const destino = this.obtenerRutaCarpeta(empresaId, carpeta);
        if (comprobarRuta(destino, true)) fs.rmSync(destino, { recursive: true });
        fs.renameSync(anterior, destino);
      }
    }
    fs.rmSync(raiz, { recursive: true, force: true });
  },

  restauracionesPendientes(): Array<{ empresaId: string; id: string }> {
    const raiz = this.obtenerRutaBase();
    if (!fs.existsSync(raiz)) return [];
    return fs.readdirSync(raiz, { withFileTypes: true })
      .filter(empresa => empresa.isDirectory() && identificadorSeguro.test(empresa.name))
      .flatMap(empresa => {
        const ruta = this.obtenerRutaCarpeta(empresa.name, 'temporales');
        if (!fs.existsSync(ruta)) return [];
        return fs.readdirSync(ruta, { withFileTypes: true }).flatMap(dir => {
          const match = dir.isDirectory() && /^restauracion-([0-9a-f-]{36})$/i.exec(dir.name);
          return match ? [{ empresaId: empresa.name, id: match[1] }] : [];
        });
      });
  },

  /**
   * Limpia los archivos exportables de una empresa antes de restaurar
   */
  limpiarArchivosExportables(empresaId: string): void {
    const baseEmpresa = this.obtenerRutaCarpeta(empresaId);
    if (!fs.existsSync(baseEmpresa)) return;

    for (const reg of REGISTRO_ARCHIVOS_EMPRESA) {
      if (!reg.exportar) continue;
      const rutaCarpeta = path.join(baseEmpresa, reg.carpeta);
      if (fs.existsSync(rutaCarpeta)) {
        const archivos = fs.readdirSync(rutaCarpeta);
        for (const arch of archivos) {
          try {
            fs.unlinkSync(path.join(rutaCarpeta, arch));
          } catch {
            // Ignorar errores de archivo en uso
          }
        }
      }
    }
  }
};

