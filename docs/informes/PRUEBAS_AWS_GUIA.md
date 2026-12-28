# Despliegue de la guía mensual y concurrencia en AWS

28 de diciembre de 2026 · 17:06 de Lima · revisión `74c0872` · ATLOB ERP 1.0.0

## Resultado

Pasaron las 256 comprobaciones. Las 16 sesiones realizaron 32 compras y 32 ventas con asiento. Cada estudio vio ocho compras y ocho ventas contabilizadas en su empresa. Se rechazaron los 16 accesos a otros estudios y los 16 intentos de consultar un mes inválido. El primer resumen y la primera ronda de cada tipo de contabilización superaron la referencia de 2,5 s. La prueba no establece una capacidad máxima ni garantiza tiempos de producción.

| Operación | Casos correctos | P95 por ronda en ms |
|---|---:|---:|
| Resumen inicial | 16 | 4231 |
| Aislamiento entre estudios | 16 | 447 |
| Compras | 32 | 3914 y 2267 |
| Ventas | 32 | 4096 y 2307 |
| Totales después de contabilizar | 48 | 839, 718 y 846 |
| Mes anterior | 16 | 742 |
| Mes inválido | 16 | 239 |
| Control de calidad | 16 | 1775 |
| Historial PLAME sin datos | 16 | 1585 |
| Alta de productos | 16 | 1001 |
| Registro de compras | 16 | 1713 |
| Registro de ventas | 16 | 1192 |

## Método y límites

En la instancia existente se ejecutaron cuatro servicios ERP de prueba con bases de control separadas, una empresa ficticia por estudio y cuatro puestos con sesiones distintas por estudio. Se usó el mismo servidor de aplicación que se activó en producción. El entorno temporal carecía de acceso a la red externa. Las consultas PLAME verificaron la respuesta vacía. No se usaron credenciales de clientes ni se realizaron trámites ante SUNAT.

Cada ronda lanzó 16 peticiones concurrentes y esperó a que acabaran antes de la siguiente. El P95 por rango superior coincide con el máximo de cada grupo de 16. El ensayo completo duró 229 s, incluidos unos 33 s de operaciones simultáneas. Las peticiones fueron internas a la API, sin el tiempo de internet o de renderizado del cliente.

Los límites conjuntos fueron 0,292 CPU virtuales y 755 MiB para el ERP temporal y PostgreSQL 17. Solo en la base descartable se desactivaron la escritura síncrona y la sincronización a disco. La CPU media del servidor fue del 14,1 %. Los controles externos de memoria cada dos segundos observaron un mínimo de 595 MiB disponibles y una lectura interna puntual registró 583 MiB. Se retiraron los dos contenedores temporales. Dos preparaciones previas se interrumpieron antes de la concurrencia. Se completó la copia del archivo SQL de disparadores y se corrigió el generador de contraseñas de ensayo para respetar la regla de repetición de caracteres.

## Continuidad y entrega

| Servicio | Respuestas HTTP 200 durante el ensayo completo | P95 en ms | Máximo en ms |
|---|---:|---:|---:|
| Sync | 113 de 113 | 1,918 | 8,690 |
| Planillas | 113 de 113 | 3,160 | 26,830 |
| Entrada del ERP | 113 de 113 | 3,776 | 17,064 |

Los controles miden disponibilidad local. No miden la duración de las operaciones de clientes de Sync y Planillas. Durante el despliegue ambos servicios respondieron en otros seis controles cada uno. Se comprobó que solo cambiaron los arranques de los dos servicios web del ERP. Se mantuvo una copia anterior para reversión. Se reutilizaron la instancia, el almacenamiento y las imágenes existentes. No se consultó la factura de AWS.

Se verificaron la página pública, la salud del servicio y las referencias a los nuevos archivos de interfaz por HTTPS. El resumen sin sesión respondió HTTP 401. El instalador local apunta al dominio del ERP. Se verificaron la integridad del contenedor, sus recursos y la coincidencia del código de interfaz. El instalador carece de firma digital. En esta entrega no se ejecutó una instalación desde cero.

| Archivo | SHA-256 |
|---|---|
| Servidor desplegado | `c857b0ddf0b62a9e8dda903c64639605205b1fbd6c3e4c5b1b5cf6b17b60e0a6` |
| ATLOB-ERP-1.0.0-Setup-x64.exe | `12B353799E967F1D181183B9E5E613FE3BABDA9D2919AC7F898256105A186899` |
