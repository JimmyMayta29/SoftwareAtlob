# Organización reversible del 11 de diciembre de 2026

Se archivaron cuatro archivos sin referencias de ejecución en código, scripts, CI o configuración. Se verificó SHA-256 idéntico antes y después de cada movimiento. El detalle exacto está en [movimientos.json](movimientos.json).

La instalación utiliza npm y package-lock.json. bun.lock queda conservado como antecedente, junto con los metadatos y el plan del generador. Para revertir un movimiento basta con devolver el archivo al origen registrado; no se perdió contenido.

Se conservaron código, migraciones, scripts, node_modules, build, dist, release, almacenamiento, certificados, respaldos, catálogo PCGE y configuraciones locales. La eliminación local previa de Iniciar-Escritorio.bat no forma parte de este trabajo.

Línea base: tipos y compilación aprobados; 60/60 suites y 5.300 aserciones aprobadas. El primer intento de regresión fue bloqueado al acceder a la caché Go del usuario; la ejecución autorizada fuera del aislamiento completó las 60 suites. La compilación se generó en build/verificacion-consultas/base para conservar dist durante la revisión.

Los cuatro originales archivados tienen desactivada la conversión automática de finales de línea en .gitattributes, para conservar sus bytes también en nuevas descargas del repositorio.
