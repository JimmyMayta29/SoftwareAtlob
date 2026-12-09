CREATE TABLE IF NOT EXISTS almacenamiento_empresas (
    empresa_id UUID PRIMARY KEY REFERENCES empresas(id) ON DELETE CASCADE,
    variable_entorno TEXT NOT NULL UNIQUE CHECK (variable_entorno ~ '^EMPRESA_DATABASE_URL_[A-Z0-9_]+$'),
    estado TEXT NOT NULL CHECK (estado IN ('PREPARANDO_MIGRACION', 'PREPARANDO_RESTAURACION', 'ACTIVO')),
    usuario_id UUID REFERENCES usuarios_estudio(id) ON DELETE SET NULL,
    registrado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
