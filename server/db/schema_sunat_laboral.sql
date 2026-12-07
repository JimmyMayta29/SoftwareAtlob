CREATE TABLE sunat_laboral_registros (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
 tipo text NOT NULL CHECK (tipo IN ('TREGISTRO','HONORARIOS')),
 periodo text NOT NULL,
 clave text NOT NULL,
 datos jsonb NOT NULL,
 contenido_hash text NOT NULL,
 revision_hash text,
 sincronizado_en timestamptz NOT NULL DEFAULT now(),
 UNIQUE (empresa_id,tipo,clave)
);
CREATE TABLE sunat_laboral_sincronizaciones (
 empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
 tipo text NOT NULL CHECK (tipo IN ('TREGISTRO','HONORARIOS')),
 periodo text NOT NULL,
 estado text NOT NULL,
 consultado_en timestamptz,
 proxima_consulta timestamptz NOT NULL,
 total integer NOT NULL DEFAULT 0,
 PRIMARY KEY (empresa_id,tipo,periodo)
);
ALTER TABLE sunat_laboral_registros ENABLE ROW LEVEL SECURITY;
ALTER TABLE sunat_laboral_registros FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_atlob ON sunat_laboral_registros
 USING (empresa_id = NULLIF(current_setting('app.empresa_id',true),'')::uuid)
 WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id',true),'')::uuid);
ALTER TABLE sunat_laboral_sincronizaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE sunat_laboral_sincronizaciones FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_atlob ON sunat_laboral_sincronizaciones
 USING (empresa_id = NULLIF(current_setting('app.empresa_id',true),'')::uuid)
 WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id',true),'')::uuid);
