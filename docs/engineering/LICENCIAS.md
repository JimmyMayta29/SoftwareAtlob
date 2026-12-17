# Modelo de licencias y evolución comercial

## Distribución administrada por estudio

Preparar una instancia de servidor y una base de control por estudio. Inicializar el titular por un canal privado, emitir la licencia CENTRAL y configurar el aprovisionamiento automático de empresas antes de habilitar el servicio web. La activación comercial se realiza en el servidor. Cada cuenta activa conserva su identidad y sus permisos. El límite comercial corresponde a usuarios, sin cupo de empresas.

Para compilar el servicio Linux x64 ejecutar `node --import tsx desktop/prepare.ts --servidor-linux`. Desplegar el contenido de `build/servidor-linux` con Node.js, permisos de ejecución para los dos conectores y sus rutas en `SIRE_CONNECTOR_BIN` y `LABORAL_SUNAT_BIN`. Mantener el puerto del servicio en la interfaz local del servidor. Verificar la salud de PostgreSQL, el rechazo del alta inicial pública y el acceso numerado antes de distribuir.

Para generar el instalador Windows del estudio, definir `ATLOB_SERVIDOR_HTTPS` durante `npm run dist:win` con el origen del servicio, por ejemplo `https://estudio.example.org`, sin barra final. El instalador queda en `build/entrega-administrada`. El ejecutable utiliza ese destino HTTPS en el puerto 443 y omite el asistente local. Distribuir cada compilación solo al estudio correspondiente. El servidor debe exponer la API, incluido el estado de salud, con un certificado de confianza.

Con licencia firmada, tanto el navegador como el escritorio requieren un número entero desde 1 hasta el máximo contratado. El último ingreso válido sustituye la sesión anterior del número y la de la misma cuenta en cualquier otro número. La siguiente solicitud comprueba el reemplazo. La interfaz activa consulta cada 15 segundos. La sesión sobrevive al cambio de empresa y la renovación. Las tareas en ejecución pueden terminar. Los clientes antiguos deben actualizarse para enviar el número.

## Licencias firmadas disponibles

El emisor de ATLOB genera licencias Ed25519 de 14 días para demo, un mes calendario o un año calendario. La licencia fija la instalación, la modalidad, el máximo de usuarios activos y el intervalo de vigencia. `LOCAL` corresponde al servidor propio del portable. `CENTRAL` corresponde al servidor que comparte la información con el navegador y el cliente de escritorio conectado. Los dos clientes consumen los mismos cupos del estudio central.

1. Inicializar el estudio por un canal privado y consultar su `id` en `/api/licencia/resumen` o en la tabla de control `licencia`.
2. En el equipo del emisor, generar el archivo con `node --import tsx scripts/emitir-licencia.ts UUID MENSUAL CENTRAL 3 privada.pem nueva.lic`. Se acepta `ANUAL` o `DEMO`, `LOCAL` o `CENTRAL` y una fecha ISO UTC de inicio opcional. Excepto al generar licencias, mantener la clave privada fuera del repositorio y de los servidores de clientes.
3. Configurar `LICENCIA_ARCHIVO` y `LICENCIA_CLAVE_PUBLICA` con las rutas de `nueva.lic` y del PEM público. En escritorio, establecerlas en el entorno del proceso que lanza el portable. En servidor, establecerlas en el entorno del servicio. El resumen del ERP muestra el plan y la fecha de vencimiento.
4. Para renovar, reemplazar el archivo por una licencia válida para el mismo UUID. El servidor relee el archivo, por lo que los clientes conservan los datos y sus sesiones. Una instalación vencida conserva las consultas, la descarga de archivos existentes y la generación de respaldos por un administrador. Si una renovación reduce el cupo, el administrador puede desactivar cuentas antes de reanudar las operaciones de escritura.

La emisión y renovación del piloto son manuales. El mismo mecanismo sirve para suscripciones mensuales y anuales cuando se integre un proveedor de cobro. La licencia local controla integridad dentro de una instalación administrada, con la clave pública distribuida por el emisor. Un administrador del sistema operativo controla el binario y su configuración.

## Licencia de evaluación predeterminada

Durante el primer arranque, `setupService.inicializarEstudio()` registra en la misma transacción una fila única en la tabla de control `licencia`:

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `UUID` | Identificador interno de la licencia local. |
| `tipo` | `VARCHAR(20)` | `'EVALUACION'` o `'COMERCIAL'`. Al inicializar una nueva instalación se crea como `'EVALUACION'`. |
| `max_usuarios` | `INTEGER` | Límite máximo de usuarios activos (`is_active = TRUE`) en `usuarios_estudio`. Por defecto `3` en evaluación. |
| `vigente_hasta` | `TIMESTAMPTZ` | Fecha opcional de expiración (`NULL` mientras no aplique vencimiento temporal). |
| `creada_en` | `TIMESTAMPTZ` | Sello de tiempo de creación de la licencia. |

### Reglas operativas vigentes
1. **Validación en servidor:** `licenciaService.puedeCrearUsuario()` y `licenciaService.validarCupoDisponible()` se ejecutan siempre en el servidor bajo bloqueo transaccional (`pg_advisory_xact_lock` + `SELECT ... FOR UPDATE`), tanto al crear un colaborador (`POST /api/usuarios`) como al reactivar un usuario previamente desactivado (`PATCH /api/usuarios/:id/estado`).
2. **Cómputo de usuarios activos:** `licenciaService.usuariosActivos()` contabiliza únicamente cuentas con `is_active = TRUE`. Los usuarios desactivados conservan su trazabilidad histórica en `auditoria`, asientos y planillas sin consumir cupo.
3. **Exclusión de respaldos:** La tabla `licencia` pertenece al ámbito `control` en `registroDatosEmpresa.ts` (`exportar: false`), por lo que nunca se exporta ni sobrescribe al respaldar o restaurar una empresa.
4. **Visibilidad:** El tipo de licencia, los usuarios activos en uso y el máximo permitido se consultan en **Herramientas › Usuarios y permisos** y en **Ayuda › Acerca de**.

## Antecedentes del diseño previo a las licencias firmadas

## 2. Limitación explícita de seguridad del esquema actual

> [!IMPORTANT]
> La validación actual de `licencia` es **estrictamente funcional y local**. Funciona como control operativo para instalaciones de evaluación y organiza la estructura de datos previa a la venta comercial, pero **no constituye una medida criptográfica contra manipulación directa de la base de datos**.

En concreto, quien posea acceso administrativo al motor PostgreSQL local de su PC (por ejemplo mediante el superusuario `postgres`) puede modificar directamente `licencia.max_usuarios`, cambiar `licencia.tipo` o alterar `vigente_hasta` en disco. Esta limitación es deliberada en la etapa actual sin servidor de licencias.

---

## 3. Camino evolutivo previsto (no implementado aún)

Para la comercialización formal y el trabajo colaborativo entre varios equipos, se prevé la siguiente arquitectura en tres etapas:

### Etapa A — Licencia firmada verificable sin conexión (Ed25519)
- **Emisión:** Al adquirir o renovar un plan comercial, el estudio recibe un archivo o bloque de licencia JSON canónico (`instalacionId`, `rucTitular`, `tipo`, `maxUsuarios`, `emitidaEn`, `vigenteHasta`, `funcionalidades`) acompañado de una firma digital **Ed25519** generada con una clave privada custodiada fuera del cliente.
- **Verificación local sin Internet:** El binario de escritorio embebe únicamente la **clave pública Ed25519** de verificación. En el arranque y antes de habilitar altas o reactivaciones de usuarios, `licenciaService` verifica criptográficamente la firma sobre el payload canónico y contrasta una huella no sensible del entorno local. Si alguien edita `max_usuarios` o `tipo` directamente en PostgreSQL, la firma deja de coincidir y el servidor degrada a modo de solo lectura o evaluación básica.
- **Ventaja:** Funciona al 100 % en estudios sin conexión permanente a Internet y protege la integridad de los parámetros de licencia frente a ediciones manuales en la base local.

### Etapa B — Servidor de licencias y activación por equipo
- **Activación y renovación:** Un servicio HTTPS liviano emite y renueva certificados de licencia firmados Ed25519 asociados al titular, registrando activaciones por equipo, transferencias autorizadas de PC (por cambio o formateo de hardware) y revocaciones comerciales.
- **Tolerancia sin conexión:** La aplicación opera localmente con su certificado firmado vigente y solo contacta al servidor de licencias al activar, ampliar cupos de usuarios o renovar períodos vencidos (con ventana de gracia configurable).

### Etapa C — Base centralizada para trabajo multi-PC en red local o nube privada
- **Escenario actual:** Cada PC ejecuta su propio servidor local (`127.0.0.1`) contra su PostgreSQL local con un usuario titular y colaboradores locales.
- **Evolución multi-PC:** Para estudios contables donde varios asistentes y contadores trabajan simultáneamente desde distintas computadoras sobre la misma cartera de empresas:
  1. Se despliega una instancia central de PostgreSQL (en un servidor de red local del estudio o instancia administrada con TLS obligatorio) junto con una única instancia del backend Express/Node detrás de HTTPS.
  2. La licencia firmada reside en el servidor central y gobierna tanto el cupo total de usuarios activos (`max_usuarios`) como las sesiones concurrentes del estudio.
  3. Las estaciones de trabajo se conectan al servidor central autenticado (o mediante el cliente de escritorio en modo cliente remoto autorizado), manteniendo intactas las políticas RLS por empresa (`app.empresa_id`, `app.usuario_id`) y las claves foráneas compuestas sin duplicar bases ni cruzar información entre clientes.

