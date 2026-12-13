-- Cuentas por pagar de honorarios: el origen se enlaza desde el recibo persistente.
ALTER TABLE cuentas_por_pagar ALTER COLUMN comprobante_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_honorario_cartera ON recibos_honorarios(cuenta_por_pagar_id) WHERE cuenta_por_pagar_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS reglas_proveedor_sire(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),empresa_id UUID NOT NULL REFERENCES empresas(id),
 proveedor_ruc VARCHAR(15) NOT NULL,proveedor_razon_social TEXT NOT NULL DEFAULT '',
 destino_compra VARCHAR(12) NOT NULL CHECK(destino_compra IN('DESTINO_1','DESTINO_2','DESTINO_3','DESTINO_4')),
 cuenta_gasto VARCHAR(20) NOT NULL,centro_costo_id UUID REFERENCES centros_costo(id),
 forma_pago_default VARCHAR(20) NOT NULL DEFAULT 'CREDITO',aprobacion_automatica BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE(empresa_id,proveedor_ruc)
);
ALTER TABLE reglas_proveedor_sire ENABLE ROW LEVEL SECURITY,FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_operativo ON reglas_proveedor_sire USING(empresa_id=NULLIF(current_setting('app.empresa_id',true),'')::uuid)
 WITH CHECK(empresa_id=NULLIF(current_setting('app.empresa_id',true),'')::uuid);

ALTER TABLE cajas_chicas ADD COLUMN IF NOT EXISTS movimiento_apertura_id UUID REFERENCES movimientos_tesoreria(id);
ALTER TABLE rendiciones_caja_chica ADD COLUMN IF NOT EXISTS asiento_gasto_id UUID REFERENCES asientos(id);

-- Las instantáneas de líneas contienen valores de comparación; las referencias siguen en columnas.
ALTER TABLE sire_conciliacion_lineas ADD COLUMN IF NOT EXISTS datos_linea JSONB NOT NULL DEFAULT '{}';
ALTER TABLE sire_conciliacion_lineas ADD COLUMN IF NOT EXISTS compra_sistema_id UUID REFERENCES comprobantes_compra(id);
ALTER TABLE sire_conciliacion_lineas ADD COLUMN IF NOT EXISTS venta_sistema_id UUID REFERENCES comprobantes_venta(id);
ALTER TABLE sire_conciliacion_lineas ADD COLUMN IF NOT EXISTS asiento_ajuste_id UUID REFERENCES asientos(id);
ALTER TABLE sire_conciliacion_lineas ADD COLUMN IF NOT EXISTS asiento_extorno_id UUID REFERENCES asientos(id);
ALTER TABLE sire_conciliacion_lineas DROP CONSTRAINT IF EXISTS sire_conciliacion_lineas_estado_conciliacion_check;
ALTER TABLE sire_conciliacion_lineas ADD CONSTRAINT sire_conciliacion_lineas_estado_conciliacion_check
 CHECK(estado_conciliacion IN ('COINCIDE','SOLO_EN_SISTEMA','SOLO_EN_SUNAT','DIFERENCIA_IMPORTE',
  'ANULADO_EN_SUNAT','PERIODO_DISTINTO','DIFERENCIA_OTROS_CAMPOS','POSIBLE_DUPLICADO'));
