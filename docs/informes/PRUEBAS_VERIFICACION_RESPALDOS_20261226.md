# Respaldos verificados y cambios de sesión

26 de diciembre de 2026 · ATLOB ERP 1.0.0

## Qué mide el ensayo

El cliente pide crear una copia completa con contraseña, espera la confirmación de almacenamiento y solicita su verificación con el identificador devuelto. El cronómetro se detiene al recibir la verificación válida y comprobar el RUC del manifiesto. Se incluyen esperas, escrituras, cifrado, apertura de la copia persistida y revisión de integridad. No se toman tiempos de una tarea encolada como si estuviera terminada.

Se reprodujo la [carga anterior](PRUEBAS_COMPRAS_RESPALDOS_20261226.md) en la instancia existente de AWS. Cada ejecución partió de cuatro estudios de prueba con bases separadas, un administrador ficticio por estudio y cuatro puestos numerados por administrador. Se comprobaron 16 sesiones distintas.

En cada estudio se solicitaron al mismo tiempo un respaldo con verificación, una consulta de existencias, un intento de acceso al quinto puesto y un cambio de sesión del cuarto puesto con rechazo del token anterior. Después se repitieron los cuatro respaldos con doce consultas. Los clientes usaron HTTP dentro del laboratorio. La descarga por Internet y la restauración quedan fuera del cronómetro.

Se usó el rango superior de 0,95 × n. Para cuatro respaldos simultáneos, el p95 equivale al mayor tiempo total. Los máximos de las etapas individuales pueden corresponder a estudios distintos. En cada ronda se ejecutaron 28 tandas de 16 casos.

## Tiempos en milisegundos

| Versión y ejecución | Primera compra | Generar en tanda mixta | Verificar en tanda mixta | Total mixto | Total con consultas | Casos correctos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Anterior | 919 | 2371 | 350 | 2721 | 1865 | 448/448 |
| Primer ajuste 1 | 956 | 2148 | 407 | 2448 | 1843 | 448/448 |
| Primer ajuste 2 | 905 | 2268 | 392 | 2519 | 2643 | 448/448 |
| Compresión nativa 1 | 897 | 2056 | 357 | 2312 | 1361 | 448/448 |
| Compresión nativa 2 | 980 | 2020 | 302 | 2322 | 1474 | 448/448 |

La versión publicada completó 896 casos sin fallos en dos ejecuciones independientes. El p95 de los ocho respaldos con cambios de sesión fue **2322 ms**. Quedaron 178 ms de margen frente al objetivo de 2500 ms. Frente a los 2721 ms anteriores, la reducción observada fue de 399 ms (14,7 %).

| Estudio de prueba | Total mixto 1 | Total mixto 2 |
| --- | ---: | ---: |
| 1 | 2312 | 2128 |
| 2 | 2155 | 2322 |
| 3 | 1964 | 2269 |
| 4 | 2157 | 1971 |

Cada respaldo mixto incluyó 3730 líneas declaradas. Los archivos cifrados de las dos rondas finales ocuparon entre 198 675 y 200 748 bytes.

## Implementación y límites

- Las tablas de respaldos pequeños se agrupan hasta 3 MiB antes de comprimir. El límite corresponde al contenido de entrada y el proceso también usa memoria para el ZIP y el cifrado. Al excederlo o encontrar un adjunto, los datos se escriben por bloques. No se repite la consulta de las filas ya leídas.
- La verificación localiza las entradas por su nombre exacto en un índice construido al abrir el archivo. Se conserva el rechazo de nombres repetidos. Cada verificación vuelve a descifrar el archivo y valida el manifiesto, las huellas, las filas y la empresa. No se reutilizan resultados de una copia anterior.
- Se mantuvieron los límites de la última prueba anterior. Durante el arranque se destinaron como máximo 0,45 CPU a los clientes y procesos ERP y 0,26 a PostgreSQL. Durante la carga se usaron 1,14 y 0,66 CPU respectivamente, con ventanas de 25 ms y un límite de 55 s para la ráfaga. Los topes de memoria fueron 590 y 165 MiB.
- El laboratorio usó contenedores temporales con prioridad baja, imágenes locales y una red aislada. PostgreSQL 17 de prueba funcionó sin sincronización de sus escrituras a disco. El respaldo sí se sincronizó antes de responder. Se fijó parada si la memoria disponible bajaba de 370 MiB o un control de salud fallaba o tardaba más de 320 ms.
- La muestra permite evaluar esta carga concreta. No demuestra el mismo p95 para historiales grandes, archivos adjuntos voluminosos ni toda condición del servidor. No se crearon recursos adicionales de AWS ni se modificaron los límites de producción. La prueba consumió capacidad existente. La facturación y los créditos no se verificaron.

## Comprobaciones adicionales

El primer ajuste se descartó después de que la segunda ejecución superara el objetivo. La versión siguiente forma las entradas de tablas y manifiesto en ZIP32 con la compresión y el CRC de Node. Conserva el formato de respaldo cifrado. Los adjuntos usan el empaquetado por flujo existente.

Las pruebas compararon 351 cuentas en ambos modos, incluida la transición dentro de un lote, y comprobaron la transformación de datos de trabajadores. Un segundo lector ZIP independiente de la aplicación verificó en ambos archivos de prueba el CRC y los tamaños y huellas SHA-256 de las 89 entradas declaradas. Se comprobó también el rechazo de resultados parciales de la base de datos.

La prueba local de restauración con adjunto, ejecutada con el primer ajuste sobre la misma ruta por bloques, recuperó 1718 registros en PostgreSQL 18 y conservó la huella del adjunto en un respaldo de 33 765 109 bytes. Incluyó archivo alterado, archivo truncado, contraseña incorrecta, aislamiento y persistencia tras reinicio. No se restauraron datos en producción.

Pasaron la revisión de TypeScript, las 18 suites con 2306 aserciones y cinco pruebas específicas de turnos, licencias, autenticación, control de sesiones y respaldos.

## Servicios compartidos y publicación

| Ronda de la versión publicada | Controles correctos por servicio | P95 de Sync | P95 de Planillas | Memoria disponible mínima |
| --- | ---: | ---: | ---: | ---: |
| 1 | 109/109 | 1,826 ms | 2,772 ms | 425 MiB |
| 2 | 110/110 | 1,461 ms | 2,946 ms | 431 MiB |

Sync y Planillas no registraron reinicios ni fallos de salud durante los ensayos. Las sondas no miden cada operación de sus usuarios. Los dos procesos de ERP se actualizaron por separado con copia de retorno. Durante la publicación se observaron siete respuestas correctas adicionales por servicio. Se verificaron HTTPS, cierre de la configuración inicial, conexión a PostgreSQL, cinco bases originales y ausencia de contenedores de ensayo.

La huella SHA-256 de los dos procesos del ERP coincide con la versión probada, `bdf2153133dd02838c57b829c2edf8702a74e0e41072af3cc377aa15728b2d4d`. No se modificó el instalador.
