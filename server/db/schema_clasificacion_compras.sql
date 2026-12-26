-- La clasificación de la tabla 30 es independiente del destino del crédito fiscal.
-- Las operaciones anteriores conservan la clasificación sin informar.
ALTER TABLE public.comprobantes_compra
  ADD COLUMN IF NOT EXISTS clasificacion_bienes CHAR(1)
  CHECK (clasificacion_bienes IN ('1','2','3','4','5'));
