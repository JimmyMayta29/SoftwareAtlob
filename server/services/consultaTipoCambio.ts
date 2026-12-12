import type { TipoCambioDTO } from './tipoCambioService';
export function validarFechaConsulta(fecha: string): boolean {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const valor = new Date(`${fecha}T00:00:00Z`);
  return Number.isFinite(valor.getTime()) && valor.toISOString().slice(0, 10) === fecha;
}
export async function consultarTipoCambio(fecha: string, fuente: 'SUNAT' | 'SBS'): Promise<TipoCambioDTO> {
  if (!validarFechaConsulta(fecha)) throw new Error('FECHA_INVALIDA: Ingrese una fecha válida.');
  if (fuente !== 'SUNAT' && fuente !== 'SBS') throw new Error('FUENTE_INVALIDA: Elija SUNAT o SBS.');
  const token = process.env.TIPO_CAMBIO_API_TOKEN?.trim();
  if (!token) throw new Error('CONSULTA_TC_NO_CONFIGURADA: Configure la credencial propia del servicio de tipo de cambio en el servidor.');
  let respuesta: Response;
  try {
    respuesta = await fetch(`https://tipocambio.apisperu.com/api/v1/${fuente.toLowerCase()}?date=${fecha}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(6000),
    });
  } catch { throw new Error('CONSULTA_TC_NO_DISPONIBLE: No se pudo conectar con el servicio de tipo de cambio.'); }
  if (respuesta.status === 401 || respuesta.status === 403) throw new Error('CONSULTA_TC_CREDENCIAL: La credencial de tipo de cambio no fue aceptada.');
  if (respuesta.status === 404) throw new Error('CONSULTA_TC_NO_ENCONTRADO: No hay cotización publicada para esa fecha.');
  if (respuesta.status === 429) throw new Error('CONSULTA_TC_CUOTA: Se alcanzó el límite de consultas.');
  if (!respuesta.ok) throw new Error('CONSULTA_TC_NO_DISPONIBLE: El servicio de tipo de cambio no está disponible.');
  let datos: any;
  try { datos = await respuesta.json(); } catch { throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: El servicio no devolvió datos válidos.'); }
  const tasas = datos?.rates?.USD;
  const importeValido = (valor: unknown) => (typeof valor === 'number' || typeof valor === 'string' && /^\d+(?:\.\d+)?$/.test(valor)) && Number.isFinite(Number(valor)) && Number(valor) > 0;
  if (datos?.success !== true || datos.date !== fecha || datos.source !== fuente || !importeValido(tasas?.buy) || !importeValido(tasas?.sell)) {
    throw new Error('CONSULTA_TC_RESPUESTA_INVALIDA: La cotización no corresponde a la fecha, fuente o moneda solicitadas.');
  }
  return { fecha: datos.date, fuente, compra: Number(tasas.buy), venta: Number(tasas.sell) };
}
