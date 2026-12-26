# Prueba de las tablas SUNAT y de las nuevas funciones del ERP

El 26 de diciembre de 2026 se probaron en la instancia existente cuatro estudios ficticios con cuatro puestos por estudio. En la última ejecución se aprobaron 432 casos en 27 tandas de 16. La duración fue de 119 segundos desde el inicio del programa de prueba, incluidos 69 segundos para preparar procesos, estudios, empresas y sesiones. Las tandas de trabajo duraron unos 50 segundos.

## Entorno y alcance

- Cada estudio tuvo un proceso comercial del ERP, una licencia de prueba con cuatro puestos, una base de control y una base de empresa. Hubo 16 sesiones numeradas distintas, con un titular por estudio. Los clientes fueron solicitudes HTTP internas, no 16 instalaciones físicas ni 16 cuentas con permisos diferentes.
- Se usó PostgreSQL 17 temporal en un espacio de red aislado. Los procesos leyeron la aplicación en modo de solo lectura y usaron datos ficticios. El límite conjunto de los clientes y procesos ERP fue 0,45 CPU y 590 MiB. PostgreSQL tuvo 0,26 CPU y 165 MiB. Se fijaron prioridad baja, límite de tiempo y condiciones de parada para memoria y salud de los servicios. La base temporal usó opciones de escritura sin sincronización en disco, inadecuadas para producción.
- Se probaron archivos locales y documentos simulados. No se usaron credenciales tributarias, ni se descargaron propuestas reales, ni se emitieron comprobantes o declaraciones. La prueba no mide el tiempo de internet, el portal tributario, la durabilidad ante fallos ni la carga prolongada. Las pruebas de interfaz en Chromium se ejecutaron por separado en el equipo de desarrollo.

## Hallazgos y corrección

La primera ejecución rechazó las entradas de inventario sin documento ni RUC de proveedor y la cuenta 10411, ausente en el plan creado. Al completar el sustento y elegir 1041, los ingresos, salidas, cuentas y movimientos pasaron. No se relajaron las validaciones.

En la segunda ejecución el análisis SIRE aceptó doce archivos que debía rechazar. Se reprodujeron en cada estudio los tres casos de RUC ajeno, archivo con dos RUC y mes diferente. Se corrigió el análisis para comprobar cada fila y se añadió una segunda revisión del lote completo antes de crear terceros o asientos. También se comprueba el tipo de registro y la clasificación de la tabla 30. Si quedó una propuesta abierta de la versión anterior, se debe volver a analizar antes de contabilizarla.

La tercera ejecución usó la compilación corregida. Los archivos ajenos, mezclados, de otro mes y de otro registro fueron rechazados, al igual que las selecciones incompatibles al confirmar. Se verificaron los documentos aceptados en los libros. La comprobación de coherencia de la propuesta no autentica su procedencia ante SUNAT.

## Resultados finales

El p95 de cada tanda usa el rango superior más próximo. Para 16 observaciones coincide con la más lenta. Las tandas que hacen varias solicitudes miden el caso completo. Estos tiempos no permiten garantizar un p95 de 2,5 s en toda circunstancia.

| Tanda | Casos aprobados | p95 en ms |
|---|---:|---:|
| Selección de empresa | 16 | 1431 |
| Rechazo de acceso a otro estudio | 16 | 72 |
| Códigos de compra, unidad, país y comprobante inválidos | 16 | 242 |
| Primera contabilización de compras | 16 | 4165 |
| Segunda contabilización de compras | 16 | 1278 |
| Primera contabilización de ventas | 16 | 1471 |
| Segunda contabilización de ventas | 16 | 1066 |
| No domiciliados | 16 | 352 |
| Alta de trabajadores | 16 | 871 |
| ZIP del padrón con TR3, TR5 y TR6, revisión de filas y huellas | 16 | 748 |
| Artículos | 16 | 384 |
| Entradas | 16 | 675 |
| Salidas con documentos 89 y 96 | 16 | 272 |
| Cuentas bancarias | 16 | 358 |
| Cuatro medios de pago | 16 | 1172 |
| Diario y cuadre | 16 | 768 |
| PLE 8.1, 8.2, 14.1 y 5.2 | 16 | 2041 |
| PLE 5.1, 5.4, 1.2 y 5.2 | 16 | 2198 |
| Segunda exportación de 8.2, 8.1, 5.2 y 14.1 | 16 | 1866 |
| Anexos de compras, no domiciliados y ventas | 16 | 448 |
| Constancia de alta PDF propia y ajena, análisis y registro de ZIP de compras y ventas | 16 | 1783 |
| Rechazo de archivos incompatibles | 16 | 1448 |
| Persistencia de compras y ventas importadas, rechazo de medio de pago y renta inválidos | 16 | 791 |
| Revisión de destino antes de contabilizar | 16 | 1636 |
| Notas de crédito y débito de compra y venta | 16 | 2493 |
| Signo e identificación del original de las notas en el PLE | 16 | 1448 |
| Respaldos y verificación, stock, rechazo del quinto puesto y relevo del cuarto | 16 | 9568 |

La primera tanda de compras y el cierre con respaldos merecen seguimiento. Los 9568 ms son el máximo de la tanda mixta, no una medición individual de cada respaldo. Los cuatro respaldos se generaron y verificaron. No se restauraron en este ensayo.

## Comprobaciones independientes y publicación

Las 18 suites locales seleccionadas terminaron con 2306 aserciones. También pasaron la revisión de TypeScript, tres pruebas locales de PostgreSQL para normativa, matriz contable y reportes, y la prueba de importación ZIP de compras y ventas. La cobertura local incluye las 40 hojas y 2785 filas de los catálogos, y los selectores mediante Chromium.

En AWS se observaron 110, 116 y 123 respuestas satisfactorias de cada servicio en las tres ejecuciones. En la última, los máximos de los controles de salud fueron 20,056 ms para Sync, 24,204 ms para Planillas y 12,208 ms para el ERP. La memoria disponible mínima muestreada en esa ejecución fue de 427 MiB. No hubo reinicios de los servicios existentes durante las pruebas. Las sondas de salud no miden cada operación interna.

Se retiraron los contenedores temporales y se comprobaron las cinco bases originales. Se actualizó solo el servidor del ERP en dos turnos, con copia de retorno. La huella SHA-256 en ambos procesos coincide con la del servidor probado.

`c696daa387abad6fd855ba011f7f30a62a69ebc3d4124ad832db303e4a2b0dea`

Se verificaron HTTPS, PostgreSQL conectado y configuración cerrada. Las comprobaciones de Sync y Planillas durante la publicación sumaron ocho respuestas correctas por servicio, sin reinicios. El cambio del cliente es una declaración de tipos y no requiere reinstalar el ejecutable administrado. No se aprovisionaron recursos de AWS. No se verificó facturación ni saldo de créditos.
