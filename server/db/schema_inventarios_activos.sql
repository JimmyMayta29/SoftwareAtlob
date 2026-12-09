ALTER TABLE activos_fijos
  ADD COLUMN marca VARCHAR(80),
  ADD COLUMN modelo VARCHAR(80),
  ADD COLUMN serie_placa VARCHAR(80),
  ADD CONSTRAINT activos_fijos_empresa_id_id_key UNIQUE (empresa_id, id);

ALTER TABLE articulos_kardex ADD COLUMN establecimiento VARCHAR(4);

CREATE TABLE depreciaciones_activos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  activo_id UUID NOT NULL,
  asiento_id UUID NOT NULL,
  periodo CHAR(7) NOT NULL,
  importe_financiero NUMERIC(14,2) NOT NULL CHECK (importe_financiero >= 0),
  importe_tributario NUMERIC(14,2) NOT NULL CHECK (importe_tributario >= 0),
  UNIQUE (empresa_id, activo_id, asiento_id),
  FOREIGN KEY (empresa_id, activo_id) REFERENCES activos_fijos(empresa_id, id) ON DELETE CASCADE,
  FOREIGN KEY (empresa_id, asiento_id) REFERENCES asientos(empresa_id, id) ON DELETE CASCADE
);
CREATE INDEX depreciaciones_activos_periodo ON depreciaciones_activos (empresa_id, periodo);
CREATE POLICY aislamiento_atlob ON depreciaciones_activos
  USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);
ALTER TABLE depreciaciones_activos ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
