# Organización del proyecto y consultas externas

Fecha: 11 de diciembre de 2026. Estado: aprobado por el usuario el 11 de diciembre de 2026.

## Objetivo y alcance

Ordenar la carpeta del ERP sin interrumpir su operación e integrar la consulta RUC ya configurada en el facturador local. Servirá a clientes, proveedores, compras, ventas, honorarios, caja y bancos, propuestas y alta de empresas. Se entiende TC como tipo de cambio.

## Situación comprobada

- El proyecto está en main; existe una eliminación local previa de Iniciar-Escritorio.bat que se conservará fuera de los commits de este trabajo.
- La instalación usa npm, React, Express, PostgreSQL y Electron. npm run lint pasa antes de los cambios.
- El facturador tiene un adaptador RUC con autenticación Bearer y una credencial configurada localmente. El ERP no tiene esa credencial. Ningún valor secreto se incorporará al código, documentación, registros o Git.
- SelectorEntidadModal ya se comparte entre compras, ventas, emisión, honorarios y caja/bancos. Clientes y proveedores consultan el mismo servicio.
- El servicio RUC actual contiene datos de demostración y genera identidades ficticias cuando falla el proveedor. Las consultas reales deben dejar de producir esos resultados.
- Las propuestas muestran documentos de terceros, pero no ofrecen consulta de su ficha.
- Tipo de cambio tiene edición manual e histórico; su respaldo en memoria puede ocultar errores de almacenamiento.
- build ocupa aproximadamente 1.492 MB y release 1.338 MB. Contienen entregas, pruebas y artefactos de escritorio que no se consideran prescindibles por su tamaño. storage contiene datos y respaldos protegidos.

## Enfoques

1. Adaptador central en el ERP reutilizando el contrato del facturador: mantiene la independencia de arranque entre aplicaciones, aprovecha los selectores existentes y centraliza validación y errores. Es la elección técnica propuesta por el implementador.
2. Consultar al servidor del facturador: reduce código repetido, pero crea una dependencia de disponibilidad y autenticación entre aplicaciones. No se elige porque el ERP debe funcionar de manera independiente.
3. Copiar llamadas en cada pantalla: aumenta duplicación y diferencias de validación. No se elige.

## Organización conservadora

Inventariar referencias antes de mover. Archivar únicamente materiales históricos identificados, conservando contenido y hashes en una bitácora con origen y destino. La documentación usará docs/_archivo/organizacion-2026-12-11/. Los materiales locales privados solo se trasladarán a un archivo operativo ignorado por Git si se comprueba que no están en uso.

Mantener rutas de código, migraciones, scripts activos, dependencias, configuración, datos de empresas, respaldos, certificados y ejecutables. Tampoco mover carpetas de pruebas con bases, procesos o referencias pendientes. No eliminar recursivamente carpetas. Los metadatos de generación y planificación de herramientas se pueden archivar tras comprobar que no son entradas de ejecución. El catálogo PCGE y el respaldo de migración permanecerán en su ubicación salvo evidencia suficiente para actualizar todas sus referencias.

Documentar el mapa de carpetas y actualizar enlaces afectados. No se promete liberar espacio borrando instalaciones o respaldos. No se borran datos contables.

## Consulta RUC

Crear un adaptador de nombre neutral con host HTTPS fijo dniruc.apisperu.com, autenticación en cabecera, rechazo de redirecciones, tiempo máximo y errores controlados. Reutilizar la credencial del archivo local del facturador copiando solo la variable necesaria al .env ignorado del ERP. No leer archivos de la otra aplicación durante la ejecución del ERP.

Validar formato, dígito y coincidencia exacta entre el RUC solicitado y la respuesta; exigir razón social y preservar estado, condición y dirección reales. Un estado o condición ausentes se representan como DESCONOCIDO en el contrato, el modelo de anexos y sus consumidores, y no se convierten en ACTIVO/HABIDO. No inventar direcciones ni agentes tributarios.

Reutilizar el directorio persistente de la empresa y permitir actualización explícita. Diferenciar visualmente directorio local sin verificación actual y consulta externa; los registros heredados pudieron haberse creado con el servicio anterior y no se consideran verificados. Las respuestas de otra empresa o documento que lleguen tarde no completan el formulario actual. Proteger la cuota reutilizando datos persistentes y evitando consultas automáticas masivas.

Separar consulta informativa y guardado de anexos: propuestas y alta de empresa solo consultan; los selectores que necesitan un anexo mantienen el guardado autorizado dentro de la empresa activa. El guardado exige los mismos roles que el POST de anexos, no solo membresía. Un fallo de persistencia no se anuncia como guardado correcto. La consulta real nunca usa los anexos de demostración como caché persistente. No se crean tablas ni archivos de datos de empresa.

Respetar el rol elegido en clientes/proveedores. En propuestas agregar una acción junto al RUC para abrir una ficha, sin modificar el documento original ni sus importes. En alta de empresa completar razón social y dirección sin sobrescribir una edición posterior. El endpoint de alta debe permitir consultar antes de tener empresa creada, con autenticación y los permisos de alta vigentes; las demás consultas conservan membresía sobre la empresa activa.

## Tipo de cambio

La documentación pública describe un servicio separado en tipocambio.apisperu.com con un token generado para tipo de cambio. No enviar la credencial RUC a ese host. Preparar variable local separada y acción de consulta por fecha y fuente; sin credencial, informar que falta configurarla y conservar el registro manual.

Validar fecha real, fuente, moneda USD y valores positivos finitos de compra/venta. Mostrar y conservar la fecha devuelta por el servicio. Guardar únicamente por acción explícita en la tabla existente. Las otras pantallas continúan leyendo valores persistidos. Los errores de PostgreSQL no se ocultan con tasas de demostración; los datos en memoria quedan limitados a pruebas explícitas.

Contrato comprobado antes de implementar: /api/v1/sunat?date=YYYY-MM-DD y /api/v1/sbs?date=YYYY-MM-DD; autenticación Bearer; respuesta con success, date, source, rates.USD.buy y rates.USD.sell. No consultar fechas distintas ni cambiar la fecha contable automáticamente.

## Verificación y entrega

- Probar éxito, RUC distinto, respuesta incompleta, documento inválido, autenticación, cuota, demora y falta de conexión. Ningún fallo genera identidades ficticias ni muestra secretos.
- Probar consulta informativa sin escrituras, guardado por empresa, rol cliente/proveedor y rechazo de resultados obsoletos.
- Probar TC con fechas y valores inválidos, fuente y fecha de respuesta, ausencia de token y fallo de persistencia.
- Completar la línea base de tipos, compilación y regresión antes de mover archivos; repetir después y ejecutar las comprobaciones reales disponibles en bases de prueba. Registrar bloqueos sin declarar fases del plan terminadas.
- Comprobar la credencial con una consulta real al RUC público de SUNAT; sin pruebas que modifiquen empresas de producción.
- Revisar nombres y textos, archivos ocultos e historial disponible de README conforme a AGENTS.md. No reescribir historial.
- Commit descriptivo neutral y push a origin/main, excluyendo secretos, datos locales y el cambio previo del usuario.

## Límites y pendientes

No se certifican las fases B2, D o E ni se cambia la arquitectura de almacenamiento. La consulta real de TC depende de su credencial propia: la revisión encontró solo la credencial RUC. No se instalarán dependencias nuevas si las existentes resuelven el contrato. Las decisiones de implementación y ubicación exacta de archivos corresponden al implementador dentro de este alcance.

Referencias: [servicio RUC](https://apisperu.com/servicios/dniruc), [documentación de TC](https://tipocambio.apisperu.com/doc), [plan vigente](../../engineering/PLAN_IMPLEMENTACION.md).


## Lista concreta de movimientos propuestos

Las búsquedas en código, scripts, configuración de compilación, CI y documentación operativa no encontraron referencias de ejecución a estos cuatro archivos. Se conservarán sus bytes y se verificarán sus hashes antes y después:

| Origen | Destino bajo docs/_archivo/organizacion-2026-12-11/ |
|---|---|
| metadata.json | metadatos-generacion.json |
| bun.lock | bun.lock (archivo histórico; npm usa package-lock.json) |
| .aistudio/artifacts/brain/09abf4a1-fe0c-42dc-bd5c-4fe6a3b83d6b/implementation_plan.md | plan-generacion.md |
| .aistudio/artifacts/brain/09abf4a1-fe0c-42dc-bd5c-4fe6a3b83d6b/implementation_plan.md.metadata.json | plan-generacion.metadata.json |

El resto de carpetas y archivos se conserva. La bitácora final incluirá las huellas y un mapa que distingue código, documentación, instalación, salidas generadas y almacenamiento operativo.
