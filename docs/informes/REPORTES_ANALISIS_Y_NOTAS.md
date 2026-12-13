# Reportes, análisis de cuentas y notas a los estados financieros

Entrega del 13 de diciembre de 2026. Complementa las correcciones operativas anteriores.

## Cambios disponibles

- Los PDF contables del formato estándar muestran texto alineado, sin cuadrícula ni fondos. La razón social, título y encabezados de columnas están centrados; los nombres de las cuentas se presentan a la izquierda. Se mantiene Arial Narrow de 10 puntos, negro sobre blanco y CUO en una línea. La vista previa y los Excel de libros y cartera siguen esta presentación.
- La Hoja de Trabajo ordena las cuentas y subcuentas de forma continua, del grupo 10 al 99. Se eliminaron las divisiones y subtotales por elemento. Se conservan los importes, el resultado de balance y el total final. Los reportes anchos se distribuyen en bloques de columnas sin reducir la fuente.
- Estados Financieros incluye **Notas a los estados financieros**: texto editable por empresa y período, número, título, cuentas o prefijos opcionales y naturaleza del saldo. Los importes actual y comparativo se leen de los asientos persistentes. El PDF presenta las notas como párrafos. La versión evita sobrescribir una edición desactualizada; AUDITOR tiene acceso de consulta.
- Análisis de Cuentas aplica el mismo anexo al saldo inicial y a los movimientos. Los filtros de rango y anexo vuelven a consultar el servidor; se descartan respuestas tardías de otro contexto y se muestran los errores. Pendientes y saldados usan el saldo del documento, en lugar del saldo acumulado de la cuenta. Se concilian números con ceros iniciales y se incluyen las subcuentas del límite superior. Cada pestaña genera su propio reporte con los datos seleccionados.
- Cuentas por cobrar y por pagar incorporan búsqueda, moneda, tercero, fechas de emisión, estado, vencimiento, tramos de antigüedad, orden, columnas opcionales y resumen por tercero. **Reporte** abre la vista previa con PDF y Excel de la selección actual. Se corrigió el SQL de búsqueda de honorarios y se excluyen las obligaciones de documentos anulados.

La cartera muestra saldos actuales. Sus fechas filtran la emisión del documento; no representan una reconstrucción histórica de saldos. La antigüedad del análisis contable utiliza el corte del período seleccionado.

## Persistencia y respaldo

Se añadió la migración incremental `schema_notas_estados_financieros.sql`, sin modificar migraciones anteriores. La tabla está incluida en `server/storage/registroDatosEmpresa.ts`, con su referencia de empresa, remapeo y prueba contra el catálogo real. Tiene RLS obligatorio, unicidad por empresa/período/número y versión de edición.

La restauración distingue los arrays de PostgreSQL de los valores JSON: conserva la lista de cuentas de cada nota sin convertirla en una cadena JSON incompatible. Las pruebas incluyen texto con salto de línea, cuentas, naturaleza y versión, recuperación tras reconectar y aislamiento de otra empresa.

## Empresa demo para revisión

Empresa **DEMO1212**, RUC ficticio **20991212001**, período **2026-12**. Se dejaron tres notas: información general, cuentas por cobrar comerciales y cuentas por pagar comerciales. La primera fue editada y recuperada en un proceso nuevo; las dos notas con cuentas calculan sus importes desde el Libro Diario.

| Comprobación | Resultado observado |
|---|---:|
| Movimientos de cuentas 12–16 en diciembre | 545 |
| Movimientos con documento pendiente | 501 |
| Documentos de cuentas por cobrar consultados | 5.750 |
| Documentos de cuentas por pagar consultados | 5.881 |
| Saldo de cartera por cobrar en PEN | S/ 5.710.329,61 |
| Saldo de cartera por pagar en PEN | S/ 2.672.455,50 |
| Archivos de muestra guardados | 17 |

Los saldos de las notas agrupan cuentas del Libro Diario; los reportes de cartera distinguen documentos y moneda. No se sustituyen unos por otros.

Se generaron PDF y Excel del Diario, Mayor, Hoja de Trabajo continua, análisis de pendientes y cartera por documentos y por terceros; además del PDF narrativo de notas. Las copias de revisión están en `build/reportes-analisis-20261213` y los archivos de la demo en sus carpetas registradas `pdf` y `adjuntos`.

## Verificaciones

La interfaz se comprueba en Chromium real con datos de prueba aislados: filtro por documento, respuesta tardía al cambiar de empresa, errores sin filas antiguas, parciales de cartera, resumen por tercero, reporte filtrado sin bordes, edición y recarga de notas, ancho de 390 píxeles y consulta de AUDITOR. Estas pruebas no utilizan la sesión ni las credenciales del usuario.

Los ensayos de servicios y respaldo utilizan PostgreSQL real descartable. La lectura y edición de las notas demo se verificó contra la instalación local y se repitió en un proceso nuevo. La prueba del portable verifica arranque, servidor local, conexión, respuesta HTTP 200 y puente de escritorio con un perfil descartable, sin autenticarse en la sesión del usuario.

Se revisaron 10 PDF completos: fuente Arial Narrow 10, texto negro, cero objetos gráficos de bordes o fondos y ausencia de desbordes. Se inspeccionaron las páginas renderizadas del Diario, Mayor, Hoja de Trabajo, cartera y notas.

La comparación anterior/posterior de las tres empresas reales abarca **79 tablas por empresa y 7.785 filas**, con las mismas huellas y cantidades. La tabla nueva de notas está vacía en ellas. En la demo se conservaron trabajadores, planillas y líneas; dentro de las tablas anteriores solamente cambió la auditoría de las notas.

`npm run verify` terminó aprobado: **88 suites y 5.869 aserciones**, además de las comprobaciones estrictas en PostgreSQL real y B2. Incluye restauración completa, rechazo de archivo alterado, aislamiento entre empresas y persistencia tras reconectar. La prueba de bases separadas trasladó dos empresas y restauró 1.717 registros en una empresa nueva, incluido un adjunto de 33.728.746 bytes con la misma huella.

Después de unificar el encabezado de Excel se repitieron tipos, prueba de Hoja de Trabajo/Mayor/Excel, reportes y vouchers normativos (7/7), orden PCGE y compilación. Los ocho Excel de la demo fueron examinados celda por celda: fuente y tamaño, monocromo, sin bordes y orden continuo de la Hoja de Trabajo. La comprobación del paquete final no encontró secretos ni archivos indebidos. La revisión de nomenclatura, incluidos nombres ocultos e historial disponible de README, no encontró referencias de marcas ajenas.

## Ejecutable

Portable de entrega: `release/ATLOB-ERP-2.0.3-Portable-x64.exe`, **422.272.699 bytes**.

SHA-256: `91202BA248E1DCAD1E20D695D67BF3D9C5B2F549207AA4F2A5E5F98D640BF35B`.

La sonda de arranque registra la huella del candidato probado para comprobarla antes de sustituir el portable oficial. Las evidencias de esta entrega están en `build/reportes-analisis-20261213`.
