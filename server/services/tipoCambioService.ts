import { db } from '../config/database';
import { auditoriaChainService } from './auditoriaChainService';
import { validarFechaConsulta } from './consultaTipoCambio';
export interface TipoCambioDTO {
  id?: string; fecha: string; compra: number; venta: number;
  fuente: 'SUNAT' | 'SBS' | 'MANUAL'; createdAt?: string;
}
// Fixtures aislados; las operaciones reales siempre requieren PostgreSQL.
export const TIPOS_CAMBIO_MEMORIA = new Map<string, TipoCambioDTO>();
function memoriaDePrueba(): boolean {
  if (db.isPostgresConnected()) return false;
  if (process.env.NODE_ENV === 'test') return true;
  throw new Error('DATABASE_NO_DISPONIBLE: Los tipos de cambio requieren PostgreSQL.');
}
function dto(fila: any): TipoCambioDTO {
  return { id: fila.id, fecha: fila.fecha, compra: Number(fila.compra), venta: Number(fila.venta), fuente: fila.fuente, createdAt: fila.created_at };
}
const columnas = "id, to_char(fecha, 'YYYY-MM-DD') as fecha, compra::numeric, venta::numeric, fuente, created_at";
export const tipoCambioService = {
  async obtenerPorFecha(fecha: string): Promise<TipoCambioDTO | null> {
    if (!validarFechaConsulta(fecha)) throw new Error('FECHA_INVALIDA: Ingrese una fecha válida.');
    if (memoriaDePrueba()) { const valor = TIPOS_CAMBIO_MEMORIA.get(fecha); return valor ? { ...valor } : null; }
    const resultado = await db.query(`SELECT ${columnas} FROM tipos_cambio WHERE fecha = $1 LIMIT 1`, [fecha]);
    return resultado.rows[0] ? dto(resultado.rows[0]) : null;
  },
  async obtenerVigente(fechaReferencia?: string): Promise<TipoCambioDTO | null> {
    const fecha = fechaReferencia ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
    if (!validarFechaConsulta(fecha)) throw new Error('FECHA_INVALIDA: Ingrese una fecha válida.');
    if (memoriaDePrueba()) return [...TIPOS_CAMBIO_MEMORIA.values()].filter(tc => tc.fecha <= fecha).sort((a, b) => b.fecha.localeCompare(a.fecha))[0] ?? null;
    const resultado = await db.query(`SELECT ${columnas} FROM tipos_cambio WHERE fecha <= $1 ORDER BY fecha DESC LIMIT 1`, [fecha]);
    return resultado.rows[0] ? dto(resultado.rows[0]) : null;
  },
  async guardar(input: { fecha: string; compra: number; venta: number; fuente?: 'SUNAT' | 'SBS' | 'MANUAL'; usuarioId?: string }): Promise<TipoCambioDTO> {
    const { fecha, compra, venta, usuarioId } = input;
    const fuente = input.fuente || 'MANUAL';
    if (!validarFechaConsulta(fecha)) throw new Error('FECHA_INVALIDA: Ingrese una fecha válida.');
    if (!Number.isFinite(compra) || compra <= 0) throw new Error('TIPO_CAMBIO_COMPRA_INVALIDO: La compra debe ser positiva y finita.');
    if (!Number.isFinite(venta) || venta <= 0) throw new Error('TIPO_CAMBIO_VENTA_INVALIDO: La venta debe ser positiva y finita.');
    if (!['SUNAT', 'SBS', 'MANUAL'].includes(fuente)) throw new Error('FUENTE_INVALIDA: La fuente permitida es SUNAT, SBS o MANUAL.');
    let valor: TipoCambioDTO = { fecha, compra: Math.round(compra * 10000) / 10000, venta: Math.round(venta * 10000) / 10000, fuente };
    if (valor.compra <= 0 || valor.venta <= 0) throw new Error('TIPO_CAMBIO_INVALIDO: El importe es demasiado pequeño.');
    if (memoriaDePrueba()) TIPOS_CAMBIO_MEMORIA.set(fecha, { ...valor });
    else {
      const resultado = await db.query(`INSERT INTO tipos_cambio (fecha, compra, venta, fuente) VALUES ($1, $2, $3, $4)
        ON CONFLICT (fecha) DO UPDATE SET compra = EXCLUDED.compra, venta = EXCLUDED.venta, fuente = EXCLUDED.fuente RETURNING ${columnas}`,
        [fecha, valor.compra, valor.venta, fuente]);
      if (!resultado.rows[0]) throw new Error('TIPO_CAMBIO_NO_GUARDADO');
      valor = dto(resultado.rows[0]);
    }
    if (usuarioId) {
      try { await auditoriaChainService.registrar({ empresaId: '00000000-0000-0000-0000-000000000001', usuarioId,
        accion: 'GUARDAR_TIPO_CAMBIO', tablaAfectada: 'tipos_cambio', registroId: valor.id || fecha,
        datosNuevos: { fecha, compra: valor.compra, venta: valor.venta, fuente } }); } catch { /* El registro de auditoría gestiona su propio diagnóstico. */ }
    }
    return valor;
  },
  async listar(limite = 30): Promise<TipoCambioDTO[]> {
    if (!Number.isInteger(limite) || limite < 1 || limite > 3660) throw new Error('LIMITE_INVALIDO');
    if (memoriaDePrueba()) return [...TIPOS_CAMBIO_MEMORIA.values()].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, limite);
    const resultado = await db.query(`SELECT ${columnas} FROM tipos_cambio ORDER BY fecha DESC LIMIT $1`, [limite]);
    return resultado.rows.map(dto);
  },
};
