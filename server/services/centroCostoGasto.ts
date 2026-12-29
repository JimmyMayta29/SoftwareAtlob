import type { PoolClient } from 'pg';

export const centrosBase = [
  ['ADMINISTRACION', 'Administración y finanzas'],
  ['VENTAS', 'Ventas y gestión comercial'],
  ['PRODUCCION', 'Operaciones y producción'],
  ['COBRANZAS', 'Cobranzas y recuperación de cartera'],
  ['PENDIENTE', 'Pendiente de distribución'],
] as const;

export async function crearCentrosBase(client: PoolClient, empresa: string) {
  await client.query(`INSERT INTO centros_costo (empresa_id,codigo,descripcion)
    SELECT $1,codigo,descripcion FROM unnest($2::text[],$3::text[]) AS centros(codigo,descripcion)
    ON CONFLICT (empresa_id,codigo) DO NOTHING`,
    [empresa, centrosBase.map(c => c[0]), centrosBase.map(c => c[1])]);
}

// Un gasto común o con evidencia de varias áreas requiere una asignación expresa.
export function centroPorGasto(cuenta: string, detalle = '') {
  if (/^94/.test(cuenta)) return 'ADMINISTRACION';
  if (/^95/.test(cuenta)) return 'VENTAS';
  if (/^92/.test(cuenta)) return 'PRODUCCION';
  if (/^91/.test(cuenta)) return 'PENDIENTE';
  if (!/^6[2-8]/.test(cuenta)) return null;
  const texto = detalle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const areas = new Set<string>();
  if (/^(6391|632[23])/.test(cuenta) || /\b(?:CARTA[S]? NOTARIAL(?:ES)?|ASESORIA (?:CONTABLE|TRIBUTARIA|FINANCIERA|LEGAL)|DIAGNOSTICO (?:TRIBUTARIO|LABORAL)|(?:AREA|OFICINA|COORDINACION) ADMINISTRATIVA|GEREN(?:CIA|TE) GENERAL|ADMINISTRADOR,? PERSONAL|ADMINISTRADOR DE EMPRESAS|(?:EMPLEADOS?|AUXILIAR) DE OFICINA|OFICINISTA|ABOGADO|DIRECTORIO)\b/.test(texto)) areas.add('ADMINISTRACION');
  if (/\b(?:FUERZA DE VENTAS|PERSONAL DE VENTAS|COMISION(?:ES)? (?:DE|POR) VENTAS|AREA COMERCIAL|SECRETARIA,? COMERCIAL|GERENTE DE COMERCIALIZACION|PUBLICIDAD|MARKETING)\b/.test(texto)) areas.add('VENTAS');
  if (/\b(?:LINEA DE PRODUCCION|PERSONAL DE PLANTA|AREA DE OPERACIONES|CATASTRO|EMPADRONAMIENTO|SUPERVISOR DE CAMPO|MANO DE OBRA DIRECTA|OPERARIO DE PRODUCCION)\b/.test(texto)) areas.add('PRODUCCION');
  if (/\b(?:COBRADOR(?:A|ES)?|GESTION (?:DE )?(?:COBRANZAS?|CARTERA MOROS[AO])|RECUPERACION DE (?:CARTERA MOROS[AO]|COBRO)|SUPERVISION DE COBRANZAS?)\b/.test(texto)) areas.add('COBRANZAS');
  return areas.size === 1 ? [...areas][0] : 'PENDIENTE';
}

export function resolverCentroDelAsiento(client: PoolClient, empresa: string) {
  let catalogo: Map<string,string> | undefined;
  return async (referencia: string | null | undefined, cuenta: string, detalle: string) => {
    const codigo = referencia?.trim() || centroPorGasto(cuenta, detalle);
    if (!codigo) return null;
    if (!catalogo) {
      const cargar = () => client.query("SELECT id,codigo,is_active,codigo_visible FROM centros_costo WHERE empresa_id=$1 AND tipo_centro='AREA'", [empresa]);
      let {rows} = await cargar();
      if (centrosBase.some(([base]) => !rows.some(c => c.codigo.toUpperCase() === base))) {
        await crearCentrosBase(client, empresa);
        rows = (await cargar()).rows;
      }
      catalogo = new Map();
      for (const c of rows.filter(c => c.is_active)) {
        catalogo.set(c.id.toUpperCase(), c.id);
        catalogo.set(c.codigo.toUpperCase(), c.id);
        if(c.codigo_visible) catalogo.set(c.codigo_visible.toUpperCase(),c.id);
      }
    }
    // Catálogos personalizados conservan sus centros. Se exige selección si falta el sugerido.
    const id = catalogo.get(codigo.toUpperCase());
    if (!id) throw Error('CENTRO_COSTO_NO_DISPONIBLE: Seleccione un centro activo de la empresa (' + codigo + ').');
    return id;
  };
}

// Solo usar el cargo en meses comprendidos en el vínculo documentado.
export function centrosDelPadron(filas: Array<{tipo:string;doc:string;cargo?:string;ingreso?:string;cese?:string}>, mes:string) {
  const mapa=new Map<string,string>();
  for(const f of filas) {
    if (!f.tipo || !f.doc || !/^\d{4}-\d{2}-\d{2}$/.test(f.ingreso || '') || f.ingreso!.slice(0,7)>mes) continue;
    if (f.cese && (!/^\d{4}-\d{2}-\d{2}$/.test(f.cese) || f.cese.slice(0,7)<mes)) continue;
    const clave=f.tipo.padStart(2,'0')+':'+f.doc;
    const centro=centroPorGasto('6211',f.cargo) || 'PENDIENTE';
    mapa.set(clave, mapa.has(clave) && mapa.get(clave)!==centro ? 'PENDIENTE' : centro);
  }
  return mapa;
}
