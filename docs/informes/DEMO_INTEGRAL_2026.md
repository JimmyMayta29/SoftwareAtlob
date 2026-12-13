# Empresa de demostración integral 2026

Entrega del 12 de diciembre de 2026. **Datos disponibles para revisión; auditoría funcional con hallazgos pendientes.**

Seguimiento de esta auditoría: [correcciones operativas y reportes](CORRECCIONES_OPERATIVAS_Y_REPORTES.md). El contenido siguiente conserva los resultados de la revisión inicial.

## Acceso y recorrido

Abrir `release/ATLOB-ERP-2.0.3-Portable-x64.exe`, iniciar sesión con el usuario habitual y seleccionar **DEMO1212 — DEMO OPERACIONES INTEGRALES S.A.C.**, RUC ficticio **20991212001**, ejercicio **2026**. Empezar por diciembre; usar enero o noviembre para revisar mercadería. Los doce meses quedan disponibles y abiertos para revisión.

La empresa tiene su propia base PostgreSQL y autorización para el administrador de la instalación. Los nombres, documentos, importes y archivos introducidos son ficticios. Conserva el bloqueo de transmisiones oficiales de una empresa demo.

1. Revisar compras y ventas del mes; abrir un comprobante y su asiento.
2. Comparar cartera, aplicaciones completas/parciales y movimientos bancarios.
3. Revisar los doce extractos y sus conciliaciones; comparar Banco con Libro Diario.
4. Revisar trabajadores, planilla, boletas y exportador PLAME. En diciembre, el neto mensual de los 30 trabajadores es S/ 102.105,46.
5. Revisar inventario en enero o noviembre, activos, depreciación, gratificaciones y CTS.
6. Consultar balance, resultados, flujo de efectivo, hoja de trabajo, PDT 621 y declaración anual.
7. Revisar los hallazgos de este informe antes de utilizar los flujos afectados.

## Datos guardados

| Área | Contenido de la demo |
|---|---|
| Maestros | 32 contrapartes, 30 trabajadores activos, 3 centros de costo, 12 subdiarios y plan de cuentas |
| Compras | **6.023** comprobantes: 6.000 de volumen, 12 en dólares, 6 servicios con detracción y 5 adquisiciones de activos |
| Ventas | **6.012** comprobantes: 6.000 de volumen y 12 en dólares |
| Honorarios | **120** recibos y sus asientos; vínculo con cartera pendiente de corrección |
| Cartera | 6.023 cuentas por pagar de compras y 6.012 por cobrar; 500 aplicaciones de pago y 500 de cobranza |
| Caja y bancos | 2 cuentas financieras, apertura de capital y **1.001** movimientos; cobros y pagos completos y parciales |
| Extractos bancarios | **12 extractos**, 1.001 líneas y 1.001 conciliaciones automáticas contra los movimientos guardados |
| Planillas | **12 planillas contabilizadas, 360 líneas**; regímenes general, pequeña/microempresa y construcción; ONP/AFP y conceptos variables |
| Beneficios | Gratificaciones julio/diciembre y CTS mayo/noviembre: 54 líneas de cada beneficio |
| Archivos laborales | 12 ZIP PLAME, T-Registro y 12 PDF con 30 boletas cada uno, generados desde los datos guardados |
| Inventario | **8.000 movimientos** sobre 20 productos, costo mensual de ventas y un producto adicional vacío para probar el rechazo de salidas sin stock |
| Activos | **5 activos**, 60 cálculos de depreciación y 12 asientos mensuales |
| Caja chica | 1 fondo y 2 rendiciones, una repuesta y otra pendiente; brecha contable identificada abajo |
| Tributos | 12 declaraciones locales PDT 621, prorrata y declaración anual; diciembre preliquidado, sin presentación oficial |
| SIRE | Propuestas manuales ficticias de diciembre: 507 compras y 501 ventas en las versiones vigentes; 4 importaciones históricas conservadas y ensayos de conciliación |
| XML | 1 XML ficticio vinculado al ejemplo FV01-1, sin firma ni CDR |
| Libros y estados | Diario, Mayor, balance de comprobación, situación financiera, resultados, flujo y hoja de trabajo desde la base; exportaciones locales de 4 tipos de libros |
| Cierre | Propuesta anual calculada; ejercicio abierto para continuar la revisión |
| Evidencia contable | **13.196 asientos y 53.126 detalles**, incluido el extorno del ensayo fallido; 150.021 registros en las tablas examinadas, incluyendo auditoría y maestros |

Marzo, junio, septiembre y diciembre del lote principal contienen servicios, sin salidas de mercadería. El costo de ventas se contabilizó en los ocho meses con salidas valorizadas. Las configuraciones y catálogos usan los valores de la instalación. Usuarios, roles y credenciales conservan la configuración del estudio. Las operaciones que requieren una transmisión externa quedan pendientes.

## Correlación y persistencia comprobadas

La auditoría adicional terminó con **15 comprobaciones aprobadas y 4 fallidas**. También se documentaron el fallo del ensayo de nota de crédito y la revisión de las pantallas con cifras fijas.

Se comprobaron partida doble por asiento, comprobantes vinculados con asientos, cartera de compras/ventas contra aplicaciones, las doce planillas y sus totales, integridad de saldos contra Diario, estados y hoja de trabajo, propuesta anual y cuatro exportaciones de libros. Duplicados, sobrepagos y salidas sin stock fueron rechazados sin introducir las operaciones rechazadas.

| Cruce | Resultado |
|---|---:|
| Activo = pasivo + patrimonio | S/ 16.748.891,76 |
| Banco: gestión = movimientos = libro | S/ 10.168.425,89 |
| Inventario valorizado = cuenta 20111 | S/ 720.227,00 |
| Diferencias de cartera contra aplicaciones, después de revertir el ensayo fallido | 0 |

Se cerró el proceso de carga y otro proceso volvió a leer **15 tablas principales**, incluidas las líneas hijas de planilla. Sus conteos y SHA-256 coincidieron. No fue necesario detener PostgreSQL ni la sesión del usuario. Los conteos y huellas de las **tres empresas originales** coincidieron antes y después.

El respaldo cifrado final de la demo tiene **13.007.431 bytes**, 151 entradas verificadas y excluye credenciales y usuarios. Está registrado en el almacenamiento de respaldos de la empresa y usa la configuración protegida de esta instalación.

## Hallazgos que impiden aprobar todos los flujos

| Prioridad | Flujo | Evidencia y efecto |
|---|---|---|
| Alta | Notas de crédito | El ensayo FC01-1 devolvió un UUID inválido `per-2026-09` después de contabilizar un asiento y reducir S/ 11,80 de cartera. El documento de nota no se guardó. Se extornó ese asiento mediante el servicio de anulación y se restituyó exclusivamente el saldo del ensayo en una transacción auditada. El rastro permanece en la demo. El flujo del producto sigue pendiente de corregir. |
| Alta | Honorarios → cartera | Los 120 recibos y sus asientos existen, pero sus referencias a cuentas por pagar persistentes están vacías. La cartera creada en memoria por ese servicio no sobrevive al cambio de proceso. |
| Alta | Conciliación SIRE | Con propuestas construidas desde los comprobantes guardados, la conciliación encontró 0 coincidencias: marcó 507 compras y 501 ventas como solo presentes en la propuesta. No aceptar esas líneas como documentos faltantes: ya están registradas. |
| Alta | Revisión tributaria | Hay 6 detracciones pendientes persistidas y el diagnóstico detectó 0. El servicio consulta una columna `monto` que no existe en movimientos de tesorería y admite una sustitución en memoria. La pantalla conserva resultados iniciales fijos de conformidad. |
| Media | Caja chica → libro | La gestión muestra S/ 2.850,00 y la cuenta 1021 muestra S/ 500,00. La apertura del fondo y sus rendiciones no completan automáticamente el circuito contable; falta conciliar financiación y gastos. |
| Alta | Diferencia de cambio | La revisión del código encontró partidas fijas en pantalla y un cálculo del servidor basado en USD 15.200 fijos. Esa generación de asiento no se ejecutó con la demo. Debe conectarse a saldos persistentes antes de utilizarla. |
| Pendiente | Emisión electrónica | Las rutas de emisión/validación responden HTTP 501. No se generaron firmas, CDR, acuses ni presentaciones oficiales ficticias. |

Las cuatro fallas de las comprobaciones adicionales corresponden a SIRE, caja chica, honorarios/cartera y detección de detracciones. El ensayo de nota se conserva como evidencia separada, con su reversión. Las pantallas de diferencia de cambio y revisión tributaria se revisaron también en código; la presencia de cifras en esas pantallas no valida datos reales.

## Volumen y tiempos medidos

La carga progresó por 100, 1.000, 5.000 y 12.000 comprobantes, antes de completar los casos adicionales. La base examinada ocupaba aproximadamente **103 MB**, más sus archivos físicos. La medición final utiliza 10 lecturas secuenciales por reporte en el equipo local, mediante los servicios del sistema. P95 corresponde al rango superior de esas diez muestras; no es una prueba de concurrencia ni de renderizado de todas las pantallas.

| Reporte, carga final | Mediana | P95 |
|---|---:|---:|
| Balance de comprobación acumulado | 3,32 s | 3,83 s |
| Situación financiera acumulada | 2,90 s | 4,03 s |
| Resultados acumulados | 2,82 s | 3,60 s |
| Diario mensual | 0,20 s | 0,26 s |

El volumen probado fue **12.035 comprobantes**, más planillas, cartera, banco, inventario, activos y auditoría. Estas medidas describen el ensayo realizado; no establecen un máximo garantizado de documentos, usuarios o ejercicios.

## Verificaciones y distribución

Antes de activar la base demo se corrigió un error que bloqueaba empresas compartidas al aparecer una primera base individual. La regresión falló antes de la corrección y pasó después en PostgreSQL real. Fuente `9c968e0`, respaldada en `origin/main`; las empresas originales conservaron su almacenamiento.

`npm run verify` aprobó 82 suites y 5.794 aserciones, además de las pruebas PostgreSQL, aislamiento, respaldo/restauración y persistencia tras reinicio. El primer intento con un agotamiento de conexión local se conserva como evidencia; la repetición completa terminó aprobada. La auditoría adicional sobre esta demo descubrió los hallazgos anteriores y amplía lo cubierto por la suite habitual.

El portable 2.0.3 fue sobrescrito, pasó el escaneo de secretos sin hallazgos y arrancó con una base PostgreSQL descartable hasta su pantalla inicial, sin automatizar autenticación. Tamaño: 420.511.744 bytes. SHA-256: `A147B83A654D579F08F0CC29A00CF6AEE435E27B1C662820F94DFF5BC2770531`.

Esta revisión comprueba datos y servicios persistentes, generación de archivos y arranque del paquete. El recorrido manual de todas las pantallas queda fuera de la evidencia registrada aquí.

## Reproducción y evidencias locales

El script `scripts/cargar-demo-integral.ts` requiere PostgreSQL estricto, la configuración segura del servidor y un único administrador activo. Valida empresa demo, estudio, código y RUC antes de continuar; conserva etapas para evitar duplicaciones. Los modos de carga son `base`, `volumen`, `complementos`, `integraciones` y `sire`; `auditar`, `persistencia`, `diagnosticar` y `respaldo` generan sus comprobaciones. `reparar-ensayo` está limitado al caso fallido identificado y conserva el extorno y su bitácora. Una etapa terminada significa que el proceso concluyó; los resultados funcionales están en cada comprobación de auditoría.

Evidencias en `build/demo-integral-20261212`: `auditoria-demo.json`, `persistencia-confirmada.json`, `empresas-reales-antes.json`, `empresas-reales-despues.json`, `respaldo-demo-resultado.json`, `estado-demo.json`, `conciliacion-sire-demo.json`, archivos PLAME y `boletas-DEMO-2026-12.pdf`. Los archivos de negocio también quedan en las carpetas registradas de la empresa. Las conexiones protegidas no se incluyen en el código ni en este informe.
