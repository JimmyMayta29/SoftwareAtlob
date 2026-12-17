import type { TipoCambioDTO } from './tipoCambioService';
export function validarFechaConsulta(fecha: string): boolean {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const valor = new Date(`${fecha}T00:00:00Z`);
  return Number.isFinite(valor.getTime()) && valor.toISOString().slice(0, 10) === fecha;
}
const importeValido = (valor: unknown) => (typeof valor === 'number' || typeof valor === 'string' && /^\d+(?:\.\d+)?$/.test(valor)) && Number.isFinite(Number(valor)) && Number(valor) > 0;
function leerRespuestaOficial(texto: string): any {
  try { return JSON.parse(texto); } catch { /* La fuente puede añadir un aviso técnico después del objeto JSON. */ }
  const contenido = texto.trim();
  if (!contenido.startsWith('{')) throw new Error('JSON_INVALIDO');
  let profundidad = 0, cadena = false, escape = false;
  for (let indice = 0; indice < contenido.length; indice++) {
    const caracter = contenido[indice];
    if (cadena) {
      if (escape) escape = false;
      else if (caracter === '\\') escape = true;
      else if (caracter === '"') cadena = false;
    } else {
      if (caracter === '"') cadena = true;
      else if (caracter === '{') profundidad++;
      else if (caracter === '}') {
        profundidad--;
        if (profundidad === 0) {
          const resto = contenido.slice(indice + 1).trim();
          if (!/^<br\s*\/?>/i.test(resto) || !/class=['"][^'"]*\bxdebug-error\b/i.test(resto)) throw new Error('JSON_INVALIDO');
          return JSON.parse(contenido.slice(0, indice + 1));
        }
      }
    }
  }
  throw new Error('JSON_INVALIDO');
}
async function consultarFuenteOficial(fecha: string): Promise<TipoCambioDTO> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04639PD-PD04640PD/json/${fecha}/${fecha}/esp`, {
      headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(12000),
    });
  } catch { throw new Error('CONSULTA_TC_NO_DISPONIBLE: No se pudo conectar con la fuente oficial SBS.'); }
  if (!respuesta.ok) throw new Error('CONSULTA_TC_NO_DISPONIBLE: La fuente oficial SBS no está disponible.');
  let datos: any;
  try { datos = leerRespuestaOficial(await respuesta.text()); } catch { throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: La fuente oficial no devolvió cotizaciones válidas.'); }
  const series = datos?.config?.series;
  if (!Array.isArray(series) || series.length !== 2 ||
    !/Sistema bancario SBS.*US\$.*Compra/i.test(series[0]?.name || '') || !/Sistema bancario SBS.*US\$.*Venta/i.test(series[1]?.name || '') || !Array.isArray(datos.periods)) {
    throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: Las series no corresponden a compra y venta SBS en dólares.');
  }
  const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Set','Oct','Nov','Dic'];
  const esperada = `${fecha.slice(8)}.${meses[Number(fecha.slice(5,7))-1]}.${fecha.slice(2,4)}`;
  if (!datos.periods.length) throw new Error('CONSULTA_TC_NO_ENCONTRADO: No hay cotización SBS publicada para esa fecha.');
  const filas = datos.periods.filter((fila: any) => fila?.name === esperada);
  if (filas.length !== 1 || !Array.isArray(filas[0].values) || filas[0].values.length !== 2) throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: La cotización oficial no coincide con la fecha solicitada.');
  const [compra, venta] = filas[0].values;
  if ([compra, venta].some(valor => typeof valor === 'string' && /^n\.?d\.?$/i.test(valor.trim()))) throw new Error('CONSULTA_TC_NO_ENCONTRADO: No hay cotización SBS publicada para esa fecha.');
  if (!importeValido(compra) || !importeValido(venta)) throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: Los importes oficiales no son válidos.');
  return { fecha, compra:Number(compra), venta:Number(venta), fuente:'SBS' };
}
export async function consultarTipoCambio(fecha: string, fuente: 'SUNAT' | 'SBS'): Promise<TipoCambioDTO> {
  if (!validarFechaConsulta(fecha)) throw new Error('FECHA_INVALIDA: Ingrese una fecha válida.');
  if (fuente !== 'SUNAT' && fuente !== 'SBS') throw new Error('FUENTE_INVALIDA: Elija SUNAT o SBS.');
  if (fuente === 'SBS') return consultarFuenteOficial(fecha);
  const token = process.env.TIPO_CAMBIO_API_TOKEN?.trim();
  const url = token
    ? `https://tipocambio.apisperu.com/api/v1/sunat?date=${fecha}`
    : `https://api.apis.net.pe/v1/tipo-cambio-sunat?fecha=${fecha}`;
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}`, Accept: 'application/json' } : { Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(6000),
    });
  } catch { throw new Error('CONSULTA_TC_NO_DISPONIBLE: No se pudo conectar con el servicio de tipo de cambio.'); }
  if (respuesta.status === 401 || respuesta.status === 403) throw new Error('CONSULTA_TC_CREDENCIAL: La credencial de tipo de cambio no fue aceptada.');
  if (respuesta.status === 404) throw new Error('CONSULTA_TC_NO_ENCONTRADO: No hay cotización publicada para esa fecha.');
  if (respuesta.status === 429) throw new Error('CONSULTA_TC_CUOTA: Se alcanzó el límite de consultas.');
  if (!respuesta.ok) throw new Error('CONSULTA_TC_NO_DISPONIBLE: El servicio de tipo de cambio no está disponible.');
  let datos: any;
  try { datos = await respuesta.json(); } catch { throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: El servicio no devolvió datos válidos.'); }
  if (!token) {
    if (datos?.origen !== 'SUNAT' || datos.moneda !== 'USD' || datos.fecha !== fecha ||
        !importeValido(datos.compra) || !importeValido(datos.venta)) {
      throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: Verifique la fecha, fuente y moneda de la cotización.');
    }
    return { fecha, fuente, compra: Number(datos.compra), venta: Number(datos.venta) };
  }
  const tasas = datos?.rates?.USD;
  if (datos?.success !== true || datos.date !== fecha || datos.source !== fuente || !importeValido(tasas?.buy) || !importeValido(tasas?.sell)) {
    throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: La cotización no corresponde a la fecha, fuente o moneda solicitadas.');
  }
  return { fecha: datos.date, fuente, compra: Number(tasas.buy), venta: Number(tasas.sell) };
}
