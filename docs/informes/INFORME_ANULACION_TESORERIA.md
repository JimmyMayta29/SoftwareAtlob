# Prueba operativa de anulación en Tesorería

**9 de diciembre de 2026 · ATLOB ERP 2.0.0**

La anulación ahora repone el importe aplicado en la cartera de la empresa. El saldo bancario, el estado del movimiento, el original, el extorno y la auditoría se actualizan en una sola transacción. El Libro Diario conserva el asiento original y su extorno con débitos y créditos invertidos.

## Resultados en la Empresa Demo

La prueba utilizó una base PostgreSQL aislada y las rutas autenticadas del servidor empaquetado. Se creó una compra a crédito de S/ 118, una venta a crédito de S/ 236 y una cuenta bancaria con saldo inicial de S/ 1.000.

| Paso | Por pagar | Por cobrar | Banco |
| --- | ---: | ---: | ---: |
| Saldos iniciales | S/ 118 | S/ 236 | S/ 1.000 |
| Pago total de S/ 118 y cobro parcial de S/ 60 | S/ 0 | S/ 176 | S/ 942 |
| Anulación del pago desde Tesorería | S/ 118 | S/ 176 | S/ 1.060 |
| Anulación del cobro desde el Libro Diario | S/ 118 | S/ 236 | S/ 1.000 |

Ambos documentos volvieron a `PENDIENTE` y sus movimientos quedaron `ANULADO`. El segundo intento de anular el cobro y el intento de anular su extorno por separado fueron rechazados. Los asientos originales y los extornos se comprobaron en la pantalla del Libro Diario y en el TXT descargado desde esa vista.

La prueba del TXT comprobó los asientos. Se observó que la descarga desde la vista genera 19 campos por línea y la descarga del servidor revisada en la prueba anterior genera 21. Ambos archivos tienen separador de cierre. La diferencia queda registrada para revisión del formato de exportación.

En la prueba de regresión, anular uno de dos cobros mantuvo el documento `PARCIAL`, se aceptó el vínculo histórico por asiento y una falla de auditoría revirtió toda la operación. También se verificaron el bloqueo en período cerrado y dos solicitudes simultáneas para la misma anulación.

La prueba corresponde a operaciones de demostración. Los movimientos que constaban como anulados antes de esta entrega requieren una conciliación individual si su saldo histórico quedó inconsistente.

## Verificación de la entrega

`npm run verify` aprobó las 54 suites generales y la regresión contable de Tesorería en PostgreSQL. La corrida integral se detuvo por el p95 de la prueba multiusuario, que mide altas concurrentes de asientos, compras y ventas. Los p95 de las corridas completas fueron 2,56 s, 2,84 s y 8,00 s, con un máximo permitido de 2,5 s. El piloto ejecutado por separado registró 2,14 s. En la última corrida, la visibilidad entre usuarios fue de 151 ms frente al límite de 5 s.

Los ocho bloques de PostgreSQL posteriores al piloto se ejecutaron por separado y aprobaron. La verificación integral queda pendiente de una corrida que cumpla el umbral multiusuario.

La regresión de Tesorería también puede ejecutarse con `npx tsx server/tests/real/test_pg_fase_c_reportes.ts`. [Casos de prueba](../../server/tests/real/test_pg_tesoreria_paneles.ts)
