import { apiClient } from './client';
import type { AsientoContable } from '../types';

export interface DetalleDto {
  id?: string;
  linea: number;
  cuentaId: string;
  cuentaCodigo?: string;
  cuentaNombre?: string;
  anexoId?: string | null;
  anexoNumero?: string | null;
  anexoRazonSocial?: string | null;
  debe: number;
  haber: number;
  debeMe?: number;
  haberMe?: number;
  docTipo?: string | null;
  docSerie?: string | null;
  docNumero?: string | null;
  fechaVencimiento?: string | null;
  glosaLinea?: string | null;
}

export interface AsientoDto {
  id: string;
  empresaId: string;
  periodoId: string;
  periodoCodigo?: string;
  subdiarioId: string;
  subdiarioCodigo?: string;
  subdiarioNombre?: string;
  numero: string | null;
  fecha: string;
  glosa: string;
  moneda: 'PEN' | 'USD';
  tipoCambio: number;
  estado: 'BORRADOR' | 'CONTABILIZADO' | 'ANULADO';
  cuo?: string | null;
  origen: string;
  asientoExtornoId?: string | null;
  motivoAnulacion?: string | null;
  version: number;
  totalDebe?: number;
  totalHaber?: number;
  lineasCount?: number;
  createdAt: string;
  detalles?: DetalleDto[];
}

type AsientoLibroDiarioDto = Pick<AsientoContable, 'id' | 'empresaId' | 'periodo' | 'subdiario' | 'fecha' | 'moneda' | 'cuo' | 'estado' | 'items' | 'totalDebe' | 'totalHaber' | 'cuadrado'> & {
  asientoNumero: string;
  glosa: string;
  origen: string;
  tipoCambio: number | string;
};

export type OrigenAuditoria = 'OPERATIVA' | 'ENCADENADA';
export type FiltroOrigenAuditoria = 'TODOS' | OrigenAuditoria;

export interface RegistroAuditoriaDto {
  id: string;
  tenantId?: string | null;
  empresaId?: string;
  usuarioId?: string;
  usuarioEmail?: string | null;
  tablaAfectada: string;
  registroId: string;
  accion: string;
  datosAnteriores?: unknown;
  datosNuevos?: unknown;
  direccionIp?: string | null;
  userAgent?: string | null;
  createdAt?: string;
  origen?: OrigenAuditoria;
  hashActual?: string | null;
  hashAnterior?: string | null;
}

export interface ValidacionPreCierreDto {
  id: string;
  control: string;
  modulo: string;
  estado: 'OK' | 'OBSERVADO' | 'NO_APLICA' | 'SIN_VERIFICAR';
  detalle: string;
}

export interface PreCierreDto {
  id: string;
  codigoPeriodo: string;
  estado: 'ABIERTO' | 'CERRADO' | 'BLOQUEADO_AUDITORIA';
  permisos: { cerrar: boolean; reabrir: boolean };
  validaciones: ValidacionPreCierreDto[];
}

export interface PeriodoDto extends Pick<PreCierreDto, 'id' | 'codigoPeriodo' | 'estado'> {
  anio: number;
  mes: number;
  fechaCierre?: string | null;
}

export const asientosApi = {
  async listar(empresaId: string, params: Record<string, any> = {}): Promise<{ data: AsientoDto[]; total: number; page: number; totalPages: number }> {
    const res: any = await apiClient.get(`/empresas/${empresaId}/asientos`, { params });
    return res.data;
  },

  async obtener(id: string): Promise<AsientoDto> {
    const res: any = await apiClient.get(`/asientos/${id}`);
    return res.data;
  },

  async crear(empresaId: string, data: any): Promise<AsientoDto> {
    const res: any = await apiClient.post(`/empresas/${empresaId}/asientos`, data);
    return res.data;
  },

  async actualizar(id: string, data: any): Promise<AsientoDto> {
    const res: any = await apiClient.put(`/asientos/${id}`, data);
    return res.data;
  },

  async contabilizar(id: string): Promise<AsientoDto> {
    const res: any = await apiClient.post(`/asientos/${id}/contabilizar`);
    return res.data;
  },

  async anular(id: string, motivo: string): Promise<{ asientoOriginalId: string; extornoId: string; estado: string }> {
    const res: any = await apiClient.post(`/asientos/${id}/anular`, { motivo });
    return res.data;
  },

  async duplicar(id: string): Promise<AsientoDto> {
    const res: any = await apiClient.post(`/asientos/${id}/duplicar`);
    return res.data;
  },

  async previsualizar(empresaId: string, data: any) {
    const res: any = await apiClient.post(`/empresas/${empresaId}/contabilizacion/previsualizar`, data);
    return res.data;
  },

  async listarPeriodos(empresaId: string, anio = 2026): Promise<PeriodoDto[]> {
    const res = await apiClient.get<unknown, { data: PeriodoDto[] }>(`/empresas/${empresaId}/periodos`, { params: { anio } });
    return res.data;
  },

  async obtenerPreCierre(empresaId: string, periodo: string): Promise<PreCierreDto> {
    const res = await apiClient.get<unknown, { data: PreCierreDto }>(`/empresas/${empresaId}/periodos/${periodo}/pre-cierre`);
    return res.data;
  },

  async cerrarPeriodo(periodoId: string) {
    const res: any = await apiClient.post(`/periodos/${periodoId}/cerrar`);
    return res.data;
  },

  async reabrirPeriodo(periodoId: string, motivo: string) {
    const res: any = await apiClient.post(`/periodos/${periodoId}/reabrir`, { motivo });
    return res.data;
  },

  async listarAuditoria(
    empresaId: string,
    limit = 50,
    origen: FiltroOrigenAuditoria = 'TODOS'
  ): Promise<RegistroAuditoriaDto[]> {
    const res: any = await apiClient.get(`/empresas/${empresaId}/auditoria`, {
      params: { limit, origen },
    });
    return res.data;
  },

  async obtenerLibroDiario(empresaId: string, params: Record<string, any> = {}): Promise<{ asientos: AsientoLibroDiarioDto[] }> {
    const res: any = await apiClient.get(`/empresas/${empresaId}/libro-diario`, { params });
    return res.data;
  }
};
