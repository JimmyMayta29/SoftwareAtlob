import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { sanitizarMensaje } from '../utils/seguridadDatos';
import { backupEmpresaService, OrigenBackup } from '../services/backupEmpresaService';
import { restaurarEmpresaNueva, vistaPreviaRestauracionNueva } from '../services/trasladoEmpresaService';
import { conTurno } from '../services/turnosEstudio';
import { successResponse, errorResponse } from '../utils/response';
import { leerProgramacionRespaldo, programarRespaldo } from '../services/respaldoProgramadoService';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { cargarRespaldoMultipart, ErrorCargaRespaldo } from '../storage/cargarRespaldoMultipart';

const solicitudVistaPrevia = z.object({ archivoBase64: z.string().min(1).optional(), passwordCifrado: z.string().max(1024).optional() });
const solicitudEmpresaNueva = solicitudVistaPrevia.extend({
  confirmacionRuc: z.string().regex(/^\d{11}$/),
  alias: z.string().regex(/^(?:AUTOMATICA|EMPRESA_DATABASE_URL_[A-Z0-9_]+)$/),
});

function leerArchivoBase64(valor: string) {
  const archivo = Buffer.from(valor, 'base64');
  if (!archivo.length || archivo.toString('base64') !== valor) throw new Error('Seleccione un archivo de respaldo válido.');
  return archivo;
}

async function leerSolicitudRespaldo(req: Request) {
  return req.is('multipart/form-data')
    ? cargarRespaldoMultipart(req)
    : { archivo: undefined, campos: req.body };
}

function responderErrorRespaldo(res: Response, error: unknown, alternativo: string) {
  if (error instanceof ErrorCargaRespaldo) {
    if (error.estado === 413) res.setHeader('Connection', 'close');
    return errorResponse(res, error.message, error.estado);
  }
  return errorResponse(res, sanitizarMensaje(error, alternativo));
}

export const backupEmpresaController = {
  async vistaPreviaEmpresaNueva(req: Request, res: Response) {
    try {
      const { archivo, campos } = await leerSolicitudRespaldo(req);
      const solicitud = solicitudVistaPrevia.safeParse(campos);
      if (!solicitud.success || (!archivo && !solicitud.data.archivoBase64)) return errorResponse(res, 'Seleccione un archivo de respaldo.');
      const { archivoBase64, passwordCifrado } = solicitud.data;
      const datos = await vistaPreviaRestauracionNueva({ archivo: archivo ?? leerArchivoBase64(archivoBase64!), usuarioId: req.user!.id, passwordCifrado });
      return successResponse(res, datos);
    } catch (err) {
      return responderErrorRespaldo(res, err, 'No se pudo revisar el respaldo.');
    }
  },

  async restaurarEmpresaNueva(req: Request, res: Response) {
    try {
      const { archivo, campos } = await leerSolicitudRespaldo(req);
      const solicitud = solicitudEmpresaNueva.safeParse(campos);
      if (!solicitud.success || (!archivo && !solicitud.data.archivoBase64)) {
        return errorResponse(res, 'Seleccione el respaldo y la base de destino, y confirme el RUC.');
      }
      const { archivoBase64, confirmacionRuc, alias, passwordCifrado } = solicitud.data;
      const creada = await restaurarEmpresaNueva({
        archivo: archivo ?? leerArchivoBase64(archivoBase64!), confirmacionRuc, alias, usuarioId: req.user!.id, passwordCifrado,
      });
      return successResponse(res, creada, 'Empresa restaurada.', 201);
    } catch (err) {
      return responderErrorRespaldo(res, err, 'No se pudo restaurar la empresa.');
    }
  },

  listar(req: Request, res: Response) {
    try {
      const { empresaId } = req.params;
      const backups = backupEmpresaService.listarBackupsEmpresa(empresaId);
      return successResponse(res, backups);
    } catch (err: any) {
      return errorResponse(res, sanitizarMensaje(err, 'Error al listar respaldos'));
    }
  },

  async generar(req: Request, res: Response) {
    try {
      const { empresaId } = req.params;
      const { origen, passwordCifrado } = req.body;
      const userId = (req as any).user?.id || 'usr-admin-01';

      const backup = await backupEmpresaService.generarBackupZip(
        empresaId,
        (origen as OrigenBackup) || 'MANUAL',
        userId,
        passwordCifrado,
        { incluirBuffer: false }
      );

      const { archivoZipBuffer, ...metadata } = backup;
      return successResponse(res, metadata, 'Respaldo ZIP generado y cifrado exitosamente.', 201);
    } catch (err: any) {
      return errorResponse(res, sanitizarMensaje(err, 'Error generando respaldo de empresa'));
    }
  },

  async autoCheck(req: Request, res: Response) {
    try {
      const { empresaId } = req.params;
      const userId = (req as any).user?.id || 'usr-admin-01';
      const disparado = await backupEmpresaService.verificarYDispararAutoBackup(empresaId, userId);
      return successResponse(res, { autoBackupEjecutado: disparado });
    } catch (err: any) {
      return errorResponse(res, sanitizarMensaje(err, 'Error en verificación de backup automático'));
    }
  },

  async descargar(req: Request, res: Response, next: NextFunction) {
    try {
      const { empresaId, backupId } = req.params;
      const archivo = backupEmpresaService.obtenerArchivoDescarga(empresaId, backupId);
      if (!archivo) {
        return errorResponse(res, 'El archivo de respaldo solicitado no fue encontrado.', 404);
      }

      const nombreDescarga = archivo.metadatos.nombreArchivoDescarga || archivo.metadatos.nombreArchivo;
      await auditoriaRepository.registrar({ empresaId, usuarioId: req.user?.id, tablaAfectada: 'descarga_respaldo',
        registroId: backupId, accion: 'INSERT' });
      return res.download(archivo.rutaArchivo, nombreDescarga, { dotfiles: 'allow' }, (err) => {
        if (!err) return;
        if (res.headersSent) return next(err);
        res.removeHeader('Content-Disposition');
        if ('status' in err && err.status === 404) {
          return errorResponse(res, 'El archivo de respaldo solicitado no fue encontrado.', 404);
        }
        return errorResponse(res, sanitizarMensaje(err, 'Error al descargar respaldo'));
      });
    } catch (err: any) {
      return errorResponse(res, sanitizarMensaje(err, 'Error al descargar respaldo'));
    }
  },

  async verificar(req: Request, res: Response) {
    try {
      const { empresaId } = req.params;
      return await conTurno('respaldo',async()=>{
      const { archivo, campos } = await leerSolicitudRespaldo(req);
      const { backupId, archivoBase64, passwordCifrado } = campos;

      let buffer: Buffer | undefined = archivo;
      if (!buffer && archivoBase64) {
        buffer = Buffer.from(archivoBase64, 'base64');
      } else if (!buffer && backupId) {
        const item = backupEmpresaService.obtenerBackupParaDescarga(empresaId, backupId);
        if (item && item.archivoZipBuffer) buffer = item.archivoZipBuffer;
      }

      if (!buffer) {
        return errorResponse(res, 'Debe adjuntar el archivo o indicar el ID del backup a verificar.');
      }

      const resultado = await backupEmpresaService.verificarPorBloques(buffer, passwordCifrado);
      return successResponse(res, resultado);
      });
    } catch (err: any) {
      return responderErrorRespaldo(res, err, 'Error verificando integridad del respaldo');
    }
  },

  async restaurar(req: Request, res: Response) {
    try {
      const { empresaId } = req.params;
      const { archivo, campos } = await leerSolicitudRespaldo(req);
      const { backupId, archivoBase64, confirmacionRuc, passwordCifrado, passwordRespaldoPrevio } = campos;
      const userId = (req as any).user?.id || 'usr-admin-01';

      if (!confirmacionRuc) {
        return errorResponse(res, 'Debe escribir el RUC de la empresa para confirmar la restauración.');
      }

      let buffer: Buffer | undefined = archivo;
      if (!buffer && archivoBase64) {
        buffer = Buffer.from(archivoBase64, 'base64');
      } else if (!buffer && backupId) {
        const item = backupEmpresaService.obtenerBackupParaDescarga(empresaId, backupId);
        if (item && item.archivoZipBuffer) buffer = item.archivoZipBuffer;
      }

      if (!buffer) {
        return errorResponse(res, 'No se proporcionó el archivo ni el ID del respaldo a restaurar.');
      }

      const resultado = await backupEmpresaService.restaurarBackup(
        empresaId,
        buffer,
        confirmacionRuc,
        userId,
        passwordCifrado,
        passwordRespaldoPrevio
      );

      return successResponse(res, resultado, resultado.mensaje);
    } catch (err: any) {
      return responderErrorRespaldo(res, err, 'Error al restaurar respaldo');
    }
  },

  async leerProgramacion(req: Request, res: Response) {
    try {
      return successResponse(res, await leerProgramacionRespaldo(req.params.empresaId));
    } catch (error) {
      return errorResponse(res, sanitizarMensaje(error, 'No se pudo consultar la programación.'));
    }
  },

  async guardarProgramacion(req: Request, res: Response) {
    try {
      const { activa, hora, zona, clave } = req.body;
      if (activa !== false && (typeof hora !== 'string' || typeof zona !== 'string' || typeof clave !== 'string')) {
        return errorResponse(res, 'Indique la hora, zona y contraseña de respaldo.');
      }
      const programa = await programarRespaldo(req.params.empresaId, req.user!.id, activa === false ? null : { hora, zona, clave });
      return successResponse(res, programa);
    } catch (error) {
      return errorResponse(res, sanitizarMensaje(error, 'No se pudo guardar la programación.'));
    }
  },
};
