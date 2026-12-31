# Procedimiento de Actualización, Respaldo y Recuperación — ATLOB ERP

Los comandos PowerShell de este documento corresponden a la instalación LAN en Windows. La configuración del servicio HTTPS administrado se describe en [Acceso comercial por estudio](../engineering/ACCESO_ESTUDIOS.md).

**Objetivos operativos piloto:** `RPO ≤ 24 horas` · `RTO ≤ 60 minutos`  
**Métricas medidas en el equipo servidor (14/11/2026):**
- Generación + verificación SHA-256 real sobre PostgreSQL (`sistema_contable`, RUC `10722364002`): **`666.41 ms`** (`86,637` bytes, `61` archivos verificados).
- Restauración completa verificada en PostgreSQL real (`test_pg_backup_b2.ts`, `RTO`): **< 1 segundo** (meta ≤ 60 minutos).

---

## 1. Política de Respaldos (Alcance y Exclusiones)

El alcance se obtiene exclusivamente de `server/storage/registroDatosEmpresa.ts` y se comprueba contra el catálogo real de PostgreSQL:
- Se respaldan las tablas de empresa, los catálogos y los archivos declarados exportables, junto con la identidad de la empresa. El manifiesto conserva sus cantidades y huellas.
- Se excluyen credenciales y tokens SUNAT, usuarios, roles, membresías, sesiones y demás datos de control declarados no exportables, además de temporales y respaldos recursivos.
- Cada archivo `.atlob.bak` se cifra con **AES-256-GCM** (etiqueta de autenticación de 16 bytes) y verifica hash **SHA-256** de cada archivo en `manifest.json` y del paquete completo (`.sha256`).
- **Únicamente el rol `ADMINISTRADOR`** puede generar o restaurar respaldos desde la interfaz o en el equipo servidor.

---

## 2. Respaldo Diario Automático y Verificación Manual

### Generar y verificar respaldo diario desde PowerShell:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\respaldo-diario.ps1
```
Ubicación de salida: `storage\respaldos\YYYY-MM-DD\<RUC>_<YYYYMMDDHHmmss>.atlob.bak` + archivo `.sha256` + entrada en `storage\respaldos\bitacora-respaldos.json`.

### Verificar un respaldo existente sin restaurarlo:
```powershell
npx tsx scripts/ejecutar-respaldo-cli.ts --verificar "storage\respaldos\2026-11-14\<ARCHIVO>.atlob.bak"
```
Cualquier alteración de 1 bit en el paquete cifrado o en un NDJSON interno es rechazada determinísticamente.

### Copia externa con las mismas exclusiones:
Copiar los paquetes cifrados y verificados a un soporte externo protegido. Conservar las claves por un canal separado. La copia externa mantiene las exclusiones de credenciales SUNAT e identidades; una exportación completa sin filtrar de PostgreSQL no cumple esta política.

---

## 3. Procedimiento de Actualización Segura (Sin Pérdida de Datos)

Para actualizar ATLOB ERP a una nueva versión en el servidor:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\actualizar-sistema.ps1
```
El script ejecuta estrictamente en orden:
1. **Respaldo previo obligatorio** (`respaldo-diario.ps1`); si falla, **aborta** sin tocar nada.
2. Registra el commit estable previo en `storage\instancia\ultimo-commit-estable.txt`.
3. Descarga cambios con `git pull --ff-only` (y ejecuta `npm ci` solo si cambió `package-lock.json`).
4. Detiene **únicamente el PID registrado** en `atlob-lan.pid` (`detener-servidor-lan.ps1`).
5. Actualiza los esquemas mediante `actualizarEsquemasInstalacion`, bajo mantenimiento exclusivo: comprueba primero las migraciones previas y después aplica las pendientes a control y bases de empresa. Ejecuta también TypeScript (`npm run lint`) y compilación (`npm run build`).
6. Inicia el servidor LAN (`iniciar-servidor-lan.ps1`) y confirma `/api/health`.

---

## 4. Reversión Segura ante Fallos (Rollback sin Destruir Datos Posteriores)

- **Nunca ejecutar `Stop-Process -Name node -Force`** (detendría procesos ajenos al sistema).
- Si una actualización presenta un problema de código o interfaz **y la base de datos no sufrió pérdida**, ejecute:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\actualizar-sistema.ps1 -Rollback
  ```
  Este comando respalda primero el estado actual, detiene solo el PID de ATLOB ERP, revierte **solo los archivos de código** al último commit estable registrado en `ultimo-commit-estable.txt` **sin borrar ni sobrescribir asientos/comprobantes registrados en PostgreSQL**, recompila y reinicia el servicio.
- Si además se produjera corrupción o eliminación accidental en una empresa específica, utilice **Restauración Aislada por Empresa** (`backupEmpresaService.restaurarBackup` desde la UI de Administrador confirmando el RUC exacto de la empresa destino): restaura únicamente esa empresa dentro de una transacción atómica PostgreSQL sin afectar a las demás empresas del estudio.

---

## 5. Recuperación ante Reinicio o Apagado del Equipo Servidor

1. Al encender Windows, el servicio **`postgresql-x64-18`** arranca automáticamente (`StartType: Automatic`).
2. Para iniciar ATLOB ERP en red local ejecute:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\iniciar-servidor-lan.ps1
   ```
3. Toda información confirmada antes del apagado permanece intacta gracias a las transacciones ACID y WAL de PostgreSQL 18.
