# Acciones de módulos laborales

Solicitud del usuario: 12 de diciembre de 2026. Reducir opciones repetidas y hacer accesible la edición de días y sueldo.

| Módulo | Operación propia |
|---|---|
| Trabajadores | Ficha personal, contrato y régimen. |
| Planilla mensual | Preparar, editar casillas, guardar/cancelar, revisar y abrir un único editor de asiento. |
| Boletas de pago | Vista previa y descarga individual o por lote desde la planilla guardada. No calcula planillas. |
| Exportar PLAME | Validación, generación y descargas del paquete mensual. |
| T-Registro | Archivos y operaciones de registro laboral. |
| Beneficios sociales | Cálculos y contabilización de gratificaciones, CTS y liquidación. |

Planilla muestra **Editar planilla** y **Asiento contable** como accesos principales. Dentro de edición se muestran **Guardar cambios** y **Cancelar**; **Datos para cálculo** abre la captura de jornada/conceptos cuando no existen ajustes pendientes. La preparación inicial también usa esa captura y su único botón de cálculo. No se generan boletas ni se accede al exportador desde Planilla.

Los días y el básico del régimen general/MYPE se ajustan directamente en la tabla. Son ajustes finales: cambiar días actualiza sus horas; no recalcula automáticamente el básico ni los tributos. Para recalcular a partir de jornada/conceptos se utiliza la captura correspondiente. Construcción mantiene el cálculo por jornada y las restricciones de sus importes. Una edición invalida la revisión y conserva controles de versión/período.

El acceso rápido general se muestra en el inicio. Dentro de módulos se conservan el menú y los atajos, y la empresa del encabezado permite cambiar de empresa sin repetir una franja de acciones ajenas a la tarea. La barra local evita duplicar una misma acción por identificador o por manejador; operaciones diferentes, como formatos de exportación distintos, permanecen disponibles.

Verificación: renderizado de barras/tabla, edición de días, persistencia real, tipos, compilación, batería integral y nuevo portable. Se preservan los datos operativos y la eliminación local previa del lanzador. La entrega 2.0.2 pendiente queda sustituida por una distribución que incorpora esta simplificación.
