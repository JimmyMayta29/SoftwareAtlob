import {db} from '../config/database';

// Una sola lectura, sin traer documentos, contenido de anexos ni credenciales.
export function resumenMes(empresa:string, periodo:string, usuario:string, laboral:boolean) {
  return db.withTenantAndEmpresa(usuario,empresa,async client=>{
    const {rows:[res]}=await client.query(`
      WITH mes AS (SELECT id,estado FROM periodos WHERE empresa_id=$1 AND codigo_periodo=$2),
      operaciones AS (
        SELECT 'COMPRAS' tipo, estado, asiento_id FROM comprobantes_compra
          WHERE empresa_id=$1 AND fecha_contable>=($2||'-01')::date AND fecha_contable<($2||'-01')::date+interval '1 month'
        UNION ALL
        SELECT 'VENTAS', estado, asiento_id FROM comprobantes_venta
          WHERE empresa_id=$1 AND fecha_contable>=($2||'-01')::date AND fecha_contable<($2||'-01')::date+interval '1 month'
        UNION ALL
        SELECT 'HONORARIOS',estado,asiento_id FROM recibos_honorarios
          WHERE $3 AND empresa_id=$1 AND periodo_id IN (SELECT id FROM mes)
      ), recuento AS (
        SELECT o.tipo, count(*)::int registros,
          count(*) FILTER (WHERE a.estado='CONTABILIZADO')::int contabilizados
          FROM operaciones o LEFT JOIN asientos a ON a.empresa_id=$1 AND a.id=o.asiento_id
          WHERE o.estado<>'ANULADO' GROUP BY o.tipo
      ), propuestas AS (
        SELECT DISTINCT ON (tipo) tipo,fecha_descarga fecha,total_registros total
          FROM sire_propuestas WHERE empresa_id=$1 AND periodo=$2 ORDER BY tipo,fecha_descarga DESC,id DESC
      ), fuentes AS (
        SELECT tipo,fecha,total,'GUARDADA' estado FROM propuestas
        UNION ALL
        SELECT tipo,consultado_en,total,estado FROM sunat_laboral_sincronizaciones
          WHERE $3 AND empresa_id=$1 AND ((tipo='TREGISTRO' AND periodo='') OR
          (tipo='HONORARIOS' AND periodo=$2) OR (tipo='PLAME' AND periodo=left($2,4)))
      )
      SELECT (SELECT estado FROM mes) cierre,
        EXISTS(SELECT 1 FROM sunat_conexiones WHERE empresa_id=$1 AND modo_simulado=false) configurada,
        (SELECT jsonb_object_agg(tipo,to_jsonb(r)-'tipo') FROM recuento r) operaciones,
        (SELECT jsonb_object_agg(tipo,to_jsonb(f)-'tipo') FROM fuentes f) fuentes,
        (SELECT estado FROM planillas WHERE $3 AND empresa_id=$1 AND mes=$2 ORDER BY version DESC LIMIT 1) planilla,
        (SELECT count(*)::int FROM asientos WHERE $3 AND empresa_id=$1 AND periodo_id IN (SELECT id FROM mes)
           AND origen='PLANILLA' AND estado='CONTABILIZADO') asientos_planilla
    `,[empresa,periodo,laboral]);
    return {...res,empresa,periodo,laboral};
  });
}
