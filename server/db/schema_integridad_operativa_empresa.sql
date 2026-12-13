-- Las nuevas referencias operativas deben pertenecer a la misma empresa.
-- Se aplica después de la migración original, sin reescribir su huella.
DO $integridad_empresa$
DECLARE
    tabla TEXT;
    forzadas TEXT[];
    relacion RECORD;
BEGIN
    SELECT ARRAY(SELECT relname::text FROM pg_class
      WHERE relnamespace='public'::regnamespace AND relforcerowsecurity
        AND relname IN ('centros_costo','asientos','movimientos_tesoreria',
          'comprobantes_compra','comprobantes_venta','cajas_chicas',
          'rendiciones_caja_chica','reglas_proveedor_sire','sire_conciliacion_lineas')
      ORDER BY relname) INTO forzadas;
    FOREACH tabla IN ARRAY forzadas LOOP
        EXECUTE format('ALTER TABLE public.%I NO FORCE ROW LEVEL SECURITY',tabla);
    END LOOP;

    FOREACH tabla IN ARRAY ARRAY['centros_costo','asientos','movimientos_tesoreria','comprobantes_compra','comprobantes_venta'] LOOP
        EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON public.%I(empresa_id,id)',
          'uq_operativa_'||tabla,tabla);
    END LOOP;

    FOR relacion IN SELECT * FROM (VALUES
      ('reglas_proveedor_sire','centro_costo_id','centros_costo'),
      ('cajas_chicas','movimiento_apertura_id','movimientos_tesoreria'),
      ('rendiciones_caja_chica','asiento_gasto_id','asientos'),
      ('sire_conciliacion_lineas','compra_sistema_id','comprobantes_compra'),
      ('sire_conciliacion_lineas','venta_sistema_id','comprobantes_venta'),
      ('sire_conciliacion_lineas','asiento_ajuste_id','asientos'),
      ('sire_conciliacion_lineas','asiento_extorno_id','asientos')
    ) AS r(hija,columna,padre) LOOP
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I',
          relacion.hija,relacion.hija||'_'||relacion.columna||'_fkey');
        EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY(empresa_id,%I) REFERENCES public.%I(empresa_id,id) NOT VALID',
          relacion.hija,relacion.hija||'_'||relacion.columna||'_fkey',relacion.columna,relacion.padre);
        EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I',
          relacion.hija,relacion.hija||'_'||relacion.columna||'_fkey');
    END LOOP;

    FOREACH tabla IN ARRAY forzadas LOOP
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',tabla);
    END LOOP;
END;
$integridad_empresa$;
