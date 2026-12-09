# Postauditoría operativa de ATLOB ERP

9 de diciembre de 2026

Se revisaron código, rutas y pruebas del ERP, incluidos asientos y cierres, comprobantes, importación, cartera, bancos, conciliación, planillas, SUNAT, activos, inventarios, respaldos y despliegue. Los hallazgos de código indican lo que permite o impide cada flujo. Las conclusiones de operación se limitan a los recorridos comprobados con datos ficticios y PostgreSQL de pruebas.

## Correcciones para el piloto comercial

- **CSV de trabajadores.** Las fichas y el historial se guardan juntos en PostgreSQL. Un reintento devuelve el resultado del lote existente. Deshacer elimina las altas del lote si ninguna ficha fue editada o vinculada a un proceso laboral. El respaldo de empresa incluye el lote y remapea sus referencias al restaurar. Las instalaciones con bases separadas anteriores pueden preparar el esquema con el asistente del portable. [Importación de trabajadores](../../server/services/importacionTrabajadoresService.ts) · [Regresión PostgreSQL](../../server/tests/real/test_pg_bases_empresa.ts)
- **Compras y ventas.** La anulación verifica el origen, el período y el estado. El comprobante, el extorno y la deuda se actualizan en una transacción. El Diario y el Mayor muestran ambas mitades de la anulación. Se probó el rechazo de reintentos concurrentes y la reversión ante un fallo de auditoría. [Anulaciones](../../server/services/anulacionComprobanteService.ts) · [Regresión PostgreSQL](../../server/tests/real/test_pg_anulacion_comprobantes.ts)
- **Consolidación mensual.** Resuelve el período de la empresa y obtiene salidas valorizadas, devoluciones y compras desde PostgreSQL. Cuando faltan movimientos, el costo es cero. La pantalla muestra los asientos antes de confirmar y la confirmación valida la huella de la propuesta antes de contabilizar. Se probaron ambas modalidades de inventario, el extorno y la concurrencia. [Servicio](../../server/services/consolidacionMensualService.ts) · [Regresión PostgreSQL](../../server/tests/real/test_pg_matriz_contable.ts)
- **Licencias.** Hay emisión y renovación manual de planes demo, mensual y anual con firma Ed25519, vigencia, cupos y vínculo a la instalación. La web y el escritorio conectado consumen el cupo del mismo servidor. La instalación conserva lectura y respaldos por administrador tras vencer. [Operación de licencias](../engineering/LICENCIAS.md)

## Acceso para referidos

La prueba con una empresa ficticia validó el acceso web, la autenticación, una escritura permitida con licencia vigente, el rechazo de una licencia vencida, la renovación anual y el rechazo de un archivo alterado. En modo piloto el servidor escucha solo en la interfaz local, cierra el alta inicial por HTTP y limita la importación CSV a trabajadores.

El [enlace de ERP del sitio comercial](https://atlobconsultores.com/app/erp) abre la solicitud de invitación. Se verificó una redirección temporal exclusiva de esa ruta y el acceso a la página de software. El código del sitio permite habilitar después el enlace directo hacia `demo.atlobconsultores.com`. La demo temporal usa un túnel gratuito restringido al titular y una empresa ficticia con una cuenta de asistente. Una visita sin sesión recibió la redirección de autenticación de Cloudflare. La sesión dura hasta ocho horas con la PC encendida. La conexión permanente requiere un origen dedicado y configurar el subdominio. El plan Zero Trust disponible solicita autorizar cargos por excedentes. La instancia AWS disponible está reservada para los proyectos en producción. El cliente de escritorio conectado usa HTTPS de red privada. [Procedimiento de piloto](../operaciones/OPCIONES_DESPLIEGUE_ERP.md#piloto-por-invitación)

## Recuperación de la instalación

La prueba de recuperación completa usó dos clústeres PostgreSQL 18.6 en directorios y puertos separados de la misma PC. Con las escrituras del origen detenidas, se copió el clúster con su WAL y se verificó el manifiesto junto con los adjuntos. El destino recuperó la base de control, dos bases de empresa, roles restringidos y dos cuentas del ERP. Tras reiniciar el servicio y PostgreSQL coincidieron cuatro asientos, los saldos de CxP y CxC, las huellas del Libro Diario y las de dos adjuntos. Cada usuario mantuvo acceso solo a su empresa. El adjunto mayor pesó 24 MiB.

La copia verificada tomó 36,3 s. La restauración, el arranque y el cotejo tomaron 71,0 s en el destino local. El mismo ensayo pasó en una máquina virtual Linux independiente de GitHub Actions con datos generados allí. La prueba AWS queda pendiente de un destino dedicado. [Ensayo remoto aprobado](https://github.com/JimmyMayta29/SoftwareAtlob/actions/runs/48425477142) · [Procedimiento de recuperación](../operaciones/OPCIONES_DESPLIEGUE_ERP.md#piloto-por-invitación)

## Portable actualizado

Se reemplazó `release/ATLOB-ERP-2.0.0-Portable-x64-actualizado.exe` en su ruta existente. El cotejo verificó 24 componentes y conservó los otros dos ejecutables de entrega. La huella SHA-256 es `7c204537b587e2e6c4813de2953c461e9740e736dc6d18dbf427882b1f845264`. El portable sigue sin firma de Windows. Para instalaciones anteriores con bases separadas, respaldar la instalación y cerrar las sesiones antes de preparar la estructura desde el asistente del portable.

La corrida final de `npm run verify` completó las 60 suites generales y 5.299 aserciones, los bloques de PostgreSQL real, las pruebas de recuperación y el ensayo multiusuario. B2 verificó la reversión del lote CSV restaurado y recuperó 1.717 registros de un respaldo de 33.728.396 bytes. El p95 final fue de 1.847,50 ms y la visibilidad entre usuarios registró 57,07 ms. Algunas corridas previas excedieron el umbral de p95 bajo la misma batería. Los límites se mantuvieron en 2.500 ms de p95 y 5 segundos de visibilidad. [Prueba de bases separadas](../../server/tests/real/test_pg_bases_empresa.ts) · [Medición multiusuario](../../server/tests/real/test_pg_fase_d_multiusuario.ts)

La batería general del flujo remoto preexistente sigue requiriendo el proyecto de referencia del conector laboral. El ejecutor remoto no lo encuentra en un checkout del ERP. El ensayo de recuperación independiente no requiere ese proyecto externo. [Batería remota general](https://github.com/JimmyMayta29/SoftwareAtlob/actions/runs/48425477087/job/148737804254)

## Correcciones de rendimiento y Libro Diario

Compras y ventas reutilizan su transacción para las consultas que preparan el registro. Se redujeron viajes a PostgreSQL en la resolución de período y subdiario y en la contabilización. El período conserva su bloqueo y un asiento inválido conserva el correlativo disponible. El piloto mide las mismas 66 operaciones concurrentes, con límite p95 de 2,5 s y visibilidad inferior a 5 s. [Conexión](../../server/config/database.ts) · [Asientos](../../server/services/asientoService.ts) · [Prueba multiusuario](../../server/tests/real/test_pg_fase_d_multiusuario.ts)

En los perfiles comparables del lote de 66 operaciones, las transacciones SQL pasaron de 207 a 72 después de reutilizar la conexión. Se registra la auditoría en la sentencia que contabiliza para reducir el trabajo bajo el bloqueo del correlativo. Se agregó una prueba que modifica un borrador de venta entre su lectura y el registro. La versión se comprueba con la fila bloqueada antes de reservar el correlativo. [Registro de ventas](../../server/services/ventaService.ts) · [Prueba de concurrencia](../../server/tests/real/test_pg_fase_d_multiusuario.ts)

El Libro Diario y Libros Electrónicos usan el generador validado del TXT 5.1. Las salidas comparten el diseño de 21 campos, los datos persistidos de la empresa autorizada y los controles de exportación oficial. [Exportador](../../server/services/pleExportService.ts) · [Vista del Diario](../../src/components/views/LibroDiarioView.tsx)

## Correcciones de respaldos, SUNAT y aislamiento

- **Respaldos.** La exportación usa una instantánea PostgreSQL y aborta si falla alguna lectura. El reemplazo valida empresa, versión, tablas, conteos, huellas y referencias. La activación de archivos conserva la generación anterior hasta que PostgreSQL confirma la operación. Al reiniciar, el sistema usa el resultado persistido para recuperar los archivos. Se mantienen fuera del paquete las credenciales SUNAT, los usuarios y los roles. [Servicio de respaldo](../../server/services/backupEmpresaService.ts) · [Pruebas PostgreSQL](../../server/tests/real/test_pg_backup_b2.ts)
- **SIRE.** Las propuestas conservan su procedencia al volver a abrirlas. Un registro anterior sin procedencia queda por verificar. Las descargas reales fallan si el servicio no entrega un ticket, un estado válido o un reporte. El conciliador genera el TXT de reemplazo para revisión y presentación manual. La aceptación directa permanece indisponible hasta integrar y verificar su constancia oficial. [Servicio SIRE](../../server/services/sireService.ts) · [Conciliador](../../server/services/conciliadorSireService.ts)
- **Aislamiento.** El contexto SQL de empresa y usuario se establece por transacción. Las rutas históricas de exportación verifican la membresía. El enrutamiento por bases separadas valida identidad, catálogo de migraciones y permisos de conexión antes de iniciar. [Conexiones](../../server/config/database.ts) · [Validación de bases](../../server/config/almacenamientoEmpresas.ts) · [Prueba de bases separadas](../../server/tests/real/test_pg_bases_empresa.ts)

## Hallazgos abiertos

| Prioridad | Hallazgo y efecto | Criterio para cerrarlo |
| --- | --- | --- |
| Crítica para presentación automatizada | Falta integrar la aceptación oficial y guardar la constancia de SUNAT. | Probar el adaptador contra el servicio autorizado y comprobar la respuesta y su persistencia. |
| Operación de despliegue | La instalación necesita configurar una vez el rol técnico de preparación. Las cargas admiten hasta 257 MiB cifrados y la validación admite hasta 256 MiB descomprimidos. | Verificar la configuración y la memoria disponible en las estaciones de destino. [Procedimiento](../operaciones/OPCIONES_DESPLIEGUE_ERP.md) |
| Alta | Las notas de crédito y débito del flujo independiente conservan dependencias de memoria. | Persistir la nota y sus referencias y probar la anulación de punta a punta en PostgreSQL. [Notas](../../server/services/notaCreditoDebitoService.ts) |
| Alta | Honorarios puede contabilizar antes de persistir el recibo. La cuenta por pagar se guarda en memoria y la anulación consulta columnas que difieren de las usadas en la inserción. | Registrar recibo, deuda y asiento en una transacción. Probar cancelación y reintento después de reiniciar. [Honorarios](../../server/services/honorariosService.ts#L214) |
| Alta | La planilla mensual confirma el asiento y el vínculo en operaciones separadas. Gratificaciones, CTS y beneficios todavía tienen caminos de contabilización o consulta que dependen de memoria. | Persistir estados y vínculos de nómina y verificar la concurrencia, el reinicio y la reversión de toda la operación ante error. [Planilla](../../server/services/planillaService.ts#L2261) · [Beneficios](../../server/services/planillaService.ts#L3083) |

Se actualizaron `dompurify` y `fast-xml-parser`. `npm audit --omit=dev` pasó de 10 avisos a 8, con 2 de gravedad alta y 6 moderados. Queda por resolver la cadena de ExcelJS, cuyo correctivo automático propuesto implica un cambio mayor. [Dependencias fijadas](../../package-lock.json)

## Cobertura y decisión de salida

La prueba previa de Tesorería comprobó restitución del saldo de pago y cobro, extorno y rechazo de repetición. Conciliación incluye importación, reversión y cierre. Los registros 7.1, 12.1 y 13.1 consultan PostgreSQL y generan XLSX. El 7.1 deja importes en blanco cuando faltan fechas de baja o desglose histórico. Kardex trabaja con promedio ponderado móvil. [Tesorería](INFORME_ANULACION_TESORERIA.md) · [Inventarios y activos](../../server/services/librosInventariosActivos.ts) · [Kardex](../../server/services/kardexService.ts)

La descarga integral de T-Registro sigue pendiente de los archivos oficiales según la última evidencia registrada. La revisión actual usó PostgreSQL, pruebas y datos de demostración. La certificación integral requiere resolver los hallazgos abiertos, repetir la recuperación y probar el piloto en las estaciones de oficina. La publicación general requiere además el aislamiento físico previsto y una validación del despliegue web. [Evidencia de T-Registro](../engineering/SINCRONIZACION_LABORAL_SUNAT.md) · [Plan de verificación](../engineering/PLAN_IMPLEMENTACION.md) · [Opciones LAN y SaaS](../operaciones/OPCIONES_DESPLIEGUE_ERP.md)

## Verificación anterior de rendimiento y Libro Diario

`npm run verify` terminó con código 0. Pasaron 54 suites generales, 5.006 aserciones de esa batería y los bloques de PostgreSQL real. La prueba integral registró un p95 multiusuario de 1.603,45 ms y una visibilidad entre usuarios de 100,40 ms. La concurrencia conservó los 60 asientos contabilizados, 30 comprobantes y sus cuentas de cartera, con correlativos únicos. Se verificaron la reversión ante error, la edición concurrente de ventas y sus registros de auditoría.

La regresión del Libro Diario comprobó en PostgreSQL dos respuestas con el mismo nombre y los mismos bytes, 21 campos por fila, fin de línea CRLF, indicador del período vacío y exclusión de datos en memoria.

En el cliente compilado, se registraron una compra y una venta en una empresa ficticia de septiembre de 2026. La descarga desde cada pantalla produjo el mismo nombre y 8 filas de 21 campos. Los dos archivos coincidieron con las respuestas del servidor y con la huella SHA-256 `8e1ef6ef7ca3da6417c17b550efa88dea148ef89c73e4e67ea4574f4646112d2`. Durante la configuración inicial, el registro del servidor mostró el rechazo de una escritura de auditoría por RLS. Corresponde identificar ese evento y comprobar que los eventos de configuración conserven su rastro persistente.

La compilación anterior conservó los tres ejecutables existentes en la carpeta de entrega.

## Verificación de respaldos, SUNAT y aislamiento

`npm run verify` terminó con código 0. Pasaron 54 suites generales, 5.012 aserciones y los bloques de PostgreSQL real. En el piloto de 66 operaciones, la latencia p95 fue de 2.110,17 ms con límite de 2.500 ms. Los cambios fueron visibles entre usuarios en 215,85 ms con límite de 5 segundos. [Prueba multiusuario](../../server/tests/real/test_pg_fase_d_multiusuario.ts)

En PostgreSQL real se verificaron el rechazo de respaldos incompletos, alterados y con referencias inválidas, la reversión ante un fallo después de publicar los archivos, la recuperación de los archivos ante una confirmación ausente y la persistencia desde otra conexión y otro proceso. Se comprobó que la restauración de la primera empresa conservó los datos y archivos de la segunda. La prueba en tres bases descartables verificó el enrutamiento y el reinicio, el rechazo de una empresa sin base y el rechazo de permisos de conexión cruzados. Estas comprobaciones cubren el reemplazo de una empresa existente y el enrutamiento de bases preparadas. [Prueba de respaldo](../../server/tests/real/test_pg_backup_b2.ts) · [Prueba de bases por empresa](../../server/tests/real/test_pg_bases_empresa.ts)

Con el servidor compilado para el portable, se generó, descargó, verificó y restauró un respaldo cifrado de la empresa demo. El manifiesto declaró 78 entradas y se restauraron 2.003 registros. Se comprobó el rechazo del archivo alterado y de una exportación PLE para una empresa sin autorización. En SIRE, la empresa demo bloqueó la descarga oficial. Una segunda empresa ficticia rechazó la consulta sin conexión, guardó y releyó una propuesta marcada como simulada y bloqueó su aceptación oficial. Las pruebas usaron datos ficticios y mantuvieron las operaciones de presentación y consulta real fuera de la demo.

En esa compilación volvió a observarse un rechazo de auditoría por RLS durante la configuración inicial. Las pruebas de la fase B2 descritas abajo repiten este flujo.

Se reemplazó `release/ATLOB-ERP-2.0.0-Portable-x64-actualizado.exe` en la ruta existente. El servidor, la interfaz empaquetada y los conectores coincidieron con la compilación. Los otros dos ejecutables conservaron su fecha y tamaño. SHA-256 del portable actualizado `db2a602da7d92e1d6c004845f7e884922a2a3ed9d455cca74b96d4a9d3fd9f0f`.

## Fase B2 y auditoría del alta

- **Migración.** La base de control guarda la asignación de cada empresa. El traslado bloquea el arranque del ERP durante la operación y conserva el origen. Se compararon los saldos, el Diario, los datos de planilla, inventario y activos y las huellas de archivos después de trasladar dos empresas ficticias y reiniciar. [Prueba PostgreSQL B2](../../server/tests/real/test_pg_bases_empresa.ts)
- **Restauración nueva.** La vista previa valida el paquete y registra su revisión en control. La restauración conserva el RUC, remapea los identificadores operativos y activa la empresa con membresía nueva para el administrador. Conserva la auditoría anterior como evidencia y comprueba la confirmación persistente antes de publicar una empresa tras un corte. [Servicio](../../server/services/trasladoEmpresaService.ts) · [Remapeo](../../server/storage/remapeoRespaldoEmpresa.ts)
- **Respaldos.** La exportación PostgreSQL usa cursor y cifra el ZIP por flujo. El manifiesto registra tamaños, huellas, conteos y catálogos. La programación local conserva su hora y zona. El reemplazo de la misma empresa requiere una copia anterior verificada y bloquea las transacciones concurrentes de esa empresa. El formato anterior con tablas en el nivel raíz conserva una ruta de lectura. [Exportación](../../server/storage/exportarRespaldoFlujo.ts) · [Programación](../../server/services/respaldoProgramadoService.ts)
- **Auditoría.** El alta y su evento se guardan en la misma transacción. El acceso exitoso o fallido registra su resultado en control y respeta las políticas de lectura. Se comprobó la reversión del alta cuando falla la escritura de auditoría. [Regresión](../../server/tests/verificar_auth_setup.ts)

La comprobación del registro contrastó 103 tablas y 244 claves foráneas con el catálogo PostgreSQL real. La demo trasladó dos empresas a bases independientes y restauró 1.714 registros como empresa nueva en otro estudio. Las pruebas compararon el Diario, balance, cartera, datos de negocio y huellas de documentos tras reiniciar. Se rechazaron el ZIP alterado, truncado o con contraseña incorrecta y el RUC duplicado. La programación concurrente generó una sola copia por ejecución y conservó separada la lista de la otra empresa.

La prueba cortó un proceso tras publicar archivos y antes de confirmar PostgreSQL. El reinicio revirtió la reserva. Otro corte ocurrió después de confirmar PostgreSQL y antes de activar la empresa. El reinicio completó la activación una sola vez. Un segundo proceso, iniciado antes de la primera activación del estudio receptor, leyó la empresa directamente desde su base física sin reiniciarse.

En la demo del servidor empaquetado se persistieron el alta y el primer ingreso. Se verificó un respaldo cifrado de 85 entradas, se rechazó una copia alterada, se generó la copia previa y se restauraron 2.003 registros de la misma empresa. La programación diaria quedó guardada con zona `America/Lima`.

`npm run verify` terminó con código 0 e incluyó las regresiones PostgreSQL de B2. La batería general aprobó 56 suites y 5.238 aserciones. El piloto de 66 operaciones concurrentes registró un p95 de 1.500,89 ms y una visibilidad entre usuarios de 64,67 ms, dentro de los límites de 2.500 ms y 5 segundos.

El portable se reemplazó en `release/ATLOB-ERP-2.0.0-Portable-x64-actualizado.exe`. Se compararon el servidor, los recursos de interfaz y los conectores con la compilación. SHA-256 de la fase B2 `2e6306ed8e9e5e78e08bafaff3d7959c6ea648508e2706c1d3656976bd800829`.

## Preparación automática y respaldos grandes

- **Bases por empresa.** El alta, el traslado y la restauración pueden crear su base y rol PostgreSQL, revocar la conexión pública y aplicar las migraciones antes de habilitar el acceso. El rol técnico se configura una sola vez. Para los destinos manuales vacíos también se aplica el esquema durante el traslado o la restauración. [Procedimiento](../operaciones/OPCIONES_DESPLIEGUE_ERP.md)
- **Restauración.** Las pantallas de revisión y restauración reciben el ZIP binario, hasta 257 MiB cifrados y 256 MiB descomprimidos. El servidor recibe la carga en un temporal que limpia al terminar. La validación y la escritura del respaldo siguen procesándose en memoria. El reemplazo de la misma empresa conserva la confirmación de RUC y la copia previa.

La demo de la interfaz empaquetada exportó un ZIP cifrado de 33.705.839 bytes (32,14 MiB). La vista previa aceptó el archivo y la restauración creó una empresa con 2.003 registros en su propia base PostgreSQL. La huella SHA-256 del adjunto coincidió y la empresa apareció en la cartera al terminar, sin recargar la aplicación. La prueba usó un estudio y datos descartables.

La batería de `npm run verify` pasó 57 suites generales y 5.265 aserciones. En PostgreSQL real se validaron el alta con 14 períodos y su plan contable, el traslado de dos empresas, el reemplazo de una empresa existente y la recuperación de 1.715 registros como empresa nueva desde un ZIP de 33.727.700 bytes. El reinicio conservó el Diario, los saldos y la huella del adjunto. La corrida final del piloto registró un p95 de 1.706,75 ms y una visibilidad de 82,31 ms. Las corridas iniciales midieron un p95 de 2.833,62 ms sobre la base de pruebas habitual y 8.031,07 ms en un clúster nuevo. Los límites siguen siendo 2.500 ms y 5 segundos, respectivamente. [Pruebas de migración y restauración](../../server/tests/real/test_pg_bases_empresa.ts) · [Piloto multiusuario](../../server/tests/real/test_pg_fase_d_multiusuario.ts)

Se reemplazó `release/ATLOB-ERP-2.0.0-Portable-x64-actualizado.exe` en su ruta habitual. Se verificaron 24 componentes del paquete. Los otros dos ejecutables conservaron su fecha y tamaño. SHA-256 `d783a68b448669e3d6ab90a4052d9562d4f6c5d454ddefafe856cf19e27f7e29`.

## Incorporación de movimientos de otro sistema

Los cuatro ZIP facilitados contienen tablas DBF agrupadas en movimientos, catálogos y libros auxiliares, además de índices y un ZIP de XML vacío. Se excluyeron filas marcadas como borradas y se cruzó el detalle anual con las cabeceras para evitar duplicar el detalle auxiliar. En 2024 se encontraron 13.924 cabeceras vigentes y 31.601 líneas. Los 13.897 asientos con importe cuadraron. Los 27 de importe cero quedaron identificados en el análisis.

La vista previa del período 2024-08 detectó 1.875 asientos con importe, 44 cuentas y 3 centros de costo ausentes en el catálogo de la empresa demo. El ERP bloqueó la confirmación. La revisión de estos ZIP se ejecutó con una base de prueba. El catálogo original y los libros auxiliares sirven de referencia para conciliar una migración completa del cliente. [Guía de incorporación](../operaciones/OPCIONES_DESPLIEGUE_ERP.md#incorporación-de-contabilidad-externa)

La prueba de escritorio del tiempo de espera cubrió el endpoint de confirmación. En la interfaz web se analizó y guardó un TXT sintético y se comprobó la escritura de un ZIP sintético en PostgreSQL. La regresión de base separada verificó el rechazo de una huella alterada, la repetición, un CUO con contenido distinto y la persistencia como borrador sin consumir correlativo. [Prueba en base separada](../../server/tests/real/test_pg_bases_empresa.ts)

La batería general de `npm run verify` aprobó 59 suites y 5.291 aserciones. En el piloto de PostgreSQL el p95 de latencia fue de 1.376,22 ms y los cambios se vieron entre usuarios en 53,75 ms. `npm run build` completó la compilación web.

El alcance de despliegue se mantiene en piloto local o en LAN. La validación de migraciones con un cliente requiere comparar los saldos del Diario y Balance, los auxiliares y sus adjuntos en un estudio de prueba. La publicación web general requiere su propia prueba de aislamiento, funcionamiento multiusuario y recuperación externa de control, bases y archivos. [Ruta de validación](../operaciones/OPCIONES_DESPLIEGUE_ERP.md#ruta-de-validación)
