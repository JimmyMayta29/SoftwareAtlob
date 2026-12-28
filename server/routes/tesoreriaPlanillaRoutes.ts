import plameSolRoutes from './plameSolRoutes';
import { Router } from 'express';
import { tesoreriaPlanillaController } from '../controllers/tesoreriaPlanillaController';
import { requireEmpresaMembership } from '../middlewares/auth';

const router = Router();
router.use(plameSolRoutes);

// Cuentas Financieras
router.get('/empresas/:id/cuentas-financieras', tesoreriaPlanillaController.listarCuentas);
router.post('/empresas/:id/cuentas-financieras', tesoreriaPlanillaController.crearCuenta);

// Movimientos de Tesorería
router.get('/empresas/:id/movimientos-tesoreria', tesoreriaPlanillaController.listarMovimientos);
router.post('/empresas/:id/movimientos-tesoreria', tesoreriaPlanillaController.registrarMovimiento);
router.post('/empresas/:id/movimientos-tesoreria/:movimientoId/anular', tesoreriaPlanillaController.anularMovimiento);

// Transferencias
router.post('/empresas/:id/transferencias', tesoreriaPlanillaController.registrarTransferencia);

// Caja Chica
router.get('/empresas/:id/caja-chica', tesoreriaPlanillaController.listarCajasChicas);
router.post('/empresas/:id/caja-chica/apertura', tesoreriaPlanillaController.aperturaCajaChica);
router.get('/empresas/:id/caja-chica/rendiciones', tesoreriaPlanillaController.listarRendicionesCajaChica);
router.post('/empresas/:id/caja-chica/:cajaId/rendiciones', tesoreriaPlanillaController.registrarRendicionCajaChica);
router.post('/empresas/:id/caja-chica/reponer', tesoreriaPlanillaController.reponerCajaChica);

// Extractos y Conciliación Bancaria
router.post('/empresas/:id/extractos', tesoreriaPlanillaController.importarExtracto);
router.get('/empresas/:id/conciliaciones', tesoreriaPlanillaController.obtenerConciliacion);
router.post('/empresas/:id/conciliaciones/conciliar', tesoreriaPlanillaController.conciliarPartida);
router.post('/empresas/:id/conciliaciones/desconciliar', tesoreriaPlanillaController.desconciliarPartida);
router.post('/empresas/:id/conciliaciones/cerrar', tesoreriaPlanillaController.cerrarConciliacion);

// Recibos por Honorarios (4ta Categoría)
router.get('/empresas/:id/laboral-sunat/:tipo', requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']), tesoreriaPlanillaController.listarLaboralSunat);
router.post('/empresas/:id/laboral-sunat/constancia-alta', requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']), tesoreriaPlanillaController.importarConstanciaAlta);
router.post('/empresas/:id/laboral-sunat/:tipo/sincronizar', requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']), tesoreriaPlanillaController.sincronizarLaboralSunat);
router.post('/empresas/:id/laboral-sunat/registros/:registroId/aplicar', requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']), tesoreriaPlanillaController.aplicarTrabajadorSunat);
router.get('/empresas/:id/honorarios', tesoreriaPlanillaController.listarHonorarios);
router.post('/empresas/:id/honorarios', tesoreriaPlanillaController.registrarHonorario);
router.post('/empresas/:id/honorarios/:honorarioId/anular', tesoreriaPlanillaController.anularHonorario);

// Trabajadores (Nómina / T-Registro)
router.get('/empresas/:id/trabajadores', tesoreriaPlanillaController.listarTrabajadores);
router.post('/empresas/:id/trabajadores', tesoreriaPlanillaController.crearTrabajador);
router.put('/empresas/:id/trabajadores/:trabajadorId', tesoreriaPlanillaController.actualizarTrabajador);

// Planillas (PDT 0601 / PLAME / Beneficios Sociales / T-Registro)
router.get('/empresas/:id/planillas', tesoreriaPlanillaController.listarPlanillas);
router.post('/empresas/:id/planillas/calcular', tesoreriaPlanillaController.calcularPlanilla);
router.put('/empresas/:id/planillas/:planillaId/lineas', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']), tesoreriaPlanillaController.actualizarPlanillaLineas);
router.get('/empresas/:id/planillas/:planillaId/propuesta-asiento', tesoreriaPlanillaController.obtenerPropuestaAsientoPlanilla);
router.post('/empresas/:id/planillas/:planillaId/contabilizar', tesoreriaPlanillaController.contabilizarPlanilla);
router.post('/empresas/:id/planillas/:planillaId/anular', tesoreriaPlanillaController.anularPlanilla);
router.get('/empresas/:id/planillas/:planillaId/boletas/:trabajadorId', tesoreriaPlanillaController.consultarBoletaPago);
router.get('/empresas/:id/planillas/:planillaId/validar-plame', tesoreriaPlanillaController.validarPlame);
router.get('/empresas/:id/planillas/:planillaId/exportar-plame', tesoreriaPlanillaController.exportarPlame);

// Gratificaciones, CTS, Liquidación de Beneficios Sociales y T-Registro
router.get('/empresas/:id/planillas/gratificaciones', tesoreriaPlanillaController.listarGratificaciones);
router.post('/empresas/:id/planillas/gratificaciones/calcular', tesoreriaPlanillaController.calcularGratificaciones);
router.post('/empresas/:id/planillas/gratificaciones/contabilizar', tesoreriaPlanillaController.contabilizarGratificaciones);
router.get('/empresas/:id/planillas/cts', tesoreriaPlanillaController.listarCts);
router.post('/empresas/:id/planillas/cts/calcular', tesoreriaPlanillaController.calcularCts);
router.post('/empresas/:id/planillas/cts/contabilizar', tesoreriaPlanillaController.contabilizarCts);
router.get('/empresas/:id/planillas/liquidaciones-beneficios', tesoreriaPlanillaController.listarLiquidacionesBeneficios);
router.post('/empresas/:id/planillas/liquidaciones-beneficios/calcular', tesoreriaPlanillaController.calcularLiquidacionBeneficios);
router.post('/empresas/:id/planillas/original-tr/:reporte', requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']), tesoreriaPlanillaController.descargarOriginalTR);
router.get('/empresas/:id/planillas/exportar-tregistro', requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']), tesoreriaPlanillaController.exportarTRegistro);

// Flujo de Caja
router.get('/empresas/:id/flujo-de-caja', tesoreriaPlanillaController.obtenerFlujoCaja);
router.get('/empresas/:id/flujo-caja-proyectado', tesoreriaPlanillaController.obtenerProyeccionCaja);

export const tesoreriaPlanillaRoutes = router;
