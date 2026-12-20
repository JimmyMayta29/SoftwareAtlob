# Capacidad observada del ERP compartido

Se usaron dos estudios ficticios, una empresa por estudio, un proceso por estudio y PostgreSQL temporal en memoria en la instancia existente. Sin conexiones a bases de clientes. Se hicieron cuatro rondas por escenario, alternando compras y ventas con lectura simultánea del Libro Diario y pausas de 1,25 segundos. Se comprobaron sesiones distintas, identificación de la empresa, cantidad de asientos, balance, correlativos únicos y descarga incremental sin cambios. El p95 es el tiempo bajo el cual terminó el 95 % de las solicitudes de esa clase.

| Usuarios | Por estudio | Escrituras | Lecturas | p95 escritura | p95 lectura | Duración |
|---:|---:|---:|---:|---:|---:|---:|
| 8 | 4 | 32 | 32 | 1197 ms | 469 ms | 8,7 s |
| 12 | 6 | 48 | 48 | 1316 ms | 556 ms | 10,6 s |
| 16 | 8 | 64 | 64 | 1314 ms | 755 ms | 10,9 s |

Las ventanas de medición limitaron PostgreSQL a 0,60 CPU y el conjunto de procesos de prueba a 0,36 CPU. Durante la preparación se usaron 0,14 y 0,21 respectivamente. Se vigiló memoria disponible, presión de memoria, páginas intercambiadas y CPU de los servicios vecinos. Un arranque se detuvo por presión transitoria. Tras el escenario de ocho usuarios se interrumpió la preparación de un tercer estudio al detectar intercambio de páginas. Por eso los escenarios restantes se hicieron en dos estudios. El mínimo muestreado en esa segunda serie fue de 727504 KiB disponibles.

El límite de 2500 ms se cumplió en las tres ventanas. No se midió el máximo sostenible, la latencia de red del cliente, los tiempos de operaciones reales de Sync o Planillas, la E/S de almacenamiento persistente, períodos grandes, descargas externas ni respaldos concurrentes. No extrapolar a cuatro estudios ni a jornadas completas. Antes de ampliar, observar la carga ordinaria y verificar el saldo y modo de créditos de la instancia.

## Reproducción local

Con PostgreSQL local de pruebas, ejecutar en PowerShell:

```powershell
node --import tsx --test server/tests/test_rendimiento_estudio.ts
$env:TEST_PERFIL_EMPRESA='1'
node --import tsx server/tests/real/test_pg_fase_d_multiusuario.ts
Remove-Item Env:TEST_PERFIL_EMPRESA
```

El perfil usa tres conexiones por empresa. Mantiene las 66 operaciones concurrentes y el umbral de 2500 ms. El perfil original de 25 conexiones queda por defecto. En esta revisión registró p95 de 2597 a 3391 ms y sigue fuera del objetivo.

## Segundo ensayo con cuatro estudios

Tras diferir la carga de Excel hasta la primera exportación y compactar el paquete del servidor de 11 688 138 a 8 765 196 bytes, se levantaron cuatro procesos independientes con una empresa y cuatro sesiones por estudio. Se conservaron los límites de CPU anteriores. PostgreSQL de prueba utilizó un volumen temporal del disco existente en vez de una base en RAM. Los dos cambios impiden atribuir todo el ahorro a la aplicación.

En seis rondas de 16 usuarios se verificaron 48 compras, 48 ventas y 96 lecturas del Libro Diario. Pasaron los controles de balance, empresa, correlativos únicos y actualización incremental. Las bases temporales se retiraron al finalizar.

| Operación | Mediana | p95 | Máximo |
|---|---:|---:|---:|
| Escritura | 664 ms | 2400 ms | 2490 ms |
| Lectura | 413 ms | 764 ms | 819 ms |

La ventana duró 18,59 segundos. El grupo de procesos de aplicación y el generador de carga consumían juntos 350 MiB antes de las rondas y 382 MiB al terminar, según memory.current. La memoria disponible mínima muestreada del servidor fue 682,25 MiB. Se escribieron 78 páginas de intercambio durante la observación. Sync permaneció saludable y Planillas respondió HTTP 200 en las comprobaciones. No se midieron tiempos de operaciones internas de esos servicios.

El PostgreSQL temporal admitía 65 conexiones y usaba 24 MiB de memoria compartida, 1 MiB de trabajo y 16 MiB de mantenimiento. Producción admite 45 conexiones y usa respectivamente 32, 4 y 64 MiB. El muestreo de conexiones se interrumpió tras una lectura inicial de seis, sin registrar el pico. No se cambió la configuración de producción de PostgreSQL. El escenario sirve para un piloto supervisado. Queda pendiente validar el pico con los límites reales y la carga sostenida, incluyendo exportaciones, respaldos y actividad simultánea de los otros servicios.

## Ensayo sostenido de cuatro estudios con respaldos y exportaciones

**Integridad aprobada. Rendimiento fuera del objetivo de 2,5 segundos para lecturas y escrituras en el perfil protegido.** La prueba duró 600,236 segundos de carga tras 188 segundos de preparación en la instancia compartida, con la versión desplegada de ERP. Se ejecutaron 35 rondas de 16 solicitudes concurrentes en cuatro procesos de estudio, con una empresa ficticia y cuatro sesiones numeradas por proceso. Cada ronda esperaba a que terminara la anterior, con un intervalo mínimo de 15 segundos entre inicios. Es una prueba de ráfagas sincronizadas, no de solicitudes continuas durante una jornada.

Se reprodujeron los límites de memoria de los contenedores (520 MiB para los cuatro procesos y el generador, 230 MiB para PostgreSQL), el límite de 245 MiB de generación antigua de Node por proceso y los valores de PostgreSQL de producción (45 conexiones, shared_buffers 32 MiB, work_mem 4 MiB y maintenance_work_mem 64 MiB). Por seguridad se deshabilitó el intercambio de los contenedores de prueba y se limitó la CPU a 0,21 para la aplicación y 0,14 para la base. Producción no tiene esos topes de CPU. Se usó un volumen temporal en el disco existente sin puertos publicados. La latencia observada excluye el navegador, el túnel y la red externa.

| Operación | Cantidad | Mediana | p95 | Máxima |
|---|---:|---:|---:|---:|
| Compras y ventas | 264 | 7,751 s | 9,530 s | 12,768 s |
| Lecturas del Libro Diario | 264 | 5,461 s | 7,491 s | 8,953 s |
| Exportaciones PLE 5.1 | 16 | 11,761 s | 22,098 s | 22,098 s |
| Respaldos completos cifrados | 16 | 30,061 s | 33,374 s | 33,374 s |
| Verificaciones de integridad | 16 | 1,806 s | 3,405 s | 3,405 s |

En las rondas 3, 13, 23 y 33 cada estudio lanzó un respaldo, una exportación, una compra y una lectura. Cada exportación comprobó las 2.000 líneas de un asiento de octubre del estudio correspondiente. Las operaciones corrientes de noviembre fueron 140 compras y 124 ventas. Los cuatro diarios finales cuadraron con 66 asientos por empresa, numeración única dentro de cada diario y pertenencia correcta. Se verificaron los respaldos y su RUC, sin restaurarlos. No se probaron PDF ni XLSX en esta carga.

Se observaron hasta 32 conexiones de prueba por muestreo de procesos y un mínimo de 596 MiB disponibles en el servidor. El grupo de aplicación llegó a 464 MiB y PostgreSQL alcanzó su límite con caché incluida. El servidor intercambió 67 páginas. Las comprobaciones de Sync indicaron estado saludable y la portada local de Planillas respondió HTTP 200. No se detectaron reinicios. No se midieron transacciones internas de estos servicios ni el saldo de AWS. Los contenedores y volúmenes temporales se eliminaron.

Para el piloto conviene escalonar los respaldos entre estudios y separar las exportaciones pesadas de las horas de registro. El resultado no acredita tiempos comerciales para 16 usuarios sostenidos ni demuestra que producción sin topes de CPU tenga la misma latencia.

## Repetición con turnos de trabajo y conexiones reutilizables

**La mediana cumple el objetivo de 2,5 segundos para lecturas y escrituras. El p95 sigue fuera del objetivo.** Se repitió el escenario anterior con las mismas cuotas preventivas y la misma cadencia. Un primer intento se detuvo por intercambio de memoria antes de completar la preparación. La repetición comenzó después de verificar 35 segundos sin nuevas páginas enviadas al disco y mantuvo todos los cortes de protección.

| Operación | Cantidad | Mediana | p95 anterior | p95 actual | Máximo |
|---|---:|---:|---:|---:|---:|
| Compras y ventas | 280 | 2,395 s | 9,530 s | 6,633 s | 8,792 s |
| Lectura del Diario | 280 | 1,241 s | 7,491 s | 4,844 s | 8,244 s |
| Exportación PLE 5.1 | 16 | 7,333 s | 22,098 s | 14,336 s | 14,336 s |
| Respaldo completo | 16 | 20,024 s | 33,374 s | 31,145 s | 31,145 s |
| Verificación | 16 | 0,893 s | 3,405 s | 1,886 s | 1,886 s |

Se ejecutaron 37 rondas en 611,196 segundos después de preparar los cuatro estudios. Las 148 compras y 132 ventas dejaron 70 asientos por empresa, con balance, pertenencia y numeración comprobados. No se registraron errores. Las cuatro rondas pesadas verificaron 32.000 líneas en total y la integridad y el RUC de los 16 respaldos. No se restauraron estas copias ni se generaron PDF o XLSX en AWS. La restauración se probó por separado en PostgreSQL local.

La aplicación central conserva un proceso por estudio para aislar los mapas de conexiones, contexto de licencias y configuración. En Linux con Node 26 y un mismo espacio de red, los nombres abstractos de sockets coordinan un respaldo y una exportación PLE a la vez. No hay intercambio de datos contables. Las 49 muestras con turnos activos mostraron como máximo uno de cada clase, con ambos activos en 19 muestras. La espera tiene un límite de 75 segundos y no garantiza orden de llegada. Las copias previas a restauraciones con bloqueo exclusivo quedan fuera para evitar interbloqueos. El programador procesa una empresa vencida por revisión y distribuye inicios por base de control con un desfase de hasta 239 segundos además de la espera entre revisiones. Una acumulación de empresas puede retrasar las copias.

Se da prioridad local a escrituras durante un máximo de ocho segundos antes de iniciar trabajo pesado. La lectura PLE 5.1 oficial recorre lotes de 256 detalles en una sola instantánea y conserva el texto final para validación, registro y descarga. Se evita cargar todos los detalles a la vez. El historial de exportaciones en memoria y el texto final aún pueden crecer con el tamaño y la cantidad de archivos. Las conexiones ociosas del piloto se conservan 25 segundos, con seis conexiones de control y tres por empresa. Se filtran permisos por empresa y PostgreSQL suma los importes de cada asiento.

Se muestrearon hasta 32 conexiones de prueba y un mínimo de 593 MiB disponibles. El servidor intercambió 78 páginas durante la repetición. La aplicación con el generador alcanzó aproximadamente 458 MiB en el muestreo. Los contadores de Linux confirmaron limitación de CPU en ambos contenedores. Sync y Planillas no se reiniciaron y las sondas de salud y portada respondieron. No se midió la latencia de sus transacciones internas ni se verificó la facturación. Se retiraron las bases de prueba y se publicó únicamente el servidor del ERP. Se recomienda mantener un piloto supervisado, sin prometer tiempos de respuesta de 2,5 segundos para 16 usuarios.

## Optimización del p95 en el piloto central

**Objetivo de 2,5 segundos cumplido para contabilización y lectura del Libro Diario en el ensayo final.** El escenario conserva los cuatro estudios, cuatro sesiones numeradas de un titular por estudio, una empresa ficticia por estudio, las cuotas de CPU de 0,21 y 0,14, los límites de memoria y PostgreSQL y la secuencia de trabajo del ensayo sostenido anterior. No representa 16 titulares distintos ni una jornada completa. No se descartan las solicitudes de arranque.

El primer intento se detuvo durante la preparación por intercambio de memoria. Tras estabilizarse el servidor se completaron dos mediciones. La primera, de 609,886 segundos, consolidó las consultas de acceso, evitó repetir el bloqueo del período de compras y mantuvo las conexiones del piloto hasta 65 segundos de inactividad. La segunda añadió la agrupación de lecturas antes de enviar SQL. Las solicitudes del mismo titular se agrupan hasta 30 ms, comprobando individualmente el número y el identificador de sesión. Para permisos se distingue además la empresa y para el Diario también el período, con ventanas de 10 ms. Se retira la entrada antes de iniciar la consulta para impedir que una solicitud nueva reciba una lectura anterior.

| Operación | p95 previo | p95 intermedio | p95 final | Mediana final | Máximo final |
|---|---:|---:|---:|---:|---:|
| Contabilización | 6,633 s | 2,939 s | 2,203 s | 1,496 s | 8,198 s |
| Libro Diario | 4,844 s | 2,640 s | 1,901 s | 0,957 s | 6,703 s |
| Exportación PLE 5.1 | 14,336 s | 19,424 s | 16,080 s | 6,431 s | 16,080 s |
| Respaldo | 31,145 s | 33,526 s | 29,583 s | 19,628 s | 29,583 s |
| Verificación | 1,886 s | 1,603 s | 1,595 s | 0,694 s | 1,595 s |

En la repetición final se ejecutaron 37 rondas en 608,642 segundos. Cada serie de 280 solicitudes usa el dato en posición 266 al ordenar de menor a mayor. Siete escrituras y seis consultas excedieron 2,5 segundos, todas en la primera ronda. Hubo 148 compras, 132 ventas, 280 consultas y cero errores. Los cuatro diarios quedaron balanceados con 70 asientos cada uno, sin correlativos repetidos ni filas de otro estudio. Se verificaron 16 respaldos completos y 16 archivos PLE de 2.000 líneas. El p95 de exportaciones empeoró frente al ensayo previo y requiere seguimiento.

El pico muestreado fue de 24 conexiones de prueba sobre 45. La memoria disponible mínima muestreada fue de unos 612 MiB. Se registraron 86 páginas enviadas al intercambio. Las sondas de Sync y Planillas se mantuvieron saludables sin reinicios. No se midieron transacciones internas de esos servicios ni se tuvo acceso a facturación. No se crearon recursos de pago. Se retiraron los contenedores temporales y se publicó el servidor ensayado conservando la versión anterior.

## Arranque y Libro Diario con 4.000 líneas por archivo

En la instancia compartida se ejecutaron cuatro estudios aislados con una empresa de prueba y cuatro sesiones por estudio. Se conservaron los límites del ensayo anterior de 0,21 CPU y 520 MiB para aplicación y controlador, 0,14 CPU y 230 MiB para PostgreSQL. Dos intentos se detuvieron por actividad de intercambio de memoria. Tras estabilizarse el servidor se completaron 44 rondas en 732,467 s sin errores, con exportaciones y respaldos en las rondas 3, 13, 23 y 33.

La preparación con creación de datos y acceso tomó 176 s frente a 189 s anteriormente. El tiempo hasta responder al control de salud fue de 12,928 a 15,423 s con bases nuevas y de 4,565 a 6,766 s al reiniciar con bases existentes.

| Operación | Muestras | Mediana (s) | p95 (s) | Máximo (s) |
|---|---:|---:|---:|---:|
| Contabilización | 336 | 1,482 | 2,781 | 6,502 |
| Consulta | 336 | 0,889 | 2,306 | 5,202 |
| Libro Diario PLE | 16 | 6,794 | 11,290 | 11,290 |
| Respaldo cifrado | 16 | 23,752 | 32,880 | 32,880 |
| Verificación | 16 | 1,263 | 1,887 | 1,887 |

Superaron 2,5 s 29 contabilizaciones y 10 consultas. Se verificaron 176 compras y 160 ventas, 84 asientos por estudio, sin duplicados y con saldos cuadrados. Cada archivo de octubre incluyó 4.000 referencias y S/ 20.000 por lado. Se verificaron integridad y RUC de los respaldos. Quedaron fuera la restauración y los formatos PDF y XLSX.

Frente a 39fab91 con 2.000 líneas por archivo, el p95 de exportación pasó de 16,080 a 11,290 s y la mediana de 6,431 a 6,794 s. Los volúmenes difieren. En PostgreSQL local con 4.040 líneas idénticas, cinco ejecuciones por versión tras calentamiento dieron medianas de 245 y 161 ms con archivos y totales idénticos. El historial entrega metadatos y la descarga individual recupera el contenido por empresa e identificador.

Se observaron hasta 24 de 45 conexiones, un mínimo de 528 MiB disponibles y 13 páginas de intercambio en la ejecución completa. Se comprobó disponibilidad de Sync y Planillas sin medir sus operaciones internas. No se aprovisionaron recursos nuevos. No se verificaron cargos ni créditos.

## Repetición de 44 rondas con restauración bajo carga

Se reutilizaron la instancia, los límites y los datos sintéticos del ensayo de 4.000 líneas. Se prepararon consultas por conexión, se separaron códigos y UUID al buscar cuentas de compras y se redujeron los parámetros temporales de la carga inicial del plan contable. La compresión del respaldo usa nivel 2 y bloques agrupados, lo cual puede aumentar el tamaño del archivo. La restauración agrupa hasta 100 líneas de asiento por inserción dentro de la misma transacción.

El primer intento se detuvo durante la preparación por 566 páginas enviadas a intercambio (límite de 512). Tras 90 segundos estables, la preparación duró 173 s frente a 176 s. Las bases existentes respondieron al control de salud en 4,327 a 4,717 s. La memoria del grupo de aplicación y controlador al terminar la preparación fue de 348 MiB. No se dispone de una comparación del pico de arranque en condiciones idénticas.

La fase de carga duró 707,402 s. Cada estudio utilizó cuatro sesiones numeradas de una cuenta y una empresa aislada. Se lanzaron solicitudes sincronizadas cada 15 s como mínimo, con respaldos y exportaciones en las rondas 3, 13, 23 y 33. Se midió HTTP interno en AWS, sin la latencia de Internet.

| Operación | Muestras | Mediana (s) | p95 (s) | Máximo (s) |
|---|---:|---:|---:|---:|
| Contabilización | 336 | 1,258 | 2,656 | 5,897 |
| Consulta | 336 | 0,849 | 1,981 | 4,599 |
| Libro Diario PLE | 16 | 6,321 | 10,226 | 10,226 |
| Respaldo cifrado | 16 | 17,635 | 29,837 | 29,837 |
| Verificación | 16 | 1,502 | 2,195 | 2,195 |

Con el percentil por rango más próximo, 25 escrituras y 6 lecturas superaron 2,5 s, incluidas 7 escrituras y 4 lecturas en la primera ronda. El p95 de escritura excedió la meta en 156 ms. Las 176 compras y 160 ventas produjeron 84 asientos únicos por estudio, sin errores ni descuadres. Se comprobaron las 64.000 líneas PLE, los totales por archivo y los 16 respaldos.

Después del cuadre se restauró una empresa de prueba al corte de la ronda 33. En paralelo se lanzaron 12 consultas en los otros tres estudios y se comprobaron sus saldos, identidad y 84 asientos. La restauración duró 26,996 s y recuperó 6.319 registros. Se comprobaron 62 asientos en noviembre y se volvió a exportar octubre con 4.000 referencias y S/ 20.000 por lado. Esta fase adicional se excluye de los percentiles.

Se observaron 24 conexiones como máximo, 526.952 KiB disponibles como mínimo y 351 páginas enviadas a intercambio. Sync indicó estado saludable y Planillas devolvió HTTP 200 en los controles. No se midió latencia interna de sus operaciones ni se verificó facturación. Se retiraron los contenedores temporales y se reinició únicamente el ERP.

En el cliente local se verificaron 4.000 documentos en orden en ambos formatos, con 167 páginas en PDF. En dos ejecuciones la generación tomó 2,385 a 3,682 s en PDF y 1,875 a 3,303 s en Excel. Se comprobó cancelación y respuesta de la interfaz. Estas pruebas se ejecutaron por separado de la carga en AWS.

Para repetir las comprobaciones locales se requiere PostgreSQL de pruebas aislado y el entorno de exportación nativa.

```powershell
$env:TEST_BACKUP_VOLUMEN='1'
node --import tsx server/tests/real/test_pg_backup_b2.ts
$env:TEST_PLE_VOLUMEN='1'
node --import tsx server/tests/real/test_pg_fase_c_reportes.ts
node --import tsx server/tests/test_exportacion_reportes_nativa.ts
npm run lint
```
