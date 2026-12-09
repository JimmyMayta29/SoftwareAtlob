# Sincronización laboral y boletas de pago

La conexión laboral reutiliza RUC, usuario y clave SOL cifrados en la configuración SUNAT de la empresa. No requiere volver a ingresarlos ni utiliza las credenciales de otra empresa. Las descargas necesitan conexión real, PostgreSQL y Microsoft Edge o Google Chrome instalado. La consulta se ejecuta en el equipo que aloja el servidor del ERP.

## Trabajadores

En Planillas → Trabajadores, el botón **Sincronizar desde SUNAT** descarga los reportes del portal SOL mediante el cliente Go del proyecto actualizado proporcionado por el usuario.

1. Pulsar **Sincronizar desde SUNAT** o esperar la consulta automática de la vista.
2. Los trabajadores aparecen pendientes de revisión. Repetir la descarga actualiza la misma fila, sin crear duplicados.
3. Pulsar **Revisar** y confirmar la ficha. Los sueldos, régimen laboral, afiliación, comisión, banco y parámetros locales existentes se conservan como propuesta de revisión. Para un alta sin remuneración informada, es obligatorio completarla.
4. **Aplicar ficha revisada** crea o actualiza el padrón persistente. Las bajas se aplican únicamente al confirmar la ficha. Una ausencia en la descarga no da de baja al trabajador.
5. Calcular la planilla del mes y revisar sus conceptos antes de contabilizar. La descarga no recalcula ni modifica planillas históricas.

El cliente de referencia puede omitir campos y asignar valores predeterminados al interpretar reportes parciales. La pantalla muestra los datos informados y exige revisión; no reemplaza automáticamente remuneraciones ni afiliaciones locales.

### Respaldo con constancia de alta

**Importar constancia de alta (PDF)** sustituye el botón de alta manual. Solo acepta el formulario 1604-1 digital, con texto, de hasta 5 MB y con el RUC de la empresa seleccionada. No admite constancias de modificación o baja ni imágenes escaneadas. La identidad se obtiene del contenido, no del nombre del archivo.

La importación propone el período laboral vigente, los datos de identidad, pensión, cargo, régimen y remuneración inicial informados. Muestra advertencias para revisar nombres, CUSPP histórico y SCTR. Conserva la remuneración local si el trabajador ya existe. No deduce tasas ni pólizas del PDF.

El resultado queda en la misma bandeja pendiente de revisión; no crea al trabajador hasta pulsar **Aplicar ficha revisada**. Reimportar la misma constancia no duplica la ficha. El PDF se procesa en memoria y no se guarda; los datos normalizados usan las tablas laborales ya registradas para respaldo y aislamiento por empresa.

## Honorarios recibidos

El botón **Sincronizar desde SUNAT** de **Recibos por honorarios** utiliza Consulta Receptor del portal SOL, para el mes seleccionado. Funciona con cualquier período iniciado admitido por el portal; no está fijada a noviembre de 2026. Se consulta por fecha de emisión. No se supone que la fecha de emisión sea la fecha de pago.

- Los documentos se descargan a una bandeja persistente pendiente de revisión. No crean asientos ni cuentas por pagar.
- **Agregar y contabilizar** abre el documento en el formulario existente, tanto desde Planillas como desde el registro contable. La acción solo prepara la revisión; la contabilización exige confirmar el formulario. Debe seleccionarse o registrarse el prestador y confirmarse la cuenta de gasto, la suspensión y, en dólares, el tipo de cambio.
- La retención se compara con la informada por SUNAT antes de contabilizar. Una diferencia bloquea la confirmación.
- Documentos anulados, revertidos u otros tipos no se contabilizan desde esta bandeja. Los ya registrados se identifican por empresa, RUC del emisor, serie y número.
- Las descargas y los recibos locales comparten una sola tabla, sin duplicar identidades. Los pendientes no se incluyen en los totales registrados. Los trabajadores también comparten la tabla del padrón; no se sustituyen los parámetros locales sin aplicar la ficha revisada.

La actualización automática consulta cada cinco minutos mientras la vista esté visible. No es un canal de notificaciones instantáneas ni una tarea que continúe con el ERP cerrado. El servidor impide consultas simultáneas y limita los reintentos por empresa y período; esta protección persiste al reiniciar. Una solicitud durante la espera devuelve el estado actual sin iniciar otra descarga ni producir un error. Mientras otro usuario consulta, la vista obtiene el estado cada dos segundos. Los errores transitorios se reintentan al vencer el intervalo; CAPTCHA o rechazo SOL requieren intervención del usuario tras la pausa de diez minutos. Los errores conservan la descarga anterior. Los documentos ausentes de una descarga posterior se conservan como evidencia, identificados como no confirmados, sin permitir aplicar esa versión antigua. Las constancias PDF siguen disponibles para revisión aunque una descarga posterior no incluya al trabajador.

## Boletas R08

Los PDF individuales, lotes y vista previa comparten el formato R08 del ZIP: identificación y jornada, suspensiones, ingresos, descuentos, aportes del trabajador, neto y aportes del empleador separados. Se mantienen los cálculos y códigos existentes, incluidos los de construcción civil. Los colores siguen el formato estándar de ATLOB.

Los datos no disponibles se muestran sin dato, en lugar de inventar condiciones laborales. El PDF es un documento generado por el ERP con ese diseño; no representa una constancia de presentación o aceptación de SUNAT.

## Motor local y almacenamiento

`server/services/laboralSunatConnector` compila un ejecutable que llama a los clientes existentes de T-Registro y Consulta Receptor. Su dependencia local es `C:/PROYECTOS SUNAT/Estudio DM/services/sire-go`; no se copió ni modificó el código de ese proyecto. El nombre del módulo Go conserva el prefijo requerido por sus paquetes internos. Para recompilar se necesita ese proyecto y Go; el portable incluye el ejecutable compilado.

La compilación utiliza un overlay temporal de Go para abrir **Consultas y reportes**, dentro de T-Registro, y su sección **Descarga de Información del Prestador de Servicios**. Solicita por el selector de descarga los reportes TR3/TR5/TR6, sin duplicar pedidos en proceso. Cada ciclo nuevo renueva los reportes anteriores; los reintentos de un pedido pendiente continúan ese pedido. Se selecciona el ticket más reciente de cada tipo y se exige recibir los tres archivos distintos antes de publicar el padrón; una descarga parcial conserva la bandeja anterior. El archivo personalizado `.ENC` corresponde al intercambio con PDT PLAME y no se utiliza como reporte de trabajadores ([guía oficial de SUNAT, páginas 13–14](https://orientacion.sunat.gob.pe/sites/default/files/inline-files/PDF%20de%20T-Registro%20y%20PLAME.pdf)). Conserva los marcos y las solicitudes POST del portal; ejecuta las acciones en sus contextos nativos de origen HTTPS de SUNAT, sin cambiar permisos ni políticas del navegador. La opción «Consultas y reportes» debe pertenecer al grupo de trabajadores; la raíz general T-Registro no basta para seleccionarla. No altera los archivos del proyecto externo. La compilación falla si ya no reconoce los puntos del cliente de referencia que necesita adaptar.

Las consultas laborales admiten hasta tres minutos en el protocolo de escritorio; el límite general permanece en veinte segundos. Cuando SUNAT aún prepara el reporte, la bandeja conserva sus datos y vuelve a consultar al minuto, sin presentar la espera como una caída del servidor. Los rechazos de acceso conservan la pausa de diez minutos.

El servidor iniciado por el portable conserva las variables de ubicación de Windows necesarias para localizar Chrome o Edge. La lista de entorno sigue excluyendo credenciales y variables arbitrarias. La ausencia de estas rutas era la causa de `NAVEGADOR_NO_ENCONTRADO`, tanto en trabajadores como en honorarios.

Las credenciales viajan al proceso por entrada estándar, no por argumentos ni archivos de configuración. El puente descarta los logs remotos y devuelve códigos de error conocidos. La respuesta no incluye credenciales. Se descartan cuentas bancarias del reporte externo antes de persistir la bandeja.

La migración `schema_sunat_laboral.sql` agrega dos tablas declaradas en `registroDatosEmpresa.ts`, ambas con aislamiento RLS obligatorio y dependencia exclusiva de la propia empresa. Se incluyen en respaldo y restauración; no contienen claves SOL. No modifica la integración SIRE existente.

## Validación y prueba manual

Las pruebas usan proveedores de respuesta controlados y PostgreSQL real: validación de identidad, deduplicación, revisión, concurrencia, suspensión de reintentos, respuestas vacías, importes, aislamiento y respaldo/restauración. No se ejecutan llamadas con credenciales reales durante las pruebas automatizadas.

Para la prueba real, cerrar la versión anterior y abrir el portable actualizado. Si indica que faltan migraciones, entrar a la configuración de conexión existente y marcar **Autorizo preparar automáticamente las tablas e índices en esta base de datos**, luego conectar para aplicar la nueva migración. No es necesario crear otra empresa ni volver a cargar las claves SOL. Seleccionar la empresa configurada y usar las secciones anteriores. Si SUNAT exige CAPTCHA o deja un reporte en proceso, resolverlo en el portal SOL y reintentar cuando corresponda. No se debe contabilizar hasta revisar fichas, documentos y cálculo mensual.

Referencias de los flujos oficiales: [T-Registro](https://orientacion.sunat.gob.pe/t-registro), [Consulta de receptores](https://www.gob.pe/7987-consultar-receptores).

## Evidencia de entrega — 8 de diciembre de 2026

- `npm run verify`: aprobado completo, con 50 suites y 4.833 aserciones, más todas las pruebas sobre PostgreSQL real. Visibilidad multiusuario: 74,49 ms; latencia p95: 1.972,83 ms. Se mantienen los límites existentes.
- El PDF real suministrado fue renderizado en sus dos páginas y leído con el mismo extractor de la importación. Se comprobó la identidad desde el contenido, la selección del reingreso activo, régimen, pensión y advertencias, sin guardar datos del trabajador en las pruebas versionadas.
- La consulta real de honorarios de noviembre de 2026, con las credenciales SOL cifradas de la empresa configurada, devolvió dos registros válidos. La comprobación no creó trabajadores, recibos contables, pagos ni asientos en la empresa real.
- La sesión SOL real permitió identificar la denominación actual del menú T-Registro. La comprobación adicional de descarga con la navegación adaptada fue rechazada por el control automático con `blocked by policy`, sin motivo más específico. No se afirma una descarga real de trabajadores completada: queda pendiente la validación manual de ese flujo.
- Las pruebas laborales sobre PostgreSQL real comprueban importación PDF pendiente, aplicación explícita, idempotencia, rechazo del PDF de otra empresa, aislamiento, concurrencia y reserva sin retener conexiones. Se conserva el límite de cinco segundos del guardado con un pool de una sola conexión.
- Regresión SIRE: doce pruebas aprobadas. El puente laboral aprobó `go test ./...` utilizando el mismo overlay que la compilación final. La configuración del servidor del portable aprobó cuatro pruebas.
- La verificación detectó contención de correlativos durante la carga multiusuario. Se agruparon la lectura de cuentas y la inserción del detalle, y se dejó la asignación del correlativo al final de las transacciones de compras y ventas. La venta, cartera, asiento y auditoría usan la misma transacción. Se comprobaron la reversión completa de 1.002 líneas y el rechazo de comprobantes con fecha inválida sin borradores, auditoría parcial ni números consumidos. No se cambiaron los límites de cinco segundos ni p95 de 2.500 ms, ni la integración SIRE.
- El paquete interno generado pasó la auditoría con 67 archivos, 49 textos y cero hallazgos. Ambos ejecutables Go y el servidor se incluyen mediante la lista permitida del empaquetador; los diagnósticos y documentos privados de `build/` quedan fuera. El empaquetado usa Electron 45.2.3 instalado en el proyecto.
- La revisión final de nombres recorrió 612 archivos y las 14 versiones disponibles de README, sin referencias de otras marcas contables en los nombres y textos del producto.

La observación de las pantallas del portable en Windows queda a cargo de la prueba manual. Para probar el respaldo, abrir Planillas → Trabajadores → **Importar constancia de alta (PDF)**, seleccionar el documento y revisar la propuesta antes de aplicar. Los registros descargados permanecen sin contabilizar hasta su confirmación explícita.

## Verificación posterior de interfaz y conexión laboral

El 8 de diciembre de 2026, `npm run verify` terminó con código cero: 51 suites, 4.901 aserciones y todas las pruebas de PostgreSQL real. La visibilidad entre tres usuarios fue de 59,61 ms y la latencia p95 de 1.666,23 ms, dentro de los límites vigentes de 5.000 ms y 2.500 ms. La nueva comprobación incluye la espera de escritorio para consultas laborales y la reserva de un minuto cuando SUNAT prepara el reporte. La auditoría del paquete compilado encontró cero hallazgos en 67 archivos y 49 textos.

La comprobación del puente Go con el overlay y la etiqueta `laboral_overlay` forma parte de `npm run verify`. Incluye el selector de reportes, pedidos recientes, continuidad del pedido pendiente y rechazo de descargas parciales o duplicadas. La prueba real de esta entrega avanzó hasta el portal, pero terminó con `TREGISTRO_CONTROLES_NO_DISPONIBLES`. No se descargaron ni aplicaron trabajadores. Se corrigió la selección de la categoría del menú y el manejo del contexto de los marcos. La validación real de este último ajuste sigue pendiente; el control de Windows se detuvo al pulsar Escape durante la comprobación de tamaño de ventana. La revisión de nombres e historial examinó veinte versiones distintas de README, sin hallazgos.

Después de la verificación completa se repitió la prueba específica del menú con un caso adicional: no seleccionar una consulta ajena solo porque comparta la raíz T-Registro. El puente Go con su overlay y las pruebas de contexto nativo y orígenes autorizados también aprobaron.

## Tabla única y revisión explícita

La interfaz muestra un solo encabezado, un botón de sincronización y la tabla de trabajo. Se retiraron el panel duplicado de descarga, los textos repetidos y los encabezados extensos de los demás módulos. Las tablas laborales paginan de cincuenta en cincuenta y conservan los datos locales hasta confirmar la revisión. La búsqueda abarca todos los registros, no solo la página visible.

La validación final del 8 de diciembre de 2026 completó `npm run verify` con código cero: 52 suites, 4.932 aserciones y todas las pruebas de PostgreSQL real. La visibilidad multiusuario fue de 72,22 ms y la latencia p95 de 2.322,00 ms; permanecen los límites de 5.000 ms y 2.500 ms. En el portable se comprobó que los dos honorarios pendientes aparecen en la tabla única y que **Agregar y contabilizar** abre el formulario de revisión; volver a la lista no los contabiliza. No se crearon recibos contables durante esta comprobación.

El diagnóstico real de T-Registro encontró dos hojas «Consultas y reportes» bajo categorías distintas. El menú presenta la categoría como un elemento hermano anterior del listado, no como texto de su contenedor. El selector identifica **Registro de Trabaj., Pension., Pers. en forma** y descarta las categorías ajenas; las pruebas reproducen esa estructura real. La sesión real alcanzó el formulario de descarga y verificó un ticket TR3 en estado **Registrado**, todavía sin archivo disponible. Se repitió la consulta automática con el puente normal y se confirmó el mismo estado desde el portal; no se afirma una descarga completa de TR3/TR5/TR6. La consulta conserva el padrón anterior y no aplica trabajadores. La comprobación final mantuvo el trabajador previamente aplicado desde PDF, dos honorarios descargados sin revisar y cero recibos contables. La actualización automática queda activa mientras la vista esté visible; la prueba de descarga completa depende de que SUNAT atienda los reportes.

El portable compilado fue contrastado por SHA-256 con los cuatro componentes de la entrega: archivo de aplicación, servidor y ambos puentes Go. El escáner del paquete revisó 67 archivos y 49 textos sin hallazgos; la revisión de nombres y contenidos incluyó archivos ocultos y quince versiones disponibles de README, sin referencias a marcas contables ajenas.
