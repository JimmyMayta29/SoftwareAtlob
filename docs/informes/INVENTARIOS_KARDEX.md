# Inventarios y Kardex

## Operación por empresa

1. En **Productos**, registre el artículo o importe la plantilla CSV de artículos. La clave es el código en el establecimiento. El establecimiento omitido se interpreta como 0000. Use cuentas activas de movimiento. CSV actualiza únicamente la descripción de duplicados si se solicita. Deshacer retira las altas intactas y conserva las actualizaciones.
2. En **Compras y ventas**, revise los XML de facturas y boletas. Para compras se propone el código externo del proveedor y para ventas el código interno o de barras. Confirme el destino de cada línea o marque servicio. La contabilización del borrador y los movimientos se guardan en una transacción. Un documento previamente contabilizado conserva su asiento. El costo de ventas se revisa al cierre. Un documento sin XML único coincidente o sin cantidades utilizables requiere revisión. Los servicios excluidos no generan existencias.
3. En **Kardex**, elija producto y establecimiento. Registre compras, flete por línea, ventas o ajustes. La presentación convierte la cantidad a unidades base. En una devolución seleccione el origen. El sistema controla el pendiente y prorratea el importe original con ajuste de centavos en la última devolución.
4. Para trasladar, cree antes el mismo código en el destino con unidad, control y cuenta de existencias compatibles. La salida y entrada comparten la solicitud y el importe. Para rectificar, haga el traslado inverso. Las fichas se mantienen por establecimiento.
5. Para contar, indique el total físico del artículo en el establecimiento y, si corresponde, la serie o lote afectado por la diferencia. Solo se registra el ajuste. Un cambio simultáneo del saldo exige revisar el conteo. Se permite anular el último movimiento de un mes abierto sin costeo cerrado, con evidencia del responsable y motivo. Reconstruir valida los saldos acumulados y actualiza el catálogo. No modifica costos históricos.
6. En **Control y reportes**, contraste existencias con mayor y abra las cuentas para ver asientos y documentos. Revise faltas de sustento, anulaciones, reposición, márgenes, rotación y vencimientos. Los días de antigüedad son una estimación por entradas restantes, independiente del promedio ponderado móvil. Para series use una unidad por movimiento. La integración XML admite una serie por línea.
7. Revise el importe y las cuentas antes de contabilizar el costo mensual. La consulta usa páginas de 100 movimientos. Los Excel 12.1 y 13.1 leen PostgreSQL en lotes de 500 y liberan filas al escribir. El archivo comprimido se conserva en memoria hasta la descarga.

## Despliegue y regresión

- Aplicar en mantenimiento las migraciones de Kardex operativo y revisión de inventario en la base de control y las de empresa. Conservar una copia previa. La instalación existente sigue con el esquema anterior hasta su actualización.
- El respaldo completo v3 incluye lotes de artículos y remapea sus claves. El lector admite la ausencia de esa tabla solo en las versiones previas. Los folios de movimiento se conservan.
- Ejecutar `npm run test:kardex` con `TEST_ADMIN_DATABASE_URL` dirigido a un clúster PostgreSQL local descartable en la base postgres. Crea una base de control, cuatro bases de empresa, roles de prueba y cuatro usuarios por estudio. Al terminar retira las bases y roles que creó.
- Para pruebas de respaldo usar también `npm run test:pg:b2` con `TEST_DATABASE_URL` dirigido a una base local de prueba migrada. No usar empresas reales.

## Resultados de la prueba local

La ejecución final en PostgreSQL 18 usó una base de control y cuatro bases separadas con tres conexiones por empresa. Cada uno de los 16 usuarios ejecutó 140 salidas por venta, 140 consultas y 18 reportes. Después se solicitaron los 16 Excel al mismo tiempo. El proceso abrió y validó los archivos después de medir la generación.

| Operación | Cantidad | p95 en ms | Máximo en ms |
| --- | ---: | ---: | ---: |
| Salida de Kardex por venta | 2.240 | 94,2 | 242,8 |
| Tarjeta mensual | 2.240 | 92,0 | 184,8 |
| Control y reportes | 288 | 169,2 | 333,6 |
| Excel 12.1 y 13.1 | 16 | 1.872,9 | 1.872,9 |

Duración de la carga de 19,60 segundos. Memoria residente del proceso Node de 155 a 288 MiB, sin contar PostgreSQL. Una corrida previa con compilación y lectura de archivos simultáneas llegó a 2.607,8 ms de p95 en Excel. Las condiciones son distintas.

Por empresa se verificaron 564 movimientos activos del artículo principal, 430 unidades finales, S/ 903 de saldo y S/ 1.196,60 de costo total de ventas del mes entre todos los productos. Se comprobó el asiento contra el mayor. Las operaciones concurrentes fueron llamadas a los servicios con contextos de usuario. La prueba funcional XML incluyó una compra y una venta por empresa y la reversión de transacciones incompletas. Las 2.240 salidas no representan 2.240 facturas contabilizadas.

La prueba mide una carga breve en el equipo local. No determina la capacidad sostenida de AWS, el tiempo de red ni el comportamiento de 16 escritorios abiertos. No se enviaron peticiones a Sync, Planillas ni a empresas del entorno publicado.
