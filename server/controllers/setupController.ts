import { licenciaFirmadaConfigurada } from '../services/licenciaFirmada';
import { Request, Response } from 'express';
import { setupService } from '../services/setupService';
import { successResponse, errorResponse } from '../utils/response';

export const setupController = {
  async obtenerEstado(req: Request, res: Response) {
    try {
      const estado = await setupService.obtenerEstadoSetup();
      return successResponse(res, licenciaFirmadaConfigurada() ? { ...estado, puestosNumerados: true } : estado);
    } catch {
      return errorResponse(res, 'No se pudo consultar la configuración del estudio.', 500);
    }
  },

  async generarMfa(req: Request, res: Response) {
    try {
      const identificador = (req.query.email as string) || (req.query.usuario as string) || 'admin@estudio.pe';
      return successResponse(res, setupService.generarMfaSecret(identificador));
    } catch {
      return errorResponse(res, 'Ingrese un usuario o correo válido para configurar la autenticación.', 400);
    }
  },

  async inicializar(req: Request, res: Response) {
    try {
      const resultado = await setupService.inicializarEstudio(req.body);
      return successResponse(res, resultado, 'Estudio contable configurado exitosamente.', 201);
    } catch (err: any) {
      const status = err.message.includes('SISTEMA_YA_CONFIGURADO') ? 409 : 400;
      return errorResponse(res, err.message, status);
    }
  }
};
