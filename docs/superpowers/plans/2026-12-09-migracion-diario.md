# Importación de Libro Diario 5.1

**Objetivo.** Recibir en una empresa existente los movimientos contables de una fuente externa mediante el TXT del Libro Diario 5.1 o un respaldo anual con tablas DBF de cabecera y detalle.

- [x] Validar las 21 columnas, el período, los importes por asiento, la moneda y los identificadores del archivo. Comprobar el RUC del nombre oficial cuando esté presente.
- [x] Mostrar un resumen antes de guardar. Resolver el período, subdiario, plan contable y centros de costo con los datos de la empresa activa. Rechazar duplicados conflictivos y guardar las altas como borradores en una transacción PostgreSQL.
- [x] Integrar el diálogo en Libro Diario. Comprobar un archivo válido, repetición, permisos, errores de cuadre y la escritura en una base de empresa.
- [x] Documentar los datos que cubre el formato, la verificación y las condiciones pendientes del piloto.

El TXT cubre movimientos en soles. El respaldo anual también conserva los importes en moneda extranjera cuando estos se encuentran en las tablas de detalle. La apertura y el cierre oficiales, las rectificaciones y la reconstrucción de los módulos auxiliares requieren su propia validación contra la fuente.
