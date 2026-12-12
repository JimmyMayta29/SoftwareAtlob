# Acciones y navegación de módulos

Solicitud del 12 de diciembre de 2026: verificar la planilla en el EXE y reducir acciones redundantes en todo el sistema, incluido PDT621.

Se extiende el criterio ya solicitado para planillas a las barras generales: una acción principal y hasta dos accesos frecuentes; el resto se conserva en Más acciones. Los permisos, estados deshabilitados y manejadores se mantienen. Las operaciones destructivas permanecen identificadas en el menú. Las opciones de navegación, filtros y estados se presentan separadas de las operaciones.

La barra compartida debe aplicar el límite al conjunto de acciones declaradas y genéricas, deduplicar por identidad/manejador y priorizar la acción principal aunque no sea la primera del arreglo. Guardar y Cancelar permanecen visibles durante edición. Los componentes complementarios y selectores conservan una fila de contexto propia.

Más acciones admite Enter/Espacio y flechas para abrir, flechas/Home/End dentro del menú y omite opciones deshabilitadas. El foco es visible y se establece antes de pintar. Escape cierra solo el menú y vuelve al botón. Tab sale al siguiente control; Shift+Tab cierra y vuelve al botón. Las opciones no se agregan al recorrido normal de Tab. Si todas están deshabilitadas, se enfoca el contenedor para conservar una salida con teclado. La regresión ejecuta el componente real en Chromium, además de la comprobación sobre el portable.

PDT621 mantiene el paso principal según su estado y reúne presentación, rectificatoria, parámetros y descargas secundarias en su menú. Las páginas Bases/Deuda/Completo se seleccionan como navegación separada; versión y estado se leen como metadatos.

La cartera de empresas reduce sus siete accesos simultáneos y separa gestión, importación/respaldo y navegación. Los libros con cabeceras propias usan el mismo criterio. Los botones de una fila, los pasos de un formulario y las pestañas se evalúan por su contexto; no se ocultan acciones necesarias por contar todos los botones de una pantalla como una sola barra.

La revisión abarca los 75 archivos de vistas: 49 utilizan la barra compartida y 26 contienen cabeceras propias, envoltorios o componentes de apoyo (inicialmente eran 48 y 27). El inventario registra revisión de código; la observación nativa y el recorrido real se documentan por separado, sin afirmar una prueba manual completa a partir de un conteo estático.

La prueba visible de planilla verifica el tipo de documento, casillas no aplicables, restauración de horas y guardar/recargar. Se utiliza una planilla modificable, conservando y restituyendo los valores iniciales. Una planilla contabilizada no se reabre para probar la interfaz. La autenticación de usuario se realiza manualmente.

La revisión de densidad solicitada después conserva solo apellidos y nombres en la identificación de la tabla. El nombre abre la ficha con documento, pensión, régimen y centro de costo; este último conserva su edición dentro del borrador. La tabla mantiene todos los conceptos y usa anchos compactos que crecen con las cifras y los totales, sin reducir ni truncar importes. Las cabeceras tienen abreviaturas legibles y título completo; los ajustes manuales mantienen su indicador. Se reduce el relleno de filas y se elimina la altura mínima vacía del contenedor.

Validación: pruebas de organización de acciones y renderizado de barras, estados/permisos, revisión amplia/estrecha, conservación real de la planilla y paquete de escritorio actualizado. Se conserva el cambio local previo de Iniciar-Escritorio.bat fuera de los commits. Los cambios se respaldan en origin/main.
