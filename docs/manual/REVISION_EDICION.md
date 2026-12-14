# Revisión de la edición del manual

Fecha: 14 de diciembre de 2026. Aplicación documentada: 2.0.3.

## Comprobaciones documentales

- Cobertura contrastada con el menú actual: 89 opciones, sin omisiones ni duplicados en la matriz; cinco identificadas como próximas.
- Word editable con títulos, índice actualizado, listas numeradas nativas y encabezados repetidos en tablas. Cada procedimiento reinicia su numeración.
- PDF exportado mediante Microsoft Word en una instancia privada: 33 páginas A4, texto visible en Arial Narrow y presentación en negro sobre blanco.
- Los 93 títulos y subtítulos de la fuente están presentes en el PDF. No hay páginas vacías ni macros en el Word.
- Las huellas de los tres formatos se conservan en `CONTROL_EDICION.json`.

## Revisión visual

Se renderizaron las 33 páginas del PDF final a PNG con Poppler a 96 ppp. Se inspeccionaron todas las páginas, incluidas las dos últimas juntas. Se comprobaron legibilidad, márgenes, continuaciones de listas, encabezados de tablas, índice, numeración, vínculos y cierre del documento.

No se observaron textos recortados, superposiciones ni tablas fuera de los márgenes. Los capítulos y anexos comienzan en página nueva; el espacio final de algunos capítulos es intencional.

## Alcance y aceptación pendiente

Esta revisión valida la edición documental. No sustituye las pruebas integrales del programa ni aprueba su lanzamiento general. El estado de despliegue y sus condiciones pendientes se describen en [el informe del 14 de diciembre](../informes/ESTADO_DESPLIEGUE_20261214.md).

Antes de distribuir el sistema a usuarios finales, un administrador y un contador deben completar las prácticas del capítulo 15 en el entorno de destino, registrar sus dudas y contrastar las etiquetas de las pantallas con esta edición.
