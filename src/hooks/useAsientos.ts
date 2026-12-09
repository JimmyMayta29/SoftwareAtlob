import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  asientosApi,
  AsientoDto,
  FiltroOrigenAuditoria,
  RegistroAuditoriaDto,
} from '../api/asientosApi';

export function useAsientosList(empresaId: string, filtros: Record<string, any> = {}) {
  return useQuery({
    queryKey: ['asientos', empresaId, filtros],
    queryFn: () => asientosApi.listar(empresaId, filtros),
    enabled: !!empresaId,
    staleTime: 1000 * 30, // 30s
  });
}

export function useAsiento(id?: string) {
  return useQuery<AsientoDto>({
    queryKey: ['asiento', id],
    queryFn: () => asientosApi.obtener(id!),
    enabled: !!id,
  });
}

export function useCrearAsiento(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => asientosApi.crear(empresaId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
    }
  });
}

export function useActualizarAsiento(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => asientosApi.actualizar(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
      queryClient.invalidateQueries({ queryKey: ['asiento'] });
    }
  });
}

export function useContabilizarAsiento(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => asientosApi.contabilizar(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
    }
  });
}

export function useAnularAsiento(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) => asientosApi.anular(id, motivo),
    onSuccess: () => {
      for (const consulta of ['asientos', 'movimientosTesoreria', 'cuentasFinancieras',
        'cuentasPorCobrar', 'cuentasPorPagar', 'flujoCaja', 'flujoCajaProyectado']) {
        queryClient.invalidateQueries({ queryKey: [consulta, empresaId] });
      }
    }
  });
}

export function useDuplicarAsiento(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => asientosApi.duplicar(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
    }
  });
}

export function usePeriodosList(empresaId: string, anio = 2026) {
  return useQuery({
    queryKey: ['periodos', empresaId, anio],
    queryFn: () => asientosApi.listarPeriodos(empresaId, anio),
    enabled: !!empresaId,
  });
}

export function usePreCierre(empresaId: string | null, periodo: string) {
  return useQuery({
    queryKey: ['periodos', empresaId, periodo, 'pre-cierre'],
    queryFn: () => asientosApi.obtenerPreCierre(empresaId!, periodo),
    enabled: !!empresaId && /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo),
    retry: false,
  });
}

export function useCerrarPeriodo(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (periodoId: string) => asientosApi.cerrarPeriodo(periodoId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['periodos', empresaId] })
  });
}

export function useReabrirPeriodo(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ periodoId, motivo }: { periodoId: string; motivo: string }) => 
      asientosApi.reabrirPeriodo(periodoId, motivo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['periodos', empresaId] })
  });
}

export function useAuditoriaList(
  empresaId: string,
  origen: FiltroOrigenAuditoria = 'TODOS',
  limit = 100
) {
  return useQuery<RegistroAuditoriaDto[]>({
    queryKey: ['auditoria', empresaId, origen, limit],
    queryFn: () => asientosApi.listarAuditoria(empresaId, limit, origen),
    enabled: !!empresaId,
  });
}
