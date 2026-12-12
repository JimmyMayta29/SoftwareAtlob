# Entrega Windows 2.0.3 — planilla mensual y acciones por módulo

Fecha: 12 de diciembre de 2026. Estado: entrega local verificada y distribuibles anteriores retirados. Sustituye la entrega 2.0.2 pendiente de cierre y añade la simplificación solicitada por el usuario.

## Resultado implementado

- Planilla concentra preparación, edición directa de días/básico, guardar/cancelar, revisión y un único editor de asiento. Boletas concentra consulta y PDF; Actualizar solo vuelve a leer datos guardados. La generación y descarga de PLAME se realizan en su módulo. Los accesos rápidos generales aparecen en Inicio; la empresa del encabezado conserva su cambio y los atajos siguen disponibles.
- La barra local elimina acciones repetidas por identificador o manejador, sin mezclar formatos distintos. Los días se validan como enteros antes de cualquier redondeo monetario y no pueden solaparse con faltas, vacaciones o subsidios. Guardar días actualiza horas; importes y aportes requieren ajuste o recálculo explícito. Datos para cálculo se abre dentro de edición después de guardar o cancelar ajustes pendientes.
- Tabla mensual única con columnas fijas de jornada, ingresos, descuentos, neto y aportes. Cabeceras e identificación inmovilizadas, búsqueda y totales del período completo. Conserva revisión, ajustes y documentos.
- Comisiones, vacaciones, feriados y subsidios separados en el detalle mensual persistente. Captura explícita de días e importes; evita pagar dos veces básico y vacaciones/subsidios. Mantiene el motor específico de construcción civil.
- Exportador con catálogo a la izquierda y contenido a la derecha, apilado en ventana estrecha. Selección y descargas individuales/ZIP; cantidad real de archivos, sin agregar archivos vacíos por imitar la captura.
- Generación desde la planilla guardada y revisada, sin recalcular. Relee PostgreSQL, comprueba versión y bloquea datos inválidos. Archivos individuales conservan los bytes Latin-1/CRLF de su miembro en el ZIP.
- Moneda y Tipo de cambio tienen etiquetas separadas y anchos legibles. Se apilan cuando la columna es compacta, conservando los valores actuales.
- Conserva las integraciones de consulta RUC y cotización oficial incorporadas en la versión anterior. No se alteran credenciales ni bases del usuario para verificar esta entrega.

## Correcciones de la revisión independiente

La revisión del rango `bffbaab..4e883c3` identificó ocho problemas importantes o críticos. Se corrigieron en una pasada (`496cd67`), con regresiones observadas antes de las correcciones:

| Caso | Resultado y prueba |
|---|---|
| Subsidios reaparecían en quinta acumulada y faltaba historia al reiniciar | Se excluyen subsidios y se carga una foto persistente del año. Pruebas de noviembre/diciembre, incluida recarga sin caché sobre PG real. |
| Revisión y escrituras de versiones anteriores | HTTP exige versión; cálculo/ajustes comprueban versión, identidad y estado bajo bloqueo antes de reemplazar líneas. Revisión, contabilización y reapertura comprueban su versión. PG prueba dos altas simultáneas y un ajuste que intenta reemplazar una contabilizada concurrente. |
| Propuesta/asiento del contexto anterior | Se vacían editores, se invalidan solicitudes por generación y se bloquea confirmar mientras carga. Prueba A→B→A y peticiones superpuestas. |
| Ajustar quinta alteraba jornada intacta | Se envían solo diferencias y se conserva el desglose si el importe de asistencia no cambió. Regresión con faltas, tardanzas y 155.5 horas. |
| Neto negativo al calcular | Se rechaza antes de sustituir la planilla guardada. |
| Horas extras contradictorias o históricas | Se concilian total y tasas; el borrador conserva históricos sin inventar una tasa. La exportación exige desglose y la boleta compartida evita duplicar HE35 como HE25. |
| Horas con mes totalmente vacacional/subsidiado | Captura y validador rechazan horas ordinarias sin días ordinarios. |
| Boletas sin vacaciones/motivos de subsidio | HTML y PDF comparten jornada e incluyen motivos 21/22/23. Los datos históricos desconocidos se muestran como guion. |

Los helpers puros están en el catálogo de servicios sin almacenamiento propio. Los datos mensuales amplían `detalle_calculo_json` de la tabla ya registrada `planilla_lineas`. La prueba B2 compara su contenido, sin añadir tablas empresariales ni dependencias entre empresas.

La revisión adicional de la simplificación encontró un fallo importante: valores como 1.999 días se redondeaban antes de comprobar que fueran enteros. La regresión ampliada falló antes de corregirlo y pasó después; ahora la validación usa el valor original. No encontró otros fallos concretos en la separación de acciones ni en contexto/versiones. La diferencia visual de horas al restituir días originales se corrigió en la continuación descrita abajo.

## Evidencia de la entrega base

- Continuación 2.0.3: `npm run verify` final APROBADO, código 0, sobre la fuente respaldada en `53e03a02be3669d2c62775c1016938360860df3f` y subida a `origin/main`. 79/79 suites y 5.639 aserciones, 167,92 s para la batería unitaria; PostgreSQL real completo, p95 de 2.134,85 ms frente al límite de 2.500. B2 restauró 1.717 registros desde un respaldo de 33.728.167 bytes, verificó el adjunto, aislamiento y persistencia tras reinicio. Clúster de esta verificación detenido/eliminado. Evidencia: `build/entrega-2.0.3/verify-aislado.log` y `verify-aislado-resultado.json`.
- La nueva prueba PG guarda 29 días, 232 horas y básico de S/2.400, limpia caché y comprueba sus valores, versión y revisión pendientes desde PostgreSQL. La primera ejecución 2.0.3 aprobó 79 suites/5.637 aserciones y p95 de 1.987,91 ms; se conservó en `verify-previo-ajuste-fracciones.log` antes de repetir todo tras la corrección fraccionaria. No se cambiaron umbrales.
- Las pruebas de renderizado real comprueban los cinco accesos rápidos solo en Inicio y el cambio de empresa en cada módulo. La tabla comprueba días/básico editables y ausencia de PDF por fila; la barra compartida prueba deduplicación y preservación de formatos distintos. La prueba antigua que exigía siete accesos generales se actualizó para el comportamiento solicitado.
- Observación nativa 2.0.3: el árbol accesible del visor sintético confirmó los botones Editar planilla y Asiento contable, la empresa del encabezado y la ausencia de la franja global. La imagen e interacción quedaron bloqueadas por una ventana superpuesta ajena; la reactivación no resolvió el bloqueo y se cerró solamente el visor propio. No se afirma una nueva prueba visual interactiva de esta continuación. La observación amplia/estrecha de la tabla y exportador descrita abajo corresponde al acabado anterior, conservado.
- Tipos: `npm run lint`, aprobado en la verificación final. Compilación de interfaz Vite del paquete 2.0.3: aprobada en 6,66 s.
- Verificación anterior 2.0.2: `npm run verify` APROBADO, código 0. 77/77 suites, 5.620 aserciones, 229,44 s; toda la batería PostgreSQL real y B2 completada. Piloto multiusuario p95 de 1.594,42 ms frente al umbral de 2.500 ms. El respaldo final de 33.728.349 bytes restauró 1.717 registros, conservó el adjunto y se comprobó después de reiniciar. Clúster descartable detenido y eliminado. Evidencia: `build/entrega-2.0.2/verify-aislado.log`.
- Pruebas específicas de conceptos, borrador, versiones, boletas, catálogo/bytes y generación guardada: aprobadas.
- PostgreSQL real aislado: Fase C y B2 aprobadas juntas en `build/entrega-2.0.2/verify-revision.log`. Dos empresas trasladadas, 1.717 registros restaurados, respaldo de 33.728.064 bytes y adjunto con huella idéntica, lectura posterior al reinicio.
- Se conservaron los intentos fallidos: el primer verify alcanzó 74/74 suites y toda la batería PG, y falló en la consulta de foto B2 por usar una columna de empresa inexistente en la tabla hija. Después se corrigieron el JOIN y la foto esperada del nuevo JSON; no se redujeron casos ni umbrales.
- El siguiente verify aprobó las 77 suites y las pruebas funcionales hasta el piloto multiusuario, pero falló p95: 4.951,75 ms frente a 2.500 ms. Se conserva `verify-rendimiento-red.log`. Se identificaron y cerraron cuatro visores temporales propios que permanecían ocultos; no se atribuye causalidad solo a esa observación. La repetición conserva el umbral.
- Observación nativa: visor rotulado con datos sintéticos y componentes reales de la aplicación, tres regímenes y nombre largo; anchos amplio y nativo de 680 px. Se observó búsqueda MYPE con totales de tres trabajadores, tabla/identidad fijas, selección de archivo y explorador apilado. Moneda se observó en una columna compacta de 176 px sin recorte. También se observaron vacío, error y carga. La inspección corrigió reglas globales que tapaban cabeceras/totales. No se afirma prueba manual completa de la aplicación autenticada.
- Nombres y textos actuales del producto/documentación, incluidos ocultos: sin referencias ajenas; nombres de archivos comprobados y dos versiones históricas disponibles de README revisadas. No se reescribió historial ni se leyeron/modificaron secretos de ejecución para esta revisión de nombres.

## Alcance de importación

Se generan `.jor` E14, `.snl` E15, `.rem` E18 y `.toc` E26; `.4ta` E20 solo con recibos cuyo pago está confirmado y pertenece al período. La fecha prevista del recibo no acredita pago. El paquete T-Registro permanece en su módulo. Las condiciones especiales distintas de los valores predeterminados E26 requieren su tratamiento antes de declarar.

Los otros ingresos no gravados agregados sin clasificación tributaria bloquean la exportación: no se les asigna movilidad automáticamente. Los históricos con HE o faltas/tardanzas mezcladas requieren desglose antes de exportar. No se implementan `.tas`, `.or5` o `.ps4` por copiar nombres de la imagen. La generación local no certifica aceptación ni presentación en el PDT.

Fuentes verificadas: [estructuras del anexo SUNAT](https://orientacion.sunat.gob.pe/sites/default/files/inline-files/Anexo3_estructuras_Archivos_Importaci%C3%B3n%20JUL23_0_0.xls), [E20, R.S. 028-2018](https://www.sunat.gob.pe/legislacion/superin/2018/anexos-028-2018.zip), [E26](https://www.sunat.gob.pe/legislacion/superin/2017/anexo-223-2017.pdf), [Tabla 22](https://orientacion.sunat.gob.pe/sites/default/files/inline-files/Tabla%20N22%20Definici%C3%B3n%20Conceptos%20Plame_181124_1.pdf) y [mínima EsSalud con subsidios](https://www.sunat.gob.pe/legislacion/oficios/2007/oficios/i0032007.htm).

## Tres detalles de presentación corregidos

- La celda fija muestra DNI, CE o Pasaporte según el tipo guardado. Admite códigos de uno o dos dígitos; conserva otros códigos como «Tipo …» y señala «Tipo no registrado» si el histórico carece del dato. No lo deduce del número.
- Las casillas exclusivas de construcción y pensión muestran «—» cuando no corresponden a la fila o falta su desglose; un cero registrado y aplicable conserva su valor. Los totales excluyen casillas no aplicables y conservan el cero cuando existe. Esta distinción solo afecta la presentación.
- Cambiar días y restituirlos recupera las horas originales de la fila y de su detalle mensual, incluso si eran distintas de ocho por día. Se conservan otros ajustes pendientes y los históricos sin horas. El borrador no modifica la fila guardada ni envía diferencias de jornada al recuperar los días originales.

Los tres casos tuvieron regresiones observadas antes de la corrección: documento sin tipo visible, casilla no aplicable mostrada como cero y 232 horas frente a las 155,5 originales. Pruebas ampliadas en `DetallePlanillaMensual.test.tsx`, `columnasPlanilla.test.ts` y `borradorPlanilla.test.ts`. Esta continuación conserva la versión 2.0.3 y reemplaza su EXE por solicitud del usuario.

Validación de esta revisión: `npm run lint` y `npm test` aprobados, código0; 79/79 suites, 5.695 aserciones en 257,43s. Fuente respaldada en `c11ee03f95f5c384ac922939b82dcd2bca14e90b`, subida a `origin/main`. Evidencia en `build/entrega-2.0.3-correcciones/tipos.log`, `pruebas.log` y `pruebas-resultado.json`. La verificación integral PostgreSQL descrita arriba corresponde a la entrega base anterior a estas tres correcciones de presentación; el arranque del nuevo paquete se comprueba nuevamente con PostgreSQL aislado.

## Distribución y conservación

- Portable vigente sobrescrito: `release/ATLOB-ERP-2.0.3-Portable-x64.exe`, **420.512.039 bytes**. Mantiene versión y nombre; copia idéntica al generado y probado en `build/entrega-portable/ATLOB-ERP-2.0.3-Portable-x64-actualizado.exe`.
- SHA-256 actual: `FAE11F6184C0296EF77F3462D67F982A87F28D52072E48D679D17FC956BD5533`. Archivo `.sha256` actualizado; metadatos actuales y huella anterior en `build/entrega-2.0.3-correcciones/distribucion.json`.
- `npm run dist:portable`: código0; Vite compiló en 8,88s. `app.asar` confirma versión2.0.3; escaneo de 74 archivos y 56 textos, cero hallazgos. Evidencia actual en `build/entrega-2.0.3-correcciones/empaquetado.log` y `escaneo-paquete.log`.
- Arranque del nuevo portable real: aprobado antes del reemplazo con perfil cifrado y PostgreSQL nuevos, servidor local iniciado, conexión activa, salud HTTP200, configuración HTTP200 y puente de escritorio disponible. Se comprobó el renderizado inicial mediante la instrumentación de prueba existente; no se creó cuenta ni se automatizó autenticación. El EXE de prueba terminó con código0 y se detuvo/eliminó exclusivamente su clúster/perfil. Después se sustituyó el archivo de `release` y se comprobó igualdad SHA-256 con el probado. Evidencias actuales: `arranque-controlado.json`, `arranque-controlado.png`, `prueba-ejecutable-resultado.json` y `validar-entrega.mjs`, dentro de `build/entrega-2.0.3-correcciones`.
- Retirados los portables 2.0.1 y 2.0.2 de `release`, sus huellas y las copias antiguas de `build/entrega-portable`. El primer retiro del 2.0.2 fue bloqueado por Windows al estar abierto; se conservó sin cerrar la sesión. Después de que el usuario confirmó su cierre se eliminó. Los dos intentos están registrados en `retiro-primer-intento.json` y `retiro-anteriores.json`.
- La prueba 2.0.2 interrumpida con Escape permanece documentada; su directorio/perfil anterior se conserva para revisión y se detuvo únicamente su PostgreSQL descartable. No se terminaron procesos operativos. Se conserva la eliminación local previa de `Iniciar-Escritorio.bat` fuera de los commits. No se eliminaron datos, respaldos ni conectores necesarios.

## Decisiones de implementación

- Ruling: Se trabaja en el checkout actual de main — el usuario exige commit y push a origin/main y autorizó continuar aquí; preservar D Iniciar-Escritorio.bat — no se alteran sus cambios locales.
- Ruling: Los importes de vacaciones y subsidios se capturan explícitamente — el subsidio no puede adivinarse desde el sueldo actual ni desde una historia de doce meses inexistente — si faltan importes con días informados se rechaza el cálculo.
- Ruling: Se conserva la base salarial de treinta días del motor y se distinguen los límites físicos de días del calendario para .snl; un mes completamente cubierto por vacaciones/subsidios no conserva básico ordinario ni horas ordinarias.
- Ruling: Las descargas emplean las estructuras reales soportadas y su cantidad real; la captura no autoriza inventar once archivos ni mezclar el ZIP de T-Registro con el mensual.
- Ruling: La mínima EsSalud se prorratea por días no subsidiados cuando hay subsidios — fuente SUNAT preguntas frecuentes / Informe 003-2007 — los subsidios se registran por su importe real informado y no aumentan las bases previsional/quinta.
- Ruling: Nuevos datos mensuales usan detalle_calculo_json de planilla_lineas, ya registrado. Se agrega su comparación a la foto de respaldo/restauración, sin nueva tabla ni clase de archivo por empresa.
- Task 1: Ruling: La prueba de persistencia usa test_pg_fase_c_reportes.ts, donde ya existen alta, cálculo, edición y recarga completos — evita duplicar fixtures en la prueba de catálogo/RLS — la verificación integral ejecutará ambas pruebas y la ida/vuelta de respaldo que ahora compara conceptos_mensuales.
- Task 2: Ruling: Se extrae borradorPlanilla.ts para preservar HE 25/35, otros gravados y descuentos obligatorios de construcción al editar — el algoritmo anterior convertía todo HE en 25% y podía perder desgloses — se prueban sumas, sin recalcular tributos en cliente.
- Task 2: Ruling: La API de actualización incorpora montoHorasExtras25/35 además del total legado; rechaza un total contradictorio — evita perder el desglose al guardar desde la nueva tabla — observado RED en el contrato HTTP y GREEN después.
- Task 2: Ruling: Los cambios de contexto y las respuestas de cálculo/guardado/revisión se guardan por empresa/período; una respuesta tardía se descarta. Las novedades editadas no se reemplazan por una consulta de fondo y los DTO guardados actualizan inmediatamente su caché mensual.
- Task 2: Ruling: Se elimina el fallback automático de propuesta contable al fallar el servidor — el error se informa y la ventana se cierra — se conserva la reconstrucción manual explícita preexistente, sujeta a validación al contabilizar.
- Task 3: Ruling: Se valida el contrato E20 de once campos del anexo SUNAT 2018 y E26 0|0|0|1; no se exportan fechas previstas como pagos confirmados. Los recibos requieren estado PAGADO y fecha real en el período — evita declarar documentos impagos — un recibo sin confirmación queda fuera del paquete.
- Task 3: Ruling: Los otros ingresos no gravados agregados sin código tributario bloquean la exportación, en lugar de asignarles movilidad 0909 — el sistema no conoce su naturaleza — deben desglosarse en conceptos soportados antes de generar.
- Task 3: Ruling: La revisión de una planilla contabilizada se guarda como metadato, preservando estado, asiento, importes e identificadores — los históricos necesitan revisión sin reabrir contabilidad — la prueba PG detectó el filtro incorrecto empresa_id en la tabla hija y se corrigió con la relación a planillas.
- Task 4: Ruling: La revisión independiente se realiza al cerrar el código y antes de empaquetar, como exige el paso de esta tarea; su marca complete se escribe al terminar EXE/informe/push — evita revisar un ejecutable antes de corregir código — la revisión cubre la implementación y el informe final conserva las evidencias de distribución posteriores.
- Final: Ruling: La certificación normativa externa no se declara — se verifican estructuras con anexos oficiales y pruebas locales, no presentación en PDT — la aceptación tributaria final sigue requiriendo revisión en el PDT.
- Final: Ruling: El empaquetado, arranque y verify los ejecuta el agente principal después de la revisión — revisión estática no los sustituye — la entrega permanece pendiente hasta su evidencia.
- Task 4: Ruling: El cierre ejecuta validar-entrega.mjs contra la fuente53e03a0 y la evidencia integral final antes del empaquetado, con comprobación de Git/ASAR/SHA/arranque/retiro — npm run verify completo ya pasó y el código fuente no cambió después — el validador rechaza diferencias y no sustituye nuevas pruebas si cambia código.

Los tres detalles menores están resueltos. Las decisiones de persistencia/contexto se respaldan con las pruebas descritas; no habilitan una certificación general de fases fuera de este cambio.
