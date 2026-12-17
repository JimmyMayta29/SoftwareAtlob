# Manual de uso

Edición de referencia: 17 de diciembre de 2026, aplicación 2.0.3.

- [PDF para consulta y distribución](MANUAL_USO.pdf).
- [Word editable](MANUAL_USO.docx).
- [Fuente de contenido](MANUAL_USO.md).
- [Correcciones y validación del lanzamiento contable](../informes/CIERRE_LANZAMIENTO_CONTABLE_20261214.md).
- [Evaluación inicial de despliegue](../informes/ESTADO_DESPLIEGUE_20261214.md).
- [Revisión de la edición y aceptación pendiente](REVISION_EDICION.md).

El manual cubre las 80 opciones publicadas del menú contable y distingue procedimientos, comprobaciones y límites. La emisión se realiza mediante un facturador externo; los accesos no disponibles se ocultan también en la búsqueda y los atajos. Control de calidad consulta datos persistentes de la empresa y el mes seleccionados. La documentación acompaña la validación del programa y las prácticas de aceptación del usuario.

## Mantener una edición

1. Actualizar la fuente Markdown a partir de las pantallas y del comportamiento persistente verificado, conservando los comentarios de cobertura de opciones.
2. Comprobar el menú actual con `verificar_manual.py`. Si se agrega o cambia una opción, actualizar también su apartado y la matriz de cobertura.
3. Generar el Word mediante `generar_manual.py`, con Python y `python-docx` del entorno documental disponible.
4. Actualizar el índice y los campos en un procesador Word, guardar y exportar a PDF. Esta edición se exportó con Microsoft Word en una instancia privada y con índice actualizado.
5. Revisar visualmente todas las páginas y comprobar títulos, listas, tablas, numeración y vínculos. El contenido utiliza A4 y Arial Narrow, con cuerpo de 10 puntos.
6. Ejecutar de nuevo la verificación, conservar el control de edición y publicar fuente, Word y PDF juntos. El generador no consulta bases de empresas ni modifica el ejecutable.
7. Compilar el ejecutable después de actualizar el PDF. Ayuda > Manual de uso permite descargar la misma edición incluida en el paquete.

Los formatos editables pueden cambiar su paginación si se utiliza otra fuente o procesador. El PDF distribuido fija la paginación de esta edición. La aceptación funcional del manual requiere que un usuario nuevo complete sus prácticas en el entorno de pruebas acordado.
