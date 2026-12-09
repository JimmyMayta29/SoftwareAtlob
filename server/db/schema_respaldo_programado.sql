CREATE TABLE IF NOT EXISTS respaldo_programacion (
    empresa_id UUID PRIMARY KEY REFERENCES empresas(id) ON DELETE CASCADE,
    usuario_id UUID NOT NULL REFERENCES usuarios_estudio(id) ON DELETE CASCADE,
    hora TIME NOT NULL,
    zona TEXT NOT NULL,
    clave_cifrada TEXT NOT NULL,
    proxima TIMESTAMPTZ NOT NULL,
    reintentar_desde TIMESTAMPTZ,
    ultima_ejecucion TIMESTAMPTZ,
    ultimo_resultado TEXT CHECK (ultimo_resultado IN ('COMPLETADO','ERROR'))
);
