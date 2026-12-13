# Estados financieros y renta anual

Fecha: 13 de diciembre de 2026.

## Cambios

- Se incorpora Estado de Cambios en el Patrimonio Neto al menú financiero, con vista, PDF y Excel. Identifica las aperturas registradas, movimientos por asiento, resultado del ejercicio y saldo final por componente del patrimonio. Comprueba su correspondencia con el Diario, sin crear movimientos ni clasificar aportes o dividendos sin evidencia.
- Renta anual 710 presenta situación financiera, resultados, determinación y conciliación tributaria. El PDF organiza activo y pasivo/patrimonio en paralelo y conserva las casillas de preparación; el Excel incluye importes contables con céntimos y valores expresados en soles enteros. Se utiliza el documento aportado únicamente como referencia de organización, sin importar identidades, importes o constancias.
- Se eliminan ingresos, compras, adiciones, deducciones y créditos ficticios del cálculo anual. Los estados proceden de asientos contabilizados de la empresa autorizada; las compras por sí solas no representan el costo del ejercicio. Las consultas y exportaciones no recalculan ni guardan declaraciones.
- El cálculo explícito conserva los reparos registrados, valida importes y utiliza parámetros del ejercicio. Bloquea la operación si falta la UIT correspondiente. Los créditos mensuales proceden de declaraciones preliquidadas/presentadas y se pueden ajustar tras verificar su pago y aplicación. No se estima un pago inexistente como porcentaje de ventas.
- La presentación anual conserva el resultado antes de las cancelaciones de cierre, incluyendo provisiones tributarias incorporadas en asientos compuestos. El traslado del resultado a la cuenta 59 no duplica el patrimonio.
- Se mantienen las mejoras de bordes exclusivamente en encabezados, ajuste horizontal de libros, formulario preliminar 621 y notas automáticas por cuenta principal de dos dígitos, con subcuentas y terceros dentro de cada nota.

Los documentos son preliminares. El módulo no envía ni acredita una declaración ante SUNAT. Los gastos sin distribución por función y las cuentas sin correspondencia se muestran para revisión, sin completar una clasificación tributaria por suposición.

Calcular la declaración no registra automáticamente la provisión anual del impuesto. Los estados financieros muestran el impuesto efectivamente contabilizado; la determinación tributaria muestra el cálculo guardado. Si corresponde provisionarlo, se registra el asiento y se actualizan los estados.

## Almacenamiento y conservación

No se crean tablas, migraciones ni clases de archivos de empresa. Se utiliza `declaraciones_renta_anual.reparos_json` para conservar el resumen del cálculo y los reparos, sin referencias a otras empresas. Los PDF y adjuntos generados en la demo se guardan mediante el servicio de archivos registrado.

La comparación de las 80 tablas exportables de cada empresa real conserva exactamente sus 7 785 filas. En la demo cambió únicamente la declaración anual; planillas, trabajadores, asientos y notas conservan sus datos. Una ejecución independiente recupera el mismo cálculo y reproduce los estados.

## Validación de entrega

La evidencia local se conserva en `build/estados-renta-20261213/`. El estado de patrimonio de diciembre de la demo presenta S/ 11 651 767,36; el balance anual presenta activo y pasivo/patrimonio de S/ 16 752 579,31. Ambas comprobaciones tienen diferencia cero.

Pruebas específicas aprobadas: PostgreSQL con empresa vacía, aperturas, aportes, reservas, costo contabilizado, impuesto, cierre, lectura sin escrituras; formatos PDF/Excel; 19 comprobaciones de interfaz en Chromium, incluyendo edición, guardado, recarga, auditor y error del Diario. Los PDF se revisaron visualmente y mediante comprobaciones de fuente, blanco y negro y límites de página.

La ejecución final de `npm run verify` terminó aprobada: tipos, 92/92 suites y 5 944 aserciones, integración PostgreSQL y pruebas B2. Se verificaron ida y vuelta del respaldo, rechazo de archivos alterados, aislamiento, actualización de esquema y conservación tras reinicio. El registro declarativo comprobó 106 tablas y 256 relaciones. La prueba de 66 operaciones de tres usuarios obtuvo p95 de 1 755,99 ms frente al límite de 2 500 ms, sin modificar dicho límite ni las validaciones. Las mediciones anteriores que excedieron el límite se conservan en la evidencia; la cifra final corresponde a esta ejecución y no establece un máximo de capacidad del sistema.

El portable final se generó y abrió con perfil y PostgreSQL descartables: interfaz renderizada, conexión en línea y salud HTTP 200. El proceso cerró automáticamente; esta prueba de arranque no utiliza las sesiones de las empresas reales. El paquete revisó 77 archivos y 59 textos sin hallazgos de secretos o contenido indebido. Huella SHA-256 del ejecutable probado: `9B53E251103BDF9EE2D7EDCF86F98B63CC7F8601C8A4F4A421CDA326931E0CC4`.

Archivo de entrega: `release/ATLOB-ERP-2.0.3-Portable-x64.exe`, con su archivo de comprobación `.sha256`. Los cambios incluyen el catálogo de los dos adaptadores sin almacenamiento propio. La demo queda disponible como DEMO1212, ejercicio 2026, con los reportes de patrimonio de diciembre y renta anual en sus carpetas PDF y adjuntos.

Referencias de contraste: [ayuda del formulario 710](https://renta.sunat.gob.pe/empresas/herramientas-para-la-declaracion-formulario-virtual-710) y [guía de registro 2025](https://renta.sunat.gob.pe/sites/default/files/inline-files/COMPL2025_Ayuda%20FV_710_completo_2025_V22122025_0.pdf). La referencia de formato no sustituye los parámetros tributarios de cada ejercicio.
