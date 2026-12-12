# Organización del proyecto y consultas externas

Fecha: 11 de diciembre de 2026. Este informe describe la primera entrega de código; la continuación se registra en [Entrega Windows 2.0.1](ENTREGA_WINDOWS_2_0_1.md).

## Resultado

Se archivaron cuatro materiales históricos con SHA-256 idéntico y sin referencias de ejecución. El [mapa del proyecto](../../README.md) identifica cada carpeta; la [bitácora reversible](../_archivo/organizacion-2026-12-11/README.md) conserva las rutas originales. Se eliminaron únicamente los directorios vacíos del generador después de trasladar sus archivos. Los datos, respaldos, configuración, dependencias, salidas existentes y ejecutables permanecen en sus rutas.

Se integró el contrato de consulta RUC existente del facturador local en el servidor del ERP y se reutilizó solo su credencial RUC mediante el .env privado. Una consulta HTTPS real al RUC público de SUNAT confirmó identidad, razón social, dirección, estado y condición; no se modificaron empresas reales para esa prueba. La clave no se versiona ni se incorpora a la interfaz.

Clientes/proveedores, compras, ventas, emisión, honorarios y caja/bancos disponen de consulta desde sus formularios o selector común. Las propuestas abren una ficha informativa y el alta de empresas permite completar datos antes de crearla. Consultar es informativo; Guardar Anexo persiste explícitamente las ediciones y conserva el rol dentro de la empresa autorizada. La consulta de alta exige administrador y el guardado exige los roles de escritura existentes.

El adaptador TC usa fecha, fuente y moneda USD verificadas, una credencial propia y guardado explícito. Se corrigió también la lectura del sobre HTTP del histórico. No se permite sustituir errores PostgreSQL por tasas o anexos ficticios en ejecución real. La instalación todavía no tiene TIPO_CAMBIO_API_TOKEN: su consulta externa queda lista para configurar y el registro manual sigue disponible.

## Verificación

- Línea base: tipos y compilación aprobados; 60 suites y 5.300 aserciones.
- Pruebas nuevas: identidad RUC, ausencia de estado, errores y credenciales, separación de tokens, fechas e importes TC, HTTP y roles, edición de anexo, dirección vacía y rechazo de memoria fuera de pruebas. Se observaron fallos antes de las correcciones y resultados aprobados después.
- PostgreSQL real: consulta informativa sin escrituras; guardado y combinación cliente/proveedor; aislamiento de otra empresa; estados desconocidos y TC persistido. Fixtures revertidos mediante ROLLBACK en atlob_test.
- Compilación final aprobada en build/verificacion-consultas/final; 213 archivos de código/interfaz revisados y cero credenciales de consulta expuestas.
- Nombres actuales, rutas y archivos ocultos de configuración/documentación revisados; sin referencias de las marcas retiradas. Se revisó el historial disponible de README, sin coincidencias; no se reescribió historial.
- npm run verify aprobado con PostgreSQL real y TEST_ADMIN_DATABASE_URL temporal: 64/64 suites, 5.376 aserciones, comprobaciones generales y restauración completa de 1.717 registros con un respaldo de 33.728.460 bytes. El adjunto conservó su hash y se verificó persistencia tras reinicio.

El primer npm run verify aprobó 64 suites, las comprobaciones generales de PostgreSQL y el catálogo real de 104 tablas/247 claves, y se detuvo al faltar TEST_ADMIN_DATABASE_URL. La repetición completa finalizó con código 0 usando un clúster PostgreSQL 18 descartable preparado para esa variable. El entorno temporal se detuvo y eliminó al finalizar; no cambia la configuración de la base operativa.

La revisión independiente detectó pérdida de ediciones, dirección vacía ignorada y respuesta tardía de guardado. Se corrigieron: consulta y guardado separados, actualización explícita del anexo, borrado de dirección opcional y guardas de contexto al recibir respuestas. También se limpian los datos de una consulta al cambiar de documento y las cotizaciones consultadas al cambiar su fecha o fuente.

## Límites

La revisión de interfaz en navegador no se realizó: el control de permisos rechazó abrir la página local de prueba. No se utilizó otra vía para eludirlo. Las comprobaciones de API, tipos, compilación, persistencia y revisión de código sí se realizaron.

Esta entrega corresponde al código y la configuración del servidor. No reemplaza ni reinicia ejecutables activos; desktop:dev lee las credenciales locales y un EXE empaquetado requiere las variables en el entorno de su servidor. No se declaran certificadas fases generales del plan de implementación.

La eliminación local previa de Iniciar-Escritorio.bat se conserva fuera de los commits. Los detalles de configuración están en la [guía de consultas externas](../engineering/CONSULTAS_EXTERNAS.md).
