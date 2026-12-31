import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Las suites de fixtures nunca deben conectarse a una base configurada por el usuario.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
const almacenamientoPruebas = mkdtempSync(join(tmpdir(), 'empresas-prueba-'));
process.once('exit', () => rmSync(almacenamientoPruebas, { recursive: true, force: true }));

interface SuitePrueba {
  name: string;
  path: string;
  args?: string[];
}

const suites: SuitePrueba[] = [
  {name:'Activos desde el Diario y configuración de fichas',path:'src/components/views/ActivosFijosView.dom.test.ts'},
  { name: 'Destino de importaciones SIRE', path: 'server/tests/test_sire_destino.ts' },
  { name: 'Tablas SUNAT por anexo y validación cruzada de códigos', path: 'server/tests/test_tablas_sunat.ts' },
  { name: 'Período contable, navegación y demo guiada', path:'src/components/guia/Guia.test.ts' },
  { name: 'Opciones de comprobantes y detracciones en Chromium',path:'src/components/ui/SelectorEmergente.dom.test.ts' },
  {name:'Libros masivos de inventarios, saldos y aislamiento',path:'server/tests/test_excel_kardex_masivo.ts'},
  {name:'Estados financieros bloqueados ante carga y error',path:'src/components/views/EstadosFinancieros.render.test.ts'},
  {name:'Vigencia de consultas actuales y comparativas',path:'server/tests/test_estado_consulta_reportes.ts'},
  {name:'Bordes de totales y estructura patrimonial fija',path:'server/tests/test_reportes_totales_patrimonio.ts'},
  {name:'Exportación masiva en segundo plano en Chromium real',path:'server/tests/test_exportacion_reportes_nativa.ts'},
  {name:'Encabezados, ancho horizontal y formulario preliminar',path:'server/tests/test_reportes_encabezados.ts'},
  {name:'Desglose de notas por subcuenta y tercero',path:'src/services/reports/formato_estandar/notasDetalle.test.ts'},
  {name:'Reportes, cartera y notas en Chromium real',path:'src/components/views/ReportesAnalisis.dom.test.ts'},
  {name:'Hoja de trabajo continua y orden de cuentas',path:'server/tests/test_reportes_continuos.ts'},
  {name:'Cartera personalizable: filtros, moneda y totales',path:'server/tests/test_cartera_personalizable.ts'},
  {name:'Contrato API del análisis de cuentas',path:'src/api/analisisCuentasApi.test.ts'},
  {name:'Partidas pendientes por documento',path:'src/components/analisis/filtrarMovimientos.test.ts'},
  {name:'Planilla PDF selectiva y Excel completo; fuente y monocromo',path:'src/services/reports/formato_estandar/planillaReporte.test.ts'},
  {name:'Estado de Cambios en el Patrimonio Neto',path:'server/tests/test_cambios_patrimonio.ts'},
  {name:'Estados y formatos de renta anual',path:'server/tests/test_renta_anual_formato.ts'},
  { name: 'Cabecera contextual sin franja de acciones repetidas', path: 'src/components/desktop/TopBar.render.test.ts' },
  { name: 'Barra local sin operaciones duplicadas', path: 'src/components/ui/BarraHerramientasLocal.test.tsx' },
  { name: 'Foco y navegación del menú en Chromium real', path: 'src/components/ui/MenuAccionesDropdown.dom.test.ts' },
  { name: 'Acciones y navegación de la declaración mensual', path: 'src/components/views/LiquidacionTributariaView.render.test.ts' },
  { name: 'Plan contable: consulta real y acciones disponibles', path: 'src/components/views/PlanCuentasView.render.test.ts' },
  { name: 'Regresiones financieras y versiones de planilla', path: 'server/services/revisionPlanilla.test.ts' },
  { name: 'Vigencia de contexto y solicitudes de planilla', path: 'src/components/planillas/vigenciaPlanilla.test.ts' },
  { name: 'Mapeo compartido de boletas y horas extras históricas', path: 'src/components/planillas/mapearBoletaPlanilla.test.ts' },
  { name: 'Explorador de archivos y estados vacíos', path: 'src/components/planillas/ExploradorArchivos.test.tsx' },
  { name: 'Exportación desde planilla guardada, revisión y ZIP', path: 'server/services/exportacionPlanillaGuardada.test.ts' },
  { name: 'Estructuras PLAME y desgloses de jornada', path: 'server/services/formatosPlame.test.ts' },
  { name: 'Catálogo real de archivos y bytes individuales', path: 'src/components/planillas/archivosPlame.test.ts' },
  { name: 'Generación sin cálculo y respuesta tardía', path: 'src/components/planillas/generarPlanillaGuardada.test.ts' },
  { name: 'Tabla mensual única y estados de carga', path: 'src/components/planillas/DetallePlanillaMensual.test.tsx' },
  { name: 'Columnas fijas y totales de la planilla mensual', path: 'src/components/planillas/columnasPlanilla.test.ts' },
  { name: 'Edición de planilla sin pérdida de desgloses', path: 'src/components/planillas/borradorPlanilla.test.ts' },
  { name: 'Conceptos mensuales separados y calendario de planilla', path: 'server/services/conceptosPlanillaMensual.test.ts' },
  { name: 'Planilla mensual, contrato y conservación del desglose', path: 'server/services/planillaMensual.test.ts' },
  { name: 'Autorización HTTP de consultas informativas', path: 'server/tests/test_consultas_http.ts' },
  { name: 'Consulta RUC real y persistencia de anexos', path: 'server/services/consultaContribuyente.test.ts' },
  { name: 'Consulta de cotizaciones y persistencia estricta', path: 'server/services/consultaTipoCambio.test.ts' },
  { name: 'Contrato HTTP del cliente de tipo de cambio', path: 'src/api/tipoCambioApi.test.ts' },
  { name: 'Proyección de caja con saldos y vencimientos', path: 'server/services/tesoreriaProyeccion.test.ts' },
  { name: 'XML: validación y rechazo de fallos de persistencia', path: 'server/services/xmlImportService.test.ts' },
  { name: 'Importación del Libro Diario 5.1', path: 'server/services/importarDiario.test.ts' },
  { name: 'Lectura de respaldos contables ZIP y DBF', path: 'server/services/leerRespaldoDiario.test.ts' },
  { name: 'Tablas laborales y recibos pendientes de revisión', path: 'src/components/planillas/registrosLaborales.test.ts' },
  { name: 'Escritorio: entorno, configuración y espera de descargas', path: 'desktop/desktop-config.test.cjs' },
  { name: 'Compatibilidad del menú T-Registro', path: 'desktop/laboral-connector-build.test.ts' },
  { name: 'Constancias PDF de alta T-Registro', path: 'server/services/constanciaAltaService.test.ts' },
  { name: 'Recuperación de sincronización automática laboral', path: 'src/components/planillas/estadoSincronizacionLaboral.test.ts' },
  { name: 'Boleta R08: vista previa y conceptos compartidos con PDF', path: 'src/components/planillas/BoletaPagoR08.test.tsx' },
  { name: 'Sesión del cliente y renovación concurrente', path: 'src/api/session.test.ts' },
  { name: 'Contexto SQL de empresa y usuario', path: 'server/config/database.test.ts' },
  { name: 'Identidad y aislamiento de destinos PostgreSQL automáticos', path: 'server/config/aprovisionarBaseEmpresa.test.ts' },
  { name: 'Construcción civil y revisión de planilla', path: 'server/services/construccionCivil.test.ts' },
  { name: 'Autorización HTTP por empresa y rol', path: 'server/tests/run_tests_acceso.ts' },
  { name: 'Configuración inicial y sesión administrativa', path: 'server/tests/verificar_auth_setup.ts' },
  { name: 'Licencias firmadas con vigencia y modalidad', path: 'server/services/licenciaFirmada.test.ts' },
  { name: 'Fases 1 y 2: Motor Contable & Partida Doble', path: 'server/tests/run_tests.ts' },
  { name: 'Fase 3: Compras, Ventas, CXC/CXP & Tributos', path: 'server/tests/run_tests_fase3.ts' },
  { name: 'Fase 4: Tesorería, Conciliación Bancaria, 4ta & Planilla', path: 'server/tests/run_tests_fase4.ts' },
  { name: 'Fase 5: Libros Oficiales, Balance Comprobación & EEFF', path: 'server/tests/run_tests_fase5.ts' },
  { name: 'Fase 6: Integración SUNAT/SIRE, XML UBL/CDR & PLE', path: 'server/tests/run_tests_fase6.ts' },
  { name: 'Libros electrónicos · revisión y exportación de los 47 formatos', path: 'src/services/reports/registroPle.test.ts' },
  { name: 'Escaneo de secretos en el frontend', path: 'server/tests/test_secretos_frontend.ts' },
  { name: 'Sonda SUNAT de auditoría y respaldo', path: 'server/tests/test_sonda_sunat.ts' },
  { name: 'Fase 7: Seguridad, RBAC, RLS, Envelope Encryption & Auditoría', path: 'server/tests/run_tests_fase7.ts' },
  { name: 'Fase 7B: Navegación por Empresa, Entorno Aislado & Selector Multi-Nivel', path: 'server/tests/run_tests_fase7b.ts' },
  { name: 'Fase 7C-2: Reportes ESTANDAR (Hoja de Trabajo 10 Columnas & Libro Diario)', path: 'server/tests/run_tests_fase7c2.ts' },
  { name: 'Fase 8: Calidad, PostgreSQL, Concurrencia & Property Testing', path: 'server/tests/run_tests_fase8.ts' },
  { name: 'Fase 9: Automatización Tributaria Avanzada, PLAME & SIRE Cierre', path: 'server/tests/run_tests_fase9.ts' },
  { name: 'Fase 10: Auditoría Preventiva, DAOT 3500 & Cierre Anual PCGE', path: 'server/tests/run_tests_fase10.ts' },
  { name: 'Fase 11: Activos Fijos (Libro 7.1), Kardex (Libro 13.1) & Prorrata IGV', path: 'server/tests/run_tests_fase11.ts' },
  { name: 'Fase 13: Comportamiento & Cobertura de Servicios Críticos', path: 'server/tests/run_tests_fase13_cobertura.ts' },
  { name: 'Fase 13: Empresa Demo S.A.C. & Idempotencia', path: 'server/tests/run_tests_fase13_demo.ts' },
  { name: 'Fase 13: Backup y Restauración por Empresa ESTANDAR', path: 'server/tests/run_tests_fase13_backup.ts' },
  { name: 'Remapeo de claves y evidencia de respaldo', path: 'server/storage/remapeoRespaldoEmpresa.test.ts' },
  { name: 'Respaldo por flujo, autenticación y límites', path: 'server/storage/exportarRespaldoFlujo.test.ts' },
  { name: 'Fase 13: Motor de Importación CSV/hoja de cálculo & Rollback', path: 'server/tests/run_tests_fase13_importacion.ts' },
  { name: 'Fase 1: Taxonomía de Menú Propio y Separación 1:1 de Vistas', path: 'server/tests/run_tests_menu_fase1.ts' },
  { name: 'Fase 4 (Tributos): PDT 621, Prorrata IGV, Renta Anual, DAOT, Cronograma y Parámetros', path: 'server/tests/run_tests_fase4_tributos.ts' },
  { name: 'Fase 5 (Planillas): RMV, AFP vs ONP, 5ta Proyectada, Gratificaciones/CTS, Baja Mitad de Mes y PLAME/T-Registro', path: 'server/tests/run_tests_fase5_planillas.ts' },
  { name: 'A3: Fallo estricto NODE_ENV=production sin DATABASE_URL y bloqueo en memoria', path: 'server/tests/test_produccion_sin_db.ts' },
  { name: 'Optimización Visual Normativa: Reportes Uniformes y Vouchers de Escritorio', path: 'server/tests/run_tests_reportes_y_vouchers_normativos.ts' },
  { name: 'Automatización de Asientos, Consolidación Mensual y Cinta de 7 Accesos', path: 'server/tests/run_tests_automatizacion_asientos_y_cinta.ts' },
  { name: 'Identidad de Marca, Login Ágil & Seguridad', path: 'server/tests/test_marca_y_login_seguridad.ts' },
  { name: 'Bloque C: Reportes Unificados, Sin Asteriscos y Paginación Real', path: 'server/tests/test_bloque_c_reportes.ts' },
  { name: 'Bloque B: Plan Contable General Empresarial Completo, Correctoras y Jerarquía', path: 'server/tests/test_bloque_b_plan_contable.ts' },
  { name: 'Bloque A: Subdiarios Personalizables y Registro por Subdiario', path: 'server/tests/test_bloque_a_subdiarios.ts' },
  { name: 'Bloque F: Hallazgos Puntuales de Operatividad y Resiliencia', path: 'server/tests/test_bloque_f_hallazgos.ts' },
  { name: 'Bloque E: Análisis de Cuentas, Auditoría, Cuentas de Control y Antigüedad de Saldos', path: 'server/tests/test_bloque_e_analisis_cuentas.ts' },
  { name: 'Asiento Completo, Reglas Tributarias y Subdiarios Dinámicos', path: 'server/tests/test_asiento_completo_subdiarios.ts' },
  { name: 'Invariancia CRLF / LF y Hashes Históricos en Migraciones', path: 'server/tests/test_migrate_crlf_lf.ts' },
  { name: 'Verificación de Integridad y Trazabilidad de la Matriz de Asientos', path: 'scripts/verificar-matriz.ts' },
  { name: 'Transparencia de Persistencia en Memoria y Respaldos Parciales (M1 + M2)', path: 'server/tests/test_transparencia_persistencia.ts' },
  { name: 'Voucher Libre, Validación Zod, Conteo de Subdiarios y Persistencia', path: 'server/tests/test_voucher_libre_y_subdiarios.ts' },
  { name: 'Conciliación Bancaria V2 (Fase 1: Unitarias y Regresión Pura)', path: 'server/tests/test_conciliacion_v2_fase1.ts', args: ['--solo-unitarias'] },
  { name: 'Conciliación Bancaria V2 (Fase 2: Importación, Perfiles, Seguridad y Clasificador)', path: 'server/tests/test_conciliacion_v2_fase2.ts', args: ['--solo-unitarias'] },
  { name: 'Conciliación Bancaria V2 (Fase 3: Motor de Matching, 1:N, ASIENTO_MANUAL y Desconciliación)', path: 'server/tests/test_conciliacion_v2_fase3.ts', args: ['--solo-unitarias'] },
  { name: 'Conciliación Bancaria V2 (Fase 4: Cartera CxC/CxP, Plantillas, Asientos, Cheques y Control Tributario)', path: 'server/tests/test_conciliacion_v2_fase4.ts', args: ['--solo-unitarias'] },
  { name: 'Conciliación Bancaria V2 (Fase 6: Cierre Inmutable, Reporte Oficial, PLE 1.2 y Auditoría Dual)', path: 'server/tests/test_conciliacion_v2_fase6.ts', args: ['--solo-unitarias'] },
  { name: 'Orden Jerárquico PCGE (6 dígitos) y Cabecera Sticky en Modal de Reportes', path: 'server/tests/test_orden_pcge_y_modal_reporte.ts' }
];

console.log('========================================================================');
console.log('🚀 EJECUTANDO BATERÍA COMPLETA DE PRUEBAS DE CALIDAD (FASES 1 - 13)');
console.log('========================================================================\n');

let totalPassed = 0;
const totalSuites = suites.length;
let totalAssertionsAll = 0;
const resumenSuites: { indice: number; name: string; path: string; aserciones: number; elapsed: string }[] = [];
const startTotal = Date.now();

for (const [idx, suite] of suites.entries()) {
  const start = Date.now();
  const archivoConteo = join(tmpdir(), `atlob_aserciones_${process.pid}_${idx}.txt`);
  rmSync(archivoConteo, { force: true });
  console.log(`▶ [${idx + 1}/${totalSuites}] Ejecutando ${suite.name} (${suite.path})...`);

  const res = spawnSync(
    process.execPath,
    ['--import', 'tsx', '--import', './server/tests/contador_aserciones.ts', suite.path, ...(suite.args ?? [])],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: '',
        EMPRESA_STORAGE_ROOT: join(almacenamientoPruebas, String(idx)),
        ATLOB_ARCHIVO_ASERCIONES: archivoConteo,
      },
      windowsHide: true,
    }
  );

  if (res.status !== 0) {
    rmSync(archivoConteo, { force: true });
    console.error(`❌ [${suite.name}] falló con código ${res.status ?? 1}.`);
    process.exit(1);
  }

  let aserciones = 0;
  if (existsSync(archivoConteo)) {
    aserciones = Number.parseInt(readFileSync(archivoConteo, 'utf8').trim(), 10) || 0;
    rmSync(archivoConteo, { force: true });
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(2);
  console.log(`✅ [${suite.name}] (${suite.path}) completado en ${elapsed}s | aserciones=${aserciones}\n`);
  totalPassed++;
  totalAssertionsAll += aserciones;
  resumenSuites.push({ indice: idx + 1, name: suite.name, path: suite.path, aserciones, elapsed });
}

const totalTime = ((Date.now() - startTotal) / 1000).toFixed(2);
console.log('========================================================================');
console.log(`📋 INVENTARIO DE TODAS LAS ${totalSuites} SUITES EJECUTADAS (NOMBRE | ARCHIVO | ASERCIONES)`);
console.log('========================================================================');
for (const item of resumenSuites) {
  console.log(
    `${String(item.indice).padStart(2, '0')}. ${item.name} | ${item.path} | aserciones=${item.aserciones} | tiempo=${item.elapsed}s`
  );
}
console.log('========================================================================');
console.log(`🎉 RESUMEN FINAL: ${totalPassed}/${totalSuites} suites completadas con éxito | ${totalAssertionsAll} aserciones totales en ${totalTime}s.`);
console.log('========================================================================');
