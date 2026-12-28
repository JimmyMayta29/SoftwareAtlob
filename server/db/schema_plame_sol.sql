ALTER TABLE sunat_laboral_registros
 DROP CONSTRAINT sunat_laboral_registros_tipo_check,
 ADD CONSTRAINT sunat_laboral_registros_tipo_check CHECK (tipo IN ('TREGISTRO','HONORARIOS','PLAME'));
ALTER TABLE sunat_laboral_sincronizaciones
 DROP CONSTRAINT sunat_laboral_sincronizaciones_tipo_check,
 ADD CONSTRAINT sunat_laboral_sincronizaciones_tipo_check CHECK (tipo IN ('TREGISTRO','HONORARIOS','PLAME'));
