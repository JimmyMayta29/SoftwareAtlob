# Despliegue de activos y conservación de datos

Fecha: 31 de diciembre de 2026. Resultado: **publicado y verificado**.

El servicio administrado ejecuta el código `c40c8ef4669ba11a690eb1535bb7a4cbc36b84a7`, que incluye la carga de activos desde el Diario, las fichas configurables y los 47 formatos de libros electrónicos. El instalador oficial `release/ATLOB-ERP-1.0.0-Setup-x64.exe` fue sobrescrito después de verificar el servidor compatible. Se conservaron los trabajos locales ajenos a esta entrega.

## Datos y migraciones

- Se aplicaron `schema_activos_configuracion.sql` y `schema_centros_integridad.sql` a dos bases de control y seis bases de empresa, mediante `actualizarEsquemasInstalacion` bajo mantenimiento exclusivo.
- Antes de escribir se comprobaron las huellas y el orden de las migraciones existentes en todas las bases. No había jerarquías de centros de costo entre empresas diferentes.
- Se compararon **848 tablas de datos, 405.068 registros y 670 archivos**. La migración conservó las cantidades y las huellas de los campos existentes. Los tres campos nuevos de activos se comprobaron por separado con sus valores iniciales; el historial anterior de migraciones permaneció idéntico y se agregaron exactamente dos entradas por base.
- La publicación definitiva repitió la comparación con las aplicaciones detenidas. Su inventario completo antes y después tuvo la misma huella: `1bdd89f1fc003953213bc220194a1ddb083532707bcd9ac58757ea8f277f44e3`.
- Se verificaron ocho roles de aplicación restringidos, con acceso a su propia base y **cero conexiones permitidas a las otras siete**. No se cambiaron identidades, permisos ni datos contables de las empresas.

Se generaron y verificaron seis respaldos cifrados, por un total de **47.437.758 bytes**, usando el registro declarativo del producto. Excluyen credenciales SUNAT, usuarios, roles, membresías y temporales. Hay una copia cifrada externa al servidor en `build/activos-desde-diario/respaldo-produccion`; las claves no se copiaron. La integridad del paquete se validó en el servidor y la copia se contrastó por SHA-256.

## Servicio administrado

El primer arranque detectó una diferencia entre el portal con certificados y la entrada HTTPS usada por la instalación. Se recuperó el código anterior sin restaurar datos. La corrección declara el modo administrado mediante `ATLOB_SERVIDOR_ADMINISTRADO=1`, mantiene el perfil central y el enlace local, y exige el origen HTTPS configurado. El modo con certificados conserva sus comprobaciones y sus pruebas.

La ventana definitiva duró **104 segundos**. Se esperó a que terminaran las operaciones activas antes de detener únicamente las dos aplicaciones del ERP. Se recrearon con su configuración existente y el nuevo selector. Las huellas de las demás variables, incluidas las claves, y las imágenes de ejecución coincidieron con las previas. Los otros servicios conservaron sus procesos sin reinicios.

Tras arrancar, las dos aplicaciones y la entrada respondieron con PostgreSQL conectado y persistencia completa. Las consultas de activos de las seis empresas se comprobaron sobre su almacenamiento real; la más lenta del control fue de 1.050 ms. Los dos conectores Linux conservaron permisos de ejecución y rechazaron una entrada vacía antes de iniciar cualquier consulta externa. No hubo errores de arranque ni ausencia de Arial Narrow.

## Auditoría de la entrega

`npm run verify` terminó con salida 0 sobre PostgreSQL real descartable. Incluyó tipos, diez pruebas de acceso, **103 suites y 7.090 aserciones**, regresiones contables, reportes, operaciones concurrentes, normativa, activos, restauración, aislamiento y Kardex.

La prueba B2 trasladó dos empresas y restauró 1.746 registros y un adjunto de 32 MiB desde un paquete de 33.767.975 bytes. Comprobó reinicio, cartera, Diario, balance, archivo alterado rechazado y separación de empresas. El piloto de tres sesiones obtuvo p95 de **1.805,96 ms**, dentro del límite de 2.500 ms.

En el ensayo de cuatro estudios con cuatro usuarios se registraron 2.240 operaciones de venta, 2.240 lecturas de tarjeta y 288 reportes. Sus p95 fueron 137,8 ms, 129,6 ms y 207,9 ms; el Excel más lento tardó 239,5 ms. Otra prueba generó simultáneamente 16 Excel de 2.000 movimientos en 690 ms. Estas mediciones corresponden a los datos y equipos del ensayo; no establecen una capacidad máxima universal.

El EXE actualizado aprobó 17 comprobaciones con una base y un perfil descartables: carga, configuración, edición, guardado, recarga, historia protegida, depreciación, permisos, Excel y manual. La prueba adicional del servidor administrado comprobó arranque, ingreso, rechazo de origen ajeno y token inválido, lectura de activos y persistencia tras reinicio. No se registraron operaciones de prueba en las empresas de producción.

## Archivos publicados

| Artefacto | SHA-256 |
|---|---|
| Instalador oficial, 141.188.832 bytes | `2E607BFF78400A6836EAB3435AE6DCCB790FE2C6A14AB0094E3B30AA5BDDE682` |
| Servidor publicado | `17A65E08376F0CEC735ABE2B1AAEFAEAA7FDA248C5ECA5EEAF23A0C6C38833C1` |
| Manual PDF, 35 páginas | `BC3DABA81F14A63AFCA0AFC75B9A3FBCF3440FABB97C9B55D37C12D9DCC0F444` |

El cliente administrado conserva el origen HTTPS oficial y sus 96 archivos de programa coinciden con los del portable probado. La selección del servidor cambia en los metadatos del paquete. La distribución conserva su condición sin firma Authenticode.

Se verificó por HTTPS la interfaz, la exigencia de sesión, el rechazo de otro Origin y la descarga íntegra del manual y del instalador. El instalador descargado coincidió con los 141.188.832 bytes y la huella del archivo oficial. El enlace de descarga anterior entrega los mismos bytes vigentes para mantener su compatibilidad. Los respaldos, las evidencias y la copia de reversión permanecen fuera de la carpeta oficial de distribución.

Las evidencias están en `build/activos-desde-diario`: `auditoria-administrado`, `interfaz-ejecutable.json`, `candidato-final.json`, `resumen-despliegue.json`, `verificacion-publica.json`, `respaldo-local.json` y `publicacion-oficial.json`. La documentación operativa distingue la instalación LAN, el servicio administrado y el portal con certificados.
