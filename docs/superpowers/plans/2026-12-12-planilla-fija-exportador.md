# Planilla fija y exportador — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. El usuario aprobó implementar en esta sesión; ejecución nativa.

**Goal:** Entregar la tabla mensual fija y el explorador de archivos solicitados, conservando cálculo, persistencia, revisión y contexto de empresa.

**Architecture:** Ampliar las novedades/detalle mensual en las tablas de planilla ya registradas. Una definición declarativa de columnas alimenta la única tabla. El exportador consume la planilla guardada, valida y presenta los archivos reales mediante un componente de dos paneles.

**Tech Stack:** React 19, TypeScript, React Query, Express, PostgreSQL y las dependencias existentes.

**Spec:** docs/superpowers/specs/2026-12-12-planilla-fija-exportador-design.md, aprobado por el usuario el 12 de diciembre de 2026.

**Continuación del 12 de diciembre:** la solicitud posterior del usuario concentra PDF en Boletas y generación mensual en Exportar PLAME. Sustituye el acceso a exportación y boleta desde la tabla previstos inicialmente. Detalle: `docs/engineering/SIMPLIFICACION_ACCIONES_LABORALES.md`. La entrega final será 2.0.3.

## Global Constraints

- Una sola tabla con columnas fijas, identificación/cabecera inmovilizadas y totales alineados.
- Exportar no llama a calcular y conserva la revisión/importes previamente guardados.
- Los errores PostgreSQL se informan. Los datos de otra empresa y los arrays de demostración no completan una planilla real.
- No introducir dependencias por el cambio visual. Toda ampliación de datos mensuales permanece en tablas registradas y se prueba con su respaldo/lectura.
- Conservar la eliminación local previa de Iniciar-Escritorio.bat fuera de los commits. Commit y push a origin/main.

## Review Focus

- Históricos sin desglose: mantener importes e identificar su ausencia, sin inferir comisiones/vacaciones.
- Vacaciones y subsidios: evitar pagar dos veces los mismos días y separar jornadas de importes.
- Faltas ya deducidas de remuneración: no volver a descontarlas del neto.
- Cambio de empresa/período durante una petición: descartar toda respuesta del contexto anterior.
- Exportación inválida o sin revisión: impedir generación y descargas en servidor y cliente.

## Task 1: Datos mensuales y conceptos separados

**Files:** server/services/planillaService.ts; nuevo server/services/conceptosPlanillaMensual.ts y su prueba; server/tests/real/test_pg_rls_planillas.ts; src/api/tesoreriaPlanillaApi.ts.

**Interfaces:** normalizarNovedadesMensuales(novedad, contexto) valida cantidades/importes; calcularDesgloseMensual(contexto, novedad) produce jornada y conceptos separados para detalleCalculo. Se reutiliza el motor de aportes/quinta y se conservan sus parámetros vigentes.

- [x] Crear prueba que falle para comisiones, feriado, vacaciones y subsidios separados, cantidades inválidas, históricos y exclusión del régimen incompatible.
- [x] Observar RED con el comando directo tsx de la prueba nueva.
- [x] Implementar el desglose mensual con importes decimales, tratamiento expreso de básico/vacaciones/subsidios y datos persistidos en detalle_calculo_json. Conservar reglas de construcción.
- [x] Integrar cálculo, actualización parcial, lectura y datos de boleta. Una edición invalida revisión y conserva el desglose completo.
- [x] Probar GREEN y añadir ida/vuelta real en PostgreSQL y respaldo del detalle registrado.
- [x] Registrar cambios descriptivamente y subirlos después de verificar el conjunto funcional correspondiente.

## Task 2: Una tabla fija

**Files:** src/components/planillas/columnasPlanilla.ts y su prueba; src/components/planillas/DetallePlanillaMensual.tsx; estilos locales; src/components/views/PlanillaPlameView.tsx.

**Interfaces:** columnasPlanilla define grupo, id, título, unidad, getter y campo editable permitido. DetallePlanillaMensual recibe filas, contexto de edición/revisión y callbacks de guardar valores/quinta; no recalcula tributos.

- [x] Escribir prueba de columnas únicas/orden constante, totales sin duplicar bonos ni faltas y lectura de regímenes/históricos.
- [x] Ver RED, implementar registro y tabla única y verificar GREEN.
- [x] Reemplazar la tabla resumen y el desplegable anteriores. Mantener búsqueda por trabajador, edición permitida, revisión, documentos y estados reales de carga/error/vacío.
- [x] Conectar las nuevas novedades con captura de jornada e importes; conservar Guardar/Descartar y restricciones de construcción.
- [x] Simplificar resumen y acciones, mostrar empresa/período y conservar edición directa y un único editor de asiento; dejar boletas y exportación exclusivamente en sus módulos conforme a la continuación.

## Task 3: Generación desde datos guardados y explorador

**Files:** src/components/views/ExportarPlameView.tsx; nuevo src/components/planillas/ExploradorArchivos.tsx; src/components/planillas/archivosPlame.ts y su prueba; src/App.tsx; server/services/planillaService.ts y pruebas existentes.

**Interfaces:** obtenerPlanillaPorMes/obtenerPlanilla conservan identidad y versión; generar ejecuta validar y exportar con el mismo id. normalizarArchivosExportacion(respuesta) conserva contenido y nombre real. ExploradorArchivos recibe el catálogo y callbacks de descarga, sin fabricar archivos.

- [x] Escribir regresión: exportar planilla guardada conserva revisión/importes y rechaza filas pendientes; .toc contiene campos de estructura 26, no SCTR.
- [x] Ver RED; corregir validación/generación y exportación de conceptos/jornadas separados; verificar GREEN.
- [x] Retirar el cálculo automático del exportador. Restablecer estado al cambiar contexto y rechazar respuestas tardías.
- [x] Implementar lista izquierda y visor derecho con selección, conteos reales, descargas individuales y ZIP; adaptar a ancho estrecho y teclado.
- [x] Probar que texto individual y miembro del ZIP coinciden byte por byte; no generar once archivos solo por imitar la captura.

## Task 4: Acabado, verificación y entrega

**Files:** src/components/views/RegistroComprasView.tsx; docs/engineering/CONFIGURACION_EMPRESA_PLANILLAS.md; informe de entrega; package.json/package-lock.json al generar la nueva distribución.

- [x] Separar Moneda y Tipo de cambio, con ancho mínimo correcto y min-width:0 en el campo flexible.
- [x] Ejecutar tipos y pruebas pertinentes; compilar y observar tabla/exportador/moneda en anchos amplio y estrecho con datos de prueba identificados.
- [x] Ejecutar npm run verify en PostgreSQL real aislado, sin empaquetado simultáneo. Conservar casos y umbrales existentes.
- [x] Corregir hallazgos de una revisión independiente final antes de empaquetar.
- [x] Generar el EXE actualizado, escanear app.asar y comprobar arranque y SHA-256. Retirar la distribución anterior solo tras validar la nueva, según autorización vigente del usuario.
- [x] Revisar nombres/textos, archivos ocultos y README; actualizar informe con evidencias reales; commit y push a origin/main.

## Cierre

Las cuatro tareas están completas. La continuación de acciones laborales y la distribución 2.0.3 se respaldan con las pruebas y decisiones de [la entrega](../../informes/ENTREGA_WINDOWS_2_0_3.md). El código de la continuación está en 53e03a0; los informes se guardan en un commit de cierre separado.
