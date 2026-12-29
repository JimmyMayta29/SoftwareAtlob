ALTER TABLE centros_costo
  ADD COLUMN tipo_centro text NOT NULL DEFAULT 'AREA' CHECK (tipo_centro IN ('AREA','GRUPO','DETALLE')),
  ADD COLUMN codigo_visible varchar(20),
  ADD COLUMN superior_id uuid REFERENCES centros_costo(id) ON DELETE RESTRICT,
  ADD COLUMN cuentas_origen text NOT NULL DEFAULT '',
  ADD COLUMN origen_regla text NOT NULL DEFAULT 'TODOS' CHECK (origen_regla IN ('TODOS','PLANILLA','HONORARIO','COMPRA')),
  ADD CONSTRAINT centro_costo_nivel CHECK (superior_id IS NULL OR tipo_centro='DETALLE');
CREATE UNIQUE INDEX centros_codigo_visible ON centros_costo(empresa_id,coalesce(codigo_visible,codigo));
CREATE INDEX centros_superior ON centros_costo(empresa_id,superior_id);

CREATE FUNCTION inicializar_estructura_centros(empresa uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM centros_costo WHERE empresa_id=empresa AND tipo_centro='GRUPO') THEN RETURN; END IF;
  INSERT INTO centros_costo(empresa_id,codigo,codigo_visible,descripcion,tipo_centro)
  SELECT empresa,'CCG-'||codigo,codigo,nombre,'GRUPO' FROM (VALUES
    ('10','Planillas'),('20','Recibos por honorarios'),('30','Gastos financieros'),
    ('40','Servicios y otros gastos')) AS grupos(codigo,nombre)
  WHERE NOT EXISTS (SELECT 1 FROM centros_costo c WHERE c.empresa_id=empresa AND (c.codigo='CCG-'||grupos.codigo OR coalesce(c.codigo_visible,c.codigo)=grupos.codigo))
  ON CONFLICT DO NOTHING;
  INSERT INTO centros_costo(empresa_id,codigo,codigo_visible,descripcion,tipo_centro,superior_id,cuentas_origen,origen_regla)
  SELECT empresa,'CCD-'||s.codigo,s.codigo,s.nombre,'DETALLE',p.id,s.cuentas,s.origen
  FROM (VALUES
    ('10.01','Remuneraciones','621','PLANILLA'),('10.02','Otras remuneraciones y beneficios','622,623,624,625,626,628,629','PLANILLA'),
    ('10.03','Seguridad y previsión social','627','PLANILLA'),('10.09','Otros gastos de planilla','62','PLANILLA'),
    ('20.01','Honorarios profesionales','63','HONORARIO'),('20.09','Otros honorarios registrados','62,64,65,66,67,68','HONORARIO'),
    ('30.01','Comisiones y servicios bancarios','6391','TODOS'),('30.02','Intereses','673','TODOS'),
    ('30.03','Diferencia de cambio','676','TODOS'),('30.09','Otros gastos financieros','67','TODOS'),
    ('40.01','Servicios de terceros','63','TODOS'),('40.02','Tributos','64','TODOS'),
    ('40.03','Otros gastos de gestión','65','TODOS'),('40.04','Valuación y deterioro','66,68','TODOS'),
    ('40.05','Gastos de personal fuera de planilla','62','TODOS')
  ) s(codigo,nombre,cuentas,origen)
  JOIN centros_costo p ON p.empresa_id=empresa AND p.codigo='CCG-'||split_part(s.codigo,'.',1) AND p.tipo_centro='GRUPO'
  WHERE NOT EXISTS (SELECT 1 FROM centros_costo c WHERE c.empresa_id=empresa AND coalesce(c.codigo_visible,c.codigo)=s.codigo)
  ON CONFLICT DO NOTHING;
END $$;

SELECT inicializar_estructura_centros(id) FROM empresas WHERE EXISTS
  (SELECT 1 FROM centros_costo c WHERE c.empresa_id=empresas.id)
  OR EXISTS (SELECT 1 FROM asientos a WHERE a.empresa_id=empresas.id);

-- Una línea tiene un solo subcódigo. Primero prevalece el origen específico y luego la cuenta más precisa.
CREATE FUNCTION subcodigo_gasto(empresa uuid, cuenta text, origen text)
RETURNS TABLE (id uuid,codigo text,descripcion text) LANGUAGE sql STABLE AS $$
  SELECT c.id,coalesce(c.codigo_visible,c.codigo)::text,c.descripcion::text
  FROM centros_costo c JOIN centros_costo p ON p.empresa_id=c.empresa_id AND p.id=c.superior_id
  CROSS JOIN LATERAL unnest(string_to_array(c.cuentas_origen,',')) AS prefijo(valor)
  WHERE c.empresa_id=empresa AND c.tipo_centro='DETALLE' AND c.is_active AND p.is_active
    AND (c.origen_regla='TODOS' OR c.origen_regla=origen) AND cuenta LIKE prefijo.valor||'%'
  ORDER BY (c.origen_regla<>'TODOS') DESC,length(prefijo.valor) DESC,c.id LIMIT 1
$$;
