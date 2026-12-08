# Sincronización laboral y boletas de pago

La conexión laboral reutiliza RUC, usuario y clave SOL cifrados en la configuración SUNAT de la empresa. No requiere volver a ingresarlos ni utiliza las credenciales de otra empresa. Las descargas necesitan conexión real, PostgreSQL y Microsoft Edge o Google Chrome instalado. La consulta se ejecuta en el equipo que aloja el servidor del ERP.

## Trabajadores

En Planillas → Trabajadores, la sección **T-Registro · Padrón SUNAT** descarga los reportes del portal SOL mediante el cliente Go del proyecto actualizado proporcionado por el usuario.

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

La sección **Honorarios recibidos · SUNAT** utiliza Consulta Receptor del portal SOL, para el mes seleccionado. Funciona con cualquier período iniciado admitido por el portal; no está fijada a noviembre de 2026. Se consulta por fecha de emisión. No se supone que la fecha de emisión sea la fecha de pago.

- Los documentos se descargan a una bandeja persistente pendiente de revisión. No crean asientos ni cuentas por pagar.
- En el registro contable de honorarios, **Revisar** carga el documento en el formulario manual existente. Debe seleccionarse o registrarse el prestador y confirmarse la cuenta de gasto, la suspensión y, en dólares, el tipo de cambio.
- La retención se compara con la informada por SUNAT antes de contabilizar. Una diferencia bloquea la confirmación.
- Documentos anulados, revertidos u otros tipos no se contabilizan desde esta bandeja. Los ya registrados se identifican por empresa, RUC del emisor, serie y número.
- La vista de resumen laboral permite consultar la bandeja; la confirmación contable conserva su ubicación en el registro de honorarios.

La actualización automática consulta cada cinco minutos mientras la vista esté visible. No es un canal de notificaciones instantáneas ni una tarea que continúe con el ERP cerrado. El servidor impide consultas simultáneas y limita los reintentos por empresa y período; esta protección persiste al reiniciar. Una solicitud durante la espera devuelve el estado actual sin iniciar otra descarga ni producir un error. Mientras otro usuario consulta, la vista obtiene el estado cada dos segundos. Los errores transitorios se reintentan al vencer el intervalo; CAPTCHA o rechazo SOL requieren intervención del usuario tras la pausa de diez minutos. Los errores conservan la descarga anterior. Los documentos ausentes de una descarga posterior se conservan como evidencia, identificados como no confirmados, sin permitir aplicar esa versión antigua. Las constancias PDF siguen disponibles para revisión aunque una descarga posterior no incluya al trabajador.

## Boletas R08

Los PDF individuales, lotes y vista previa comparten el formato R08 del ZIP: identificación y jornada, suspensiones, ingresos, descuentos, aportes del trabajador, neto y aportes del empleador separados. Se mantienen los cálculos y códigos existentes, incluidos los de construcción civil. Los colores siguen el formato estándar de ATLOB.

Los datos no disponibles se muestran sin dato, en lugar de inventar condiciones laborales. El PDF es un documento generado por el ERP con ese diseño; no representa una constancia de presentación o aceptación de SUNAT.

## Motor local y almacenamiento

`server/services/laboralSunatConnector` compila un ejecutable que llama a los clientes existentes de T-Registro y Consulta Receptor. Su dependencia local es `C:/PROYECTOS SUNAT/Estudio DM/services/sire-go`; no se copió ni modificó el código de ese proyecto. El nombre del módulo Go conserva el prefijo requerido por sus paquetes internos. Para recompilar se necesita ese proyecto y Go; el portable incluye el ejecutable compilado.

La compilación utiliza un overlay temporal de Go para adaptar la navegación de T-Registro al nombre actual **Descarga de archivo personalizado T-Registro**. Selecciona la opción específica del menú autorizado y abre su programa únicamente en un origen HTTPS de SUNAT; elimina el acceso antiguo que devolvía una pantalla no autorizada. No altera los archivos del proyecto externo. La compilación falla si ya no reconoce los puntos del cliente de referencia que necesita adaptar.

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
