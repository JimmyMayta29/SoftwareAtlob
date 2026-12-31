# Manual de uso del sistema

ATLOB ERP, versión 1.0.0

Edición del 31 de diciembre de 2026. Distribución contable; consulte la identificación del ejecutable y las pruebas de esta entrega en el informe de lanzamiento.

Este manual explica cómo preparar una empresa, registrar operaciones, revisar sus vínculos contables y obtener reportes. Utilice primero una empresa de prácticas. La aplicación contiene funciones operativas, funciones sujetas a conexión externa y opciones todavía no disponibles; cada caso se identifica en su apartado.

El manual cubre las 86 opciones publicadas del menú contable. La emisión y validación oficial de comprobantes se realizan mediante un facturador externo; sus accesos no disponibles se han retirado del menú, la búsqueda y los atajos. Control de calidad consulta información persistente de la empresa seleccionada. Las integraciones externas requieren configuración y comprobación de su respuesta en el entorno autorizado.

Los importes de los ejemplos son didácticos. Los parámetros tributarios y laborales aplicables deben ser revisados por el contador responsable antes de calcular o presentar obligaciones. Generar un archivo o un PDF no acredita su presentación o aceptación ante SUNAT.

## 1. Cómo comenzar y trabajar con seguridad

### 1.1 Recorrido de aprendizaje

Si utiliza el sistema por primera vez, complete este recorrido en una empresa de prácticas: ingresar, seleccionar empresa y período, revisar parámetros, crear un tercero, registrar una compra y una venta, revisar el Diario y la cartera, registrar el pago y la cobranza, obtener los estados y generar un respaldo. Después practique planillas y archivos de importación.

El operador registra y verifica documentos. El contador revisa las cuentas, los impuestos, la planilla, los cierres y las declaraciones. El administrador prepara conexiones, empresas, permisos y respaldos. Un auditor consulta la información autorizada sin efectuar registros. Una persona puede tener más de una responsabilidad, pero debe respetar los permisos y la separación entre preparación y aprobación que exija cada operación.

### 1.2 Reglas que se aplican en todos los módulos

1. Lea la razón social, el RUC y el período del encabezado antes de registrar o exportar.
2. Use una cuenta individual y compruebe que su rol corresponde al trabajo que realizará.
3. Espere a que termine la carga. Un mensaje de error no equivale a una empresa sin movimientos.
4. Revise los importes y la moneda antes de confirmar. Una consulta de RUC o de tipo de cambio no guarda por sí sola toda la operación.
5. Después de guardar, actualice o vuelva a abrir el registro y compruebe que conserva los datos.
6. Si hay un error al confirmar, consulte la lista antes de repetir la acción: la primera solicitud pudo haberse completado.
7. No edite directamente una base de datos para corregir un documento. Utilice las acciones de borrador, anulación, extorno o reapertura que correspondan.

Conserve los documentos de sustento fuera del chat y de las capturas que envíe a soporte. Las contraseñas, claves SOL, códigos de recuperación y secretos de integración se ingresan únicamente en las pantallas autorizadas.

### 1.3 Estados y diferencias que debe reconocer

| Término | Qué significa para el operador |
| --- | --- |
| Borrador | Registro preparado que todavía debe revisarse o contabilizarse. No se debe asumir que afecta todos los libros y saldos. |
| Contabilizado | Existe un asiento confirmado. Para corregirlo puede ser necesario un extorno; no se sobrescribe su historia. |
| Anulado o extornado | Se conserva el registro original y, cuando corresponde, un asiento que revierte sus efectos. |
| Revisado en planilla | Se guardó la revisión de esa fila. Editar o recalcular puede dejarla pendiente otra vez. |
| Calculado o preliquidado | Existe un cálculo preparado. No demuestra pago ni presentación oficial. |
| Presentado | Se registraron los datos de una presentación externa. Deben coincidir con su constancia real. |
| Pendiente y saldado | Describe el saldo de un documento, no necesariamente el saldo acumulado de una cuenta. |
| Simulado | Sirve para prácticas. No constituye una comunicación oficial con SUNAT. |

### 1.4 Teclado y menús

Use Tab y Mayús+Tab para recorrer controles; Enter o Espacio para activar el control enfocado. Alt enfoca el menú superior. Las flechas recorren sus opciones y Esc cierra el menú o la ventana activa. En Más acciones, use flechas para desplazarse por opciones habilitadas; al cerrarlo, el foco regresa al botón que lo abrió.

| Combinación | Acción del sistema |
| --- | --- |
| Ctrl+K | Buscar y abrir una empresa. |
| F2 | Abrir el registro de asientos. |
| F4 | Abrir el conciliador SIRE. |
| Ctrl+B | Abrir el respaldo de la empresa, según permisos. |
| Ctrl+Mayús+C | Abrir la calculadora. |
| Ctrl+Mayús+P | Abrir la búsqueda de comandos. |
| Ctrl+P | Solicitar impresión según la pantalla activa. Para un reporte extenso, descargue el PDF completo desde su visor. |

Algunos registros muestran atajos propios, por ejemplo para registrar o contabilizar. Utilice los que indique esa pantalla. No presuponga que un atajo para guardar se aplica a todos los formularios.

## 2. Instalación, acceso y empresa de trabajo

### 2.1 Preparar una estación

Para la edición comercial de Windows x64, utilice ATLOB-ERP-1.0.0-Setup-x64.exe. Las bases se alojan en el servidor de ATLOB. Solo necesita conexión a Internet y una licencia activa de su estudio para trabajar con datos reales.

1. Guarde el instalador y compruebe que procede del distribuidor autorizado.
2. Ejecútelo y elija Solo para mí si desea instalarlo en su perfil de Windows.
3. Pulse Instalar y siga el asistente hasta finalizar.
4. Abra ATLOB ERP. El cliente se conecta automáticamente por HTTPS.
5. Compruebe que aparece Servidor ATLOB · En línea. Si falta la conexión, revise Internet y pulse Verificar.
6. Para practicar sin licencia, elija Probar gratis con una empresa demo. Registre una compra y una venta, revise el Debe y el Haber y pulse Reiniciar o Volver al inicio de sesión.

La demo permite simular asientos con datos ficticios. No guarda los cambios al salir, no consume puestos del estudio y no envía operaciones a SUNAT. La edición comercial no requiere configurar PostgreSQL ni certificados de red local.

### 2.2 Iniciar y cerrar sesión
<!-- opciones: cerrar-sesion,salir-app -->

1. Ingrese el correo del estudio, la contraseña y el número de usuario asignado. Si el número ya está en uso, la sesión anterior se cerrará.
2. Si tiene segundo factor habilitado, complete la verificación en su dispositivo.
3. Compruebe su nombre y la lista de empresas autorizadas.
4. Use Archivo > Cerrar sesión cuando termine o cambie el operador. Use Salir para cerrar el área de trabajo o la aplicación según el contexto.

Antes de salir, guarde o descarte explícitamente las ediciones pendientes. Cerrar una ventana no confirma por sí solo un formulario. Si aparece un bloqueo temporal por intentos de acceso, espere el tiempo indicado y solicite ayuda al administrador; no comparta cuentas para eludirlo.

### 2.3 Abrir una empresa y elegir el período
<!-- opciones: abrir-empresa,periodo-trabajo,cartera-empresas -->

**Ruta:** Archivo > Abrir empresa…; también Estudio > Cartera de empresas.

1. Busque por RUC o razón social. Puede filtrar por régimen cuando la pantalla lo permita.
2. Revise el RUC de la tarjeta y pulse Ingresar.
3. Confirme la empresa del encabezado. Desde allí puede volver a abrir el selector.
4. Seleccione el período en el encabezado o en Archivo > Período de trabajo.
5. Verifique si el mes está abierto, cerrado o bloqueado antes de registrar.

Cambiar el período modifica el contexto de los módulos; algunos informes también ofrecen mensual, acumulado o rango de fechas. Las cuentas por cobrar y pagar se presentan como saldos actuales y tienen filtros propios: no suponga que muestran un saldo histórico solo por cambiar el mes superior.

Si una empresa no aparece, revise su autorización con el administrador. No cree una segunda empresa con el mismo RUC para recuperar un acceso perdido.

### 2.4 Crear y configurar una empresa
<!-- opciones: nueva-empresa,datos-empresa -->

**Ruta:** Archivo > Nueva empresa; para cambios posteriores, Archivo > Datos de la empresa.

1. Ingrese el RUC y el código interno de la empresa. Si utiliza la consulta disponible, verifique la identidad devuelta.
2. Complete razón social, dirección, régimen tributario, ejercicio y datos de contacto solicitados.
3. Seleccione el método de inventario que corresponda a la empresa. No lo elija solo para pasar una validación.
4. Revise los responsables y demás datos que deban figurar en los reportes.
5. Confirme la creación y espere la preparación de la base. La empresa debe quedar habilitada con su ejercicio y plan de cuentas.
6. Abra la empresa y revise los catálogos. Configure SUNAT después, si corresponde al alcance que se utilizará.

Si la preparación de la base falla, el administrador debe resolver el aprovisionamiento. No copie filas de otra empresa ni configure una base ajena como destino. Modificar los datos de identificación no debe utilizarse para convertir una empresa existente en otra.

### 2.5 Usuarios, permisos, licencia y segundo factor
<!-- opciones: usuarios-permisos -->

**Ruta:** Herramientas > Usuarios y permisos; la cartera también ofrece acceso a Usuarios y 2FA.

1. El administrador revisa los usuarios activos y el cupo permitido por la licencia de la instalación.
2. Para incorporar un colaborador, complete nombre, identificador y contraseña conforme a la validación mostrada; asigne el rol adecuado.
3. Conceda acceso únicamente a las empresas que deba atender.
4. Compruebe el acceso iniciando una sesión individual de ese usuario. Una etiqueta administrativa global no sustituye todas las comprobaciones por empresa.
5. Para habilitar segundo factor, registre el secreto o código en el dispositivo del titular y confirme el código solicitado. Custodie su recuperación por el canal del estudio.
6. Desactive o revoque el acceso de quien deje de operar. No reutilice su cuenta para otro trabajador.

La pantalla utiliza las denominaciones Administrador, Contador senior, Asistente contable y Auditor o solo lectura. Las acciones concretas pueden estar limitadas también por empresa, estado del período y separación entre creador y aprobador. Si una operación exige otro usuario autorizado para contabilizar, respete ese flujo.

## 3. Maestros, parámetros e importación inicial

### 3.1 Clientes y proveedores
<!-- opciones: tbl-clientes-prov -->

**Ruta:** Herramientas > Tablas maestras > Clientes y proveedores. Los formularios de compras y ventas también permiten seleccionar o registrar un tercero.

1. Busque primero por documento para evitar duplicados.
2. Pulse la acción de registro y seleccione el tipo de documento y la condición de cliente o proveedor que corresponda.
3. Consulte el RUC cuando la consulta esté configurada. Revise razón social y dirección antes de completar los demás campos.
4. Si el servicio no responde, atienda el mensaje y utilice el ingreso manual permitido, con el documento de sustento. No invente una identidad.
5. Guarde y vuelva a buscar el documento. Utilice ese anexo en los registros posteriores.

La consulta de RUC ayuda a completar la ficha; no valida la aceptación de un comprobante ni demuestra que su gasto sea deducible. Corregir la ficha de un tercero no sustituye la revisión de los comprobantes ya registrados.

### 3.2 Plan de cuentas y centros de costo
<!-- opciones: plan-cuentas,centros-costo -->

**Ruta:** Contabilidad > Plan de cuentas; Contabilidad > Centros de costo.

1. Busque la cuenta por código o denominación y confirme que pertenece al plan de la empresa.
2. Revise si permite movimiento y si exige anexo, referencia de comprobante, vencimiento o centro de costo.
3. Si falta una cuenta oficial, utilice la opción disponible para agregar cuentas del catálogo o registre la subcuenta autorizada por el contador.
4. Complete clasificación financiera, naturaleza y condición de correctora cuando correspondan. No cambie estas propiedades para esconder un descuadre.
5. Registre centros de costo con código y descripción reconocibles. Selecciónelos en las operaciones que requieran distribución.
6. Guarde y compruebe la cuenta o centro en un borrador antes de un registro masivo.

Una cuenta de título no debe recibir movimientos. Las cuentas o centros que ya tienen uso pueden requerir desactivación en lugar de eliminación. Elimine únicamente cuando la aplicación lo permita y el responsable haya confirmado que no existen vínculos que conservar.

### 3.3 Subdiarios de registro
<!-- opciones: subdiarios-registro,administrar-subdiarios -->

**Ruta:** Contabilidad > Registro por subdiario; Contabilidad > Administrar subdiarios.

1. Abra el selector y filtre por categoría o busque el libro por código y nombre.
2. Elija el subdiario correspondiente a compras, ventas, personal, tesorería, apertura o cierre.
3. Registre desde su módulo específico cuando exista; el selector facilita el acceso y no crea una segunda copia de la operación.
4. El administrador puede crear o editar un subdiario y definir si admite asientos manuales.
5. Antes de usarlo, verifique la descripción y su relación con las reglas de la empresa.

Los códigos de ejemplos, plantillas o empresas de práctica no sustituyen los códigos configurados para la empresa activa. No elimine un subdiario con asientos. Los borradores y la contabilización tienen comportamientos diferentes respecto al correlativo.

### 3.4 Tipos de comprobante, bancos y unidades
<!-- opciones: tbl-tipos-cp,tbl-bancos,tbl-unidades-medida,tbl-sunat -->

Tablas SUNAT permite seleccionar la fuente, el anexo y la tabla, y buscar códigos o descripciones. Es una consulta del catálogo incorporado; no modifica automáticamente los parámetros de la empresa.

**Ruta:** Herramientas > Tablas maestras.

Consulte Tipos de comprobante para elegir la identificación documental correcta; Bancos para identificar la entidad; y Unidades de medida para los productos o conceptos que la utilicen. Revise código y denominación antes de seleccionar en un formulario.

El catálogo de bancos no equivale a las cuentas financieras de una empresa. Para cobrar o pagar necesita una cuenta financiera de caja o banco, activa y con la moneda de la operación. No use una unidad o tipo documental aproximado solo porque su descripción se parece al documento original.

### 3.5 Tipo de cambio
<!-- opciones: tbl-tipo-cambio -->

**Ruta:** Herramientas > Tablas maestras > Tipo de cambio SBS.

1. Seleccione la fecha de la operación y la fuente ofrecida por la pantalla.
2. Consulte la cotización oficial cuando esté disponible. La opción SBS utiliza una fuente oficial sin token según la implementación de esta versión.
3. Revise fecha, compra, venta y procedencia de los importes. La consulta no reemplaza el paso Guardar.
4. Guarde la cotización y compruebe que aparece en la lista.
5. Cuando use ingreso manual, registre valores respaldados y deje identificada esa fuente. Si la fecha no tiene cotización, atienda el mensaje; no asuma una tasa de 1 para dólares.

Los formularios distinguen moneda y tipo de cambio. Revise cuál cotización corresponde a cada operación con el contador. El asiento de diferencia de cambio de cierre se prepara en su módulo y no se genera por consultar una tasa diaria.

### 3.6 Parámetros tributarios y laborales
<!-- opciones: parametros-tributarios -->

**Ruta:** Tributos > Parámetros tributarios; parámetros de personal en Planillas > Trabajadores.

1. Verifique ejercicio y vigencia del parámetro que va a utilizar.
2. El administrador registra o corrige los valores autorizados, con su sustento.
3. Revise las reglas específicas del régimen de la empresa y de cada trabajador.
4. Recalcule únicamente desde la acción destinada a calcular cuando corresponda revisar un cambio de parámetros.
5. Compare el nuevo resultado y conserve la evidencia del ajuste.

No copie una UIT, porcentaje o tasa de un ejercicio a otro sin verificación. El manual no fija tasas de impuestos, pensiones o beneficios. Cambiar un parámetro no es una instrucción para modificar silenciosamente una declaración o planilla ya guardada.

### 3.7 Importar maestros y saldos desde CSV
<!-- opciones: importar-csv -->

**Ruta:** Archivo > Importar datos (CSV).

1. Seleccione el destino: Proveedores, Clientes, Plan de Cuentas, Saldos Iniciales o Apertura, Trabajadores, o Artículos y Kardex.
2. Descargue la plantilla de ese destino desde la pantalla. Prepare una copia con sus datos y conserve el original.
3. Cargue el CSV y espere el análisis. Revise el número de filas, los errores y los duplicados.
4. Elija con atención el tratamiento de duplicados: omitir o actualizar. Revise también el alcance Todo o nada u Omitir errores que ofrezca el análisis.
5. Confirme solo después de verificar la empresa y los datos que se incorporarán.
6. Consulte Historial y compare el resultado con los maestros o los saldos correspondientes.

Actualizar un duplicado puede modificar una ficha existente. Un lote con errores omitidos no equivale a una importación completa. Registre cuántas filas se aceptaron y cuáles deben corregirse; no vuelva a cargar el mismo archivo sin revisar el historial.

## 4. Compras, ventas y asientos

### 4.1 Registrar una compra
<!-- opciones: reg-compras -->

**Ruta:** Contabilidad > Registro de compras.

Antes de comenzar, reúna el comprobante, identificación del proveedor, fechas, moneda, tipo de cambio cuando corresponda, cuentas y distribución del gasto o del inventario.

1. Seleccione o registre al proveedor y confirme su documento.
2. Ingrese tipo, serie, número, emisión, vencimiento y período de registro.
3. Seleccione la moneda y revise el tipo de cambio; complete las bases, impuestos, conceptos no gravados y total que correspondan al documento.
4. Revise la clasificación de la adquisición y cualquier condición de detracción, retención o tasa especial que la pantalla solicite. Complete las referencias de sustento aplicables.
5. Elija la cuenta de gasto o adquisición y su distribución; revise la propuesta contable y su cuadre.
6. Guarde como borrador o registre y contabilice según las opciones ofrecidas y su permiso.
7. Busque el comprobante en la lista; compruebe el asiento en el Diario y, si corresponde, el documento por pagar.

No registre nuevamente una compra que ya haya sido incorporada desde una importación o conciliación SIRE. Una advertencia por combinación de comprobante, impuesto o adquisición debe resolverse con el documento de sustento; no cambie el tipo para evitarla.

### 4.2 Registrar una venta ya emitida
<!-- opciones: reg-ventas -->

**Ruta:** Contabilidad > Registro de ventas.

1. Seleccione el cliente y verifique su documento y razón social.
2. Registre los datos del comprobante emitido: tipo, serie, número, emisión, vencimiento y moneda.
3. Complete las bases e impuestos de acuerdo con el documento y revise el total.
4. Verifique las cuentas y la propuesta contable.
5. Use Guardar Borrador o Registrar y contabilizar, según el estado que deba obtener.
6. Vuelva a buscar la venta, abra su asiento y compruebe la cuenta por cobrar cuando corresponda.

Registrar una venta en contabilidad no emite una factura electrónica. Esta versión no realiza esa emisión oficial desde su pantalla de facturación. Los documentos originados en otra solución deben conservar su sustento y sus constancias externas.

### 4.3 Preparar, revisar y contabilizar un asiento
<!-- opciones: asientos -->

**Ruta:** Contabilidad > Asiento manual rápido; también F2.

1. Seleccione un período abierto, subdiario y fecha. Ingrese una glosa que permita reconocer la operación.
2. Agregue las cuentas y complete los datos obligatorios de cada línea: tercero, documento, centro de costo o vencimiento, cuando sean exigibles.
3. Registre importes en Debe o Haber y revise la moneda y equivalencia en soles.
4. Guarde el borrador y abra su vista o voucher para revisar el detalle completo.
5. Compruebe que Debe y Haber cuadran. Si el flujo exige revisión por otro usuario, solicite la contabilización al responsable autorizado.
6. Contabilice y compruebe estado, número de voucher, CUO y presencia en el Diario.

El CUO identifica el asiento en los libros y el voucher corresponde al registro operativo. No los confunda con la serie y número del comprobante. Un asiento debe conservar referencias suficientes para rastrear su origen.

### 4.4 Corregir, duplicar o anular

Edite un borrador antes de contabilizarlo. Duplicar prepara otro borrador: revise fecha, documento y referencias para no crear una operación repetida.

Para corregir un registro contabilizado, identifique primero el módulo de origen. Utilice su acción Anular o el extorno que corresponda, indique un motivo y compruebe el asiento de reversión. Verifique también el saldo por cobrar o pagar y los vínculos con pagos, planilla o SIRE. No anule por separado cada vínculo sin conocer la operación completa.

Si otro usuario modificó el registro y aparece una versión desactualizada, vuelva a consultar antes de editar. Conserve sus observaciones por separado y no fuerce una sobrescritura.

### 4.5 Verificar registros y reportes
<!-- opciones: centro-reportes -->

**Ruta:** Reportes > Verificación de registros y reportes.

1. Elija Compras, Ventas, Asientos por subdiario u Honorarios.
2. Seleccione mensual, acumulado o rango de fechas, según el análisis que necesite.
3. Busque por tercero, comprobante o glosa.
4. Compare importes con el registro de origen y abra el detalle cuando esté disponible.
5. Genere el reporte con los mismos filtros y documente cualquier diferencia que deba revisar el contador.

Si un registro no aparece, compruebe empresa, período, estado y filtros antes de volver a ingresarlo. Un borrador no debe compararse como si estuviera contabilizado. Una diferencia informada no se elimina cambiando el saldo de un reporte.

## 5. Libros y reportes

### 5.1 Libro Diario e importación de movimientos
<!-- opciones: libro-diario -->

**Ruta:** Reportes > Libro Diario.

1. Seleccione el período y el alcance del informe; utilice la búsqueda por glosa, CUO o voucher.
2. Revise el detalle de los asientos y las sumas del Debe y Haber.
3. Abra un asiento para comprobar sus referencias y líneas.
4. Use Reporte para vista previa, PDF o Excel; utilice la acción de libro electrónico cuando requiera el TXT correspondiente.
5. Para Importar movimientos, utilice el formato admitido por el asistente, analice el archivo y revise cuentas, referencias, CUO y cuadre antes de confirmar.

La importación de movimientos externos guarda borradores según el flujo implementado. Revise su contabilización posterior; no asuma que el libro importado quedó aprobado. No importe otra vez operaciones que ya estén registradas individualmente. La acción de regenerar asientos automáticos requiere revisión del contador y comprobación de duplicados y vínculos.

### 5.2 Libro Mayor y Caja y Bancos
<!-- opciones: libro-mayor,caja-bancos,reportes-centros-costo -->

Reportes por centro de costos permite revisar el ejercicio por mes, área y grupo. Puede pasar del resumen a los movimientos y preparar el reporte con los filtros seleccionados.

**Ruta:** Reportes > Libro Mayor; Reportes > Libro Caja y Bancos.

En el Mayor, seleccione el alcance, busque cuenta o glosa y revise saldo inicial, movimientos y saldo final. Abra la referencia al Diario para rastrear una diferencia. Genere el reporte después de terminar la carga.

En Caja y Bancos, elija el formato o cuenta que corresponda: movimientos de efectivo o cuenta corriente bancaria. Verifique período, moneda y cuenta financiera. Compare con los movimientos de tesorería y con el estado de cuenta del banco; el Libro Caja y Bancos no equivale por sí solo a una conciliación bancaria aprobada.

### 5.3 Utilizar el visor y descargar informes

1. Compruebe empresa, período, orientación y título de la vista previa.
2. En informes extensos, use Primera, Anterior, Siguiente y Última. La vista presenta hasta 100 filas por página y reserva el total completo para el final que corresponda.
3. Pulse Exportar PDF para generar el documento completo. Use el desplegable para Excel o las opciones de impresión disponibles.
4. Espere el estado de generación. Cuando se ofrezca Cancelar generación, puede detener el trabajo sin cerrar la aplicación.
5. Abra el archivo descargado y revise el inicio, el final, las últimas filas y los totales.

Las descargas del visor incluyen todas las filas de la definición del reporte, aunque la vista esté paginada. Cuando la impresión de una vista paginada esté deshabilitada, descargue el PDF completo y utilícelo para imprimir. El formato estándar usa texto negro, fondo blanco, encabezados delimitados y líneas de totales, con cuerpo sin cuadrícula.

Los PDF horizontales ajustan la fuente para mantener las columnas en el ancho de la hoja. Excel conserva el detalle para análisis. Un reporte guardado es una fotografía de sus datos y filtros en ese momento; actualícelo después de registrar correcciones.

## 6. Facturación en desarrollo

Toda la sección está en desarrollo. Para llevar la contabilidad, emita los comprobantes mediante su facturador externo y regístrelos en Contabilidad. Conserve los XML y las constancias de recepción correspondientes. Registrar una venta en el ERP no emite un documento electrónico.

## 7. Tributos y declaraciones

### 7.1 Declaración mensual IGV-Renta
<!-- opciones: declaracion-igv-renta -->

**Ruta:** Tributos > Declaración mensual IGV-Renta.

1. Confirme empresa, período y régimen; termine antes la revisión de compras, ventas, notas y tratamientos de crédito fiscal.
2. Revise las bases y casillas, saldos anteriores y parámetros aplicables. Utilice las vistas de bases, deuda o conjunto que ofrezca la pantalla.
3. Ejecute Preliquidar y Generar Asiento cuando corresponda preparar el cálculo y su asiento; no lo use como un botón de simple consulta.
4. Abra el preliminar y compruebe bases, tributos, compensaciones y deuda. Obtenga PDF y Excel para revisión.
5. Presente y pague por el canal oficial correspondiente, fuera de este flujo de preparación, cuando proceda.
6. En Registrar Presentación, ingrese únicamente número de orden, fecha y demás datos que coincidan con la constancia real.
7. Si necesita una rectificación, revise la versión y el flujo Generar Rectificatoria con el contador; no reemplace la historia de la declaración original.

El PDF es un preliminar de trabajo. El botón Registrar Presentación guarda una evidencia de presentación externa; no envía la declaración. Compare la constancia con los datos y conserve su sustento.

### 7.2 Prorrata, detracciones y retenciones
<!-- opciones: prorrata-igv,detracciones-retenciones -->

**Ruta:** Tributos > Prorrata del IGV; Tributos > Detracciones y retenciones.

En Prorrata, seleccione el período y revise la ventana histórica de operaciones y las compras de destino común. Revise los importes automáticos; cualquier ajuste manual debe contar con sustento. Ejecute el cálculo que corresponda y compruebe el crédito permitido y la porción de costo o gasto antes de integrarlos a la revisión mensual.

En Detracciones y retenciones, consulte los documentos afectados y registre las constancias o referencias de depósito y pago que solicite el formulario. Verifique identificación, fecha e importe con el documento externo. Marcar una condición tributaria no realiza una transferencia bancaria ni sustituye una constancia de depósito.

Las tasas, umbrales, exclusiones y reglas deben ser confirmadas por el responsable tributario. No tome las cifras ilustrativas de una plantilla como parámetros vigentes.

### 7.3 Declaración anual de Renta 710
<!-- opciones: declaracion-renta-anual -->

**Ruta:** Tributos > Declaración anual de Renta.

1. Seleccione el ejercicio y espere la consulta de los estados y del cálculo guardado.
2. Revise situación financiera, resultados, conciliación tributaria y determinación en sus secciones.
3. En la conciliación, complete adiciones y deducciones con descripción, sustento e importe; revise pérdidas y créditos con su evidencia.
4. Use Calcular y guardar cuando quiera registrar un nuevo cálculo. Revisar o abrir el reporte no debe usarse para recalcular silenciosamente.
5. Abra Reporte. La vista muestra los estados y, cuando existe cálculo, su determinación y conciliación; descargue PDF o Excel completo.
6. Contraste importes contables con céntimos e importes de declaración expresados en soles enteros. Compruebe la diferencia del balance y revise las cuentas sin clasificación.
7. Conserve las versiones y presente por el canal oficial cuando corresponda.

Esta pantalla prepara información; no envía la declaración anual. Calcular el impuesto no contabiliza automáticamente su provisión. Si debe registrarse una provisión, el contador prepara el asiento y actualiza los estados. El resultado contable y la determinación tributaria pueden tener conceptos distintos; no se deben igualar alterando cifras sin sustento.

### 7.4 DAOT, cronograma y revisión tributaria
<!-- opciones: daot,cronograma-vencimientos,simulador-fiscalizacion -->

**Ruta:** Tributos > Operaciones con terceros (DAOT); Cronograma de vencimientos; Simulador de fiscalización SUNAT.

En DAOT, seleccione el ejercicio, revise la acumulación por tercero y los tipos de operación. Si procede una exclusión, registre el motivo y conserve su evidencia; revise las exclusiones antes de Exportar TXT PDT 3500. El archivo se debe validar y presentar por el canal que corresponda.

En el cronograma, seleccione el ejercicio y revise los vencimientos aplicables a la empresa. Una corrección de fecha requiere permiso y verificación del calendario oficial. No suponga que la ausencia de una fecha elimina una obligación.

En la revisión tributaria, consulte los hallazgos y el detalle de los documentos que los originan. Atienda cada observación y vuelva a revisar. Un resultado sin alertas de esta pantalla no equivale a una conformidad de SUNAT ni sustituye el criterio profesional.

## 8. Personal, planilla y honorarios

### 8.1 Registrar y mantener trabajadores
<!-- opciones: trabajadores -->

**Ruta:** Planillas > Trabajadores.

1. Busque primero el documento del trabajador para evitar duplicados.
2. Registre identificación, apellidos y nombres, nacimiento y datos personales requeridos.
3. Complete el vínculo laboral: fecha de ingreso, contrato, régimen, ocupación, remuneración, jornada y centro de costo.
4. Revise sistema pensionario, CUSPP cuando corresponda, datos de salud, cuenta de pago y las condiciones de asignación familiar o coberturas que solicite el régimen.
5. Guarde y consulte nuevamente la ficha. Para importar desde T-Registro use únicamente «Importar constancia de alta (PDF)». Revise los datos del documento antes de aplicar la ficha.
6. Para un cese, registre fecha y motivo mediante la acción de baja y revise los efectos en el mes y los beneficios pendientes.

Una baja en la ficha del ERP no acredita que se haya comunicado la baja en el sistema oficial. Revise los parámetros laborales y las particularidades del trabajador antes de calcular la planilla.

### 8.2 Preparar la planilla mensual
<!-- opciones: planilla-mensual,consultar-plame -->

Consultar PLAME presentada abre la consulta de la declaración recuperada. Compruebe empresa, período y detalle declarado; preparar una planilla local no acredita una presentación ante SUNAT.

**Ruta:** Planillas > Planilla mensual.

1. Seleccione el mes y confirme que las fichas de los trabajadores están completas.
2. Si no existe una planilla guardada, use Preparar planilla y complete los datos para cálculo del período.
3. Revise días, faltas, licencias sin goce, vacaciones, subsidios, horas ordinarias, horas extras y tardanzas que correspondan.
4. Registre las novedades de ingresos, bonificaciones, conceptos no gravados, adelantos y otros descuentos según sus sustentos.
5. Ejecute el cálculo y espere la respuesta. Verifique el número de trabajadores y los totales de ingresos, descuentos, neto y aportes.
6. Recorra la tabla fija por grupos: jornada, ingresos, descuentos, neto y empleador. El nombre permanece como referencia al desplazarse.

No modifique el maestro salarial para representar una novedad de un solo mes. Los guiones pueden indicar que un concepto no aplica; un cero representa un importe registrado o calculado de cero según la columna. Consulte el detalle si necesita distinguirlos.

### 8.3 Editar importes, guardar y revisar

1. En una planilla editable, pulse Editar planilla. Para cambiar los insumos de cálculo utilice Datos para cálculo.
2. Modifique solo los campos que el régimen y la fila permiten editar. Los días laborados deben respetar las validaciones mostradas; el sistema no permite un neto negativo.
3. Revise los totales y el efecto de los descuentos. Evite descontar dos veces faltas o tardanzas ya incorporadas al cálculo.
4. Pulse Guardar cambios o Cancelar. Cambiar de mes no sustituye guardar.
5. Vuelva a abrir o actualizar el mismo período y compruebe que los importes se mantienen.
6. Marque la revisión de cada trabajador después de contrastar sus datos. Editar o recalcular deja pendientes las revisiones que correspondan.

Si otro usuario actualizó la planilla, atienda el aviso de versión y vuelva a cargar antes de reintentar. No exporte mientras conserve una edición pendiente sin guardar.

### 8.4 Contabilizar, reabrir y reportar planilla

1. Desde Asiento contable, revise fecha, subdiario, glosa, cuentas y distribución del asiento propuesto.
2. Verifique el cuadre y confirme la contabilización con el permiso correspondiente.
3. Use Ver asiento para comprobar lo registrado en el Diario. Revise remuneraciones, obligaciones y aportes.
4. Para corregir una planilla contabilizada, use Reabrir planilla con un motivo cuando esté permitido. Compruebe el extorno antes de editar y volver a contabilizar.
5. Desde Más acciones, obtenga Reporte PDF, columnas con valores, para una salida compacta; obtenga Reporte Excel, detalle completo, para revisar todas las columnas.

La planilla contabilizada no se debe editar como si fuera un borrador. Las boletas y el paquete PLAME tienen módulos propios; utilícelos después de guardar y revisar los importes, sin buscar copias de esas acciones en cada tabla.

### 8.5 Boletas de pago
<!-- opciones: boletas-pago -->

**Ruta:** Planillas > Boletas de pago.

1. Seleccione el mes y espere la carga de la planilla guardada.
2. Revise que aparezcan los trabajadores esperados.
3. Abra la vista de la boleta y contraste remuneración, descuentos, aportes y neto con la planilla.
4. Descargue la boleta individual o el lote completo PDF que ofrezca la pantalla.
5. Compruebe nombre, documento, período y empresa antes de entregarla por el canal autorizado.

Una boleta de pago corresponde a remuneraciones del trabajador; no es una boleta de venta electrónica. La descarga no registra por sí sola el pago de la remuneración ni la entrega al trabajador.

### 8.6 Exportar PLAME
<!-- opciones: exportar-plame -->

**Ruta:** Planillas > Exportar PLAME.

1. Seleccione el período de exportación y compruebe empresa, número de trabajadores y revisión guardada.
2. Si falta una planilla, vuelva a Planilla mensual, prepárela y guarde los cambios.
3. Pulse Validar y generar. Corrija los errores que bloquean el proceso y revise las advertencias.
4. En el panel de archivos, seleccione una estructura y lea su contenido en el panel de vista previa.
5. Descargue un archivo individual o Descargar ZIP. No cambie extensiones, separadores, nombres ni codificación sin una validación posterior.
6. Descomprima el paquete cuando corresponda e impórtelo en el PDT. Revise los errores y los totales en el programa receptor.
7. Guarde la evidencia de importación y, después de la presentación externa, la constancia correspondiente.

La generación utiliza la planilla guardada y su versión; no la recalcula. En esta versión se generan .jor, .snl, .rem y .toc; .4ta se incorpora cuando existen recibos pagados que corresponden. No presuponga que el ZIP contiene toda estructura posible de SUNAT. Los archivos de T-Registro se preparan por separado. Generar un ZIP no presenta la declaración.

### 8.7 T-Registro
<!-- opciones: t-registro -->

**Ruta:** Planillas > T-Registro.

1. Revise las fichas y las fechas de alta, baja y contrato antes de generar.
2. Use Validar y Regenerar Archivos T-Registro cuando corresponda actualizar las estructuras.
3. Revise los archivos de identificación, datos laborales, períodos y establecimientos que presente la pantalla.
4. Abra su contenido y compruebe documentos, nombres, régimen, fechas y códigos.
5. Descargue el paquete y valide su importación en el sistema receptor autorizado.

Las constancias de alta se importan en Planillas > Trabajadores. La exportación de archivos y la importación de constancias no presentan altas ni bajas ante SUNAT.

### 8.8 Recibos por honorarios
<!-- opciones: recibos-honorarios -->

**Ruta:** Planillas > Recibos por honorarios (4ta).

1. Seleccione al prestador, complete serie y número, fecha y descripción del servicio.
2. Registre moneda, tipo de cambio cuando corresponda, importe y cuenta de gasto.
3. Si existe una suspensión de retenciones aplicable, complete sus referencias y verifique su vigencia con el sustento. No marque suspensión solo para obtener un neto deseado.
4. Revise retención, neto y distribución contable. Registre el recibo y vuelva a consultarlo.
5. Registre el pago o sus datos según el flujo habilitado y compruebe la fecha efectiva. El pago y la provisión pueden pertenecer a períodos distintos.
6. Verifique el asiento y la cuenta por pagar correspondiente, así como la información que deba incorporarse al archivo de honorarios para PLAME.

El sistema registra el documento y sus efectos; no emite el recibo oficial del profesional. Una constancia o referencia de pago debe corresponder a una operación real. No duplique el pago desde otro módulo sin verificar las aplicaciones.

### 8.9 Gratificaciones, CTS y liquidación por cese
<!-- opciones: gratificaciones-cts -->

**Ruta:** Planillas > Gratificaciones y CTS.

1. Seleccione el beneficio y el período o semestre que corresponda.
2. Revise el régimen, antigüedad, remuneración computable y ausencias de cada trabajador.
3. Utilice Calcular Gratificaciones Semestre o Calcular Depósito CTS Semestral y contraste el resultado con su sustento.
4. Revise y confirme la contabilización desde la acción específica; compruebe el asiento y la obligación por pagar.
5. Para cese, confirme fecha y datos del trabajador antes de Calcular Liquidación por Cese.
6. Obtenga y revise los documentos disponibles, incluyendo vacaciones y beneficios truncos cuando sean aplicables.

La contabilización del beneficio no realiza un depósito bancario. No vuelva a calcular o contabilizar un semestre sin consultar lo que ya está registrado. Los resultados requieren revisión laboral según el régimen de cada persona.

## 9. SIRE y libros electrónicos

### 9.1 Configurar la conexión y comprobar su alcance
<!-- opciones: estado-conexion-sunat,centro-sunat -->

El Centro de sincronización SUNAT reúne los accesos de compras, ventas y personal de la empresa. Revise el estado de conexión y los permisos antes de abrir cada operación.

**Ruta:** Ayuda > Estado de conexión SUNAT; también Configurar SUNAT desde la empresa.

1. Confirme la empresa y abra su configuración.
2. Ingrese por la pantalla los datos SOL y, si corresponde, Client ID y Client Secret SIRE. No copie credenciales a notas, reportes o archivos de respaldo.
3. Seleccione Real para una conexión de esa empresa o Simulado únicamente para prácticas.
4. Guarde y utilice las acciones de comprobación o sincronización que correspondan a la tarea.
5. Revise mensajes, fecha del resultado y documentos obtenidos. Guardar una credencial no descarga ni contabiliza registros.

La disponibilidad de SIRE no habilita automáticamente la emisión CPE. Una verificación de configuración o conexión tampoco acredita aceptación de un libro, factura o declaración. En modo simulado no se deben anunciar envíos o descargas oficiales como realizados.

### 9.2 Propuestas de compras y ventas
<!-- opciones: sire-prop-compras,sire-prop-ventas -->

**Ruta:** Registros Electrónicos > SIRE > Propuesta de compras RCE o Propuesta de ventas RVIE.

1. Seleccione el período y revise que el tipo de registro corresponda a compras o ventas.
2. Actualice la propuesta guardada o importe el archivo mediante el flujo disponible. Para una descarga asistida real, compruebe antes el modo y la configuración de la empresa.
3. Cambie entre propuesta y registros del ERP cuando necesite contrastarlos.
4. Revise CAR, documento, tercero, fecha, moneda, base e impuesto antes de incorporar información a contabilidad.
5. Corrija o complete datos mediante las acciones permitidas, con su sustento.
6. Si necesita un reemplazo, utilice la exportación disponible y valide el ZIP y su estructura antes de su carga oficial.

Una propuesta puede contener documentos que deban revisarse, excluirse o complementarse. No la trate como una orden de contabilizar todo. No vuelva a incorporar documentos que ya estén en el registro del ERP.

### 9.3 Conciliar, aceptar y revisar tickets
<!-- opciones: sire-conciliador -->

**Ruta:** Registros Electrónicos > SIRE > Conciliador SIRE vs registro.

1. Seleccione RCE o RVIE, período y empresa.
2. Revise los grupos Coinciden, Solo SUNAT, Solo ERP, Diferencia Importe y Anulado SUNAT.
3. Busque el comprobante y abra su detalle; contraste con el original y con su registro contable.
4. Revise las reglas de proveedor y la propuesta contable antes de aceptar documentos. Confirme la incorporación una sola vez.
5. Verifique los nuevos registros, asientos y saldos de cartera.
6. En Cierre Oficial y Tickets, revise qué operación oficial está habilitada y su respuesta. Conserve el ticket y compruebe el estado definitivo por el canal oficial.
7. Si revierte una aceptación, lea sus efectos y confirme el extorno previsto; vuelva a revisar Diario y registro.

No suponga éxito oficial por un mensaje de preparación local, un ZIP generado o un ticket todavía en proceso. Las acciones de envío o descarga pueden estar bloqueadas en simulación o por una integración no disponible. Esta edición del manual no certifica una presentación real ante SUNAT.

### 9.4 No domiciliados, complementos y ajustes
<!-- opciones: sire-no-domiciliados,sire-complementos-tc,sire-txt-ajustes -->

**Ruta:** Registros Electrónicos > SIRE > Compras No Domiciliados; Complementos y Tipo de Cambio; Ajustes y reemplazo TXT.

1. Determine con el contador qué estructura corresponde a la operación y al período que se corrige.
2. Complete identificación del documento, país o identificación del tercero, referencia y los demás campos exigidos por la estructura.
3. En complementos o ajustes, revise el CAR del documento original y no genere uno arbitrario para eludir una validación.
4. Verifique moneda, base, impuesto y total con los documentos de sustento.
5. Genere el archivo que corresponda y revise errores, cantidad de líneas y nombre del período.
6. Valide e importe por el canal oficial cuando proceda; conserve respuesta y constancia.

Las opciones de tipo de renta, convenio, retención o código de país no sustituyen una evaluación tributaria. No use una tasa solo porque aparece en una lista: debe corresponder al supuesto y vigencia aplicables.

### 9.5 Generar y validar libros electrónicos
<!-- opciones: libros-electronicos,validar-libros-electronicos,diario-simplificado,reportes-ple -->

PLE 5.2 abre el Libro Diario de Formato Simplificado. Seleccione el período, revise el archivo y ejecute la validación antes de utilizarlo; confirme con el responsable que ese formato corresponde a la empresa.

**Ruta:** Registros Electrónicos > PLE 5.2 > Generar libros electrónicos; Validar estructura TXT. También Reportes > Libros electrónicos (PLE).

1. Seleccione empresa, período y libro del catálogo disponible.
2. Compruebe que sus operaciones estén registradas y contabilizadas según el alcance del libro.
3. Genere y descargue el TXT; revise RUC, período, código de libro y cantidad de registros en su nombre y contenido.
4. Abra Validar estructura TXT y cargue o pegue el contenido cuando corresponda.
5. Corrija los errores en los datos de origen y genere una nueva versión; no altere columnas a ciegas en el archivo final.
6. Complete la validación y presentación en el programa o canal oficial, y conserve su resultado.

El catálogo reúne 47 formatos. Use Verificar para revisar columnas, origen y avisos; PDF y Excel generan sus reportes. El TXT automático se ofrece para los libros habilitados con datos de la contabilidad. Cuando corresponda una fuente complementaria, use Cargar TXT complementario y revise su validación; no se inventan filas para completar información ausente. Distinga Consultar contabilidad de Consultar TXT guardado antes de comparar saldos.

En empresas de demostración algunas descargas oficiales pueden estar inhabilitadas. No retire esa condición para presentar información de prueba.

Una validación de estructura no demuestra por sí sola que todos los datos sean correctos ni que el libro esté presentado. En un período sin movimientos, compruebe qué salida corresponde al catálogo; no agregue líneas ficticias.

## 10. Tesorería y conciliación bancaria

### 10.1 Preparar cuentas financieras

Desde el acceso a cuentas financieras disponible en tesorería, registre las cuentas de caja, banco u otros tipos admitidos. Identifique banco, número o denominación, moneda y condición activa. Revise sus saldos de apertura y su vínculo contable con el responsable.

Una misma entidad bancaria puede tener varias cuentas y monedas. No mezcle movimientos de una cuenta en otra para lograr un cuadre. Las cuentas especiales, como detracciones, pueden estar restringidas para aplicaciones ordinarias.

### 10.2 Cobrar a clientes y pagar a proveedores
<!-- opciones: cxc,cxp -->

**Ruta:** Tesorería > Cuentas por cobrar; Tesorería > Cuentas por pagar.

1. Seleccione PEN o USD y filtre por estado, tercero, fechas y vencimiento según el análisis.
2. Revise saldo original, saldo pendiente y documento. Distinga una partida parcialmente pagada de una totalmente pendiente.
3. Abra la acción de cobranza o pago del documento y elija una cuenta financiera activa de la misma moneda.
4. Ingrese fecha efectiva, importe y número de operación. Para dólares, revise el tipo de cambio solicitado.
5. Registre y contabilice según el formulario. El importe aplicado no debe superar el saldo.
6. Actualice y compruebe la reducción del pendiente, el movimiento de tesorería y el asiento vinculado.
7. Use Reporte con los filtros seleccionados; puede agrupar por tercero y personalizar las columnas de análisis.

Estas pantallas presentan saldos actuales. Para estudiar una fecha de corte histórica, use el análisis o reporte que ofrezca expresamente ese corte. No considere una factura cobrada solo porque existe un ingreso en banco: verifique su aplicación al documento.

### 10.3 Conciliación bancaria
<!-- opciones: conciliacion-bancaria -->

**Ruta:** Tesorería > Conciliación bancaria.

1. Seleccione la cuenta financiera y el período que va a conciliar.
2. Importe el estado de cuenta con el perfil o formato admitido; revise fecha, signo, moneda, referencias y saldos del banco antes de confirmar.
3. Compruebe los movimientos del libro que se compararán y ejecute el proceso de coincidencias.
4. Revise las coincidencias automáticas y las sugeridas. Confirme las relaciones de uno o varios movimientos únicamente cuando correspondan a la misma operación.
5. Resuelva comisiones, intereses, anticipos u otras diferencias mediante la acción y cuenta contable autorizadas.
6. Compare saldos y partidas pendientes. Genere los reportes y cierre la conciliación solo después de la revisión del contador.
7. Para deshacer una relación o reabrir, use el flujo permitido y revise sus efectos; no borre movimientos bancarios para eliminar una diferencia.

Si la vista previa de una aplicación cambia o aparece una advertencia de integridad, vuelva a revisar antes de confirmar. Conserve el estado de cuenta original y las explicaciones de las partidas no conciliadas.

### 10.4 Caja chica y reposiciones
<!-- opciones: caja-chica -->

**Ruta:** Tesorería > Caja chica (Fondo fijo).

1. En Fondos, utilice Registrar fondo y defina su identificación, responsable, moneda e importe autorizado.
2. En Rendiciones, utilice Registrar rendición y asocie el gasto al fondo correcto.
3. Complete fecha, documento, glosa, cuenta de gasto y distribución con el sustento correspondiente.
4. Guarde y revise el saldo del fondo y su asiento.
5. En Reposiciones, seleccione la rendición pendiente y use Reponer caja chica con la cuenta e información de pago solicitadas.
6. Verifique que la reposición no se repita y que quede vinculada a su rendición.

Una reposición devuelve recursos al fondo; no es otro gasto por el mismo comprobante. No cree una nueva rendición para compensar un error de saldo sin revisar la operación original.

### 10.5 Flujo de caja proyectado y letras
<!-- opciones: flujo-caja-proyectado -->

**Ruta:** Tesorería > Flujo de caja proyectado.

Seleccione moneda y el alcance disponible. Revise los documentos pendientes que originan los cobros y pagos previstos, junto con los saldos de las cuentas financieras. Utilice la proyección para planificar, y contraste sus vencimientos con los acuerdos reales. Una proyección no registra por sí sola una cobranza o pago ni equivale al Estado de Flujos de Efectivo.

Letras y pagarés no se publica en el menú de esta distribución. El administrador debe definir el procedimiento externo cuando sea necesario.

## 11. Inventarios y activos

### 11.1 Productos, movimientos y Kardex
<!-- opciones: inventario-kardex -->

**Ruta:** Inventarios y Activos > Inventarios y Kardex.

1. Registre el producto con código, descripción, unidad y establecimiento que correspondan.
2. Seleccione el producto y abra su tarjeta de Kardex.
3. Registre la operación admitida: saldo inicial, compra, venta, devolución, salida o ajuste. Complete fecha, cantidad, costo y documento de sustento.
4. Revise las entradas, salidas, existencias y valoración después de guardar.
5. Si corresponde generar un asiento de costo de ventas, utilice Revisar costo de ventas y confirme sus cuentas e importes antes de contabilizar.
6. Contraste el Kardex con el inventario físico y los comprobantes del período.

Respete el método de inventario configurado para la empresa. No duplique una entrada ya generada por otro proceso. Un ajuste requiere una explicación y autorización; no se utiliza para ocultar diferencias sin investigación.

### 11.2 Alta de activos y depreciación
<!-- opciones: activos-fijos,depreciacion-activos -->

**Ruta:** Inventarios y Activos > Activos fijos; Depreciación.

1. Seleccione la empresa y el período. En Cuentas del Diario aparecen automáticamente los movimientos contabilizados de la cuenta 33 y su depreciación asociada, incluida la apertura del ejercicio.
2. Use Configurar en la cuenta para completar una ficha. Si ya existen fichas, seleccione la correspondiente para editarla o elija Nueva ficha para detallar otro bien.
3. Revise las cuentas y complete código, descripción, fechas reales, costo, vida útil, tasa, centro de costo, marca, modelo y serie. Los terrenos y las obras pendientes se proponen sin cálculo de depreciación.
4. Si la contabilidad ya incluye depreciación, revise los saldos iniciales contable y tributario e indique su corte de fin de mes. El saldo del Diario es contable; el tributario requiere revisión propia. El cálculo comienza después del corte inicial.
5. Guarde y vuelva a abrir la ficha. Actualizar la pantalla no crea fichas ni repite asientos. Una cuenta compartida de depreciación se identifica para revisión, sin distribuirla arbitrariamente.
6. En Depreciación, seleccione el período, revise el cálculo por activo y use Revisar asiento antes de Contabilizar depreciación. Compruebe el asiento en el Diario.
7. Descargue el Formato 7.1 en Excel. La hoja principal contiene las fichas físicas; Control por cuenta muestra los saldos del Diario y el costo pendiente de detallar.
8. Compare registro, gasto y depreciación acumulada con los estados financieros. Una ficha con depreciaciones registradas conserva costo, cuentas y fechas de origen; los cambios de vida o tasa se aplican a cálculos siguientes.

Registrar un activo no autoriza a depreciarlo desde una fecha arbitraria. No vuelva a contabilizar un mes sin consultar su registro previo. Los tratamientos contable y tributario pueden requerir revisión separada.

## 12. Ajustes, estados y cierre

### 12.1 Consolidación y diferencia de cambio
<!-- opciones: consolidar-mes,dif-cambio -->

**Ruta:** Contabilidad > Ajustes y cierres > Registrar consolidación en el Diario o Diferencia de cambio.

Para consolidar, confirme período abierto, método de inventario y datos del mes. Calcule la propuesta, revise sus cuentas y contabilice solo cuando corresponda. Consulte si ya existe una consolidación para evitar duplicarla. Si necesita corregirla, use el extorno con motivo y compruebe la reversión.

Para diferencia de cambio, seleccione el período y revise las partidas en moneda extranjera y las cotizaciones de cierre solicitadas para activo y pasivo. Simule o revise la propuesta y confirme su aplicación desde el flujo habilitado. Compruebe el asiento resultante y los saldos; cambiar la tabla diaria de tipo de cambio no sustituye este ajuste.

### 12.2 Hoja de Trabajo
<!-- opciones: hoja-trabajo -->

**Ruta:** Estados Financieros > Hoja de trabajo (10 columnas).

1. Confirme empresa, mes y mensual o acumulado.
2. Revise si se incluyen cierres o ajustes y cómo se presentan las cuentas correctoras.
3. Espere la consulta. Durante la carga o ante un error no se permite generar el reporte ni se sustituye la información por una hoja local con ceros.
4. Revise las cuentas en orden continuo, montos, saldos, inventario, naturaleza y función.
5. Abra una cuenta mediante el acceso al Mayor cuando necesite explicar un importe.
6. Revise Mapeo Función con el contador si existen gastos por clasificar.
7. Genere Reporte y compare sus totales con el Diario, Mayor y estados.

Las diez columnas de importes se acompañan de cuenta y denominación. El PDF conserva las columnas en el ancho de una hoja horizontal, ajustando el tamaño de la fuente; si requiere más páginas por cantidad de cuentas, continúan verticalmente.

### 12.3 Situación financiera y resultados
<!-- opciones: estado-situacion,estado-resultados -->

**Ruta:** Estados Financieros > Estado de situación financiera; Estado de resultados.

1. Seleccione período, alcance y presentación que correspondan; espere las consultas actuales y comparativas.
2. En situación financiera, revise activos, pasivos y patrimonio. Despliegue el rubro para consultar sus cuentas cuando la pantalla lo permita.
3. Compruebe que activo coincide con pasivo más patrimonio y explique cualquier cuenta sin clasificación.
4. En resultados, cambie entre función y naturaleza según el análisis. Revise ingresos, costos, gastos y resultado.
5. Compruebe que los gastos estén distribuidos correctamente y que los comparativos procedan del período esperado.
6. Use Reporte estándar y contraste el archivo con la vista y con la Hoja de Trabajo.

En Situación financiera, Resultados y Flujo de efectivo, elija Alcance y, en Resultados, Presentación mediante los selectores. Reporte es la acción principal; Actualizar se encuentra en Más acciones cuando los datos están listos. Durante carga, actualización o error de la consulta actual o comparativa, el sistema retira las cifras anteriores y bloquea el reporte. Si falla, use Reintentar: una consulta fallida no se presenta como saldo cero.

### 12.4 Cambios en el patrimonio y flujo de efectivo
<!-- opciones: estado-cambios-patrimonio,flujo-efectivo -->

**Ruta:** Estados Financieros > Estado de cambios en el patrimonio neto; Estado de flujo de efectivo.

En patrimonio, revise apertura, ajustes, resultado, aportes, distribuciones, reservas y saldo final. La estructura mantiene 22 filas, incluidos conceptos sin importe. Las variaciones sin evidencia suficiente para otra clasificación se conservan en su categoría general; el contador debe revisar la naturaleza de movimientos y la conciliación con el Diario.

En flujo de efectivo, seleccione período y alcance, espere la información actual y comparativa y revise actividades de operación, inversión y financiación. Contraste el efectivo inicial y final con Caja y Bancos y el estado de situación. No confunda este estado contable con la proyección futura de tesorería.

Obtenga Reporte o Reporte estándar, según el módulo. Revise los totales y el período antes de distribuir los documentos.

### 12.5 Notas a los estados financieros
<!-- opciones: notas-estados-financieros -->

**Ruta:** Estados Financieros > Notas a los estados financieros.

1. Seleccione el período y actualice la consulta.
2. Revise las notas derivadas de las cuentas con movimientos. La agrupación principal utiliza dos dígitos; el mayor detalle se mantiene dentro de la nota correspondiente.
3. Despliegue subcuentas, terceros y documentos para explicar partidas, especialmente por cobrar y por pagar.
4. Para incorporar o corregir una explicación, use Nueva nota o Editar según su permiso. Revise título, número, contenido y cuentas asociadas.
5. Pulse Guardar nota y vuelva al módulo para comprobar que la explicación se conserva.
6. Obtenga Reporte PDF después de revisar importes actuales y comparativos.

La explicación redactada no cambia el saldo del Diario. Las notas automáticas no sustituyen la revisión de políticas, contingencias u otras revelaciones que requieran criterio profesional. Si elimina una nota propia, compruebe después qué información derivada vuelve a presentar el sistema.

### 12.6 Análisis de cuentas y partidas pendientes
<!-- opciones: analisis-cuentas -->

**Ruta:** Estados Financieros > Análisis de cuentas.

1. Seleccione cuenta inicial o prefijo; complete cuenta final si necesita un rango.
2. Elija Movimientos por Cuenta, Antigüedad de Saldos, Evolución Anual, Cuentas de Control o Alertas de Auditoría.
3. Aplique tercero, documento, texto y estado de partidas según el análisis.
4. Para pendientes o saldadas, lea el saldo del documento. El saldo acumulado de una cuenta puede ser distinto y no debe usarse para decidir si una factura está cancelada.
5. Revise el período de corte y abra el asiento de origen cuando necesite explicarlo.
6. Genere el reporte con los mismos filtros y compare los totales de la selección.

Si no hay resultados, limpie filtros de uno en uno y compruebe período, prefijo y tercero. Un error de lectura debe resolverse antes de sacar conclusiones sobre una cuenta. No pague nuevamente una partida sin revisar sus aplicaciones de tesorería.

### 12.7 Cierre mensual, reapertura y cierre anual
<!-- opciones: cierre-mensual,cierre-anual -->

**Ruta:** Contabilidad > Ajustes y cierres.

Para el cierre mensual, revise primero compras, ventas, honorarios, planilla, tesorería, inventario, ajustes, conciliaciones y estados. Abra Cierre mensual y revise las validaciones previas. Atienda los bloqueos y confirme Cerrar período mensual únicamente con autorización. Compruebe que el período queda cerrado y que se restringen inserciones, ediciones y anulaciones que corresponda.

Una reapertura requiere permiso y motivo. Regístrela desde Reabrir período, conserve la trazabilidad y vuelva a revisar el mes después de las correcciones. No reabra para evitar corregir primero un error de período o de empresa.

Para cierre anual, confirme ejercicio y respaldo previo, revise la simulación y cada paso propuesto. Utilice Ejecutar cierre anual solo después de revisar el resultado, el impuesto contabilizado y los saldos. Si se requiere reversión, emplee la acción autorizada y compruebe sus asientos. La simulación no es una constancia de cierre y cerrar el año no presenta la declaración 710.

## 13. Gestión del estudio, herramientas y ayuda

### 13.1 Indicadores y Control de calidad
<!-- opciones: indicadores-estudio,control-calidad -->

**Ruta:** Estudio > Indicadores del estudio; Estudio > Control de calidad.

En Indicadores, confirme empresa y período y contraste los resúmenes con los módulos de origen. Utilice el detalle y la actualización disponibles. Si una consulta falla, no interprete como definitivo un resumen anterior o un valor que todavía se está cargando.

En Control de calidad:

1. Confirme la empresa y el mes del encabezado. Pulse Actualizar y espere la consulta.
2. Lea la fecha de consulta y la evidencia de cada control: partida doble, vínculos de compras y ventas, conciliaciones SIRE guardadas, cierres bancarios y presentación PDT 621 registrada.
3. Distinga Conforme, Pendiente, Observado y Sin datos. La ausencia de movimientos o de una declaración no se transforma en aprobación.
4. Pulse Revisar en la fila correspondiente para abrir el módulo de origen. El cruce de importes de los registros se revisa en Verificación de registros y reportes.
5. Después de corregir o completar una operación, vuelva y actualice la consulta.

El control es de lectura y utiliza exclusivamente la información persistente de la empresa autorizada. Las conciliaciones muestran resultados guardados; se advierte si los documentos cambiaron después de conciliar SIRE. Revise también movimientos posteriores a un cierre bancario. Una presentación registrada exige orden y fecha, pero debe contrastarse con su constancia oficial. Estos controles no constituyen por sí solos una aprobación tributaria o profesional.

### 13.2 Plantillas y reglas contables
<!-- opciones: biblioteca-plantillas,reglas-contabilizacion -->

**Ruta:** Estudio > Biblioteca de plantillas; Herramientas > Reglas de contabilización.

La biblioteca presenta ejemplos orientativos de asientos. Sus códigos, subdiarios, porcentajes y descripciones no equivalen a la configuración vigente de cada empresa y no actualizan automáticamente el motor contable. Confírmelos con el plan y los subdiarios reales antes de utilizarlos.

En Reglas de contabilización, seleccione el tipo de operación, revise distribución y monto de prueba y ejecute la simulación o previsualización disponible. Contraste Debe, Haber, destinos y cuentas. No confunda una simulación con la contabilización de un documento. Cualquier cambio operativo debe ser autorizado, persistido mediante la acción habilitada y comprobado después con una operación de prueba.

### 13.3 Calculadora, estilo y ayuda
<!-- opciones: calculadora,formato-estandar,formato-corporativo,guia-rapida,acerca-de,manual-uso -->

Use Herramientas > Calculadora tributaria para cálculos auxiliares y copie el resultado cuando lo necesite. Esa operación no crea un asiento ni un registro tributario.

En Estilo de reporte puede seleccionar las opciones disponibles. Para los reportes entregados con esta versión se mantiene el formato solicitado en negro y blanco. Revise la salida de cada tipo antes de distribuirlo; cambiar el estilo no modifica sus cifras.

Ayuda > Guía rápida y atajos permite consultar la navegación por teclado. Ayuda > Acerca de muestra los datos del producto. Al pedir soporte, identifique la versión del ejecutable y el módulo; no utilice una certificación de una versión anterior como prueba de la actual.

En Ayuda > Manual de uso, pulse Descargar manual PDF. Puede consultar el archivo sin conexión y buscar procedimientos desde su índice. Descargue la edición incluida después de actualizar el sistema.

### 13.4 Auditoría del sistema y demostración
<!-- opciones: auditoria-sistema -->

**Ruta:** Herramientas > Auditoría del sistema.

1. Seleccione los eventos o el diagnóstico que necesita revisar.
2. Filtre por tabla, acción, usuario o referencia y abra el detalle del evento.
3. Compruebe contexto, fecha, origen y resultado antes de interpretar una cadena de auditoría.
4. Ejecute la comprobación de integridad disponible cuando corresponda y conserve el resultado para soporte.
5. Utilice el dossier o la exportación que ofrezca la pantalla; no edite ni elimine los eventos para corregir un dato de negocio.

Las secciones explicativas de arquitectura y normativa no sustituyen pruebas sobre la instalación. Restaurar datos de demostración y Portal del cliente no se publican en esta distribución. Para recuperar una empresa utilice exclusivamente Respaldo de empresa y sus procedimientos autorizados.

## 14. Respaldos, recuperación y actualización

### 14.1 Generar, descargar y verificar un respaldo de empresa
<!-- opciones: respaldos -->

**Ruta:** Herramientas > Respaldos; también desde las copias de la cartera según el contexto.

1. El administrador confirma la empresa y el alcance indicado por la pantalla.
2. Pulse Generar respaldo y defina una contraseña segura por el canal autorizado. Si se exige una confirmación de alcance, léala antes de continuar.
3. Espere la finalización y revise nombre, fecha, estado y empresa de la copia.
4. Descargue el archivo y guarde una copia fuera del equipo principal.
5. Use Verificar respaldo con la contraseña correspondiente y compruebe el resultado.
6. Registre quién generó la copia, dónde se custodia y cuándo se probó su restauración.

Solo ADMINISTRADOR puede generar o restaurar. El respaldo por empresa excluye credenciales SUNAT y usuarios o roles conforme a la política del sistema. Las referencias históricas no crean cuentas activas al recuperar. Conserve las claves de instalación y los medios de recuperación por un canal separado; no los escriba en una nota contable.

### 14.2 Programar y revisar copias

En la sección de respaldo diario, configure hora, zona horaria, contraseña y los campos de programación disponibles. Revise la próxima ejecución y el último resultado. El servidor y los servicios necesarios deben permanecer disponibles a la hora programada.

Compruebe que la copia realmente se generó y que existe una copia externa. Una programación guardada no demuestra que la tarea se ejecutó. Si hay error, revise el servicio, espacio, permisos y registro antes de considerar protegida la empresa.

### 14.3 Restaurar una empresa

1. El administrador identifica la copia correcta, su contraseña y el destino autorizado.
2. Prepare una recuperación de prueba o un destino nuevo cuando necesite comprobar la copia sin reemplazar una empresa existente.
3. Cargue el archivo y revise la vista previa: identidad, versión, conteos, alcance y conflictos.
4. En una empresa nueva, utilice el flujo Restaurar empresa de la cartera y la preparación automática o destino disponible que corresponda a la instalación.
5. Para sustituir datos de una empresa existente, use exclusivamente el flujo autorizado de su respaldo, con la copia previa y las confirmaciones que exija el sistema.
6. Confirme el RUC y la identidad del destino. No continúe si no puede explicar una diferencia.
7. Al terminar, reconfigure los accesos y credenciales excluidos, y revise cuentas, documentos, saldos y archivos. Cierre y vuelva a abrir la empresa para comprobar persistencia.

No borre la empresa original o la copia de origen antes de terminar estas comprobaciones. Si una restauración se interrumpe o el paquete es rechazado, conserve la evidencia y solicite revisión técnica; no fuerce la activación de una base incompleta.

### 14.4 Recuperar la instalación completa y actualizar

La recuperación completa requiere el programa aprobado, las copias de todas las empresas y su documentación de instalación. Las credenciales SUNAT, usuarios y roles no se recuperan desde los ZIP de empresa.

1. El responsable técnico prepara PostgreSQL, almacenamiento y una instalación nueva en un destino separado, siguiendo la configuración de conexión autorizada.
2. Complete la preparación del estudio y cree un administrador nuevo mediante el flujo de configuración inicial. No importe cuentas de usuario desde las copias de empresas.
3. Restaure cada empresa como nueva, con su contraseña e identidad verificadas. Compruebe documentos, cartera, Diario, balance y archivos; conserve las copias de origen.
4. Registre nuevamente los usuarios y sus accesos, parámetros de programación, credenciales de integraciones y demás configuración excluida. Compruebe que cada persona solo accede a las empresas asignadas.
5. Prepare el certificado HTTPS y la conexión de las estaciones cuando se utilice LAN; custodie los medios de recuperación por el canal técnico autorizado.
6. Reinicie el servicio y vuelva a ingresar. Compare conteos, saldos, permisos y documentos con las comprobaciones anteriores. Abra PDF, XML y otros adjuntos recuperados.
7. Registre quién realizó el ensayo, su duración, el destino y el resultado. El responsable autoriza la reapertura operativa solo después de resolver las diferencias.

Si se perdió la configuración de control, la preparación de un estudio nuevo y la reasignación explícita de accesos permiten reconstruir el servicio conservando las exclusiones de seguridad. Esta operación debe ensayarse fuera del entorno productivo; no se reemplaza una instalación real para practicar.

Para actualizar, acuerde una ventana de trabajo, confirme respaldos y restauración comprobada, termine las escrituras y cierre las sesiones correspondientes. Instale únicamente el paquete autorizado, conserve el procedimiento de reversión y compruebe acceso, registros, reportes y archivos antes de reabrir la operación. No sobrescriba carpetas de datos con una copia del programa.

## 15. Práctica guiada y control diario

### 15.1 Práctica contable separada

El administrador debe preparar una empresa de prácticas claramente identificada. No importe estos ejemplos encima de una empresa real ni reinicie la demo que otra persona esté utilizando.

El siguiente caso utiliza soles e importes didácticos con impuesto parametrizado al 18 %. No define el tratamiento tributario que debe aplicar una empresa real. El contador debe confirmar las cuentas, el régimen y las condiciones de la práctica.

1. Registre una apertura: banco 1 000,00 contra capital 1 000,00.
2. Registre un servicio consumido del período: gasto 50,00, impuesto de compra 9,00 y obligación con proveedor 59,00. Revise el destino de gasto configurado.
3. Registre una venta ya emitida: ingreso 100,00, impuesto de venta 18,00 y cuenta por cobrar 118,00.
4. Registre la cobranza de 118,00 y aplíquela al documento del cliente.
5. Registre el pago de 59,00 y aplíquelo al documento del proveedor.
6. Consulte Diario, Mayor, cartera y estados. No agregue remuneraciones, otros impuestos, notas o costos diferentes dentro de esta prueba sin ajustar los resultados esperados.

| Control del ejemplo | Resultado esperado bajo esas condiciones |
| --- | --- |
| Saldo de banco | 1 059,00 |
| Documento del cliente | Saldo pendiente 0,00 |
| Documento del proveedor | Saldo pendiente 0,00 |
| Resultado antes de otros conceptos | 50,00 |
| Impuesto neto del ejemplo | 9,00 acreedor, antes de otros créditos o ajustes |
| Situación simplificada | Activo 1 059,00; pasivo 9,00; capital y resultado 1 050,00 |

Si su configuración utiliza cuentas de destino, no compare un total de movimientos del Diario con un ejemplo que no las incluye. Compare los saldos y explique cada asiento adicional. Obtenga PDF y Excel, cierre y vuelva a entrar para comprobar persistencia.

### 15.2 Práctica laboral y de exportación

1. Cree una ficha de trabajador de práctica con datos autorizados, régimen y remuneración definidos para el ensayo.
2. Prepare un mes y registre una novedad reconocible, por ejemplo una cantidad de horas extras dentro de las condiciones válidas de la prueba.
3. Guarde y vuelva a abrir; contraste días, remuneración y novedad.
4. Marque la revisión, genere los reportes de planilla y revise una boleta.
5. En Exportar PLAME, valide y genere; contraste trabajador, período e importes del .rem y la jornada de las estructuras correspondientes.
6. Pruebe la importación en el entorno receptor autorizado para prácticas. No presente información de prueba como una declaración real.
7. Si contabiliza y reabre para ensayar una corrección, compruebe el extorno y la nueva versión del asiento.

### 15.3 Lista de apertura y cierre diario

Al comenzar, confirme servidor disponible, usuario, empresa, período y pendientes de la jornada anterior. Revise el resultado de respaldo programado y los avisos de consultas externas que afecten su trabajo.

Al terminar, compruebe que los documentos registrados están en sus listas; que los borradores pendientes están identificados; que compras, ventas y honorarios se vinculan con sus asientos; y que los cobros y pagos tienen aplicación. Revise las ediciones de planilla sin guardar, los trabajos de exportación y los errores de importación. Guarde respaldos y cierre sesión.

### 15.4 Lista antes de declarar o cerrar un período

1. Revisar empresa, período, régimen y parámetros.
2. Comparar compras y ventas con el Diario, incluyendo notas y anulaciones.
3. Revisar honorarios, retenciones y fechas de pago.
4. Guardar y revisar la planilla; contrastar boletas, asiento y archivos generados.
5. Conciliar banco y caja, explicar pendientes y verificar cartera.
6. Revisar inventario, activos, depreciación y ajustes de cierre que correspondan.
7. Cuadrar Hoja de Trabajo y estados y explicar las cuentas sin clasificación.
8. Revisar las notas y las conciliaciones tributarias; obtener conformidad del responsable.
9. Conservar archivos, reportes y constancias externas, sin confundir generación con presentación.
10. Verificar respaldo y su recuperación antes del cierre autorizado.

## 16. Resolver problemas frecuentes

### 16.1 Diagnóstico por síntoma

| Síntoma | Qué revisar y cómo continuar |
| --- | --- |
| No se conecta al servidor | Revise Internet y pulse Verificar o Reintentar. Si el problema persiste, contacte con el administrador del estudio. |
| No aparece la empresa | Revise usuario, acceso asignado y búsqueda. No duplique la empresa. |
| El reporte sale vacío | Revise carga terminada, empresa, período, filtros y estado contabilizado. Si hay error, resuélvalo antes de interpretar ceros. |
| Hay diferencia entre registro y Diario | Contraste alcance, moneda, comprobantes, notas, anulaciones y asientos de origen. No modifique un total de reporte para cuadrar. |
| No permite guardar por período cerrado | Confirme que eligió el período correcto. Solo un responsable autorizado debe reabrir con motivo. |
| Indica versión desactualizada | Otro usuario cambió el registro. Vuelva a cargar y compare antes de reingresar su edición. |
| La consulta RUC no responde | Revise el mensaje de disponibilidad. Complete manualmente solo con datos de sustento y valide la ficha antes de guardar. |
| No hay tipo de cambio para la fecha | Revise fuente y fecha. Registre manualmente solo con sustento; no utilice 1 para una moneda extranjera como sustitución. |
| PLAME no genera | Revise que exista planilla guardada del período y empresa, sus errores y su revisión. Guarde los cambios y vuelva a validar. |
| El PDT rechaza un archivo | Conserve el error y el archivo; revise nombre, estructura, documentos e importes. Corrija el origen, regenere e importe nuevamente. |
| El preliminar no prueba una presentación | Registre y conserve la constancia del canal oficial. Un PDF local no sustituye esa evidencia. |
| Emisión o validación de comprobante no disponible | Es un límite de esta versión. No presuponga emisión ni estado oficial; utilice el canal externo autorizado. |
| Respaldo rechazado | Revise copia, contraseña e integridad. No modifique el paquete ni fuerce su restauración. |
| Reporte grande demora | Espere su estado de generación o cancele cuando esté permitido. Evite iniciar solicitudes repetidas; pruebe un rango menor para aislar el problema sin perder el alcance final requerido. |
| Control de calidad no obtiene resultados | Compruebe empresa, mes y conexión. Use Actualizar o revise el error; no interprete una consulta fallida como conformidad. |

### 16.2 Información útil para soporte

Indique versión, módulo, empresa y período por el canal autorizado; describa la acción, el resultado esperado, el mensaje exacto y si guardó antes del error. Cuando corresponda, identifique documento, CUO, lote, archivo o ticket. Adjunte únicamente la evidencia necesaria y oculte datos personales que no sean relevantes.

No envíe contraseñas, claves SOL, secretos SIRE, códigos de recuperación, archivos de configuración cifrada ni copias completas de empresas por un chat de soporte no autorizado. Si reporta una incidencia de importación, conserve el archivo original sin alterarlo para que el responsable pueda reproducirla en un entorno separado.

## 17. Alcance y referencias de esta edición

Este manual se contrastó con el menú, las vistas y los flujos del código de la distribución contable. La emisión y validación oficial CPE corresponden al facturador externo. Control de calidad consulta información real; las integraciones externas requieren pruebas en su entorno y credenciales autorizadas.

El informe de cierre del lanzamiento contable del 14 de diciembre registra las pruebas de esta entrega, sus mediciones y la identificación del ejecutable. Debe consultarse junto con esta edición para conocer el alcance verificado. Las mediciones de la demo describen la carga ensayada; no establecen una capacidad ilimitada ni sustituyen las prácticas en las estaciones de destino.

Referencias internas: plan de implementación del proyecto, menú funcional, vistas de cada módulo, rutas de operaciones y auditoría de reportes y rendimiento del 13 de diciembre de 2026. Las guías históricas de instalación contienen referencias a otras versiones: confirme el paquete y la configuración actuales con el responsable técnico.

Para el responsable de infraestructura: la documentación oficial de [PostgreSQL 18 sobre respaldo y restauración](https://www.postgresql.org/docs/18/backup.html) describe alternativas de copia que deben elegirse y ensayarse para la instalación; las [recomendaciones de seguridad de Electron](https://www.electronjs.org/docs/latest/tutorial/security) sirven como referencia de mantenimiento del cliente de escritorio. Estas referencias no certifican esta instalación ni sustituyen el manual de sus procedimientos internos.

## Anexo A. Cobertura de opciones del menú

La matriz de esta edición relaciona cada una de las 86 opciones publicadas con el apartado que la documenta. Los límites del alcance contable se explican en los apartados correspondientes.

| Opción del menú | Estado en menú | Apartado del manual |
| --- | --- | --- |
| Archivo › Nueva empresa | Activa | 2.4 Crear y configurar una empresa |
| Archivo › Abrir empresa… | Activa | 2.3 Abrir una empresa y elegir el período |
| Archivo › Período de trabajo | Activa | 2.3 Abrir una empresa y elegir el período |
| Archivo › Datos de la empresa | Activa | 2.4 Crear y configurar una empresa |
| Archivo › Importar datos (CSV) | Activa | 3.7 Importar maestros y saldos desde CSV |
| Archivo › Cerrar sesión | Activa | 2.2 Iniciar y cerrar sesión |
| Archivo › Salir | Activa | 2.2 Iniciar y cerrar sesión |
| Contabilidad › Registro por subdiario | Activa | 3.3 Subdiarios de registro |
| Contabilidad › Registro de compras | Activa | 4.1 Registrar una compra |
| Contabilidad › Registro de ventas | Activa | 4.2 Registrar una venta ya emitida |
| Contabilidad › Asiento manual rápido | Activa | 4.3 Preparar, revisar y contabilizar un asiento |
| Contabilidad › Administrar subdiarios | Activa | 3.3 Subdiarios de registro |
| Contabilidad › Plan de cuentas | Activa | 3.2 Plan de cuentas y centros de costo |
| Contabilidad › Centros de costo | Activa | 3.2 Plan de cuentas y centros de costo |
| Contabilidad › Ajustes y cierres › Registrar consolidación en el Diario | Activa | 12.1 Consolidación y diferencia de cambio |
| Contabilidad › Ajustes y cierres › Diferencia de cambio | Activa | 12.1 Consolidación y diferencia de cambio |
| Contabilidad › Ajustes y cierres › Cerrar y bloquear período | Activa | 12.7 Cierre mensual, reapertura y cierre anual |
| Contabilidad › Ajustes y cierres › Cierre anual | Activa | 12.7 Cierre mensual, reapertura y cierre anual |
| Reportes › Verificación de registros y reportes | Activa | 4.5 Verificar registros y reportes |
| Reportes › Libro Diario | Activa | 5.1 Libro Diario e importación de movimientos |
| Reportes › Libro Mayor | Activa | 5.2 Libro Mayor y Caja y Bancos |
| Reportes › Libro Caja y Bancos | Activa | 5.2 Libro Mayor y Caja y Bancos |
| Reportes › Libros electrónicos (PLE) | Activa | 9.5 Generar y validar libros electrónicos |
| Reportes › Reportes por centro de costos | Activa | 5.2 Libro Mayor y Caja y Bancos |
| Tributos › Declaración mensual IGV-Renta | Activa | 7.1 Declaración mensual IGV-Renta |
| Tributos › Prorrata del IGV | Activa | 7.2 Prorrata, detracciones y retenciones |
| Tributos › Detracciones y retenciones | Activa | 7.2 Prorrata, detracciones y retenciones |
| Tributos › Declaración anual de Renta | Activa | 7.3 Declaración anual de Renta 710 |
| Tributos › Operaciones con terceros (DAOT) | Activa | 7.4 DAOT, cronograma y revisión tributaria |
| Tributos › Cronograma de vencimientos | Activa | 7.4 DAOT, cronograma y revisión tributaria |
| Tributos › Parámetros tributarios | Activa | 3.6 Parámetros tributarios y laborales |
| Tributos › Simulador de fiscalización SUNAT | Activa | 7.4 DAOT, cronograma y revisión tributaria |
| Planillas › Trabajadores | Activa | 8.1 Registrar y mantener trabajadores |
| Planillas › Planilla mensual | Activa | 8.2 Preparar la planilla mensual |
| Planillas › Recibos por honorarios (4ta) | Activa | 8.8 Recibos por honorarios |
| Planillas › Boletas de pago | Activa | 8.5 Boletas de pago |
| Planillas › Gratificaciones y CTS | Activa | 8.9 Gratificaciones, CTS y liquidación por cese |
| Planillas › Exportar PLAME | Activa | 8.6 Exportar PLAME |
| Planillas › T-Registro | Activa | 8.7 T-Registro |
| Planillas › Consultar PLAME presentada | Activa | 8.2 Preparar la planilla mensual |
| Registros Electrónicos › SIRE › Propuesta de compras RCE | Activa | 9.2 Propuestas de compras y ventas |
| Registros Electrónicos › SIRE › Propuesta de ventas RVIE | Activa | 9.2 Propuestas de compras y ventas |
| Registros Electrónicos › SIRE › Conciliador SIRE vs registro | Activa | 9.3 Conciliar, aceptar y revisar tickets |
| Registros Electrónicos › SIRE › Compras No Domiciliados (080500) | Activa | 9.4 No domiciliados, complementos y ajustes |
| Registros Electrónicos › SIRE › Complementos y Tipo de Cambio (Anexos 2, 8, 10) | Activa | 9.4 No domiciliados, complementos y ajustes |
| Registros Electrónicos › SIRE › Ajustes y reemplazo TXT | Activa | 9.4 No domiciliados, complementos y ajustes |
| Registros Electrónicos › PLE 5.2 › Generar libros electrónicos | Activa | 9.5 Generar y validar libros electrónicos |
| Registros Electrónicos › PLE 5.2 › Validar estructura TXT | Activa | 9.5 Generar y validar libros electrónicos |
| Registros Electrónicos › Centro de sincronización SUNAT | Activa | 9.1 Configurar la conexión y comprobar su alcance |
| Registros Electrónicos › PLE 5.2 › Libro Diario de Formato Simplificado | Activa | 9.5 Generar y validar libros electrónicos |
| Tesorería › Conciliación bancaria | Activa | 10.3 Conciliación bancaria |
| Tesorería › Flujo de caja proyectado | Activa | 10.5 Flujo de caja proyectado y letras |
| Tesorería › Cuentas por cobrar | Activa | 10.2 Cobrar a clientes y pagar a proveedores |
| Tesorería › Cuentas por pagar | Activa | 10.2 Cobrar a clientes y pagar a proveedores |
| Tesorería › Caja chica (Fondo fijo) | Activa | 10.4 Caja chica y reposiciones |
| Inventarios y Activos › Activos fijos | Activa | 11.2 Alta de activos y depreciación |
| Inventarios y Activos › Depreciación | Activa | 11.2 Alta de activos y depreciación |
| Inventarios y Activos › Inventarios y Kardex | Activa | 11.1 Productos, movimientos y Kardex |
| Estados Financieros › Hoja de trabajo (10 columnas) | Activa | 12.2 Hoja de Trabajo |
| Estados Financieros › Estado de situación financiera | Activa | 12.3 Situación financiera y resultados |
| Estados Financieros › Estado de resultados | Activa | 12.3 Situación financiera y resultados |
| Estados Financieros › Estado de cambios en el patrimonio neto | Activa | 12.4 Cambios en el patrimonio y flujo de efectivo |
| Estados Financieros › Estado de flujo de efectivo | Activa | 12.4 Cambios en el patrimonio y flujo de efectivo |
| Estados Financieros › Notas a los estados financieros | Activa | 12.5 Notas a los estados financieros |
| Estados Financieros › Análisis de cuentas | Activa | 12.6 Análisis de cuentas y partidas pendientes |
| Estudio › Cartera de empresas | Activa | 2.3 Abrir una empresa y elegir el período |
| Estudio › Indicadores del estudio | Activa | 13.1 Indicadores y Control de calidad |
| Estudio › Control de calidad | Activa | 13.1 Indicadores y Control de calidad |
| Estudio › Biblioteca de plantillas | Activa | 13.2 Plantillas y reglas contables |
| Herramientas › Calculadora tributaria | Activa | 13.3 Calculadora, estilo y ayuda |
| Herramientas › Tablas maestras › Clientes y proveedores | Activa | 3.1 Clientes y proveedores |
| Herramientas › Tablas maestras › Tipos de comprobante | Activa | 3.4 Tipos de comprobante, bancos y unidades |
| Herramientas › Tablas maestras › Tipo de cambio SBS | Activa | 3.5 Tipo de cambio |
| Herramientas › Tablas maestras › Bancos | Activa | 3.4 Tipos de comprobante, bancos y unidades |
| Herramientas › Tablas maestras › Unidades de medida | Activa | 3.4 Tipos de comprobante, bancos y unidades |
| Herramientas › Respaldos | Activa | 14.1 Generar, descargar y verificar un respaldo de empresa |
| Herramientas › Reglas de contabilización | Activa | 13.2 Plantillas y reglas contables |
| Herramientas › Usuarios y permisos | Activa | 2.5 Usuarios, permisos, licencia y segundo factor |
| Herramientas › Auditoría del sistema | Activa | 13.4 Auditoría del sistema y demostración |
| Herramientas › Estilo de reporte › Formato estándar Atlob | Activa | 13.3 Calculadora, estilo y ayuda |
| Herramientas › Estilo de reporte › Formato corporativo | Activa | 13.3 Calculadora, estilo y ayuda |
| Herramientas › Tablas maestras › Tablas SUNAT | Activa | 3.4 Tipos de comprobante, bancos y unidades |
| Ayuda › Manual de uso | Activa | 13.3 Calculadora, estilo y ayuda |
| Ayuda › Guía rápida y atajos | Activa | 13.3 Calculadora, estilo y ayuda |
| Ayuda › Estado de conexión SUNAT | Activa | 9.1 Configurar la conexión y comprobar su alcance |
| Ayuda › Acerca de Atlob Consultores ERP | Activa | 13.3 Calculadora, estilo y ayuda |

## Anexo B. Glosario operativo

| Término | Uso en este sistema |
| --- | --- |
| Anexo o tercero | Ficha del cliente, proveedor, trabajador u otra persona vinculada a una operación. |
| Asiento | Conjunto de líneas contables de una operación, con Debe y Haber equilibrados. |
| Asiento de destino | Distribución contable de determinados gastos o adquisiciones; debe corresponder a las reglas de la empresa. |
| CAR | Referencia de anotación utilizada en SIRE para reconocer documentos y sus ajustes. |
| CDR | Archivo de respuesta o constancia recibido por un canal de emisión; debe conservarse y revisarse junto con su documento. |
| Conciliación | Comparación de dos fuentes y explicación de coincidencias y diferencias. |
| CUO | Identificador del asiento utilizado para rastrearlo en los libros. No es el número de la factura. |
| Cuenta financiera | Cuenta de caja, banco u otro tipo autorizado para registrar movimientos de tesorería. |
| Extorno | Asiento de reversión que conserva la historia de la operación original. |
| Neto a pagar | Importe resultante de ingresos y descuentos de una planilla o documento, según su cálculo. |
| Partida pendiente | Documento que conserva un saldo por cobrar, pagar o aplicar. |
| Período | Mes de trabajo o consulta; un informe puede añadir un alcance acumulado o una fecha de corte distinta. |
| PLAME | Flujo de planilla y archivos de importación para su preparación en el programa receptor. |
| Preliquidación | Cálculo tributario preparado para revisión; no equivale a presentación ni pago. |
| RCE y RVIE | Registros de compras y de ventas e ingresos utilizados en los recorridos SIRE. |
| RUC | Identificación de la empresa o tercero que debe verificarse antes de registrar y exportar. |
| Subdiario | Clasificación operativa y contable del registro de asientos. |
| Voucher | Número o referencia operativa de un asiento; se consulta junto con el CUO y el documento. |
| XML | Archivo estructurado del documento electrónico; su lectura local no sustituye una confirmación oficial en línea. |
