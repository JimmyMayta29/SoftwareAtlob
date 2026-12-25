# Inventarios y Kardex en AWS • 25 de diciembre de 2026

## Publicación

Se desplegaron los cambios de Inventarios y Kardex de `220d486` en los dos procesos comerciales de ATLOB ERP 1.0.0. Se verificaron las 43 migraciones previas y se aplicaron las dos nuevas en cinco bases. Los recuentos de compras, ventas, artículos y movimientos se conservaron. Se guardaron los esquemas previos y la aplicación anterior en el servidor. El respaldo de mantenimiento contiene las definiciones de las bases y excluye los datos de negocio.

El primer arranque pidió certificados de equipo del portal privado y produjo una interrupción breve del ERP. Se reactivó automáticamente la aplicación anterior. La segunda compilación partió de la edición comercial administrada, cuya reproducción coincidió byte por byte con la versión en servicio antes de la actualización. Se integraron los módulos modificados de inventario y las migraciones sin reemplazar el acceso comercial. La publicación escalonada finalizó a las 09:21:52 de Lima. Se validaron HTTPS, PostgreSQL, configuración inicial cerrada, puestos numerados y el archivo de interfaz en los dos procesos.

Para otra publicación, conservar la base comercial de compilación. La preparación Linux genérica del repositorio corresponde a un perfil distinto de acceso. El directorio de compilación comercial está fuera del control de versiones. El código de inventarios está en Git. Conviene hacer reproducible el empaquetado comercial antes de la siguiente actualización.

## Pruebas en la instancia existente

Se usó la prueba de servicios de `server/tests/real/test_pg_kardex_operativo.ts`, reducida a 25 salidas por usuario para limitar el consumo. Cada ejecución tuvo cuatro estudios ficticios, cuatro usuarios por estudio y una base de control de prueba con cuatro bases independientes. Se aplicó el límite de tres conexiones por empresa. Los procesos de prueba compartieron una red privada local sin salida y usaron imágenes ya disponibles. Se limitaron a 0,38 CPU y 320 MiB para Node y 0,26 CPU y 270 MiB para PostgreSQL. No se añadieron recursos de infraestructura. No se consultó facturación.

| Operación | Cantidad por ejecución | p95 previo | p95 posterior | Máximo posterior |
| --- | ---: | ---: | ---: | ---: |
| Salida por venta | 400 | 603,3 ms | 688,3 ms | 1.395,2 ms |
| Consulta de tarjeta | 400 | 689,1 ms | 701,5 ms | 1.477,6 ms |
| Control y reportes | 64 | 1.504,5 ms | 1.494,8 ms | 1.789,7 ms |
| Excel 12.1 y 13.1 | 16 | 3.173,6 ms | 3.265,4 ms | 3.265,4 ms |

En las dos ejecuciones se ensayó el mismo código nuevo. La primera precedió al cambio del servicio publicado y la segunda se hizo con la actualización activa. No constituyen una comparación de versiones. La fase concurrente final duró 26,76 segundos. Los libros se solicitaron simultáneamente después de las escrituras y se reabrieron fuera del cronómetro. El Excel superó el objetivo de 2,5 segundos en ambas ejecuciones. Con 16 observaciones el p95 por rango superior coincide con el máximo.

En cada empresa se comprobaron 104 movimientos activos del artículo principal, 890 unidades finales valoradas en S/ 1.869 y S/ 230,60 de costo de ventas total del período conciliado con el mayor. También se ensayaron reintentos, CSV, devoluciones, traslados, ajustes, lotes, series, vencimientos y compras y ventas con XML. Las salidas concurrentes son movimientos de Kardex. Las pruebas de contabilización de documentos se hicieron por separado con datos sintéticos.

El pico de memoria residente del proceso Node de prueba fue de 129 MiB en la segunda ejecución. La memoria disponible mínima observada en la instancia fue de 580 MiB. En esa ejecución hubo 30 respuestas HTTP 200 por servicio, con máximos de 1,1 ms en la comprobación de salud de Sync, 23,2 ms en la página inicial de Planillas y 3,9 ms en la comprobación de salud del ERP. No se reiniciaron Sync ni Planillas. Se retiraron los contenedores de ensayo y se verificó la ausencia de bases de ensayo en PostgreSQL de producción.

Estas mediciones cubren concurrencia breve de servicios y disponibilidad. Quedan fuera la capacidad sostenida, la latencia de todas las operaciones de Sync y Planillas y el inicio simultáneo de 16 clientes de Windows.

## Instalador

`release/ATLOB-ERP-1.0.0-Setup-x64.exe` conserva la versión solicitada y el origen administrado HTTPS. Se verificaron el bloque de actualización, la huella SHA-512 del manifiesto, la extracción del instalador, los 91 archivos del paquete y la igualdad del archivo principal de la interfaz con el publicado. El instalador sigue sin firma Authenticode. No se ejecutó el asistente en un Windows limpio.

SHA-256 del instalador `9F835D8D7C73B7604E79C1A746057CEE0AB30D60E78805BE836C6584AF4CAEC8`.
