CREATE TABLE notas_estados_financieros (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
 periodo CHAR(7) NOT NULL CHECK(periodo ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 numero INTEGER NOT NULL CHECK(numero BETWEEN 1 AND 9999),
 titulo VARCHAR(160) NOT NULL CHECK(length(trim(titulo))>0),
 contenido TEXT NOT NULL CHECK(length(trim(contenido)) BETWEEN 1 AND 30000),
 cuentas TEXT[] NOT NULL DEFAULT '{}' CHECK(cardinality(cuentas)<=50),
 naturaleza VARCHAR(10) NOT NULL DEFAULT 'DEUDORA' CHECK(naturaleza IN('DEUDORA','ACREEDORA')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT uq_notas_estados_periodo_numero UNIQUE(empresa_id,periodo,numero)
);
ALTER TABLE notas_estados_financieros ENABLE ROW LEVEL SECURITY,FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_notas_estados ON notas_estados_financieros
 USING(empresa_id=NULLIF(current_setting('app.empresa_id',true),'')::uuid)
 WITH CHECK(empresa_id=NULLIF(current_setting('app.empresa_id',true),'')::uuid);
