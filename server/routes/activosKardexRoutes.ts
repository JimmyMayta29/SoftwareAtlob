import { codigoSunatValido } from '../../shared/catalogoSunat';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../config/database';
import { generarLibroInventariosActivos } from '../services/librosInventariosActivos';
import { activosFijosService } from '../services/activosFijosService';
import { consultarRegistroActivosDiario } from '../services/registroActivosDiarioService';
import { kardexService } from '../services/kardexService';
import { prorrataIgvService } from '../services/prorrataIgvService';
import { empresaRepository } from '../repositories/empresaRepository';

import { requireEmpresaMembership } from '../middlewares/auth';
import {
  transferir,
  contar,
  reconstruir,
  configurarFicha,
  indicadores,
  detalleMayor,
} from '../services/inventarioOperativo';
import { aplicar, pendientes, proponer } from '../services/documentosInventario';

const responsable = requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']);
export const activosKardexRoutes = Router();

const base = '/empresas/:empresaId';
const periodoMensual = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Seleccione un mes contable válido.');
const fecha = z.iso.date();
const cuenta = z
  .string()
  .trim()
  .regex(/^\d{2,20}$/);
const texto = (max: number) => z.string().trim().min(1).max(max);
const textoOpcional = (max: number) => z.preprocess(
  valor => valor === null || (typeof valor === 'string' && !valor.trim()) ? undefined : valor,
  texto(max).optional(),
);
export const activoInput = z.object({
  codigoActivo: texto(50),
  descripcion: texto(255),
  categoria: z.enum(['EDIFICIOS', 'VEHICULOS', 'MAQUINARIA', 'EQUIPOS_COMPUTO', 'MUEBLES_ENSERES', 'OTROS']),
  fechaAdquisicion: fecha,
  fechaInicioUso: fecha,
  moneda: z.enum(['PEN', 'USD']),
  valorAdquisicion: z.number().min(0.01).max(999999999999.99),
  tipoCambio: z.number().positive().max(9999).optional(),
  vidaUtilMesesFinanciera: z.number().int().min(1).max(1200),
  tasaDepreciacionTributariaAnual: z.number().min(0).max(100).optional(),
  marca: textoOpcional(80),
  modelo: textoOpcional(80),
  seriePlaca: textoOpcional(80),
  cuentaActivoPCGE: cuenta.regex(/^33/).optional(),
  cuentaDepreciacionPCGE: cuenta.regex(/^39/).optional(),
  centroCosto: textoOpcional(50),
  depreciable: z.boolean().optional(),
  depreciacionInicialFinanciera: z.number().nonnegative().max(999999999999.99).optional(),
  depreciacionInicialTributaria: z.number().nonnegative().max(999999999999.99).optional(),
  fechaCorteDepreciacionInicial: fecha.nullable().optional(),
});
const cantidad = z.number().min(0).max(9999999999).multipleOf(0.0001);
const ficha = z
  .object({
    familia: texto(80).optional(),
    barras: texto(60).optional(),
    minimo: cantidad.optional(),
    maximo: cantidad.optional(),
    control: z.enum(['LIBRE', 'LOTE', 'SERIE']).default('LIBRE'),
    presentacion: texto(20).optional(),
    factor: cantidad.positive().optional(),
    proveedor: z
      .string()
      .regex(/^\d{11}$/)
      .optional(),
    codigoExterno: texto(80).optional(),
  })
  .refine(
    (f) =>
      (f.maximo ?? Infinity) >= (f.minimo || 0) &&
      !!f.presentacion === !!f.factor &&
      !!f.proveedor === !!f.codigoExterno,
    'Revise los límites, la presentación con su factor y el RUC con su código externo.',
  );
const traza = { traza: texto(80).optional(), vence: fecha.optional() };
const operacion = z.object({
  productoId: z.uuid(),
  periodo: periodoMensual,
  fecha,
  solicitud: z.uuid(),
  glosa: texto(255),
  ...traza,
});
const productoInput = z.object({
  ficha: ficha.optional(),
  codigoProducto: texto(50),
  descripcion: texto(255),
  unidadMedidaSUNAT: z.string().trim().toUpperCase().refine(v => codigoSunatValido(6, v), 'Unidad no incluida en la tabla 6 PLE.'),
  tipoExistenciaSUNAT: z.string().refine(v => codigoSunatValido(5, v), 'Tipo de existencia ajeno a la tabla 5 PLE.'),
  establecimiento: z.string().regex(/^\d{4}$/),
  cuentaExistenciasPCGE: cuenta.regex(/^2\d/),
  cuentaCostoVentasPCGE: cuenta.regex(/^69/),
});
const movimientoInput = z
  .object({
    ...traza,
    origen: z.uuid().optional(),
    solicitud: z.uuid().optional(),
    tercero: texto(20).optional(),
    linea: z.number().int().positive().max(999999).optional(),
    paquetes: z.boolean().optional(),
    flete: z.number().nonnegative().multipleOf(0.01).optional(),
    ingreso: z.number().nonnegative().multipleOf(0.01).optional(),
    productoId: z.uuid(),
    periodo: periodoMensual,
    fecha,
    tipoOperacionSUNAT: z.enum(['01', '02', '05', '06', '10', '16', '28']),
    sentidoAjuste: z.enum(['ENTRADA', 'SALIDA']).optional(),
    cantidad: z.number().min(0.0001).max(9999999999),
    costoUnitario: z.number().min(0).max(9999999999).optional(),
    tipoComprobanteSUNAT: z.string().refine(v => codigoSunatValido(10, v), 'Revise la tabla 10 del PLE.').optional(),
    serieComprobante: texto(10).optional(),
    numeroComprobante: texto(20).optional(),
    glosa: texto(255).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      ['01', '02', '05', '06'].includes(data.tipoOperacionSUNAT) &&
      (!data.tipoComprobanteSUNAT ||
        data.tipoComprobanteSUNAT === '00' ||
        !data.serieComprobante ||
        !data.numeroComprobante)
    ) {
      ctx.addIssue({ code: 'custom', message: 'Indique el tipo, la serie y el número del documento.' });
    }
    if (['02', '06'].includes(data.tipoOperacionSUNAT) && !/^\d{11}$/.test(data.tercero || ''))
      ctx.addIssue({ code: 'custom', message: 'Indique el RUC del proveedor.' });
    if (['10', '16', '28'].includes(data.tipoOperacionSUNAT) && !data.glosa) {
      ctx.addIssue({ code: 'custom', message: 'Indique el sustento del movimiento.' });
    }
  });

function manejar(handler: (req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    if (!db.isPostgresConnected()) return res.status(503).json({ error: 'No hay conexión con la base de la empresa.' });
    try {
      await handler(req, res);
    } catch (err: any) {
      if (err instanceof z.ZodError)
        return res.status(400).json({ error: err.issues.map((issue) => issue.message).join('. ') });
      if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un registro con ese código.' });
      return res.status(err.code && /^[0-9A-Z]{5}$/.test(err.code) ? 500 : 400).json({
        error:
          err.code && /^[0-9A-Z]{5}$/.test(err.code)
            ? 'No se pudo completar la operación en la base de datos.'
            : err.message,
      });
    }
  };
}

activosKardexRoutes.get(
  base + '/activos-fijos',
  manejar(async (req, res) => res.json(await activosFijosService.listarActivos(req.params.empresaId))),
);
activosKardexRoutes.get(
  base + '/activos-fijos/registro-contable',
  manejar(async (req,res) => res.json(await consultarRegistroActivosDiario(req.params.empresaId,
    z.string().regex(/^\d{4}-(0\d|1[0-3])$/).parse(req.query.periodo)))),
);
activosKardexRoutes.put(
  base + '/activos-fijos/:activoId', responsable,
  manejar(async (req,res) => {
    const { version, ...datos } = activoInput.extend({ version: z.number().int().positive() }).parse(req.body);
    res.json(await activosFijosService.actualizarActivo(req.params.empresaId,z.uuid().parse(req.params.activoId),datos,version,req.user!.id));
  }),
);
activosKardexRoutes.post(
  base + '/activos-fijos',
  manejar(async (req, res) =>
    res.status(201).json(await activosFijosService.registrarActivo(req.params.empresaId, activoInput.parse(req.body))),
  ),
);
activosKardexRoutes.get(
  base + '/activos-fijos/depreciacion',
  manejar(async (req, res) =>
    res.json(
      await activosFijosService.calcularDepreciacionPeriodo(
        req.params.empresaId,
        periodoMensual.parse(req.query.periodo),
      ),
    ),
  ),
);
activosKardexRoutes.post(
  base + '/activos-fijos/depreciacion/asiento',
  manejar(async (req, res) =>
    res.json(
      await activosFijosService.generarAsientoDepreciacion(
        req.params.empresaId,
        periodoMensual.parse(req.body?.periodo),
        req.user!.id,
      ),
    ),
  ),
);

activosKardexRoutes.get(
  base + '/kardex/productos',
  manejar(async (req, res) => res.json(await kardexService.listarProductos(req.params.empresaId))),
);
activosKardexRoutes.post(
  base + '/kardex/productos',
  manejar(async (req, res) =>
    res.status(201).json(await kardexService.registrarProducto(req.params.empresaId, productoInput.parse(req.body))),
  ),
);
activosKardexRoutes.get(
  base + '/kardex/productos/:productoId',
  manejar(async (req, res) =>
    res.json(
      await kardexService.obtenerKardexProducto(
        req.params.empresaId,
        z.uuid().parse(req.params.productoId),
        periodoMensual.optional().parse(req.query.periodo),
        pagina.parse(req.query.pagina),
      ),
    ),
  ),
);
activosKardexRoutes.post(
  base + '/kardex/movimientos',
  manejar(async (req, res) =>
    res
      .status(201)
      .json(
        await kardexService.registrarMovimiento(req.params.empresaId, movimientoInput.parse(req.body), req.user!.id),
      ),
  ),
);
const pagina = z.coerce.number().int().min(1).max(100000).default(1);
const clase = z.enum(['compra', 'venta']);
const ruta = base + '/kardex/';
activosKardexRoutes.get(
  ruta + 'origenes',
  manejar(async (req, res) => {
    const { productoId, tipo, buscar } = z
      .object({ productoId: z.uuid(), tipo: z.enum(['05', '06']), buscar: z.string().max(50).default('') })
      .parse(req.query);
    const { rows } = await db.query(
      `SELECT folio,fecha::text,serie_comprobante serie,numero_comprobante numero,datos->>'traza' traza,
    datos->>'tercero' tercero,cantidad_entrada+cantidad_salida-coalesce(dev.cantidad,0) pendiente
    FROM movimientos_kardex m LEFT JOIN LATERAL (SELECT sum(r.cantidad_entrada+r.cantidad_salida) cantidad
      FROM movimientos_kardex r WHERE r.empresa_id=m.empresa_id AND r.datos->>'origen'=m.folio::text AND NOT (r.datos ? 'anulado')) dev ON true
    WHERE empresa_id=$1 AND producto_id=$2 AND tipo_operacion_sunat=$3 AND NOT (datos ? 'anulado')
      AND cantidad_entrada+cantidad_salida>coalesce(dev.cantidad,0)
      AND concat_ws('-',serie_comprobante,numero_comprobante) ILIKE '%'||$4||'%' ORDER BY fecha DESC,created_at DESC LIMIT 100`,
      [req.params.empresaId, productoId, tipo === '05' ? '01' : '02', buscar],
    );
    res.json(rows);
  }),
);
activosKardexRoutes.get(
  ruta + 'mayor',
  manejar(async (req, res) =>
    res.json(
      await detalleMayor(
        req.params.empresaId,
        periodoMensual.parse(req.query.periodo),
        cuenta.regex(/^2/).parse(req.query.cuenta),
        pagina.parse(req.query.pagina),
      ),
    ),
  ),
);
activosKardexRoutes.get(
  ruta + 'indicadores',
  manejar(async (req, res) =>
    res.json(await indicadores(req.params.empresaId, req.user!.id, periodoMensual.parse(req.query.periodo))),
  ),
);
activosKardexRoutes.post(
  ruta + 'ficha',
  manejar(async (req, res) =>
    res.json(
      await configurarFicha(
        req.params.empresaId,
        req.user!.id,
        z.uuid().parse(req.body.productoId),
        ficha.parse(req.body.ficha),
      ),
    ),
  ),
);
activosKardexRoutes.post(
  ruta + 'transferir',
  manejar(async (req, res) =>
    res.json(
      await transferir(
        req.params.empresaId,
        req.user!.id,
        operacion.extend({ destino: z.uuid(), cantidad: cantidad.positive() }).parse(req.body),
      ),
    ),
  ),
);
activosKardexRoutes.post(
  ruta + 'contar',
  responsable,
  manejar(async (req, res) =>
    res.json(
      await contar(
        req.params.empresaId,
        req.user!.id,
        operacion.extend({ contado: cantidad, esperado: cantidad, costoUnitario: cantidad.optional() }).parse(req.body),
      ),
    ),
  ),
);
activosKardexRoutes.post(
  ruta + 'reconstruir',
  responsable,
  manejar(async (req, res) => {
    const d = z
      .object({ productoId: z.uuid(), periodo: periodoMensual, motivo: texto(255), folio: z.uuid().optional() })
      .parse(req.body);
    res.json(await reconstruir(req.params.empresaId, req.user!.id, d.productoId, d.periodo, d.motivo, d.folio));
  }),
);
activosKardexRoutes.get(
  ruta + 'pendientes',
  manejar(async (req, res) =>
    res.json(
      await pendientes(req.params.empresaId, periodoMensual.parse(req.query.periodo), pagina.parse(req.query.pagina)),
    ),
  ),
);
activosKardexRoutes.get(
  ruta + 'documentos/:clase/:id',
  manejar(async (req, res) =>
    res.json(
      await proponer(req.params.empresaId, req.user!.id, clase.parse(req.params.clase), z.uuid().parse(req.params.id)),
    ),
  ),
);
activosKardexRoutes.post(
  ruta + 'documentos/:clase/:id',
  manejar(async (req, res) => {
    const d = z
      .object({
        periodo: periodoMensual,
        version: texto(128),
        confirmarBorrador: z.boolean().optional(),
        seleccion: z
          .array(z.object({ productoId: z.uuid().optional(), servicio: z.boolean().optional(), ...traza }))
          .min(1)
          .max(500),
      })
      .parse(req.body);
    res.json(
      await aplicar(
        req.params.empresaId,
        req.user!.id,
        clase.parse(req.params.clase),
        z.uuid().parse(req.params.id),
        d.periodo,
        d.version,
        d.seleccion,
        d.confirmarBorrador,
      ),
    );
  }),
);
activosKardexRoutes.post(
  base + '/kardex/costo-ventas/asiento',
  responsable,
  manejar(async (req, res) =>
    res.json(
      await kardexService.generarAsientoCostoVentas(
        req.params.empresaId,
        periodoMensual.parse(req.body?.periodo),
        req.user!.id,
        z.string().max(100000).optional().parse(req.body?.propuesta),
      ),
    ),
  ),
);

activosKardexRoutes.get(
  base + '/libros-inventarios-activos/:formato',
  manejar(async (req, res) => {
    const formato = z.enum(['7.1', '12.1', '13.1']).parse(req.params.formato);
    const periodo =
      formato === '7.1'
        ? z
            .string()
            .regex(/^\d{4}$/)
            .parse(req.query.periodo)
        : periodoMensual.parse(req.query.periodo);
    const empresa = await empresaRepository.obtenerPorId(req.params.empresaId);
    if (!empresa) return res.status(404).json({ error: 'Empresa no encontrada.' });
    const libro = await generarLibroInventariosActivos(empresa, formato, periodo);
    return res.attachment(libro.nombre).send(libro.contenido);
  }),
);

// Los formatos impresos se descargan como libros con cabeceras, columnas y totales.
for (const ruta of ['/activos-fijos/ple-71', '/kardex/ple-131']) {
  activosKardexRoutes.get(base + ruta, (_req, res) =>
    res.status(410).json({ error: 'Descargue el registro desde la ventana del módulo.' }),
  );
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
