import {apiClient} from './client';
import type {EntradaNotaEstado,NotaEstadoFinanciero} from '../types/notasEstados';
export const notasEstadosApi={
 async listar(empresa:string,periodo:string):Promise<NotaEstadoFinanciero[]>{const r:any=await apiClient.get(`/empresas/${empresa}/notas-estados-financieros`,{params:{periodo}});if(!r.success||!Array.isArray(r.data))throw Error('RESPUESTA_NOTAS_INVALIDA');return r.data;},
 async guardar(empresa:string,nota:EntradaNotaEstado):Promise<NotaEstadoFinanciero>{const r:any=await apiClient.post(`/empresas/${empresa}/notas-estados-financieros`,nota);return r.data;},
 async eliminar(empresa:string,id:string,version:number){const r:any=await apiClient.delete(`/empresas/${empresa}/notas-estados-financieros/${id}`,{params:{version}});return r.data;}
};
