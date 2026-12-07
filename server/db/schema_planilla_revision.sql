ALTER TABLE trabajadores ADD COLUMN IF NOT EXISTS construccion_json JSONB;
ALTER TABLE trabajadores DROP CONSTRAINT IF EXISTS trabajadores_regimen_laboral_check;
ALTER TABLE trabajadores ADD CONSTRAINT trabajadores_regimen_laboral_check
  CHECK (regimen_laboral IN ('GENERAL', 'MYPE_MICRO', 'MYPE_PEQUENA', 'CONSTRUCCION'));
ALTER TABLE planilla_lineas ADD COLUMN IF NOT EXISTS detalle_calculo_json JSONB NOT NULL DEFAULT '{}'::jsonb;
