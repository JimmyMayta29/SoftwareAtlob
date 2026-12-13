# Encabezados de reportes y notas automáticas

Actualización del 13 de diciembre de 2026, posterior a `f18545e`.

## Comportamiento

- Los libros, registros, Hoja de Trabajo y reportes de cartera conservan el cuerpo sin cuadrícula. Solamente los encabezados de columnas llevan bordes negros; la razón social y el título permanecen centrados, con las cuentas alineadas a la izquierda. La vista previa y Excel siguen este criterio.
- Los PDF horizontales mantienen todas las columnas en el ancho de una hoja A4, ajustando la fuente Arial Narrow y el espacio entre columnas. Desaparecen los bloques de columnas. Las páginas adicionales corresponden a más filas. El texto permanece seleccionable y los importes no se recortan.
- El preliminar PDT 621 recupera el formulario de dos páginas de la vista previa: cabecera 0621, casillas de ventas, compras, IVAP y renta; determinación de deuda y resumen. Este formulario conserva las cajas de las casillas para corresponder a la vista previa. Todo se imprime en blanco y negro. Orden y fecha de presentación pendientes no se sustituyen por valores ficticios.
- Las notas se generan desde movimientos contabilizados de la empresa y período activos, agrupados por cuenta principal de **dos dígitos**. Las subcuentas se presentan dentro de su nota, con detalle de hasta cinco dígitos según los códigos registrados. Las cuentas 12 y 42 incluyen tercero y documento; la 41 y otras cuentas con anexos también pueden desglosar al tercero.
- Los textos guardados se conservan. Una nota existente que cubra la cuenta principal se utiliza directamente, evitando otra nota automática equivalente. Las notas de propósito particular y los textos generales siguen disponibles.
- Los saldos actual y comparativo se calculan desde el Diario persistente. Los documentos con ceros iniciales se reúnen por la misma referencia; las partidas sin identificación conservan su importe y aparecen como «Sin documento» o «Sin tercero asignado». Los ceros se presentan sin signo negativo.

## Lectura y edición

La generación no necesita un botón ni escribe plantillas al consultar. Las notas automáticas se derivan de datos persistentes, con identidad estable por empresa, período y cuenta principal. Al editar un texto automático se guarda en la tabla de notas existente, con versión y auditoría. Una edición antigua no sobrescribe una versión guardada.

El detalle se abre por subcuenta, tercero y documento dentro de la misma nota. Los documentos se montan en pantalla al desplegarlos, para no cargar miles de filas visibles al entrar. El PDF incluye el detalle completo y repite el encabezado al cambiar de página.

No se añadió una tabla ni se modificaron migraciones aplicadas. Los textos editados permanecen en `notas_estados_financieros`, incluida en el registro declarativo de datos de empresa. Al restaurar un respaldo, el Diario permite reconstruir las notas automáticas y los textos guardados se conservan con el respaldo.

## Comprobación con la demo

Empresa **DEMO1212**, RUC ficticio **20991212001**, período **2026-12**:

| Comprobación | Resultado |
|---|---:|
| Notas, incluida la información general ya guardada | 24 |
| Cuentas principales representadas | 23 |
| Filas del detalle de la cuenta 12 | 6.036 |
| Filas del detalle de la cuenta 42 | 6.055 |
| Comentario de la cuenta 10 guardado y recuperado en otro proceso | Conforme |
| Textos anteriores conservados | Conforme |
| Columnas del Registro de Compras dentro de una misma hoja | 29 |
| Fuente del cuerpo del Registro de Compras | 6,53 puntos |
| Columnas de la Hoja de Trabajo dentro de una misma hoja | 12 |
| Fuente del cuerpo de la Hoja de Trabajo | 8,30 puntos |
| Páginas del formulario PDT 621 | 2 |

Los documentos completos de revisión están en `build/reportes-automaticos-20261213` y en las carpetas registradas `pdf` y `adjuntos` de la demo: Diario, Mayor, Compras, Hoja de Trabajo, notas y preliminar. El volumen de documentos demo hace que el PDF detallado de notas ocupe 244 páginas; siguen siendo 24 notas principales y generales, sin convertir cada subcuenta en una nota independiente.

La consulta de prueba del preliminar volvió a guardar el cálculo de diciembre en la demo. Se contrastaron IGV, renta, saldo a favor y vínculo de asiento con la preliquidación auditada: **S/ 42.840,00**, **S/ 4.336,80**, saldo a favor **S/ 0,00**, con el mismo asiento. No se volvió a contabilizar.

La comparación de las **80 tablas** por empresa confirma conservación exacta de las otras tres empresas: **7.785 filas de negocio**, incluidas sus notas. En la demo se conservaron trabajadores, planillas y líneas; las tablas modificadas fueron notas, su auditoría y la declaración de prueba indicada.

## Verificación y entrega

Se ejecutan pruebas de PostgreSQL real para generación automática, agrupación, conservación del texto, naturaleza del saldo, referencias de documentos, versión, aislamiento y edición. También se comprueban el formulario de dos páginas, fuente ajustable, bordes de encabezados y despliegue del detalle en Chromium real.

La revisión de PDF comprueba fuente incrustada, blanco y negro, límites de página, ausencia de bordes en los cuerpos de los libros y ausencia de bloques horizontales. Se inspeccionan las páginas renderizadas, incluido el espacio entre el encabezado de notas y su primera fila.

Se aprobaron 90 suites y 5.893 aserciones, las pruebas PostgreSQL de las notas y su edición, tipos, las seis revisiones completas de PDF y el arranque del candidato portable. El candidato del lote tiene huella SHA-256 `077058740EE680F3B10A69D84660C14236C18F53E13C76F05F0124C8F3797D03`.

La ejecución integral se detuvo en la prueba de carga multiusuario: p95 de 2.799,52 ms frente al límite de 2.500 ms, con compilación simultánea. Se mantiene pendiente repetir `npm run verify` sin esa carga. Este documento registra el lote de reportes; la entrega del ejecutable incorporará también el Estado de Cambios en el Patrimonio Neto y los formatos 710 solicitados después. No se certifica una nueva entrega integral en este punto.


## Cierre de la entrega integrada

El pendiente de verificación de este lote se cerró con la ejecución final aprobada de `npm run verify`: 92 suites, 5.944 aserciones y PostgreSQL/B2 completos. El p95 multiusuario final fue 1.755,99 ms, dentro del límite original de 2.500 ms. El portable integrado incorpora también patrimonio y renta anual. El detalle y la huella del archivo final están en [Estados financieros y renta anual](ESTADOS_PATRIMONIO_Y_RENTA_ANUAL.md). Las cifras y el candidato anteriores corresponden al punto de control previo.
