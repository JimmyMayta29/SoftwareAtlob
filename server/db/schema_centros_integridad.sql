-- Una jerarquía de centros no puede relacionar empresas diferentes.
ALTER TABLE centros_costo
  ADD CONSTRAINT centros_costo_empresa_superior_key UNIQUE (empresa_id,id);
ALTER TABLE centros_costo
  DROP CONSTRAINT centros_costo_superior_id_fkey,
  ADD CONSTRAINT centros_costo_superior_id_fkey
    FOREIGN KEY (empresa_id,superior_id) REFERENCES centros_costo(empresa_id,id) ON DELETE RESTRICT;
