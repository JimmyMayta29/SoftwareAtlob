# Compras y respaldos simultáneos en AWS

26 de diciembre de 2026 · ATLOB ERP

## Alcance

Se creó un laboratorio temporal en el servidor existente. Se usaron cuatro procesos comerciales, cuatro estudios de prueba y cuatro puestos numerados por estudio. Se comprobaron 16 tokens distintos. Cada estudio tuvo un administrador ficticio y una empresa nueva con su propia base. Las solicitudes HTTP se originaron dentro de la red aislada. No se usaron empresas de clientes, sus credenciales ni sus archivos.

La primera tanda registra y contabiliza una compra a crédito por puesto, con el plan de cuentas y registros de la empresa recién creada. La segunda registra otra compra. Los ensayos comprueban también ventas, notas, inventario, diario, libros, tablas y restricciones de acceso.

En la tanda mixta, cada estudio genera un respaldo completo con clave y después verifica el archivo por su identificador. Al mismo tiempo un puesto consulta existencias, otro intenta ocupar un quinto puesto y el cuarto sustituye una sesión y comprueba el rechazo del token anterior. La tanda adicional repite el respaldo con doce consultas de existencias. Esta última usa procesos ya activos y sin recambios de sesión.

El p95 se calcula con el rango superior de 0,95 × n. En cada tanda coincide con el máximo de 16 compras o cuatro respaldos. El total de respaldo se mide desde la solicitud hasta la respuesta que confirma la integridad. Incluye la espera de turno. Las máximas de generación y verificación pueden corresponder a distintos archivos. No se cuenta una respuesta de aceptación como respaldo realizado.

## Resultados en milisegundos

| Ensayo | CPU de ERP y clientes / PostgreSQL | Compras iniciales | Compras siguientes | Generar en tanda mixta | Generar y verificar en tanda mixta | Generar y verificar con consultas | Casos correctos |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Versión anterior | 0,45 / 0,26 | 4114 | 1397 | 8993 | 9191 | Sin medir | 432/432 |
| Primer ajuste con iguales límites | 0,45 / 0,26 | 3009 | 1159 | 7452 | 7575 | Sin medir | 432/432 |
| Dos turnos | 1,22 / 0,47 | 1196 | 647 | 3015 | 3160 | 1800 | 448/448 |
| Lectura agrupada de cuentas | 1,35 / 0,40 | 1433 | 743 | 3288 | 3391 | 1929 | 448/448 |
| Turnos según memoria | 1,32 / 0,48 | 1182 | 572 | 2734 | 3073 | 1828 | 448/448 |
| Rechazo temprano de puesto inválido | 1,32 / 0,48 | 1243 | 647 | 2514 | 2841 | 1658 | 448/448 |
| Versión final | 1,14 / 0,66 | 919 | 478 | 2371 | 2721 | 1865 | 448/448 |

Las primeras compras y la generación del archivo quedaron por debajo de 2500 ms en el ensayo final. Si se exige además una segunda petición para volver a abrir y verificar el respaldo en la tanda mixta, el p95 superó el objetivo en 221 ms. Los cuatro archivos se validaron. En la tanda con consultas, la generación tardó como máximo 1592 ms y la operación completa quedó por debajo del objetivo.

| Estudio ficticio | Generación mixta | Verificación mixta | Total mixto | Total con consultas |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1919 | 258 | 2177 | 1865 |
| 2 | 2352 | 213 | 2565 | 1790 |
| 3 | 2371 | 350 | 2721 | 1462 |
| 4 | 2101 | 254 | 2355 | 1766 |

La tanda mixta produjo cuatro archivos de 195 659 a 197 036 bytes, con 3730 líneas declaradas por manifiesto. Esta muestra pequeña permite comprobar esta carga específica. El resultado no garantiza el mismo tiempo con respaldos grandes o menor disponibilidad de CPU.

## Condiciones e interpretación

Las dos primeras filas permiten comparar versiones con los mismos límites artificiales. Para las siguientes se mantuvo el arranque limitado y se permitió usar capacidad libre al completar los cuatro estudios, durante un máximo de 55 segundos. En los dos últimos ensayos se usaron ventanas de CPU de 25 ms en lugar de 100 ms. Para la última ejecución se distribuyó la misma cuota conjunta de 1,8 CPU dando más tiempo a PostgreSQL. Los límites, las prioridades y la configuración de las aplicaciones comerciales permanecieron intactos. Los resultados finales combinan optimizaciones de software y una mayor disponibilidad de CPU en el laboratorio.

El laboratorio tenía prioridad baja, 590 MiB para aplicación y clientes, y 165 MiB para PostgreSQL 17. Se exigieron al menos 780 MiB disponibles al empezar y un mínimo de 370 MiB durante la ejecución. El monitor interrumpía la prueba ante un error de salud o una demora superior a 320 ms. La base temporal trabajó sin sincronizar las escrituras a disco. El archivo de respaldo sí se sincronizó. No se midió la conexión desde Internet, la restauración en AWS, un histórico masivo ni el tiempo de descarga al escritorio.

Se usaron las imágenes locales y se retiraron los contenedores temporales. No se crearon instancias, discos ni servicios adicionales de AWS. El ensayo utiliza recursos de la instancia existente. No hubo acceso a facturación ni a la variación del saldo de créditos.

## Cambios

- Las compras del mismo proceso y empresa toman turno antes de abrir la transacción. Se favorece reutilizar la conexión liberada. Cada operación conserva una transacción independiente y se excluyen las operaciones que ya están dentro de otra.
- Se consultan hasta seis tablas a la vez con una muestra ordenada de 17 filas por tabla. Las tablas pequeñas se escriben directamente. Las demás se vuelven a leer completas mediante cursor dentro de la misma instantánea. En el plan y el catálogo de cuentas se conserva el texto JSON generado por PostgreSQL cuando no requiere transformación. Se conservan el registro declarativo, el filtro de empresa y la transformación de campos sensibles.
- Se agrupan escrituras de archivo. Las entradas pequeñas se guardan sin compresión dentro del ZIP cifrado. Se mantienen el manifiesto, las huellas, la autenticación GCM y la sincronización del archivo antes de confirmar.
- Se permite un respaldo activo por proceso. En el servidor compartido, los turnos adicionales se reservan mediante sockets locales y solo para exportación por flujo. Se comprueban los márgenes de memoria del proceso y del servidor.
- En el servidor central se rechazan números de puesto imposibles antes de buscar al usuario. Los puestos válidos conservan la verificación de credenciales, el control de licencia bajo bloqueo y el registro de acceso.

## Comprobaciones locales

Pasaron TypeScript, la prueba de turnos tras rechazo, el control de licencia y la auditoría de intentos, la exportación por flujo con adjunto y rechazo de respuesta parcial, 18 suites con 2306 aserciones, las pruebas con PostgreSQL de normativa, matriz contable y reportes, y el traslado y restauración entre bases de empresa con PostgreSQL 18. Se comprobaron 1718 registros restaurados, rechazo de archivo alterado y conservación de la huella del adjunto de 33 764 654 bytes tras restaurar. La restauración se probó localmente, fuera de la medición de latencia en AWS.

## Seguimiento de los servicios

En la ronda final se obtuvieron 112 respuestas HTTP correctas por servicio, sin reinicios ni interrupciones detectadas. El mínimo de memoria disponible registrado por el monitor fue de 415 MiB. El p95 de salud pasó de 1,499 a 2,163 ms para Sync y de 2,561 a 2,773 ms para Planillas frente a la ronda inicial. Los máximos finales fueron 4,159 y 48,394 ms, respectivamente. Estas sondas no miden el efecto sobre cada operación de negocio. El ERP respondió con un p95 de 3,727 ms en su control de salud.

## Publicación

Se guardó la versión anterior y se reiniciaron por separado los dos procesos comerciales del ERP. Durante la publicación se recibieron siete respuestas correctas de Sync y siete de Planillas. Sus procesos permanecieron activos. Se comprobaron las cinco bases originales, la ausencia de contenedores de prueba, el acceso público HTTPS, el estado de PostgreSQL y el cierre de la configuración inicial.

La huella SHA-256 del servidor probado y de ambos procesos publicados es `c11d054a3a5dfffc5abafd7ef2d79fa34723af054673454540141616b11e41ea`. La versión comercial sigue siendo 1.0.0. No se modificó el instalador.
