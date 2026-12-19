import {previsualizarDiferenciaCambio,aplicarDiferenciaCambio} from '../services/diferenciaCambioPersistente';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { 
  operacionesController, 
  compraSchema, 
  ventaSchema, 
  notaSchema,
  anularSchema,
  depositoDetraccionSchema,
  aplicacionPagoSchema,
  aplicacionCobranzaSchema,
  previsualizarAsientoSchema,
  anexoSchema,
  importarLoteSchema
} from '../controllers/operacionesController';
import { requireAuth, requireEmpresaMembership } from '../middlewares/auth';
import { validateBody } from '../middlewares/validate';
import { cierreAnualService } from '../services/cierreAnualService';
import { aperturaCierreService } from '../services/aperturaCierreService';
import { asientoService } from '../services/asientoService';
import { db } from '../config/database';
import { successResponse, errorResponse } from '../utils/response';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { asientoController, reabrirPeriodoSchema, ROLES_CIERRE_PERIODO, ROLES_REAPERTURA_PERIODO } from '../controllers/asientoController';

import { leerComprobantesPeriodo } from '../repositories/comprobantesLecturaRepository';

const router = Router();

router.use(requireAuth);
router.use(['/compras/:id', '/ventas/:id', '/comprobantes/:id', '/notas/:id', '/detracciones/:id'], requireEmpresaMembership());

// --------------------------------------------------------------------------
// COMPRAS (RCE)
// --------------------------------------------------------------------------
router.get('/empresas/:id/compras', requireEmpresaMembership(), operacionesController.listarCompras);
router.post('/empresas/:id/compras', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE']), validateBody(compraSchema), operacionesController.crearCompra);
router.post('/empresas/:id/compras/importar-lote', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']), validateBody(importarLoteSchema), operacionesController.importarLoteCompras);
// Cada cliente conserva solo las paginas del periodo visible.
router.get('/empresas/:id/panel-contable', requireEmpresaMembership(), async (req, res) => {
  const { tipo, periodo, versiones = '' } = req.query;
  if ((tipo !== 'COMPRAS' && tipo !== 'VENTAS') || typeof periodo !== 'string' ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) || typeof versiones !== 'string') {
    return errorResponse(res, 'FILTRO_INVALIDO', 400);
  }
  const empresa = req.empresaId!;
  const [tabla, tercero] = tipo === 'COMPRAS'
    ? ['comprobantes_compra', 'proveedor_id'] : ['comprobantes_venta', 'cliente_id'];
  try {
    const previas = versiones.split(',');
    const { rows } = await db.query(`
      WITH orden AS (
        SELECT c.id, c.xmin::text AS v, a.xmin::text AS av,
          row_number() OVER (ORDER BY c.fecha_contable,c.serie,c.numero,c.id) AS fila
        FROM ${tabla} c JOIN periodos p ON p.empresa_id=c.empresa_id AND p.id=c.periodo_id
        JOIN anexos a ON a.empresa_id=c.empresa_id AND a.id=c.${tercero}
        WHERE c.empresa_id=$1 AND p.codigo_periodo=$2 AND c.estado='REGISTRADO'
      ), bloques AS (
        SELECT (fila-1)/250 AS pagina, array_agg(id ORDER BY fila) AS ids,
          md5(string_agg(id::text||':'||v||':'||av,',' ORDER BY fila)) AS version
        FROM orden GROUP BY 1
      )
      SELECT version, CASE WHEN version IS DISTINCT FROM ($3::text[])[pagina::int+1] THEN ids END AS ids
      FROM bloques ORDER BY pagina`, [empresa, periodo, previas]);
    const ids = rows.flatMap(r => r.ids || []);
    const cambios = ids.length ? await leerComprobantesPeriodo(empresa, tipo, periodo, ids) : [];
    const porId = new Map(cambios.map(c => [c.id, c]));
    if (cambios.length !== ids.length || cambios.some(c => c.estado !== 'REGISTRADO')) {
      return errorResponse(res, 'PERIODO_EN_ACTUALIZACION', 409);
    }
    return successResponse(res, rows.map(r => ({
      version: r.version, items: r.ids?.map((id: string) => porId.get(id))
    })));
  } catch {
    return errorResponse(res, 'PANEL_NO_DISPONIBLE', 503);
  }
});

router.get('/empresas/:id/registro-compras', requireEmpresaMembership(), operacionesController.obtenerRegistroCompras);

router.get('/compras/:id', operacionesController.obtenerCompra);
router.put('/compras/:id', validateBody(compraSchema.partial()), operacionesController.actualizarCompra);
router.delete('/compras/:id', operacionesController.eliminarCompra);
router.post('/compras/:id/registrar', operacionesController.registrarBorradorCompra);
router.post('/compras/:id/anular', validateBody(anularSchema), operacionesController.anularCompra);
router.post('/compras/:id/duplicar', operacionesController.duplicarCompra);

// --------------------------------------------------------------------------
// VENTAS (RVIE)
// --------------------------------------------------------------------------
router.get('/empresas/:id/ventas', requireEmpresaMembership(), operacionesController.listarVentas);
router.post('/empresas/:id/ventas', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE']), validateBody(ventaSchema), operacionesController.crearVenta);
router.post('/empresas/:id/ventas/importar-lote', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']), validateBody(importarLoteSchema), operacionesController.importarLoteVentas);
router.get('/empresas/:id/registro-ventas', requireEmpresaMembership(), operacionesController.obtenerRegistroVentas);

router.get('/ventas/:id', operacionesController.obtenerVenta);
router.put('/ventas/:id', validateBody(ventaSchema.partial()), operacionesController.actualizarVenta);
router.delete('/ventas/:id', operacionesController.eliminarVenta);
router.post('/ventas/:id/registrar', operacionesController.registrarBorradorVenta);
router.post('/ventas/:id/anular', validateBody(anularSchema), operacionesController.anularVenta);
router.post('/ventas/:id/duplicar', operacionesController.duplicarVenta);

// --------------------------------------------------------------------------
// PREVISUALIZACIÓN CONTABLE
// --------------------------------------------------------------------------
router.post('/empresas/:id/contabilizacion/previsualizar', requireEmpresaMembership(), validateBody(previsualizarAsientoSchema), operacionesController.previsualizarAsiento);

// --------------------------------------------------------------------------
// NOTAS DE CRÉDITO Y DÉBITO
// --------------------------------------------------------------------------
router.post('/comprobantes/:id/nota-credito', validateBody(notaSchema), operacionesController.aplicarNota);
router.post('/comprobantes/:id/nota-debito', validateBody(notaSchema), operacionesController.aplicarNota);
router.post('/notas/:id/anular', validateBody(anularSchema), operacionesController.anularNota);

// --------------------------------------------------------------------------
// CARTERA CxP / CxC, SALDOS Y ESTADOS DE CUENTA
// --------------------------------------------------------------------------
router.get('/empresas/:id/cuentas-por-pagar', requireEmpresaMembership(), operacionesController.listarCxP);
router.get('/empresas/:id/cuentas-por-cobrar', requireEmpresaMembership(), operacionesController.listarCxC);
router.get('/empresas/:id/antiguedad-de-saldos', requireEmpresaMembership(), operacionesController.reporteAntiguedad);
router.get('/empresas/:id/antiguedad-saldos', requireEmpresaMembership(), operacionesController.reporteAntiguedad); // Alias
router.get('/empresas/:id/estado-de-cuenta/:anexoId', requireEmpresaMembership(), operacionesController.obtenerEstadoCuenta);

router.post('/empresas/:id/aplicaciones-pago', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE']), validateBody(aplicacionPagoSchema), operacionesController.aplicarPago);
router.post('/empresas/:id/aplicaciones-cobranza', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE']), validateBody(aplicacionCobranzaSchema), operacionesController.aplicarCobranza);

// --------------------------------------------------------------------------
// ANEXOS (ALTA RÁPIDA & BÚSQUEDA)
// --------------------------------------------------------------------------
router.get('/empresas/:id/anexos', requireEmpresaMembership(), operacionesController.listarAnexos);
router.post('/empresas/:id/anexos', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE']), validateBody(anexoSchema), operacionesController.crearAnexo);

// --------------------------------------------------------------------------
// DETRACCIONES SPOT
// --------------------------------------------------------------------------
router.get('/empresas/:id/detracciones', requireEmpresaMembership(), operacionesController.listarDetraccionesPendientes);
router.post('/detracciones/:id/deposito', validateBody(depositoDetraccionSchema), operacionesController.registrarDepositoDetraccion);

// --------------------------------------------------------------------------
// LIQUIDACIÓN PREVENTIVA IGV Y RENTA
// --------------------------------------------------------------------------
router.get('/empresas/:id/liquidacion-igv', requireEmpresaMembership(), operacionesController.liquidarIGV);

// --------------------------------------------------------------------------
// CONSULTA RUC EN TIEMPO REAL SUNAT (HÍBRIDO POSTGRESQL + SUNAT)
// --------------------------------------------------------------------------
router.get('/empresas/:id/sunat/consulta-ruc/:ruc', requireEmpresaMembership(), operacionesController.consultarRucSunat);
router.post('/empresas/:id/sunat/consulta-ruc/:ruc', requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE']), operacionesController.consultarRucSunat);

// --------------------------------------------------------------------------
// CIERRES Y PERIODOS (FASE C - ENDPOINTS OPERATIVOS)
// --------------------------------------------------------------------------
router.post('/operaciones/cierre/anual-elemento8', async (req, res) => {
  try {
    const empresaId = req.empresaId || req.body.empresaId || (req.user?.empresasPermitidas && req.user.empresasPermitidas[0]);
    if (!empresaId) return errorResponse(res, 'EMPRESA_NO_ESPECIFICADA', 400);
    const anio = parseInt(req.body.anio || '2026', 10);
    const resultado = await cierreAnualService.ejecutarCierreAnual(empresaId, anio, req.user?.id);
    return successResponse(res, resultado, 'Asientos de cierre anual (Elemento 8) generados exitosamente');
  } catch (err: any) {
    return errorResponse(res, sanitizarMensaje(err));
  }
});

function prepararEmpresaPeriodo(req: Request, _res: Response, next: NextFunction) {
  if (!req.empresaId && typeof req.body?.empresaId === 'string') req.empresaId = req.body.empresaId;
  return next();
}

async function resolverPeriodoOperaciones(req: Request, res: Response, next: NextFunction) {
  const codigoPeriodo = req.body?.periodo;
  if (typeof codigoPeriodo !== 'string' || !/^\d{4}-(0\d|1[0-3])$/.test(codigoPeriodo)) {
    return errorResponse(res, 'Seleccione un período contable válido.', 400);
  }
  if (!db.isPostgresConnected()) return errorResponse(res, 'No se pudo consultar el período.', 503);
  try {
    const { rows: [periodo] } = await db.query<{ id: string }>(
      'SELECT id FROM periodos WHERE empresa_id = $1 AND codigo_periodo = $2', [req.empresaId, codigoPeriodo]
    );
    if (!periodo) return errorResponse(res, 'PERIODO_NO_ENCONTRADO', 404);
    req.params.id = periodo.id;
    return next();
  } catch {
    return errorResponse(res, 'No se pudo consultar el período.', 503);
  }
}

router.post('/operaciones/periodos/cerrar', prepararEmpresaPeriodo, requireEmpresaMembership(ROLES_CIERRE_PERIODO), resolverPeriodoOperaciones, asientoController.cerrarPeriodo);
router.post('/operaciones/periodos/reabrir', prepararEmpresaPeriodo, requireEmpresaMembership(ROLES_REAPERTURA_PERIODO), resolverPeriodoOperaciones, validateBody(reabrirPeriodoSchema), asientoController.reabrirPeriodo);

router.get('/operaciones/cierre/diferencia-cambio', requireEmpresaMembership(), async(req,res)=>{
 try { return successResponse(res,await previsualizarDiferenciaCambio(req.empresaId!,String(req.query.periodo||''),req.query.tcCompraCierre?Number(req.query.tcCompraCierre):undefined,req.query.tcVentaCierre?Number(req.query.tcVentaCierre):undefined)); }
 catch(err){return errorResponse(res,sanitizarMensaje(err));}
});
router.post('/operaciones/cierre/diferencia-cambio', prepararEmpresaPeriodo, requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']),async(req,res)=>{
 try{if(!req.user?.id)return errorResponse(res,'USUARIO_REQUERIDO',401);
 return successResponse(res,await aplicarDiferenciaCambio(req.empresaId!,req.body.periodo,Number(req.body.tcCompraCierre),Number(req.body.tcVentaCierre),req.body.huella,req.user.id),'Diferencia de cambio procesada.');}
 catch(err){return errorResponse(res,sanitizarMensaje(err));}
});

const estadoEmisionCpe = {
  disponible: false,
  mensaje: 'La emisión electrónica todavía no está conectada a SUNAT.',
};

router.get('/sunat/cpe/estado', (_req, res) => successResponse(res, estadoEmisionCpe));

router.post('/sunat/cpe/emitir', (_req, res) => {
  return errorResponse(res, `SUNAT_EMISION_NO_IMPLEMENTADA: ${estadoEmisionCpe.mensaje} No se ha enviado ni emitido un comprobante.`, 501);
});

router.post('/sunat/cpe/validar', (_req, res) => {
  return errorResponse(res, 'SUNAT_VALIDACION_NO_IMPLEMENTADA: La consulta de validez todavía no está conectada a SUNAT. No se puede certificar el estado del comprobante.', 501);
});

export const operacionesRoutes = router;
