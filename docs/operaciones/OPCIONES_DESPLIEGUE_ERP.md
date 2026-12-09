# Opciones de despliegue de ATLOB ERP

9 de diciembre de 2026

## Estado verificado

El portable ejecuta la aplicación en Windows. El proyecto también dispone de un servidor Node.js con HTTPS para red privada. La configuración del cliente remoto de escritorio valida el destino de LAN y la producción habilita el cliente web mediante `ALLOW_WEB_UI`. El piloto de oficina debe probarse en las PC que realmente usarán el sistema. [Guía de escritorio](GUIA_INSTALACION_ATLOB_DESKTOP.md) · [Servidor](../../server.ts) · [Configuración del cliente](../../desktop/desktop-config.cjs)

El portable usa por defecto una `DATABASE_URL` con políticas por empresa. En modo separado `DATABASE_URL` identifica el control, que conserva la asignación de cada empresa. Los destinos automáticos tienen base y rol propios. Los destinos configurados con `EMPRESA_DATABASE_URL_*` también son compatibles. PostgreSQL real comprueba la migración, el reinicio y el rechazo de conexiones cruzadas. [Plan de arquitectura](../engineering/PLAN_IMPLEMENTACION.md) · [Conexiones](../../server/config/database.ts) · [Prueba de aislamiento](../../server/tests/real/test_pg_bases_empresa.ts)

### Traslado y recuperación

1. Para activar la preparación automática, configure `EMPRESA_DATABASE_PROVISION_URL` una vez en el entorno del servidor o del proceso que inicia el portable. Use una base de mantenimiento del mismo clúster y un rol técnico exclusivo con `CREATEDB` y `CREATEROLE`, sin `SUPERUSER` ni `BYPASSRLS`. Restrinja `CONNECT` de `PUBLIC` en el control y en los destinos existentes y conserve las variables y claves de instalación en el entorno privado del servicio. El ERP crea y restringe los destinos nuevos y aplica el esquema antes de activar la empresa.
2. Para mover empresas existentes, detenga las instancias del ERP y ejecute `npm run empresa:migrar -- UUID_EMPRESA UUID_ADMINISTRADOR` por cada empresa. El traslado conserva UUID y archivos y deja recuperable el origen. Para utilizar un destino existente, pase el nombre `EMPRESA_DATABASE_URL_DESTINO` como tercer argumento. El ERP puede aplicar las migraciones a ese destino si está vacío y supera las comprobaciones de aislamiento.
3. Para recuperar un ZIP, entre en **Mis empresas → Restaurar empresa**, adjunte el archivo, revise el resultado y elija **Crear base automáticamente** o un destino disponible. Confirme el RUC. La restauración asigna acceso al administrador actual y rechaza un RUC que ya exista en el estudio.
4. Para reemplazar los datos de una empresa desde **Respaldo de empresa**, puede elegir una copia de la lista o **Restaurar archivo**. Se genera y verifica una copia previa. Las cargas admiten hasta 257 MiB cifrados y el paquete puede contener hasta 256 MiB descomprimidos. Si existe un proxy intermedio, configure su límite y tiempo de carga para estos recorridos.

Con la preparación automática activa, **Nueva empresa** también crea y migra la base antes de habilitar el acceso. Conserve `BACKUP_ENCRYPTION_KEY` al mover o recuperar la instalación, ya que las conexiones de los destinos automáticos dependen de esa clave. [Configuración de bases](../../server/config/aprovisionarBaseEmpresa.ts)

`npm run verify` exige `TEST_ADMIN_DATABASE_URL` para crear y eliminar bases y roles descartables y `TEST_DATABASE_URL` para la batería PostgreSQL general. Use servidores de prueba locales separados de las bases de clientes. [Prueba de migración y restauración](../../server/tests/real/test_pg_bases_empresa.ts)

Los adjuntos usan un directorio persistente local. Los reportes laborales de SUNAT usan un conector que depende de un navegador y cuya compatibilidad debe probarse en el entorno de destino. [Almacenamiento](../../server/storage/archivosEmpresa.ts) · [Conector laboral](../engineering/SINCRONIZACION_LABORAL_SUNAT.md)

La configuración de estudio está definida como registro único. Si el piloto debe alojar varios estudios, cada uno necesita aprovisionamiento y control propios o un cambio explícito de ese modelo. [Configuración del estudio](../../server/db/schema_fase7.sql#L14)

## Incorporación de contabilidad externa

En **Libro Diario → Importar movimientos**, el administrador o contador sénior puede adjuntar un juego ZIP con las tablas DBF de cabecera y detalle del mismo ejercicio, o un TXT del Libro Diario 5.1. El ZIP puede incluir los catálogos de cuentas y terceros. El TXT admite movimientos ordinarios en soles y valida el RUC inscrito en el nombre oficial cuando se conserva ese nombre. [Descripción del formato](https://emprender.sunat.gob.pe/comprobantes-libros/registros-libros-electronicos/programa-libros-electronicos-ple)

Elija un período abierto y un subdiario que admita movimientos manuales. La validación compara cuentas, centros de costo, documentos y cuadre. La confirmación exige el RUC de destino y guarda en una transacción los asientos como borradores. El CUO y una huella impiden volver a importar el mismo movimiento o reemplazar un CUO con datos distintos. Las copias nativas sin RUC comprobable requieren que el operador verifique la empresa de origen antes de confirmar.

La copia de origen puede agrupar movimientos, catálogos, libros auxiliares e índices en varios ZIP. La lectura utiliza las tablas de cabecera y detalle anual, cruza los terceros para conservar sus referencias y muestra el tamaño del plan de cuentas de origen. Las pruebas de migración completa deben incluir cuentas, anexos, cartera, compras, ventas, bancos, activos, inventario, planillas y adjuntos con su comprobación de saldos. Para una edición que genera una base Access dentro de un ZIP o un archivo `.backup`, se requiere una empresa de prueba y la versión de origen antes de habilitar un lector nativo.

## Alternativas

| Modalidad | Arquitectura | Operación |
| --- | --- | --- |
| Local en una PC | Portable y PostgreSQL 18 en la misma PC. Archivos en volumen persistente con permisos del usuario de servicio. | Apropiada para una estación. Requiere copias fuera del equipo, restauración probada y un procedimiento de actualización. |
| Red privada del estudio | PC o servidor dedicado con el ERP y PostgreSQL. Clientes por HTTPS interno, acceso por la subred autorizada. Acceso remoto por VPN cuando se requiera. | Un punto de respaldo, actualización y monitoreo. Verificar en tres PC los permisos de usuarios, la confianza del certificado, la latencia y la recuperación tras reiniciar. |
| SaaS | Navegador por un dominio HTTPS. API de Node.js LTS detrás de un balanceador o proxy. PostgreSQL privado con una base de control y una por empresa. Adjuntos versionados, secretos fuera de la imagen y trabajos persistentes. | Administración central de usuarios y empresas, alertas, copias y recuperación. Requiere aprovisionamiento repetible, protección de sesiones y aislamiento probado. |

En LAN, PostgreSQL puede escuchar solo en el host del servidor cuando el backend vive allí. Las estaciones acceden al ERP por HTTPS. Documentar quién administra certificados, parches, energía de respaldo, copia externa y recuperación. Caddy es una opción de proxy para una instalación que elija servir también el navegador, con una cadena de confianza distribuida a sus estaciones. [Guía LAN existente](GUIA_ACCESO_USUARIOS_LAN.md) · [HTTPS y proxy](https://caddyserver.com/docs/quick-starts/reverse-proxy)

Para SaaS, un ejemplo comparable es Cloud Run con PostgreSQL 18 en Cloud SQL, conectividad privada y almacenamiento de objetos versionado. El servidor requiere un adaptador de almacenamiento antes de usar un entorno con disco efímero. Otra opción es una máquina virtual supervisada con PostgreSQL administrado, con mayor control sobre requisitos del conector laboral. Elegir región después de medir desde Perú y revisar residencia, copias, soporte y subencargados. [Node.js LTS](https://nodejs.org/en/about/previous-releases) · [Regiones de Cloud Run](https://docs.cloud.google.com/run/docs/locations) · [Versiones de PostgreSQL](https://docs.cloud.google.com/sql/docs/postgres/db-versions) · [Conexión privada](https://docs.cloud.google.com/sql/docs/postgres/connect-run) · [Sistema de archivos de Cloud Run](https://docs.cloud.google.com/run/docs/container-contract) · [Versionado de objetos](https://docs.cloud.google.com/storage/docs/object-versioning)

## Ruta de validación

1. **Piloto en LAN.** Verificar altas de empresa, compras, ventas, asientos, revisión, cierre, reportes y restauración con datos demo. Repetir acceso de tres sesiones reales durante una hora, con reinicio de servidor y recuperación en otro destino. Establecer responsables y registrar tiempos máximos de recuperación y pérdida tolerable.
2. **Verificar el aislamiento en destino.** Repetir el traslado de una empresa ficticia en el entorno de la oficina y cotejar solicitudes, trabajos en segundo plano, conteos, saldos y huellas. [Permisos de PostgreSQL](https://www.postgresql.org/docs/18/ddl-priv.html)
3. **Ensayar recuperación.** Validar exportación por empresa, recuperación de PostgreSQL a un punto en el tiempo y restauración coordinada de la base de control, bases de empresas y adjuntos. Ensayar interrupciones durante la copia y durante la activación de una restauración. Los roles y credenciales SOL se vuelven a aprovisionar por su canal. [Recuperación con WAL](https://www.postgresql.org/docs/18/continuous-archiving.html) · [Exportación de una base](https://www.postgresql.org/docs/18/app-pgdump.html) · [Recuperación administrada de referencia](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/pitr)
4. **Entorno web de pruebas.** Probar dos estudios y dos empresas con datos sintéticos. Revisar sesiones, MFA, permisos, defensa contra solicitudes cruzadas, límites de autenticación compartidos, aprovisionamiento de administradores y supervisión. Medir latencia con escrituras y descargas simultáneas. Verificar que los trabajos y adjuntos sobreviven al reemplazo de una instancia. [Sesiones web](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) · [Express detrás de un proxy](https://expressjs.com/en/guide/behind-proxies/)
5. **Piloto con invitación.** Resolver los hallazgos críticos del informe, ensayar la migración de un estudio, probar reversión y dejar definidos soporte, recuperación y bajas. Evaluar el alta pública después de completar el piloto y medir la capacidad disponible.

Antes de alojar datos reales, identificar a responsables y encargados, qué información se transfiere, ubicaciones de base, copias y registros, y obligaciones sobre registro, comunicación de transferencias y gestión de incidentes según el caso. [Reglamento peruano de protección de datos personales](https://busquedas.elperuano.pe/dispositivo/SE/2349653-1) · [Trámite de flujo transfronterizo](https://www.gob.pe/9253-inscribir-flujo-transfronterizo-de-datos-personales)

Comparar el costo de LAN por equipo, energía, respaldo y soporte con el de SaaS por cómputo, PostgreSQL, almacenamiento, tráfico, copias, registros y soporte. Cotizar cuando estén definidos número de empresas, volumen de adjuntos, concurrencia, región y objetivos de recuperación.
