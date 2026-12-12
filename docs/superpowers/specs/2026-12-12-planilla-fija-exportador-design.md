# Planilla mensual fija y exportador de archivos

Estado: aprobado por el usuario para implementación en esta sesión. Fecha: 12 de diciembre de 2026.

## Dirección indicada por el usuario

Unificar la planilla en una estructura fija siguiendo las capturas de referencia. Después de capturar, calcular y revisar, generar los formatos de exportación. Para el exportador, adoptar la última captura: lista de archivos a la izquierda y contenido seleccionado a la derecha, adaptados a la interfaz del ERP.

La solicitud define la dirección visual. La tabla única conserva el orden de las columnas entre empresas, períodos y regímenes. La identificación queda inmovilizada y el resto se recorre horizontalmente. El panel actual de conceptos y la tabla resumida se reúnen en esa tabla.

## Composición

```text
Empresa · RUC · Período                               Estado
Planilla mensual      Jornada  Calcular  Editar/Guardar  Preparar exportación
Ingresos              Descuentos              Neto              Aportes
Buscar trabajador · Revisadas X/Y
┌ Identificación ┬ Jornada ┬ Ingresos ┬ Descuentos ┬ Neto ┬ Aportes ┬ Documentos ┐
│ N.° Rev. Datos │        Todas las columnas, en orden fijo                   │
│ Trabajador 1   │                                                           │
│ Trabajador 2   │                                                           │
├ Totales del período, alineados con sus respectivas columnas                 ┤
└ Desplazamiento horizontal dentro de la tabla                                ┘

Exportar archivos · Empresa · RUC · Período
Validar y generar                                     Descargar paquete
┌ Archivos generados (cantidad real) ┐ ┌ Nombre del archivo       Descargar ┐
│ Nombre · estructura · registros   │ │ Contenido en texto monoespaciado   │
│ Archivo seleccionado              │ │ Desplazamiento propio en 2 ejes    │
│ Descargar individual              │ │ Estado vacío si no hay registros   │
└ Lista con desplazamiento propio   ┘ └─────────────────────────────────────┘
```

Las etiquetas de grupos permiten orientarse; no cambian el conjunto de columnas. La búsqueda filtra trabajadores y muestra cuántos se ven. Los totales se identifican como totales del período completo, incluso al buscar. En pantalla estrecha, el exportador apila lista y vista previa; la planilla conserva su desplazamiento interno.

## Columnas y datos

| Grupo | Columnas fijas |
|---|---|
| Identificación | N.°, revisión, apellidos/nombres, tipo y número de documento, régimen, pensión/AFP, CUSPP, centro de costo. Los datos de identidad pueden compartir una celda para conservar densidad. |
| Jornada | Días del período, días laborados, faltas, licencia sin goce/suspensión perfecta, vacaciones, subsidios, descansos y feriados cuando corresponda; horas ordinarias, HE 25%/60%, HE 35%/100% y tardanza en minutos. Distinguir cantidades de importes. |
| Ingresos | Básico/jornal 0121, descanso/dominical 0115, asignación familiar 0201, comisiones 0103 y eventuales 0104, HE 0105/0106, feriado trabajado 0107, remuneración vacacional 0118, vacaciones truncas 0114, BUC 0311, escolaridad 0211, movilidad de construcción 0909, CTS de construcción 0904, utilidades de construcción 0910, gratificación de construcción 0406, bonificación extraordinaria 0312, bonos adicionales, otros ingresos gravados, otros no gravados y total ingresos. |
| Descuentos | ONP 0607, fondo AFP 0608, comisión AFP 0601, prima AFP 0606, quinta 0605, CONAFOVICER 0602, aporte complementario del trabajador 0611, faltas/tardanzas, adelantos/préstamos, otros descuentos y total descuentos. |
| Resultado | Neto a pagar. |
| Empleador | EsSalud 0804, SCTR salud y pensión con códigos según entidad, AFP complementario del empleador, fondo de capacitación, otros aportes y total aportes. |
| Documentos | Boleta individual y proyección de quinta. Las boletas por lote siguen disponibles. |

La lista enumera los conceptos correspondientes a los regímenes actualmente admitidos y a la referencia. Los conceptos especiales permanecen en su lugar aunque un trabajador use otro régimen. Una columna no aplicable se identifica como tal; los errores de carga no se convierten en ceros. Los históricos sin desglose conservan sus importes originales y se identifican como sin desglose, sin reclasificarlos automáticamente.

Actualmente el motor no separa comisiones, remuneración vacacional, vacaciones/subsidios mensuales y feriado trabajado del régimen general. Para habilitar esas columnas se deben ampliar las novedades y su detalle persistido, validar su tratamiento y comprobar que no duplican el básico ni otros ingresos. Una columna con nombre no acredita que el cálculo o la exportación existan. Su cálculo, actualización, lectura y exportación deben aprobar las mismas pruebas antes de considerarse terminados.

Los ajustes mantienen Guardar/Descartar. Los valores calculados y los de construcción conservan sus restricciones actuales. Guardar o recalcular deja pendiente la revisión de las filas afectadas. La revisión es distinta de la contabilización; el asiento sigue teniendo confirmación explícita. No se incorpora un estado de aprobación nuevo solo por copiar el texto de una captura.

## Exportación desde la planilla guardada

1. Preparar exportación abre el exportador con la misma empresa, período y planilla. Conserva la posibilidad de entrar desde el menú existente.
2. El exportador consulta la planilla persistida, muestra estado y revisión, y permite volver a corregirla. No ejecuta calcularPlanilla al validar o descargar.
3. Validar presenta los errores y advertencias reales. Generar solo continúa si los errores están resueltos y las filas están revisadas; el servidor exige las mismas condiciones.
4. El catálogo de archivos se construye desde la respuesta real. Cada entrada muestra nombre, extensión, estructura, registros y descarga individual. Al seleccionar una entrada, se actualiza la vista previa y su descarga.
5. Cambiar empresa, período o planilla invalida selección, validación, contenido y descarga del contexto anterior. Una respuesta tardía no repuebla otro contexto.
6. El ZIP y cada archivo individual deben contener exactamente los mismos bytes. No se recorta, reformatea ni añade una línea al texto presentado para descargar.

Se mantienen las estructuras ya soportadas .jor, .snl, .rem, .4ta y .toc. La interfaz admite el catálogo devuelto sin fijar su cantidad en once ni generar archivos ficticios para imitar la captura. Las estructuras adicionales se incluyen cuando sus datos y generador estén implementados y validados. T-Registro mantiene sus archivos .ide/.tra/.per/.est y su paquete propio; si se muestran en el mismo explorador, se distinguen del paquete mensual PLAME.

La revisión debe contrastar también los rótulos y campos actuales de .toc con su estructura oficial: no presentar indicadores de SCTR como campos de la estructura 26. No anunciar compatibilidad de una estructura sin probar su contenido. La generación no declara ni paga obligaciones ante SUNAT.

## Moneda y tipo de cambio

Corregir el recorte de la primera captura en el formulario de compras: etiqueta Moneda, selector con ancho suficiente y etiqueta Tipo de cambio para un campo numérico independiente. Adaptar ambos a la retícula sin que el input empuje o corte el selector. Conservar la lógica existente de moneda y cotizaciones.

## Persistencia y arquitectura

Reutilizar React, componentes y motor laboral actuales. No introducir dependencias por el cambio visual. Los nuevos datos mensuales pertenecen al detalle de planilla de la empresa autorizada; deben quedar persistidos, cubiertos por el registro declarativo y sus pruebas en el mismo cambio. Las ampliaciones de JSON existente deben acompañarse de pruebas de respaldo/lectura, sin crear una segunda lista de datos por empresa.

Los errores PostgreSQL se informan. Los datos de otra empresa y los arrays de demostración no completan una planilla real. Las credenciales permanecen fuera del producto, exportaciones, auditoría y respaldos conforme a las reglas existentes.

## Comprobaciones de aceptación

- Una sola tabla, columnas fijas, identificación/cabecera inmovilizadas y totales alineados con importes correctos. Verificar general, MYPE y construcción, incluidos importes cero y trabajadores con nombre largo.
- Edición, guardado, revisión y recálculo conservan sus reglas; rechazar ingresos duplicados, netos inválidos y ajustes incompatibles con el régimen. Probar por separado cada concepto que se añada.
- Volver a abrir la planilla conserva novedades, desglose y revisión sobre PostgreSQL real. Una empresa no accede a datos ni archivos ajenos.
- Exportar no llama a calcular y conserva la revisión/importes previamente guardados. Validaciones fallidas bloquean la generación en cliente y servidor.
- Cada archivo tiene nombre, cantidad de líneas y bytes coherentes con su ZIP; probar archivo vacío, caracteres especiales, CRLF y respuesta tardía al cambiar contexto.
- Revisar visualmente planilla y exportador en ancho amplio y estrecho, teclado, foco, desplazamiento, estados de carga/error/vacío y selector de moneda sin recorte.
- Ejecutar las pruebas pertinentes y npm run verify con PostgreSQL real. Registrar resultados sin certificar por ello fases generales del plan.
- Revisar nombres, textos, documentación y README disponibles; commit y push a origin/main, preservando la eliminación local previa de Iniciar-Escritorio.bat.

## Fuentes consultadas

Capturas adjuntadas por el usuario: referencia visual y flujo esperado, no fuente de reglas tributarias.

- [Tabla 22 SUNAT: definición de conceptos](https://orientacion.sunat.gob.pe/sites/default/files/inline-files/Tabla%20N22%20Definici%C3%B3n%20Conceptos%20Plame_181124_1.pdf).
- [SUNAT: anexos, tablas y estructuras de importación](https://orientacion.sunat.gob.pe/7086-12-tablas-parametricas).
- [SUNAT: alcance del PDT PLAME](https://orientacion.sunat.gob.pe/pdt-plame).
- [SUNAT: estructura 26, otras condiciones](https://www.sunat.gob.pe/legislacion/superin/2017/anexo-223-2017.pdf).
