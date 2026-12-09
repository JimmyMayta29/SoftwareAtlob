import { createHash } from 'node:crypto';
import { z } from 'zod';
import { db } from '../config/database';
import { asientoService } from './asientoService';
import { formatoCentimos, importeEnCentimos, leerDiario51 } from './leerDiario51';
import { leerRespaldoDiario } from './leerRespaldoDiario';

const MAX_ARCHIVOS_BYTES = 12 * 1024 * 1024;
const MAX_ASIENTOS = 2500;
export const ROLES_IMPORTACION_DIARIO = ['ADMINISTRADOR', 'CONTADOR_SENIOR'];

export const importacionDiarioSchema = z.object({
  archivos: z.array(z.object({
    nombre: z.string().max(180).regex(/^[^/\\\u0000-\u001f]+\.(?:zip|txt)$/i),
    base64: z.string().min(4).max(Math.ceil(MAX_ARCHIVOS_BYTES / 3) * 4)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/).refine(texto => texto.length % 4 === 0, 'Archivo codificado inválido.'),
  })).min(1).max(4),
  periodo: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/).optional(),
  subdiarioId: z.string().uuid().optional(),
  confirmacionRuc: z.string().regex(/^\d{11}$/).optional(),
  huella: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

type Solicitud = z.infer<typeof importacionDiarioSchema>;
export class ErrorImportacionDiario extends Error {}

function rechazar(mensaje: string): never {
  throw new ErrorImportacionDiario(mensaje);
}

function hash(valor: unknown) {
  return createHash('sha256').update(JSON.stringify(valor)).digest('hex');
}

function decodificar(archivo: Buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(archivo); }
  catch { return new TextDecoder('windows-1252').decode(archivo); }
}

function leer(archivos: Solicitud['archivos'], ruc: string) {
  if (archivos.reduce((total, archivo) => total + archivo.base64.length, 0) > Math.ceil(MAX_ARCHIVOS_BYTES / 3) * 4) {
    rechazar('Los archivos superan el máximo de 12 MiB en conjunto.');
  }
  const buffers = archivos.map(a => Buffer.from(a.base64, 'base64'));
  const esZip = archivos.every(a => /\.zip$/i.test(a.nombre));
  try {
    if (esZip) return { ...leerRespaldoDiario(buffers), formato: 'ZIP' as const };
    if (archivos.length !== 1 || !/\.txt$/i.test(archivos[0].nombre)) rechazar('Adjunte un TXT o un juego de archivos ZIP.');
    const diario = leerDiario51(archivos[0].nombre, decodificar(buffers[0]), ruc);
    return { formato: 'TXT' as const, asientos: diario.asientos, nombreOrigen: undefined, cuentasOrigen: 0, anexosOrigen: 0,
      periodos: [{ periodo: diario.periodo, cabeceras: diario.asientos.length, conDetalle: diario.asientos.length,
        sinImporte: 0, observados: 0, importables: diario.asientos.length }] };
  } catch (error) {
    rechazar(error instanceof RangeError ? 'El archivo supera el tamaño admitido.' : (error as Error).message);
  }
}

export async function importarDiario(empresaId: string, usuarioId: string, solicitud: Solicitud, guardar: boolean) {
  if (!db.isPostgresConnected()) rechazar('Se requiere PostgreSQL para importar el Libro Diario.');
  return db.withTenantAndEmpresa(usuarioId, empresaId, async cliente => {
    const { rows: [empresa] } = await cliente.query<{ ruc: string }>('SELECT ruc FROM empresas WHERE id=$1 AND is_active', [empresaId]);
    if (!empresa) rechazar('La empresa no está disponible.');
    if (guardar && solicitud.confirmacionRuc !== empresa.ruc) rechazar('Confirme el RUC de la empresa de destino.');
    const origen = leer(solicitud.archivos, empresa.ruc);
    const { asientos, ...resumen } = origen;
    const { periodo, subdiarioId } = solicitud;
    if (!periodo || !subdiarioId) {
      if (guardar) rechazar('Seleccione el período y el subdiario de destino.');
      return { ...resumen, vista: null };
    }
    const origenPeriodo = origen.periodos.find(item => item.periodo === periodo);
    if (!origenPeriodo) rechazar('El período seleccionado no está en el archivo.');
    const seleccionados = asientos.filter(a => a.fecha.slice(0, 7) === periodo);
    if (seleccionados.length > MAX_ASIENTOS) rechazar('El período supera el máximo de 2.500 asientos.');

    if (guardar) await cliente.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`diario-externo:${empresaId}:${periodo}`]);
    const { rows: [destino] } = await cliente.query<{ id: string; estado: string; subdiario: string | null }>(`
      SELECT p.id, p.estado, s.id AS subdiario FROM periodos p
      LEFT JOIN subdiarios s ON s.empresa_id=p.empresa_id AND s.id=$3 AND s.activo AND s.permite_asiento_manual
        AND s.tipo_operacion NOT IN ('APERTURA','CIERRE')
      WHERE p.empresa_id=$1 AND p.codigo_periodo=$2 FOR SHARE OF p`, [empresaId, periodo, subdiarioId]);
    if (!destino || destino.estado !== 'ABIERTO') rechazar('Habilite un período abierto con ese código en la empresa de destino.');
    if (!destino.subdiario) rechazar('Seleccione un subdiario activo que admita movimientos manuales.');

    const { rows: cuentas } = await cliente.query<{
      id: string; codigo: string; requiere_anexo: boolean; requiere_doc_ref: boolean; requiere_centro_costo: boolean; requiere_vencimiento: boolean;
    }>(`SELECT id,codigo,requiere_anexo,requiere_doc_ref,requiere_centro_costo,requiere_vencimiento FROM plan_cuentas
        WHERE empresa_id=$1 AND is_active AND permite_movimiento AND NOT COALESCE(es_inactiva,false)`, [empresaId]);
    const { rows: centros } = await cliente.query<{ id: string; codigo: string }>(
      'SELECT id,codigo FROM centros_costo WHERE empresa_id=$1 AND is_active', [empresaId]);
    const { rows: existentes } = await cliente.query<{ cuo: string; origen_id: string | null }>(
      'SELECT cuo,origen_id FROM asientos WHERE empresa_id=$1 AND periodo_id=$2 AND cuo=ANY($3::text[])',
      [empresaId, destino.id, seleccionados.map(a => a.cuo)]);
    const cuentaPorCodigo = new Map(cuentas.map(c => [c.codigo, c]));
    const centroPorCodigo = new Map(centros.map(c => [c.codigo, c.id]));
    const existentesPorCuo = new Map(existentes.map(a => [a.cuo, a.origen_id]));

    const faltanCuentas = new Set<string>();
    const faltanCentros = new Set<string>();
    const requeridos = new Set<string>();
    const conflictos: string[] = [];
    let repetidos = 0;
    let total = 0n;
    const pendientes = [];
    for (const asiento of seleccionados) {
      const identificador = hash([origen.formato, asiento]);
      if (existentesPorCuo.has(asiento.cuo)) {
        if (existentesPorCuo.get(asiento.cuo) === identificador) repetidos++;
        else conflictos.push(asiento.cuo);
        continue;
      }
      const detalles = asiento.detalles.map(detalle => {
        const cuenta = cuentaPorCodigo.get(detalle.cuentaCodigo);
        const centroCostoId = detalle.centroCostoCodigo ? centroPorCodigo.get(detalle.centroCostoCodigo) : null;
        if (!cuenta || detalle.cuentaCodigo.length <= 2) faltanCuentas.add(detalle.cuentaCodigo);
        if (detalle.centroCostoCodigo && !centroCostoId) faltanCentros.add(detalle.centroCostoCodigo);
        if (cuenta?.requiere_anexo && !detalle.anexoNumero) requeridos.add(`${cuenta.codigo} · tercero`);
        if (cuenta?.requiere_doc_ref && (!detalle.docTipo || !detalle.docNumero)) requeridos.add(`${cuenta.codigo} · documento`);
        if (cuenta?.requiere_centro_costo && !centroCostoId) requeridos.add(`${cuenta.codigo} · centro de costo`);
        if (cuenta?.requiere_vencimiento && !detalle.fechaVencimiento) requeridos.add(`${cuenta.codigo} · vencimiento`);
        total += importeEnCentimos(detalle.debe.toFixed(2));
        return { ...detalle, cuentaId: cuenta?.id ?? '', centroCostoId };
      });
      pendientes.push({ ...asiento, detalles, origenId: identificador, prohibirAutoCreacionCuentas: true,
        periodoId: destino.id, subdiarioId: destino.subdiario });
    }

    const huella = hash([empresaId, solicitud.archivos, periodo, subdiarioId]);
    const bloqueado = faltanCuentas.size > 0 || faltanCentros.size > 0 || requeridos.size > 0 || conflictos.length > 0
      || origenPeriodo.cabeceras !== origenPeriodo.conDetalle || origenPeriodo.observados > 0;
    const vista = { huella, nuevos: pendientes.length, repetidos, pendientesOrigen: pendientes.filter(p => p.estadoOrigen === 'P').length,
      totalDebe: formatoCentimos(total), totalHaber: formatoCentimos(total),
      bloqueado, faltanCuentas: [...faltanCuentas].sort(), faltanCentros: [...faltanCentros].sort(), requeridos: [...requeridos].sort(), conflictos };
    if (!guardar) return { ...resumen, vista };
    if (solicitud.huella !== huella) rechazar('Vuelva a analizar los archivos antes de guardar.');
    if (bloqueado) rechazar('La revisión detectó faltantes o conflictos. Corríjalos antes de guardar el período.');
    for (const pendiente of pendientes) {
      await asientoService.crearBorrador(empresaId, pendiente, usuarioId, cliente);
    }
    return { ...resumen, vista, guardados: pendientes.length };
  });
}
