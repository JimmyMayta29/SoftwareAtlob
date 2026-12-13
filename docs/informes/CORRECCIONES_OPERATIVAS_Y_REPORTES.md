# Correcciones operativas y reportes

Revisión del 12 de diciembre de 2026 sobre **DEMO1212 — DEMO OPERACIONES INTEGRALES S.A.C.**, RUC ficticio **20991212001**, ejercicio 2026. Este informe actualiza los seis hallazgos operativos de [la auditoría inicial](DEMO_INTEGRAL_2026.md); conserva ese informe como evidencia del estado anterior.

## Correcciones y resultados

| Área | Corrección | Resultado comprobado |
|---|---|---|
| Honorarios | Registro, asiento y cuenta por pagar en una transacción persistente; pagos y anulaciones por Tesorería, sin cartera transitoria. | Los 120 recibos demo tienen cartera vinculada. El ensayo aislado registra, paga, rechaza anular con pagos y extorna correctamente. |
| Notas | Período real, documento persistido, asiento, cartera y extorno atómicos; validación de duplicados, saldo y moneda. | Cuatro ensayos demo de crédito/débito en compras/ventas quedaron creados y anulados, con efecto neto cero. La prueba aislada incluye dólares. |
| SIRE | Comparación completa desde la empresa autorizada, normalización de fechas y claves; reglas y decisiones persistentes y restaurables. | Diciembre reconoce las 507 compras y 501 ventas existentes. Aceptación y reversión se comprueban con una propuesta ficticia aislada. |
| Caja chica | Apertura financiada por Tesorería, gasto contabilizado y reposición vinculados; cuenta de gasto explícita y rechazo de saldo insuficiente. | Saldo de gestión y cuenta 1021: **S/ 2.850,00**. Se conservaron los extractos bancarios demo conciliados. |
| Revisión tributaria | Diagnóstico anual desde comprobantes, pagos, detracciones y libros persistentes; errores visibles, sin conformidad fija. | Analiza 12.035 comprobantes y detecta las seis detracciones demo pendientes, por **S/ 1.699,20**. |
| Diferencia de cambio | Partidas monetarias USD y cotizaciones explícitas; vista previa con huella, rechazo de cambios y generación idempotente. | Vista previa demo: 24 partidas, USD 28.320. El asiento y su extorno se ensayan en PostgreSQL descartable. No se contabilizó una cotización ficticia en la demo del usuario. |

Las seis alertas de detracciones permanecen visibles: representan obligaciones ficticias pendientes de la demo y permiten comprobar el diagnóstico. No se registraron pagos ni transmisiones oficiales para ocultarlas. La emisión electrónica pendiente de la auditoría inicial queda fuera de estos seis flujos; esta entrega no acredita firma, CDR ni presentación a SUNAT.

La comprobación de SIRE usa propuestas manuales ficticias. No acredita descarga autenticada ni conciliación contra un archivo oficial de una empresa real.

## Diferencia entre registros y Diario

La lectura anterior del registro se recortaba a los primeros 100 comprobantes. Además, algunos resúmenes sumaban dólares como soles y no aplicaban uniformemente el signo de las notas. Se unificó la lectura completa del período, la conversión a soles, los documentos registrados y el tratamiento contable de anulaciones/extornos. En compras se compara el crédito fiscal que corresponde al destino del IGV.

El ensayo aislado supera el límite anterior con 106 documentos y una operación USD. En la demo, **los doce meses de compras y ventas cuadran con el Diario, con diferencia S/ 0,00**, incluido agosto, que tiene 501 compras y 501 ventas. Se corrigieron también los totales del Centro de reportes y la liquidación preliminar para usar importes consistentes en soles.

## Formato de los reportes

- PDF y vista previa en blanco y negro, con **Arial Narrow 10 puntos**, sin fondos coloreados. Se retiró el selector de color redundante y la leyenda de jerarquía de identificadores del Diario.
- El CUO conserva su ancho medido y no se divide en dos líneas. Diario y Mayor usan A4 horizontal; los reportes extensos se distribuyen en bloques con identificación repetida, sin eliminar columnas.
- El PDT preliminar ocupa dos páginas, conserva las casillas y elimina el resumen con fondo oscuro. El estado de situación financiera muestra activo, pasivo, patrimonio y sus totales en una página vertical para el caso demo.
- En **Planilla mensual → Más acciones**, PDF omite únicamente columnas numéricas que están en cero o no aplican para todos los trabajadores; conserva una columna si existe cualquier valor distinto de cero, aunque su suma sea cero. Excel contiene **64 columnas completas**, incluida la identificación y revisión de las líneas.
- Ambos formatos leen la planilla guardada del mes. Las doce planillas, sus 360 líneas y los 30 trabajadores conservaron sus huellas sin recalcularse.

Se generaron 12 PDF de planilla, 12 Excel completos, 30 boletas de septiembre en un PDF, registros de agosto, Diario de septiembre, estado financiero de diciembre y PDT preliminar de septiembre: **30 archivos** desde datos persistentes. Se inspeccionaron muestras renderizadas y se comprobaron fuente, tamaño, ausencia de color y límites de texto de todos los PDF generados. Los 12 Excel contienen 30 trabajadores y 64 columnas cada uno. La instalación dispone de Arial Narrow; para generar estos PDF en otra instalación debe disponer también de esa fuente.

## Conservación y alcance

Las modificaciones de datos de negocio se limitaron a DEMO1212. La comparación antes/después de las tres empresas originales abarca **78 tablas por empresa y 7.785 filas en conjunto**, sin cambios en sus valores ni relaciones. La comparación admite solamente nuevas columnas nulas o JSON vacío y exige que la nueva tabla de reglas SIRE esté vacía en las empresas originales. Las migraciones agregan estructura sin alterar sus comprobantes o saldos.

El estado financiero demo actualizado cuadra: **activo = pasivo + patrimonio = S/ 16.752.579,31**. Las 19 comprobaciones de la auditoría demo inicial se volvieron a ejecutar y aprobaron, incluida la conservación de las otras empresas. Las reparaciones son explícitas y auditadas; no se aplicó una reparación masiva a empresas reales. El script `scripts/verificar-correcciones-demo.ts` verifica código, RUC y condición demo antes de permitir sus modos de reparación.

## Verificación y ejecutable

`npm run verify` terminó aprobado: tipos, **83 suites y 5.820 aserciones**, integración con PostgreSQL 18 y comprobación B2 real. Se verificaron catálogo y relaciones por empresa, concurrencia, pagos/extornos, actualización desde el esquema anterior bajo mantenimiento exclusivo, rechazo de respaldo alterado, aislamiento de otra empresa, recuperación ante interrupciones y persistencia tras reinicio. B2 trasladó dos empresas y restauró 1.717 registros en una empresa nueva, incluidos Diario, cartera, balance y archivos. Un respaldo de 33.728.714 bytes conservó la huella del adjunto al restaurarse.

El ensayo de tres usuarios completó sus operaciones con P95 de **2.096,75 ms**, dentro del umbral de 2.500 ms. El ensayo de carga de conciliación utilizó 5.000 movimientos. Estas mediciones describen los casos ejecutados en este equipo; no establecen un máximo garantizado de documentos o usuarios.

Se completó el registro declarativo de la nueva tabla y sus dependencias y se agregaron restricciones que impiden referencias operativas entre empresas. Las dos migraciones son consecutivas; no se reescribió una migración ya aplicada. El escaneo de nomenclatura del producto, incluidos archivos ocultos y las versiones disponibles del README, terminó sin referencias ajenas. El escaneo del paquete revisó 76 archivos y 58 textos, sin secretos detectados.

El portable fue probado y sobrescrito en `release/ATLOB-ERP-2.0.3-Portable-x64.exe`, junto con su archivo `.sha256`. Tamaño: **422.241.910 bytes**. SHA-256: `EF08803C73ABC563ACDDD109CD9CCA420287F300EBC860B86D02E65218775E72`. La copia final coincide con el binario probado. La carpeta de entrega conserva un único portable oficial.

La prueba del portable verifica arranque real, renderizado, puente de escritorio, servidor local y respuesta HTTP 200 con perfil y PostgreSQL descartables. No automatiza credenciales ni acredita un recorrido manual autenticado de todas las pantallas. Las operaciones anteriores se verifican mediante los servicios persistentes y las pruebas de integración.

Las evidencias locales están en `build/correcciones-integrales-20261212`: auditorías, comparación de empresas, conservación de planillas, revisión de PDF/Excel, registros de verificación y prueba del ejecutable. Los archivos de negocio demo también están en las carpetas registradas de su empresa. Las credenciales y conexiones protegidas quedan fuera del informe y del repositorio.
