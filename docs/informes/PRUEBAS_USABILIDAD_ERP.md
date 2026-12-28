# Recorrido de cliente y pruebas de concurrencia

28 de diciembre de 2026 · ATLOB ERP

## Cambios por tarea

| Hallazgo | Cambio | Cómo comprobarlo |
|---|---|---|
| 01 · Fecha contable | El registro valida la fecha en el mes elegido y separa la emisión. | Cambiar el período, probar una fecha de otro mes con Ctrl+Enter y corregirla sin perder el formulario. |
| 02 · Reporte vacío | Los errores ocultan los importes y desactivan la generación. | Interrumpir la lectura, actualizar y filtrar por un valor inexistente. Quitar filtros sin cambiar de mes. |
| 03 · IGV y renta | Se revisa el cálculo antes de contabilizar. La referencia se obtiene del asiento y registrar una constancia es un paso aparte. | Abrir el resumen y volver al borrador sin confirmar. Una referencia no comprobada no muestra un número inventado. |
| 04 · Nómina | El menú separa la consulta de declaraciones y trabajadores de la preparación de archivos. | Desde Planillas, abrir la consulta PLAME. Desde T-Registro, ir al padrón. |
| 05 · SIRE | El Centro SUNAT y las propuestas llevan a la importación y a los registros. | Abrir el registro desde la importación, conservando el mes. |
| 06 · Puesto | El acceso explica la asignación y el reemplazo de una sesión. | Abrir el ingreso y leer la advertencia junto al número. |
| 07 · Demo | Ocho vistas dentro de un único período. | Registrar una compra, revisar el asiento y el registro, consultar libros y reiniciar. El Kardex y la planilla usan ejemplos independientes. |
| 08 · Inicio | El resumen se consulta por empresa y período. La modalidad se recuerda localmente por usuario. | Alternar entre inicio guiado y profesional. Revisar con otro mes y otra empresa. |
| 09 · Nueva empresa | El pie queda visible y se explica el método de inventario. | Abrir en 1024 × 650, comprobar los botones y salir con Escape. Continuar la configuración desde la empresa. |
| 10 · Kardex | Se distingue el primer saldo de otros movimientos y se identifican los libros por contenido. | Abrir una tarjeta sin saldo y comparar las dos opciones de Excel. |
| 11 · Bancos | Se indica el requisito pendiente antes de buscar coincidencias. | Probar una cuenta sin vincular y un mes sin extracto. |
| 12 · Cierre | Se distinguen la consolidación en el Diario y el bloqueo mensual. | Revisar las validaciones y cancelar el diálogo de cierre. |
| 13 · Registro manual | Las opciones adicionales se agrupan en la vista avanzada. | Alternar de vista sin perder datos. Los campos adicionales con importes se mantienen visibles. |
| 14 · Ayuda | La guía explica el recorrido y un fallo de vista proporciona una referencia para soporte. | Consultar Ayuda y revisar una lectura fallida. |

## Ensayo de API con PostgreSQL 18

Cuatro servicios locales independientes, cuatro bases de control, cuatro empresas ficticias y cuatro puestos autenticados por estudio. Se usaron los límites de licencia de cuatro puestos. Las solicitudes de cada ronda salieron simultáneamente. Se revisó el resumen inicial, el rechazo de acceso cruzado y la separación de períodos. En cada empresa se registraron ocho compras y ocho ventas con asientos, y cuatro productos. Se contaron los documentos de todas las páginas de cada registro.

| Ronda | Comprobaciones | P95 local en ms |
|---|---:|---:|
| Resumen inicial | 16 | 1352 |
| Aislamiento entre estudios | 16 | 97 |
| Compras, dos rondas | 32 | 1149 y 555 |
| Ventas, dos rondas | 32 | 964 y 365 |
| Resumen tras contabilizar, tres rondas | 48 | 178, 172 y 156 |
| Mes anterior y mes inválido | 32 | 148 y 94 |
| Control de calidad | 16 | 230 |
| Historial PLAME vacío | 16 | 267 |
| Alta de productos | 16 | 198 |
| Registro de compras y registro de ventas | 32 | 189 y 198 |

Resultado de la última ejecución completa de la API, 256 comprobaciones correctas. Los rechazos esperados se verificaron como tales. Se usó el rango más cercano superior para el percentil, que coincide con el máximo en cada ronda de 16 solicitudes. Es una prueba corta de integración, sin medición de capacidad ni de latencias de AWS.

Las pantallas se revisaron en Chrome por separado. No se realizaron trámites, envíos ni cambios en empresas reales. No se verificaron las operaciones de presentación de impuestos, cierre efectivo ni intercambio bancario con entidades externas. Los pasos de la tabla son también una lista de comprobación para futuras pruebas.

## Verificación local

- Ejecutar `npm run lint` y compilar la interfaz con Vite.
- Ejecutar `node --import tsx --test src/components/guia/Guia.test.ts src/components/views/LiquidacionTributariaView.render.test.ts`.
- Para repetir las pruebas de carga, usar instalaciones y bases de prueba aisladas con 16 sesiones distintas. Esperar la finalización de cada ronda antes de verificar los totales. No asumir que una página del panel equivale a un comprobante.
