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

## Honorarios recibidos

La sección **Honorarios recibidos · SUNAT** utiliza Consulta Receptor del portal SOL, para el mes seleccionado. Funciona con cualquier período iniciado admitido por el portal; no está fijada a noviembre de 2026. Se consulta por fecha de emisión. No se supone que la fecha de emisión sea la fecha de pago.

- Los documentos se descargan a una bandeja persistente pendiente de revisión. No crean asientos ni cuentas por pagar.
- En el registro contable de honorarios, **Revisar** carga el documento en el formulario manual existente. Debe seleccionarse o registrarse el prestador y confirmarse la cuenta de gasto, la suspensión y, en dólares, el tipo de cambio.
- La retención se compara con la informada por SUNAT antes de contabilizar. Una diferencia bloquea la confirmación.
- Documentos anulados, revertidos u otros tipos no se contabilizan desde esta bandeja. Los ya registrados se identifican por empresa, RUC del emisor, serie y número.
- La vista de resumen laboral permite consultar la bandeja; la confirmación contable conserva su ubicación en el registro de honorarios.

La actualización automática consulta cada cinco minutos mientras la vista esté visible. No es un canal de notificaciones instantáneas ni una tarea que continúe con el ERP cerrado. El servidor impide consultas simultáneas y limita los reintentos por empresa y período; esta protección persiste al reiniciar. Ante CAPTCHA o rechazo SOL, pausa diez minutos y requiere intervención del usuario. Los errores conservan la descarga anterior. Los documentos ausentes de una descarga posterior se conservan como evidencia, identificados como no confirmados, sin permitir aplicar esa versión antigua.

## Boletas R08

Los PDF individuales, lotes y vista previa comparten el formato R08 del ZIP: identificación y jornada, suspensiones, ingresos, descuentos, aportes del trabajador, neto y aportes del empleador separados. Se mantienen los cálculos y códigos existentes, incluidos los de construcción civil. Los colores siguen el formato estándar de ATLOB.

Los datos no disponibles se muestran sin dato, en lugar de inventar condiciones laborales. El PDF es un documento generado por el ERP con ese diseño; no representa una constancia de presentación o aceptación de SUNAT.

## Motor local y almacenamiento

`server/services/laboralSunatConnector` compila un ejecutable que llama a los clientes existentes de T-Registro y Consulta Receptor. Su dependencia local es `C:/PROYECTOS SUNAT/Estudio DM/services/sire-go`; no se copió ni modificó el código de ese proyecto. El nombre del módulo Go conserva el prefijo requerido por sus paquetes internos. Para recompilar se necesita ese proyecto y Go; el portable incluye el ejecutable compilado.

Las credenciales viajan al proceso por entrada estándar, no por argumentos ni archivos de configuración. El puente descarta los logs remotos y devuelve códigos de error conocidos. La respuesta no incluye credenciales. Se descartan cuentas bancarias del reporte externo antes de persistir la bandeja.

La migración `schema_sunat_laboral.sql` agrega dos tablas declaradas en `registroDatosEmpresa.ts`, ambas con aislamiento RLS obligatorio y dependencia exclusiva de la propia empresa. Se incluyen en respaldo y restauración; no contienen claves SOL. No modifica la integración SIRE existente.

## Validación y prueba manual

Las pruebas usan proveedores de respuesta controlados y PostgreSQL real: validación de identidad, deduplicación, revisión, concurrencia, suspensión de reintentos, respuestas vacías, importes, aislamiento y respaldo/restauración. No se ejecutan llamadas con credenciales reales durante las pruebas automatizadas.

Para la prueba real, cerrar la versión anterior y abrir el portable actualizado. Si indica que faltan migraciones, entrar a la configuración de conexión existente y marcar **Autorizo preparar automáticamente las tablas e índices en esta base de datos**, luego conectar para aplicar la nueva migración. No es necesario crear otra empresa ni volver a cargar las claves SOL. Seleccionar la empresa configurada y usar las secciones anteriores. Si SUNAT exige CAPTCHA o deja un reporte en proceso, resolverlo en el portal SOL y reintentar cuando corresponda. No se debe contabilizar hasta revisar fichas, documentos y cálculo mensual.

Referencias de los flujos oficiales: [T-Registro](https://orientacion.sunat.gob.pe/t-registro), [Consulta de receptores](https://www.gob.pe/7987-consultar-receptores).

## Evidencia de entrega — 7 de diciembre de 2026

- `npm run verify`: aprobado completo; 47 suites y 4.790 aserciones, además de las pruebas sobre PostgreSQL real. La prueba laboral incluye guardado con un pool de una sola conexión, con límite de cinco segundos.
- Visibilidad multiusuario: 590,51 ms; latencia p95: 1.969,19 ms. No se modificaron los límites de rendimiento.
- Regresión SIRE: 12 pruebas aprobadas; ambos puentes aprobaron `go test ./...`.
- Respaldo: las nuevas tablas recuperan datos y revisión, conservan la otra empresa y persisten al reconectar.
- Boleta de construcción civil renderizada e inspeccionada en una página A4. Vista previa sin marcos ni complementos PDF, con conceptos compartidos con el generador.
- `npm run desktop:verify`: 67 archivos, 49 textos, cero hallazgos. Motor, servidor y migración del archivo de instalación comparados con la compilación final.
- Empaquetado final con Electron 45.2.3 instalado en el proyecto, mediante `electron-builder --config desktop/electron-builder.yml --config.electronDist=node_modules/electron/dist --win --x64 --publish never`, después de preparar el motor y la interfaz.
- Portable: `release/ATLOB-ERP-2.0.0-Portable-x64.exe`, 125.813.215 bytes, generado a las 13:41 de Lima. SHA-256: `CEB1C5C92F659254812DAB3C4488A0FA4372280F9D7A95A0A93C31C9134F2B17`.
- Revisión de nombres y textos: 594 archivos y 14 versiones disponibles de README, sin referencias de otras marcas contables.

Queda pendiente la prueba manual del portal SUNAT con las credenciales reales y la observación de las pantallas del portable en Windows. Los tests de integración laboral utilizan respuestas controladas, sin afirmar una descarga real exitosa.
