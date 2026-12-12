# Consultas de contribuyentes y tipo de cambio

## Configuración del servidor

Las consultas RUC usan el contrato existente del facturador local. Configure APISPERU_TOKEN en el .env privado del ERP; nunca use un prefijo VITE_. En esta instalación se reutilizó únicamente esa variable y se comprobó por HTTPS el RUC público 20131312955 con documento coincidente, razón social, dirección, estado y condición. No se copiaron otras configuraciones del facturador.

TC requiere TIPO_CAMBIO_API_TOKEN, generado en el panel específico del servicio de tipo de cambio. Es una credencial distinta: el token RUC no se envía al servicio TC. Sin ella aparece un error de configuración y sigue disponible el ingreso manual. No se guarda una cotización por el simple hecho de consultarla.

El servidor HTTP carga su .env al arrancar. desktop:dev transmite solo esas dos variables desde el entorno o el .env del checkout al servidor local. El EXE empaquetado recibe esas variables del entorno del proceso servidor y no lee el .env del repositorio. Un cliente conectado por LAN realiza las consultas en el servidor y no necesita el token en su equipo. Los ejecutables activos no se reemplazan ni se reinician en esta entrega de código.

## Uso

- Clientes y proveedores: ingresar RUC, consultar, revisar y Guardar Anexo. Se conserva el rol elegido y se puede guardar una edición explícita de nombre o dirección.
- Compras, ventas, emisión, honorarios y caja/bancos: el selector compartido permite consultar y después guardar/seleccionar. Un directorio local se identifica como información sin verificación actual; la acción de actualizar fuerza la consulta externa.
- Propuestas de compras y ventas: Consultar RUC abre una ficha sin modificar el documento original ni sus importes.
- Alta de empresa: un administrador puede consultar antes de crear la empresa y completar sus datos. La consulta por sí sola no crea empresas ni anexos.
- Tipo de cambio: elegir fecha y fuente SUNAT/SBS, consultar, revisar y guardar. Los demás módulos continúan leyendo las cotizaciones persistidas.

Cambiar RUC o empresa descarta los datos de consulta anteriores. Una respuesta tardía no completa un documento diferente ni una ventana cerrada. Los campos editados durante la consulta no se sobrescriben con su respuesta.

## Comportamiento ante errores

No se generan contribuyentes, direcciones ni tasas ficticios. Un estado o condición ausente se conserva como DESCONOCIDO; no se interpreta como ACTIVO/HABIDO. Los errores de consulta no bloquean el ingreso manual. Los fallos de PostgreSQL se informan sin reemplazar datos por un respaldo silencioso en memoria. Los fixtures de TC en memoria solo se admiten en NODE_ENV=test sin conexión PostgreSQL.

GET /api/empresas/:id/sunat/consulta-ruc/:ruc es informativo y exige acceso a esa empresa. POST en esa ruta y el guardado de anexos exigen ADMINISTRADOR, CONTADOR_SENIOR o ASISTENTE_CONTABLE. La consulta de alta GET /api/empresas/consulta-ruc/:ruc requiere ADMINISTRADOR autenticado.

## Comprobaciones

Las suites aisladas prueban contrato, identidad, errores, autorización, ausencia de credencial, guardado explícito y fallos de almacenamiento. La prueba real server/tests/real/test_pg_consultas.ts rechaza conexiones fuera de atlob_test local con contabilidad_app, verifica aislamiento y persistencia y revierte todos sus fixtures. Forma parte de npm run test:pg y npm run verify.

Las comprobaciones de esta entrega no certifican fases generales del plan ni constituyen una actualización de instaladores. El resultado final de la regresión integral se registra en el informe de entrega.

Contratos consultados: [RUC](https://apisperu.com/servicios/dniruc), [tipo de cambio](https://tipocambio.apisperu.com/doc).
