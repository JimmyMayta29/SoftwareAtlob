-- Los identificadores internos y sus referencias en asientos, nóminas y reglas se conservan.
CREATE FUNCTION numerar_centros_por_area(empresa uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  nuevo text[]; filas uuid[];
BEGIN
  SELECT array_agg(c.id ORDER BY c.id),array_agg(m.codigo ORDER BY c.id)
    INTO filas,nuevo
  FROM centros_costo c JOIN (
    SELECT clave,anterior,codigo FROM (VALUES
      ('ADMINISTRACION','ADMINISTRACION','10'),('VENTAS','VENTAS','20'),('PRODUCCION','PRODUCCION','30'),
      ('COBRANZAS','COBRANZAS','40'),('PENDIENTE','PENDIENTE','90'),
      ('CCG-10','10','01'),('CCG-20','20','02'),('CCG-30','30','03'),('CCG-40','40','04')
    ) g(clave,anterior,codigo)
    UNION ALL
    SELECT d.codigo,d.codigo_visible,lpad((p.codigo_visible::integer/10)::text,2,'0')||substring(d.codigo_visible from 3)
    FROM centros_costo d JOIN centros_costo p ON p.empresa_id=d.empresa_id AND p.id=d.superior_id
    WHERE d.empresa_id=empresa AND p.codigo IN ('CCG-10','CCG-20','CCG-30','CCG-40')
      AND p.codigo='CCG-'||p.codigo_visible AND split_part(d.codigo_visible,'.',1)=p.codigo_visible
      AND d.codigo_visible ~ '^[0-9]{2}\.[0-9]+$'
  ) m ON m.clave=c.codigo AND m.anterior=coalesce(c.codigo_visible,c.codigo) WHERE c.empresa_id=empresa;
  IF filas IS NULL THEN RETURN; END IF;
  -- Una numeración personalizada tiene prioridad y se conserva si ocupa un código de la plantilla.
  IF EXISTS (SELECT 1 FROM centros_costo c WHERE c.empresa_id=empresa AND NOT c.id=ANY(filas)
             AND coalesce(c.codigo_visible,c.codigo)=ANY(nuevo)) THEN RETURN; END IF;
  UPDATE centros_costo c SET codigo_visible='@'||left(replace(c.id::text,'-',''),19)
    WHERE c.empresa_id=empresa AND c.id=ANY(filas);
  UPDATE centros_costo c SET codigo_visible=v.codigo FROM unnest(filas,nuevo) v(id,codigo)
    WHERE c.empresa_id=empresa AND c.id=v.id;
END $$;
SELECT numerar_centros_por_area(id) FROM empresas;
