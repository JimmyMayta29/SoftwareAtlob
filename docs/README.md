# Índice Maestro de Documentación — ATLOB ERP

Este índice centraliza la documentación viva, las guías de operación, los informes técnicos, las matrices de validación, los lineamientos de ingeniería y el archivo histórico del repositorio **ATLOB ERP**.

> **Nota sobre evidencia normativa:** Las copias textuales de dispositivos legales consultados para [`NORMAS_VERIFICADAS.md`](NORMAS_VERIFICADAS.md) residen en `docs/evidencia/normas/` (14 archivos: 12 respaldos verificados y 2 descargados con error de origen documentado en [`NORMAS_VERIFICADAS.md`](NORMAS_VERIFICADAS.md)).

---

## 1. Documentación Activa del Sistema

| Documento | Propósito | Vigencia |
| :--- | :--- | :--- |
| [`AGENTS.md`](../AGENTS.md) | Reglas operativas del proyecto, arquitectura B elegida, orden de fases, política de marca neutral y respaldo. | Vigente |
| [`informes/SISTEMA_ATLOB_ERP.md`](informes/SISTEMA_ATLOB_ERP.md) | Informe integral del sistema: arquitectura, métricas reales, módulos, matriz de persistencia, normativa y brechas abiertas. | Vigente |
| [`MATRIZ_COMPLETITUD_ASIENTOS.md`](MATRIZ_COMPLETITUD_ASIENTOS.md) | Matriz de escenarios contables, estados (`PROBADO` / `PARCIAL` / `NO IMPLEMENTADO`) y anclas validadas por la Suite 36. | Vigente |
| [`NORMAS_VERIFICADAS.md`](NORMAS_VERIFICADAS.md) | Registro literal de normas tributarias y laborales contrastadas contra fuentes oficiales y respaldos en `docs/evidencia/normas/`. | Vigente |
| [`CATALOGO_CUENTAS_ASIENTOS.md`](CATALOGO_CUENTAS_ASIENTOS.md) | Catálogo técnico de cuentas PCGE 2026 aplicadas a subdiarios y asientos automáticos. | Vigente |
| [`CATALOGO_CUENTAS_PARA_CONTADOR.md`](CATALOGO_CUENTAS_PARA_CONTADOR.md) | Guía funcional de cuentas y criterios contables orientada a revisión de contador. | Vigente |
| [`MATRIZ_TRAZABILIDAD.csv`](MATRIZ_TRAZABILIDAD.csv) | Trazabilidad tabular entre requisitos, módulos, pruebas y referencias documentales. | Vigente |
| [`INICIO_ESCRITORIO.md`](INICIO_ESCRITORIO.md) | Guía de ejecución en Windows: instalador Electron Setup/Portable x64 y lanzador desde código fuente (`Iniciar-Escritorio.bat`). | Vigente |
| [`BACKUP_BASE_DATOS.md`](BACKUP_BASE_DATOS.md) | Manual operativo y alcance técnico del respaldo físico (`pg_dump`/WAL) y del respaldo lógico por empresa de la aplicación. | Vigente |
| [`.env.example`](../.env.example) | Plantilla de variables de entorno alineada con `server/config/env.ts` (secretos vacíos para completar por entorno). | Vigente |

---

## 2. Operaciones y Despliegue (`docs/operaciones/`)

| Documento | Propósito |
| :--- | :--- |
| [`operaciones/GUIA_DESPLIEGUE_LAN_COSTO_CERO.md`](operaciones/GUIA_DESPLIEGUE_LAN_COSTO_CERO.md) | Guía de despliegue interno en red local (LAN) sin costos de nube. |
| [`operaciones/GUIA_INSTALACION_PC_SERVIDOR.md`](operaciones/GUIA_INSTALACION_PC_SERVIDOR.md) | Instalación y configuración del equipo servidor principal con PostgreSQL. |
| [`operaciones/GUIA_INSTALACION_ATLOB_DESKTOP.md`](operaciones/GUIA_INSTALACION_ATLOB_DESKTOP.md) | Instalación del cliente de escritorio ATLOB ERP en Windows. |
| [`operaciones/GUIA_CONFIGURACION_CLIENTES_DESKTOP.md`](operaciones/GUIA_CONFIGURACION_CLIENTES_DESKTOP.md) | Conexión de equipos clientes Desktop hacia el servidor LAN. |
| [`operaciones/GUIA_ACCESO_USUARIOS_LAN.md`](operaciones/GUIA_ACCESO_USUARIOS_LAN.md) | Alta y acceso de usuarios del estudio contable en red local. |
| [`operaciones/PROCEDIMIENTO_ACTUALIZACION_RESPALDO.md`](operaciones/PROCEDIMIENTO_ACTUALIZACION_RESPALDO.md) | Procedimiento seguro de actualización de versiones y respaldo previo. |
| [`operaciones/PLAN_DESPLIEGUE_INTERNO_USD0.md`](operaciones/PLAN_DESPLIEGUE_INTERNO_USD0.md) | Plan de puesta en marcha interna para estudio contable. |

---

## 3. Ingeniería y Arquitectura (`docs/engineering/`)

| Documento | Propósito |
| :--- | :--- |
| [`engineering/INDEX.md`](engineering/INDEX.md) | Índice y orden de lectura obligatorio de los documentos de arquitectura e ingeniería. |
| [`engineering/PLAN_IMPLEMENTACION.md`](engineering/PLAN_IMPLEMENTACION.md) | Plan maestro por fases (`A → B → B2 → C → D → E`) y criterios de aceptación en PostgreSQL real. |
| [`engineering/SEGURIDAD.md`](engineering/SEGURIDAD.md) | Controles de autenticación, secretos, cifrado, aislamiento por empresa (RLS y FKs compuestas) y brechas abiertas. |
| [`engineering/ESCRITORIO_WINDOWS.md`](engineering/ESCRITORIO_WINDOWS.md) | Especificación técnica del empaquetado Electron en Windows, DPAPI, puertos, `asarUnpack` y firma de compilación. |
| [`engineering/CARGA_PCGE_STAGING.md`](engineering/CARGA_PCGE_STAGING.md) | Procedimiento de carga del Plan Contable General Empresarial (PCGE) en entornos de staging/pruebas. |
| [`engineering/LICENCIAS.md`](engineering/LICENCIAS.md) | Modelo y control de licenciamiento del estudio contable en la plataforma. |
| [`engineering/MARCA.md`](engineering/MARCA.md) | Lineamientos de identidad ATLOB ERP y hashes SHA-256 verificables de los activos gráficos e instalador. |
| [`engineering/REDONDEO_USD.md`](engineering/REDONDEO_USD.md) | Criterios de redondeo y precisión numérica en operaciones expresadas en dólares (USD). |

---

## 4. Informes, Certificaciones y Registros (`docs/informes/`)

| Documento | Propósito |
| :--- | :--- |
| [`informes/SISTEMA_ATLOB_ERP.md`](informes/SISTEMA_ATLOB_ERP.md) | Documento integral de arquitectura y módulos del sistema. |
| [`informes/CERTIFICACION_DESPLIEGUE_PILOTO.md`](informes/CERTIFICACION_DESPLIEGUE_PILOTO.md) | Certificación técnica del despliegue piloto. |
| [`informes/INFORME_ADAPTACION_ELECTRON_MULTIUSUARIO.md`](informes/INFORME_ADAPTACION_ELECTRON_MULTIUSUARIO.md) | Informe de adaptación de Electron para operación multiusuario. |
| [`informes/INFORME_CERTIFICACION_PILOTO.md`](informes/INFORME_CERTIFICACION_PILOTO.md) | Informe de resultados de certificación piloto. |
| [`informes/INFORME_CIERRE_OPERATIVO_PILOTO.md`](informes/INFORME_CIERRE_OPERATIVO_PILOTO.md) | Informe de cierre operativo del piloto. |
| [`informes/INFORME_VERIFICACION_FINAL_ATLOB.md`](informes/INFORME_VERIFICACION_FINAL_ATLOB.md) | Informe de verificación final del sistema. |
| [`informes/PLAN_IMPLEMENTACION_CORRECCIONES.md`](informes/PLAN_IMPLEMENTACION_CORRECCIONES.md) | Plan de remediación de hallazgos técnicos. |
| [`informes/REGISTRO_CORRECCIONES_ATLOB.md`](informes/REGISTRO_CORRECCIONES_ATLOB.md) | Bitácora de correcciones aplicadas. |
| [`informes/REGISTRO_GENERACION_RELEASE.md`](informes/REGISTRO_GENERACION_RELEASE.md) | Registro histórico de generación de releases `.exe`. |
| [`informes/REGISTRO_MEJORAS_IMPLEMENTADAS.md`](informes/REGISTRO_MEJORAS_IMPLEMENTADAS.md) | Bitácora de mejoras funcionales e interfaz implementadas. |

---

## 5. Matrices de Validación y Auditoría (`docs/matrices/` y `docs/auditoria/`)

| Documento | Propósito |
| :--- | :--- |
| [`matrices/MATRIZ_VALIDACION_FUNCIONAL.md`](matrices/MATRIZ_VALIDACION_FUNCIONAL.md) | Matriz general de validación funcional por módulo. |
| [`matrices/MATRIZ_PRUEBAS_ELECTRON.md`](matrices/MATRIZ_PRUEBAS_ELECTRON.md) | Matriz de pruebas de aplicación de escritorio Electron. |
| [`matrices/MATRIZ_PRUEBAS_MULTIUSUARIO.md`](matrices/MATRIZ_PRUEBAS_MULTIUSUARIO.md) | Matriz de pruebas de concurrencia y roles multiusuario. |
| [`auditoria/`](auditoria/) | Auditorías integrales, hallazgos, comparativos y evidencias de verificación. |

---

## 6. Archivo Histórico y Cuarentena (`docs/_archivo/`)

Los documentos y artefactos en `docs/_archivo/` se conservan como referencia histórica y respaldo reversible; no forman parte de la compilación (`tsconfig.json`) ni del bundle de Vite (`vite.config.ts`).

| Elemento | Propósito |
| :--- | :--- |
| [`_archivo/README.md`](_archivo/README.md) | Índice y criterio de conservación del archivo histórico de documentación. |
| [`_archivo/_cuarentena/README.md`](_archivo/_cuarentena/README.md) | Inventario de vistas, servicios y referencias retirados del árbol activo en cuarentena reversible. |
| [`_archivo/MEMORIA_TECNICA_V2.md`](_archivo/MEMORIA_TECNICA_V2.md) | Memoria técnica histórica previa a PCGE 2026 y Desktop Electron. |
| [`_archivo/INVENTARIO_LIMPIEZA.md`](_archivo/INVENTARIO_LIMPIEZA.md) | Inventario técnico de limpieza y clasificación de archivos huérfanos. |
| [`_archivo/MOVIMIENTOS_FASE2.md`](_archivo/MOVIMIENTOS_FASE2.md) | Bitácora reversible de movimientos históricos. |
| [`_archivo/MEDICIONES_FASE3.md`](_archivo/MEDICIONES_FASE3.md) | Mediciones técnicas reproducibles de cierre histórico. |

## Organización de carpetas

Véanse el [mapa del proyecto](../README.md) y la [bitácora reversible del 11 de diciembre de 2026](_archivo/organizacion-2026-12-11/README.md).

La [guía de consultas externas](engineering/CONSULTAS_EXTERNAS.md) describe la configuración y el uso de RUC y tipo de cambio.

El [informe de organización e integración](informes/ORGANIZACION_Y_CONSULTAS.md) registra los resultados y límites de la entrega.
