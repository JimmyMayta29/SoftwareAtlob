# Revisión de acciones y planilla

Fecha: 12 de diciembre de 2026. Estado: entregado; EXE reemplazado y revisión nativa completada con el alcance indicado.

## Cambios de interfaz

- La barra compartida limita el conjunto de acciones a tres accesos y un menú; prioriza la acción principal, elimina duplicados por identidad/manejador y conserva roles/estados. Los filtros y metadatos tienen una fila propia.
- PDT621 muestra el paso principal según su estado y agrupa presentación, rectificatoria, exportaciones y parámetros secundarios. Bases/deuda/completo se eligen desde un selector separado.
- Empresas pasa de siete botones de gestión a una acción principal y un menú. Sin empresa seleccionada se ocultan los accesos globales de operaciones empresariales. Respaldo/restauración quedan condicionados a ADMINISTRADOR.
- Libro Diario agrupa importar/regenerar. Conciliación integra sus exportaciones en el mismo menú. Trabajadores concentra la importación y agrupa parámetros/sincronización. Balance General conserva un único acceso al reporte que antes se abría desde dos botones.
- Plan de Cuentas elimina un botón que solo anunciaba una exportación sin crear archivo. La consulta empresarial muestra carga/error y deja de completarse silenciosamente con el catálogo estático. El catálogo de referencia sin empresa se conserva.
- Los menús incorporan foco inicial, flechas/Home/End, salto de opciones deshabilitadas, Escape con devolución del foco y desplazamiento de listas largas.
- F2/F3/F4 actúan únicamente sin modificadores. Se corrigió la interferencia de F4 con Alt+F4 al cerrar Windows; los atajos simples conservan su destino.

## Verificación nativa de planilla

Se abrió el EXE actualizado con la instalación real. El usuario inició sesión manualmente. En una planilla calculada no contabilizada se observaron el tipo de documento y la distinción entre ceros y guiones. Se modificaron temporalmente días y básico, se guardó y se cerró/reabrió el módulo: la consulta conservó los cambios. Después se restituyeron las cifras iniciales, se guardó y se repitió la consulta. Jornada, básico, neto, aportes y revisión inicial se conservaron; permanece la trazabilidad normal de los ajustes. No se contabilizó ni reabrió un asiento.

La restitución de horas se observó en una jornada original de ocho horas por día. El caso específico de 155,5 horas originales distintas de días por ocho se comprueba mediante su regresión automatizada. Ctrl+R no recarga el portable sin menú nativo y no se usa como prueba de nueva lectura; la comprobación se hizo saliendo y reingresando al módulo, cuya consulta vuelve a leer el servidor.

## Cobertura de revisión de vistas

Inventario: 75 archivos de vistas. Inicialmente 48 usaban la barra compartida; ahora son 49, al incorporar Empresas. Los otros 26 son cabeceras propias, envoltorios o componentes de apoyo. La tabla registra revisión de código y su tratamiento de acciones; no equivale a una prueba manual completa de cada operación financiera.

| Archivo | Tratamiento de acciones |
|---|---|
| ActivosFijosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| AdministrarSubdiariosView.tsx | Dos acciones de cabecera; editar/eliminar pertenecen a la fila y guardar/cancelar al diálogo. |
| AnalisisCuentasView.tsx | Reporte y filtros separados; revisión y guardado están en el diálogo de cada marca. |
| BalanceGeneralView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| BancosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| BibliotecaPlantillasView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| BoletasPagoView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| CajaBancosView.tsx | Selección de cuenta y formulario con registrar/limpiar; sin franja repetida de exportaciones. |
| CajaChicaGestionView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| CarteraTesoreriaView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| CentroReportesView.tsx | Generar/actualizar y alcance del reporte; operaciones sobre documentos quedan en sus filas. |
| CentrosCostoView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| CierreAnualView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| CierreMensualView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| ClientesProveedoresView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| ConciliacionBancariaV2View.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| ConciliacionBancariaView.tsx | Envoltorio de conciliación: hereda la barra y el menú unificado de la vista vigente. |
| ConsolidarMesView.tsx | Pasos calcular/contabilizar y extorno contextual; se conservan las validaciones de cada paso. |
| ConsultaComprobantesView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| ControlCalidadEstudioView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| CronogramaVencimientosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| CuentasPorCobrarView.tsx | Envoltorio de cartera: usa la barra compartida de tesorería. |
| CuentasPorPagarView.tsx | Envoltorio de cartera: usa la barra compartida de tesorería. |
| DaotView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| DashboardView.tsx | Accesos de navegación y detalle; no se tratan como acciones de una tabla operativa. |
| DeclaracionRentaAnualView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| DepreciacionActivosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| DetraccionesRetencionesView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| DiferenciaCambioView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| EmitirComprobanteView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| EstadoResultadosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| ExportarPlameView.tsx | Generar, ZIP y volver a planilla; actualizar separado con el contexto del período. |
| FlujoCajaProyectadoView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| FlujoEfectivoView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| GratificacionesCtsView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| GuiaRapidaAtajosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| HojaTrabajo10ColumnasView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| HonorariosView.tsx | Pestañas y sincronización propias; registrar/limpiar y acciones por recibo se mantienen en su contexto. |
| InventarioKardexView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| LectorXmlCdrView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| LibroCajaBancosReporteView.tsx | Tres acciones de reporte; formato, alcance y cuenta tienen selectores propios. |
| LibroDiarioView.tsx | Reporte y PLE directos; importar/regenerar agrupados en un menú. |
| LibroInventariosBoton.tsx | Componente de una sola descarga, con carga y deshabilitado propios. |
| LibroMayorView.tsx | Reporte/actualizar; mes/acumulado son navegación; reintentar aparece con error. |
| LibrosElectronicosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| LiquidacionTributariaView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| LoginView.tsx | Formulario de acceso y controles de conexión; autenticación manual. |
| MapaAuditoriaSistemaView.tsx | Diagnóstico/exportar/imprimir; pestañas, detalle y acciones por registro se mantienen separados. |
| MisEmpresasNivel1View.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| NotasCreditoDebitoView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| ParametrosTributariosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| PeriodosView.tsx | Actualizar y acciones condicionadas por estado de cada período; confirmar/cancelar en su diálogo. |
| PlanCuentasView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| PlanillaPlameView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| ProrrataIgvView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| RegistroComprasView.tsx | Limpiar, borrador y registrar en el formulario; líneas de desglose tienen sus propios controles. |
| RegistroVentasView.tsx | Limpiar, borrador y registrar en el formulario; sin repetición de exportación en cabecera. |
| ReglasContabilizacionView.tsx | Selección de regla y una ejecución de simulación. |
| SimuladorFiscalizacionView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| SireAjustesReemplazoView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| SireComplementosTcView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| SireConciliadorView.tsx | Dos acciones de cabecera; conciliación, reglas y cierre se distribuyen por pestaña/selección. |
| SireNoDomiciliadosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| SirePropuestaComprasView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| SirePropuestaVentasView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| SubdiariosView.tsx | Selector de subdiario y formulario; acciones vacías/activas son estados alternativos. |
| SunatSyncView.tsx | Tres pestañas y acciones de conexión/descarga específicas de su sección. |
| TRegistroView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| TipoCambioView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| TiposComprobanteView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| TrabajadoresView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| UnidadesMedidaView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| UsuariosPermisosView.tsx | Alta de colaborador y acciones contextuales por usuario; controles de seguridad se conservan. |
| ValidarLibrosElectronicosView.tsx | Barra compartida: máximo tres accesos y menú; contexto separado. |
| VouchersView.tsx | Captura/listado y acciones condicionadas por asiento; no se mezclan con el menú de otros módulos. |

## Evidencias de entrega

- Fuente de interfaz: `eef9ba8`, respaldada en `origin/main`. `npm run lint` y `npm test` sobre el árbol final: código 0, 81/81 suites, 5.756 aserciones en 177,87 s. Incluye regresiones de organización, estados/permisos, catálogo empresarial sin datos ficticios y atajos con modificadores.
- `npm run verify` con PostgreSQL 18 real aislado: aprobado. 81/81 suites, 5.725 aserciones en 293,37 s y batería PostgreSQL/B2 completa. Piloto multiusuario p95 de 2.474,80 ms frente al límite inalterado de 2.500 ms. B2 restauró 1.717 registros desde 33.728.102 bytes y comprobó adjunto, aislamiento, rechazo de alteraciones y persistencia tras reinicio. Clúster detenido y eliminado. Los últimos ajustes de foco/contexto/atajos se comprobaron después con toda la batería unitaria; no cambió el código de servidor ni persistencia entre ambas verificaciones.
- El primer intento integral aprobó 81 suites/5.725 aserciones y las comprobaciones funcionales hasta el piloto, pero falló p95: 5.687,94 ms. Se conservan `verify-rendimiento-red.log` y su resultado. La repetición mantuvo código de servidor y umbral; no se atribuye una causa al pico sin prueba.
- Evidencias locales en `build/revision-interfaz-modulos`: `tipos-finales.log`, `pruebas-finales.log`, `pruebas-finales-resultado.json`, `verify-aislado.log` y `verify-aislado-resultado.json`.

- `npm run dist:portable`: código 0, interfaz compilada en 7,78 s. Escaneo explícito del ASAR: 74 archivos, 56 textos y cero hallazgos. Arranque real con perfil y PostgreSQL descartables: conexión activa, HTTP200 en salud/configuración, puente de escritorio y renderizado inicial; cierre código 0 sin automatizar autenticación. El clúster/perfil de prueba se retiró al terminar.
- Se sobrescribió `release/ATLOB-ERP-2.0.3-Portable-x64.exe`: 420.507.616 bytes, SHA-256 `ECF8E21C93311A886FD318170CB619925880E40936996C83F52CAA600600C6BE`. Su copia generada y el archivo `.sha256` coinciden. Solo permanece este EXE en `release`.
- Se abrió esa copia final y el usuario volvió a autenticarse manualmente. El ASAR ejecutado coincidió con el empaquetado: `E5374A9F6363378390B240E8324D8E0876DF428C5ADA43AAD60C22044F32CC0F`. Se observaron Empresas, PDT621 y Planilla en ventana de 1.376 px; PDT621 y Planilla también a 841 px. El menú secundario quedó dentro de la ventana. Se probaron la selección de página Deuda/Completa y abrir/cerrar parámetros sin modificar cifras ni preliquidar/presentar.
- En la planilla del paquete final se conservaron las cifras restituidas y el documento visible. Se repitió 30→29→30 días y 240→232→240 horas, con Guardar/Cancelar visibles, y se canceló sin guardar cambios adicionales. Boletas y Exportar PLAME se inspeccionaron en su módulo mediante el árbol accesible; no se generaron declaraciones. Alt+F4 cerró normalmente la aplicación, confirmado por la ausencia de su ventana.
- La apertura, selección por clic y cierre del menú se comprobaron nativamente. El recorrido por flechas y la devolución del foco no se certifican con esta prueba: el controlador informó el documento como elemento enfocado y cerró el menú entre acciones. La lógica de teclado se incorporó y revisó en el componente; esta limitación no se presenta como un resultado nativo aprobado.
- Metadatos, sonda y comprobación final: `distribucion.json`, `asar-ejecutado.json`, `arranque-controlado.json`, `prueba-ejecutable-resultado.json`, `verificacion-nativa-resultado.json` y `validar-entrega.mjs`, en la carpeta de evidencias indicada. El inventario de 75 vistas es una revisión de código; la prueba nativa se limita a los recorridos descritos.
- Revisión final de nombres/textos de producto y documentación, incluidos ocultos: cero referencias ajenas. Nombres de archivos y dos versiones históricas disponibles de README revisados, sin coincidencias ni reescritura del historial. Un commit de eliminación no contiene README y se registra como tal. Las credenciales y datos operativos no se leen para este control de nombres.

Se conserva la eliminación local previa de `Iniciar-Escritorio.bat` fuera de los commits. No se crearon tablas ni almacenamiento empresarial nuevo.
