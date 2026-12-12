import { apiClient } from './client';

export interface TipoCambioDTO {
  id?: string;
  fecha: string;
  compra: number;
  venta: number;
  fuente: 'SUNAT' | 'SBS' | 'MANUAL';
  createdAt?: string;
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

