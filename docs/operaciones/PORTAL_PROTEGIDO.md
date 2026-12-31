# Operación del portal de clientes

Este procedimiento corresponde al modo con certificados de equipo. Para el servicio HTTPS administrado mediante la entrada local, seguir [Acceso comercial por estudio](../engineering/ACCESO_ESTUDIOS.md); ese modo utiliza un selector explícito y conserva el perfil central de concurrencia, licencia y persistencia.

La publicación permanece cerrada. El cliente conectado requiere internet. El instalador local y el portátil quedan fuera de esta distribución.

## 1. Acceso web

Preparar un único proceso de producción por estudio. Configurar PostgreSQL de control y una base por empresa, usuarios sin privilegios de superusuario, almacenamiento persistente cifrado y secretos exclusivos del entorno. Inicializar el estudio por vía privada y emitir la licencia CENTRAL siguiendo [Licencias](../engineering/LICENCIAS.md).

Usar NODE_ENV=production, ATLOB_PILOTO_WEB=1, ALLOW_WEB_UI=1, ATLOB_BLOQUEAR_MEMORIA=1, EMPRESA_STORAGE_ROOT, EMPRESA_DATABASE_PROVISION_URL, LICENCIA_ARCHIVO y LICENCIA_CLAVE_PUBLICA. El servidor requiere WEB_ORIGEN=https://erp.atlobconsultores.com, SSL_KEY_PATH, SSL_CERT_PATH, WEB_CA_EQUIPOS y WEB_EQUIPOS. Guardar claves y registro fuera de dist, con acceso de lectura para el servicio y modificación exclusiva del operador. Comenzar el registro con un arreglo JSON vacío en UTF-8 sin BOM. Mantener las claves privadas de la autoridad y del emisor de licencias fuera del servidor.

El puerto local solo escucha TLS 1.3 en 127.0.0.1. Usar reenvío TCP de capa 4 desde 443 conservando TLS hasta Node. Un proxy que termina TLS o una cabecera con datos del certificado no sirve para este modo. Comprobar que el nombre del certificado de servidor coincide con WEB_ORIGEN. Desactivar la caché de respuestas privadas.

La recuperación es asistida. Verificar identidad por un segundo canal y retirar el equipo anterior. Ejecutar node --import tsx scripts/recuperar-acceso.ts UUID_USUARIO con CONTROL_RECUPERACION_URL del estudio y entrada estándar privada desde un gestor de secretos. El JSON requiere password, semilla Base32 aleatoria nueva de 32 caracteres y codigo TOTP actual como texto. Entregar los factores por canales separados. No introducir secretos en argumentos, archivos de proyecto ni registros. La operación reemplaza ambos factores y revoca sesiones. Probar también el rechazo con código erróneo.

## 2. Licencia y equipos

Emitir un certificado de cliente por usuario y equipo, firmado directamente por la CA de equipos con uso clientAuth. Generar la clave privada en el dispositivo, preferiblemente en TPM sin exportación. La huella identifica un certificado, no demuestra por sí misma que la clave no se copió. Instalar un solo certificado aplicable en Windows para el cliente conectado.

Con WEB_EQUIPOS y WEB_CA_EQUIPOS configurados, usar estos comandos con el certificado público.

```text
node --import tsx scripts/equipo-portal.ts alta equipo.crt UUID_USUARIO UUID_INSTALACION FECHA_ISO_UTC web
node --import tsx scripts/equipo-portal.ts revocar equipo.crt
```

Sustituir web por descarga para autorizar ambos usos. Revocar elimina el acceso en la siguiente solicitud. Usar certificado nuevo al reincorporar un equipo. Para suspender todo el estudio retirar la licencia o vaciar el registro de forma atómica. No reutilizar una clave privada comprometida. Los límites de intentos, el control de repetición TOTP y los permisos de descarga viven en un proceso. Antes de escalar a réplicas se necesita almacenamiento atómico compartido.

## 3. Entrega de Windows

Preparar el certificado de firma de código de Windows con clave protegida. PORTAL_CERT_SHA1 identifica el certificado local para la herramienta de firma. Ejecutar npm run dist:portal. El paquete firmado se genera en build/portal-firmado. Revisar la firma del instalador y del ejecutable instalado, probar con un usuario estándar y comprobar el contenido del archivo asar. No usar dist:win ni dist:portable para el portal.

El servicio de descarga actual requiere Windows y PowerShell. WEB_SETUP es la ruta absoluta al archivo ATLOB-ERP-Web-X.Y.Z-Setup-x64.exe en una carpeta privada de solo lectura, fuera de dist y en el mismo volumen. Fijar WEB_SHA256 y WEB_FIRMANTE_SHA256 con valores hexadecimales en minúsculas, obtenidos de la publicación aprobada y del certificado DER de confianza. No obtener ambos valores de un archivo recibido sin verificar su procedencia.

Mantener WEB_DESCARGAS=0 y VITE_DESCARGAS=0 hasta verificar en un entorno privado la firma, el rechazo de cambios y una descarga e instalación completas. El permiso de 60 segundos se transmite en un POST autenticado y se consume una sola vez. Para activar después de la aprobación se requieren ambas variables en 1 y una nueva compilación del frontend. En la página comercial VITE_PORTAL_ERP permanece en 0 hasta validar el dominio.

## 4. Supervisión y recuperación

Conservar la auditoría del estudio y recoger los eventos JSON de salida del servicio y de las herramientas del operador. Configurar WEB_ALERTAS_URL como receptor HTTPS privado autorizado. Los avisos de TLS, límites de ingreso y errores del servicio se agrupan durante un minuto. Verificar su recepción y vigilar ALERTA_NO_ENTREGADA. No incluir documentos, contraseñas ni tokens en avisos.

Programar y probar respaldos por empresa con AES-256-GCM, guardar una copia externa protegida y separar las claves. Respaldar también la base de control y el registro de equipos por un canal restringido. Comprobar restauración tras reinicio, rechazo de archivos alterados y separación de empresas antes de abrir. Verificar cifrado de los volúmenes y de las conexiones de base de datos fuera de la máquina.

## Verificación de salida

Ejecutar npm run test:portal, npm run verify con PostgreSQL descartable, npm audit --omit=dev y npm run build. En un entorno aislado comprobar acceso, renovación, cierre, recuperación, revocación en sesión activa, licencia vencida, certificado inválido, acceso cruzado, descarga autorizada e instalación limpia. Si falla una comprobación mantener cerrado el reenvío TCP. Ocultar el enlace público por sí solo no bloquea solicitudes.
