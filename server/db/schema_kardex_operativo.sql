CREATE TABLE lotes_importacion_articulos_kardex (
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

ALTER TABLE lotes_importacion_articulos_kardex ENABLE ROW LEVEL SECURITY;
ALTER TABLE lotes_importacion_articulos_kardex FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_atlob ON lotes_importacion_articulos_kardex
    USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
    WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

ALTER TABLE articulos_kardex ADD COLUMN lote_importacion_id UUID,
    ADD CONSTRAINT articulos_kardex_lote_importacion_empresa_fk
        FOREIGN KEY (empresa_id, lote_importacion_id)
        REFERENCES lotes_importacion_articulos_kardex (empresa_id, id);
CREATE INDEX idx_articulos_kardex_lote_importacion ON articulos_kardex (empresa_id, lote_importacion_id)
    WHERE lote_importacion_id IS NOT NULL;

ALTER TABLE articulos_kardex DROP CONSTRAINT uq_articulos_kardex_empresa_codigo,
  ALTER COLUMN establecimiento SET DEFAULT '0000',
  ADD COLUMN ficha jsonb NOT NULL DEFAULT '{}';
CREATE UNIQUE INDEX articulo_por_almacen ON articulos_kardex
  (empresa_id,codigo_producto,COALESCE(establecimiento,'0000'));
CREATE UNIQUE INDEX barras_por_almacen ON articulos_kardex
  (empresa_id,(ficha->>'barras'),COALESCE(establecimiento,'0000')) WHERE ficha->>'barras' IS NOT NULL;

-- El folio de negocio se conserva al restaurar con nuevas claves primarias.
ALTER TABLE movimientos_kardex ADD COLUMN folio uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN clave text, ADD COLUMN datos jsonb NOT NULL DEFAULT '{}',
  ADD UNIQUE (empresa_id,folio);
CREATE UNIQUE INDEX kardex_solicitud ON movimientos_kardex (empresa_id,clave) WHERE clave IS NOT NULL;
CREATE INDEX kardex_mes ON movimientos_kardex (empresa_id,periodo,producto_id,fecha,created_at);
CREATE INDEX kardex_documento ON movimientos_kardex (empresa_id,(datos->>'documento'));
CREATE INDEX kardex_origen ON movimientos_kardex (empresa_id,(datos->>'origen'));
CREATE INDEX kardex_traza ON movimientos_kardex (empresa_id,producto_id,(datos->>'traza'));
