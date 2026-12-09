import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../config/database';
import { generarLibroInventariosActivos } from '../services/librosInventariosActivos';
import { activosFijosService } from '../services/activosFijosService';
import { kardexService } from '../services/kardexService';
import { prorrataIgvService } from '../services/prorrataIgvService';
import { empresaRepository } from '../repositories/empresaRepository';

export const activosKardexRoutes = Router();

const base = '/empresas/:empresaId';
const periodoMensual = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Seleccione un mes contable válido.');
const fecha = z.iso.date();
const cuenta = z.string().trim().regex(/^\d{2,20}$/);
const texto = (max: number) => z.string().trim().min(1).max(max);
const activoInput = z.object({
  codigoActivo: texto(50), descripcion: texto(255),
  categoria: z.enum(['EDIFICIOS','VEHICULOS','MAQUINARIA','EQUIPOS_COMPUTO','MUEBLES_ENSERES','OTROS']),
  fechaAdquisicion: fecha, fechaInicioUso: fecha, moneda: z.enum(['PEN','USD']),
  valorAdquisicion: z.number().min(0.01).max(999999999999.99), tipoCambio: z.number().positive().max(9999).optional(),
  vidaUtilMesesFinanciera: z.number().int().min(1).max(1200), tasaDepreciacionTributariaAnual: z.number().min(0).max(100).optional(),
  marca: texto(80).optional(), modelo: texto(80).optional(), seriePlaca: texto(80).optional()
});
const productoInput = z.object({
  codigoProducto: texto(50), descripcion: texto(255), unidadMedidaSUNAT: z.string().trim().regex(/^[A-Z0-9]{1,3}$/),
  tipoExistenciaSUNAT: z.string().regex(/^\d{2}$/), establecimiento: z.string().regex(/^\d{4}$/),
  cuentaExistenciasPCGE: cuenta.regex(/^2\d/), cuentaCostoVentasPCGE: cuenta.regex(/^69/)
});
const movimientoInput = z.object({
  productoId: z.uuid(), periodo: periodoMensual, fecha,
  tipoOperacionSUNAT: z.enum(['01','02','05','06','10','16','28']),
  sentidoAjuste: z.enum(['ENTRADA','SALIDA']).optional(),
  cantidad: z.number().min(0.0001).max(9999999999), costoUnitario: z.number().min(0).max(9999999999).optional(),
  tipoComprobanteSUNAT: z.string().regex(/^\d{2}$/).optional(),
  serieComprobante: texto(10).optional(), numeroComprobante: texto(20).optional(), glosa: texto(255).optional()
}).superRefine((data, ctx) => {
  if (['01','02','05','06'].includes(data.tipoOperacionSUNAT) && (!data.tipoComprobanteSUNAT || data.tipoComprobanteSUNAT === '00' || !data.serieComprobante || !data.numeroComprobante)) {
    ctx.addIssue({ code:'custom', message:'Indique el tipo, la serie y el número del documento.' });
  }
  if (['10','16','28'].includes(data.tipoOperacionSUNAT) && !data.glosa) {
    ctx.addIssue({ code:'custom', message:'Indique el sustento del movimiento.' });
  }
});

function manejar(handler: (req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    if (!db.isPostgresConnected()) return res.status(503).json({ error:'No hay conexión con la base de la empresa.' });
    try { await handler(req,res); }
    catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ error:err.issues.map(issue => issue.message).join('. ') });
      if (err.code === '23505') return res.status(409).json({ error:'Ya existe un registro con ese código.' });
      return res.status(err.code && /^[0-9A-Z]{5}$/.test(err.code) ? 500 : 400).json({
        error: err.code && /^[0-9A-Z]{5}$/.test(err.code) ? 'No se pudo completar la operación en la base de datos.' : err.message
      });
    }
  };
}

activosKardexRoutes.get(base+'/activos-fijos', manejar(async (req,res) =>
  res.json(await activosFijosService.listarActivos(req.params.empresaId))));
activosKardexRoutes.post(base+'/activos-fijos', manejar(async (req,res) =>
  res.status(201).json(await activosFijosService.registrarActivo(req.params.empresaId, activoInput.parse(req.body)))));
activosKardexRoutes.get(base+'/activos-fijos/depreciacion', manejar(async (req,res) =>
  res.json(await activosFijosService.calcularDepreciacionPeriodo(req.params.empresaId, periodoMensual.parse(req.query.periodo)))));
activosKardexRoutes.post(base+'/activos-fijos/depreciacion/asiento', manejar(async (req,res) =>
  res.json(await activosFijosService.generarAsientoDepreciacion(req.params.empresaId, periodoMensual.parse(req.body?.periodo), req.user!.id))));

activosKardexRoutes.get(base+'/kardex/productos', manejar(async (req,res) =>
  res.json(await kardexService.listarProductos(req.params.empresaId))));
activosKardexRoutes.post(base+'/kardex/productos', manejar(async (req,res) =>
  res.status(201).json(await kardexService.registrarProducto(req.params.empresaId, productoInput.parse(req.body)))));
activosKardexRoutes.get(base+'/kardex/productos/:productoId', manejar(async (req,res) =>
  res.json(await kardexService.obtenerKardexProducto(req.params.empresaId, req.params.productoId))));
activosKardexRoutes.post(base+'/kardex/movimientos', manejar(async (req,res) =>
  res.status(201).json(await kardexService.registrarMovimiento(req.params.empresaId, movimientoInput.parse(req.body), req.user!.id))));
activosKardexRoutes.post(base+'/kardex/costo-ventas/asiento', manejar(async (req,res) =>
  res.json(await kardexService.generarAsientoCostoVentas(req.params.empresaId, periodoMensual.parse(req.body?.periodo), req.user!.id))));

activosKardexRoutes.get(base+'/libros-inventarios-activos/:formato', manejar(async (req,res) => {
  const formato = z.enum(['7.1','12.1','13.1']).parse(req.params.formato);
  const periodo = formato === '7.1' ? z.string().regex(/^\d{4}$/).parse(req.query.periodo) : periodoMensual.parse(req.query.periodo);
  const empresa = await empresaRepository.obtenerPorId(req.params.empresaId);
  if (!empresa) return res.status(404).json({ error:'Empresa no encontrada.' });
  const libro = await generarLibroInventariosActivos(empresa, formato, periodo);
  return res.attachment(libro.nombre).send(libro.contenido);
}));

// Los formatos impresos se descargan como libros con cabeceras, columnas y totales.
for (const ruta of ['/activos-fijos/ple-71','/kardex/ple-131']) {
  activosKardexRoutes.get(base+ruta, (_req,res) => res.status(410).json({ error:'Descargue el registro desde la ventana del módulo.' }));
}

// PRORRATA DEL CRÉDITO FISCAL IGV
// ============================================================================
activosKardexRoutes.get('/empresas/:empresaId/prorrata-igv', async (req: Request, res: Response) => {
  try {
    const { empresaId } = req.params;
    const periodo = (req.query.periodo as string) || '2026-09';
    const resultado = await prorrataIgvService.calcularProrrata(empresaId, periodo);
    res.json(resultado);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
