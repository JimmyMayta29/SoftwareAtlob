import { codigoSunatValido } from '../../shared/catalogoSunat';
import { Request, Response } from 'express';
import { z } from 'zod';
import { tesoreriaService } from '../services/tesoreriaService';
import { conciliacionService } from '../services/conciliacionService';
import { cajaChicaService } from '../services/cajaChicaService';
import { honorariosService } from '../services/honorariosService';
import { laboralSunatService } from '../services/laboralSunatService';
import { planillaService } from '../services/planillaService';
import { successResponse, errorResponse } from '../utils/response';

// ============================================================================
// ESQUEMAS ZOD DE VALIDACIÓN
// ============================================================================
export const cuentaFinancieraSchema = z.object({
  tipo: z.enum(['CAJA', 'BANCO', 'DETRACCIONES_BN']),
  banco: z.string().min(1),
  numero: z.string().min(1),
  moneda: z.enum(['PEN', 'USD']).default('PEN'),
  cuentaContableCodigo: z.string().optional(),
  saldoInicial: z.number().default(0),
  activa: z.boolean().optional().default(true)
});

export const movimientoTesoreriaSchema = z.object({
  periodoId: z.string().min(1),
  cuentaFinancieraId: z.string().min(1),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tipo: z.enum(['INGRESO', 'EGRESO', 'COMISION', 'ITF', 'DEPOSITO_DETRACCION']),
  medioPago: z.string().refine(v=>codigoSunatValido(1,v), 'Seleccione el medio de pago de la tabla 1 del PLE.').default('003'),
  numeroOperacion: z.string().optional(),
  anexoId: z.string().optional(),
  moneda: z.enum(['PEN', 'USD']).default('PEN'),
  tipoCambio: z.number().positive().default(1.0),
  importe: z.number().positive(),
  glosa: z.string().min(1),
  detraccionId: z.string().optional(),
  subdiario: z.string().optional(),
  cuentaContrapartidaCodigo: z.string().optional(),
  tieneRetencion: z.boolean().optional(),
  montoRetencion: z.number().optional(),
  porcentajeRetencion: z.number().optional(),
  esCheque: z.boolean().optional(),
  esDepositoCheque: z.boolean().optional(),
  esAnticipo: z.boolean().optional(),
  diferenciaCambio: z.number().optional(),
  tipoDiferencia: z.enum(['GANANCIA', 'PERDIDA', 'NINGUNA']).optional(),
  aplicaciones: z.array(z.object({
    documentoId: z.string(),
    importeAplicado: z.number().positive()
  })).optional()
}).passthrough();

export const transferenciaSchema = z.object({
  periodoId: z.string().min(1),
  cuentaOrigenId: z.string().min(1),
  cuentaDestinoId: z.string().min(1),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  importeOrigen: z.number().positive(),
  importeDestino: z.number().positive().optional(),
  tipoCambio: z.number().positive().optional(),
  glosa: z.string().min(1)
});

export const extractoImportSchema = z.object({
  nombreArchivo: z.string().min(1),
  lineas: z.array(z.object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    descripcion: z.string(),
    referencia: z.string().optional(),
    monto: z.number(),
    saldo: z.number().optional()
  })).min(1),
  saldoInicial: z.number().optional(),
  saldoFinal: z.number().optional()
});

export const reciboHonorarioSchema = z.object({
  periodoId: z.string().min(1),
  proveedorId: z.string().min(1),
  proveedorNombre: z.string().optional(),
  proveedorRuc: z.string().optional(),
  serie: z.string().min(1).max(10),
  numero: z.string().min(1).max(20),
  fechaEmision: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fechaPago: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  moneda: z.enum(['PEN', 'USD']).default('PEN'),
  tipoCambio: z.number().positive().default(1.0),
  importeBruto: z.number().positive(),
  cuentaGasto: z.string().trim().regex(/^6\d{1,9}$/, 'Seleccione una cuenta de gasto.').default('6321'),
  porcentajeAdmin: z.number().min(0).max(100).optional(),
  glosa: z.string().optional(),
  suspensionCuarta: z.boolean().optional().default(false),
  numeroResolucionSuspension: z.string().optional(),
  vigenciaSuspensionDesde: z.string().optional(),
  vigenciaSuspensionHasta: z.string().optional()
});

export const trabajadorSchema = z.object({
  tipoDocumento: z.string().default('1'),
  numeroDocumento: z.string().min(8).max(15).regex(/^[a-zA-Z0-9]+$/, 'Documento inválido: no use valores enmascarados'),
  nombres: z.string().min(1),
  apellidos: z.string().min(1),
  fechaNacimiento: z.string().optional(),
  direccion: z.string().optional(),
  telefono: z.string().optional(),
  email: z.string().optional(),
  fechaIngreso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fechaCese: z.string().optional(),
  motivoCese: z.string().optional(),
  cargo: z.string().min(1),
  tipoContrato: z.enum(['INDETERMINADO', 'PLAZO_FIJO', 'TIEMPO_PARCIAL', 'SUJETO_MODALIDAD']).optional().default('INDETERMINADO'),
  fechaInicioContrato: z.string().optional(),
  fechaFinContrato: z.string().optional(),
  regimenLaboral: z.enum(['GENERAL', 'MYPE_MICRO', 'MYPE_PEQUENA', 'CONSTRUCCION']).default('GENERAL'),
  construccion: z.object({
    categoria: z.enum(['OPERARIO', 'OFICIAL', 'PEON']),
    regimenGenericoAfp: z.boolean().optional(),
    sctrSaludProveedor: z.enum(['ESSALUD', 'EPS']).optional(),
    sctrPensionProveedor: z.enum(['ONP', 'SEGURO']).optional(),
    hijosEscolaridad: z.number().int().min(0).max(20).optional(),
    sctrSaludPct: z.number().min(0).max(100).optional(),
    sctrPensionPct: z.number().min(0).max(100).optional()
  }).optional(),
  remuneracionesPreviasAnio: z.number().min(0).optional(),
  retencionesPrevias5taAnio: z.number().min(0).optional(),
  sueldoBase: z.number().positive(),
  cargasFamiliares: z.number().int().min(0).optional().default(0),
  tieneAsignacionFamiliar: z.boolean().default(false),
  sistemaPensiones: z.enum(['ONP', 'AFP']),
  afpAdministradora: z.enum(['INTEGRA', 'PRIMA', 'PROFUTURO', 'HABITAT']).optional(),
  afpTipoComision: z.enum(['FLUJO', 'MIXTA']).default('FLUJO'),
  cuspp: z.string().optional(),
  centroCosto: z.string().default('ADMINISTRACION'),
  cuentaBancoSueldo: z.string().regex(/^[0-9 -]*$/).optional(),
  cciSueldo: z.string().regex(/^(?:[0-9]{20})?$/).optional(),
  bancoSueldo: z.string().optional(),
  afiliadoEps: z.boolean().optional().default(false),
  activo: z.boolean().default(true)
});

export const calcularPlanillaSchema = z.object({
  versionEsperada:z.number().int().min(0),
  periodoId: z.string().min(1),
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  novedades: z.array(z.object({
    diasVacaciones: z.number().int().min(0).max(31).optional(),
    diasSubsidioEnfermedad: z.number().int().min(0).max(31).optional(),
    diasSubsidioMaternidad: z.number().int().min(0).max(31).optional(),
    comisiones: z.number().min(0).optional(),
    comisionesEventuales: z.number().min(0).optional(),
    montoFeriadosTrabajados: z.number().min(0).optional(),
    remuneracionVacacional: z.number().min(0).optional(),
    subsidioEnfermedad: z.number().min(0).optional(),
    subsidioMaternidad: z.number().min(0).optional(),
    horasOrdinarias: z.number().min(0).max(360).optional(),
    diasDescanso: z.number().min(0).max(31).optional(),
    diasFeriados: z.number().int().min(0).max(31).optional(),
    pagarBeneficiosCc: z.boolean().optional(),
    diasSuspensionPerfecta: z.number().int().min(0).max(30).optional(),
    trabajadorId: z.string(),
    diasLaborados: z.number().min(0).max(30).optional(),
    horasExtras25: z.number().min(0).optional(),
    horasExtras35: z.number().min(0).optional(),
    horasExtrasMonto: z.number().min(0).optional(),
    diasFaltas: z.number().min(0).optional(),
    minutosTardanza: z.number().min(0).optional(),
    adelantosPrestamos: z.number().min(0).optional(),
    bonificacionesGravadas: z.number().min(0).optional(),
    conceptosNoGravados: z.number().min(0).optional(),
    otrosIngresos: z.number().min(0).optional(),
    otrosDescuentos: z.number().min(0).optional()
  })).optional()
});

export const actualizarPlanillaLineasSchema = z.object({
  versionEsperada:z.number().int().min(1),
  lineas: z.array(z.object({
    revisado: z.boolean().optional(),
    id: z.string().optional(),
    trabajadorId: z.string().optional(),
    diasLaborados: z.number().min(0).max(30).optional(),
    sueldoBasico: z.number().min(0).optional(),
    asignacionFamiliar: z.number().min(0).optional(),
    montoHorasExtras25: z.number().min(0).optional(),
    montoHorasExtras35: z.number().min(0).optional(),
    horasExtras: z.number().min(0).optional(),
    bonificacionesGravadas: z.number().min(0).optional(),
    conceptosNoGravados: z.number().min(0).optional(),
    otrosIngresos: z.number().min(0).optional(),
    descuentoFaltasTardanzas: z.number().min(0).optional(),
    aporteObligatorioPension: z.number().min(0).optional(),
    comisionAfp: z.number().min(0).optional(),
    primaSeguroAfp: z.number().min(0).optional(),
    retencionQuinta: z.number().min(0).optional(),
    adelantosPrestamos: z.number().min(0).optional(),
    otrosDescuentos: z.number().min(0).optional(),
    aporteEssalud: z.number().min(0).optional(),
    centroCosto: z.string().min(1).optional()
  })).min(1, 'Debe enviar al menos una línea de planilla para actualizar')
});

export const contabilizarPlanillaSchema = z.object({
  versionEsperada:z.number().int().min(1),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  subdiario: z.string().min(1).max(10).optional(),
  glosa: z.string().min(3).max(255).optional(),
  lineas: z.array(z.object({
    codigoCuenta: z.string().min(1),
    debe: z.number().min(0),
    haber: z.number().min(0),
    glosa: z.string().optional(),
    centroCostoId: z.string().optional()
  })).min(2).optional()
}).optional();

// ============================================================================
// CONTROLADOR REST
// ============================================================================
export const tesoreriaPlanillaController = {
  // CUENTAS FINANCIERAS
  async listarCuentas(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const cuentas = await tesoreriaService.listarCuentas(empresaId);
      return successResponse(res, cuentas);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async crearCuenta(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const data = cuentaFinancieraSchema.parse(req.body);
      const cuenta = await tesoreriaService.crearCuenta(empresaId, data as any);
      return successResponse(res, cuenta, 'Cuenta financiera creada', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  // MOVIMIENTOS DE TESORERÍA
  async listarMovimientos(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { cuentaFinancieraId, tipo, estado, fechaDesde, fechaHasta, page, limit } = req.query;
      const result = await tesoreriaService.listarMovimientos(empresaId, {
        cuentaFinancieraId: cuentaFinancieraId as string,
        tipo: tipo as string,
        estado: estado as string,
        fechaDesde: fechaDesde as string,
        fechaHasta: fechaHasta as string,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 50
      });
      return successResponse(res, result);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async registrarMovimiento(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const data = movimientoTesoreriaSchema.parse(req.body);
      const mov = await tesoreriaService.registrarMovimiento(empresaId, data as any, userId);
      return successResponse(res, mov, 'Movimiento registrado y contabilizado', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async anularMovimiento(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const movimientoId = req.params.movimientoId;
      const { motivo } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const result = await tesoreriaService.anularMovimiento(empresaId, movimientoId, motivo || 'Anulación solicitada por usuario', userId);
      return successResponse(res, result, 'Movimiento anulado');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  // TRANSFERENCIAS
  async registrarTransferencia(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const data = transferenciaSchema.parse(req.body);
      const transf = await tesoreriaService.registrarTransferencia(empresaId, data, userId);
      return successResponse(res, transf, 'Transferencia registrada exitosamente', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  // CAJA CHICA
  async listarCajasChicas(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const cajas = await cajaChicaService.listarCajas(empresaId);
      return successResponse(res, cajas);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async aperturaCajaChica(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const caja = await cajaChicaService.abrirFondo(empresaId, req.body, userId);
      return successResponse(res, caja, 'Caja chica abierta', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async listarRendicionesCajaChica(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const cajaChicaId = typeof req.query.cajaChicaId === 'string' ? req.query.cajaChicaId : undefined;
      const rendiciones = await cajaChicaService.listarRendiciones(empresaId, cajaChicaId);
      return successResponse(res, rendiciones);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async registrarRendicionCajaChica(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const cajaChicaId = req.params.cajaId;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const rendicion = await cajaChicaService.registrarRendicion(empresaId, cajaChicaId, req.body, userId);
      return successResponse(res, rendicion, 'Rendición registrada', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async reponerCajaChica(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { rendicionId, periodoId } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().parse(req.body.fecha);
      const result = await cajaChicaService.reponerFondo(empresaId, rendicionId, periodoId, userId, fecha);
      return successResponse(res, result, 'Fondo repuesto');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  // EXTRACTOS Y CONCILIACIÓN
  async importarExtracto(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { cuentaFinancieraId } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const data = extractoImportSchema.parse(req.body);
      const extracto = await conciliacionService.importarExtracto(empresaId, cuentaFinancieraId, data, userId);
      return successResponse(res, extracto, 'Extracto bancario importado exitosamente', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async obtenerConciliacion(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { cuentaFinancieraId, periodoId, fechaCorte } = req.query;
      const result = await conciliacionService.obtenerEstadoConciliacion(
        empresaId,
        cuentaFinancieraId as string,
        periodoId as string,
        (fechaCorte as string) || new Date().toISOString().split('T')[0]
      );
      return successResponse(res, result);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async conciliarPartida(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { extractoLineaId, movimientoId } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const result = await conciliacionService.conciliar(empresaId, extractoLineaId, movimientoId, userId);
      return successResponse(res, result);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async desconciliarPartida(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { extractoLineaId } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const result = await conciliacionService.desconciliar(empresaId, extractoLineaId, userId);
      return successResponse(res, result);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async cerrarConciliacion(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { cuentaFinancieraId, periodoId, fechaCorte } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const result = await conciliacionService.cerrarConciliacion(empresaId, cuentaFinancieraId, periodoId, fechaCorte, userId);
      return successResponse(res, result, 'Conciliación del período cerrada');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  // HONORARIOS (4TA CATEGORÍA)
  async listarLaboralSunat(req: Request, res: Response) {
    try {
      const tipo=z.enum(['TREGISTRO','HONORARIOS']).parse(req.params.tipo);
      return successResponse(res,await laboralSunatService.listar(req.params.id,tipo,String(req.query.periodo || '')));
    } catch { return errorResponse(res,'No se pudo leer la descarga laboral. Revise el período y la conexión PostgreSQL.'); }
  },
  async sincronizarLaboralSunat(req: Request, res: Response) {
    try {
      const tipo=z.enum(['TREGISTRO','HONORARIOS']).parse(req.params.tipo);
      return successResponse(res,await laboralSunatService.sincronizar(req.params.id,tipo,String(req.body.periodo || ''),(req as any).user.id));
    } catch(err) {
      const mensajes: Record<string,string>={
        PADRON_INCOMPLETO:'SUNAT no entregó un padrón completo y verificable. No se importaron fichas parciales.',
        CAPTCHA_REQUERIDO:'SUNAT solicita CAPTCHA. Ingrese manualmente al portal SOL y vuelva a intentar después de 10 minutos.',
        CREDENCIALES_RECHAZADAS:'SUNAT rechazó las credenciales SOL. Revise la conexión de la empresa. Reintento disponible en 10 minutos.',
        NAVEGADOR_NO_ENCONTRADO:'Instale Microsoft Edge o Google Chrome para realizar esta consulta SOL.',
        MENU_SOL_NO_CONFIRMADO:'SUNAT no confirmó la apertura del Menú SOL. Revise la disponibilidad del portal.',
        LOGIN_SOL_NO_DISPONIBLE:'No se pudo abrir el acceso SOL. Se reintentará automáticamente.',
        CONSULTA_FALLIDA:'No se pudo descargar desde SUNAT. Revise la red, los permisos SOL y vuelva a intentar después de 10 minutos.',
        RESPUESTA_INVALIDA:'La respuesta SUNAT no pudo validarse. Se conservaron los datos anteriores.',
        RESPUESTA_DUPLICADA:'SUNAT devolvió documentos repetidos. Se conservaron los datos anteriores.'
      };
      const codigo=err instanceof Error ? err.message : '';
      return errorResponse(res,mensajes[codigo] || (/^(CONSULTA_EN_ESPERA|CONEXION_REAL_REQUERIDA|CREDENCIALES_NO_DISPONIBLES|PERIODO_INVALIDO|POSTGRESQL_REQUERIDO)/.test(codigo) ? codigo : 'No se pudo completar la descarga SUNAT.'));
    }
  },
  async aplicarTrabajadorSunat(req: Request, res: Response) {
    try {
      const data=trabajadorSchema.parse(req.body.datos);
      const hash=z.string().regex(/^[a-f0-9]{64}$/).parse(req.body.hash);
      const id=z.string().uuid().parse(req.params.registroId);
      return successResponse(res,await laboralSunatService.aplicarTrabajador(req.params.id,id,hash,data,(req as any).user.id));
    } catch(err) { return errorResponse(res,err instanceof Error ? err.message : 'No se pudo aplicar la ficha revisada.'); }
  },
  async importarConstanciaAlta(req: Request, res: Response) {
    try {
      const base64=z.string().min(1).max(7*1024*1024).regex(/^[A-Za-z0-9+/]+={0,2}$/).parse(req.body.pdfBase64);
      return successResponse(res,await laboralSunatService.importarConstancia(req.params.id,Buffer.from(base64,'base64'),(req as any).user.id),'Constancia importada, pendiente de revisión');
    } catch(err) { return errorResponse(res,err instanceof z.ZodError ? 'Seleccione un PDF válido de hasta 5 MB.' : err instanceof Error ? err.message : 'No se pudo leer la constancia de alta.'); }
  },
  async listarHonorarios(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { fechaDesde, fechaHasta, proveedorId, estado } = req.query;
      const list = await honorariosService.listarRecibos(empresaId, {
        fechaDesde: fechaDesde as string,
        fechaHasta: fechaHasta as string,
        proveedorId: proveedorId as string,
        estado: estado as string
      });
      return successResponse(res, list);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async registrarHonorario(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const data = reciboHonorarioSchema.parse(req.body);
      const registroId=req.body.descargaSunatId ? z.string().uuid().parse(req.body.descargaSunatId) : undefined;
      const recibo = registroId ? await laboralSunatService.conRevisionExclusiva(empresaId,registroId,userId,async()=>{
        const retencionEsperada=await laboralSunatService.validarHonorario(empresaId,
          registroId,z.string().regex(/^[a-f0-9]{64}$/).parse(req.body.descargaSunatHash),data);
        return honorariosService.registrarRecibo(empresaId,{...data,retencionEsperada} as any,userId);
      }) : await honorariosService.registrarRecibo(empresaId,data as any,userId);
      return successResponse(res, recibo, 'Recibo por honorarios registrado y contabilizado', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async anularHonorario(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const id = req.params.honorarioId;
      const { motivo } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const result = await honorariosService.anularRecibo(empresaId, id, motivo || 'Anulación solicitada', userId);
      return successResponse(res, result, 'Recibo por honorarios anulado');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  // TRABAJADORES Y PLANILLAS
  async listarTrabajadores(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userRole = (req as any).user?.role || (req as any).user?.rol || 'ADMINISTRADOR';
      const tienePermiso = userRole === 'ADMINISTRADOR' || userRole === 'ADMIN_ESTUDIO' || userRole === 'RRHH' || req.query.completo === 'true';
      const list = await planillaService.listarTrabajadores(empresaId, tienePermiso, userRole);
      return successResponse(res, list);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async crearTrabajador(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const userRole = (req as any).user?.role || (req as any).user?.rol || 'ADMINISTRADOR';
      const permisos = planillaService.obtenerPermisosPlanilla(userRole);
      if (!permisos.puedeEditarTrabajadoresYProcesar) {
        return errorResponse(res, `ACCESO_DENEGADO_RBAC: El rol ${userRole} no tiene permisos para registrar trabajadores.`, 403);
      }
      const data = trabajadorSchema.parse(req.body);
      const nuevo = await planillaService.crearTrabajador(empresaId, data as any, userId);
      return successResponse(res, nuevo, 'Trabajador registrado en nómina', 201);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async actualizarTrabajador(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const trabajadorId = req.params.trabajadorId;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const userRole = (req as any).user?.role || (req as any).user?.rol || 'ADMINISTRADOR';
      const permisos = planillaService.obtenerPermisosPlanilla(userRole);
      if (!permisos.puedeEditarTrabajadoresYProcesar) {
        return errorResponse(res, `ACCESO_DENEGADO_RBAC: El rol ${userRole} no tiene permisos para modificar fichas de trabajadores.`, 403);
      }
      const validados = trabajadorSchema.partial().parse(req.body);
      const cambios = Object.fromEntries(Object.entries(validados).filter(([campo]) => Object.hasOwn(req.body, campo)));
      const actualizado = await planillaService.actualizarTrabajador(empresaId, trabajadorId, cambios, userId);
      return successResponse(res, actualizado, 'Ficha de trabajador actualizada');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async listarPlanillas(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const mes = req.query.mes as string | undefined;
      if (mes) {
        const p = await planillaService.obtenerPlanillaPorMes(empresaId, mes);
        return successResponse(res, p);
      }
      const list = await planillaService.listarPlanillas(empresaId);
      return successResponse(res, list);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async calcularPlanilla(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const userRole = (req as any).user?.role || (req as any).user?.rol || 'ADMINISTRADOR';
      const permisos = planillaService.obtenerPermisosPlanilla(userRole);
      if (!permisos.puedeEditarTrabajadoresYProcesar) {
        return errorResponse(res, `ACCESO_DENEGADO_RBAC: El rol ${userRole} no tiene permisos para calcular planillas.`, 403);
      }
      const { periodoId, mes, novedades,versionEsperada } = calcularPlanillaSchema.parse(req.body);
      const planilla = await planillaService.calcularPlanilla(empresaId, periodoId, mes, userId, novedades,versionEsperada);
      return successResponse(res, planilla, 'Planilla calculada exitosamente', 200);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async actualizarPlanillaLineas(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const planillaId = req.params.planillaId;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const userRole = (req as any).user?.role || (req as any).user?.rol || 'ADMINISTRADOR';
      const permisos = planillaService.obtenerPermisosPlanilla(userRole);
      if (!permisos.puedeEditarTrabajadoresYProcesar) {
        return errorResponse(res, `ACCESO_DENEGADO_RBAC: El rol ${userRole} no tiene permisos para modificar planillas.`, 403);
      }
      const { lineas,versionEsperada } = actualizarPlanillaLineasSchema.parse(req.body);
      const actualizada = await planillaService.actualizarPlanillaLineas(empresaId, planillaId, lineas, userId,versionEsperada);
      return successResponse(res, actualizada, 'Montos de planilla actualizados exitosamente');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async obtenerPropuestaAsientoPlanilla(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const planillaId = req.params.planillaId;
      const propuesta = await planillaService.generarPropuestaAsientoPlanilla(empresaId, planillaId);
      return successResponse(res, propuesta);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async contabilizarPlanilla(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const planillaId = req.params.planillaId;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const payload = contabilizarPlanillaSchema.parse(req.body);
      const result = await planillaService.contabilizarPlanilla(empresaId, planillaId, userId, payload);
      return successResponse(res, result, 'Planilla contabilizada');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async anularPlanilla(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const planillaId = req.params.planillaId;
      const { motivo,versionEsperada } = z.object({motivo:z.string().min(3),versionEsperada:z.number().int().min(1)}).parse(req.body);
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const result = await planillaService.anularPlanilla(empresaId, planillaId, motivo, userId,versionEsperada);
      return successResponse(res, result, 'Planilla anulada y extornada');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async consultarBoletaPago(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const planillaId = req.params.planillaId;
      const trabajadorId = req.params.trabajadorId;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const userRole = (req as any).user?.role || (req as any).user?.rol || 'ADMINISTRADOR';
      const accion = req.query.descarga === 'true' ? 'DESCARGAR_BOLETA_PAGO' : 'CONSULTAR_BOLETA_PAGO';
      const boleta = await planillaService.consultarBoletaPago(empresaId, planillaId, trabajadorId, userId, userRole, accion);
      return successResponse(res, boleta);
    } catch (err: any) {
      return errorResponse(res, err.message, err.message.includes('ACCESO_DENEGADO') ? 403 : 400);
    }
  },

  async validarPlame(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const planillaId = req.params.planillaId;
      const val = await planillaService.validarEstructuraPlame(empresaId, planillaId);
      return successResponse(res, val);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async exportarPlame(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const planillaId = req.params.planillaId;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const userRole = (req as any).user?.role || (req as any).user?.rol || 'ADMINISTRADOR';
      const version=req.query.version===undefined?undefined:Number(req.query.version);
      if(version!==undefined&&(!Number.isSafeInteger(version)||version<1)) throw new Error('VERSION_PLANILLA_INVALIDA');
      const info = await planillaService.exportarPlame(empresaId, planillaId, userId, userRole,version);
      return successResponse(res, info);
    } catch (err: any) {
      return errorResponse(res, err.message, err.message.includes('ACCESO_DENEGADO') ? 403 : 400);
    }
  },

  async listarGratificaciones(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const periodo = req.query.periodo as string | undefined;
      const list = await planillaService.listarGratificaciones(empresaId, periodo);
      return successResponse(res, list);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async calcularGratificaciones(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { periodo } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const resCalc = await planillaService.calcularGratificaciones(empresaId, periodo || '2026-07', userId);
      return successResponse(res, resCalc, 'Gratificaciones calculadas exitosamente');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async contabilizarGratificaciones(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { periodo } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const resCont = await planillaService.contabilizarGratificaciones(empresaId, periodo || '2026-07', userId);
      return successResponse(res, resCont, 'Gratificaciones contabilizadas');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async listarCts(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const periodo = req.query.periodo as string | undefined;
      const list = await planillaService.listarCts(empresaId, periodo);
      return successResponse(res, list);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async calcularCts(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { periodo } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const resCalc = await planillaService.calcularCts(empresaId, periodo || '2026-05', userId);
      return successResponse(res, resCalc, 'CTS calculada exitosamente');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async contabilizarCts(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { periodo } = req.body;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const resCont = await planillaService.contabilizarCts(empresaId, periodo || '2026-05', userId);
      return successResponse(res, resCont, 'CTS contabilizada');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async listarLiquidacionesBeneficios(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const list = await planillaService.listarLiquidacionesBeneficios(empresaId);
      return successResponse(res, list);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async calcularLiquidacionBeneficios(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const liq = await planillaService.calcularLiquidacionBeneficios(empresaId, req.body, userId);
      return successResponse(res, liq, 'Liquidación de beneficios sociales emitida');
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },

  async descargarOriginalTR(req: Request,res:Response){
    res.setHeader('Cache-Control','no-store');
    if(!planillaService.obtenerPermisosPlanilla(req.userRolEnEmpresa || 'SIN_ACCESO').puedeExportarPlameTRegistro)
      return errorResponse(res,'Sin permiso para exportar T-Registro.',403);
    try {
      const archivo=await laboralSunatService.reporteTR(req.params.id,(req as any).user.id,req.params.reporte);
      return successResponse(res,archivo);
    }catch(e:any){
      const mensaje=String(e.message);
      return errorResponse(res,/^(Pedido pendiente|Reporte no disponible|Consulta SOL en pausa|No se recibió)/.test(mensaje)?mensaje:
        mensaje.startsWith('CONSULTA_EN_ESPERA')?'Hay una consulta en curso.':'No se pudo consultar el reporte en SOL.',400);
    }
  },

  async exportarTRegistro(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const userId = (req as any).user?.id || '00000000-0000-0000-0000-000000000001';
      const userRole = req.userRolEnEmpresa || 'SIN_ACCESO';
      res.setHeader('Cache-Control','no-store');
      const exp = await planillaService.exportarTRegistro(empresaId, userId, userRole);
      return successResponse(res, exp);
    } catch (err: any) {
      return errorResponse(res, err.message, err.message.includes('ACCESO_DENEGADO') ? 403 : 400);
    }
  },

  // FLUJO DE CAJA
  async obtenerFlujoCaja(req: Request, res: Response) {
    try {
      const empresaId = req.params.id;
      const { desde, hasta } = req.query;
      const flujo = await tesoreriaService.obtenerFlujoCaja(empresaId, desde as string, hasta as string);
      return successResponse(res, flujo);
    } catch (err: any) {
      return errorResponse(res, err.message);
    }
  },
  async obtenerProyeccionCaja(req: Request, res: Response) {
    try {
      const moneda = z.enum(['PEN','USD']).default('PEN').parse(req.query.moneda);
      return successResponse(res, await tesoreriaService.obtenerProyeccionCaja(req.params.id, moneda));
    } catch (err: any) { return errorResponse(res, err.message); }
  }
};
