DROP POLICY IF EXISTS auditoria_ingreso_control ON public.auditoria;
CREATE POLICY auditoria_ingreso_control ON public.auditoria FOR INSERT WITH CHECK (
  empresa_id IS NULL
  AND NULLIF(current_setting('app.empresa_id', true), '') IS NULL
  AND tabla_afectada = 'usuarios_estudio'
  AND accion = 'LOGIN'
  AND tenant_id = (SELECT tenant_id FROM public.estudio_configuracion WHERE id)
  AND (
    (datos_nuevos->>'resultado' = 'EXITO'
      AND usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid
      AND registro_id = usuario_id::text)
    OR (datos_nuevos->>'resultado' = 'FALLIDO'
      AND usuario_id IS NULL AND NULLIF(current_setting('app.usuario_id', true), '') IS NULL)
  )
);
