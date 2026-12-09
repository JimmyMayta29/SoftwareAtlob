// Los movimientos de tesorería anulados conservan el efecto original junto con el extorno.
export const ASIENTO_CONTABILIZADO_SQL = `(a.estado = 'CONTABILIZADO' OR (
  a.estado = 'ANULADO' AND a.asiento_extorno_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM movimientos_tesoreria m
    WHERE m.empresa_id = a.empresa_id AND m.asiento_id = a.id
      AND m.estado = 'ANULADO'
  )
))`;
