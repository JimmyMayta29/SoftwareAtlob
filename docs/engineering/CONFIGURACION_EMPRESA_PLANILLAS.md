# Configuración de empresa y planillas

Actualización: 12 de diciembre de 2026.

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

1. Usar **Preparar planilla** para capturar jornada, horas extras, faltas, bonos y adelantos. Para el régimen general/MYPE se separan comisiones, feriado trabajado, vacaciones y subsidios. Los días de vacaciones/subsidios requieren su importe real: el sistema no lo presume desde un historial inexistente. En construcción civil indicar días efectivos, descansos y feriados; se conserva su motor específico.
2. Elegir expresamente si se pagan CTS, asignación sustitutoria de utilidades, vacaciones truncas y gratificación proporcional de construcción en ese período. Verificar pagos acumulados para no duplicarlos. La liquidación del régimen general no se aplica al jornal de construcción.
3. Calcular y revisar la tabla mensual única: identificación, jornada, ingresos, descuentos, neto y aportes mantienen columnas fijas. La identificación y cabeceras permanecen visibles al desplazarse. La búsqueda filtra trabajadores; los totales corresponden al período completo. Marcar cada fila revisada. Los históricos sin desglose muestran «—» en conceptos no separados y conservan sus importes. La ficha laboral, novedades y revisión se recuperan desde PostgreSQL.
4. Usar **Editar planilla** para ajustar días laborados y básico en las casillas habilitadas; terminar con **Guardar cambios** o **Cancelar**. Los días deben ser enteros de 0 a 30 y respetar faltas, vacaciones y subsidios existentes. Cambiarlos actualiza sus horas; los importes y tributos requieren ajuste o recálculo explícito. Dentro de edición, **Datos para cálculo** permite cambiar las novedades y recalcular cuando no hay ajustes pendientes. Cada cambio deja la fila pendiente de revisión. Para conservar bases y desglose de construcción, sus ingresos se corrigen mediante jornada y recálculo; se permite ajustar retención de quinta, adelantos y centro de costo.
5. **Asiento contable** abre el único editor de contabilización; una planilla contabilizada permite **Ver asiento** o **Reabrir planilla** con motivo. Marcar revisión sobre una planilla ya contabilizada modifica únicamente ese metadato; conserva asiento, identificadores e importes. Las boletas se consultan y descargan exclusivamente en **Boletas de pago**; allí **Actualizar** relee la planilla guardada, sin calcularla. La validación y descarga mensual se realizan exclusivamente en **Exportar PLAME**, con la empresa y el período seleccionados en ese módulo.

Se conserva el motor existente para ONP/AFP, parámetros con vigencia y proyección de quinta. La tabla de referencia del ZIP no sustituye estos cálculos ni la persistencia/autorización del ERP.

Las revisiones, ajustes y cálculos comprueban la versión de la planilla. Si otra sesión la modificó, se debe recargar antes de guardar o revisar. No se reemplazan los importes de una planilla que fue contabilizada durante la operación. La contabilización y reapertura mantienen asiento, cabecera y auditoría en una transacción. Al cambiar empresa/período se descartan las respuestas anteriores y se vacía el editor de asiento; no se puede confirmar mientras carga la propuesta.

Un ajuste parcial de quinta conserva las horas y el desglose de faltas/tardanzas que no se modificaron. Los netos negativos y los totales de horas extras contradictorios se rechazan antes de guardar. La quinta acumulada excluye subsidios anteriores y vuelve a leer el historial persistente del año después de reiniciar. Las boletas HTML/PDF comparten el mapeo de conceptos y motivos de jornada.

## Exportación mensual

**Validar y generar** relee la planilla guardada, exige revisión completa y comprueba su versión. Exportar no recalcula ni modifica los importes. Si la planilla cambió, se debe volver a cargarla. Las respuestas tardías de otra empresa/período se descartan y las descargas anteriores dejan de mostrarse al cambiar de contexto.

El explorador presenta los archivos reales a la izquierda y su contenido a la derecha; en ancho estrecho apila ambos paneles. El total es dinámico. Las descargas individuales conservan los mismos bytes Latin-1 y saltos CRLF que su miembro en el ZIP.

- `.jor` (E14): horas/minutos ordinarios y de sobretiempo guardados.
- `.snl` (E15): días de licencia sin goce, faltas, vacaciones y subsidios efectivamente informados.
- `.rem` (E18): conceptos separados de Tabla 22, incluidos comisiones, vacaciones, subsidios, adelantos y descuentos. Faltas/tardanzas ya reducen ingresos en la tabla; no se vuelven a deducir del neto. Un histórico con faltas y tardanzas mezcladas requiere recálculo para separar 0704/0705.
- `.toc` (E26): otras condiciones; usa los valores predeterminados sin Asegura tu Pensión, +Vida ni FDSA, y domiciliado. No contiene indicadores SCTR. Trabajadores con condiciones diferentes requieren su tratamiento específico antes de declarar.
- `.4ta` (E20): solo cuando hay recibos con pago confirmado (`PAGADO`) y fecha de pago en el período. Una fecha prevista al registrar no acredita un pago. Once campos, fechas `dd/mm/yyyy`, indicador de retención y conversión de USD a PEN con el tipo de cambio guardado.

Los otros ingresos no gravados agregados carecen de clasificación tributaria: mientras no estén desglosados en conceptos soportados bloquean la exportación, en vez de declararlos automáticamente como movilidad. No se generan archivos `.tas`, `.or5` o `.ps4` sin su implementación/datos; el paquete T-Registro permanece en su módulo. La generación local no equivale a presentación ni certificación en el PDT.

Fuentes: [anexo de importación de SUNAT](https://orientacion.sunat.gob.pe/sites/default/files/inline-files/Anexo3_estructuras_Archivos_Importaci%C3%B3n%20JUL23_0_0.xls), [anexo E20 de R.S. 028-2018](https://www.sunat.gob.pe/legislacion/superin/2018/anexos-028-2018.zip) y [estructura E26](https://www.sunat.gob.pe/legislacion/superin/2017/anexo-223-2017.pdf).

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

## Verificaciones históricas de la entrega 2.0.0

- `npm run verify`: aprobado completo; 46 suites y 4.763 aserciones, más la batería PostgreSQL real.
- Visibilidad multiusuario: 193,33 ms, con el límite de 5.000 ms intacto. Latencia p95: 1.839,07 ms frente al máximo de 2.500 ms.
- Regresión SIRE: 12 pruebas aprobadas. Puente Go: `go test ./...` aprobado. El puente y el procesamiento de importación asistida no se modifican en esta actualización.
- Boleta de construcción generada y revisada visualmente en A4, una página.
- Nombres revisados en archivos, documentación y archivos ocultos; dos versiones disponibles de README revisadas. Sin referencias de marcas ajenas en el producto.
- La prueba real de SUNAT y la inspección manual de las pantallas quedan a cargo del usuario, que eligió hacerlas manualmente. El control de Windows rechazó el acceso automatizado.

## Distribuciones

La entrega vigente se documenta en [Entrega Windows 2.0.3](../informes/ENTREGA_WINDOWS_2_0_3.md), con el ejecutable, su huella y las pruebas de esta actualización. Los datos siguientes corresponden a la entrega histórica 2.0.0; sus distribuibles anteriores se retiraron al validar sus reemplazos.

Generados localmente el 7 de diciembre de 2026:

- `release/ATLOB-ERP-2.0.0-Portable-x64.exe` (118.765.960 bytes).
- `release/ATLOB-ERP-2.0.0-Setup-x64.exe` (130.109.311 bytes).
- SHA-256 del portable: `830F61557E65FAE195C737FECA9497F714279D8E6FA4B6ED7EDDA79717238CD3`.

`npm run dist:win` y `npm run desktop:verify` terminaron correctamente. El paquete contiene el servidor y la migración nuevos; se revisaron 65 archivos, 48 de texto, sin hallazgos de secretos. El puente nativo empaquetado respondió al ensayo de entrada inválida sin consultar SUNAT.

Para la prueba manual, cerrar la versión anterior y abrir el portable vigente; conservar la configuración de la empresa y elegir el período que corresponda. La generación del ejecutable no modifica los datos de la empresa real.
