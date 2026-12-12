# Organización y consultas externas — Plan de implementación

> For agentic workers: use executing-plans to implement this plan task by task. La ejecución directa ya está autorizada por el usuario.

**Goal:** Ordenar materiales históricos e integrar RUC y consulta de TC sin interrumpir la operación.
**Architecture:** Adaptadores del servidor, credenciales locales, selectores compartidos, persistencia existente por empresa y archivo reversible de documentación.
**Tech Stack:** TypeScript, React, Express, PostgreSQL, fetch y npm existentes; sin nuevas dependencias.
**Spec:** ../specs/2026-12-11-organizacion-consultas-design.md (aprobado el 11 de diciembre de 2026).

## Global Constraints

- Conservar datos, respaldos, ejecutables y el cambio previo D Iniciar-Escritorio.bat.
- No registrar ni versionar secretos; hosts fijos y tokens separados para RUC y TC.
- No crear tablas ni archivos de negocio; respetar AGENTS.md y la arquitectura B.
- No producir nombres, direcciones, estados ni tasas ficticios en consultas reales.
- Commit neutral y push a origin/main al terminar; sin certificar fases generales del plan.

## Review Focus

- Respuestas tardías tras cambiar RUC, empresa o cerrar ventana: ignorar el resultado.
- Estados ausentes del proveedor: conservar DESCONOCIDO en la ficha y el anexo.
- Consulta informativa: no escribir; guardado de anexo: exigir permisos del POST.
- Caché heredada: identificar como directorio local sin verificación actual.
- TC de otra fecha, moneda o fuente y fallos PostgreSQL: rechazar sin guardar valores ficticios.

### Task 1: Archivo reversible

**Files:** metadata.json, bun.lock, .aistudio/artifacts/brain/09abf4a1-fe0c-42dc-bd5c-4fe6a3b83d6b/implementation_plan.md y su metadata; docs/_archivo/organizacion-2026-12-11/*; README.md; docs/README.md.
**Interfaces:** bitácora con origen, destino y SHA-256 idéntico.

- [x] Terminar baseline de npm test; tipos y build ya pasan.
- [x] Mover los cuatro archivos exactos del diseño a archivo histórico con comprobación de rutas dentro del workspace.
- [x] Verificar hashes y documentar mapa de carpetas y enlaces; no eliminar otras rutas.

### Task 2: Adaptadores y contrato RUC

**Files:** crear server/services/consultaContribuyente.ts y su .test.ts; modificar sunatConsultaRucService.ts, anexoService.ts, server/routes/operacionesRoutes.ts, server/controllers/operacionesController.ts, server/routes/empresaRoutes.ts, src/api/operacionesApi.ts y .env.example.
**Interfaces:** consultarContribuyente(ruc: string): Promise<DatosContribuyente>; SunatConsultaRucService.consultarRuc mantiene firma y añade modo informativo; estado/condición incluyen DESCONOCIDO.

- [x] Escribir y ejecutar pruebas que rechacen RUC distinto, 401/429, JSON inválido, token ausente y datos incompletos.
- [x] Implementar HTTPS fijo, Bearer, timeout y errores sanitizados; retirar padrón ficticio y respuesta sintética.
- [x] Separar lectura informativa y sincronización de anexo con autorización equivalente al POST; alta de empresa mediante ruta autenticada de administrador.
- [x] Probar contrato externo y errores de persistencia; copiar solo el token RUC al .env local, sin mostrarlo.

### Task 3: Interfaces de consulta

**Files:** SelectorEntidadModal.tsx, ClientesProveedoresView.tsx, ModalNuevaEmpresaBlanco.tsx, SirePropuestaComprasView.tsx, SirePropuestaVentasView.tsx; crear src/components/common/ConsultaRuc.tsx o componente equivalente.
**Interfaces:** acción de ficha informativa por RUC; selectores mantienen anexoId.

- [x] Respetar rol elegido, distinguir origen, mostrar estados desconocidos y proteger contra resultados obsoletos.
- [x] Agregar ficha informativa en propuestas y autocompletado explícito en alta de empresa sin escrituras adicionales.
- [x] Verificar tipos y el comportamiento de consulta compartido con fixtures y revisión de consumidores.

### Task 4: Tipo de cambio

**Files:** crear server/services/consultaTipoCambio.ts y su .test.ts; modificar tipoCambioService.ts, tipoCambioRoutes.ts, src/api/tipoCambioApi.ts, TipoCambioView.tsx y pruebas afectadas.
**Interfaces:** consultarTipoCambio(fecha: string, fuente: 'SUNAT'|'SBS'): Promise<TipoCambioDTO>; consulta sin persistencia y guardado explícito posterior.

- [x] Comprobar contrato público /api/v1/sunat y /api/v1/sbs con date, token independiente y rates.USD.
- [x] Probar fecha imposible, compra/venta no finitas, respuesta de otra fecha/fuente y token ausente.
- [x] Implementar consulta y acción en pantalla; preservar entrada manual y datos persistidos.
- [x] Restringir mapa de memoria a pruebas explícitas y propagar fallos PostgreSQL.

### Task 5: Verificación y respaldo

**Files:** server/tests/run_all_tests.ts, pruebas nuevas y documentación de resultado.

- [x] Registrar suites nuevas; ejecutar pruebas, tipos y build final en directorio aislado.
- [x] Ejecutar comprobaciones reales disponibles; consultar RUC público de SUNAT sin modificar empresas reales.
- [x] Revisar nombres neutrales, ocultos e historial README, secretos en bundle y diff.
- El commit de organización y el commit funcional se suben a origin/main al cerrar la entrega; el mensaje final informa la sincronización comprobada.


## Registro final

Verificación completa aprobada con PostgreSQL real y clúster administrativo descartable: 64 suites, 5.376 aserciones. La compilación final y el escaneo de 213 archivos sin credenciales expuestas también fueron aprobados. La revisión visual quedó bloqueada por el permiso de navegador rechazado y no se declara realizada.

Decisiones de ejecución: se trabajó en el checkout solicitado y en main conforme a la instrucción explícita de respaldar en origin/main. La organización mantiene las rutas de los ejecutables y datos. Las consultas informativas se separaron del guardado explícito para conservar ediciones del formulario. La falta de token TC se informa sin reutilizar el token RUC. Las pruebas de respaldo utilizaron un entorno temporal en vez de modificar la configuración operativa.
