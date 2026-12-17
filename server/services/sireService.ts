import { sireImportacionService, type ResultadoAnalisisSire } from './sireImportacionService';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import { db } from '../config/database';
import { cryptoService } from './cryptoService';
import { obtenerSunatGateway, leerPropuestaZip, type ISunatGateway, CredencialesSunat, ComprobantePropuestaSire, TicketSireResponse } from './sunatGateway';
import { sireLayoutService } from './sireLayoutService';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { empresaRepository } from '../repositories/empresaRepository';

type OrigenPropuesta = 'MANUAL' | 'SUNAT' | 'SIMULADO' | 'SIN_VERIFICAR';

export interface SunatConexionModel {
  empresaId: string;
  ruc: string;
  usuarioSolEncrypted: string;
  claveSolEncrypted: string;
  clientIdEncrypted?: string;
  clientSecretEncrypted?: string;
  keyVersion: number;
  estado: 'SIN_CONFIGURAR' | 'VALIDANDO' | 'CONECTADO' | 'ERROR' | 'CREDENCIALES_VENCIDAS' | 'MODO_SIMULADO';
  modoSimulado: boolean;
  ultimoChequeo?: string;
  ultimoError?: string;
  updatedAt: string;
}

export interface SirePropuestaModel {
  id: string;
  empresaId: string;
  tipo: 'COMPRAS' | 'VENTAS';
  periodo: string;
  fechaDescarga: string;
  hashArchivo: string;
  totalRegistros: number;
  totalBaseGravada: number;
  totalIgv: number;
  totalImporte: number;
  esSimulado?: boolean;
  origen?: OrigenPropuesta;
  lineas: ComprobantePropuestaSire[];
}

export const CONEXIONES_SUNAT_MEMORIA: Record<string, SunatConexionModel> = {};
export const SIRE_PROPUESTAS_MEMORIA: SirePropuestaModel[] = [];

async function cargarConexion(empresaId: string): Promise<SunatConexionModel | undefined> {
  if (!db.isPostgresConnected() && process.env.NODE_ENV === 'production') throw new Error('DATABASE_NO_DISPONIBLE');
  if (!db.isPostgresConnected()) return CONEXIONES_SUNAT_MEMORIA[empresaId];
  const resultado = await db.query(`
    SELECT c.empresa_id AS "empresaId", c.ruc,
           c.usuario_sol_encrypted AS "usuarioSolEncrypted", c.clave_sol_encrypted AS "claveSolEncrypted",
           c.client_id_encrypted AS "clientIdEncrypted", c.client_secret_encrypted AS "clientSecretEncrypted",
           c.key_version AS "keyVersion", c.estado, c.modo_simulado AS "modoSimulado",
           c.ultimo_chequeo AS "ultimoChequeo", c.ultimo_error AS "ultimoError", c.updated_at AS "updatedAt"
    FROM sunat_conexiones c JOIN empresas e ON e.id = c.empresa_id AND e.ruc = c.ruc
    WHERE c.empresa_id = $1
  `, [empresaId]);
  return resultado.rows[0];
}

async function tokenDescarga(empresaId: string, gateway: ISunatGateway, conexion: SunatConexionModel) {
  if (conexion.modoSimulado) return undefined;
  const empresa = await empresaRepository.obtenerPorId(empresaId);
  if (!empresa || empresa.ruc !== conexion.ruc) throw new Error('RUC_INCOMPATIBLE');
  if (empresa.esDemo) throw new Error('EMPRESA_DEMO_BLOQUEO_SUNAT');
  const token = await gateway.obtenerToken({
    ruc: conexion.ruc, usuarioSol: cryptoService.descifrar(conexion.usuarioSolEncrypted),
    claveSol: cryptoService.descifrar(conexion.claveSolEncrypted),
    clientId: conexion.clientIdEncrypted ? cryptoService.descifrar(conexion.clientIdEncrypted) : undefined,
    clientSecret: conexion.clientSecretEncrypted ? cryptoService.descifrar(conexion.clientSecretEncrypted) : undefined,
  });
  if (!token.accessToken) throw new Error('SUNAT_TOKEN_NO_CONFIRMADO');
  return token.accessToken;
}

export function propuestaDesdeAnalisis(analisis: ResultadoAnalisisSire) {
  const compra = analisis.tipo === 'COMPRAS';
  const comprobantes: ComprobantePropuestaSire[] = analisis.filas.map(f => ({
    car: f.car, tipoComprobante: f.tipoComprobante, serie: f.serie, numero: f.numero,
    fechaEmision: f.fechaEmisionIso, fechaVencimiento: f.fechaVencimientoIso || undefined,
    rucEmisor: compra ? f.numDocIdentidad : analisis.rucEmisor,
    razonSocialEmisor: compra ? f.razonSocial : analisis.razonSocialEmisor,
    rucReceptor: compra ? analisis.rucEmisor : f.numDocIdentidad,
    razonSocialReceptor: compra ? analisis.razonSocialEmisor : f.razonSocial,
    moneda: f.moneda, tipoCambio: f.tipoCambio, baseGravada: f.baseImponible,
    igv: f.igv, total: f.total, tieneDetraccion: Boolean(f.detraccion),
    clasificacion: f.clasificacionBssSss, tipoDocModificado: f.docModificadoTipo,
    serieDocModificado: f.docModificadoSerie, numeroDocModificado: f.docModificadoNumero,
    fechaDocModificado: f.docModificadoFecha,
    estadoComprobante: ['0', '2'].includes(f.estadoComprobanteSunat || '') ? 'ANULADO' : f.estadoComprobanteSunat
  }));
  return { esSimulado: false, comprobantes };
}

async function guardarPropuesta(propuesta: SirePropuestaModel, origen: OrigenPropuesta) {
  propuesta.origen = origen;
  if (!db.isPostgresConnected()) {
    SIRE_PROPUESTAS_MEMORIA.unshift(propuesta);
    return propuesta;
  }
  const { rows: [guardada] } = await db.withEmpresaTransaction(propuesta.empresaId, client => client.query(`
    INSERT INTO sire_propuestas (id, empresa_id, tipo, periodo, fecha_descarga, hash_archivo,
      total_registros, total_base_gravada, total_igv, total_importe, raw_data)
    VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP,$5,$6,$7,$8,$9,$10)
    ON CONFLICT (empresa_id,tipo,periodo,hash_archivo) DO UPDATE SET
      fecha_descarga = EXCLUDED.fecha_descarga, total_registros = EXCLUDED.total_registros,
      total_base_gravada = EXCLUDED.total_base_gravada, total_igv = EXCLUDED.total_igv,
      total_importe = EXCLUDED.total_importe, raw_data = EXCLUDED.raw_data
    WHERE (sire_propuestas.raw_data->>'origen') IS NULL OR (sire_propuestas.raw_data->>'origen') = $11
    RETURNING id, fecha_descarga AS "fechaDescarga"`, [propuesta.id, propuesta.empresaId, propuesta.tipo,
    propuesta.periodo, propuesta.hashArchivo, propuesta.totalRegistros, propuesta.totalBaseGravada,
    propuesta.totalIgv, propuesta.totalImporte, JSON.stringify({ origen, lineas: propuesta.lineas }), origen]));
  if (!guardada) throw new Error('SIRE_PROCEDENCIA_INCOMPATIBLE: El mismo archivo consta con un origen diferente.');
  return Object.assign(propuesta, guardada);
}

export const sireService = {
  /**
   * Guarda o actualiza las credenciales SUNAT cifrando los secretos con AES-256-GCM.
   * Los valores en claro nunca se persisten ni se registran en logs.
   */
  async guardarConexion(
    empresaId: string,
    datos: {
      ruc: string;
      usuarioSol: string;
      claveSol: string;
      clientId?: string;
      clientSecret?: string;
      modoSimulado?: boolean;
    },
    userId: string
  ): Promise<{ success: boolean; mensaje: string }> {
    if (Boolean(datos.clientId) !== Boolean(datos.clientSecret)) throw new Error('CREDENCIALES_API_INCOMPLETAS');
    if (db.isPostgresConnected()) {
      const empresa = await db.query('SELECT ruc FROM empresas WHERE id = $1', [empresaId]);
      if (!empresa.rows[0] || empresa.rows[0].ruc !== datos.ruc) throw new Error('RUC_INCOMPATIBLE');
    }
    const anterior = await cargarConexion(empresaId);
    const keyVersion = cryptoService.CURRENT_KEY_VERSION;
    const usuarioSolEncrypted = cryptoService.cifrar(datos.usuarioSol, keyVersion);
    const claveSolEncrypted = cryptoService.cifrar(datos.claveSol, keyVersion);
    const clientIdEncrypted = datos.clientId ? cryptoService.cifrar(datos.clientId, keyVersion) : anterior?.clientIdEncrypted;
    const clientSecretEncrypted = datos.clientSecret ? cryptoService.cifrar(datos.clientSecret, keyVersion) : anterior?.clientSecretEncrypted;

    const conexion: SunatConexionModel = {
      empresaId,
      ruc: datos.ruc,
      usuarioSolEncrypted,
      claveSolEncrypted,
      clientIdEncrypted,
      clientSecretEncrypted,
      keyVersion,
      estado: datos.modoSimulado !== false ? 'MODO_SIMULADO' : 'SIN_CONFIGURAR',
      modoSimulado: datos.modoSimulado !== false,
      updatedAt: new Date().toISOString()
    };

    if (db.isPostgresConnected()) {
      await db.query(`
        INSERT INTO sunat_conexiones (
          empresa_id, ruc, usuario_sol_encrypted, clave_sol_encrypted,
          client_id_encrypted, client_secret_encrypted, key_version, estado, modo_simulado
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (empresa_id) DO UPDATE SET
          ruc = EXCLUDED.ruc,
          usuario_sol_encrypted = EXCLUDED.usuario_sol_encrypted,
          clave_sol_encrypted = EXCLUDED.clave_sol_encrypted,
          client_id_encrypted = EXCLUDED.client_id_encrypted,
          client_secret_encrypted = EXCLUDED.client_secret_encrypted,
          key_version = EXCLUDED.key_version,
          estado = EXCLUDED.estado,
          modo_simulado = EXCLUDED.modo_simulado,
          updated_at = CURRENT_TIMESTAMP
      `, [
        empresaId, datos.ruc, usuarioSolEncrypted, claveSolEncrypted,
        clientIdEncrypted || null, clientSecretEncrypted || null, keyVersion,
        conexion.estado, conexion.modoSimulado
      ]);
    }

    CONEXIONES_SUNAT_MEMORIA[empresaId] = conexion;

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sunat_conexiones',
      registroId: empresaId,
      accion: 'UPDATE',
      datosNuevos: {
        operacionAuditoria: 'ACTUALIZAR_CREDENCIALES',
        cambioUsuarioSol: true,
        cambioClaveSol: true,
        cambioIdentificadorSire: Boolean(datos.clientId),
        cambioSecretoSire: Boolean(datos.clientSecret),
        modoSimulado: conexion.modoSimulado
      }
    });

    return {
      success: true,
      mensaje: 'Credenciales cifradas con AES-256-GCM y almacenadas con seguridad.'
    };
  },

  /**
   * Obtiene el estado de conexión sin retornar NUNCA los secretos al frontend.
   */
  async obtenerEstadoConexion(empresaId: string): Promise<{
    configurado: boolean;
    ruc?: string;
    estado: string;
    modoSimulado: boolean;
    ultimoChequeo?: string;
    ultimoError?: string;
  }> {
    const conexion = await cargarConexion(empresaId);

    if (!conexion) {
      return {
        configurado: false,
        estado: 'SIN_CONFIGURAR',
        modoSimulado: true
      };
    }

    return {
      configurado: true,
      ruc: conexion.ruc,
      estado: conexion.estado,
      modoSimulado: conexion.modoSimulado,
      ultimoChequeo: conexion.ultimoChequeo,
      ultimoError: conexion.ultimoError ? sanitizarMensaje(conexion.ultimoError) : undefined
    };
  },

  /**
   * Valida la conexión real o simulada contra SUNAT.
   */
  async validarConexion(empresaId: string, userId: string) {
    const conexion = await cargarConexion(empresaId);
    if (!conexion) {
      throw new Error('CREDENCIALES_NO_CONFIGURADAS: No hay credenciales configuradas para esta empresa.');
    }

    const gateway = obtenerSunatGateway(conexion.modoSimulado);
    const credenciales: CredencialesSunat = {
      ruc: conexion.ruc,
      usuarioSol: cryptoService.descifrar(conexion.usuarioSolEncrypted),
      claveSol: cryptoService.descifrar(conexion.claveSolEncrypted),
      clientId: conexion.clientIdEncrypted ? cryptoService.descifrar(conexion.clientIdEncrypted) : undefined,
      clientSecret: conexion.clientSecretEncrypted ? cryptoService.descifrar(conexion.clientSecretEncrypted) : undefined
    };

    const resultado = await gateway.validarCredenciales(credenciales);

    conexion.estado = resultado.estado as any;
    conexion.ultimoChequeo = new Date().toISOString();
    conexion.ultimoError = resultado.valido ? undefined : cryptoService.sanitizarError(resultado.mensaje);
    if (db.isPostgresConnected()) await db.query(`
      UPDATE sunat_conexiones SET estado = $2, ultimo_chequeo = $3, ultimo_error = $4 WHERE empresa_id = $1
    `, [empresaId, conexion.estado, conexion.ultimoChequeo, conexion.ultimoError || null]);

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sunat_conexiones',
      registroId: empresaId,
      accion: 'UPDATE',
      datosNuevos: { operacionAuditoria: 'VALIDAR_CONEXION', estado: conexion.estado, valido: resultado.valido }
    });

    return { valido: resultado.valido, estado: resultado.estado, mensaje: sanitizarMensaje(resultado.mensaje) };
  },

  /**
   * Solicita el ticket de descarga de propuesta ante la API REST SIRE
   */
  async solicitarDescargaTicket(
    empresaId: string,
    tipo: 'COMPRAS' | 'VENTAS',
    periodo: string,
    userId: string
  ): Promise<{ numTicket: string; mensaje: string; modoSimulado: boolean }> {
    const conexion = await cargarConexion(empresaId) || (!db.isPostgresConnected() ? {
      empresaId,
      ruc: '20601234567',
      modoSimulado: true
    } : undefined);
    if (!conexion) throw new Error('CREDENCIALES_NO_CONFIGURADAS');
    const gateway = obtenerSunatGateway(conexion.modoSimulado);
    const ruc = conexion.ruc || '20601234567';

    const token = conexion.modoSimulado ? undefined : await tokenDescarga(empresaId, gateway, conexion as SunatConexionModel);
    const resp = await gateway.solicitarDescargaPropuesta(ruc, periodo, tipo, token);

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_propuestas',
      registroId: resp.numTicket,
      accion: 'SOLICITUD_TICKET_SIRE',
      datosNuevos: { tipo, periodo, numTicket: resp.numTicket, modoSimulado: conexion.modoSimulado }
    });

    return {
      numTicket: resp.numTicket,
      mensaje: resp.mensaje,
      modoSimulado: conexion.modoSimulado
    };
  },

  /**
   * Consulta el estado de un ticket y si está completado descarga el ZIP, descomprime y carga a sire_propuestas
   */
  async consultarTicketDescarga(
    empresaId: string,
    tipo: 'COMPRAS' | 'VENTAS',
    periodo: string,
    numTicket: string,
    userId: string
  ): Promise<TicketSireResponse & { propuesta?: SirePropuestaModel }> {
    const conexion = await cargarConexion(empresaId) || (!db.isPostgresConnected() ? {
      empresaId,
      ruc: '20601234567',
      modoSimulado: true
    } : undefined);
    if (!conexion) throw new Error('CREDENCIALES_NO_CONFIGURADAS');
    const gateway = obtenerSunatGateway(conexion.modoSimulado);
    const ruc = conexion.ruc || '20601234567';

    const token = conexion.modoSimulado ? undefined : await tokenDescarga(empresaId, gateway, conexion as SunatConexionModel);
    const ticket = await gateway.consultarTicket(ruc, numTicket, tipo, token);
    if (ticket.estado === '03' && !ticket.archivoReporte) throw new Error('SUNAT_REPORTE_NO_DISPONIBLE');

    if (ticket.estado === '03' && ticket.archivoReporte) {
      // Descargar ZIP binario y descomprimir
      const zipBuffer = await gateway.descargarArchivoTicket(ruc, numTicket, ticket.archivoReporte, token);
      const comprobantes = leerPropuestaZip(zipBuffer, tipo);

      const hash = crypto.createHash('sha256').update(zipBuffer).digest('hex');

      let totalBase = 0;
      let totalIgv = 0;
      let totalImporte = 0;
      for (const c of comprobantes) {
        totalBase += c.baseGravada;
        totalIgv += c.igv;
        totalImporte += c.total;
      }

      const nuevaPropuesta: SirePropuestaModel = {
        id: crypto.randomUUID(),
        empresaId,
        tipo,
        periodo,
        fechaDescarga: new Date().toISOString(),
        hashArchivo: hash,
        totalRegistros: comprobantes.length,
        totalBaseGravada: Number(totalBase.toFixed(2)),
        totalIgv: Number(totalIgv.toFixed(2)),
        totalImporte: Number(totalImporte.toFixed(2)),
        esSimulado: conexion.modoSimulado,
        lineas: comprobantes
      };

      await guardarPropuesta(nuevaPropuesta, conexion.modoSimulado ? 'SIMULADO' : 'SUNAT');

      await auditoriaRepository.registrar({
        empresaId,
        usuarioId: userId,
        tablaAfectada: 'sire_propuestas',
        registroId: nuevaPropuesta.id,
        accion: 'CARGA_PROPUESTA_SIRE_TICKET',
        datosNuevos: { tipo, periodo, numTicket, totalRegistros: nuevaPropuesta.totalRegistros, hash }
      });

      return {
        ...ticket,
        propuesta: nuevaPropuesta
      };
    }

    return ticket;
  },

  /**
   * Importación manual alternativa de propuesta TXT o ZIP (subida por usuario)
   */
  async importarPropuestaManual(
    empresaId: string,
    tipo: 'COMPRAS' | 'VENTAS',
    periodo: string,
    archivoBuffer: Buffer,
    nombreArchivo: string,
    userId: string
  ): Promise<SirePropuestaModel> {
    let comprobantes: ComprobantePropuestaSire[] = [];

    if (nombreArchivo.endsWith('.zip')) {
      const zip = new AdmZip(archivoBuffer);
      const entries = zip.getEntries();
      for (const e of entries) {
        if (e.entryName.endsWith('.txt')) {
          comprobantes = sireLayoutService.parsearPropuestaSireTxt(e.getData().toString('utf8'), tipo);
          break;
        }
      }
    } else {
      const text = archivoBuffer.toString('utf8');
      comprobantes = sireLayoutService.parsearPropuestaSireTxt(text, tipo);
    }

    if (comprobantes.length === 0) {
      throw new Error('ARCHIVO_SIN_COMPROBANTES: No se encontraron comprobantes válidos en el archivo TXT/ZIP del SIRE.');
    }

    const hash = crypto.createHash('sha256').update(archivoBuffer).digest('hex');

    let totalBase = 0;
    let totalIgv = 0;
    let totalImporte = 0;
    for (const c of comprobantes) {
      totalBase += c.baseGravada;
      totalIgv += c.igv;
      totalImporte += c.total;
    }

    const propId = (db.isPostgresConnected() || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(empresaId))
      ? crypto.randomUUID()
      : `propuesta-manual-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    const nuevaPropuesta: SirePropuestaModel = {
      id: propId,
      empresaId,
      tipo,
      periodo,
      fechaDescarga: new Date().toISOString(),
      hashArchivo: hash,
      totalRegistros: comprobantes.length,
      totalBaseGravada: Number(totalBase.toFixed(2)),
      totalIgv: Number(totalIgv.toFixed(2)),
      totalImporte: Number(totalImporte.toFixed(2)),
      esSimulado: false,
      lineas: comprobantes
    };

    await guardarPropuesta(nuevaPropuesta, 'MANUAL');

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_propuestas',
      registroId: nuevaPropuesta.id,
      accion: 'IMPORTACION_MANUAL_SIRE',
      datosNuevos: { tipo, periodo, nombreArchivo, totalRegistros: nuevaPropuesta.totalRegistros, hash }
    });

    return nuevaPropuesta;
  },

  /**
   * Descarga la propuesta de Compras o Ventas y la almacena con hash SHA-256 anti-duplicados.
   */
  async descargarPropuesta(
    empresaId: string,
    tipo: 'COMPRAS' | 'VENTAS',
    periodo: string,
    userId: string
  ): Promise<SirePropuestaModel> {
    const conexion = await cargarConexion(empresaId) || (!db.isPostgresConnected() ? {
      empresaId,
      ruc: '20601234567',
      modoSimulado: true
    } : undefined);
    if (!conexion) throw new Error('CREDENCIALES_NO_CONFIGURADAS');

    const gateway = obtenerSunatGateway(conexion.modoSimulado);
    const ruc = conexion.ruc || '20601234567';

    const propuestaData = conexion.modoSimulado
      ? await (tipo === 'COMPRAS' ? gateway.descargarPropuestaCompras(ruc, periodo) : gateway.descargarPropuestaVentas(ruc, periodo))
      : propuestaDesdeAnalisis(await sireImportacionService.sincronizarDesdeSunat(empresaId, tipo, periodo));
    if (Boolean(propuestaData.esSimulado) !== conexion.modoSimulado) throw new Error('SIRE_PROCEDENCIA_INCOMPATIBLE');

    const hash = crypto.createHash('sha256').update(JSON.stringify(propuestaData.comprobantes)).digest('hex');

    // Comprobar si ya existe con el mismo hash para evitar duplicados
    const existente = !db.isPostgresConnected() && SIRE_PROPUESTAS_MEMORIA.find(
      p => p.empresaId === empresaId && p.tipo === tipo && p.periodo === periodo && p.hashArchivo === hash && p.esSimulado === propuestaData.esSimulado);
    if (existente) {
      return existente;
    }

    let totalBase = 0;
    let totalIgv = 0;
    let totalImporte = 0;

    for (const c of propuestaData.comprobantes) {
      totalBase += c.baseGravada;
      totalIgv += c.igv;
      totalImporte += c.total;
    }

    const propDescId = (db.isPostgresConnected() || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(empresaId))
      ? crypto.randomUUID()
      : `propuesta-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    const nuevaPropuesta: SirePropuestaModel = {
      id: propDescId,
      empresaId,
      tipo,
      periodo,
      fechaDescarga: new Date().toISOString(),
      hashArchivo: hash,
      totalRegistros: propuestaData.comprobantes.length,
      totalBaseGravada: Number(totalBase.toFixed(2)),
      totalIgv: Number(totalIgv.toFixed(2)),
      totalImporte: Number(totalImporte.toFixed(2)),
      esSimulado: Boolean(propuestaData.esSimulado),
      lineas: propuestaData.comprobantes
    };

    await guardarPropuesta(nuevaPropuesta, conexion.modoSimulado ? 'SIMULADO' : 'SUNAT');

    await auditoriaRepository.registrar({
      empresaId,
      usuarioId: userId,
      tablaAfectada: 'sire_propuestas',
      registroId: nuevaPropuesta.id,
      accion: 'DESCARGA_PROPUESTA_SIRE',
      datosNuevos: { tipo, periodo, totalRegistros: nuevaPropuesta.totalRegistros, hash }
    });

    return nuevaPropuesta;
  },

  async obtenerPropuesta(empresaId: string, tipo: 'COMPRAS' | 'VENTAS', periodo: string): Promise<SirePropuestaModel | null> {
    if (db.isPostgresConnected()) {
        const res = await db.withEmpresaTransaction(empresaId, client => client.query(`
          SELECT id, empresa_id as "empresaId", tipo, periodo,
                 fecha_descarga as "fechaDescarga", hash_archivo as "hashArchivo",
                 total_registros as "totalRegistros", total_base_gravada::numeric as "totalBaseGravada",
                 total_igv::numeric as "totalIgv", total_importe::numeric as "totalImporte",
                 raw_data as "rawData"
          FROM sire_propuestas
          WHERE empresa_id = $1 AND tipo = $2 AND periodo = $3
          ORDER BY fecha_descarga DESC
          LIMIT 1
        `, [empresaId, tipo, periodo]));
        if (res.rows[0]) {
          const r = res.rows[0];
          const datos = r.rawData;
          const origen: OrigenPropuesta = datos?.origen === 'SUNAT' || datos?.origen === 'MANUAL' || datos?.origen === 'SIMULADO'
            ? datos.origen : 'SIN_VERIFICAR';
          return {
            id: r.id,
            empresaId: r.empresaId,
            tipo: r.tipo,
            periodo: r.periodo,
            fechaDescarga: r.fechaDescarga,
            hashArchivo: r.hashArchivo,
            totalRegistros: Number(r.totalRegistros || 0),
            totalBaseGravada: Number(r.totalBaseGravada || 0),
            totalIgv: Number(r.totalIgv || 0),
            totalImporte: Number(r.totalImporte || 0),
            origen,
            esSimulado: origen === 'SIMULADO' || origen === 'SIN_VERIFICAR',
            lineas: Array.isArray(datos) ? datos : (Array.isArray(datos?.lineas) ? datos.lineas : [])
          };
        }
      return null;
    }
    const found = SIRE_PROPUESTAS_MEMORIA.find(p => p.empresaId === empresaId && p.tipo === tipo && p.periodo === periodo);
    return found || null;
  }
};
