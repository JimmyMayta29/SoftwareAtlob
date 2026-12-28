import { createInflateRaw, crc32 } from 'node:zlib';
import { StringDecoder } from 'node:string_decoder';
import { Readable } from 'node:stream';

async function verificarEntradaPorBloques(entry:AdmZip.IZipEntry, info:ManifestBackup['archivos'][string], version?:number) {
  const {method,size,crc}=entry.header;
  if(![0,8].includes(method))throw Error('BACKUP_COMPRESION_INVALIDA');
  const comprimido=entry.getCompressedData();
  const entrada=Readable.from((function*(){
    for(let i=0;i<comprimido.length;i+=32768)yield comprimido.subarray(i,i+32768);
  })(),{objectMode:false});
  const flujo=method===8?entrada.pipe(createInflateRaw({chunkSize:65536})):entrada;
  const filas=entry.entryName.endsWith('.ndjson')&&!entry.entryName.startsWith('archivos/');
  const hash=crypto.createHash('sha256');
  const decoder=new StringDecoder('utf8');
  let bytes=0,control=0,lineas=0,resto='',blancos=false;
  function revisar(linea:string){
    if(!linea.trim()){if(lineas)blancos=true;return;}
    if(blancos)throw Error('BACKUP_FILA_INVALIDA');
    const valor=JSON.parse(linea);
    if(!valor||typeof valor!=='object'||Array.isArray(valor))throw Error('BACKUP_FILA_INVALIDA');
    lineas++;
  }
  try {
    for await(const bloque of flujo){
      bytes+=bloque.length;
      if(bytes>size)throw Error('BACKUP_TAMANO_INVALIDO');
      hash.update(bloque);
      control=crc32(bloque,control);
      if(filas){
        const texto=resto+decoder.write(bloque);
        let pos=0,fin=texto.indexOf('\n');
        while(fin>=0){
          revisar(texto.slice(pos,fin));
          pos=fin+1;
          fin=texto.indexOf('\n',pos);
        }
        resto=texto.slice(pos);
        if(resto.length>20*1024*1024)throw Error('BACKUP_FILA_EXCESIVA');
      }
    }
    if(filas)revisar(resto+decoder.end());
    if(bytes!==size||control!==(crc>>>0)||(version===2 && bytes!==info.bytes)||
      hash.digest('hex')!==info.sha256||(filas?lineas:1)!==info.lineas)throw Error('BACKUP_CONTENIDO_INVALIDO');
  } finally { entrada.destroy(); flujo.destroy(); }
}
import crypto from 'crypto';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { PoolClient } from 'pg';
import AdmZip from 'adm-zip';
import { db, establecerContextoEmpresa } from '../config/database';
import { env } from '../config/env';
import { empresaRepository, EmpresaModel } from '../repositories/empresaRepository';
import { ASIENTOS_MEMORIA, AsientoContableModel } from './asientoService';
import { COMPRAS_MEMORIA, CXP_MEMORIA, CompraModel, CuentaPorPagarModel } from './compraService';
import { VENTAS_MEMORIA, CXC_MEMORIA, VentaModel, CuentaPorCobrarModel } from './ventaService';
import { ANEXOS_MEMORIA, AnexoModel } from './anexoService';
import { CUENTAS_FINANCIERAS_MEMORIA, MOVIMIENTOS_TESORERIA_MEMORIA, CuentaFinancieraModel, MovimientoTesoreriaModel } from './tesoreriaService';
import {
  TRABAJADORES_MEMORIA,
  PLANILLAS_MEMORIA,
  GRATIFICACIONES_MEMORIA,
  CTS_MEMORIA,
  LIQUIDACIONES_BENEFICIOS_MEMORIA,
  TREGISTRO_MOVIMIENTOS_MEMORIA,
  TrabajadorModel,
  PlanillaResumenModel,
  GratificacionLineaModel,
  CtsLineaModel,
  LiquidacionBeneficiosModel,
  TRegistroMovimientoModel
} from './planillaService';
import { PERIODOS_MEMORIA, PeriodoModel } from './periodoService';
import { ARTICULOS_MEMORIA, ArticuloKardexModel } from './kardexService';
import { DECLARACIONES_PDT621_MEMORIA, LiquidacionIGVResultado } from './liquidacionIGVService';
import { DECLARACIONES_PRORRATA_MEMORIA, LiquidacionProrrataIgv } from './prorrataIgvService';
import { DECLARACIONES_RENTA_ANUAL_MEMORIA, CalculoDjAnualRenta } from './djRentaAnualService';
import { DAOT_EXCLUSIONES_MEMORIA, ExclusionDaotItem } from './daotService';
import { auditoriaChainService } from './auditoriaChainService';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { REGISTRO_ARCHIVOS_EMPRESA, REGISTRO_DATOS_EMPRESA } from '../storage/registroDatosEmpresa';
import { archivosEmpresaService } from '../storage/archivosEmpresa';
import { guardarRespaldoEmpresa, listarRespaldosEmpresa, obtenerRespaldoEmpresa } from '../storage/respaldosEmpresa';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { cryptoService } from './cryptoService';
import { TABLAS_RESPALDO, comprobarReferenciasRespaldo, type FilaRespaldo, type FilasRespaldo } from '../storage/filasRespaldoEmpresa';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MAX_BYTES_RESPALDO = 256 * 1024 * 1024;
const ESQUEMA_RESPALDO_ANTERIOR = '2.0.0-faseB2-completo';
const ESQUEMA_CON_TRABAJADORES = '2.0.0-faseB2-completo-v2';
const ESQUEMA_RESPALDO = '2.0.0-faseB2-completo-v3';
const CATALOGOS_RESPALDO = REGISTRO_DATOS_EMPRESA.filter(reg => reg.ambito === 'compartido' && reg.exportar);
const EXCLUSIONES_RESPALDO = ['Credenciales y tokens SUNAT', 'Usuarios, roles y membresías del estudio', 'Respaldos y temporales'];
const DATOS_BANCARIOS_NOMINA = ['cuenta_banco_sueldo_cifrada', 'cci_sueldo_cifrado'] as const;
const rutaTabla = (tabla: string, formatoVersion?: number) => `${formatoVersion === 2 ? 'tablas/' : ''}${tabla}.ndjson`;

export type OrigenBackup = 'MANUAL' | 'AUTO_ENTRADA' | 'PREVIO_CIERRE' | 'PREVIO_IMPORTACION' | 'PREVIO_RESET_DEMO' | 'PREVIO_RESTAURACION' | 'PROGRAMADO';

export interface AlcanceBackup {
  modo: 'PARCIAL_MEMORIA' | 'COMPLETO';
  incluye: string[];
  no_incluye: string[];
}

export const ADVERTENCIA_BACKUP_PARCIAL =
  'Respaldo lógico PARCIAL: solo exporta las colecciones cargadas actualmente en memoria (*_MEMORIA) y la auditoría de la empresa. NO reemplaza el respaldo físico de PostgreSQL (pg_dump) ni incluye archivos físicos, credenciales SUNAT ni usuarios/roles del estudio.';

export const NO_INCLUYE_BACKUP_PARCIAL: readonly string[] = [
  'Datos persistidos directamente en tablas PostgreSQL que no estén cargados en los arreglos *_MEMORIA',
  'Archivos físicos por empresa en disco (adjuntos, xml, cdr, pdf, txt)',
  'Credenciales SUNAT (credenciales_sunat, sunat_conexiones, sunat_tokens)',
  'Usuarios, roles, membresías y licencias del estudio (ámbito control)'
];

export function sanitizarSegmentoNombreArchivo(valor: string): string {
  const limpio = valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return limpio || 'EMPRESA';
}

export function generarNombreArchivoDescargaBackup(params: {
  ruc: string;
  razonSocial?: string;
  fecha?: Date;
  alcance?: AlcanceBackup;
  nombreArchivoFallback: string;
}): string {
  const esParcial = params.alcance?.modo !== 'COMPLETO';
  if (!esParcial) {
    return params.nombreArchivoFallback;
  }
  const fecha = params.fecha || new Date();
  const fechaTag = fecha.toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
  const empresaTag = params.razonSocial
    ? `${sanitizarSegmentoNombreArchivo(params.ruc)}_${sanitizarSegmentoNombreArchivo(params.razonSocial)}`
    : sanitizarSegmentoNombreArchivo(params.ruc);
  return `ATLOB_respaldo_PARCIAL_${empresaTag}_${fechaTag}.zip`;
}

export interface ManifestBackup {
  ruc: string;
  razonSocial: string;
  ejercicio: number;
  esquemaVersion: string;
  fechaUtc: string;
  formatoVersion?: number;
  aplicacionVersion?: string;
  rangoPeriodos?: { desde: string | null; hasta: string | null };
  usuarioId: string;
  origen: OrigenBackup;
  alcance?: AlcanceBackup;
  advertencia?: string;
  archivos: Record<string, { lineas: number; sha256: string; bytes?: number }>;
}

export interface MetadatosBackupItem {
  id: string;
  empresaId: string;
  ruc: string;
  ejercicio: number;
  nombreArchivo: string;
  nombreArchivoDescarga?: string;
  esParcial?: boolean;
  alcance?: AlcanceBackup;
  advertencia?: string;
  tamanoBytes: number;
  hashSha256: string;
  usuarioId: string;
  origen: OrigenBackup;
  fechaCreacion: string;
  periodoProgramado?: string;
  archivoZipBuffer?: Buffer;
}

export interface EstadoMarcaAguaEmpresa {
  ultimaModificacion: number;
  ultimoRespaldo: number;
  ultimoBackupId?: string;
}

const MARCAS_AGUA_EMPRESA = new Map<string, EstadoMarcaAguaEmpresa>();

export const backupEmpresaService = {
  async recuperarRestauracionesPendientes(omitir = new Set<string>()) {
    if (!db.isPostgresConnected()) return;
    for (const { empresaId, id } of archivosEmpresaService.restauracionesPendientes()) {
      if (omitir.has(empresaId)) continue;
      const client = await db.getClient(empresaId);
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [empresaId]);
        await establecerContextoEmpresa(client, empresaId);
        const { rowCount } = await client.query(`SELECT 1 FROM auditoria
          WHERE empresa_id = $1 AND tabla_afectada = 'restauracion_backup' AND registro_id = $2 AND accion = 'UPDATE'`, [empresaId, id]);
        archivosEmpresaService.finalizarRestauracion(empresaId, id, Boolean(rowCount));
        await client.query('COMMIT');
      } finally {
        client.release(true);
      }
    }
  },
  /**
   * Registra una modificación en los datos de la empresa para la marca de agua
   */
  notificarCambioEmpresa(empresaId: string) {
    const estado = MARCAS_AGUA_EMPRESA.get(empresaId) || { ultimaModificacion: 0, ultimoRespaldo: 0 };
    estado.ultimaModificacion = Date.now();
    MARCAS_AGUA_EMPRESA.set(empresaId, estado);
  },

  /**
   * Evalúa si corresponde ejecutar un respaldo en segundo plano al ingresar a la empresa (debounce 60 min)
   */
  async verificarYDispararAutoBackup(empresaId: string, userId: string): Promise<boolean> {
    const estado = MARCAS_AGUA_EMPRESA.get(empresaId);
    const ahora = Date.now();
    const intervaloMinutos = 60;
    const tiempoMinimo = intervaloMinutos * 60 * 1000;

    if (!estado || (ahora - estado.ultimoRespaldo >= tiempoMinimo && estado.ultimaModificacion > estado.ultimoRespaldo)) {
      try {
        await this.generarBackupZip(empresaId, 'AUTO_ENTRADA', userId);
        return true;
      } catch (err) {
        console.warn(`[AutoBackup] Advertencia generando backup automático para empresa ${empresaId}:`, sanitizarMensaje(err));
        return false;
      }
    }
    return false;
  },

  /**
   * Genera clave criptográfica simétrica AES-256 de 32 bytes derivada con PBKDF2
   */
  derivarClave(passphrase = env.BACKUP_ENCRYPTION_KEY, salt = 'atlob_estudio_salt_2026'): Buffer {
    return crypto.pbkdf2Sync(passphrase, salt, 10000, 32, 'sha256');
  },

  /**
   * Cifra un buffer con AES-256-GCM (retorna IV de 12 bytes + AuthTag de 16 bytes + Ciphertext)
   */
  cifrarBufferAesGcm(data: Buffer, key: Buffer): Buffer {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, encrypted]);
  },

  /**
   * Descifra un buffer AES-256-GCM verificando autenticidad e integridad
   */
  descifrarBufferAesGcm(packedData: Buffer, key: Buffer): Buffer {
    if (packedData.length < 28) {
      throw new Error('BACKUP_CORRUPTO: Longitud de archivo cifrado insuficiente.');
    }
    const iv = packedData.subarray(0, 12);
    const tag = packedData.subarray(12, 28);
    const ciphertext = packedData.subarray(28);

    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const plano=decipher.update(ciphertext);
      const final=decipher.final();
      return final.length ? Buffer.concat([plano,final]) : plano;
    } catch {
      throw new Error('BACKUP_CORRUPTO: Autenticación GCM fallida o paquete alterado.');
    }
  },

  /**
   * Genera el archivo ZIP por empresa, cifra con AES-256-GCM y almacena con rotación
   */
  async generarBackupZip(
    empresaId: string, origen: OrigenBackup = 'MANUAL', userId: string = 'usr-admin-01',
    passwordCifrado?: string,
    opciones: { incluirBuffer?: boolean; conexionExclusiva?: PoolClient; empresaActual?: EmpresaModel; periodoProgramado?: string } = {}
  ): Promise<MetadatosBackupItem> {
    const { conTurno } = await import('./turnosEstudio');
    const ejecutar = () => this.crearRespaldoEnTurno(empresaId, origen, userId, passwordCifrado, opciones);
    // Una restauracion ya posee el bloqueo exclusivo. Nunca esperar en la cola con ese bloqueo.
    return opciones.conexionExclusiva ? ejecutar() : conTurno('respaldo', ejecutar, { porFlujo: opciones.incluirBuffer === false });
  },

  async crearRespaldoEnTurno(
    empresaId: string,
    origen: OrigenBackup = 'MANUAL',
    userId: string = 'usr-admin-01',
    passwordCifrado?: string,
    opciones: { incluirBuffer?: boolean; conexionExclusiva?: PoolClient; empresaActual?: EmpresaModel; periodoProgramado?: string } = {}
  ): Promise<MetadatosBackupItem> {
    const empresa = opciones.empresaActual ?? await empresaRepository.obtenerPorId(empresaId);
    if (!empresa) {
      throw new Error(`EMPRESA_NO_ENCONTRADA: No existe la empresa con ID ${empresaId}`);
    }

    const ruc = empresa.ruc;
    const ejercicio = 2026;
    const now = new Date();
    const timestampStr = now.toISOString().replace(/[-:T]/g, '').slice(0, 15);
    const nombreArchivo = `${ruc}_${ejercicio}_${timestampStr}.zip`;

    const esCompleto = db.isPostgresConnected();
    const clave = this.derivarClave(passwordCifrado || undefined);
    let zipCifradoBuffer: Buffer | undefined;
    let temporal: string | undefined;
    let alcance: AlcanceBackup;
    let hashFinalSha256: string;
    let tamanoBytes: number;

    if (esCompleto) {
      const client = opciones.conexionExclusiva ?? await db.getClient(empresaId);
      try {
        const { exportarRespaldoFlujo } = await import('../storage/exportarRespaldoFlujo');
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const { rows: [bloqueo] } = await client.query<{ disponible: boolean }>(
          'SELECT pg_try_advisory_xact_lock_shared(hashtextextended($1, 0)) AS disponible', [empresaId]);
        if (!bloqueo.disponible || archivosEmpresaService.restauracionesPendientes().some(r => r.empresaId === empresaId)) {
          throw new Error('RESTAURACION_PENDIENTE_RECUPERACION');
        }
        await establecerContextoEmpresa(client, empresaId);
        const { rows: [identidad] } = await client.query('SELECT * FROM empresas WHERE id = $1', [empresaId]);
        if (!identidad || identidad.ruc !== ruc) throw new Error('BACKUP_EMPRESA_NO_DISPONIBLE');
        const { rows: [rangoPeriodos] } = await client.query<{ desde: string | null; hasta: string | null }>(
          'SELECT min(codigo_periodo) AS desde, max(codigo_periodo) AS hasta FROM periodos WHERE empresa_id = $1', [empresaId]);
        archivosEmpresaService.asegurarCarpetas(empresaId);
        temporal = join(archivosEmpresaService.obtenerRutaCarpeta(empresaId, 'temporales'), `respaldo-${crypto.randomUUID()}.tmp`);
        const resultado = await exportarRespaldoFlujo({ client, empresa: identidad, empresaId, clave, destino: temporal,
          limiteBytes: MAX_BYTES_RESPALDO,
          tablaTransformada: 'trabajadores',
          transformarFila: (_tabla, fila) => {
            for (const columna of DATOS_BANCARIOS_NOMINA) {
              const valor = fila[columna];
              if (typeof valor !== 'string' || !valor) continue;
              const enClaro = cryptoService.descifrar(valor);
              fila[columna] = `p1:${this.cifrarBufferAesGcm(Buffer.from(enClaro), clave).toString('base64')}`;
            }
            return fila;
          },
          crearManifiesto: archivos => ({ ruc, razonSocial: empresa.razonSocial, ejercicio, esquemaVersion: ESQUEMA_RESPALDO,
            aplicacionVersion: process.env.npm_package_version || '2.0.0', formatoVersion: 2, rangoPeriodos,
            fechaUtc: now.toISOString(), usuarioId: userId, origen, archivos,
            alcance: { modo: 'COMPLETO', incluye: Object.keys(archivos), no_incluye: EXCLUSIONES_RESPALDO } }) });
        await client.query('COMMIT');
        alcance = resultado.manifiesto.alcance!;
        hashFinalSha256 = resultado.hashSha256;
        tamanoBytes = resultado.tamanoBytes;
        if (opciones.incluirBuffer !== false) zipCifradoBuffer = readFileSync(temporal);
      } catch (error) {
        if (temporal) rmSync(temporal, { force: true });
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        if (!opciones.conexionExclusiva) client.release();
      }
    } else {
      if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_NO_DISPONIBLE');
      // Fallback en memoria
      const tablasExportadas = {
        'empresa.json': [{
          id: empresa.id,
          ruc: empresa.ruc,
          razonSocial: empresa.razonSocial,
          nombreComercial: empresa.nombreComercial,
          regimenTributario: empresa.regimenTributario,
          domicilioFiscal: empresa.domicilioFiscal,
          monedaPrincipal: empresa.monedaPrincipal,
          createdAt: empresa.createdAt
        }],
        'periodos.ndjson': PERIODOS_MEMORIA.filter(p => p.empresaId === empresaId),
        'asientos.ndjson': ASIENTOS_MEMORIA.filter(a => a.empresaId === empresaId),
        'compras.ndjson': COMPRAS_MEMORIA.filter(c => c.empresaId === empresaId),
        'cxp.ndjson': CXP_MEMORIA.filter(c => c.empresaId === empresaId),
        'ventas.ndjson': VENTAS_MEMORIA.filter(v => v.empresaId === empresaId),
        'cxc.ndjson': CXC_MEMORIA.filter(c => c.empresaId === empresaId),
        'anexos.ndjson': ANEXOS_MEMORIA.filter(a => a.empresaId === empresaId),
        'cuentas_financieras.ndjson': CUENTAS_FINANCIERAS_MEMORIA.filter(c => c.empresaId === empresaId),
        'movimientos_tesoreria.ndjson': MOVIMIENTOS_TESORERIA_MEMORIA.filter(m => m.empresaId === empresaId),
        'trabajadores.ndjson': TRABAJADORES_MEMORIA.filter(t => t.empresaId === empresaId),
        'planillas.ndjson': PLANILLAS_MEMORIA.filter(p => p.empresaId === empresaId),
        'planilla_gratificaciones.ndjson': GRATIFICACIONES_MEMORIA.filter(g => g.empresaId === empresaId),
        'planilla_cts.ndjson': CTS_MEMORIA.filter(c => c.empresaId === empresaId),
        'liquidaciones_beneficios.ndjson': LIQUIDACIONES_BENEFICIOS_MEMORIA.filter(l => l.empresaId === empresaId),
        'tregistro_movimientos.ndjson': TREGISTRO_MOVIMIENTOS_MEMORIA.filter(m => m.empresaId === empresaId),
        'articulos_kardex.ndjson': ARTICULOS_MEMORIA.filter(a => a.empresaId === empresaId),
        'declaraciones_pdt621.ndjson': DECLARACIONES_PDT621_MEMORIA.filter(d => d.empresaId === empresaId),
        'declaraciones_prorrata_igv.ndjson': DECLARACIONES_PRORRATA_MEMORIA.filter(d => d.empresaId === empresaId),
        'declaraciones_renta_anual.ndjson': DECLARACIONES_RENTA_ANUAL_MEMORIA.filter(d => d.empresaId === empresaId),
        'daot_exclusiones.ndjson': DAOT_EXCLUSIONES_MEMORIA.filter(d => d.empresaId === empresaId),
        'auditoria.ndjson': await auditoriaChainService.exportarPorEmpresa(empresaId)
      };
      const zipInterno = new AdmZip();
      const archivos: ManifestBackup['archivos'] = {};
      for (const [nombre, filas] of Object.entries(tablasExportadas)) {
        const texto = nombre === 'empresa.json' ? JSON.stringify(filas[0], null, 2) : filas.map(fila => JSON.stringify(fila)).join('\n');
        const buffer = Buffer.from(texto);
        archivos[nombre] = { lineas: filas.length, sha256: crypto.createHash('sha256').update(buffer).digest('hex') };
        zipInterno.addFile(nombre, buffer);
      }
      alcance = { modo: 'PARCIAL_MEMORIA', incluye: Object.keys(archivos), no_incluye: [...NO_INCLUYE_BACKUP_PARCIAL] };
      const manifest: ManifestBackup = { ruc, razonSocial: empresa.razonSocial, ejercicio, esquemaVersion: '2.0.0-fase13',
        fechaUtc: now.toISOString(), usuarioId: userId, origen, alcance, advertencia: ADVERTENCIA_BACKUP_PARCIAL, archivos };
      zipInterno.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));
      if (zipInterno.getEntries().reduce((total, entry) => total + entry.header.size, 0) > MAX_BYTES_RESPALDO) {
        throw new Error('BACKUP_DEMASIADO_GRANDE: El respaldo excede el tamaño máximo admitido.');
      }
      zipCifradoBuffer = this.cifrarBufferAesGcm(zipInterno.toBuffer(), clave);
      hashFinalSha256 = crypto.createHash('sha256').update(zipCifradoBuffer).digest('hex');
      tamanoBytes = zipCifradoBuffer.length;
    }

    const backupId = `bkp-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const nombreArchivoDescarga = generarNombreArchivoDescargaBackup({
      ruc,
      razonSocial: empresa.razonSocial,
      fecha: now,
      alcance,
      nombreArchivoFallback: nombreArchivo
    });

    const metadataItem: Omit<MetadatosBackupItem, 'archivoZipBuffer'> = {
      id: backupId,
      empresaId,
      ruc,
      ejercicio,
      nombreArchivo,
      nombreArchivoDescarga,
      esParcial: !esCompleto,
      alcance,
      advertencia: esCompleto ? undefined : ADVERTENCIA_BACKUP_PARCIAL,
      tamanoBytes,
      hashSha256: hashFinalSha256,
      usuarioId: userId,
      origen,
      fechaCreacion: now.toISOString(),
      periodoProgramado: opciones.periodoProgramado
    };

    try {
      guardarRespaldoEmpresa(metadataItem, temporal ?? zipCifradoBuffer!);
    } finally {
      if (temporal) rmSync(temporal, { force: true });
    }

    const marca = MARCAS_AGUA_EMPRESA.get(empresaId) || { ultimaModificacion: Date.now(), ultimoRespaldo: 0 };
    marca.ultimoRespaldo = Date.now();
    marca.ultimoBackupId = backupId;
    MARCAS_AGUA_EMPRESA.set(empresaId, marca);

    try {
      const evento = {
        empresaId,
        usuarioId: userId,
        tablaAfectada: 'backups_empresa',
        registroId: backupId,
        accion: 'INSERT',
        datosNuevos: { nombreArchivo, origen, tamanoBytes, hashSha256: hashFinalSha256 }
      };
      const client = opciones.conexionExclusiva;
      if (client) {
        await client.query('BEGIN');
        try {
          await establecerContextoEmpresa(client, empresaId, userId);
          await auditoriaRepository.registrar(evento, client);
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      } else {
        await auditoriaRepository.registrar(evento);
      }
    } catch {
      // Ignorar si auditoría falla
    }

    return { ...metadataItem, archivoZipBuffer: zipCifradoBuffer };
  },

  /**
   * Verifica la integridad de un archivo de backup (descifra, valida tags GCM y hashes SHA-256)
   */
  async verificarPorBloques(buffer:Buffer,password?:string) {
    try {
      const clave=this.derivarClave(password || undefined);
      const pasos=revisarPaquete(this.descifrarBufferAesGcm(buffer,clave),true);
      let paso=pasos.next();
      while(!paso.done){await paso.value;paso=pasos.next();}
      const manifest=paso.value;
      return {valida:true,manifest,detalle:`Integridad verificada con éxito. ${Object.keys(manifest.archivos).length} archivos verificados con SHA-256.`};
    }catch{
      return {valida:false,manifest:{},detalle:'No se pudo verificar la integridad. Revise el archivo y su clave.'};
    }
  },

  verificarIntegridadBackup(
    backupBuffer: Buffer,
    passwordCifrado?: string
  ): { valida: boolean; manifest: ManifestBackup; detalle: string } {
    try {
      const clave = this.derivarClave(passwordCifrado || undefined);
      const zipPlano = this.descifrarBufferAesGcm(backupBuffer, clave);
      const manifest = revisarPaquete(zipPlano,false).next().value as ManifestBackup;
      return {
        valida: true,
        manifest,
        detalle: `Integridad verificada con éxito. ${Object.keys(manifest.archivos).length} archivos verificados con SHA-256.`
      };
    } catch (err: any) {
      return {
        valida: false,
        manifest: {} as any,
        detalle: sanitizarMensaje(err, 'Error validando integridad del backup.')
      };
    }
  },

  /**
   * Restaura los datos de una empresa a partir de un archivo ZIP de backup verificado
   * Reemplaza en transacción atómica solo los datos de esa empresa sin afectar a terceros.
   */
  recifrarNomina(filas: FilasRespaldo, clave: Buffer) {
    for (const fila of filas.get('trabajadores') ?? []) {
      for (const columna of DATOS_BANCARIOS_NOMINA) {
        const valor = fila[columna];
        if (typeof valor !== 'string' || !valor) continue;
        try {
          if (valor.startsWith('p1:')) {
            fila[columna] = cryptoService.cifrar(this.descifrarBufferAesGcm(Buffer.from(valor.slice(3), 'base64'), clave).toString('utf8'));
          } else {
            cryptoService.descifrar(valor);
          }
        } catch {
          throw new Error('BACKUP_DATO_LABORAL_NO_PORTABLE: La cuenta de nómina requiere la clave del respaldo original.');
        }
      }
    }
  },

  leerRespaldoPersistente(archivo: Buffer, passwordCifrado?: string) {
    const verificacion = this.verificarIntegridadBackup(archivo, passwordCifrado);
    if (!verificacion.valida) throw new Error(`BACKUP_RECHAZADO: ${verificacion.detalle}`);
    if (verificacion.manifest.alcance?.modo !== 'COMPLETO') throw new Error('BACKUP_INCOMPLETO');
    const clave = this.derivarClave(passwordCifrado);
    const zip = new AdmZip(this.descifrarBufferAesGcm(archivo, clave));
    const empresa: FilaRespaldo = JSON.parse(zip.readAsText('empresa.json'));
    const leerFilas = (ruta: string): FilaRespaldo[] => {
      if (!zip.getEntry(ruta)) return [];
      const texto = zip.readAsText(ruta).trim();
      return texto ? texto.split('\n').map(linea => JSON.parse(linea)) : [];
    };
    const filas: FilasRespaldo = new Map(TABLAS_RESPALDO.map(({ tabla }) => [tabla, leerFilas(rutaTabla(tabla, verificacion.manifest.formatoVersion))]));
    const catalogos = verificacion.manifest.formatoVersion === 2 ? new Map(CATALOGOS_RESPALDO.map(({ tabla }) =>
      [tabla, leerFilas(`catalogos/${tabla}.ndjson`)])) : undefined;
    comprobarReferenciasRespaldo(filas, empresa.id);
    this.recifrarNomina(filas, clave);
    const archivos = zip.getEntries().filter(entrada => entrada.entryName.startsWith('archivos/')).map(entrada => {
      const [, carpeta, nombre] = entrada.entryName.split('/');
      return { carpeta, nombre, buffer: entrada.getData() };
    });
    return { empresa, filas, archivos, catalogos, manifest: verificacion.manifest };
  },

  async restaurarBackup(
    empresaIdDestino: string,
    backupBuffer: Buffer,
    confirmacionRuc: string,
    userId: string = 'usr-admin-01',
    passwordCifrado?: string,
    passwordRespaldoPrevio?: string
  ): Promise<{ exito: boolean; registrosRestaurados: number; mensaje: string }> {
    const empresa = await empresaRepository.obtenerPorId(empresaIdDestino);
    if (!empresa) {
      throw new Error(`EMPRESA_DESTINO_NO_EXISTE: No se encontró la empresa con ID ${empresaIdDestino}`);
    }

    if (confirmacionRuc.trim() !== empresa.ruc.trim()) {
      throw new Error(`CONFIRMACION_RUC_FALLIDA: El RUC de confirmación (${confirmacionRuc}) no coincide con el RUC de la empresa destino (${empresa.ruc}). Operación abortada.`);
    }

    const verificacion = this.verificarIntegridadBackup(backupBuffer, passwordCifrado);
    if (!verificacion.valida) {
      throw new Error(`BACKUP_RECHAZADO: ${verificacion.detalle}`);
    }
    if (verificacion.manifest.ruc !== empresa.ruc) throw new Error('RESPALDO_EMPRESA_DISTINTA: El RUC del archivo debe coincidir con el destino.');

    const clave = this.derivarClave(passwordCifrado || undefined);
    const zipPlano = this.descifrarBufferAesGcm(backupBuffer, clave);
    const zip = new AdmZip(zipPlano);

    let totalRestaurados = 0;

    // Helper para leer NDJSON
    const leerNdjson = <T>(entryName: string): T[] => {
      const entry = zip.getEntry(entryName);
      if (!entry) return [];
      const text = entry.getData().toString('utf8').trim();
      if (!text) return [];
      return text.split('\n').filter(Boolean).map(l => JSON.parse(l));
    };

    if (db.isPostgresConnected()) {
      if (verificacion.manifest.alcance?.modo !== 'COMPLETO') throw new Error('BACKUP_INCOMPLETO: Se requiere un respaldo persistente completo.');
      const origen = JSON.parse(zip.getEntry('empresa.json')!.getData().toString('utf8'));
      if (origen.id !== empresaIdDestino) throw new Error('RESPALDO_EMPRESA_DISTINTA: Esta operación restaura la misma empresa.');
      const filasPorTabla = new Map(TABLAS_RESPALDO.map(reg => [reg.tabla,
        leerNdjson<Record<string, any>>(rutaTabla(reg.tabla, verificacion.manifest.formatoVersion))]));
      comprobarReferenciasRespaldo(filasPorTabla, origen.id);
      this.recifrarNomina(filasPorTabla, clave);
      const clavePrevia = passwordRespaldoPrevio || passwordCifrado ||
        await (await import('./respaldoProgramadoService')).claveRespaldoProgramado(empresaIdDestino);
      if (!clavePrevia?.trim()) throw new Error('RESPALDO_PREVIO_REQUIERE_CLAVE: Indique una contraseña para el respaldo previo.');
      const client = await db.getClient(empresaIdDestino);
      const idRestauracion = crypto.randomUUID();
      let confirmacionIniciada = false;

      try {
        await client.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [empresaIdDestino]);
        if (archivosEmpresaService.restauracionesPendientes().some(restauracion => restauracion.empresaId === empresaIdDestino)) {
          throw new Error('RESTAURACION_PENDIENTE_RECUPERACION');
        }
        const respaldoPrevio = await this.generarBackupZip(empresaIdDestino, 'PREVIO_RESTAURACION', userId, clavePrevia,
          { conexionExclusiva: client, empresaActual: empresa });
        if (!respaldoPrevio.archivoZipBuffer || !this.verificarIntegridadBackup(respaldoPrevio.archivoZipBuffer, clavePrevia).valida) {
          throw new Error('RESPALDO_PREVIO_INVALIDO');
        }
        await client.query('BEGIN');
        await establecerContextoEmpresa(client, empresaIdDestino, userId);
        await client.query("SELECT set_config('app.restaurando_backup', 'true', true)");

        // A. Limpieza de datos en orden REVERSO
        const enOrdenReverso = [...TABLAS_RESPALDO].reverse();

        for (const reg of enOrdenReverso) {
          if (reg.tabla === 'auditoria_log') continue; // Append-only inmutable
          if (reg.columnaEmpresa === 'empresa_id') {
              await client.query(`DELETE FROM "${reg.tabla}" WHERE empresa_id = $1`, [empresaIdDestino]);
            } else if (reg.empresaDesde) {
              await client.query(`
                DELETE FROM "${reg.tabla}" WHERE id IN (
                  SELECT c.id FROM "${reg.tabla}" c
                  JOIN "${reg.empresaDesde.tabla}" p ON c."${reg.empresaDesde.columna}" = p.id
                  WHERE p.empresa_id = $1
                )
              `, [empresaIdDestino]);
          }
        }

        // B. Inserción de filas restauradas en orden DIRECTO con resolución declarativa de referencias
        const { rows: rowsUsuarios } = await client.query<{ id: string }>('SELECT id FROM usuarios_estudio');
        const usuariosExistentes = new Set(rowsUsuarios.map(r => String(r.id)));
        const fallbackUsuarioId =
          UUID_REGEX.test(userId) && usuariosExistentes.has(userId)
            ? userId
            : rowsUsuarios[0]?.id
              ? String(rowsUsuarios[0].id)
              : null;

        const { rows: columnas } = await client.query<{ table_name: string; column_name: string; is_nullable: string; is_generated: string; data_type:string }>(
          "SELECT table_name, column_name, is_nullable, is_generated, data_type FROM information_schema.columns WHERE table_schema = 'public'"
        );
        const columnasReales = new Map(columnas.map(r => [`${r.table_name}.${r.column_name}`, r]));

        for (const reg of TABLAS_RESPALDO) {
          const rows = filasPorTabla.get(reg.tabla)!;
          if (rows.length === 0) continue;

          const pendientes: Array<{ id: string; columna: string; valor: unknown }> = [];
          let encabezado = '';
          let valores: unknown[] = [];
          let grupos: string[] = [];
          const insertar = async () => {
            if (!grupos.length) return;
            try {
              const resultado = await client.query(encabezado + grupos.join(', '), valores);
              if (resultado.rowCount !== grupos.length) throw new Error('BACKUP_FILA_OMITIDA');
              totalRestaurados += grupos.length;
            } catch (error) {
              throw new Error(`BACKUP_RESTAURACION_FALLIDA: ${reg.tabla}.`, { cause: error });
            }
            grupos = [];
            valores = [];
          };
          for (const row of rows) {
            for (const ref of reg.referencias) {
              if (ref.remapeo === 'identificador' && ref.tabla === reg.tabla && row[ref.columna] != null) {
                pendientes.push({ id: row.id, columna: ref.columna, valor: row[ref.columna] });
                row[ref.columna] = null;
              } else if (ref.remapeo === 'empresa_destino') {
                row[ref.columna] = empresaIdDestino;
              } else if (ref.remapeo === 'control_destino' && ref.tabla === 'tenants') {
                row[ref.columna] = empresa.tenantId;
              } else if (ref.remapeo === 'evidencia_origen' && ref.tabla === 'usuarios_estudio') {
                const actorOrigen = row[ref.columna];
                if (actorOrigen !== null && actorOrigen !== undefined && !usuariosExistentes.has(String(actorOrigen))) {
                  row[ref.columna] = columnasReales.get(`${reg.tabla}.${ref.columna}`)?.is_nullable === 'NO' ? fallbackUsuarioId : null;
                }
              }
            }
            const cols = Object.keys(row).filter(col => {
              const definicion = columnasReales.get(`${reg.tabla}.${col}`);
              if (!definicion) throw new Error(`BACKUP_COLUMNA_INVALIDA: ${reg.tabla}`);
              return definicion.is_generated === 'NEVER';
            });
            if (!cols.length) throw new Error(`BACKUP_FILA_INVALIDA: ${reg.tabla}`);
            if (reg.tabla === 'auditoria_log') {
              const existente = await client.query('SELECT 1 FROM auditoria_log WHERE id=$1 AND empresa_id=$2 AND hash_actual=$3', [row.id, empresaIdDestino, row.hash_actual]);
              if (existente.rowCount) continue;
            }

            const values = cols.map(c => {
              const v = row[c];
              if(Array.isArray(v)&&columnasReales.get(`${reg.tabla}.${c}`)?.data_type==='ARRAY')return v;
              if (v !== null && typeof v === 'object' && !(v instanceof Date)) {
                return JSON.stringify(v);
              }
              return v;
            });

            const prefijo = `INSERT INTO "${reg.tabla}" (${cols.map(c => `"${c.replaceAll('"', '""')}"`).join(', ')}) VALUES `;
            if (prefijo !== encabezado || valores.length + cols.length > 30000) await insertar();
            encabezado = prefijo;
            grupos.push('(' + cols.map((_, i) => '$' + (valores.length + i + 1)).join(', ') + ')');
            valores.push(...values);
            // Mantener la secuencia individual para tablas con dependencias o auditoría.
            if (reg.tabla !== 'asiento_detalle' || grupos.length >= 100) await insertar();
          }
          await insertar();
          for (const { id, columna, valor } of pendientes) {
            const actualizada = await client.query(`UPDATE "${reg.tabla}" SET "${columna}" = $1 WHERE id = $2 AND empresa_id = $3`,
              [valor, id, empresaIdDestino]);
            if (actualizada.rowCount !== 1) throw new Error(`BACKUP_REFERENCIA_NO_RESTAURADA: ${reg.tabla}`);
          }
        }

        // C. Restaurar archivos físicos
        const archivosRestaurar: Array<{ carpeta: string; nombre: string; buffer: Buffer }> = [];
        for (const nombreArchivo of Object.keys(verificacion.manifest.archivos)) {
          if (nombreArchivo.startsWith('archivos/')) {
            const [, carpeta, nombre] = nombreArchivo.split('/');
            archivosRestaurar.push({ carpeta, nombre, buffer: zip.getEntry(nombreArchivo)!.getData() });
          }
        }
        await auditoriaRepository.registrar({
          empresaId: empresaIdDestino, usuarioId: UUID_REGEX.test(userId) ? userId : undefined,
          tablaAfectada: 'restauracion_backup', registroId: idRestauracion, accion: 'UPDATE',
          datosNuevos: { ruc: empresa.ruc, totalRestaurados, fechaBackup: verificacion.manifest.fechaUtc },
        }, client);
        await client.query('SET CONSTRAINTS ALL IMMEDIATE');
        archivosEmpresaService.prepararRestauracion(empresaIdDestino, idRestauracion, archivosRestaurar);
        archivosEmpresaService.publicarRestauracion(empresaIdDestino, idRestauracion);
        confirmacionIniciada = true;
        await client.query('COMMIT');
        archivosEmpresaService.finalizarRestauracion(empresaIdDestino, idRestauracion, true);
      } catch (err) {
        try {
          if (!confirmacionIniciada) archivosEmpresaService.finalizarRestauracion(empresaIdDestino, idRestauracion, false);
        } finally {
          await client.query('ROLLBACK').catch(() => {});
        }
        throw err;
      } finally {
        client.release(true);
      }
      this.notificarCambioEmpresa(empresaIdDestino);
      return { exito: true, registrosRestaurados: totalRestaurados, mensaje: `Restauración exitosa para ${empresa.razonSocial}. Se restablecieron ${totalRestaurados} registros.` };
    }
    if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_NO_DISPONIBLE');

    // El modo de prueba sin PostgreSQL restaura exclusivamente sus colecciones.
    const nuevosAsientos = leerNdjson<AsientoContableModel>('asientos.ndjson');
    const nuevasCompras = leerNdjson<CompraModel>('compras.ndjson');
    const nuevasCxp = leerNdjson<CuentaPorPagarModel>('cxp.ndjson');
    const nuevasVentas = leerNdjson<VentaModel>('ventas.ndjson');
    const nuevasCxc = leerNdjson<CuentaPorCobrarModel>('cxc.ndjson');
    const nuevosAnexos = leerNdjson<AnexoModel>('anexos.ndjson');
    const nuevasCuentas = leerNdjson<CuentaFinancieraModel>('cuentas_financieras.ndjson');
    const nuevosMovimientos = leerNdjson<MovimientoTesoreriaModel>('movimientos_tesoreria.ndjson');
    const nuevosTrabajadores = leerNdjson<TrabajadorModel>('trabajadores.ndjson');
    const nuevasPlanillas = leerNdjson<PlanillaResumenModel>('planillas.ndjson');
    const nuevasGratificaciones = leerNdjson<GratificacionLineaModel>('planilla_gratificaciones.ndjson');
    const nuevasCts = leerNdjson<CtsLineaModel>('planilla_cts.ndjson');
    const nuevasLiquidaciones = leerNdjson<LiquidacionBeneficiosModel>('liquidaciones_beneficios.ndjson');
    const nuevosTRegistro = leerNdjson<TRegistroMovimientoModel>('tregistro_movimientos.ndjson');
    const nuevosArticulos = leerNdjson<ArticuloKardexModel>('articulos_kardex.ndjson');
    const nuevosPeriodos = leerNdjson<PeriodoModel>('periodos.ndjson');
    const nuevasDeclPdt621 = leerNdjson<LiquidacionIGVResultado>('declaraciones_pdt621.ndjson');
    const nuevasDeclProrrata = leerNdjson<LiquidacionProrrataIgv>('declaraciones_prorrata_igv.ndjson');
    const nuevasDeclRentaAnual = leerNdjson<CalculoDjAnualRenta>('declaraciones_renta_anual.ndjson');
    const nuevasDaotExclusiones = leerNdjson<ExclusionDaotItem>('daot_exclusiones.ndjson');

    const reemplazarPorEmpresa = <T extends { empresaId?: string }>(arr: T[], nuevos: T[]) => {
      const filtrados = arr.filter(item => item.empresaId !== empresaIdDestino);
      const reasignados = nuevos.map(n => ({ ...n, empresaId: empresaIdDestino }));
      arr.splice(0, arr.length, ...filtrados, ...reasignados);
      totalRestaurados += reasignados.length;
    };

    reemplazarPorEmpresa(ASIENTOS_MEMORIA, nuevosAsientos);
    reemplazarPorEmpresa(COMPRAS_MEMORIA, nuevasCompras);
    reemplazarPorEmpresa(CXP_MEMORIA, nuevasCxp);
    reemplazarPorEmpresa(VENTAS_MEMORIA, nuevasVentas);
    reemplazarPorEmpresa(CXC_MEMORIA, nuevasCxc);
    reemplazarPorEmpresa(ANEXOS_MEMORIA, nuevosAnexos);
    reemplazarPorEmpresa(CUENTAS_FINANCIERAS_MEMORIA, nuevasCuentas);
    reemplazarPorEmpresa(MOVIMIENTOS_TESORERIA_MEMORIA, nuevosMovimientos);
    reemplazarPorEmpresa(TRABAJADORES_MEMORIA, nuevosTrabajadores);
    reemplazarPorEmpresa(PLANILLAS_MEMORIA, nuevasPlanillas);
    reemplazarPorEmpresa(GRATIFICACIONES_MEMORIA, nuevasGratificaciones);
    reemplazarPorEmpresa(CTS_MEMORIA, nuevasCts);
    reemplazarPorEmpresa(LIQUIDACIONES_BENEFICIOS_MEMORIA, nuevasLiquidaciones);
    reemplazarPorEmpresa(TREGISTRO_MOVIMIENTOS_MEMORIA, nuevosTRegistro);
    reemplazarPorEmpresa(ARTICULOS_MEMORIA, nuevosArticulos);
    reemplazarPorEmpresa(PERIODOS_MEMORIA, nuevosPeriodos);
    reemplazarPorEmpresa(DECLARACIONES_PDT621_MEMORIA, nuevasDeclPdt621);
    reemplazarPorEmpresa(DECLARACIONES_PRORRATA_MEMORIA, nuevasDeclProrrata);
    reemplazarPorEmpresa(DECLARACIONES_RENTA_ANUAL_MEMORIA, nuevasDeclRentaAnual);
    reemplazarPorEmpresa(DAOT_EXCLUSIONES_MEMORIA, nuevasDaotExclusiones);

    try {
      await auditoriaRepository.registrar({
        empresaId: empresaIdDestino,
        usuarioId: userId,
        tablaAfectada: 'restauracion_backup',
        registroId: verificacion.manifest.ruc,
        accion: 'UPDATE',
        datosNuevos: {
          ruc: empresa.ruc,
          totalRestaurados,
          origenBackup: verificacion.manifest.origen,
          fechaBackup: verificacion.manifest.fechaUtc
        }
      });
    } catch {
      // Ignorar si auditoría falla
    }

    this.notificarCambioEmpresa(empresaIdDestino);

    return {
      exito: true,
      registrosRestaurados: totalRestaurados,
      mensaje: `Restauración exitosa para ${empresa.razonSocial}. Se restablecieron ${totalRestaurados} registros contables y operacionales de manera aislada.`
    };
  },

  /**
   * Obtiene la lista de backups registrados para una empresa
   */
  listarBackupsEmpresa: listarRespaldosEmpresa,

  obtenerArchivoDescarga: obtenerRespaldoEmpresa,

  /**
   * Obtiene el buffer zip cifrado de un backup para descarga
   */
  obtenerBackupParaDescarga(empresaId: string, backupId: string): MetadatosBackupItem | null {
    const respaldo = obtenerRespaldoEmpresa(empresaId, backupId);
    if (!respaldo) return null;
    try {
      return { ...respaldo.metadatos, archivoZipBuffer: readFileSync(respaldo.rutaArchivo) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }
};

function* revisarPaquete(zipPlano:Buffer,porBloques:boolean):Generator<Promise<void>,ManifestBackup> {
      const zip = new AdmZip(zipPlano);
      const entradas = zip.getEntries();
      const porNombre = new Map(entradas.map(entry => [entry.entryName, entry]));
      if (porNombre.size !== entradas.length || entradas.some(e => e.isDirectory) ||
          entradas.reduce((total, entry) => total + entry.header.size, 0) > MAX_BYTES_RESPALDO) {
        throw new Error('CORRUPTO: El paquete contiene entradas duplicadas, directorios o supera el tamaño permitido.');
      }

      const manifestEntry = porNombre.get('manifest.json');
      if (!manifestEntry || manifestEntry.header.size>4*1024*1024) {
        throw new Error('CORRUPTO: El backup no contiene manifest.json.');
      }

      const manifest: ManifestBackup = JSON.parse(manifestEntry.getData().toString('utf8'));
      const completo = manifest.alcance?.modo === 'COMPLETO';
      const esquemaAnterior = manifest.esquemaVersion === ESQUEMA_RESPALDO_ANTERIOR;
      const sinLotesInventario = esquemaAnterior || manifest.esquemaVersion === ESQUEMA_CON_TRABAJADORES;
      if (completo && manifest.esquemaVersion !== ESQUEMA_RESPALDO && !sinLotesInventario) throw new Error('BACKUP_VERSION_NO_COMPATIBLE');
      if (manifest.formatoVersion !== undefined && manifest.formatoVersion !== 2) throw new Error('BACKUP_VERSION_NO_COMPATIBLE');
      const declarados = Object.keys(manifest.archivos);
      if (porNombre.size !== declarados.length + 1 || declarados.includes('manifest.json') || !porNombre.has('empresa.json')) {
        throw new Error('CORRUPTO: El paquete contiene entradas sin declarar o carece de los datos de empresa.');
      }
      const permitidos = new Set(TABLAS_RESPALDO.map(reg => rutaTabla(reg.tabla, manifest.formatoVersion)));
      if (manifest.formatoVersion === 2) {
        for (const { tabla } of CATALOGOS_RESPALDO) permitidos.add(`catalogos/${tabla}.ndjson`);
      }
      const tablaIntroducida = rutaTabla('lotes_importacion_trabajadores', manifest.formatoVersion);
      const lotesInventario = rutaTabla('lotes_importacion_articulos_kardex', manifest.formatoVersion);
      if (completo && [...permitidos].some(nombre => !Object.hasOwn(manifest.archivos, nombre) &&
        !(sinLotesInventario && nombre === lotesInventario) && !(esquemaAnterior && nombre === tablaIntroducida))) {
        throw new Error('BACKUP_INCOMPLETO: Faltan tablas declaradas para la empresa.');
      }

      for (const [filename, info] of Object.entries(manifest.archivos)) {
        if (filename.startsWith('archivos/')) {
          const [, carpeta, nombre, ...resto] = filename.split('/');
          if (!REGISTRO_ARCHIVOS_EMPRESA.some(reg => reg.carpeta === carpeta && reg.exportar) ||
              !nombre || nombre === '.' || nombre === '..' || /[\\:\x00]/.test(nombre) || resto.length) {
            throw new Error('BACKUP_RECHAZADO: El paquete contiene un archivo fuera de las carpetas exportables.');
          }
        } else if (completo && filename !== 'empresa.json' && !permitidos.has(filename)) {
          throw new Error('CORRUPTO: Tabla fuera del registro de la empresa.');
        }
        const entry = porNombre.get(filename);
        if (!entry) {
          throw new Error(`CORRUPTO: Archivo faltante en el paquete: ${filename}`);
        }
        if(filename==='empresa.json' && entry.header.size>4*1024*1024)throw Error('BACKUP_EMPRESA_INVALIDA');
        if(porBloques && filename!=='empresa.json' && entry.header.size>256*1024){
          yield verificarEntradaPorBloques(entry,info,manifest.formatoVersion);
          continue;
        }
        const data = entry.getData();
        const sha256Calculado = crypto.createHash('sha256').update(data).digest('hex');
        if (sha256Calculado !== info.sha256) {
          throw new Error(`CORRUPTO_HASH: El archivo ${filename} no coincide con el hash del manifest.`);
        }
        if (manifest.formatoVersion === 2 && data.length !== info.bytes) throw new Error(`CORRUPTO: Tamaño inválido para ${filename}.`);
        if (filename === 'empresa.json') {
          const empresa = JSON.parse(data.toString('utf8'));
          if (empresa.ruc !== manifest.ruc || info.lineas !== 1 || (completo && !UUID_REGEX.test(empresa.id))) {
            throw new Error('CORRUPTO: La identidad de la empresa difiere del manifiesto.');
          }
        } else if (filename.endsWith('.ndjson') && !filename.startsWith('archivos/')) {
          const texto = data.toString('utf8').trim();
          const lineas = texto ? texto.split('\n') : [];
          if (lineas.length !== info.lineas || lineas.some(linea => {
            const fila = JSON.parse(linea);
            return !fila || typeof fila !== 'object' || Array.isArray(fila);
          })) throw new Error(`CORRUPTO: Filas inválidas en ${filename}.`);
        } else if (info.lineas !== 1) {
          throw new Error(`CORRUPTO: Conteo inválido para ${filename}.`);
        }
      }

      return manifest;
}
