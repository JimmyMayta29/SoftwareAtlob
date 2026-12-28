import { useQuery } from '@tanstack/react-query';
import { pcgeApi } from '../api/pcgeApi';

export function useDestinoPendiente(empresaId: string) {
  return useQuery({
    queryKey: ['destinoPendiente', empresaId],
    staleTime: 60_000,
    queryFn: async () => {
      const plan = await pcgeApi.obtenerPlanCuentas(empresaId, {busqueda:'911', elemento:'9'});
      return plan.cuentas.some(c => c.codigo === '911' && c.permiteMovimiento && !c.esInactiva &&
        c.nombre === 'Gastos de operación pendientes de distribución');
    }
  }).data;
}
