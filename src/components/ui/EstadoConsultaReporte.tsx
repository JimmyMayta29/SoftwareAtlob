import React from 'react';
import { AvisoBanner } from './AvisoBanner';

interface ConsultaReporte {
  data: unknown;
  isSuccess: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
}

export function resolverEstadoConsultaReporte(empresaId: string, actual: ConsultaReporte, comparativa: ConsultaReporte) {
  const error = actual.isError ? actual.error : comparativa.isError ? comparativa.error : null;
  const listo = Boolean(empresaId && actual.isSuccess && comparativa.isSuccess
    && actual.data !== undefined && comparativa.data !== undefined
    && !actual.isFetching && !comparativa.isFetching && !actual.isError && !comparativa.isError);
  return { listo, error, comparativoFallido: !actual.isError && comparativa.isError,
    cargando: actual.isFetching || comparativa.isFetching };
}

export function MensajeConsultaReporte({ estado }: {
  estado: ReturnType<typeof resolverEstadoConsultaReporte>;
}) {
  return <div className="p-4"><AvisoBanner variante={estado.error ? 'error' : 'info'} role={estado.error ? 'alert' : 'status'}>
      {estado.error
        ? `No se pudo cargar ${estado.comparativoFallido ? 'el comparativo' : 'la información actual'}. ${(estado.error as Error)?.message || 'Revise la conexión e intente nuevamente.'}`
        : 'Consultando datos actuales y comparativos de la empresa. El reporte estará disponible al terminar.'}
    </AvisoBanner></div>;
}
