# Puente local de importación SIRE

Este ejecutable importa la biblioteca externa `sunat-connector`. No contiene su implementación ni escribe archivos de la empresa. Recibe una solicitud JSON por entrada estándar y devuelve el ZIP en base64 por salida estándar. Las credenciales no se pasan por argumentos ni se devuelven en la respuesta.

Desde la raíz del ERP, con Go instalado y el conector en la carpeta hermana indicada en `go.mod`:

```powershell
go -C server/services/sireImportacionConnector mod tidy
go -C server/services/sireImportacionConnector test ./...
go -C server/services/sireImportacionConnector build -o ../../../build/sire-importacion.exe .
```

En Linux o macOS, utilizar `../../../build/sire-importacion` como destino. Si la biblioteca está en otra ubicación, actualizar únicamente el `replace` del módulo del puente con `go mod edit -replace` antes de compilar.

El servidor busca `build/sire-importacion.exe` en Windows o `build/sire-importacion` en otros sistemas, desde su directorio de trabajo. Para instalarlo en otra ubicación, definir `SIRE_CONNECTOR_BIN` en el entorno del servidor con la ruta del ejecutable. Distribuir ese ejecutable junto con la instalación que vaya a usar la sincronización.

La conexión existente de la empresa debe estar guardada en PostgreSQL, en modo real, con RUC, usuario SOL, clave SOL y credenciales de API SIRE. No se invoca `LoginSOL` ni se requiere navegador para descargar propuestas SIRE.

Se permite una descarga simultánea por empresa. Un rechazo de credenciales aplica una espera de 15 minutos en el servidor; esa espera operativa se reinicia al reiniciar el ERP.

Ambos orígenes utilizan `sireImportacionService.analizarArchivoZip`. Los registros permanecen en la revisión previa de la pantalla hasta que el usuario confirme la contabilización; la revisión no se guarda como un lote persistente.

Pruebas de integración del importador, desde la raíz del ERP:

```powershell
node --import tsx server/services/sireImportacionConnector/sincronizacion.test.ts
```
