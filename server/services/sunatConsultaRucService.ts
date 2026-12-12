import { anexoService } from './anexoService';
import { db } from '../config/database';
import { consultarContribuyente, validarNumeroRuc, normalizarEstado, normalizarCondicion, type DatosContribuyente } from './consultaContribuyente';

export interface SunatRucResult extends DatosContribuyente {
  advertenciaFiscal?: string;
  origen: 'CACHE_LOCAL' | 'API_SUNAT';
  anexoId?: string;
}
export class SunatConsultaRucService {
  static validarAlgoritmoRuc(ruc: string) { return validarNumeroRuc(ruc); }

  static async consultarRuc(empresaId: string, ruc: string,
    tipoEntidad: 'PROVEEDOR' | 'CLIENTE' | 'AMBOS' = 'PROVEEDOR',
    forzarActualizacion = false, guardarAnexo = true): Promise<SunatRucResult> {
    const validacion = validarNumeroRuc(ruc);
    if (!validacion.valido) throw new Error(validacion.error);
    if (!['PROVEEDOR', 'CLIENTE', 'AMBOS'].includes(tipoEntidad)) throw new Error('Tipo de entidad inválido.');
    const numero = ruc.trim();
    if (guardarAnexo && !db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE: No se puede guardar el anexo sin PostgreSQL.');
    let resultado: SunatRucResult | undefined;
    if (!forzarActualizacion && db.isPostgresConnected()) {
      const local = await anexoService.obtenerPorDocumento(empresaId, numero);
      if (local?.isActive && local.razonSocial) resultado = {
        ruc: numero, razonSocial: local.razonSocial, direccion: local.direccion || '',
        estado: normalizarEstado(local.estadoSunat), condicion: normalizarCondicion(local.condicionSunat),
        origen: 'CACHE_LOCAL', anexoId: local.id,
      };
    }
    resultado ??= { ...await consultarContribuyente(numero), origen: 'API_SUNAT' };
    if (resultado.estado === 'DESCONOCIDO' || resultado.condicion === 'DESCONOCIDO') {
      resultado.advertenciaFiscal = 'La consulta no informa estado o condición completos. Revise la ficha del contribuyente.';
    } else if (resultado.estado !== 'ACTIVO' || resultado.condicion !== 'HABIDO') {
      resultado.advertenciaFiscal = `Estado: ${resultado.estado}. Condición: ${resultado.condicion}. Revise la ficha y la fecha del comprobante.`;
    }
    if (guardarAnexo) {
      const anexo = await anexoService.actualizarOInsertar(empresaId, {
        tipoDocumento: '6', numeroDocumento: numero, razonSocial: resultado.razonSocial,
        direccion: resultado.direccion || undefined, tipoEntidad, condicionSunat: resultado.condicion, estadoSunat: resultado.estado,
      });
      resultado.anexoId = anexo.id;
    }
    return resultado;
  }
}
