# Capacidad observada del ERP compartido

Se usaron dos estudios ficticios, una empresa por estudio, un proceso por estudio y PostgreSQL temporal en memoria en la instancia existente. Sin conexiones a bases de clientes. Se hicieron cuatro rondas por escenario, alternando compras y ventas con lectura simultánea del Libro Diario y pausas de 1,25 segundos. Se comprobaron sesiones distintas, identificación de la empresa, cantidad de asientos, balance, correlativos únicos y descarga incremental sin cambios. El p95 es el tiempo bajo el cual terminó el 95 % de las solicitudes de esa clase.

| Usuarios | Por estudio | Escrituras | Lecturas | p95 escritura | p95 lectura | Duración |
|---:|---:|---:|---:|---:|---:|---:|
| 8 | 4 | 32 | 32 | 1197 ms | 469 ms | 8,7 s |
| 12 | 6 | 48 | 48 | 1316 ms | 556 ms | 10,6 s |
| 16 | 8 | 64 | 64 | 1314 ms | 755 ms | 10,9 s |

Las ventanas de medición limitaron PostgreSQL a 0,60 CPU y el conjunto de procesos de prueba a 0,36 CPU. Durante la preparación se usaron 0,14 y 0,21 respectivamente. Se vigiló memoria disponible, presión de memoria, páginas intercambiadas y CPU de los servicios vecinos. Un arranque se detuvo por presión transitoria. Tras el escenario de ocho usuarios se interrumpió la preparación de un tercer estudio al detectar intercambio de páginas. Por eso los escenarios restantes se hicieron en dos estudios. El mínimo muestreado en esa segunda serie fue de 727504 KiB disponibles.

El límite de 2500 ms se cumplió en las tres ventanas. No se midió el máximo sostenible, la latencia de red del cliente, los tiempos de operaciones reales de Sync o Planillas, la E/S de almacenamiento persistente, períodos grandes, descargas externas ni respaldos concurrentes. No extrapolar a cuatro estudios ni a jornadas completas. Antes de ampliar, observar la carga ordinaria y verificar el saldo y modo de créditos de la instancia.

## Reproducción local

Con PostgreSQL local de pruebas, ejecutar en PowerShell:

```powershell
node --import tsx --test server/tests/test_rendimiento_estudio.ts
$env:TEST_PERFIL_EMPRESA='1'
node --import tsx server/tests/real/test_pg_fase_d_multiusuario.ts
Remove-Item Env:TEST_PERFIL_EMPRESA
```

El perfil usa tres conexiones por empresa. Mantiene las 66 operaciones concurrentes y el umbral de 2500 ms. El perfil original de 25 conexiones queda por defecto. En esta revisión registró p95 de 2597 a 3391 ms y sigue fuera del objetivo.

## Segundo ensayo con cuatro estudios

Tras diferir la carga de Excel hasta la primera exportación y compactar el paquete del servidor de 11 688 138 a 8 765 196 bytes, se levantaron cuatro procesos independientes con una empresa y cuatro sesiones por estudio. Se conservaron los límites de CPU anteriores. PostgreSQL de prueba utilizó un volumen temporal del disco existente en vez de una base en RAM. Los dos cambios impiden atribuir todo el ahorro a la aplicación.

En seis rondas de 16 usuarios se verificaron 48 compras, 48 ventas y 96 lecturas del Libro Diario. Pasaron los controles de balance, empresa, correlativos únicos y actualización incremental. Las bases temporales se retiraron al finalizar.

| Operación | Mediana | p95 | Máximo |
|---|---:|---:|---:|
| Escritura | 664 ms | 2400 ms | 2490 ms |
| Lectura | 413 ms | 764 ms | 819 ms |

La ventana duró 18,59 segundos. El grupo de procesos de aplicación y el generador de carga consumían juntos 350 MiB antes de las rondas y 382 MiB al terminar, según memory.current. La memoria disponible mínima muestreada del servidor fue 682,25 MiB. Se escribieron 78 páginas de intercambio durante la observación. Sync permaneció saludable y Planillas respondió HTTP 200 en las comprobaciones. No se midieron tiempos de operaciones internas de esos servicios.

El PostgreSQL temporal admitía 65 conexiones y usaba 24 MiB de memoria compartida, 1 MiB de trabajo y 16 MiB de mantenimiento. Producción admite 45 conexiones y usa respectivamente 32, 4 y 64 MiB. El muestreo de conexiones se interrumpió tras una lectura inicial de seis, sin registrar el pico. No se cambió la configuración de producción de PostgreSQL. El escenario sirve para un piloto supervisado. Queda pendiente validar el pico con los límites reales y la carga sostenida, incluyendo exportaciones, respaldos y actividad simultánea de los otros servicios.
