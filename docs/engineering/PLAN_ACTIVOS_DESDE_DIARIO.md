# Registro de activos desde el Diario

Alcance confirmado: cargar las cuentas de activo fijo y su depreciación desde movimientos contabilizados de la empresa; permitir después configurar y editar las fichas.

## Comportamiento

- La vista por cuenta agrega los movimientos de propiedades, planta y equipo (33) al corte seleccionado, con detalle de sus subcuentas y depreciación asociada. Conserva extornos, apertura y aislamiento de empresa; excluye borradores.
- La lectura no crea fichas ni asientos. Las cuentas aparecen aunque todavía no exista una ficha física. Las fichas existentes se vinculan a su cuenta y no se duplican al actualizar la pantalla.
- Configurar permite completar fichas, cuentas, identificación, costo, fechas, vida, tasa y depreciación inicial. Una depreciación compartida o sin correspondencia se identifica para revisión, sin repartirla arbitrariamente.
- La depreciación inicial lleva fecha de corte; no se vuelve a calcular en meses ya comprendidos en ella. Terrenos y obras pendientes se proponen sin depreciación. Las operaciones con historia contabilizada conservan sus importes y permiten editar los detalles compatibles.
- Se reutiliza `activos_fijos`; no se crea una tabla o clase de archivo de empresa. Las columnas nuevas viajan en el respaldo declarativo de esa tabla.

## Validación y entrega

1. Pruebas PostgreSQL de carga, extorno, corte, edición, concurrencia, aislamiento, conservación y depreciación inicial.
2. Pruebas de interfaz de carga automática, configuración, guardado, recarga y roles.
3. Tipos y regresiones contables aplicables; compilación y prueba del portable actualizado.
4. Documentación, nomenclatura neutral, commit y push a `origin/main`.
