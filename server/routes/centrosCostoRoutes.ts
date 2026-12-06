import { Router, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '../config/database';
import { requireEmpresaMembership } from '../middlewares/auth';
import { successResponse, errorResponse } from '../utils/response';

const router = Router({ mergeParams: true });

interface CentroCostoDto {
  id: string;
  empresaId: string;
  codigo: string;
  descripcion: string;
  isActive: boolean;
  createdAt: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CENTROS_COSTO_MEMORIA: CentroCostoDto[] = [];

const crearCentroCostoSchema = z.object({
  codigo: z.string().trim().min(1, 'Código requerido').max(20),
  descripcion: z.string().trim().min(2, 'Descripción requerida').max(120),
  isActive: z.boolean().optional().default(true),
});

const actualizarCentroCostoSchema = z.object({
  descripcion: z.string().trim().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
});

router.get('/', requireEmpresaMembership(), async (req: Request, res: Response) => {
  try {
    const empresaId = req.params.empresaId;
    if (db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
      const result = await db.query(
        `SELECT id, empresa_id, codigo, descripcion, is_active, created_at
         FROM centros_costo
         WHERE empresa_id = $1
         ORDER BY codigo ASC`,
        [empresaId]
      );
      const items: CentroCostoDto[] = result.rows.map((r: any) => ({
        id: String(r.id),
        empresaId: String(r.empresa_id),
        codigo: String(r.codigo),
        descripcion: String(r.descripcion),
        isActive: Boolean(r.is_active),
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
      }));
      return successResponse(res, items);
    }

    const mem = CENTROS_COSTO_MEMORIA.filter((c) => c.empresaId === empresaId);
    return successResponse(res, mem);
  } catch (err: any) {
    return errorResponse(res, err?.message || 'Error al listar centros de costo', 500);
  }
});

router.post(
  '/',
  requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR', 'ASISTENTE_CONTABLE']),
  async (req: Request, res: Response) => {
    try {
      const empresaId = req.params.empresaId;
      const parsed = crearCentroCostoSchema.safeParse(req.body);
      if (!parsed.success) {
        return errorResponse(res, parsed.error.issues[0]?.message || 'Datos inválidos', 400);
      }
      const codigo = parsed.data.codigo.toUpperCase();
      const { descripcion, isActive } = parsed.data;

      if (db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
        const result = await db.query(
          `INSERT INTO centros_costo (empresa_id, codigo, descripcion, is_active)
           VALUES ($1, $2, $3, $4)
           RETURNING id, empresa_id, codigo, descripcion, is_active, created_at`,
          [empresaId, codigo, descripcion, isActive]
        );
        const r = result.rows[0];
        return successResponse(
          res,
          {
            id: String(r.id),
            empresaId: String(r.empresa_id),
            codigo: String(r.codigo),
            descripcion: String(r.descripcion),
            isActive: Boolean(r.is_active),
            createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          },
          'Centro de costo registrado',
          201
        );
      }

      if (CENTROS_COSTO_MEMORIA.some((c) => c.empresaId === empresaId && c.codigo === codigo)) {
        return errorResponse(res, `Ya existe un centro de costo con el código ${codigo}`, 409);
      }
      const nuevo: CentroCostoDto = {
        id: randomUUID(),
        empresaId,
        codigo,
        descripcion,
        isActive,
        createdAt: new Date().toISOString(),
      };
      CENTROS_COSTO_MEMORIA.push(nuevo);
      return successResponse(res, nuevo, 'Centro de costo registrado', 201);
    } catch (err: any) {
      if (err?.code === '23505') {
        return errorResponse(res, 'Ya existe un centro de costo con ese código para la empresa', 409);
      }
      return errorResponse(res, err?.message || 'Error al crear centro de costo', 400);
    }
  }
);

router.put(
  '/:centroId',
  requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']),
  async (req: Request, res: Response) => {
    try {
      const { empresaId, centroId } = req.params;
      const parsed = actualizarCentroCostoSchema.safeParse(req.body);
      if (!parsed.success) {
        return errorResponse(res, parsed.error.issues[0]?.message || 'Datos inválidos', 400);
      }

      if (db.isPostgresConnected() && UUID_REGEX.test(empresaId) && UUID_REGEX.test(centroId)) {
        const result = await db.query(
          `UPDATE centros_costo
           SET descripcion = COALESCE($1, descripcion),
               is_active = COALESCE($2, is_active)
           WHERE id = $3 AND empresa_id = $4
           RETURNING id, empresa_id, codigo, descripcion, is_active, created_at`,
          [parsed.data.descripcion ?? null, parsed.data.isActive ?? null, centroId, empresaId]
        );
        if (!result.rows[0]) return errorResponse(res, 'Centro de costo no encontrado', 404);
        const r = result.rows[0];
        return successResponse(res, {
          id: String(r.id),
          empresaId: String(r.empresa_id),
          codigo: String(r.codigo),
          descripcion: String(r.descripcion),
          isActive: Boolean(r.is_active),
          createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
        });
      }

      const item = CENTROS_COSTO_MEMORIA.find((c) => c.id === centroId && c.empresaId === empresaId);
      if (!item) return errorResponse(res, 'Centro de costo no encontrado', 404);
      if (parsed.data.descripcion !== undefined) item.descripcion = parsed.data.descripcion;
      if (parsed.data.isActive !== undefined) item.isActive = parsed.data.isActive;
      return successResponse(res, item);
    } catch (err: any) {
      return errorResponse(res, err?.message || 'Error al actualizar centro de costo', 400);
    }
  }
);

router.delete(
  '/:centroId',
  requireEmpresaMembership(['ADMINISTRADOR', 'CONTADOR_SENIOR']),
  async (req: Request, res: Response) => {
    try {
      const { empresaId, centroId } = req.params;
      if (db.isPostgresConnected() && UUID_REGEX.test(empresaId) && UUID_REGEX.test(centroId)) {
        try {
          const del = await db.query(
            `DELETE FROM centros_costo WHERE id = $1 AND empresa_id = $2 RETURNING id`,
            [centroId, empresaId]
          );
          if (!del.rows[0]) return errorResponse(res, 'Centro de costo no encontrado', 404);
          return successResponse(res, { id: centroId, eliminado: true });
        } catch (fkErr: any) {
          if (fkErr?.code === '23503') {
            await db.query(
              `UPDATE centros_costo SET is_active = FALSE WHERE id = $1 AND empresa_id = $2`,
              [centroId, empresaId]
            );
            return successResponse(res, { id: centroId, desactivado: true }, 'Centro en uso: marcado como inactivo');
          }
          throw fkErr;
        }
      }

      const idx = CENTROS_COSTO_MEMORIA.findIndex((c) => c.id === centroId && c.empresaId === empresaId);
      if (idx === -1) return errorResponse(res, 'Centro de costo no encontrado', 404);
      CENTROS_COSTO_MEMORIA.splice(idx, 1);
      return successResponse(res, { id: centroId, eliminado: true });
    } catch (err: any) {
      return errorResponse(res, err?.message || 'Error al eliminar centro de costo', 400);
    }
  }
);

export const centrosCostoRoutes = router;
