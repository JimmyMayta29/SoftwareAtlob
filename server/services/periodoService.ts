import { PERIODO_DEMO, AVISO_DEMO } from '../../shared/periodoDemo';
import { db, establecerContextoEmpresa } from '../config/database';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import type { PoolClient } from 'pg';
import { ASIENTO_CONTABILIZADO_SQL } from '../utils/asientoContabilizadoSql';

export interface PeriodoModel {
  id: string;
  empresaId: string;
  ejercicioId: string;
  anio: number;
  mes: number;
  codigoPeriodo: string; // '2026-09'
  estado: 'ABIERTO' | 'CERRADO' | 'BLOQUEADO_AUDITORIA';
  fechaCierre?: string | null;
  cerradoPor?: string | null;
}

export const PERIODOS_MEMORIA: PeriodoModel[] = [
  { id: 'per-2026-00', empresaId: 'emp-01', ejercicioId: 'eje-2026', anio: 2026, mes: 0, codigoPeriodo: '2026-00', estado: 'ABIERTO' },
  { id: 'per-2026-08', empresaId: 'emp-01', ejercicioId: 'eje-2026', anio: 2026, mes: 8, codigoPeriodo: '2026-08', estado: 'CERRADO' },
  { id: 'per-2026-09', empresaId: 'emp-01', ejercicioId: 'eje-2026', anio: 2026, mes: 9, codigoPeriodo: '2026-09', estado: 'ABIERTO' },
  { id: 'per-2026-10', empresaId: 'emp-01', ejercicioId: 'eje-2026', anio: 2026, mes: 10, codigoPeriodo: '2026-10', estado: 'ABIERTO' },
  { id: 'per-2026-13', empresaId: 'emp-01', ejercicioId: 'eje-2026', anio: 2026, mes: 13, codigoPeriodo: '2026-13', estado: 'ABIERTO' }
];

function crearPeriodoDefault(empresaId: string, anio: number, mes: number): PeriodoModel {
  const pad = mes < 10 ? `0${mes}` : `${mes}`;
  const codigoPeriodo = `${anio}-${pad}`;
  return {
    id: `per-${empresaId}-${codigoPeriodo}`,
    empresaId,
    ejercicioId: `eje-${anio}`,
    anio,
    mes,
    codigoPeriodo,
    estado: 'ABIERTO'
  };
}

async function comprobarAsientos(client: PoolClient, periodoId: string, empresaId: string) {
  const { rows: [resumen] } = await client.query<{
    borradores: number;
    asientos: number;
    descuadrados: number;
    contabilizadosDescuadrados: number;
    debe: string;
    haber: string;
  }>(`
    WITH sumas AS (
      SELECT a.estado = 'BORRADOR' AS es_borrador, COUNT(d.id) AS lineas,
             COALESCE(SUM(d.debe), 0) AS debe, COALESCE(SUM(d.haber), 0) AS haber
      FROM asientos a
      LEFT JOIN asiento_detalle d ON d.asiento_id = a.id AND d.empresa_id = a.empresa_id
      WHERE a.periodo_id = $1 AND a.empresa_id = $2 AND (a.estado = 'BORRADOR' OR ${ASIENTO_CONTABILIZADO_SQL})
      GROUP BY a.id, a.estado
    )
    SELECT COUNT(*)::int AS asientos,
           (COUNT(*) FILTER (WHERE es_borrador))::int AS borradores,
           (COUNT(*) FILTER (WHERE debe <> haber OR lineas = 0))::int AS descuadrados,
           (COUNT(*) FILTER (WHERE NOT es_borrador AND (debe <> haber OR lineas = 0)))::int AS "contabilizadosDescuadrados",
           COALESCE(SUM(debe) FILTER (WHERE NOT es_borrador), 0) AS debe,
           COALESCE(SUM(haber) FILTER (WHERE NOT es_borrador), 0) AS haber
    FROM sumas
  `, [periodoId, empresaId]);
  return resumen;
}

export const periodoService = {
  async resumirPreCierre(empresaId: string, codigoPeriodo: string) {
    if (!db.isPostgresConnected()) throw new Error('BASE_DE_DATOS_NO_DISPONIBLE');
    return db.withEmpresaTransaction(empresaId, async client => {
      const { rows: [periodo] } = await client.query<Pick<PeriodoModel, 'id' | 'estado' | 'codigoPeriodo'>>(`
        SELECT id, estado, codigo_periodo AS "codigoPeriodo"
        FROM periodos WHERE empresa_id = $1 AND codigo_periodo = $2
      `, [empresaId, codigoPeriodo]);
      if (!periodo) return null;
      return { ...periodo, asientos: await comprobarAsientos(client, periodo.id, empresaId) };
    });
  },

  async listar(empresaId: string, anio = 2026): Promise<PeriodoModel[]> {
    if (db.isPostgresConnected()) {
      let res = await db.query(`
        SELECT p.id, p.empresa_id as "empresaId", p.ejercicio_id as "ejercicioId",
               p.anio, p.mes, p.codigo_periodo as "codigoPeriodo", p.estado,
               p.fecha_cierre as "fechaCierre", p.cerrado_por as "cerradoPor", e.es_demo
        FROM empresas e LEFT JOIN periodos p ON p.empresa_id = e.id AND p.anio = $2
        WHERE e.id = $1 ORDER BY p.mes ASC
      `, [empresaId, anio]);

      // El tablero nunca debe completar meses ni ejercicios para una empresa de práctica.
      if (!res.rows.length) return [];
      const demo = res.rows[0].es_demo;
      res.rows = res.rows.filter(p => p.id).map(({ es_demo, ...periodo }) => periodo);
      if (demo) return res.rows.filter(p => p.codigoPeriodo === PERIODO_DEMO);

      if (res.rows.length === 0) {
        let ejRes = await db.query('SELECT id FROM ejercicios WHERE empresa_id = $1 AND anio = $2 LIMIT 1', [empresaId, anio]);
        let ejercicioId: string | undefined;
        if (ejRes.rows.length > 0) {
          ejercicioId = ejRes.rows[0].id;
        } else {
          const nuevoEj = await db.query(
            'INSERT INTO ejercicios (empresa_id, anio) VALUES ($1, $2) ON CONFLICT (empresa_id, anio) DO NOTHING RETURNING id',
            [empresaId, anio]
          );
          if (nuevoEj.rows.length > 0) {
            ejercicioId = nuevoEj.rows[0].id;
          } else {
            const reEj = await db.query('SELECT id FROM ejercicios WHERE empresa_id = $1 AND anio = $2 LIMIT 1', [empresaId, anio]);
            ejercicioId = reEj.rows[0]?.id;
          }
        }
        if (ejercicioId) {
          await db.query(`
            INSERT INTO periodos (empresa_id, ejercicio_id, anio, mes, codigo_periodo, estado)
            SELECT $1, $2, $3::smallint, m, $3::smallint::text || '-' || LPAD(m::text, 2, '0'), 'ABIERTO'
            FROM generate_series(0, 13) AS m
            ON CONFLICT (empresa_id, codigo_periodo) DO NOTHING
          `, [empresaId, ejercicioId, anio]);
          res = await db.query(`
            SELECT id, empresa_id as "empresaId", ejercicio_id as "ejercicioId",
                   anio, mes, codigo_periodo as "codigoPeriodo", estado,
                   fecha_cierre as "fechaCierre", cerrado_por as "cerradoPor"
            FROM periodos
            WHERE empresa_id = $1 AND anio = $2
            ORDER BY mes ASC
          `, [empresaId, anio]);
        }
      }

      if (res.rows.length > 0) {
        if (res.rows.length >= 14) return res.rows;

        // Si faltan meses (por ejemplo mes 00 de Apertura o mes 13 de Cierre Anual), completarlos
        const ejercicioId = res.rows[0].ejercicioId;
        const mesesExistentes = new Set(res.rows.map((r: any) => Number(r.mes)));
        const filas = [...res.rows];

        for (let m = 0; m <= 13; m++) {
          if (!mesesExistentes.has(m)) {
            const pad = m < 10 ? `0${m}` : `${m}`;
            const cod = `${anio}-${pad}`;
            try {
              const insertado = await db.query(`
                INSERT INTO periodos (empresa_id, ejercicio_id, anio, mes, codigo_periodo, estado)
                VALUES ($1, $2, $3, $4, $5, 'ABIERTO')
                ON CONFLICT (empresa_id, codigo_periodo) DO NOTHING
                RETURNING id, empresa_id as "empresaId", ejercicio_id as "ejercicioId",
                          anio, mes, codigo_periodo as "codigoPeriodo", estado,
                          fecha_cierre as "fechaCierre", cerrado_por as "cerradoPor"
              `, [empresaId, ejercicioId, anio, m, cod]);
              if (insertado.rows.length > 0) {
                filas.push(insertado.rows[0]);
              } else {
                const filaExistente = await db.query(`
                  SELECT id, empresa_id as "empresaId", ejercicio_id as "ejercicioId",
                         anio, mes, codigo_periodo as "codigoPeriodo", estado,
                         fecha_cierre as "fechaCierre", cerrado_por as "cerradoPor"
                  FROM periodos
                  WHERE empresa_id = $1 AND codigo_periodo = $2
                  LIMIT 1
                `, [empresaId, cod]);
                if (filaExistente.rows.length > 0) {
                  filas.push(filaExistente.rows[0]);
                }
              }
            } catch {
              // Si falla inserción por concurrencia o RLS, intentar lectura
              const filaExistente = await db.query(`
                SELECT id, empresa_id as "empresaId", ejercicio_id as "ejercicioId",
                       anio, mes, codigo_periodo as "codigoPeriodo", estado,
                       fecha_cierre as "fechaCierre", cerrado_por as "cerradoPor"
                FROM periodos
                WHERE empresa_id = $1 AND codigo_periodo = $2
                LIMIT 1
              `, [empresaId, cod]).catch(() => ({ rows: [] }));
              if (filaExistente.rows.length > 0) {
                filas.push(filaExistente.rows[0]);
              }
            }
          }
        }
        return filas.sort((a, b) => a.mes - b.mes);
      }
    }

    let existentes = PERIODOS_MEMORIA.filter(p => p.empresaId === empresaId && (!anio || p.anio === anio));
    if (empresaId === 'emp-demo-sac') return existentes.filter(p => p.codigoPeriodo === PERIODO_DEMO);
    if (existentes.length === 0) {
      const year = anio || 2026;
      for (let m = 0; m <= 13; m++) {
        const item = crearPeriodoDefault(empresaId, year, m);
        PERIODOS_MEMORIA.push(item);
        existentes.push(item);
      }
      return existentes.sort((a, b) => a.mes - b.mes);
    }

    // Asegurar que existan del mes 0 al 13
    const year = anio || existentes[0].anio || 2026;
    for (let m = 0; m <= 13; m++) {
      if (!existentes.some(p => p.mes === m)) {
        const item = crearPeriodoDefault(empresaId, year, m);
        PERIODOS_MEMORIA.push(item);
        existentes.push(item);
      }
    }
    return existentes.sort((a, b) => a.mes - b.mes);
  },

  async obtenerPorCodigo(empresaId: string, codigoPeriodo: string): Promise<PeriodoModel | null> {
    if (db.isPostgresConnected()) {
      let res = await db.query(`
        SELECT id, empresa_id as "empresaId", ejercicio_id as "ejercicioId",
               anio, mes, codigo_periodo as "codigoPeriodo", estado,
               fecha_cierre as "fechaCierre", cerrado_por as "cerradoPor"
        FROM periodos
        WHERE empresa_id = $1 AND (codigo_periodo = $2 OR id::text = $2)
          AND (codigo_periodo = $3 OR NOT EXISTS (SELECT 1 FROM empresas WHERE id = $1 AND es_demo))
        LIMIT 1
      `, [empresaId, codigoPeriodo, PERIODO_DEMO]);
      if (res.rows.length > 0) return res.rows[0];

      if (/^\d{4}-\d{2}$/.test(codigoPeriodo)) {
        const anio = parseInt(codigoPeriodo.split('-')[0], 10);
        const disponibles = await this.listar(empresaId, anio);
        return disponibles.find(p => p.codigoPeriodo === codigoPeriodo) ?? null;
      }
      return null;
    }

    if (empresaId === 'emp-demo-sac' && ![PERIODO_DEMO, 'per-' + PERIODO_DEMO].includes(codigoPeriodo)) return null;
    let p = PERIODOS_MEMORIA.find(p => p.empresaId === empresaId && (p.codigoPeriodo === codigoPeriodo || p.id === codigoPeriodo));
    if (!p && /^\d{4}-\d{2}$/.test(codigoPeriodo)) {
      const parts = codigoPeriodo.split('-');
      const anio = parseInt(parts[0], 10);
      const mes = parseInt(parts[1], 10);
      if (!isNaN(anio) && !isNaN(mes) && mes >= 0 && mes <= 13) {
        p = crearPeriodoDefault(empresaId, anio, mes);
        PERIODOS_MEMORIA.push(p);
      }
    }
    return p || null;
  },

  async cerrar(periodoId: string, userId: string, empresaId: string) {
    if (db.isPostgresConnected()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');
        await establecerContextoEmpresa(client, empresaId, userId);

        const { rows: [periodo] } = await client.query<{ estado: PeriodoModel['estado'] }>(
          'SELECT estado FROM periodos WHERE id = $1 AND empresa_id = $2 FOR UPDATE', [periodoId, empresaId]
        );
        if (!periodo) throw new Error('PERIODO_NO_ENCONTRADO');
        if (periodo.estado !== 'ABIERTO') throw new Error('PERIODO_NO_ABIERTO: Solo se puede cerrar un período abierto.');

        const { borradores, contabilizadosDescuadrados, debe, haber } = await comprobarAsientos(client, periodoId, empresaId);
        if (borradores > 0) {
          throw new Error(`BORRADORES_PENDIENTES: Existen ${borradores} asientos en borrador sin contabilizar ni anular.`);
        }

        if (contabilizadosDescuadrados > 0) {
          throw new Error(`BALANCE_DESCUADRADO: Hay ${contabilizadosDescuadrados} asientos contabilizados descuadrados o sin líneas. Debe total S/ ${debe}; Haber total S/ ${haber}.`);
        }

        // 3. Cerrar período
        const updRes = await client.query(`
          UPDATE periodos SET
            estado = 'CERRADO', fecha_cierre = CURRENT_TIMESTAMP, cerrado_por = $1
          WHERE id = $2 AND empresa_id = $3
          RETURNING *
        `, [userId, periodoId, empresaId]);
        if (!updRes.rowCount) throw new Error('PERIODO_NO_ENCONTRADO');

        await auditoriaRepository.registrar({
          empresaId,
          usuarioId: userId,
          tablaAfectada: 'periodos',
          registroId: periodoId,
          accion: 'CIERRE_PERIODO',
          datosNuevos: { estado: 'CERRADO', totalDebe: debe, totalHaber: haber }
        }, client);

        await client.query('COMMIT');

        return updRes.rows[0];
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const p = PERIODOS_MEMORIA.find(x => x.id === periodoId && x.empresaId === empresaId);
    if (!p) throw new Error('PERIODO_NO_ENCONTRADO');
    p.estado = 'CERRADO';
    p.fechaCierre = new Date().toISOString();
    return p;
  },

  async reabrir(periodoId: string, motivo: string, userId: string, userRole: string, empresaId: string) {
    if (userRole !== 'ADMINISTRADOR') {
      throw new Error('PERMISO_DENEGADO: Solo un usuario con rol Administrador puede reabrir un período cerrado.');
    }
    if (!motivo || motivo.trim().length < 10) {
      throw new Error('MOTIVO_INSUFICIENTE: Debe detallar una justificación de reapertura de al menos 10 caracteres.');
    }

    if (db.isPostgresConnected()) {
      return db.withTenantAndEmpresa(userId, empresaId, async client => {
        const updRes = await client.query(`
          UPDATE periodos SET
            estado = 'ABIERTO', fecha_cierre = NULL, cerrado_por = NULL
          WHERE id = $1 AND empresa_id = $2 AND estado = 'CERRADO'
          RETURNING *
        `, [periodoId, empresaId]);
        if (!updRes.rowCount) throw new Error('PERIODO_NO_CERRADO: No se encontró un período cerrado para reabrir.');

        await auditoriaRepository.registrar({
          empresaId,
          usuarioId: userId,
          tablaAfectada: 'periodos',
          registroId: periodoId,
          accion: 'UPDATE',
          datosNuevos: { accion: 'REAPERTURA_PERIODO', motivo }
        }, client);
        return updRes.rows[0];
      });
    }

    const p = PERIODOS_MEMORIA.find(x => x.id === periodoId && x.empresaId === empresaId);
    if (!p) throw new Error('PERIODO_NO_ENCONTRADO');
    p.estado = 'ABIERTO';
    return p;
  },

  async obtenerEstadoPeriodo(empresaId: string, mesOcodigo: string): Promise<string> {
    const periodo = await this.obtenerPorCodigo(empresaId, mesOcodigo);
    return periodo ? periodo.estado : 'ABIERTO';
  },

  async estaCerrado(empresaId: string, periodoIdOrCodigo: string): Promise<boolean> {
    const cleanCodigo = periodoIdOrCodigo.replace(/^per-/, '');
    const p = await this.obtenerPorCodigo(empresaId, cleanCodigo);
    if (!p) {
      const byId = PERIODOS_MEMORIA.find(x => (x.id === periodoIdOrCodigo || x.codigoPeriodo === cleanCodigo) && x.empresaId === empresaId);
      return byId ? byId.estado === 'CERRADO' : false;
    }
    return p.estado === 'CERRADO';
  },

  async abrirPeriodo(empresaId: string, mesOcodigo: string, userId: string) {
    if (empresaId === 'emp-demo-sac' && mesOcodigo !== PERIODO_DEMO) throw new Error(AVISO_DEMO);
    let p = PERIODOS_MEMORIA.find(x => x.empresaId === empresaId && x.codigoPeriodo === mesOcodigo);
    if (!p) {
      p = {
        id: `per-${empresaId}-${mesOcodigo}`,
        empresaId,
        ejercicioId: `eje-${mesOcodigo.substring(0, 4)}`,
        anio: parseInt(mesOcodigo.substring(0, 4), 10),
        mes: parseInt(mesOcodigo.substring(5, 7), 10),
        codigoPeriodo: mesOcodigo,
        estado: 'ABIERTO'
      };
      PERIODOS_MEMORIA.push(p);
    } else {
      p.estado = 'ABIERTO';
      p.empresaId = empresaId;
    }
    return p;
  },

  async cerrarPeriodo(empresaId: string, mesOcodigo: string, userId: string) {
    let p = PERIODOS_MEMORIA.find(x => x.empresaId === empresaId && x.codigoPeriodo === mesOcodigo);
    if (!p) {
      p = {
        id: `per-${empresaId}-${mesOcodigo}`,
        empresaId,
        ejercicioId: `eje-${mesOcodigo.substring(0, 4)}`,
        anio: parseInt(mesOcodigo.substring(0, 4), 10),
        mes: parseInt(mesOcodigo.substring(5, 7), 10),
        codigoPeriodo: mesOcodigo,
        estado: 'CERRADO'
      };
      PERIODOS_MEMORIA.push(p);
    } else {
      p.estado = 'CERRADO';
      p.empresaId = empresaId;
    }
    return p;
  },

  async reabrirPeriodo(empresaId: string, mesOcodigo: string, role: string = 'ADMINISTRADOR', userId?: string) {
    let p = PERIODOS_MEMORIA.find(x => x.empresaId === empresaId && x.codigoPeriodo === mesOcodigo);
    if (p) {
      p.estado = 'ABIERTO';
      p.empresaId = empresaId;
    }
    return p;
  }
};
