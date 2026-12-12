# Entrega Windows 2.0.1

Trabajo realizado el 11 y 12 de diciembre de 2026. Continúa la organización e integración de consultas aprobadas por el usuario. La entrega incorpora su decisión de consultar el tipo de cambio desde una fuente oficial sin token y de retirar los ejecutables antiguos tras validar el nuevo.

## Cambios

- La consulta SBS obtiene compra y venta en dólares de las series oficiales PD04639PD y PD04640PD del BCRP, sin credenciales. Valida las series, la fecha exacta y los importes; informa fechas sin publicación y conserva el ingreso manual. La opción SUNAT mantiene su credencial independiente.
- El escritorio carga la credencial RUC desde consultas.bin, cifrado mediante safeStorage/DPAPI en el perfil de Windows. El importador solo admite las dos variables de consultas, conserva claves omitidas y permite recuperar una configuración ilegible desde un origen válido. No modifica la conexión de instalación ni incorpora claves al EXE o los respaldos de empresas.
- El alta de empresas consulta mediante GET /api/consultas/ruc/:ruc, con autenticación y rol ADMINISTRADOR. Esta ruta evita que el control general de pertenencia interprete consulta-ruc como identificador de empresa. La prueba HTTP monta el enrutador completo.
- El inicio obtiene la versión de package.json y muestra 2.0.1. Se añade npm run dist:portable para reproducir la distribución y npm run consultas:escritorio para preparar la configuración privada del escritorio.

La fuente BCRP utiliza Set para septiembre y ocasionalmente agrega un aviso técnico HTML después del JSON. Se admite únicamente esa cola reconocida; una página HTML, otro objeto JSON, importes inválidos, series distintas o una fecha diferente son rechazados. La indisponibilidad del servicio se informa sin inventar tasas.

## Comprobaciones

El servidor de producción contenido en el paquete se ejecutó contra atlob_test local, con un usuario temporal y secretos aislados. Se comprobaron RUC real usando la configuración cifrada, modo de instalación LOCAL y cotizaciones SBS del 3 de junio de 2024 (3.726 / 3.736) y 2 de septiembre de 2024 (3.753 / 3.768). El usuario temporal y los archivos propios de esa prueba se retiraron al terminar.

El EXE portable final abrió su pantalla de inicio con versión 2.0.1 y PostgreSQL local en línea mediante un perfil temporal conectado exclusivamente a la base de pruebas. Se cerró su ventana después de la observación. Esta comprobación acredita arranque y conexión; no equivale a una prueba visual de todos los formularios.

La compilación final terminó con código 0. El escaneo del app.asar generado examinó 74 archivos, 56 de texto, con cero hallazgos de secretos. Las pruebas de configuración cifrada cubren validación, ausencia de texto claro, conservación de claves y recuperación de configuración ilegible.

Las dos primeras verificaciones completas de esta continuación se detuvieron en el umbral de rendimiento existente: p95 de 2.638,05 y 3.676,89 ms frente a un máximo de 2.500 ms; la segunda no tuvo empaquetado ni interfaz simultáneos. La prueba multiusuario ejecutada por separado, instrumentando tiempos SQL sin parámetros, aprobó con p95 de 1.778,97 ms y persistencia tras reconectar. No se modificaron código contable, casos ni umbrales para obtener ese resultado. La causa exacta de la variación no quedó demostrada; las mediciones se conservan como evidencia local.

Una tercera ejecución, con base nueva, registró p95 de 2.524,08 ms y también fue rechazada por el límite existente. La repetición completa final utiliza tanto TEST_DATABASE_URL como TEST_ADMIN_DATABASE_URL en un PostgreSQL 18 descartable, con atlob_test nueva y rol contabilidad_app sin privilegios de superusuario, creación de bases/roles ni evasión de RLS. No depende del estado acumulado de la base habitual ni modifica su configuración.

Resultado final de npm run verify: **APROBADO, código 0**, con PostgreSQL real. Se restauraron 1.717 registros en una empresa nueva desde un archivo de 33.728.380 bytes; el adjunto mantuvo su SHA-256 y se verificaron Diario, balance, cartera y archivos tras reiniciar. El clúster temporal se detuvo y eliminó al finalizar. El perfil temporal utilizado para el arranque del EXE también se eliminó después de comprobar el cierre de sus procesos.

En la ejecución final del 12 de diciembre, las 64 suites aprobaron con 5.402 aserciones y la prueba multiusuario registró p95 de 1.526,82 ms, sin cambios de casos ni umbrales. Esta medición no invalida los fallos de rendimiento anteriores ni demuestra por sí sola su causa.

## Distribución y limpieza

Ejecutable: release/ATLOB-ERP-2.0.1-Portable-x64.exe, Windows x64 portable, 420.484.273 bytes. Su copia en release es idéntica al paquete compilado y probado. El archivo adyacente .sha256 permite comprobar su integridad.

SHA-256: CF28D7C68EB1057A977836E9D44D6B9A6B45C14D06922D00E32B3BB2C63F0332.

Después de validar el nuevo archivo se retiraron las distribuciones Portable y Setup 2.0.0 de release y 0.0.0 del archivo histórico, las dos copias desempaquetadas 2.0.0 y sus metadatos obsoletos. Se comprobaron sus versiones, rutas absolutas, ausencia de enlaces y de procesos que las estuvieran usando. Se retiraron ocho rutas con 1.638.430.645 bytes en total. El inventario local conserva rutas, tamaños y hashes de los ejecutables retirados; release contiene únicamente el nuevo portable y su SHA-256.

El escaneo final de nombres, textos y documentación, incluidos archivos ocultos, no encontró referencias retiradas. Las 16 revisiones disponibles de README tampoco presentaron coincidencias; no se reescribió historial.

Se conservan datos por empresa, respaldos, configuración operativa, dependencias y herramientas de compilación. La eliminación local previa de Iniciar-Escritorio.bat permanece fuera de este cambio. No se declaran certificadas fases generales del plan de implementación.
