import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { env } from './env';
import { abrirBasesEmpresas, BLOQUEO_MANTENIMIENTO_EMPRESAS, prepararActoresEmpresa } from './almacenamientoEmpresas';

type OpcionesTransaccion = { reutilizarConsultas?: boolean };

export interface DatabaseService {
  query<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>>;
  getClient(empresaId?: string): Promise<PoolClient>;
  isPostgresConnected(): boolean;
  withTenantAndEmpresa<T>(userId: string, empresaId: string, action: (client: PoolClient) => Promise<T>, opciones?: OpcionesTransaccion): Promise<T>;
  withEmpresaTransaction<T>(empresaId: string, action: (client: PoolClient) => Promise<T>): Promise<T>;
  withUsuarioTransaction<T>(userId: string, action: (client: PoolClient) => Promise<T>): Promise<T>;
  queryControl<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>>;
  getControlClient(): Promise<PoolClient>;
}

let pool: Pool | null = null;
let basesEmpresas = new Map<string, Pool>();
let isConnected = false;
let rutasPersistentes = false;
const empresasCompartidas = new Set<string>();
export const hayBasesEmpresasConfiguradas = () => basesEmpresas.size > 0;
let conexionServidor: PoolClient | undefined;
let refrescoBases: Promise<void> | undefined;
export const contexto = new AsyncLocalStorage<{ empresaId?: string; userId: string }>();
export function obtenerContextoActual() { return contexto.getStore(); }

async function resolverPool(empresaId?: string): Promise<Pool | null> {
  if (!empresaId || !pool || !rutasPersistentes) return pool;
  const id = empresaId.toLowerCase();
  const existente = basesEmpresas.get(id);
  if (existente) return existente;
  if (empresasCompartidas.has(id)) return pool;
  const { rows: [ruta] } = await pool.query<{ estado: string | null; activa: boolean }>(`SELECT a.estado, e.is_active AS activa FROM empresas e
    LEFT JOIN almacenamiento_empresas a ON a.empresa_id = e.id WHERE e.id = $1`, [id]);
  if (!ruta) {
    if (!basesEmpresas.size) return pool;
    throw new Error('BASE_EMPRESA_NO_APROVISIONADA');
  }
  if (ruta.activa && ruta.estado === null) {
    empresasCompartidas.add(id);
    return pool;
  }
  if (!ruta.activa || ruta.estado !== 'ACTIVO') throw new Error('BASE_EMPRESA_NO_APROVISIONADA');
  await refrescarBasesEmpresas();
  const destino = basesEmpresas.get(id);
  if (!destino) throw new Error('BASE_EMPRESA_NO_APROVISIONADA');
  return destino;
}

export async function refrescarBasesEmpresas() {
  if (!pool) throw new Error('DATABASE_NO_DISPONIBLE');
  const control = pool;
  refrescoBases ??= abrirBasesEmpresas(control, process.env.EMPRESA_DATABASE_CONFIG).then(async destinos => {
    if (pool === control) {
      const anteriores = basesEmpresas;
      basesEmpresas = destinos;
      empresasCompartidas.clear();
      void Promise.allSettled([...anteriores.values()].map(base => base.end()));
    } else {
      await Promise.allSettled([...destinos.values()].map(base => base.end()));
    }
  }).finally(() => { refrescoBases = undefined; });
  await refrescoBases;
}

export async function protegerServidorDuranteMigraciones() {
  if (!pool) return;
  const client = await pool.connect();
  try {
    const { rows: [estado] } = await client.query<{ libre: boolean }>(
      'SELECT pg_try_advisory_lock_shared($1) AS libre', [BLOQUEO_MANTENIMIENTO_EMPRESAS]);
    if (!estado.libre) throw new Error('MIGRACION_EMPRESAS_EN_CURSO');
    client.on('error', () => { isConnected = false; });
    conexionServidor = client;
  } catch (error) {
    client.release(true);
    throw error;
  }
}

const transaccionActivaStorage = new AsyncLocalStorage<boolean>();
const consultasTransaccionales = new AsyncLocalStorage<{ cliente: PoolClient; activa: boolean; empresaId?:string; userId?:string; fallo?:unknown } | undefined>();
export function estaEnTransaccionActiva(): boolean {
  return transaccionActivaStorage.getStore() === true;
}

export function conContextoUsuario<T>(userId: string, action: () => T): T {
  const actual = contexto.getStore();
  if (actual && actual.userId !== userId) throw new Error('CONTEXTO_USUARIO_INCOMPATIBLE');
  return actual ? action() : contexto.run({ userId }, action);
}

export function conContextoEmpresa<T>(empresaId: string, userId: string, action: () => T): T {
  const actual = contexto.getStore();
  if (actual && ((actual.empresaId && actual.empresaId !== empresaId) || actual.userId !== userId)) {
    throw new Error('CONTEXTO_EMPRESA_INCOMPATIBLE');
  }
  return contexto.run({ empresaId, userId }, action);
}

export async function establecerContextoUsuario(client: PoolClient, userId: string) {
  const actual = contexto.getStore();
  if (actual && actual.userId !== userId) throw new Error('CONTEXTO_USUARIO_INCOMPATIBLE');
  await client.query(`SELECT set_config('app.current_user_id', $1, true), set_config('app.usuario_id', $1, true),
    set_config('app.current_empresa_id', '', true), set_config('app.empresa_id', '', true)`, [userId]);
}

export async function establecerContextoEmpresa(client: PoolClient, empresaId: string, userId?: string, bloqueoCompartido = false) {
  const actual = contexto.getStore();
  if (actual && ((actual.empresaId && actual.empresaId !== empresaId) || (userId && actual.userId !== userId))) {
    throw new Error('CONTEXTO_EMPRESA_INCOMPATIBLE');
  }
  const actor = actual?.userId ?? userId;
  const bloqueo = bloqueoCompartido ? ', pg_advisory_xact_lock_shared(hashtextextended($1, 0))' : '';
  if (actor) {
    await client.query(`SELECT set_config('app.current_empresa_id', $1, true), set_config('app.empresa_id', $1, true),
      set_config('app.current_user_id', $2, true), set_config('app.usuario_id', $2, true)${bloqueo}`, [empresaId, actor]);
  } else {
    await client.query(`SELECT set_config('app.current_empresa_id', $1, true), set_config('app.empresa_id', $1, true),
      set_config('app.current_user_id', '', true), set_config('app.usuario_id', '', true)${bloqueo}`, [empresaId]);
  }
}

export async function initializeDatabase(): Promise<void> {
  if (pool && isConnected) return;
  const currentDbUrl = process.env.DATABASE_URL !== undefined ? process.env.DATABASE_URL : env.DATABASE_URL;
  if (!currentDbUrl) {
    if (env.NODE_ENV === 'production' || process.env.NODE_ENV === 'production' || process.env.EMPRESA_DATABASE_CONFIG !== undefined) {
      throw new Error('DATABASE_URL_REQUERIDA: Configure PostgreSQL antes de iniciar el servidor.');
    }
    console.warn('⚠️ [Database] ADVERTENCIA: DATABASE_URL no configurada. Operando en modo DESARROLLO/TEST con almacén transaccional en memoria.');
    return;
  }
  const candidate = new Pool({ connectionString: currentDbUrl, max: process.env.ATLOB_PILOTO_WEB === '1' ? 6 : 8,
    idleTimeoutMillis: process.env.ATLOB_PILOTO_WEB === '1' ? 210000 : 10000, connectionTimeoutMillis: 5000 });
  candidate.on('error', () => { isConnected = false; });
  try {
    await candidate.query('SELECT 1');
    basesEmpresas = await abrirBasesEmpresas(candidate, process.env.EMPRESA_DATABASE_CONFIG);
    pool = candidate;
    isConnected = true;
    rutasPersistentes = true;
  } catch (error) {
    await candidate.end();
    if (env.NODE_ENV === 'production' || process.env.NODE_ENV === 'production' || process.env.EMPRESA_DATABASE_CONFIG !== undefined ||
        (error instanceof Error && error.message.startsWith('BASES_EMPRESA_CONFIGURACION_FALLIDA'))) {
      throw error;
    }
    console.warn(`⚠️ [Database] No se pudo conectar a PostgreSQL (${(error as Error).message}). Operando en modo DESARROLLO/TEST con almacén en memoria.`);
    pool = null;
    isConnected = false;
  }
}

export async function closeDatabase(): Promise<void> {
  const current = pool;
  const empresas = [...basesEmpresas.values()];
  basesEmpresas = new Map();
  empresasCompartidas.clear();
  pool = null;
  isConnected = false;
  rutasPersistentes = false;
  conexionServidor?.release(true);
  conexionServidor = undefined;
  await Promise.all([current?.end(), ...empresas.map(empresa => empresa.end())]);
}

export function setPostgresPool(customPool: Pool | any, connected = true) {
  if (env.NODE_ENV !== 'test') throw new Error('El reemplazo de PostgreSQL solo está disponible en pruebas.');
  pool = customPool;
  isConnected = connected && customPool !== null;
  rutasPersistentes = false;
}

// Preparar solo la primera empresa activa por ventana. No abrir conexiones
// adicionales para todas las empresas del estudio al iniciar el proceso.
let proximaPreparacion = 0;
function prepararConexiones(destino: Pool) {
  if (process.env.ATLOB_PILOTO_WEB !== '1' || destino === pool ||
      Date.now() < proximaPreparacion || destino.waitingCount || destino.totalCount >= 3) return;
  proximaPreparacion = Date.now() + 210000;
  const faltan = 3 - destino.totalCount;
  for (let i = 0; i < faltan; i++) {
    // Sin contexto de usuario ni consultas de negocio. El pool impone el limite.
    void destino.connect().then(client => client.release(), () => {
      proximaPreparacion = Date.now() + 65000;
    });
  }
}

async function transaction<T>(empresaId: string | undefined, userId: string | undefined, action: (client: PoolClient) => Promise<T>, opciones?: OpcionesTransaccion): Promise<T> {
  const compartida = consultasTransaccionales.getStore();
  if (empresaId && compartida?.empresaId === empresaId && (!userId || compartida.userId === userId)) {
    if (!compartida.activa) throw new Error('TRANSACCION_FINALIZADA');
    try { return await action(compartida.cliente); }
    catch(error) { compartida.fallo = error; throw error; }
  }
  if (!pool || !isConnected) {
    if (env.NODE_ENV !== 'production' && process.env.EMPRESA_DATABASE_CONFIG === undefined) return transaccionActivaStorage.run(true, () => action({} as PoolClient));
    throw new Error('DATABASE_NO_DISPONIBLE');
  }
  const destino = (await resolverPool(empresaId))!;
  const client = await destino.connect();
  if (empresaId) prepararConexiones(destino);
  const consultas = opciones?.reutilizarConsultas ? { cliente: client, activa: true, empresaId, userId: contexto.getStore()?.userId ?? userId, fallo: undefined as unknown } : undefined;
  try {
    await client.query('BEGIN');
    if (empresaId) await establecerContextoEmpresa(client, empresaId, userId, true);
    else if (userId) await establecerContextoUsuario(client, userId);
    const actor = contexto.getStore()?.userId ?? userId;
    if (destino !== pool && actor && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(actor)) {
      await prepararActoresEmpresa(client, [actor]);
    }
    const result = await transaccionActivaStorage.run(true, () => consultasTransaccionales.run(consultas, () => action(client)));
    if (consultas?.fallo) throw consultas.fallo;
    if (consultas) consultas.activa = false;
    await client.query('COMMIT');
    return result;
  } catch (error) {
    if (consultas) consultas.activa = false;
    await client.query('ROLLBACK');
    // Dos puestos pueden superar la validación previa antes del primer COMMIT.
    const conflicto = error as { code?: string; constraint?: string } | null;
    if (conflicto?.code === '23505') {
      if (conflicto.constraint === 'uq_compra_documento') {
        throw new Error('COMPROBANTE_DUPLICADO: Ya existe una compra con ese proveedor, tipo, serie y número. Actualice el registro de compras.');
      }
      if (conflicto.constraint === 'uq_venta_documento') {
        throw new Error('COMPROBANTE_DUPLICADO: Ya existe una venta con ese tipo, serie y número. Actualice el registro de ventas.');
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

export const db: DatabaseService = {
  isPostgresConnected: () => isConnected && pool !== null,
  async query<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>> {
    const consultas = consultasTransaccionales.getStore();
    if (consultas) {
      if (!consultas.activa) throw new Error('TRANSACCION_FINALIZADA');
      return consultas.cliente.query<T>(text, params);
    }
    if (!pool || !isConnected) {
      if (env.NODE_ENV !== 'production' && process.env.EMPRESA_DATABASE_CONFIG === undefined) {
        return { rows: [] as T[], rowCount: 0, command: '', oid: 0, fields: [] };
      }
      throw new Error('DATABASE_NO_DISPONIBLE');
    }
    const actual = contexto.getStore();
    if (actual) return transaction(actual.empresaId, actual.userId, client => client.query<T>(text, params));
    return pool.query<T>(text, params);
  },
  async getClient(empresaId?: string): Promise<PoolClient> {
    if (!pool || !isConnected) {
      if (env.NODE_ENV !== 'production' && process.env.EMPRESA_DATABASE_CONFIG === undefined) {
        return {
          query: async () => ({ rows: [], rowCount: 0, command: '', oid: 0, fields: [] }),
          release: () => {}
        } as unknown as PoolClient;
      }
      throw new Error('DATABASE_NO_DISPONIBLE');
    }
    const contextoEmpresa = contexto.getStore()?.empresaId;
    if (empresaId && contextoEmpresa && empresaId !== contextoEmpresa) throw new Error('CONTEXTO_EMPRESA_INCOMPATIBLE');
    return (await resolverPool(empresaId ?? contextoEmpresa))!.connect();
  },
  async queryControl<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>> {
    const actual = contexto.getStore();
    if (actual) return transaction(undefined, actual.userId, client => client.query<T>(text, params));
    return this.query<T>(text, params);
  },
  async getControlClient() {
    if (!pool || !isConnected) throw new Error('DATABASE_NO_DISPONIBLE');
    return pool.connect();
  },
  withTenantAndEmpresa: (userId, empresaId, action, opciones) => opciones?.reutilizarConsultas
    ? conContextoEmpresa(empresaId, userId, () => transaction(empresaId, userId, action, opciones))
    : transaction(empresaId, userId, action),
  withEmpresaTransaction: (empresaId, action) => transaction(empresaId, undefined, action),
  withUsuarioTransaction: (userId, action) => transaction(undefined, userId, action)
};
