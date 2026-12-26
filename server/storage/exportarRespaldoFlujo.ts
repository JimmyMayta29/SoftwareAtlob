import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { open, unlink, type FileHandle } from 'node:fs/promises';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { escapeLiteral, type PoolClient } from 'pg';
import { crc32, deflateRawSync } from 'node:zlib';
import type ZipStream from 'zip-stream';
import type { ManifestBackup } from '../services/backupEmpresaService';
import { archivosEmpresaService } from './archivosEmpresa';
import { REGISTRO_DATOS_EMPRESA, type RegistroTablaEmpresa } from './registroDatosEmpresa';

const TAMANO_LOTE = 100;
const MAX_TABLAS_EN_MEMORIA = 3 * 1024 * 1024;
const TABLAS = REGISTRO_DATOS_EMPRESA.filter(reg => reg.exportar && reg.ambito !== 'control');
type Conexion = Pick<PoolClient, 'query'>;
type TransformarFila = (tabla: string, fila: Record<string, unknown>) => Record<string, unknown>;

// ZIP32 limitado a las entradas del registro interno y al manifiesto.
// No hay adjuntos, directorios, campos extra, comentarios ni descriptores.
// Los tamaños y el CRC se conocen antes de escribir cada cabecera (PKWARE 4.3).
function empaquetarTablas(entradas: { nombre: string; datos: Buffer }[]) {
  if (entradas.length >= 0xffff) throw new Error('RESPALDO_DEMASIADAS_ENTRADAS');
  const locales: Buffer[] = [];
  const directorio: Buffer[] = [];
  const ahora = new Date();
  const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
  const fecha = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
  let posicion = 0;
  let tamanoDirectorio = 0;
  for (const { nombre, datos } of entradas) {
    const ruta = Buffer.from(nombre);
    if (ruta.length > 0xffff) throw new Error('RESPALDO_NOMBRE_INVALIDO');
    const comprimido = datos.length >= 256 ? deflateRawSync(datos, { level: 1 }) : datos;
    const contenido = comprimido.length < datos.length ? comprimido : datos;
    const local = Buffer.alloc(30 + ruta.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8
    local.writeUInt16LE(contenido === datos ? 0 : 8, 8); // STORE o DEFLATE
    local.writeUInt16LE(hora, 10);
    local.writeUInt16LE(fecha, 12);
    local.writeUInt32LE(crc32(datos), 14);
    local.writeUInt32LE(contenido.length, 18);
    local.writeUInt32LE(datos.length, 22);
    local.writeUInt16LE(ruta.length, 26);
    ruta.copy(local, 30);
    locales.push(local, contenido);

    const central = Buffer.alloc(46 + ruta.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(posicion, 42);
    ruta.copy(central, 46);
    directorio.push(central);
    posicion += local.length + contenido.length;
    tamanoDirectorio += central.length;
  }
  const cierre = Buffer.alloc(22);
  cierre.writeUInt32LE(0x06054b50, 0);
  cierre.writeUInt16LE(entradas.length, 8);
  cierre.writeUInt16LE(entradas.length, 10);
  cierre.writeUInt32LE(tamanoDirectorio, 12);
  cierre.writeUInt32LE(posicion, 16);
  return Buffer.concat([...locales, ...directorio, cierre]);
}

async function escribirBloque(archivo: FileHandle, datos: Buffer, posicion: number) {
  let escritos = 0;
  while (escritos < datos.length) {
    const { bytesWritten } = await archivo.write(datos, escritos, datos.length - escritos, posicion + escritos);
    if (!bytesWritten) throw new Error('RESPALDO_ESCRITURA_INCOMPLETA');
    escritos += bytesWritten;
  }
}

function consultaTabla(reg: RegistroTablaEmpresa, parametro: string, columnas = 'fila.*') {
  let filtro = '';
  if (reg.ambito === 'empresa') {
    if (reg.columnaEmpresa === 'empresa_id') {
      filtro = ` WHERE fila.empresa_id = ${parametro}`;
    } else if (reg.empresaDesde) {
      const padre = reg.empresaDesde;
      filtro = ` JOIN "${padre.tabla}" padre ON padre.id = fila."${padre.columna}" WHERE padre.empresa_id = ${parametro}`;
    } else {
      throw new Error(`BACKUP_TABLA_SIN_EMPRESA: ${reg.tabla}`);
    }
  }
  const ordenar = reg.clavePrimaria.map(columna => `fila."${columna}"`).join(', ');
  return `SELECT ${columnas} FROM "${reg.tabla}" fila${filtro} ORDER BY ${ordenar}`;
}

// La instantánea REPEATABLE READ permite releer tablas grandes por cursor.
// El protocolo simple de pg devuelve un resultado por SELECT en un solo viaje.
const GRUPO = 6;
const MUESTRA = 17;
async function* leerTablas(client: Conexion, empresaId: string) {
  const literal = escapeLiteral(empresaId);
  for (let i = 0; i < TABLAS.length; i += GRUPO) {
    const grupo = TABLAS.slice(i, i + GRUPO);
    const sql = grupo.map(reg => `${consultaTabla(reg, literal)} LIMIT ${MUESTRA}`).join('; ');
    const resultado = await client.query(sql);
    const tablas = Array.isArray(resultado) ? resultado : [resultado];
    if (tablas.length !== grupo.length) throw new Error('RESPALDO_LECTURA_INCOMPLETA');
    for (const [j, reg] of grupo.entries()) {
      const filas: Record<string, unknown>[] = tablas[j].rows;
      yield { reg, filas: filas.length < MUESTRA ? filas : null };
    }
  }
}

async function* serializarTabla(client: Conexion, reg: RegistroTablaEmpresa, empresaId: string, contar: () => void, transformarFila?: TransformarFila) {
  // El plan y el catálogo solo contienen escalares. Si no se requiere
  // transformación, conservar la línea JSON generada por PostgreSQL.
  const cuentas = !transformarFila && (reg.tabla === 'plan_cuentas' || reg.tabla === 'pcge_base');
  const lote = cuentas ? 350 : TAMANO_LOTE;
  const consulta = consultaTabla(reg, '$1', cuentas ? 'row_to_json(fila)::text AS cuenta' : 'fila.*');
  await client.query(`DECLARE respaldo_cursor NO SCROLL CURSOR FOR ${consulta}`,
    reg.ambito === 'empresa' ? [empresaId] : []);
  let primera = true;
  try {
    for (;;) {
      const { rows } = await client.query(`FETCH FORWARD ${lote} FROM respaldo_cursor`);
      let bloque = "";
      for (const registro of rows) {
        contar();
        const linea = cuentas ? registro.cuenta : JSON.stringify(transformarFila ? transformarFila(reg.tabla, registro) : registro);
        if (typeof linea !== 'string' || (cuentas && /[\r\n]/.test(linea))) throw new Error('RESPALDO_FILA_INVALIDA');
        bloque += (primera ? '' : '\n') + linea;
        if (bloque.length >= 32768) {
          yield Buffer.from(bloque);
          bloque = "";
        }
        primera = false;
      }
      if (bloque) yield Buffer.from(bloque);
      if (rows.length < lote) break;
    }
  } catch (error) {
    await client.query('CLOSE respaldo_cursor').catch(() => {});
    throw error;
  }
  await client.query('CLOSE respaldo_cursor');
}

export async function exportarRespaldoFlujo({ client, empresa, empresaId, clave, destino, crearManifiesto, limiteBytes, transformarFila, tablaTransformada }: {
  client: Conexion;
  empresa: Record<string, unknown>;
  empresaId: string;
  clave: Buffer;
  destino: string;
  crearManifiesto(archivos: ManifestBackup['archivos']): ManifestBackup;
  limiteBytes: number;
  transformarFila?: TransformarFila;
  tablaTransformada?: string;
}): Promise<{ manifiesto: ManifestBackup; tamanoBytes: number; hashSha256: string }> {
  const iv = randomBytes(12);
  const cifrado = createCipheriv('aes-256-gcm', clave, iv);
  let zip: ZipStream | undefined;
  const archivo = await open(destino, 'wx', 0o600);
  let escritura: Promise<void> | undefined;
  try {
    await escribirBloque(archivo, iv, 0);
    let posicion = 28;
    const salida = new Writable({
      writev(bloques, callback) {
        const datos = Buffer.concat(bloques.map(b => b.chunk));
        const inicio = posicion;
        posicion += datos.length;
        void escribirBloque(archivo, datos, inicio).then(() => callback(), callback);
      },
      write(bloque: Buffer, _encoding, callback) {
        const inicio = posicion;
        posicion += bloque.length;
        void escribirBloque(archivo, bloque, inicio).then(() => callback(), callback);
      },
    });
    const pendientes: Array<{ nombre: string; datos: Buffer }> = [];
    async function enviar(nombre: string, fuente: Buffer | Readable) {
      await Promise.race([new Promise<void>((resolve, reject) => zip!.entry(fuente, {
        name: nombre, store: Buffer.isBuffer(fuente) && fuente.length < 256
      }, error => error ? reject(error) : resolve())), escritura!]);
    }

    async function iniciarFlujo() {
      if (zip) return;
      const { default: Zip } = await import('zip-stream');
      zip = new Zip({ zlib: { level: 2 } });
      escritura = pipeline(zip, cifrado, salida);
      for (const entrada of pendientes) await enviar(entrada.nombre, entrada.datos);
      pendientes.length = 0;
    }

    const archivos: ManifestBackup['archivos'] = {};
    let bytesSinComprimir = 0;

    async function agregarEntrada(nombre: string, datos: Buffer | AsyncIterable<Buffer>) {
      const hash = createHash('sha256');
      let bytes = 0;
      function contar(bloque: Buffer) {
        bytes += bloque.length;
        bytesSinComprimir += bloque.length;
        if (bytesSinComprimir > limiteBytes) throw new Error('BACKUP_DEMASIADO_GRANDE: El respaldo excede el tamaño máximo admitido.');
        hash.update(bloque);
      }
      // El primer adjunto o el límite acumulado activan la escritura por
      // bloques. Nunca se vuelve a consultar ni transformar una fila.
      if (nombre.startsWith('archivos/')) await iniciarFlujo();
      if (Buffer.isBuffer(datos)) {
        contar(datos);
        if (bytesSinComprimir > MAX_TABLAS_EN_MEMORIA) await iniciarFlujo();
        if (zip) await enviar(nombre, datos);
        else pendientes.push({ nombre, datos });
      } else {
        const bloques: Buffer[] = [];
        const iterador = datos[Symbol.asyncIterator]();
        try {
          while (!zip) {
            const r = await iterador.next();
            if (r.done) break;
            contar(r.value);
            bloques.push(r.value);
            if (bytesSinComprimir > MAX_TABLAS_EN_MEMORIA) await iniciarFlujo();
          }
          if (zip) {
            const fuente = Readable.from((async function* () {
              yield* bloques;
              for (;;) {
                const r = await iterador.next();
                if (r.done) break;
                contar(r.value);
                yield r.value;
              }
            })(), { objectMode: false });
            try { await enviar(nombre, fuente); }
            finally { fuente.destroy(); }
          } else {
            pendientes.push({ nombre, datos: Buffer.concat(bloques, bytes) });
          }
        } finally {
          await iterador.return?.();
        }
      }
      return { sha256: hash.digest('hex'), bytes };
    }

    archivos['empresa.json'] = { ...await agregarEntrada('empresa.json', Buffer.from(JSON.stringify(empresa, null, 2))), lineas: 1 };
    for await (const { reg, filas } of leerTablas(client, empresaId)) {
      let lineas = filas?.length ?? 0;
      const nombre = `${reg.ambito === 'compartido' ? 'catalogos/' : 'tablas/'}${reg.tabla}.ndjson`;
      const transformar = !tablaTransformada || tablaTransformada === reg.tabla ? transformarFila : undefined;
      const datos = filas
        ? Buffer.from(filas.map(fila => JSON.stringify(transformar ? transformar(reg.tabla, fila) : fila)).join('\n'))
        : serializarTabla(client, reg, empresaId, () => { lineas++; }, transformar);
      const contenido = await agregarEntrada(nombre, datos);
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
    await agregarEntrada('manifest.json', Buffer.from(JSON.stringify(manifiesto, null, 2)));
    if (zip) {
      zip.finalize();
      await escritura;
    } else {
      const paquete = empaquetarTablas(pendientes);
      pendientes.length = 0;
      await escribirBloque(archivo, cifrado.update(paquete), 28);
      await escribirBloque(archivo, cifrado.final(), 28 + paquete.length);
    }
    const tag = cifrado.getAuthTag();
    await escribirBloque(archivo, tag, iv.length);
    await archivo.sync();
    const tamanoBytes = (await archivo.stat()).size;
    await archivo.close();

    const hash = createHash('sha256');
    for await (const bloque of createReadStream(destino)) hash.update(bloque);
    return { manifiesto, tamanoBytes, hashSha256: hash.digest('hex') };
  } catch (error) {
    zip?.destroy();
    await escritura?.catch(() => {});
    await archivo.close().catch(() => {});
    await unlink(destino);
    throw error;
  }
}
