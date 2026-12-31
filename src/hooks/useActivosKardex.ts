import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { activosKardexApi } from '../api/activosKardexApi';

export function useActivosFijos(empresaId: string) {
  return useQuery({
    queryKey: ['activos-fijos', empresaId],
    queryFn: () => activosKardexApi.listarActivos(empresaId),
    enabled: !!empresaId
  });
}

export function useRegistroActivosDiario(empresaId: string, periodo: string) {
  return useQuery({
    queryKey: ['registro-activos-diario',empresaId,periodo],
    queryFn: () => activosKardexApi.registroActivosDesdeDiario(empresaId,periodo),
    enabled: Boolean(empresaId && /^\d{4}-(0\d|1[0-3])$/.test(periodo)), staleTime: 0,
  });
}

export function useActualizarActivoFijo(empresaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: {id: string; datos: Parameters<typeof activosKardexApi.actualizarActivo>[2]}) => activosKardexApi.actualizarActivo(empresaId,id,datos),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({queryKey:['activos-fijos',empresaId]}),
        qc.invalidateQueries({queryKey:['registro-activos-diario',empresaId]}),
        qc.invalidateQueries({queryKey:['depreciacion-periodo',empresaId]}),
      ]);
    },
  });
}

export function useRegistrarActivoFijo(empresaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (datos: Parameters<typeof activosKardexApi.registrarActivo>[1]) => activosKardexApi.registrarActivo(empresaId,datos),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['activos-fijos',empresaId] }),
        qc.invalidateQueries({ queryKey: ['registro-activos-diario',empresaId] }),
        qc.invalidateQueries({ queryKey: ['depreciacion-periodo',empresaId] })
      ]);
    }
  });
}

export function useCalcularDepreciacion(empresaId: string, periodo: string) {
  return useQuery({
    queryKey: ['depreciacion-periodo', empresaId, periodo],
    queryFn: () => activosKardexApi.calcularDepreciacion(empresaId, periodo),
    enabled: !!empresaId && !!periodo
  });
}

export function useGenerarAsientoDepreciacion(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (periodo: string) => activosKardexApi.generarAsientoDepreciacion(empresaId, periodo),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activos-fijos'] });
      queryClient.invalidateQueries({ queryKey: ['registro-activos-diario',empresaId] });
      queryClient.invalidateQueries({ queryKey: ['depreciacion-periodo'] });
      queryClient.invalidateQueries({ queryKey: ['asientos'] });
    }
  });
}

export function useKardexProductos(empresaId: string) {
  return useQuery({
    queryKey: ['kardex-productos', empresaId],
    queryFn: () => activosKardexApi.listarProductos(empresaId),
    enabled: !!empresaId
  });
}

export function useKardexTarjeta(empresaId: string, productoId?: string,periodo?:string,pagina=1) {
  return useQuery({
    queryKey: ['kardex-tarjeta', empresaId, productoId,periodo,pagina],
    queryFn: () => activosKardexApi.obtenerKardexProducto(empresaId, productoId!,periodo,pagina),
    enabled: !!empresaId && !!productoId
  });
}

export function useRegistrarProductoKardex(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => activosKardexApi.registrarProducto(empresaId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kardex-productos'] });
      queryClient.invalidateQueries({ queryKey: ['inventario',empresaId] });
    }
  });
}

export function useRegistrarMovimientoKardex(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => activosKardexApi.registrarMovimiento(empresaId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kardex-productos'] });
      queryClient.invalidateQueries({ queryKey: ['inventario',empresaId] });
      queryClient.invalidateQueries({ queryKey: ['kardex-tarjeta'] });
    }
  });
}

export function useGenerarAsientoCostoVentas(empresaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d:{periodo:string;propuesta:string}) => activosKardexApi.generarAsientoCostoVentas(empresaId,d.periodo,d.propuesta),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kardex-productos'] });
      queryClient.invalidateQueries({ queryKey: ['inventario',empresaId] });
      queryClient.invalidateQueries({ queryKey: ['asientos'] });
    }
  });
}

export function useProrrataIgv(empresaId: string, periodo: string) {
  return useQuery({
    queryKey: ['prorrata-igv', empresaId, periodo],
    queryFn: () => activosKardexApi.calcularProrrata(empresaId, periodo),
    enabled: !!empresaId && !!periodo
  });
}
