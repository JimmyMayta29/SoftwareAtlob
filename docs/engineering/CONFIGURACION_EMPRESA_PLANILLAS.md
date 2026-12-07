# Configuración de empresa y planillas

Actualización: 7 de diciembre de 2026.

## Configuración SUNAT

El alta de empresa termina con un segundo paso opcional para configurar SOL y la API SIRE. Las empresas existentes usan **Mis empresas → Configurar SUNAT**. La pantalla de conexión reutiliza el mismo formulario y almacenamiento cifrado (`sunat_conexiones`). El endpoint anterior de credenciales también escribe allí; no se trasladan automáticamente secretos de registros antiguos.

- Guardar no inicia sesión en SUNAT ni descarga o contabiliza documentos.
- Para una prueba real, seleccionar **Real** e ingresar las claves directamente en el programa. El RUC se toma de la empresa seleccionada y se valida en el servidor.
- La conexión real pertenece a la empresa y se reutiliza en cualquier año/mes seleccionado; no se limita al período de la primera prueba.
- El identificador y secreto de API se cambian juntos. Dejarlos vacíos conserva la pareja anterior.
- Las credenciales se excluyen de respaldos y respuestas. Estado y validación releen PostgreSQL después de reiniciar.
- **Registro de Compras / Registro de Ventas → Importación asistida → Sincronizar desde SUNAT** conserva la carga manual y el procesamiento compartido. La descarga deja la propuesta en revisión en pantalla; contabilizar exige la confirmación posterior existente. La revisión SIRE en pantalla no es un lote pendiente persistente y se pierde al salir sin conservar el archivo.

La prueba con la empresa seleccionada y credenciales reales requiere acceso autorizado a la ventana del portable. No se introducen claves reales mediante scripts o chat.

## Trabajadores y planilla mensual

La ficha admite regímenes general, MYPE y construcción civil. Alta y edición guardan datos personales, contrato, régimen previsional, centro de costo y banco en PostgreSQL. Las nuevas cuentas bancarias se guardan cifradas. Se conservan búsqueda y filtros de trabajadores activos/cesados.

En construcción civil, el sueldo es **jornal diario**, con categoría operario/oficial/peón. Se registran hijos con escolaridad acreditada y tasas SCTR de la póliza. El convenio incorporado tiene vigencia exclusiva de enero a diciembre de 2026: calcular otro año requiere actualizar su normativa.

En la planilla mensual:

1. Capturar jornada, horas extras, faltas, bonos y adelantos. En construcción civil indicar días efectivos, descansos y feriados. El descanso proporcional puede calcularse automáticamente; se puede informar el valor real de la jornada.
2. Elegir expresamente si se pagan CTS, asignación sustitutoria de utilidades, vacaciones truncas y gratificación proporcional de construcción en ese período. Verificar pagos acumulados para no duplicarlos. La liquidación del régimen general no se aplica al jornal de construcción.
3. Calcular, revisar la grilla y abrir **Detalle por conceptos y revisión**. Allí se filtran ingresos, descuentos y aportes, se buscan trabajadores y se marca cada fila revisada. Las marcas y novedades se guardan y se recuperan después de recargar. La planilla conserva la ficha laboral utilizada en su cálculo, aunque luego cambie la afiliación previsional del trabajador.
4. Los ajustes quedan identificados. Cambiar importes o recalcular vuelve a dejar la fila pendiente. Para conservar bases y desglose de construcción, sus ingresos se corrigen mediante jornada y recálculo; se permite ajustar retención de quinta, adelantos y centro de costo.
5. Exportar boletas en formato estándar y preparar PLAME. Contabilizar sigue siendo una acción explícita en el editor de asiento.

Se conserva el motor existente para ONP/AFP, parámetros con vigencia y proyección de quinta. La tabla de referencia del ZIP no sustituye estos cálculos ni la persistencia/autorización del ERP.

## Correcciones verificables

| Problema | Cambio |
|---|---|
| Ediciones de contrato y AFP permanecían solo en memoria | Escritura completa de la ficha y rechazo de fallos SQL. |
| Una actualización parcial podía aplicar defaults del alta | Solo se actualizan los campos enviados explícitamente. |
| Una escritura fallida podía dejar cabecera sin detalle | Cabecera y líneas se guardan dentro de una transacción. |
| Fecha de pago inexistente en febrero | Se usa el último día calendario del mes. |
| Credenciales dejaban de validar tras reiniciar | Lectura persistente y validación del RUC de la conexión. |
| PLAME repetía jornadas y mezclaba remuneraciones con suspensiones | Una jornada por trabajador; `.snl` contiene únicamente suspensiones y días reales; fracciones de horas se expresan como minutos. |
| Emisión/consulta de CPE anunciaba aceptación sin consulta externa | Esas dos funciones responden HTTP 501 sin fabricar CDR, XML emitido ni estados tributarios. No afecta la descarga asistida SIRE. |
| Cabecera de la boleta se superponía | Distribución del encabezado revisada mediante renderizado PDF. |

La revisión cubre estos flujos y la batería integral del repositorio. No certifica una prueba manual de todas las pantallas ni conexión real con SUNAT cuando el acceso a la aplicación permanece bloqueado.

## Fuentes de construcción civil

- [RM 197-2025-TR y convenio 2026](https://busquedas.elperuano.pe/dispositivo/EX/2470181-1): vigencia y fondo de capacitación del 0.45% del jornal básico.
- [Tabla salarial 2026 de la federación firmante](https://www.ftccp.com/media/attachments/2025/12/30/tablas-salariales-2026-construccion-civil.pdf): jornales, BUC, dominical, movilidad y beneficios proporcionales. Los importes se redondean al final de cada concepto.
- [Tabla 22 SUNAT](https://orientacion.sunat.gob.pe/sites/default/files/inline-files/Tabla%20N22%20Definici%C3%B3n%20Conceptos%20Plame_181124_1.pdf): separación de conceptos, incluida BUC 0311, escolaridad 0211 y CONAFOVICER 0602.
- [Informe 031-2017-SUNAT](https://www.sunat.gob.pe/legislacion/oficios/2017/informe-oficios/i031-2017.pdf): sustento de escolaridad y exclusión de su base previsional.
- [Informe 163-2019-SUNAT](https://www.sunat.gob.pe/legislacion/oficios/2019/informe-oficios/i163-2019-7T0000.pdf): movilidad de construcción afecta a quinta categoría.

El 15% de indemnización de construcción se desglosa en CTS 12% y asignación sustitutoria de utilidades 3%; esta última forma parte de la renta de quinta. Fuentes: [cartilla de la federación](https://www.ftccp.com/images/Cartilla%20de%20Derechos%20Laborales/2024-2025DLCC-web.pdf) y [conceptos de quinta de SUNAT](https://personas.sunat.gob.pe/trabajador-dependiente/rentas-quinta-categoria).

Para AFP y régimen genérico Ley 27252 se calcula el aporte complementario de 1% a cargo del trabajador y 1% del empleador. Se configura en la ficha, al igual que la entidad SCTR; se distingue EsSalud/EPS y ONP/compañía de seguros al generar conceptos. [Fuente SBS](https://www.sbs.gob.pe/sistema-privado-de-pensiones/temas-de-interes-del-spp/prestaciones/jubilacion-anticipada-para-trabajadores-de-riesgo-en-el-sistema-privado-de-pensiones).

## Archivos principales

- Configuración: `src/components/sire/ConfiguracionSunatEmpresa.tsx`, modal de alta, cartera de empresas, pantalla de conexión, `empresaController`, `empresaRepository` y `sireService`.
- Planillas: `TrabajadoresView`, `PlanillaPlameView`, `DetallePlanillaMensual`, API/controlador de tesorería y planillas, `planillaService` y `construccionCivil`.
- Persistencia: `server/db/schema_planilla_revision.sql`, lista de migraciones y catálogo de calculadoras sin almacenamiento propio. Se amplían tablas existentes, sin tablas nuevas ni dependencias de datos entre empresas.
- Boletas: motor existente `formatoEstandarEngine`.
- CPE: `operacionesRoutes`, consulta y emisión de comprobantes.
- Pruebas: calculadora de construcción, HTTP de acceso, exportaciones y casos PostgreSQL de ficha, planilla y credenciales.

## Verificaciones realizadas

- `npm run verify`: aprobado completo; 46 suites y 4.763 aserciones, más la batería PostgreSQL real.
- Visibilidad multiusuario: 193,33 ms, con el límite de 5.000 ms intacto. Latencia p95: 1.839,07 ms frente al máximo de 2.500 ms.
- Regresión SIRE: 12 pruebas aprobadas. Puente Go: `go test ./...` aprobado. El puente y el procesamiento de importación asistida no se modifican en esta actualización.
- Boleta de construcción generada y revisada visualmente en A4, una página.
- Nombres revisados en archivos, documentación y archivos ocultos; dos versiones disponibles de README revisadas. Sin referencias de marcas ajenas en el producto.
- La prueba real de SUNAT y la inspección manual de las pantallas quedan a cargo del usuario, que eligió hacerlas manualmente. El control de Windows rechazó el acceso automatizado.

## Ejecutables actualizados

Generados localmente el 7 de diciembre de 2026:

- `release/ATLOB-ERP-2.0.0-Portable-x64.exe` (118.765.960 bytes).
- `release/ATLOB-ERP-2.0.0-Setup-x64.exe` (130.109.311 bytes).
- SHA-256 del portable: `830F61557E65FAE195C737FECA9497F714279D8E6FA4B6ED7EDDA79717238CD3`.

`npm run dist:win` y `npm run desktop:verify` terminaron correctamente. El paquete contiene el servidor y la migración nuevos; se revisaron 65 archivos, 48 de texto, sin hallazgos de secretos. El puente nativo empaquetado respondió al ensayo de entrada inválida sin consultar SUNAT.

Para la prueba manual, cerrar la versión anterior, abrir este portable, configurar **Real** en la empresa existente y elegir inicialmente **2026-11** en la importación asistida. Esa misma configuración sirve para los demás períodos que se seleccionen. La generación de estos ejecutables no modifica los datos de la empresa real.
