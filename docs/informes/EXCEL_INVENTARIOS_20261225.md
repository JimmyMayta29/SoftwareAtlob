# Exportaciones masivas de Inventarios y Kardex en AWS

25 de diciembre de 2026 · ATLOB ERP 1.0.0

## Objetivo y alcance

El objetivo es un p95 de hasta 2.500 ms para generar los registros de Inventario Permanente en Unidades Físicas (12.1) y Valorizado (13.1). El reloj comienza al solicitar el libro al servicio y termina cuando devuelve el XLSX completo. Incluye espera, consulta en PostgreSQL, preparación de filas, compresión y cierre de transacción. No incluye inicio de sesión, transporte al equipo del cliente ni apertura en Excel. El formato 7.1 conserva su generador.

## Cambios

- El cursor trae los campos necesarios en lotes de 500 movimientos. Cada hoja se escribe en XML dentro del archivo comprimido, sin crear objetos de Excel por cada celda. Se conserva el archivo comprimido para responder a la descarga.
- Cada solicitud web pasa por la comprobación de membresía. Durante 20 ms se pueden agrupar solicitudes de la misma empresa, identidad fiscal, período y formato. La clave se elimina antes de la consulta. Las lecturas posteriores vuelven a PostgreSQL. No se agrupan transacciones en curso ni solicitudes sin contexto de la empresa.
- La prueba local compara resultados y fórmulas, importes decimales, apertura, período vacío, texto literal, cambio de producto y lote, aislamiento y fallos del cursor. Se incorpora al conjunto habitual de pruebas. El catálogo declara el exportador y tres utilitarios de concurrencia sin almacenamiento empresarial propio.

## Cómo se midió

Se usó la instancia existente con un proceso de prueba limitado a 0,38 CPU y 320 MiB y un PostgreSQL desechable limitado a 0,26 CPU y 285 MiB. Ambos compartían una red aislada sin puertos publicados. Las bases estaban en memoria. Se usaron únicamente imágenes ya disponibles. Se detiene el ensayo ante menos de 400 MiB disponibles, fallo o demora superior a 250 ms en las sondas, o más de 830 segundos de ejecución.

Se crearon cuatro estudios sintéticos, cada uno con una empresa en su propia base y cuatro usuarios. Se ejercitaron directamente los servicios con los 16 contextos de usuario. En la primera ronda cada usuario registró 25 salidas. En cada una de las 36 siguientes registró una más, con una consulta de tarjeta por salida e indicadores periódicos. Las rondas se programaron cada 17 segundos.

En 13 tandas se solicitaron simultáneamente 16 libros, dos por formato y empresa. Esto equivale a ocho libros distintos por tanda. Cada archivo tiene siete hojas, con 1.000 movimientos de un producto adicional y entre 104 y 248 del artículo principal, además de los otros cinco productos. Las descargas se lanzaron al terminar las operaciones de la ronda. Se reabrieron los archivos fuera del cronómetro para comprobar empresa, filas, cantidades y totales. El percentil se calcula ordenando las duraciones individuales y tomando la posición superior de 0,95 por el número de observaciones.

Para reproducir, usar un clúster local desechable de PostgreSQL con permiso para crear roles y bases. Definir `TEST_ADMIN_DATABASE_URL` para la base `postgres` de ese clúster sin exponer la contraseña. Ejecutar `npx tsx server/tests/real/test_pg_kardex_operativo.ts --prolongada`. El programa falla si el p95 conjunto de Excel supera 2.500 ms.

## Resultados

Antes de agrupar lecturas, las dos tandas exploratorias con el nuevo generador alcanzaron máximos de 3.783 y 3.491 ms. Ese ensayo se interrumpió para evitar consumo innecesario. Las cifras siguientes corresponden a la ejecución completa con agrupación.

La ejecución duró 627,48 s. Pasaron las validaciones de los libros, el aislamiento de empresas, los saldos finales de existencias y la contabilización del costo de ventas en los cuatro estudios.

| Operación | Solicitudes | p95 en ms | Máximo en ms |
| --- | ---: | ---: | ---: |
| Excel 12.1 | 104 | 1.781,8 | 1.881,9 |
| Excel 13.1 | 104 | 1.882,4 | 1.882,6 |
| Excel conjunto | 208 | 1.783,0 | 1.882,6 |
| Salida por venta | 976 | 604,2 | 1.499,1 |
| Tarjeta de Kardex | 976 | 610,5 | 1.710,8 |
| Indicadores de inventario | 128 | 2.297,4 | 2.761,0 |

El proceso Node de ensayo llegó a 169 MiB de memoria residente. La memoria disponible mínima del servidor fue de 418 MiB, a 18 MiB del umbral de parada. No conviene extrapolar esta medición a más estudios, más filas o 16 libros diferentes.

| Sonda local | Respuestas HTTP 200 | p95 en ms | Máximo en ms |
| --- | ---: | ---: | ---: |
| Salud de Sync | 324 | 1,447 | 2,955 |
| Inicio de Planillas | 324 | 6,364 | 41,396 |
| Salud del ERP | 324 | 3,363 | 12,141 |

Los servicios de Sync y Planillas permanecieron activos, sin reinicios. Las sondas comprueban disponibilidad y latencia de estas rutas. No miden las tareas internas de ambos sistemas. Se retiraron los contenedores de prueba y no quedaron bases de ensayo en el PostgreSQL comercial. No se contrataron servicios, instancias ni discos adicionales. No se verificó la factura de AWS ni el consumo de créditos.

## Verificación y publicación

En Windows pasaron el análisis de TypeScript, 97 suites con 6.107 aserciones y 69 escenarios de la matriz contable en PostgreSQL. Con datos sintéticos sin acceso a base, 16 libros de 2.000 movimientos pasaron de 4.660 ms a 410 ms en la ejecución de la suite completa. Un lector independiente verificó los valores y fórmulas de seis hojas frente al libro anterior.

Se reprodujo la compilación comercial anterior y se comprobó su huella antes de actualizar. Se conservó la versión anterior del servidor para reversión. A las 10:04:37 de Lima se completó la actualización escalonada de ambos procesos comerciales. Se verificaron la respuesta HTTPS del ERP, el acceso a PostgreSQL, el cierre de la configuración inicial y la misma huella en ambos procesos. El cambio es de servidor, sin migraciones de datos ni modificación del instalador.

SHA-256 del servidor publicado `1156f826361b7e9d824f12669a05986419ecedacebbab03e7d154f0d1a4f85f2`.
