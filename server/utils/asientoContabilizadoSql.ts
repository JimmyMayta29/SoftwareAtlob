// Los libros incluyen el asiento anulado y su extorno para que sus importes se compensen.
export const ASIENTO_CONTABILIZADO_SQL = `(a.estado = 'CONTABILIZADO' OR (
  a.estado = 'ANULADO' AND a.asiento_extorno_id IS NOT NULL
))`;
