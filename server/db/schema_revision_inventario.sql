ALTER TABLE comprobantes_compra ADD COLUMN revision_inventario jsonb;
ALTER TABLE comprobantes_venta ADD COLUMN revision_inventario jsonb;
CREATE INDEX xml_kardex_documento ON comprobantes_xml
  (empresa_id,ruc_emisor,ruc_receptor,tipo_documento,serie,ltrim(numero,'0'));
CREATE INDEX kardex_saldo_reciente ON movimientos_kardex
  (empresa_id,producto_id,fecha DESC,created_at DESC,id DESC) WHERE NOT (datos ? 'anulado');
