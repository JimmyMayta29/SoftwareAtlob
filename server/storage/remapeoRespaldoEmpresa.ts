import { randomUUID } from 'node:crypto';
import { REGISTRO_DATOS_EMPRESA } from './registroDatosEmpresa';

type Fila = Record<string, any>;
type Destino = { empresaId: string; tenantId: string; usuarioId: string; empresaOrigenId: string };

const registros = REGISTRO_DATOS_EMPRESA.filter(reg => reg.ambito === 'empresa' && reg.exportar);
const jsonConReferencias: Record<string, string> = {
  asientos_recurrentes: 'datos_asiento',
  consolidaciones_mensuales: 'resumen',
  conciliacion_historial_desconciliacion: 'snapshot_grupo_json',
};

/** Prepara copias para una nueva empresa. Mantiene el mapa original como evidencia. */
export function remapearRespaldoEmpresa(filas: Map<string, Fila[]>, destino: Destino): Map<string, Fila[]> {
  const claves = new Map<string, Map<unknown, string>>();
  const identificadores = new Map<string, string | null>([[destino.empresaOrigenId, destino.empresaId]]);
  for (const reg of registros) {
    if (!reg.remapearClave || reg.tabla === 'auditoria_log') continue;
    for (const columna of reg.clavePrimaria) {
      const ids = new Map<unknown, string>();
      for (const fila of filas.get(reg.tabla) ?? []) {
        const valor = fila[columna];
        if (typeof valor !== 'string' || !valor || ids.has(valor)) throw new Error(`BACKUP_CLAVE_INVALIDA: ${reg.tabla}.${columna}`);
        const id = randomUUID();
        ids.set(valor, id);
        identificadores.set(valor, identificadores.has(valor) ? null : id);
      }
      claves.set(`${reg.tabla}.${columna}`, ids);
    }
  }

  function referencia(tabla: string, columna: string, valor: string, campo: string) {
    const clave = claves.get(`${tabla}.${columna}`)?.get(valor);
    if (clave) return clave;
    if ((filas.get(tabla) ?? []).some(fila => fila[columna] === valor)) return valor;
    throw new Error(`BACKUP_REFERENCIA_INVALIDA: ${campo}`);
  }

  function referenciaSinTabla(valor: string) {
    const id = identificadores.get(valor);
    if (id === null) throw new Error('BACKUP_REFERENCIA_AMBIGUA');
    return id;
  }

  function remapearJson(valor: unknown): unknown {
    if (typeof valor === 'string') return referenciaSinTabla(valor) ?? valor;
    if (Array.isArray(valor)) return valor.map(remapearJson);
    if (valor && typeof valor === 'object') {
      return Object.fromEntries(Object.entries(valor).map(([clave, dato]) => [referenciaSinTabla(clave) ?? clave, remapearJson(dato)]));
    }
    return valor;
  }

  function claveConsolidacion(valor: string) {
    const prefijo = `CONS-${destino.empresaOrigenId}-`;
    if (!valor.startsWith(prefijo)) return valor;
    const periodo = valor.slice(prefijo.length);
    return `CONS-${destino.empresaId}-${claves.get('periodos.id')?.get(periodo) ?? periodo}`;
  }

  const restauradas = new Map<string, Fila[]>();
  for (const reg of registros) {
    const originales = filas.get(reg.tabla);
    if (!originales) continue;
    if (reg.tabla === 'auditoria_log') {
      restauradas.set(reg.tabla, []);
      continue;
    }
    const copiadas = originales.map(original => {
      const fila = { ...original };
      if (reg.remapearClave) {
        for (const columna of reg.clavePrimaria) fila[columna] = claves.get(`${reg.tabla}.${columna}`)!.get(original[columna]);
      }
      for (const ref of reg.referencias) {
        if (ref.remapeo === 'empresa_destino') fila[ref.columna] = destino.empresaId;
        else if (ref.remapeo === 'control_destino' && ref.tabla === 'tenants') fila[ref.columna] = destino.tenantId;
        else if (ref.remapeo === 'identificador' && original[ref.columna] != null) {
          fila[ref.columna] = referencia(ref.tabla, ref.columnaDestino, original[ref.columna], `${reg.tabla}.${ref.columna}`);
        }
      }

      // Las referencias polimórficas admiten identificadores fiscales y claves históricas.
      switch (reg.tabla) {
        case 'detracciones':
          if (original.comprobante_id != null) {
            const tabla = original.tipo_operacion === 'VENTA' ? 'comprobantes_venta' : 'comprobantes_compra';
            fila.comprobante_id = referencia(tabla, 'id', original.comprobante_id, 'detracciones.comprobante_id');
          }
          break;
        case 'asientos':
          if (typeof original.origen_id === 'string') fila.origen_id = referenciaSinTabla(original.origen_id) ?? claveConsolidacion(original.origen_id);
          break;
        case 'consolidaciones_mensuales':
          fila.periodo_id = claves.get('periodos.id')?.get(original.periodo_id) ?? original.periodo_id;
          if (typeof original.clave_consolidacion === 'string') fila.clave_consolidacion = claveConsolidacion(original.clave_consolidacion);
          break;
        case 'daot_exclusiones':
        case 'retenciones_percepciones_igv':
          fila.comprobante_id = referenciaSinTabla(original.comprobante_id) ?? original.comprobante_id;
          break;
        case 'comprobantes_xml':
          fila.comprobante_registrado_id = referenciaSinTabla(original.comprobante_registrado_id) ?? original.comprobante_registrado_id;
          break;
        case 'sire_conciliacion_lineas':
          fila.comprobante_generado_id = referenciaSinTabla(original.comprobante_generado_id) ?? original.comprobante_generado_id;
          fila.comprobante_sistema_id = referenciaSinTabla(original.comprobante_sistema_id) ?? original.comprobante_sistema_id;
          break;
        case 'reportes_generados':
          if (typeof original.archivo_url === 'string' && original.archivo_url.startsWith('/api/')) {
            fila.archivo_url = original.archivo_url.split('/').map(segmento => referenciaSinTabla(segmento) ?? segmento).join('/');
          }
          break;
        case 'auditoria':
          // Los datos y la referencia de auditoría histórica retienen su significado de origen.
          fila.usuario_id = null;
          break;
      }

      const columnaJson = jsonConReferencias[reg.tabla];
      if (columnaJson && original[columnaJson] != null) fila[columnaJson] = remapearJson(original[columnaJson]);
      return fila;
    });
    restauradas.set(reg.tabla, copiadas);
  }
  return restauradas;
}
