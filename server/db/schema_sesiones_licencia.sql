ALTER TABLE licencia ADD COLUMN IF NOT EXISTS sesiones jsonb NOT NULL DEFAULT '{}'::jsonb;
