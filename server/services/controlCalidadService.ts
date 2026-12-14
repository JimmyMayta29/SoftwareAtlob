import { db } from '../config/database';
import type { ControlCalidad, ResultadoControlCalidad } from '../../src/types/controlCalidad';

/** Lectura única de la empresa autorizada. No crea revisiones ni aprobaciones. */
export async function consultarControlCalidad(empresaId: string, periodo: string, usuarioId: string): Promise<ResultadoControlCalidad> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) throw new Error('PERIODO_INVALIDO');
  if (!db.isPostgresConnected()) throw new Error('DATABASE_NO_DISPONIBLE');
  return db.withTenantAndEmpresa(usuarioId, empresaId, async client => {
    const { rows: [datos] } = await client.query(`
      WITH apuntes AS (
        SELECT a.id, a.estado, a.asiento_extorno_id, COALESCE(sum(d.debe),0) debe,
          COALESCE(sum(d.haber),0) haber, count(d.id) lineas
        FROM asientos a JOIN periodos p ON p.id=a.periodo_id AND p.empresa_id=a.empresa_id
        LEFT JOIN asiento_detalle d ON d.asiento_id=a.id AND d.empresa_id=a.empresa_id
        WHERE a.empresa_id=$1 AND p.codigo_periodo=$2 GROUP BY a.id
      ), diario AS (
        SELECT count(*) FILTER(WHERE estado='CONTABILIZADO' OR estado='ANULADO' AND asiento_extorno_id IS NOT NULL)::int registrados,
          count(*) FILTER(WHERE estado='BORRADOR')::int borradores,
          count(*) FILTER(WHERE (estado='CONTABILIZADO' OR estado='ANULADO' AND asiento_extorno_id IS NOT NULL)
            AND (debe<>haber OR debe<=0 OR lineas<2))::int descuadrados FROM apuntes
      ), documentos AS (
        SELECT c.estado,c.asiento_id,a.id asiento_valido,c.updated_at FROM comprobantes_compra c
        LEFT JOIN asientos a ON a.id=c.asiento_id AND a.empresa_id=c.empresa_id
        WHERE c.empresa_id=$1 AND c.fecha_contable>=($2||'-01')::date AND c.fecha_contable<($2||'-01')::date+interval '1 month'
        UNION ALL
        SELECT c.estado,c.asiento_id,a.id,c.updated_at FROM comprobantes_venta c
        LEFT JOIN asientos a ON a.id=c.asiento_id AND a.empresa_id=c.empresa_id
        WHERE c.empresa_id=$1 AND c.fecha_contable>=($2||'-01')::date AND c.fecha_contable<($2||'-01')::date+interval '1 month'
      ), vinculos AS (
        SELECT count(*)::int total,count(*) FILTER(WHERE estado='BORRADOR')::int borradores,
          count(*) FILTER(WHERE estado='REGISTRADO' AND asiento_valido IS NULL)::int sin_asiento,
          max(updated_at) ultima_modificacion FROM documentos
      ), ultimas_sire AS (
        SELECT *,row_number() OVER(PARTITION BY tipo ORDER BY fecha_conciliacion DESC,id DESC) orden
        FROM sire_conciliaciones WHERE empresa_id=$1 AND periodo=$2
      ), sire AS (
        SELECT count(*)::int tipos,COALESCE(sum(total_solo_sistema+total_solo_sunat+total_diferencias),0)::int pendientes,
          min(fecha_conciliacion) fecha FROM ultimas_sire WHERE orden=1
      ), bancos AS (
        SELECT count(*)::int cuentas,count(*) FILTER(WHERE c.estado='CERRADA' AND c.diferencia=0)::int cerradas,
          count(*) FILTER(WHERE c.diferencia<>0)::int diferencias
        FROM cuentas_financieras f
        LEFT JOIN periodos p ON p.empresa_id=f.empresa_id AND p.codigo_periodo=$2
        LEFT JOIN conciliaciones_bancarias c ON c.cuenta_financiera_id=f.id AND c.empresa_id=f.empresa_id AND c.periodo_id=p.id
        WHERE f.empresa_id=$1 AND f.activa AND f.tipo IN ('BANCO','DETRACCIONES_BN')
      )
      SELECT CURRENT_TIMESTAMP consultado_en, row_to_json(diario) diario,row_to_json(vinculos) vinculos,
        row_to_json(sire) sire,row_to_json(bancos) bancos,
        (SELECT row_to_json(d) FROM (
          SELECT estado,numero_orden,fecha_presentacion,version FROM declaraciones_pdt621
          WHERE empresa_id=$1 AND periodo=$2 ORDER BY version DESC LIMIT 1
        ) d) declaracion
      FROM diario,vinculos,sire,bancos`, [empresaId, periodo]);
    const { diario, vinculos, sire, bancos, declaracion } = datos;
    const sireDesactualizado = sire.fecha && vinculos.ultima_modificacion
      && new Date(sire.fecha).getTime() < new Date(vinculos.ultima_modificacion).getTime();
    const controles: ControlCalidad[] = [
      { id: 'diario', titulo: 'Partida doble', modulo: 'libro-diario',
        estado: diario.descuadrados ? 'OBSERVADO' : diario.borradores ? 'PENDIENTE' : diario.registrados ? 'CONFORME' : 'SIN_DATOS',
        detalle: `${diario.registrados} asientos registrados; ${diario.descuadrados} descuadrados; ${diario.borradores} borradores.` },
      { id: 'documentos', titulo: 'Vínculos de compras y ventas', modulo: 'centro-reportes',
        estado: vinculos.sin_asiento ? 'OBSERVADO' : vinculos.borradores ? 'PENDIENTE' : vinculos.total ? 'CONFORME' : 'SIN_DATOS',
        detalle: `${vinculos.total} documentos; ${vinculos.sin_asiento} registrados sin asiento válido; ${vinculos.borradores} borradores. El cruce de importes se revisa en Verificación de registros y reportes.` },
      { id: 'sire', titulo: 'Conciliaciones SIRE guardadas', modulo: 'sire-conciliador',
        estado: sire.pendientes ? 'OBSERVADO' : sire.tipos < 2 || sireDesactualizado ? 'PENDIENTE' : 'CONFORME',
        detalle: `${sire.tipos} de 2 registros conciliados; ${sire.pendientes} diferencias o documentos sin coincidencia.${sireDesactualizado ? ' Hay documentos modificados después de conciliar.' : ''} No acredita presentación oficial.` },
      { id: 'bancos', titulo: 'Cierres de conciliación bancaria', modulo: 'conciliacion-bancaria',
        estado: !bancos.cuentas ? 'SIN_DATOS' : bancos.diferencias ? 'OBSERVADO' : bancos.cerradas < bancos.cuentas ? 'PENDIENTE' : 'CONFORME',
        detalle: `${bancos.cerradas} de ${bancos.cuentas} cuentas bancarias activas con cierre guardado sin diferencia; ${bancos.diferencias} cierres con diferencia. Revise movimientos posteriores al cierre.` },
      { id: 'pdt621', titulo: 'Presentación PDT 621 registrada', modulo: 'declaracion-igv-renta',
        estado: declaracion?.estado === 'PRESENTADO' && declaracion.numero_orden && declaracion.fecha_presentacion ? 'CONFORME' : 'PENDIENTE',
        detalle: declaracion ? `Versión ${declaracion.version}: ${declaracion.estado}. ${declaracion.estado === 'PRESENTADO' ? 'Contraste orden y fecha con la constancia oficial.' : 'No hay presentación completa registrada.'}` : 'No hay declaración guardada para el período.' },
    ];
    return { empresaId, periodo, consultadoEn: new Date(datos.consultado_en).toISOString(), controles };
  });
}
