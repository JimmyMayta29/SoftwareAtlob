# Acceso comercial por estudio

La edición 1.0.0 usa un solo origen HTTPS. El instalador se genera con `npm run dist:win` y `ATLOB_SERVIDOR_HTTPS` igual al origen público, sin barra final. Si el entorno de compilación conserva módulos auxiliares fuera del proyecto, `ATLOB_BUILD_MODULES` permite señalar su directorio de módulos. El cliente administrado omite la configuración de LAN y de PostgreSQL.

## Operación en el servidor

Cada estudio dispone de una base de control, un rol de conexión sin permisos sobre las otras bases, un rol de aprovisionamiento, un directorio de datos, claves de sesión y de cifrado independientes y su propia licencia. Cada empresa conserva su base. El alta se completa en un proceso privado sin exposición al túnel. Solo se incorpora al acceso comercial tras arrancar con el asistente de configuración bloqueado y comprobar el estado de la licencia.

El túnel entrega las solicitudes a `scripts/entrada-estudios.mjs` en la interfaz de bucle local. `PORT` define la entrada y `ERP_DIRECTORIO` señala un archivo JSON privado montado en solo lectura. El archivo contiene el puerto `principal` y la lista `usuarios`. Por cada cuenta de estudio adicional se incluye un objeto con `correo`, `id` de usuario y `puerto` numérico del proceso local. No se incluyen contraseñas ni claves. Los puestos de un mismo titular comparten una entrada.

El correo selecciona el proceso en el ingreso. En las solicitudes posteriores se utiliza el identificador del titular como pista de enrutamiento. El backend de destino valida el token, la licencia y los permisos. Un identificador desconocido se dirige al proceso principal, donde las firmas de otros estudios se rechazan. Las rutas sin sesión utilizan el servicio principal. No se debe registrar el mismo correo en dos estudios.

Al añadir una cuenta a un estudio adicional, cambiar el correo o retirar el acceso, actualizar el directorio y reiniciar la entrada. Conservar la configuración anterior para reversión. Verificar el acceso, la renovación y el cierre, el rechazo de un puesto excedente y el aislamiento entre bases. No copiar el directorio ni archivos de credenciales al repositorio.

## Alcance de la demostración

La demostración se limita a septiembre de 2026. El mes es fijo, sin fecha de caducidad de la práctica gratuita. Reiniciar o cambiar la fecha del equipo no habilita otros meses. El usuario puede solicitar una licencia por WhatsApp. Las empresas marcadas como demostración también se inicializan con un único período. Las empresas ordinarias conservan su ejercicio completo.

El botón de prueba gratuita abre una simulación local con compras y ventas de mercaderías, asientos y reinicio. No concede una sesión ni acceso a los registros de estudios. Usa datos ficticios y las funciones de generación de asientos del producto. No habilita reportes oficiales, respaldos ni envíos a SUNAT.

## Verificación de entrega

El indicador solicita el registro vigente para la fecha de Lima y consulta SUNAT si falta la cotización de hoy. La consulta es informativa. Si falta publicación y existe una tasa anterior, se ve su fecha de origen. Las respuestas de cuota y de error se distinguen de un registro inexistente. Para ejecutar la prueba del cliente usar `node --import tsx src/api/tipoCambioApi.test.ts`.

La verificación en Windows con un perfil temporal comprueba el primer inicio y la autenticación. La prueba del asistente de principio a fin requiere una instalación de Windows sin la edición previa. Esta versión se distribuye sin firma Authenticode.
