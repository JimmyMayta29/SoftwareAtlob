import { codigoError } from '../utils/mensajeUsuario';
import { apiClient } from './client';

export interface TipoCambioDTO {
  id?: string;
  fecha: string;
  compra: number;
  venta: number;
  fuente: 'SUNAT' | 'SBS' | 'MANUAL';
  createdAt?: string;
}

export const fechaLima = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());

// El indicador es informativo. No guardar tasas ni cambiar el tipo de cambio de los comprobantes.
export async function consultarIndicador(fecha: string, consultar = () => tipoCambioApi.consultar(fecha, 'SUNAT')): Promise<TipoCambioDTO> {
  const guardado = await tipoCambioApi.obtenerVigente(fecha);
  if (guardado?.fecha === fecha) return guardado;
  try {
    const tc = await consultar();
    if (tc?.fecha !== fecha || tc.fuente !== 'SUNAT' || !Number.isFinite(tc.compra) ||
        !Number.isFinite(tc.venta) || tc.compra <= 0 || tc.venta <= 0) throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA');
    return tc;
  } catch (error) {
    if (guardado && guardado.fecha < fecha && error instanceof Error && codigoError(error).includes('CONSULTA_TC_NO_ENCONTRADO')) return guardado;
    throw error;
  }
}

export const tipoCambioApi = {
  consultar: async (fecha: string, fuente: 'SUNAT' | 'SBS'): Promise<TipoCambioDTO> => {
    const res: any = await apiClient.get('/tipo-cambio/consultar', { params: { fecha, fuente } });
    return res.data;
  },
  obtenerVigente: async (fecha?: string): Promise<TipoCambioDTO | null> => {
    const params = fecha ? { fecha } : {};
    const res: any = await apiClient.get<{ data: TipoCambioDTO | null }>('/tipo-cambio/vigente', { params });
    return res.data ?? null;
  },

  obtenerPorFecha: async (fecha: string): Promise<TipoCambioDTO | null> => {
    const res: any = await apiClient.get<{ data: TipoCambioDTO | null }>('/tipo-cambio', { params: { fecha } });
    return res.data ?? null;
  },

  guardar: async (datos: {
    fecha: string;
    compra: number;
    venta: number;
    fuente?: 'SUNAT' | 'SBS' | 'MANUAL';
  }): Promise<TipoCambioDTO> => {
    const res: any = await apiClient.post<{ data: TipoCambioDTO }>('/tipo-cambio', datos);
    return res.data;
  },

  listar: async (limite: number = 30): Promise<TipoCambioDTO[]> => {
    const res: any = await apiClient.get<{ data: TipoCambioDTO[] }>('/tipo-cambio', { params: { limite } });
    return res.data ?? [];
  }
};

