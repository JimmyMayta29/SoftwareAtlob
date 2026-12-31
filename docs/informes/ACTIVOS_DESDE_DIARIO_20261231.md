# Registro de activos desde el Diario

Fecha: 31 de diciembre de 2026. Versión: 1.0.0.

## Cambio solicitado

Al abrir Activos fijos, la vista Cuentas del Diario carga las cuentas 33 y su depreciación contabilizada al período seleccionado, incluida la apertura. Permite abrir o completar las fichas físicas y mantener sus detalles. La consulta no crea fichas ni asientos de adquisición. El Excel 7.1 conserva el detalle de fichas y añade Control por cuenta para contrastarlo con el Diario.

Los saldos compartidos o sin correspondencia se señalan para revisión; no se distribuyen automáticamente entre activos. Las fechas reales y la depreciación tributaria requieren confirmación del operador. La depreciación inicial incluye fecha de corte para evitar duplicar meses históricos. Se pueden excluir del cálculo terrenos u otros bienes no depreciables. Las fichas con historia conservan sus importes, cuentas y fechas de origen, con edición de los detalles y parámetros futuros.

La asociación toma las denominaciones del plan de la empresa y las relaciones de las fichas. Para denominaciones genéricas se contrastó la codificación con la cuenta 39 del [PCGE publicado por el MEF](https://www.mef.gob.pe/contenidos/conta_publ/documentac/PCGE_2019.pdf#page=41). Se probaron por separado cuentas de costo actuales y una codificación anterior identificada por su descripción. Los casos ambiguos quedan pendientes de vinculación. No se recodifican cuentas ni movimientos de empresas existentes.

Una ficha no depreciable y sin depreciación inicial permite guardar y editar sus detalles sin exigir una cuenta de depreciación activa. Habilitar después el cálculo exige configurar una cuenta válida.

La lectura usa exclusivamente PostgreSQL de la empresa autorizada. Se excluyen borradores y se consideran extornos. La edición usa versión y bloqueo de fila para rechazar sobrescrituras concurrentes. La migración añade tres columnas a `activos_fijos`, tabla ya incluida en el registro declarativo y en el respaldo; no se incorpora otra tabla ni clase de archivo de empresa.

## Comprobaciones

Las pruebas específicas cubren cortes de período, apertura, extornos, depreciación inicial, cuentas compartidas, ausencia de escrituras al consultar, configuración, edición concurrente, persistencia al reabrir la conexión y aislamiento de una segunda empresa. Las pruebas de interfaz comprueban carga, guardado, recarga, errores y permisos. Los ensayos usan PostgreSQL, empresas y perfiles descartables; no modifican las empresas del usuario.

Durante la regresión se corrigió el reconocimiento de aperturas del subdiario 00 en el flujo de efectivo cuando están registradas en un mes intermedio. Se actualizaron las referencias del catálogo a los destinos existentes de consulta laboral y sincronización, el contrato de avisos comparativos y el catálogo de utilidades sin almacenamiento propio.

La comprobación real de claves detectó que la jerarquía de centros de costo admitía una referencia simple a un grupo de otra empresa. Una migración adicional exige la misma empresa en ambos extremos y conserva la restricción de borrado. Sus pruebas rechazan el cruce y aceptan una relación de la misma empresa. No se cambia ni elimina información para forzar la migración: un vínculo previo incompatible impide aplicarla y exige revisión.

La prueba del ejecutable detectó además el rechazo de detalles opcionales vacíos al editar una ficha. El formulario y la validación aceptan dejar en blanco o borrar marca, modelo, serie y centro de costo opcional; se siguen rechazando valores no textuales.

La prueba final del portable terminó con salida 0 y 17 comprobaciones aprobadas. Se verificaron carga automática, configuración, edición, recarga, protección de historia, contabilización de S/ 150 posteriores al saldo inicial, rechazo de duplicación, Excel y descarga del manual. El archivo probado tiene SHA-256 `CC3594CE93241DAFCAE3819F2A8F99D541A4905AD170369352EA74E79CACBE7D`. Se cerraron únicamente el programa, el perfil y el clúster descartables del ensayo.

La prueba real de bases de empresa terminó con salida 0: se trasladaron dos empresas y se restauraron 1.746 registros desde un paquete de 33.767.085 bytes, que incluye un adjunto de 32 MiB, con comprobación después de reabrir las conexiones. Se mantuvieron los controles de alteración, aislamiento y actualización bajo mantenimiento exclusivo.

Kardex terminó con salida 0. El ensayo sintético de cuatro estudios con cuatro usuarios registró 2.240 salidas por venta y 2.240 consultas de tarjeta, 288 consultas de reporte y exportaciones Excel. Los percentiles 95 medidos fueron 95,7 ms en salidas por venta, 97,5 ms en consulta de tarjeta y 173,8 ms en reportes; el Excel más lento fue de 288,7 ms. Son medidas del equipo y conjunto ensayados, sin establecer una capacidad máxima universal.

Se ajustaron muestras antiguas a las cuentas imputables y al subdiario 10 utilizado por los destinos. Las comprobaciones de extorno contrastan todas las cuentas e importes, incluidas repeticiones y dimensiones, sin asumir que el orden de las filas invertidas coincide con el original. La prueba de actualización reproduce un historial anterior completo, sin eliminar migraciones intermedias y dejar huecos artificiales.

La ejecución integrada de `npm run verify` terminó con salida 0 el 31 de diciembre de 2026 a las 12:38 de Lima. Se ejecutaron los controles completos de PostgreSQL, respaldo e aislamiento. El ajuste final de asociación se comprobó adicionalmente con la regresión específica de activos en PostgreSQL, tipos y el EXE definitivo, todos con salida 0. Los procesos y clústeres de pruebas quedaron cerrados.

En esa ejecución aprobaron tipos, portal, las 103 suites con 7.090 aserciones y las pruebas principales sobre PostgreSQL. El piloto concurrente de tres sesiones obtuvo un percentil 95 de 1.681,92 ms, dentro del límite de 2.500 ms, con integridad y persistencia comprobadas.

## Manual y paquete

El manual del 31 de diciembre cubre 86 opciones en 35 páginas. Se verificaron las huellas de Markdown, Word y PDF, títulos, índice, listas nativas, tipografía Arial Narrow y presentación monocroma. Se inspeccionaron visualmente todas las páginas.

El cliente oficial usa el servicio HTTPS administrado. El servidor compatible quedó publicado y se aplicaron las dos migraciones nuevas a las dos bases de control y las seis bases de empresa. Se verificó por separado la conservación de datos y archivos, el reinicio y la configuración de cada estudio. Véase [Despliegue y auditoría](DESPLIEGUE_ACTIVOS_20261231.md).

El cliente administrado conserva el origen HTTPS oficial. Se compararon por huella sus 96 archivos de programa con el portable probado; coinciden, y únicamente cambia la selección del servidor en los metadatos del paquete. El instalador oficial se sobrescribió en `release/ATLOB-ERP-1.0.0-Setup-x64.exe`, con SHA-256 `2E607BFF78400A6836EAB3435AE6DCCB790FE2C6A14AB0094E3B30AA5BDDE682`. La distribución no incluye firma Authenticode.

La compilación integra la base `c306b531bec7130e33db4d9be109cb32e785cfe5`, que incorpora los 47 formatos de libros electrónicos, con la carga de activos. Los cambios sin confirmar de otros trabajos se conservan fuera del paquete y del commit de activos.

La entrega incorpora además `c40c8ef4669ba11a690eb1535bb7a4cbc36b84a7`, que declara la configuración del servicio administrado mediante entrada local y conserva el modo con certificados. Tras ese ajuste se repitió `npm run verify` completo con PostgreSQL real: salida 0, 103 suites y 7.090 aserciones. El piloto de tres sesiones obtuvo p95 de 1.805,96 ms. La prueba de arranque administrado verificó ingreso, rechazo de origen ajeno, sesión, lectura de activos y persistencia tras reinicio con una base descartable.
