# Reportes, vista anual y auditoría

Fecha: 13 de diciembre de 2026.

## Comportamiento corregido

- La vista previa de renta anual se dibuja con los datos consultados, sin depender del complemento de PDF del navegador. Incluye situación financiera, resultados, determinación y conciliación guardada. Abrir o exportar no recalcula ni guarda la declaración.
- El formato estándar conserva bordes en encabezados y agrega líneas superior e inferior en subtotales y totales. Los movimientos ordinarios permanecen sin cuadrícula. Se aplica también a la Hoja de Trabajo, PDF, Excel y vista previa.
- La Hoja de Trabajo bloquea el reporte mientras carga o cuando falla la consulta. En modo conectado no calcula ni usa una hoja local como sustitución; solo presenta los datos persistentes recibidos. Esto también evita un cálculo adicional de todos los asientos en el hilo de la interfaz.
- La Hoja de Trabajo conserva las cuentas en orden continuo, sin separadores por elemento ni división horizontal de columnas. En el ejemplo auditado sus doce columnas (diez importes, cuenta y denominación) caben en una hoja horizontal con fuente de 8,30 puntos y membrete de 10 puntos.
- El Estado de Cambios en el Patrimonio Neto mantiene 22 filas: saldos inicial, ajustado y final, resultado integral y conceptos de variación, aunque su importe sea cero. Los movimientos solo se asignan a conceptos cuando existe evidencia en su composición o descripción; las demás variaciones se conservan en su concepto general. No se crean importes para completar la estructura.
- Las vistas previas extensas muestran hasta 100 filas por página. La última página conserva el total completo. PDF y Excel descargan todos los datos; la vista paginada no permite imprimir por accidente un informe incompleto.
- La generación de los reportes del visor, renta anual y notas se ejecuta en un proceso de trabajo del navegador. La interfaz permite cancelar y descarta trabajos al salir o cambiar de empresa o período. Los errores de generación son visibles.

No se crean tablas, migraciones ni nuevas clases de archivos de empresa. Se mantienen el registro declarativo y los motores de almacenamiento existentes.

## Auditoría de la empresa demo

Empresa DEMO1212, ejercicio 2026. Se consultaron PostgreSQL y los servicios existentes sin modificar operaciones.

| Comprobación | Resultado |
|---|---:|
| Asientos contabilizados o anulados descuadrados | 0 |
| Compras registradas | 6 025 |
| Ventas registradas | 6 014 |
| Recibos por honorarios | 120 |
| Planillas guardadas | 12 |
| Documentos por cobrar | 6 012 |
| Documentos por pagar | 6 143 |
| Movimientos de tesorería | 1 002 |
| Activos fijos | 5 |
| Notas financieras derivadas | 24 |
| Patrimonio de diciembre | S/ 11 651 767,36 |
| Activo y pasivo más patrimonio | S/ 16 752 579,31 |
| Diferencia entre patrimonio y Diario | S/ 0,00 |

Se contrastaron los registros de Compras y Ventas con el Diario en los doce meses del ejercicio. Los 24 cruces quedaron cuadrados; diferencia máxima de base e IGV: S/ 0,00.

Las referencias no nulas a asientos, provisiones, pagos y extornos de las tablas revisadas corresponden a asientos existentes de la misma empresa. Los borradores no se confunden con documentos contabilizados. La ausencia de una referencia no nula inválida no certifica por sí sola el tratamiento tributario de cada documento.

Se generaron y comprobaron PDF y Excel de patrimonio, Hoja de Trabajo, Diario, Mayor, Compras y renta anual. Se revisaron visualmente muestras y se comprobaron todas las páginas de los PDF para fuente Arial Narrow, texto negro, fondos blancos y contenido dentro de la hoja. Diario de septiembre: 4 779 filas y 266 páginas; Mayor: 211 páginas; Compras de agosto: 501 filas y 24 páginas; Hoja de Trabajo: dos páginas verticales de continuación, con todas las columnas en cada hoja; patrimonio: una página con estructura completa.

La comparación antes y después de las 80 tablas exportables de cada una de las cuatro empresas dio el mismo número de filas y la misma huella SHA-256 por tabla. La demo y las otras empresas conservan íntegramente sus datos.

## Rendimiento observado y alcance

La prueba nativa con 3 000 filas comprueba archivo PDF válido, última fila y total del Excel, y cancelación. La generación ocurre fuera del hilo de la interfaz; las medidas finales se conservan en `build/reportes-auditoria-20261213/exportacion-nativa.json`. Las cifras corresponden al equipo y a esa carga, no a una capacidad máxima garantizada.

La lectura concurrente de cuatro informes reales de la demo tardó entre 15,7 y 25,9 segundos en la primera auditoría, realizada mientras había otras tareas locales. El Diario anual transfirió aproximadamente 17,3 MB. Una sonda HTTP de atención del propio banco de auditoría obtuvo p95 de 165 ms, pero registró una pausa máxima de 5 348 ms. Esta sonda no sustituye una medición del servidor de producción. Las consultas extensas todavía tienen un costo apreciable; la paginación de vista previa y la exportación en segundo plano evitan agregar miles de nodos o ejecutar todo el PDF en el hilo de la interfaz.

La auditoría automatizada abarca reglas contables, permisos, aislamiento, persistencia, vínculos, reportes y respaldo. No equivale a una presentación real ante SUNAT ni a una certificación tributaria de todos los documentos. No se enviaron declaraciones ni comprobantes durante esta revisión.

Evidencia local: `build/reportes-auditoria-20261213/`. Los archivos contienen resultados y reportes de prueba, sin credenciales.

## Verificación integral

La primera ejecución de `npm run verify` terminó con código cero: tipos, 94 suites con 5 985 aserciones, integración PostgreSQL y fase B2. La verificación real del registro declarativo contrastó 106 tablas y 256 relaciones. Se probaron respaldo/restauración, rechazo de archivos alterados, aislamiento entre empresas, recuperación de interrupciones y lectura tras reinicio. Un respaldo de 33 728 752 bytes conservó la huella del adjunto; otra restauración recuperó 1 717 registros y sus vínculos.

Tras la corrección adicional de carga de la Hoja de Trabajo y del estilo del preliminar, la versión final aprobó tipos, 94/94 suites con 5 988 aserciones, 25 comprobaciones de interfaz y las siete comprobaciones del ejecutable. En esta segunda ejecución integral, la prueba de tres usuarios se detuvo por p95 de 3 293,90 ms, superior al límite existente de 2 500 ms. Por tanto, esa ejecución completa de `npm run verify` figura como fallida y no se presenta como aprobada.

La repetición aislada, con esquema preparado y PostgreSQL descartable, aprobó las mismas 74 operaciones, permisos, integridad, HTTPS y persistencia tras reinicio: p95 de 1 365,98 ms y máximo de 1 382,48 ms. No se modificaron el umbral ni las validaciones. Una ejecución integral anterior obtuvo p95 de 2 356,34 ms. La variación entre ejecuciones queda como observación de capacidad; estas mediciones no garantizan p95 menor de 2,5 segundos bajo cualquier carga. No se cambiaron servicios contables, migraciones ni reglas de respaldo para esta entrega visual.

La exportación nativa de 3 000 filas obtuvo una pausa máxima de interfaz de 32,4 ms para PDF y 11,6 ms para Excel, con generación de aproximadamente 1,84 y 1,57 segundos. El Excel conserva la última fila y el total; la cancelación termina el trabajo.

La compilación del portable terminó correctamente. El escaneo del paquete revisó 88 archivos y 70 textos, con cero hallazgos. La búsqueda de nombres y textos de marcas ajenas, incluidos archivos ocultos y el historial disponible del README, terminó sin referencias.

## Comprobación del portable

Se abrió el ejecutable compilado con perfil y PostgreSQL descartables, se inició sesión por la interfaz y se ingresó en una empresa de prueba con asientos guardados. Las siete comprobaciones aprobaron: vista anual visible, encabezados negros y cuerpo sin cuadrícula, PDF anual generado, estructura completa del patrimonio, bordes de su vista previa, Hoja de Trabajo con sus doce columnas e importes recibidos del servidor y PDF de esa hoja generado por el propio ejecutable. Los dos PDF se comprobaron nuevamente para fuente, color y límites de página.

El proceso de prueba se cerró y retiró su entorno. La prueba no utilizó las sesiones ni las bases de las empresas del usuario. Huella SHA-256 del portable probado: `18DA0A5A5EC8D498BC0A838A8E083B611EFCE423B55563978E07E15D6B42A5FA`.

Archivo de entrega sobrescrito: `release/ATLOB-ERP-2.0.3-Portable-x64.exe` (424 171 027 bytes), con su archivo `.sha256`. Se comprobó que la huella coincide con el portable probado y que en `release` queda un único ejecutable.
