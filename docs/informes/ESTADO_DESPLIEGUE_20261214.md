# Estado para despliegue y prioridades de mejora

Fecha: 14 de diciembre de 2026. Versión revisada: 2.0.3, código funcional 07f348e.

Esta es la evaluación inicial, anterior a las correcciones del lanzamiento contable. Consulte su seguimiento en [Correcciones y validación del lanzamiento contable](CIERRE_LANZAMIENTO_CONTABLE_20261214.md).

## Decisión

**No autorizar todavía un lanzamiento general ni ofrecer el sistema como una solución completa de emisión electrónica.** Está en condiciones de preparar un piloto interno supervisado con datos de prueba y alcance contable definido. El uso productivo requiere cerrar las condiciones de salida indicadas abajo y validarlas en el equipo de destino.

El EXE existe y su huella actual coincide con la auditada: `18DA0A5A5EC8D498BC0A838A8E083B611EFCE423B55563978E07E15D6B42A5FA`. Eso demuestra identidad del archivo, no certifica por sí solo todos los módulos o el despliegue en otra PC.

Esta revisión contrasta el código y la documentación; no vuelve a ejecutar una auditoría de producción ni presenta los resultados del 13 de diciembre como pruebas ejecutadas hoy. No se modificaron empresas, conexiones ni registros para redactar el manual.

## Evidencia que favorece el piloto

- La versión final registró 94 suites con 5 988 aserciones, 25 comprobaciones de interfaz y siete comprobaciones del portable. Se verificaron vista anual, patrimonio, Hoja de Trabajo y generación de PDF desde el EXE.
- La auditoría de la demo encontró cero asientos descuadrados y diferencias cero en los 24 cruces mensuales de Compras y Ventas con el Diario. La comparación de 80 tablas de cada una de cuatro empresas conservó sus huellas.
- Una ejecución integral anterior aprobó PostgreSQL y B2, con restauración, rechazo de archivos alterados, aislamiento, recuperación de interrupciones y persistencia tras reinicio. No hubo cambios de servicios contables ni de esquema en la posterior corrección visual.
- Las exportaciones del visor, notas y renta anual se generan fuera del hilo de la interfaz; la vista extensa se pagina y la Hoja de Trabajo bloquea reportes durante carga o error.

Fuente de estas pruebas: [auditoría del 13 de diciembre](AUDITORIA_REPORTES_Y_RENDIMIENTO_20261213.md). No equivalen a una certificación de presentación real ante SUNAT, de capacidad ilimitada o de funcionamiento en cualquier equipo.

## Condiciones que impiden un lanzamiento general

| Prioridad | Hallazgo y evidencia | Condición para cerrar |
| --- | --- | --- |
| P0 | La última ejecución integral final de `npm run verify` falló por p95 de 3 293,90 ms frente al límite de 2 500 ms. La repetición aislada pasó con 1 365,98 ms; no elimina el fallo integral. | Identificar la causa de la variación y aprobar el comando integral completo sobre el código final, conservando límites, permisos y durabilidad. Medir carga representativa en destino y publicar capacidad probada. |
| P0 | Emisión y consulta de validez oficial CPE no están implementadas. El servidor declara `disponible: false` y rechaza sus operaciones con 501. [Rutas de operaciones](../../server/routes/operacionesRoutes.ts) | Implementar y probar el ciclo oficial si forma parte de la oferta; en un alcance exclusivamente contable, retirar la promesa de emisión y señalar claramente su indisponibilidad. |
| P0 | Control de calidad presenta empresas y marcas OK desde `CARTERA_ESTUDIO`, definido en el componente, en vez de resultados persistentes de las empresas autorizadas. [Vista](../../src/components/views/ControlCalidadEstudioView.tsx) | Conectar los controles a datos persistentes, con fecha y sustento de cada resultado, o retirar la pantalla del flujo productivo hasta hacerlo. Una advertencia solo en el manual no sustituye esa corrección del producto. |
| P0 de activación | La evidencia reciente no contiene una presentación oficial SUNAT ni una aceptación en campo de esta versión desde las estaciones reales de la oficina. | Probar los recorridos contratados, con autorización y entorno apropiados, conservando respuesta oficial cuando corresponda. Ensayar acceso, permisos, caída de red y recuperación en destino. |
| P0 de operación | La disponibilidad de un ZIP por empresa no demuestra recuperación de toda la instalación ni de un servidor perdido. | Restaurar en un destino distinto el control, empresas, archivos y configuración necesaria; comprobar saldos, permisos y archivos después de reiniciar. Definir responsables, copia externa y tiempos de recuperación aceptados. |

Los informes históricos titulados certificación o piloto se refieren a versiones y alcances anteriores. No deben utilizarse como aprobación automática de 2.0.3 ni prevalecer sobre el fallo de la ejecución integral final documentado en diciembre.

## Qué interfaz y funciones revisar primero

### 1. Estados de carga, error y datos listos

Repetir el patrón corregido de Hoja de Trabajo en Situación financiera, Resultados y Flujo de efectivo. En esos componentes se construyen estructuras a partir de consultas y se ofrece Reporte estándar sin un bloqueo explícito equivalente en la definición de la acción. Debe probarse la apertura inmediata, el error, el comparativo ausente y el cambio rápido de empresa o mes. Es una revisión prioritaria por código; esta evaluación no afirma haber reproducido todos esos síntomas en el EXE.

Criterio: no exportar cifras vacías o anteriores como si fueran actuales; identificar carga, error, ausencia real de movimientos y comparativo no disponible. Mantener el reporte deshabilitado hasta disponer de la información requerida.

Fuentes: [Situación financiera](../../src/components/views/BalanceGeneralView.tsx), [Resultados](../../src/components/views/EstadoResultadosView.tsx), [Flujo de efectivo](../../src/components/views/FlujoEfectivoView.tsx).

### 2. Un recorrido único para cada trabajo

Mantener en cada módulo una acción principal y colocar las secundarias en Más acciones, sin esconder la tarea habitual. Planilla debe editar y revisar; Boletas debe emitir sus documentos laborales; Exportar PLAME debe validar y generar el paquete. Evitar volver a introducir exportaciones repetidas en cada pantalla.

Criterio: un usuario nuevo completa compra, venta, pago, edición de planilla y exportación sin buscar la misma operación en varios módulos. Con teclado puede abrir, recorrer y cerrar menús sin perder el foco; al fallar un guardado conserva contexto y entiende cómo continuar.

### 3. Estado real de las funciones

El catálogo contiene 89 opciones finales: 84 activas y cinco próximas. Las próximas son Guías de remisión, Resumen diario y bajas, Series y certificado digital, Letras y pagarés y Portal del cliente. Además, la emisión CPE y su validación aparecen en opciones activas pero el servidor no las implementa; Restaurar datos de demostración no es una restauración operativa del modo conectado.

Criterio: mostrar una etiqueta inequívoca de no disponible, explicar la alternativa y evitar botones que parezcan completar una operación sin efecto. No contar las 84 opciones activas como 84 funciones totalmente terminadas.

### 4. Análisis y trazabilidad visibles

En reportes, cartera y cuentas, mantener a la vista empresa, período o fecha de corte, moneda, filtros y estado de los datos. Distinguir saldo de documento de saldo acumulado; conservar el acceso al comprobante y asiento que explican cada cifra. Para notas, conservar cuenta principal, subcuentas y terceros bajo la misma nota.

Criterio: el usuario puede explicar un total y rastrear su origen sin repetir registros. Un informe de saldos actuales no se presenta como un corte histórico por cambiar únicamente el período superior.

### 5. Reportes masivos y consultas

El procesamiento en segundo plano mejora la interfaz, pero no reduce por sí solo el costo de consultar o transferir toda la información. En la primera auditoría, cuatro lecturas concurrentes demoraron entre 15,7 y 25,9 segundos, y el Diario anual transfirió aproximadamente 17,3 MB, bajo otras tareas locales.

Criterio: medir consulta, transformación, transferencia y exportación por separado; revisar planes de consulta y agregación; solicitar solo columnas y rangos necesarios; ofrecer progreso y cancelación. Probar cargas representativas con empresas de tamaños distintos antes de fijar una capacidad comercial. No ocultar errores con datos locales ni introducir una caché que mezcle empresas o resultados anteriores.

### 6. Plantillas y ayuda coherentes

La Biblioteca de plantillas presenta ejemplos estáticos de subdiarios, cuentas y tasas. Deben identificarse como orientativos y contrastarse con las reglas de cada empresa. El manual nuevo cubre todo el catálogo y distingue funciones no disponibles; todavía debe probarse con un usuario que no haya participado en el desarrollo.

Criterio: las etiquetas del manual coinciden con las pantallas; el usuario puede seguir una práctica completa, recuperar un error y obtener un respaldo. La versión del manual acompaña la del ejecutable y queda accesible desde Ayuda o en la distribución.

## Puertas de salida propuestas

| Etapa | Alcance y evidencia mínima | Estado al revisar |
| --- | --- | --- |
| Laboratorio interno | Empresa separada de prácticas, usuarios individuales, manual y lista de incidencias; sin envíos oficiales involuntarios. | Se puede preparar. |
| Piloto en destino | Configuración reproducible, restauración coordinada, roles, caída de red, registros y reportes, carga de usuarios acordada; incidencias críticas cerradas. | Requiere validación en destino y cierre de los puntos aplicables. |
| Producción contable acotada | Pruebas integrales finales aprobadas; controles sin datos ficticios; respaldo externo, soporte, actualización y reversión; alcance comercial explícito. | No aprobada todavía. |
| Oferta completa con emisión electrónica | Todo lo anterior más emisión, validación y demás funciones ofrecidas realmente implementadas, con respuesta oficial y manejo de reintentos. | No disponible con esta versión. |

No se fijan fechas, presupuesto, cantidad máxima de empresas ni una capacidad garantizada sin medir el entorno que se contratará. Las tres sesiones de prueba y las 3 000 filas de exportación son cargas ensayadas, no un máximo certificado.

## Manual y actualización de documentación

Se crea el [manual completo de uso](../manual/MANUAL_USO.md), con distribución en Word y PDF, instrucciones operativas, práctica contable y laboral, solución de problemas, recuperación y matriz de las 89 opciones del menú. Incluye los límites conocidos, sin presentar una función simulada o próxima como operativa.

Antes de publicar, un administrador y un contador deben completar las prácticas y comprobar los procedimientos en la versión instalada. Esta revisión documental no altera el programa ni requiere sustituir nuevamente el EXE.

Como referencias de operación y mantenimiento se consultaron la [documentación de respaldo y restauración de PostgreSQL 18](https://www.postgresql.org/docs/18/backup.html) y las [recomendaciones de seguridad de Electron](https://www.electronjs.org/docs/latest/tutorial/security). Esas fuentes no certifican esta aplicación; orientan el diseño de las pruebas de recuperación y mantenimiento.
