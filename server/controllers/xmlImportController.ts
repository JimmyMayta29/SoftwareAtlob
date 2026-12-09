import { Request, Response } from 'express';
import { z } from 'zod';
import { xmlImportService } from '../services/xmlImportService';
import { successResponse, errorResponse } from '../utils/response';
import { sanitizarMensaje } from '../utils/seguridadDatos';

export const importarXmlSchema = z.object({
  archivos: z.array(z.object({
    nombre: z.string().min(1).max(255).regex(/^[^/\\\x00]+\.(xml|zip)$/i),
    contenidoBase64: z.string().min(1).max(28 * 1024 * 1024)
      .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/)
  })).min(1).max(xmlImportService.MAX_ARCHIVOS_ZIP)
}).superRefine((data, ctx) => {
  if (data.archivos.reduce((n, a) => n + Buffer.byteLength(a.contenidoBase64, 'base64'), 0) > xmlImportService.MAX_ZIP_BYTES) {
    ctx.addIssue({ code: 'custom', message: 'El lote supera 20 MB.' });
  }
});

export const xmlImportController = {
  async listar(req: Request, res: Response) {
    try {
      return successResponse(res, await xmlImportService.listarComprobantesXml(req.params.empresaId));
    } catch (err) {
      return errorResponse(res, sanitizarMensaje((err as Error).message), 503);
    }
  },
  async importar(req: Request, res: Response) {
    try {
      const data = importarXmlSchema.parse(req.body);
      const archivos = data.archivos.map(a => ({ nombre: a.nombre, buffer: Buffer.from(a.contenidoBase64, 'base64') }));
      return successResponse(res, await xmlImportService.importarLote(req.params.empresaId, archivos, req.user!.id));
    } catch (err) {
      return errorResponse(res, sanitizarMensaje((err as Error).message));
    }
  }
};
