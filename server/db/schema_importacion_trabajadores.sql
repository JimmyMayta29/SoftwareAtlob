CREATE TABLE lotes_importacion_trabajadores (
    id UUID PRIMARY KEY,
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    usuario_id UUID REFERENCES usuarios_estudio(id) ON DELETE SET NULL,
    insertados INTEGER NOT NULL DEFAULT 0,
    actualizados INTEGER NOT NULL DEFAULT 0,
    omitidos INTEGER NOT NULL DEFAULT 0,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revertido_en TIMESTAMPTZ,
    UNIQUE (empresa_id, id)
);

ALTER TABLE lotes_importacion_trabajadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE lotes_importacion_trabajadores FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_atlob ON lotes_importacion_trabajadores
    USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
    WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

ALTER TABLE trabajadores ADD COLUMN lote_importacion_id UUID,
    ADD CONSTRAINT trabajadores_lote_importacion_empresa_fk
        FOREIGN KEY (empresa_id, lote_importacion_id)
        REFERENCES lotes_importacion_trabajadores (empresa_id, id);
CREATE INDEX idx_trabajadores_lote_importacion ON trabajadores (empresa_id, lote_importacion_id)
    WHERE lote_importacion_id IS NOT NULL;
