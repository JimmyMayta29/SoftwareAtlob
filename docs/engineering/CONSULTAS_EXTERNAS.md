# Consultas de contribuyentes y tipo de cambio

## Configuración del servidor

En Linux, construir la imagen con `docker build -t atlob-erp-runtime:1 - < desktop/Dockerfile.servidor`. Incluye el almacén de certificados que usa el conector SIRE y Chromium para las consultas SOL. Configurar `APISPERU_TOKEN` mediante el entorno privado del servicio web y recrear ese servicio al cambiarlo. La consulta de RUC al registrar una empresa utiliza esta configuración del estudio.

Para PDF en el servidor Linux, configurar `REPORT_FONT_DIR=/app/fuentes`. En esa carpeta se pueden enlazar `ARIALN.TTF` y `ARIALNB.TTF` a `/usr/share/fonts/truetype/liberation/LiberationSansNarrow-Regular.ttf` y `/usr/share/fonts/truetype/liberation/LiberationSansNarrow-Bold.ttf` respectivamente. Conservar los enlaces al cambiar de versión y comprobar la descarga autenticada de las dos fuentes.

Las consultas RUC usan el contrato existente del facturador local. Configure APISPERU_TOKEN en el .env privado del ERP; nunca use un prefijo VITE_. En esta instalación se reutilizó únicamente esa variable y se comprobó por HTTPS el RUC público 20131312955 con documento coincidente, razón social, dirección, estado y condición. No se copiaron otras configuraciones del facturador.

Desde 2.0.1, la opción SBS consulta sin token las series oficiales de compra PD04639PD y venta PD04640PD publicadas por el BCRP. Se comprueban serie, moneda USD, fecha exacta e importes antes de completar el formulario. Una fecha sin publicación se informa y no se sustituye por otra. La opción SUNAT usa el servicio configurado con TIPO_CAMBIO_API_TOKEN cuando está disponible. Sin esa clave consulta la serie SUNAT de api.apis.net.pe y exige que coincidan origen, fecha y moneda USD. El servicio público puede limitar la frecuencia de consulta. El ingreso manual sigue disponible y consultar no guarda una cotización.

El servidor HTTP carga su .env al arrancar. desktop:dev transmite solo esas dos variables desde el entorno o el .env del checkout al servidor local. Desde 2.0.1, el EXE también lee consultas.bin del perfil de Windows, cifrado mediante safeStorage/DPAPI. Las variables explícitas del entorno tienen precedencia. La clave no está dentro del ejecutable ni en las respuestas del servidor. Este archivo pertenece a la configuración de instalación, fuera de los datos y respaldos por empresa.

Para preparar o actualizar las credenciales del escritorio desde el checkout, en la misma cuenta de Windows que usa la aplicación, ejecutar npm run consultas:escritorio. El comando importa exclusivamente las dos variables de consulta del .env privado, conserva una credencial existente si falta en el origen, y permite regenerar un archivo cifrado ilegible cuando hay claves válidas de origen. No modifica instalacion.bin ni su conexión PostgreSQL. En esta PC se preparó RUC mediante ese procedimiento.

Un cliente conectado por LAN realiza las consultas en el servidor central y no necesita el token en su equipo. Ese servidor debe ejecutar el código actualizado; actualizar solo el cliente no reemplaza el backend central.

## Uso

- Clientes y proveedores: ingresar RUC, consultar, revisar y Guardar Anexo. Se conserva el rol elegido y se puede guardar una edición explícita de nombre o dirección.
- Compras, ventas, emisión, honorarios y caja/bancos: el selector compartido permite consultar y después guardar/seleccionar. Un directorio local se identifica como información sin verificación actual; la acción de actualizar fuerza la consulta externa.
- Propuestas de compras y ventas: Consultar RUC abre una ficha sin modificar el documento original ni sus importes.
- Alta de empresa: un administrador puede consultar antes de crear la empresa y completar sus datos. La consulta por sí sola no crea empresas ni anexos.
- Tipo de cambio: elegir fecha y fuente SBS para consultar sin token; revisar y guardar. SUNAT se usa cuando su servicio independiente está configurado. Los demás módulos continúan leyendo las cotizaciones persistidas.

Cambiar RUC o empresa descarta los datos de consulta anteriores. Una respuesta tardía no completa un documento diferente ni una ventana cerrada. Los campos editados durante la consulta no se sobrescriben con su respuesta.

## Comportamiento ante errores

No se generan contribuyentes, direcciones ni tasas ficticios. Un estado o condición ausente se conserva como DESCONOCIDO; no se interpreta como ACTIVO/HABIDO. Los errores de consulta no bloquean el ingreso manual. Los fallos de PostgreSQL se informan sin reemplazar datos por un respaldo silencioso en memoria. Los fixtures de TC en memoria solo se admiten en NODE_ENV=test sin conexión PostgreSQL.

GET /api/empresas/:id/sunat/consulta-ruc/:ruc es informativo y exige acceso a esa empresa. POST en esa ruta y el guardado de anexos exigen ADMINISTRADOR, CONTADOR_SENIOR o ASISTENTE_CONTABLE. La consulta de alta GET /api/consultas/ruc/:ruc requiere ADMINISTRADOR autenticado.

## Comprobaciones

Las suites aisladas prueban contrato, identidad, errores, autorización, ausencia de credencial, guardado explícito y fallos de almacenamiento. La prueba real server/tests/real/test_pg_consultas.ts rechaza conexiones fuera de atlob_test local con contabilidad_app, verifica aislamiento y persistencia y revierte todos sus fixtures. Forma parte de npm run test:pg y npm run verify.

La verificación del paquete utiliza su app.asar real, comprueba la ausencia de secretos y prueba el servidor empaquetado. Los resultados y el ejecutable 2.0.1 se documentan en el informe de entrega. Estas comprobaciones no declaran fases generales del plan terminadas.

Contratos consultados: [RUC](https://apisperu.com/servicios/dniruc), [tipo de cambio](https://tipocambio.apisperu.com/doc).

Fuente pública SBS: [catálogo de series del BCRP](https://estadisticas.bcrp.gob.pe/estadisticas/series/diarias/tipo-de-cambio-nominal). La fuente devuelve septiembre como Set y puede añadir avisos HTML después de su objeto JSON; el lector admite únicamente esa cola técnica reconocida y valida todos los datos antes de utilizarlos. El portal directo SUNAT rechazó la consulta pública desde este equipo, por lo que no se utilizó para simular una cotización SUNAT.

## Consulta del T-Registro en el servidor compartido

El conector valida el origen del formulario SOL antes de ingresar las credenciales. Puede volver a abrir la página pública una vez si falla la navegación. Cada fila TRA se solicita con un único clic. El ERP valida RUC, documento, estado y duplicados antes de actualizar el padrón en una transacción. Las fichas quedan pendientes de revisión. El sueldo inicial no determina el importe devengado de un período.

En Linux con LABORAL_SUNAT_BIN=/app/laboral-sunat se puede usar el canal local de deploy/laboral. Requiere Docker, la imagen local atlob-erp-runtime:1 con Chromium y el montaje de /home/ubuntu/atlob-erp/app en /app en modo de solo lectura. El UID web debe coincidir con el dueño del socket. El directorio y el ejecutable deben estar protegidos frente a escrituras del proceso web. El servicio arranca bajo demanda, procesa una sola solicitud por entrada estándar y devuelve el resultado por el mismo canal. No monta las bases, claves ni directorios de los estudios.

1. Verificar las rutas, la imagen y el usuario en ambas unidades. Copiar las unidades de deploy/laboral a /etc/systemd/system con propietario root y permisos 0644.
2. Ejecutar `systemctl daemon-reload` y `systemctl enable --now atlob-erp-laboral.socket`. Comprobar que el canal sea un socket con permisos 0600. Al enviar el objeto vacío y cerrar la escritura debe responder SOLICITUD_INVALIDA.
3. Publicar el ejecutable y el servidor en el mismo directorio, preservando el socket. Si se reemplaza el directorio se debe reiniciar la unidad de socket y renovar el montaje del ERP.
4. El motor tiene un límite de 230 segundos. La pantalla consulta el estado persistente si se corta la espera. Verificar el estado COMPLETADO y el total antes de aplicar las fichas. Para desactivar el servicio usar `systemctl disable --now atlob-erp-laboral.socket` en ausencia de consultas. Sin el socket se usa el ejecutable local y se requiere memoria suficiente para el navegador en el proceso web.

## Declaraciones PLAME del formulario 0601

En Planillas → Planilla mensual → PLAME SUNAT, seleccionar el ejercicio con el período de trabajo y pulsar Sincronizar. Se requiere el rol ADMINISTRADOR o CONTADOR_SENIOR en la empresa y su conexión SOL real. El servidor continúa en segundo plano aunque se cierre la ventana. La consulta es a demanda y no presenta declaraciones ni solicita envíos por correo.

- El conector consulta por trimestres hasta el mes actual de Lima y descarga cada anexo en un perfil temporal. Admite hasta 60 órdenes y 10 MiB de ZIP en conjunto por consulta. Si encuentra más páginas de resultados o un formato incompatible, descarta la consulta incompleta.
- Cada original se guarda por empresa y orden en sunat_laboral_registros. La migración schema_plame_sol.sql amplía los tipos de las dos tablas laborales existentes. Ambas integran el respaldo de la empresa. Los ZIP contienen información personal y solo deben descargarse en equipos autorizados.
- Se validan RUC, período, conceptos, jornada e importes por trabajador de los anexos DJM, IDA, JOR y DDJ. Las declaraciones sin ese detalle quedan fuera del formato admitido. Si falta una orden anterior o cambió su contenido, se conserva el historial anterior. Una consulta completa tiene una pausa de cinco minutos y un error, de diez.
- El historial muestra todas las órdenes. El total incluye la de fecha más reciente de cada mes. Si dos órdenes comparten la última fecha, el período queda fuera del total hasta revisar la situación. Esta selección por fecha no certifica la vigencia legal de una rectificatoria.
- El enlace al asiento se basa en el período y la referencia de la orden en la glosa. Revisar las diferencias antes de contabilizar. La sincronización no recalcula la nómina ni crea, sustituye o anula asientos.
- Para probar la repetición, comparar las órdenes, los archivos internos de cada ZIP y los asientos antes y después de una segunda consulta. Verificar también el respaldo cifrado sin restaurarlo sobre la empresa en uso.
