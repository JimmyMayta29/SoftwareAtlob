# Publicación de ATLOB ERP para Windows

La descarga pública se gestiona en [ATLOB ERP para Windows](https://erp.atlobconsultores.com/descargar/). El acceso web al ERP apunta a esa página. La ficha comercial de atlobconsultores.com/software/erp/ puede enlazar a la misma dirección sin alojar ejecutables. El instalador del canal tradicional y el MSIX de prueba quedan fuera de la página.

## Alta y reserva del nombre

1. Abrir [Microsoft Store para desarrolladores](https://storedeveloper.microsoft.com/) y elegir la cuenta de empresa gratuita. El titular es una persona natural con negocio. Copiar su nombre legal y domicilio exactamente del documento oficial vigente. ATLOB Consultores es el nombre comercial propuesto para mostrar como editor. La identidad del manifiesto debe coincidir con la que asigne Microsoft.
2. Completar la verificación de Microsoft. Si no hay DUNS se pueden presentar documentos oficiales del negocio. Para la verificación utilizar un correo de trabajo activo del dominio del negocio. Microsoft distingue este correo de la cuenta que inicia sesión y del contacto de soporte. Gmail no se admite en el campo de verificación empresarial.
3. En Aplicaciones y juegos, crear un producto de Windows empaquetado y reservar ATLOB ERP. Elegir la vía MSIX. Copiar la identidad de producto de Partner Center en `build/store/identidad.json`, fuera del historial. Los campos se copian literalmente. StoreId es el identificador de tienda del producto.

```json
{
  "Name": "",
  "Publisher": "",
  "PublisherDisplayName": "",
  "StoreId": ""
}
```

## Empaquetado

Usar Windows x64, Windows SDK con MakeAppx, Node, las dependencias de desarrollo y el cliente administrado de la versión que se va a entregar. Cuando cambie la aplicación, reconstruir el cliente antes del MSIX. En PowerShell se prepara así.

```powershell
$env:ATLOB_SERVIDOR_HTTPS = 'https://erp.atlobconsultores.com'
npm run dist:win
npm run store:test
npm run store:prueba
npm run store:paquete -- build/store/identidad.json
```

El empaquetador revisa la versión, el destino HTTPS y los archivos del cliente. Excluye procesos de servidor local, migraciones y el instalador auxiliar. La versión MSIX reserva el cuarto número para la tienda. Aumentar la versión antes de enviar actualizaciones. El MSIX con PRUEBA-LOCAL en el nombre sirve solo para revisar estructura y contenido. Nunca instalar certificados de prueba en equipos de clientes.

En Partner Center se carga únicamente el MSIX de `build/store/publicacion` con la identidad asignada. Microsoft firma el paquete distribuido por la tienda. Validar mediante un grupo privado o vuelo de prueba cuando esté disponible. Probar instalación, actualización, exportación, cierre de sesión y desinstalación. No desinstalar el cliente anterior sin comprobar el acceso y los archivos locales. Un paquete creado por MakeAppx aún debe pasar la certificación.

## Ficha en español de Perú

**Nombre** ATLOB ERP

**Categoría sugerida** Negocios. Aplicación gratuita con licencia adicional de pago para el trabajo real. Habilitar Perú y declarar los mercados restantes solo cuando se ofrezca soporte.

**Descripción breve**

Gestiona compras, ventas y reportes contables de tus empresas en Perú. Practica con una demo gratuita.

**Descripción**

ATLOB ERP requiere conexión a Internet para acceder al servicio. Puedes practicar gratis con una empresa ficticia y un solo período contable, sin crear una cuenta. Para trabajar con tus empresas necesitas una licencia de pago por usuario contratada con ATLOB Consultores.

Registra compras y ventas, revisa sus asientos y consulta el Libro Diario. Organiza la información por empresa y período, genera reportes y exporta resultados. Ingresa con tu correo, contraseña y número de usuario. El servicio utiliza un servidor administrado por ATLOB.

**Términos de búsqueda** contabilidad, compras, ventas, Libro Diario, Perú, PCGE, reportes.

**Imágenes de escritorio** El material local de esta versión está en `build/store/prueba`. Usar 02-Demo.png y 03-Asiento.png como vistas del producto. 01-Acceso.png muestra el acceso y la opción de práctica gratuita. Ficha.png es el logotipo de 300 × 300. No subir imágenes de estudios reales.

**Soporte** atlobconsultores@gmail.com y [sitio del producto](https://atlobconsultores.com/software/erp/).

**Privacidad** [Aviso de la aplicación](https://erp.atlobconsultores.com/descargar/privacidad.html). Confirmar con el titular la concordancia con los contratos y tratamientos de datos antes del envío.

**Notas para la certificación**

Abrir la aplicación y elegir Probar gratis con una empresa demo. Elegir Compra o Venta, indicar un día de septiembre entre 1 y 30 y una base positiva. Pulsar Contabilizar en demo y verificar el asiento cuadrado. Reiniciar y volver al inicio de sesión. La práctica usa datos ficticios y se reinicia al salir. Las funciones de clientes requieren licencia. Para la evaluación de funciones autenticadas proporcionar en el campo privado de certificación un acceso temporal a un estudio aislado con datos sintéticos. No compartir credenciales reales ni registrar claves en este documento.

**Justificación de runFullTrust** El paquete contiene una aplicación de escritorio Win32 basada en Electron. Requiere ejecutar el proceso de escritorio, usar diálogos nativos para abrir y guardar archivos y conectarse por HTTPS al servicio de ATLOB. No requiere instalar un servicio de base de datos ni obtener privilegios de administrador.

Completar la clasificación de edad y las declaraciones de privacidad, disponibilidad y monetización de acuerdo con la versión presentada. Revisar el contrato y enviar a certificación desde la cuenta autorizada.

## Sitio de descarga

`npm run store:espera` genera la página previa en `build/store/prueba/descargar`. Una vez aprobada y publicada la ficha gratuita, ejecutar `npm run store:web -- build/store/identidad.json`. La tarea comprueba el título público del producto antes de generar la página activa. Si falla, revisar URL, disponibilidad para Perú y título de la ficha.

Al desplegar el portal conservar la carpeta `descargar` dentro de `app/dist`. Para activar el canal, copiar los recursos desde `build/store/publicacion/descargar` y reemplazar index.html al final. Para volver al estado de espera usar los archivos de la carpeta previa. Verificar el botón en un equipo Windows x64 con la descarga oficial. El distintivo aislado utiliza modo directo y se ofrece un enlace alternativo a la ficha de Microsoft.

La aprobación, la firma y el instalador web dependen de Microsoft. No se deshabilitan SmartScreen, controles empresariales ni antivirus.

## Referencias

- [Registro empresarial y verificación](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account?tabs=company)
- [Firma de MSIX](https://learn.microsoft.com/en-us/windows/msix/package/signing-package-overview)
- [Instalador web directo](https://learn.microsoft.com/en-us/windows/apps/distribute-through-store/how-to-use-store-web-installer-for-distribution)
- [Políticas de distribución](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies)
