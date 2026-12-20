import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { open, unlink, type FileHandle } from 'node:fs/promises';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { PoolClient } from 'pg';
import ZipStream from 'zip-stream';
import type { ManifestBackup } from '../services/backupEmpresaService';
import { archivosEmpresaService } from './archivosEmpresa';
import { REGISTRO_DATOS_EMPRESA, type RegistroTablaEmpresa } from './registroDatosEmpresa';

const TAMANO_LOTE = 100;
const TABLAS = REGISTRO_DATOS_EMPRESA.filter(reg => reg.exportar && reg.ambito !== 'control');
type Conexion = Pick<PoolClient, 'query'>;
type TransformarFila = (tabla: string, fila: Record<string, unknown>) => Record<string, unknown>;

async function escribirBloque(archivo: FileHandle, datos: Buffer, posicion: number) {
  let escritos = 0;
  while (escritos < datos.length) {
    const { bytesWritten } = await archivo.write(datos, escritos, datos.length - escritos, posicion + escritos);
    if (!bytesWritten) throw new Error('RESPALDO_ESCRITURA_INCOMPLETA');
    escritos += bytesWritten;
  }
}

async function* serializarTabla(client: Conexion, reg: RegistroTablaEmpresa, empresaId: string, contar: () => void, transformarFila?: TransformarFila) {
  let filtro = '';
  let parametros: string[] = [];
  if (reg.ambito === 'empresa') {
    parametros = [empresaId];
    if (reg.columnaEmpresa === 'empresa_id') {
      filtro = ' WHERE fila.empresa_id = $1';
    } else if (reg.empresaDesde) {
      const padre = reg.empresaDesde;
      filtro = ` JOIN "${padre.tabla}" padre ON padre.id = fila."${padre.columna}" WHERE padre.empresa_id = $1`;
    } else {
      throw new Error(`BACKUP_TABLA_SIN_EMPRESA: ${reg.tabla}`);
    }
  }
  const ordenar = reg.clavePrimaria.map(columna => `fila."${columna}"`).join(', ');
  await client.query(`DECLARE respaldo_cursor NO SCROLL CURSOR FOR SELECT fila.* FROM "${reg.tabla}" fila${filtro} ORDER BY ${ordenar}`, parametros);
  let primera = true;
  try {
    for (;;) {
      const { rows } = await client.query(`FETCH FORWARD ${TAMANO_LOTE} FROM respaldo_cursor`);
      let bloque = "";
      for (const fila of rows) {
        contar();
        const datos = transformarFila ? transformarFila(reg.tabla, fila) : fila;
        bloque += (primera ? '' : '\n') + JSON.stringify(datos);
        if (bloque.length >= 32768) {
          yield Buffer.from(bloque);
          bloque = "";
        }
        primera = false;
      }
      if (bloque) yield Buffer.from(bloque);
      if (rows.length < TAMANO_LOTE) break;
    }
  } catch (error) {
    await client.query('CLOSE respaldo_cursor').catch(() => {});
    throw error;
  }
  await client.query('CLOSE respaldo_cursor');
}

export async function exportarRespaldoFlujo({ client, empresa, empresaId, clave, destino, crearManifiesto, limiteBytes, transformarFila }: {
  client: Conexion;
  empresa: Record<string, unknown>;
  empresaId: string;
  clave: Buffer;
  destino: string;
  crearManifiesto(archivos: ManifestBackup['archivos']): ManifestBackup;
  limiteBytes: number;
  transformarFila?: TransformarFila;
}): Promise<{ manifiesto: ManifestBackup; tamanoBytes: number; hashSha256: string }> {
  const iv = randomBytes(12);
  const cifrado = createCipheriv('aes-256-gcm', clave, iv);
  const zip = new ZipStream({ zlib: { level: 2 } });
  const archivo = await open(destino, 'wx', 0o600);
  let escritura: Promise<void> | undefined;
  try {
    await escribirBloque(archivo, iv, 0);
    let posicion = 28;
    const salida = new Writable({
      write(bloque: Buffer, _encoding, callback) {
        const inicio = posicion;
        posicion += bloque.length;
        void escribirBloque(archivo, bloque, inicio).then(() => callback(), callback);
      },
    });
    escritura = pipeline(zip, cifrado, salida);
    const archivos: ManifestBackup['archivos'] = {};
    let bytesSinComprimir = 0;

    async function agregarEntrada(nombre: string, datos: Iterable<Buffer> | AsyncIterable<Buffer>) {
      const hash = createHash('sha256');
      let bytes = 0;
      const fuente = Readable.from((async function* () {
        for await (const bloque of datos) {
          bytes += bloque.length;
          bytesSinComprimir += bloque.length;
          if (bytesSinComprimir > limiteBytes) throw new Error('BACKUP_DEMASIADO_GRANDE: El respaldo excede el tamaño máximo admitido.');
          hash.update(bloque);
          yield bloque;
        }
      })(), { objectMode: false });
      try {
        await Promise.race([new Promise<void>((resolve, reject) => zip.entry(fuente, { name: nombre }, error => {
          if (error) reject(error);
          else resolve();
        })), escritura!]);
      } finally {
        fuente.destroy();
      }
      return { sha256: hash.digest('hex'), bytes };
    }

    archivos['empresa.json'] = { ...await agregarEntrada('empresa.json', [Buffer.from(JSON.stringify(empresa, null, 2))]), lineas: 1 };
    for (const reg of TABLAS) {
      let lineas = 0;
      const nombre = `${reg.ambito === 'compartido' ? 'catalogos/' : 'tablas/'}${reg.tabla}.ndjson`;
      const contenido = await agregarEntrada(nombre, serializarTabla(client, reg, empresaId, () => { lineas++; }, transformarFila));
      archivos[nombre] = { ...contenido, lineas };
    }
    for (const { carpeta, nombre, ruta } of archivosEmpresaService.iterarRutasExportables(empresaId)) {
      const claveArchivo = `archivos/${carpeta}/${nombre}`;
      const documento = await open(ruta, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      try {
        if (!(await documento.stat()).isFile()) throw new Error('ARCHIVO_EMPRESA_INVALIDO');
        archivos[claveArchivo] = { ...await agregarEntrada(claveArchivo, documento.createReadStream()), lineas: 1 };
      } finally {
        await documento.close();
      }
    }
    const manifiesto = crearManifiesto(archivos);
    await agregarEntrada('manifest.json', [Buffer.from(JSON.stringify(manifiesto, null, 2))]);
    zip.finalize();
    await escritura;
    const tag = cifrado.getAuthTag();
    await escribirBloque(archivo, tag, iv.length);
    await archivo.sync();
    const tamanoBytes = (await archivo.stat()).size;
    await archivo.close();

    const hash = createHash('sha256');
    for await (const bloque of createReadStream(destino)) hash.update(bloque);
    return { manifiesto, tamanoBytes, hashSha256: hash.digest('hex') };
  } catch (error) {
    zip.destroy();
    await escritura?.catch(() => {});
    await archivo.close().catch(() => {});
    await unlink(destino);
    throw error;
  }
}
