# Correcciones y validación del lanzamiento contable

Fecha: 14 de diciembre de 2026. Versión de aplicación: 2.0.3.

## Alcance confirmado

El usuario confirma una distribución contable con emisión mediante un facturador externo. La emisión y consulta de validez oficial no se ofrecen desde esta entrega. Tampoco se publican las opciones incompletas de guías, resúmenes y bajas, certificado, letras o portal, ni la restauración de demostración sin efecto en modo conectado.

La evaluación inicial se conserva en [Estado de despliegue](ESTADO_DESPLIEGUE_20261214.md). Este informe registra las correcciones posteriores y su evidencia; una evaluación histórica no sustituye la verificación de la distribución final.

## Cambios realizados

- Menú, búsqueda y atajos coherentes con el alcance: 82 opciones publicadas, incluida Ayuda > Manual de uso. El atajo global F3 ya no abre el emisor no implementado.
- Control de calidad consulta una sola empresa autorizada y un mes, con fecha y evidencia de partida doble, vínculos, SIRE guardado, cierres bancarios y presentación registrada. No utiliza empresas ni marcas de aprobación de ejemplo. Los errores retiran el resultado anterior.
- Situación financiera, Resultados y Flujo de efectivo bloquean cifras y exportación durante consulta, actualización o error actual o comparativo. Conservan los filtros; Reporte es la acción principal y Actualizar pasa a Más acciones cuando hay datos listos.
- Los filtros Alcance y Presentación utilizan selectores. La cartera aclara que muestra saldos actuales y que sus fechas filtran emisión; bloquea el reporte durante actualización. Las plantillas identifican sus datos como orientativos.
- Balance y Hoja de Trabajo suman por cuenta en PostgreSQL sin materializar todos los movimientos del Diario. Se mantienen filtros de empresa, período, apertura/cierre y estado contabilizado, así como el tratamiento del extorno. El Diario y el Mayor conservan el detalle para revisión.
- La Hoja de Trabajo propaga los errores de lectura de la empresa y no utiliza una identificación ficticia en modo persistente. Los resúmenes rechazan un contexto de otra empresa y la ausencia de PostgreSQL en producción.

No se crean tablas ni clases de archivos de empresa. El manual empaquetado es documentación global del programa y no pertenece al almacenamiento de una empresa. El registro declarativo de datos se mantiene sin cambios.

## Rendimiento medido en la demo

Las mediciones siguientes corresponden a lecturas secuenciales de la misma empresa y el mismo ejercicio. Se comprobó la igualdad de las huellas de todos los importes de cada resultado, antes y después. No se modificaron registros para alcanzar las cifras.

| Lectura | Antes, ms | Después, ms | Reducción |
| --- | ---: | ---: | ---: |
| Balance de comprobación | 3 124 | 624 | 80 % |
| Hoja de Trabajo | 3 544 | 538 | 85 % |
| Situación financiera | 2 920 | 522 | 82 % |
| Resultados | 2 884 | 465 | 84 % |
| Renta anual | 3 562 | 2 968 | 17 % |

Son observaciones en este equipo, no tiempos garantizados para cualquier volumen o concurrencia. Una primera medición se conservó aparte porque coincidió con la preparación de otro ensayo; la tabla usa la medición secuencial repetida sin ese trabajo.

## Pruebas y evidencia

La regresión de agregación falló primero al comprobar que se materializaba el Diario para un resumen. Después aprobó PostgreSQL real: importes exactos contra Diario y Mayor, mensual y acumulado, apertura, exclusión de cierre, extorno y rechazo de un contexto ajeno. Está incorporada a `npm run test:pg` y, por tanto, a `npm run verify`.

Las pruebas de interfaz completaron 46 comprobaciones en Chromium, incluidos carga y error comparativos, actualización, recuperación, cambio de empresa, cartera, notas, patrimonio y vista anual. La prueba de tipos de la versión corregida aprobó.

La ejecución final de `npm run verify` terminó con código 0 el 14 de diciembre de 2026. Aprobó tipos, 96 suites y 6 038 aserciones, las pruebas PostgreSQL y B2. La carga de tres usuarios completó 66 operaciones simultáneas en 1 826,67 ms y obtuvo p95 de 1 812,40 ms, dentro del umbral original de 2 500 ms. No se modificaron ese límite ni los permisos o la durabilidad para aprobarlo.

El registro declarativo se contrastó con PostgreSQL real: 106 tablas y 256 claves foráneas. B2 trasladó dos empresas y restauró 1 717 registros en una empresa nueva, con cartera, Diario, balance y archivos comprobados tras reinicio. El ensayo rechazó archivos alterados y comprobó aislamiento y recuperación de interrupciones. La salida 0 se registró después de cerrar y retirar el clúster descartable.

Una ejecución anterior llegó a imprimir el cierre B2 pero se interrumpió sin recibo de salida final; se conserva como evidencia interrumpida y no se utiliza para aprobar. La aprobación corresponde a la repetición completa descrita arriba.

## Auditoría de la empresa demo y conservación

Se releyó la empresa de demostración existente sin editar operaciones. Contiene 13 210 asientos, 53 166 líneas contables, 6 025 compras, 6 014 ventas, 120 honorarios, 12 planillas y 30 trabajadores. Se comprobaron también 6 012 cuentas por cobrar, 6 143 cuentas por pagar, 1 002 movimientos de tesorería y cinco activos.

- Cero asientos descuadrados y cero vínculos inválidos en las tablas comprobadas.
- Los 24 cruces de los doce meses de Compras y Ventas con el Diario cuadran exactamente.
- El patrimonio concilia con Situación financiera: S/ 11 651 767,36. La diferencia del estado financiero y del control anual es cero; se obtienen 24 notas, con cuatro textos guardados y detalle derivado de los movimientos.
- Los conteos y SHA-256 de las 80 tablas exportables de cada una de las cuatro empresas son idénticos antes y después, incluida la demo. No se sobrescribieron empresas ni se utilizaron como bases descartables.
- Los cinco controles de calidad se consultaron en los doce meses. Diario y vínculos resultan conformes en los doce; SIRE registra un mes conforme y once pendientes, bancos doce pendientes y PDT 621 doce pendientes. Son estados reales de documentación y cierre de la demo; no se convirtieron en aprobaciones ficticias ni se simularon presentaciones oficiales.

Las cuatro lecturas concurrentes tardaron 935 ms para Hoja de Trabajo, 3 957 ms para patrimonio, 5 323 ms para renta anual y 5 389 ms para Diario acumulado. Este último transfirió 17 283 797 bytes. El latido de disponibilidad durante esas lecturas obtuvo p95 de 324 ms y máximo de 1 332 ms en 54 muestras; no sustituye una medición de todos los endpoints o de estaciones físicas distintas.

Se generaron seis pares PDF/Excel: patrimonio, Hoja de Trabajo, Diario, Mayor, Registro de Compras y renta anual. La revisión automática comprobó Arial Narrow, negro sobre blanco, ausencia de desbordes y ausencia de divisiones horizontales. Se inspeccionaron las vistas renderizadas de los seis formatos y las continuaciones y totales de Hoja de Trabajo, Diario y Mayor. La Hoja de Trabajo tiene dos páginas, patrimonio una, Diario 266 y Mayor 211 para los períodos ensayados. Estas cifras describen la carga probada, no una capacidad máxima garantizada.

## Manual y ejecutable

El manual actualizado cubre las 82 opciones publicadas, con Word editable y PDF de 34 páginas revisadas visualmente. Sus huellas se conservan en `docs/manual/CONTROL_EDICION.json`. Se incorpora a Ayuda > Manual de uso para consulta sin conexión.

Después de la verificación funcional, el control de empaquetado rechazó correctamente el PDF nuevo porque no figuraba en su lista permitida. Se ajustó exclusivamente ese verificador para admitir una sola copia del manual con nombre esperado y contenido idéntico al PDF publicado; no se habilitaron PDFs arbitrarios. Se repitieron tipos y cinco comprobaciones de paquete: edición exacta aceptada y rechazo de manual alterado, ausente, duplicado y PDF ajeno. La regresión se conserva en `desktop/verify-package.test.ts` y se ejecuta con `node --import tsx desktop/verify-package.test.ts`. El código operativo, las consultas y los cálculos no cambiaron después de la verificación integral.

El portable se compiló y su paquete aprobó el escaneo de 89 archivos y 70 textos, con cero hallazgos. Se abrió el EXE real con perfil y PostgreSQL descartables, completando 17 comprobaciones: sesión, vista anual y PDF, patrimonio completo, Hoja de Trabajo y PDF, menú contable, F3, error y recuperación del comparativo, foco de Más acciones, navegación con teclado, continuidad de filtros, controles persistentes, autorización HTTP y descarga del manual. El PDF descargado desde Ayuda coincide byte a byte con la edición publicada. Los PDF exportados desde el EXE también aprobaron fuente, monocromo y ausencia de desbordes. La aplicación de prueba y su clúster cerraron con salida 0.

Se sobrescribió `release/ATLOB-ERP-2.0.3-Portable-x64.exe` únicamente después de comprobar el candidato y su identidad. El archivo final tiene 424 617 965 bytes y SHA-256 `B5FCAD7F4438E77293EE98AB720897868A08E9B3C2889EFBAA2EA39C70A23D4C`; el archivo `.sha256` adyacente coincide. El reemplazo fue atómico y no exigió cerrar una sesión de trabajo del usuario.

Evidencia de trabajo: `build/lanzamiento-contable-20261214/`. Las credenciales no se incluyen en el informe ni en sus resultados.

## Recuperación y aceptación operativa

El ensayo B2 aprobado en esta entrega reconstruye un estudio receptor con un administrador nuevo, restaura una empresa y verifica documentos y archivos tras reinicio. No importa usuarios ni credenciales excluidos.

El manual incorpora la reconstrucción de una instalación con control nuevo, restauración de cada empresa, reasignación de accesos y configuración de las integraciones. La aceptación en estaciones físicas adicionales de la oficina sigue requiriendo esos equipos; una prueba automatizada en el equipo de desarrollo no se presenta como aceptación en campo.

## Cierre y límites de distribución

Se cierran los bloqueos técnicos reproducidos para el alcance contable ensayado: verificación integral aprobada, controles con evidencia real, reportes protegidos ante error, mejoras de consulta, manual actualizado y portable comprobado. La emisión se mantiene en el facturador externo conforme a la decisión del usuario.

Antes de activar puestos adicionales se debe completar la aceptación en los equipos de destino, configurar la copia externa y asignar responsables de recuperación, y realizar las prácticas del manual con administrador y contador. No se certifica presentación oficial SUNAT, concurrencia superior a la probada ni capacidad ilimitada.
