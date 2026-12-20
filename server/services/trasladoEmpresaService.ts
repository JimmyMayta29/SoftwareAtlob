import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { abrirBasesEmpresas, BLOQUEO_MANTENIMIENTO_EMPRESAS, configuracionBasesEmpresas, prepararActoresEmpresa } from '../config/almacenamientoEmpresas';
import { aprovisionamientoAutomaticoDisponible, aprovisionarBaseAutomatica, DESTINO_AUTOMATICO, identidadBaseAutomatica,
  REFERENCIA_AUTOMATICA, retirarBaseAutomaticaVacia, verificarAprovisionador } from '../config/aprovisionarBaseEmpresa';
import { db, establecerContextoEmpresa, establecerContextoUsuario, refrescarBasesEmpresas } from '../config/database';
import { archivosEmpresaService } from '../storage/archivosEmpresa';
import { comprobarReferenciasRespaldo, escribirFilasEmpresa, leerFilasEmpresa, type FilaRespaldo, type FilasRespaldo } from '../storage/filasRespaldoEmpresa';
import { REGISTRO_DATOS_EMPRESA } from '../storage/registroDatosEmpresa';
import { remapearRespaldoEmpresa } from '../storage/remapeoRespaldoEmpresa';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { CAMPOS_EMPRESA, inicializarContabilidadEmpresa, insertarFichaEmpresa, type DatosAltaEmpresa, type EmpresaModel,
  type InicializadorEmpresa } from '../repositories/empresaRepository';
import { backupEmpresaService } from './backupEmpresaService';

const BLOQUEO_TRASLADO = 868139412;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const aliasDestino = /^EMPRESA_DATABASE_URL_[A-Z0-9_]+$/;
const tablasTraslado = REGISTRO_DATOS_EMPRESA.filter(t => t.ambito === 'empresa' && t.tabla !== 'sunat_tokens');
const catalogos = REGISTRO_DATOS_EMPRESA.filter(t => t.ambito === 'compartido' && t.exportar);

type Reserva = { empresaId: string; alias: string; usuarioId: string | null; nueva: boolean };
type SolicitudNueva = { archivo: Buffer; confirmacionRuc: string; usuarioId: string; alias: string; passwordCifrado?: string };
type Alta = { datos: DatosAltaEmpresa; inicializarDemo?: InicializadorEmpresa; ficha?: EmpresaModel };

async function transaccion<T>(client: PoolClient, accion: () => Promise<T>, inicio = 'BEGIN') {
  await client.query(inicio);
  try {
    const resultado = await accion();
    await client.query('COMMIT');
    return resultado;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function conControl<T>(accion: (control: PoolClient) => Promise<T>, mantenimiento = false) {
  const control = await db.getControlClient();
  try {
    if (mantenimiento) {
      const { rows: [estado] } = await control.query<{ libre: boolean }>('SELECT pg_try_advisory_lock($1) AS libre', [BLOQUEO_MANTENIMIENTO_EMPRESAS]);
      if (!estado.libre) throw new Error('MIGRACION_REQUIERE_SERVIDOR_DETENIDO');
    }
    await control.query('SELECT pg_advisory_lock($1)', [BLOQUEO_TRASLADO]);
    return await accion(control);
  } finally {
    // La sesión posee ambos bloqueos. Destruirla también los libera si falló la conexión.
    control.release(true);
  }
}

async function exigirAdministrador(control: PoolClient, usuarioId: string) {
  if (!uuid.test(usuarioId)) throw new Error('PERMISO_INSUFICIENTE');
  const { rows: [estudio] } = await control.query<{ tenant_id: string; nombre_estudio: string }>(`SELECT e.tenant_id, e.nombre_estudio
    FROM estudio_configuracion e JOIN usuarios_estudio u ON u.id = $1
    WHERE e.id = TRUE AND u.is_active AND u.rol_global = 'ADMINISTRADOR'`, [usuarioId]);
  if (!estudio) throw new Error('PERMISO_INSUFICIENTE');
  return estudio;
}

async function conDestino<T>(control: PoolClient, reserva: Reserva, recuperar: boolean, accion: (base: Pool) => Promise<T>) {
  const automatica = REFERENCIA_AUTOMATICA.test(reserva.alias);
  if (automatica) {
    const estado = await configuracionBasesEmpresas(control, process.env.EMPRESA_DATABASE_CONFIG);
    if (estado[reserva.empresaId]) throw new Error('BASE_YA_ASIGNADA');
    await aprovisionarBaseAutomatica(control, reserva.empresaId);
  } else if (!aliasDestino.test(reserva.alias) || !process.env[reserva.alias]) {
    throw new Error('BASE_DESTINO_NO_CONFIGURADA');
  }
  const bases = await abrirBasesEmpresas(control, process.env.EMPRESA_DATABASE_CONFIG,
    { id: reserva.empresaId, variable: reserva.alias, recuperar });
  try {
    return await accion(bases.get(reserva.empresaId)!);
  } finally {
    await Promise.allSettled([...bases.values()].map(base => base.end()));
  }
}

async function insertarEmpresa(client: PoolClient, empresa: FilaRespaldo) {
  await client.query('INSERT INTO empresas SELECT * FROM jsonb_populate_record(NULL::empresas, $1::jsonb)', [JSON.stringify(empresa)]);
}

async function reservar(control: PoolClient, reserva: Reserva, empresa: FilaRespaldo, alta?: Alta) {
  await transaccion(control, async () => {
    if (alta) {
      alta.ficha = await insertarFichaEmpresa(control, alta.datos, reserva.empresaId, false, Boolean(alta.inicializarDemo));
      if (!alta.ficha) throw new Error('EMPRESA_RUC_YA_EXISTE');
      const { rows: [creada] } = await control.query<FilaRespaldo>('SELECT * FROM empresas WHERE id = $1', [reserva.empresaId]);
      Object.assign(empresa, creada, { is_active: true });
    } else if (reserva.nueva) {
      await insertarEmpresa(control, { ...empresa, is_active: false });
    }
    await control.query(`INSERT INTO almacenamiento_empresas (empresa_id, variable_entorno, estado, usuario_id)
      VALUES ($1, $2, $3, $4)`, [reserva.empresaId, reserva.alias, reserva.nueva ? 'PREPARANDO_RESTAURACION' : 'PREPARANDO_MIGRACION', reserva.usuarioId]);
  });
}

async function restaurarSolamenteDatos(base: Pool, reserva: Reserva, empresa: FilaRespaldo,
  estudio: Awaited<ReturnType<typeof exigirAdministrador>>, filas: FilasRespaldo,
  archivos?: Array<{ carpeta: string; nombre: string; buffer: Buffer }>, catalogosOrigen?: FilasRespaldo, alta?: Alta) {
  const client = await base.connect();
  try {
    return await transaccion(client, async () => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [BLOQUEO_TRASLADO]);
      if ((await client.query('SELECT 1 FROM empresas LIMIT 1')).rowCount) throw new Error('BASE_DESTINO_NO_VACIA');
      await establecerContextoEmpresa(client, reserva.empresaId, reserva.usuarioId ?? undefined);
      if (!alta) await client.query("SELECT set_config('app.restaurando_backup', 'true', true)");
      await client.query('INSERT INTO tenants (id, nombre) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [estudio.tenant_id, estudio.nombre_estudio]);
      await insertarEmpresa(client, empresa);
      const tablas = reserva.nueva ? tablasTraslado.filter(t => t.exportar) : tablasTraslado;
      const actores = new Set<string>(reserva.usuarioId ? [reserva.usuarioId] : []);
      const noNulas = reserva.nueva ? new Set((await client.query<{ columna: string }>(`
        SELECT table_name || '.' || column_name AS columna FROM information_schema.columns
        WHERE table_schema = 'public' AND is_nullable = 'NO'`)).rows.map(r => r.columna)) : undefined;
      for (const tabla of tablas) {
        for (const ref of tabla.referencias.filter(r => r.tabla === 'usuarios_estudio' && r.remapeo === 'evidencia_origen')) {
          for (const fila of filas.get(tabla.tabla) ?? []) {
            const id = fila[ref.columna];
            if (id == null) continue;
            if (noNulas) fila[ref.columna] = noNulas.has(`${tabla.tabla}.${ref.columna}`) ? reserva.usuarioId : null;
            else if (typeof id === 'string' && uuid.test(id)) actores.add(id);
          }
        }
      }
      await prepararActoresEmpresa(client, [...actores]);
      if (catalogosOrigen) {
        for (const { tabla } of [...catalogos].reverse()) await client.query(`DELETE FROM "${tabla}"`);
        await escribirFilasEmpresa(client, catalogosOrigen, reserva.empresaId, catalogos);
      }
      const registrosRestaurados = await escribirFilasEmpresa(client, filas, reserva.empresaId, tablas);
      if (alta) {
        await inicializarContabilidadEmpresa(client, reserva.empresaId, alta.datos.ejercicio, Boolean(alta.inicializarDemo));
        await alta.inicializarDemo?.(client, reserva.empresaId);
      } else {
        const resultados = await leerFilasEmpresa(client, reserva.empresaId, tablas);
        for (const { tabla } of tablas) {
          if (resultados.get(tabla)!.length !== (filas.get(tabla)?.length ?? 0)) throw new Error(`BACKUP_CONTEO_INCORRECTO: ${tabla}`);
        }
      }
      await auditoriaRepository.registrar({ empresaId: reserva.empresaId, tenantId: estudio.tenant_id, usuarioId: reserva.usuarioId ?? undefined,
        tablaAfectada: 'almacenamiento_empresas', registroId: reserva.empresaId, accion: 'INSERT',
        datosNuevos: { operacion: alta ? 'ALTA' : reserva.nueva ? 'RESTAURACION_NUEVA' : 'MIGRACION', registrosRestaurados } }, client);
      await client.query('SET CONSTRAINTS ALL IMMEDIATE');
      if (archivos) {
        archivosEmpresaService.prepararRestauracion(reserva.empresaId, reserva.empresaId, archivos);
        archivosEmpresaService.publicarRestauracion(reserva.empresaId, reserva.empresaId);
      }
      return registrosRestaurados;
    });
  } finally {
    client.release(true);
  }
}

async function resolverReserva(control: PoolClient, base: Pool, reserva: Reserva) {
  const client = await base.connect();
  let confirmada;
  try {
    confirmada = await transaccion(client, async () => {
      const existente = await client.query('SELECT 1 FROM empresas WHERE id = $1', [reserva.empresaId]);
      if (!existente.rowCount) return false;
      await establecerContextoEmpresa(client, reserva.empresaId, reserva.usuarioId ?? undefined);
      const r = await client.query(`SELECT 1 FROM auditoria WHERE empresa_id = $1
        AND tabla_afectada = 'almacenamiento_empresas' AND registro_id = $1::text AND accion = 'INSERT'`, [reserva.empresaId]);
      if (!r.rowCount) throw new Error('TRASLADO_SIN_CONFIRMACION');
      return true;
    }, 'BEGIN READ ONLY');
  } finally {
    client.release();
  }

  if (reserva.nueva) archivosEmpresaService.finalizarRestauracion(reserva.empresaId, reserva.empresaId, confirmada);
  if (!confirmada) return false;
  await transaccion(control, async () => {
    if (reserva.nueva) {
      if (!reserva.usuarioId) throw new Error('ADMINISTRADOR_DE_RESTAURACION_NO_DISPONIBLE');
      await establecerContextoUsuario(control, reserva.usuarioId);
      const membresia = await control.query(`INSERT INTO usuario_empresa (usuario_id, empresa_id, rol_en_empresa, estado)
        SELECT id, $2, 'ADMINISTRADOR', 'ACTIVO' FROM usuarios_estudio WHERE id = $1 AND is_active AND rol_global = 'ADMINISTRADOR'`,
      [reserva.usuarioId, reserva.empresaId]);
      if (!membresia.rowCount) throw new Error('ADMINISTRADOR_DE_RESTAURACION_NO_DISPONIBLE');
      await control.query('UPDATE empresas SET is_active = TRUE WHERE id = $1', [reserva.empresaId]);
    }
    await control.query("UPDATE almacenamiento_empresas SET estado = 'ACTIVO' WHERE empresa_id = $1", [reserva.empresaId]);
  });
  return confirmada;
}

async function resolverDestino(control: PoolClient, reserva: Reserva) {
  const confirmada = await conDestino(control, reserva, true, base => resolverReserva(control, base, reserva));
  if (!confirmada) {
    if (REFERENCIA_AUTOMATICA.test(reserva.alias)) await retirarBaseAutomaticaVacia(control, reserva.empresaId);
    await transaccion(control, async () => {
      await control.query('DELETE FROM almacenamiento_empresas WHERE empresa_id = $1', [reserva.empresaId]);
      if (reserva.nueva) await control.query('DELETE FROM empresas WHERE id = $1 AND NOT is_active', [reserva.empresaId]);
    });
  }
  return confirmada;
}

async function ejecutarTraslado(control: PoolClient, reserva: Reserva, empresa: FilaRespaldo,
  estudio: Awaited<ReturnType<typeof exigirAdministrador>>, filas: FilasRespaldo,
  archivos?: Array<{ carpeta: string; nombre: string; buffer: Buffer }>, catalogosOrigen?: FilasRespaldo, alta?: Alta) {
  const automatica = reserva.alias === DESTINO_AUTOMATICO;
  if (!automatica && REFERENCIA_AUTOMATICA.test(reserva.alias)) throw new Error('BASE_DESTINO_NO_CONFIGURADA');
  let reservada = false;
  if (automatica) {
    if (!aprovisionamientoAutomaticoDisponible()) throw new Error('APROVISIONAMIENTO_NO_CONFIGURADO');
    const rutas = await configuracionBasesEmpresas(control, process.env.EMPRESA_DATABASE_CONFIG);
    if (rutas[reserva.empresaId]) throw new Error('BASE_YA_ASIGNADA');
    await verificarAprovisionador(control, reserva.empresaId);
    reserva.alias = identidadBaseAutomatica(reserva.empresaId).referencia;
    await reservar(control, reserva, empresa, alta);
    reservada = true;
  }
  let registrosRestaurados: number;
  try {
    registrosRestaurados = await conDestino(control, reserva, false, async base => {
      if (!reservada) {
        await reservar(control, reserva, empresa);
        reservada = true;
      }
      return restaurarSolamenteDatos(base, reserva, empresa, estudio, filas, archivos, catalogosOrigen, alta);
    });
  } catch (error) {
    if (!reservada || !await resolverDestino(control, reserva)) throw error;
    registrosRestaurados = [...filas.values()].reduce((total, registros) => total + registros.length, 0);
    await refrescarBasesEmpresas();
    return { empresaId: reserva.empresaId, registrosRestaurados };
  }
  if (!await resolverDestino(control, reserva)) throw new Error('TRASLADO_SIN_CONFIRMACION');
  await refrescarBasesEmpresas();
  return { empresaId: reserva.empresaId, registrosRestaurados };
}

export async function altaEmpresaEnBase(datos: DatosAltaEmpresa, inicializarDemo?: InicializadorEmpresa): Promise<EmpresaModel> {
  return conControl(async control => {
    const estudio = await exigirAdministrador(control, datos.usuarioId);
    if (datos.tenantId !== estudio.tenant_id) throw new Error('PERMISO_INSUFICIENTE');
    const { rows: [existente] } = await control.query<EmpresaModel>(
      `SELECT ${CAMPOS_EMPRESA} FROM empresas WHERE tenant_id = $1 AND ruc = $2`, [datos.tenantId, datos.ruc]);
    if (existente) {
      if (inicializarDemo && existente.esDemo && existente.isActive) return existente;
      throw new Error('EMPRESA_RUC_YA_EXISTE');
    }
    const empresaId = randomUUID();
    const alta: Alta = { datos, inicializarDemo };
    await ejecutarTraslado(control, { empresaId, alias: DESTINO_AUTOMATICO, usuarioId: datos.usuarioId, nueva: true },
      {}, estudio, new Map(), undefined, undefined, alta);
    return { ...alta.ficha!, isActive: true };
  });
}

export async function recuperarTrasladosEmpresas() {
  if (!db.isPostgresConnected()) return new Set<string>();
  return conControl(async control => {
    const { rows } = await control.query<Reserva>(`SELECT empresa_id AS "empresaId", variable_entorno AS alias,
      usuario_id AS "usuarioId", estado = 'PREPARANDO_RESTAURACION' AS nueva FROM almacenamiento_empresas WHERE estado <> 'ACTIVO'`);
    const pendientes = new Set<string>();
    for (const reserva of rows) {
      try {
        await resolverDestino(control, reserva);
      } catch {
        pendientes.add(reserva.empresaId);
        console.warn(`[Respaldo] Traslado pendiente de recuperación para la empresa ${reserva.empresaId}.`);
      }
    }
    if (rows.length) await refrescarBasesEmpresas();
    return pendientes;
  });
}

export async function migrarEmpresaABase({ empresaId, usuarioId, alias }: { empresaId: string; usuarioId: string; alias: string }) {
  if (!uuid.test(empresaId)) throw new Error('EMPRESA_ID_INVALIDO');
  return conControl(async control => {
    const estudio = await exigirAdministrador(control, usuarioId);
    const { empresa, filas, catalogosOrigen } = await transaccion(control, async () => {
      await establecerContextoEmpresa(control, empresaId, usuarioId);
      const { rows: [empresa] } = await control.query<FilaRespaldo>('SELECT * FROM empresas WHERE id = $1 AND tenant_id = $2 AND is_active',
        [empresaId, estudio.tenant_id]);
      if (!empresa) throw new Error('EMPRESA_NO_DISPONIBLE');
      const filas = await leerFilasEmpresa(control, empresaId, tablasTraslado);
      comprobarReferenciasRespaldo(filas, empresaId);
      const catalogosOrigen: FilasRespaldo = new Map();
      for (const { tabla } of catalogos) catalogosOrigen.set(tabla, (await control.query(`SELECT * FROM "${tabla}"`)).rows);
      return { empresa, filas, catalogosOrigen };
    }, 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    return ejecutarTraslado(control, { empresaId, usuarioId, alias, nueva: false }, empresa, estudio, filas, undefined, catalogosOrigen);
  }, true);
}

export async function vistaPreviaRestauracionNueva({ archivo, usuarioId, passwordCifrado }: Omit<SolicitudNueva, 'confirmacionRuc' | 'alias'>) {
  const control = await db.getControlClient();
  try {
    const estudio = await exigirAdministrador(control, usuarioId);
    const { empresa, manifest } = backupEmpresaService.leerRespaldoPersistente(archivo, passwordCifrado);
    const conflicto = await control.query('SELECT 1 FROM empresas WHERE tenant_id = $1 AND ruc = $2', [estudio.tenant_id, empresa.ruc]);
    const mapeadas = await configuracionBasesEmpresas(control, process.env.EMPRESA_DATABASE_CONFIG);
    const bases = Object.keys(process.env).filter(nombre => aliasDestino.test(nombre) && !REFERENCIA_AUTOMATICA.test(nombre) &&
      process.env[nombre] && !Object.values(mapeadas).includes(nombre));
    if (aprovisionamientoAutomaticoDisponible()) bases.unshift(DESTINO_AUTOMATICO);
    await transaccion(control, async () => {
      await establecerContextoUsuario(control, usuarioId);
      await auditoriaRepository.registrar({ tenantId: estudio.tenant_id, usuarioId, tablaAfectada: 'vista_previa_respaldo',
        registroId: empresa.id, accion: 'INSERT', datosNuevos: { conflictoRuc: Boolean(conflicto.rowCount) } }, control);
    });
    return { ruc: empresa.ruc as string, razonSocial: manifest.razonSocial, fecha: manifest.fechaUtc,
      tablas: Object.fromEntries(Object.entries(manifest.archivos).filter(([nombre]) => !nombre.startsWith('archivos/')).map(([nombre, ficha]) => [nombre, ficha.lineas])),
      exclusiones: manifest.alcance?.no_incluye, conflictoRuc: Boolean(conflicto.rowCount), bases };
  } finally {
    control.release();
  }
}

export async function restaurarEmpresaNueva({ archivo, confirmacionRuc, usuarioId, alias, passwordCifrado }: SolicitudNueva) {
  return conControl(async control => {
    const estudio = await exigirAdministrador(control, usuarioId);
    const { empresa: origen, filas: originales, archivos, catalogos: catalogosOrigen } = backupEmpresaService.leerRespaldoPersistente(archivo, passwordCifrado);
    if (origen.ruc !== confirmacionRuc) throw new Error('RUC_CONFIRMACION_INCORRECTA');
    const conflicto = await control.query('SELECT 1 FROM empresas WHERE tenant_id = $1 AND ruc = $2', [estudio.tenant_id, origen.ruc]);
    if (conflicto.rowCount) throw new Error('EMPRESA_RUC_YA_EXISTE');
    const empresaId = randomUUID();
    const empresa = { ...origen, id: empresaId, tenant_id: estudio.tenant_id, is_active: true };
    const filas = remapearRespaldoEmpresa(originales, { empresaId, tenantId: estudio.tenant_id, usuarioId, empresaOrigenId: origen.id });
    comprobarReferenciasRespaldo(filas, empresaId);
    const evidencia = Buffer.from(['auditoria', 'auditoria_log'].flatMap(tabla => (originales.get(tabla) ?? []).map(fila => JSON.stringify({ tabla, fila }))).join('\n'));
    if (evidencia.length) {
      const hash = createHash('sha256').update(evidencia).digest('hex');
      archivos.push({ carpeta: 'adjuntos', nombre: `auditoria-origen-${hash}.ndjson`, buffer: evidencia });
    }
    return ejecutarTraslado(control, { empresaId, usuarioId, alias, nueva: true }, empresa, estudio, filas, archivos, catalogosOrigen);
  });
}
