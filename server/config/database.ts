import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { env } from './env';
import { abrirBasesEmpresas } from './almacenamientoEmpresas';

type OpcionesTransaccion = { reutilizarConsultas?: boolean };

export interface DatabaseService {
  query<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>>;
  getClient(empresaId?: string): Promise<PoolClient>;
  isPostgresConnected(): boolean;
  withTenantAndEmpresa<T>(userId: string, empresaId: string, action: (client: PoolClient) => Promise<T>, opciones?: OpcionesTransaccion): Promise<T>;
  withEmpresaTransaction<T>(empresaId: string, action: (client: PoolClient) => Promise<T>): Promise<T>;
  withUsuarioTransaction<T>(userId: string, action: (client: PoolClient) => Promise<T>): Promise<T>;
  queryControl<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>>;
}

let pool: Pool | null = null;
let basesEmpresas = new Map<string, Pool>();
let isConnected = false;
export const contexto = new AsyncLocalStorage<{ empresaId?: string; userId: string }>();
export function obtenerContextoActual() { return contexto.getStore(); }

function resolverPool(empresaId?: string): Pool | null {
  if (!empresaId || !basesEmpresas.size) return pool;
  const destino = basesEmpresas.get(empresaId.toLowerCase());
  if (!destino) throw new Error('BASE_EMPRESA_NO_APROVISIONADA');
  return destino;
}

const transaccionActivaStorage = new AsyncLocalStorage<boolean>();
const consultasTransaccionales = new AsyncLocalStorage<{ cliente: PoolClient; activa: boolean } | undefined>();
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

export async function establecerContextoEmpresa(client: PoolClient, empresaId: string, userId?: string) {
  const actual = contexto.getStore();
  if (actual && ((actual.empresaId && actual.empresaId !== empresaId) || (userId && actual.userId !== userId))) {
    throw new Error('CONTEXTO_EMPRESA_INCOMPATIBLE');
  }
  const actor = actual?.userId ?? userId;
  if (actor) {
    await client.query(`SELECT set_config('app.current_empresa_id', $1, true), set_config('app.empresa_id', $1, true),
      set_config('app.current_user_id', $2, true), set_config('app.usuario_id', $2, true)`, [empresaId, actor]);
  } else {
    await client.query(`SELECT set_config('app.current_empresa_id', $1, true), set_config('app.empresa_id', $1, true),
      set_config('app.current_user_id', '', true), set_config('app.usuario_id', '', true)`, [empresaId]);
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
  const candidate = new Pool({ connectionString: currentDbUrl, max: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  candidate.on('error', () => { isConnected = false; });
  try {
    await candidate.query('SELECT 1');
    basesEmpresas = await abrirBasesEmpresas(candidate, process.env.EMPRESA_DATABASE_CONFIG);
    pool = candidate;
    isConnected = true;
  } catch (error) {
    await candidate.end();
    if (env.NODE_ENV === 'production' || process.env.NODE_ENV === 'production' || process.env.EMPRESA_DATABASE_CONFIG !== undefined) {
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
  pool = null;
  isConnected = false;
  await Promise.all([current?.end(), ...empresas.map(empresa => empresa.end())]);
}

export function setPostgresPool(customPool: Pool | any, connected = true) {
  if (env.NODE_ENV !== 'test') throw new Error('El reemplazo de PostgreSQL solo está disponible en pruebas.');
  pool = customPool;
  isConnected = connected && customPool !== null;
}

async function transaction<T>(empresaId: string | undefined, userId: string | undefined, action: (client: PoolClient) => Promise<T>, opciones?: OpcionesTransaccion): Promise<T> {
  if (!pool || !isConnected) {
    if (env.NODE_ENV !== 'production' && process.env.EMPRESA_DATABASE_CONFIG === undefined) return transaccionActivaStorage.run(true, () => action({} as PoolClient));
    throw new Error('DATABASE_NO_DISPONIBLE');
  }
  const client = await resolverPool(empresaId)!.connect();
  const consultas = opciones?.reutilizarConsultas ? { cliente: client, activa: true } : undefined;
  try {
    await client.query('BEGIN');
    if (empresaId) await establecerContextoEmpresa(client, empresaId, userId);
    else if (userId) await establecerContextoUsuario(client, userId);
    const result = await transaccionActivaStorage.run(true, () => consultasTransaccionales.run(consultas, () => action(client)));
    if (consultas) consultas.activa = false;
    await client.query('COMMIT');
    return result;
  } catch (error) {
    if (consultas) consultas.activa = false;
    await client.query('ROLLBACK');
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
    return resolverPool(empresaId ?? contextoEmpresa)!.connect();
  },
  async queryControl<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>> {
    const actual = contexto.getStore();
    if (actual) return transaction(undefined, actual.userId, client => client.query<T>(text, params));
    return this.query<T>(text, params);
  },
  withTenantAndEmpresa: (userId, empresaId, action, opciones) => opciones?.reutilizarConsultas
    ? conContextoEmpresa(empresaId, userId, () => transaction(empresaId, userId, action, opciones))
    : transaction(empresaId, userId, action),
  withEmpresaTransaction: (empresaId, action) => transaction(empresaId, undefined, action),
  withUsuarioTransaction: (userId, action) => transaction(undefined, userId, action)
};
