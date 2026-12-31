ALTER TABLE activos_fijos
  ADD COLUMN depreciable BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN fecha_corte_depreciacion_inicial DATE,
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0);
