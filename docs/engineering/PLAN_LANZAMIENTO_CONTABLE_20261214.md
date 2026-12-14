# Cierre para lanzamiento contable

Fecha: 14 de diciembre de 2026. Complementa el plan de implementación vigente sin sustituir sus puertas de salida.

## Alcance autorizado

El usuario confirma un lanzamiento contable con emisión mediante un facturador externo. Se ocultan la emisión y la validación oficial no implementadas; no se anuncian comunicaciones a SUNAT que no se hayan realizado. Se preservan las empresas y sus operaciones.

## Trabajo y evidencia

1. Capturar conteos y huellas persistentes por empresa antes de las pruebas. Auditar la demo sin alterar operaciones de otras empresas.
2. Reproducir y medir el fallo multiusuario en PostgreSQL descartable. Corregir su causa sin relajar el límite de 2 500 ms ni la integridad, los permisos o la durabilidad.
3. Sustituir Control de calidad estático por comprobaciones persistentes de la empresa autorizada, con período, fecha de consulta y evidencia. No se crean aprobaciones manuales ni datos ficticios.
4. Impedir reportes financieros durante carga, actualización, error o cambio de contexto. Evitar que comparativos ausentes por error se presenten como cero.
5. Simplificar acciones, alinear accesos y atajos con el alcance contable y distinguir los ejemplos de plantillas de la configuración real. Mejorar el contexto de saldos actuales y la trazabilidad.
6. Ejecutar la verificación integral obligatoria sobre PostgreSQL real descartable, pruebas de interfaz, comprobaciones demo, respaldo/restauración y conservación de las otras empresas. Documentar por separado la validación de red local ensayada y la aceptación física pendiente en estaciones que no estén disponibles.
7. Actualizar el manual en sus tres formatos, revisar todas sus páginas, compilar y probar el portable final antes de sobrescribir el ejecutable de distribución. Conservar huellas y resultados de cada prueba.
8. Comprobar nomenclatura, realizar commit descriptivo y publicar en `origin/main`.

## Condiciones de cierre

Cada hallazgo conserva su evidencia antes y después. Un resultado aislado no sustituye la aprobación del comando integral. Ninguna prueba utiliza las bases de clientes como base descartable. La recuperación de una empresa y la reconstrucción de una instalación completa se documentan como alcances distintos.

No se declara capacidad ilimitada, aceptación oficial SUNAT ni aceptación en equipos físicos que no hayan participado en las pruebas. Si una condición externa queda pendiente, se informa de forma expresa junto con el artefacto final.
