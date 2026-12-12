export type EstadoContribuyente = 'ACTIVO' | 'SUSPENDIDO' | 'BAJA' | 'DESCONOCIDO';
export type CondicionDomicilio = 'HABIDO' | 'NO_HABIDO' | 'DESCONOCIDO';
export interface DatosContribuyente {
  ruc: string;
  razonSocial: string;
  estado: EstadoContribuyente;
  condicion: CondicionDomicilio;
  direccion: string;
  departamento?: string;
  provincia?: string;
  distrito?: string;
  ubigeo?: string;
  esAgenteRetencion?: boolean;
  esBuenContribuyente?: boolean;
}
const texto = (value: unknown): string => typeof value === 'string' ? value.trim() : '';

export function validarNumeroRuc(ruc: string): { valido: boolean; error?: string } {
  if (typeof ruc !== 'string' || !/^(10|15|17|20)\d{9}$/.test(ruc.trim())) {
    return { valido: false, error: 'El RUC debe tener 11 dígitos e iniciar con 10, 15, 17 o 20.' };
  }
  const numero = ruc.trim();
  const factores = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = factores.reduce((valor, factor, indice) => valor + Number(numero[indice]) * factor, 0);
  const digito = 11 - suma % 11;
  if (Number(numero[10]) !== (digito === 10 ? 0 : digito === 11 ? 1 : digito)) {
    return { valido: false, error: 'Dígito verificador del RUC inválido.' };
  }
  return { valido: true };
}
export function normalizarEstado(valor: unknown): EstadoContribuyente {
  const estado = texto(valor).toUpperCase();
  if (estado === 'ACTIVO') return 'ACTIVO';
  if (estado.includes('BAJA')) return 'BAJA';
  if (estado.includes('SUSP')) return 'SUSPENDIDO';
  return 'DESCONOCIDO';
}
export function normalizarCondicion(valor: unknown): CondicionDomicilio {
  const condicion = texto(valor).toUpperCase().replace(/_/g, ' ');
  if (condicion === 'HABIDO') return 'HABIDO';
  if (condicion === 'NO HABIDO') return 'NO_HABIDO';
  return 'DESCONOCIDO';
}
export async function consultarContribuyente(rucEntrada: string): Promise<DatosContribuyente> {
  const validacion = validarNumeroRuc(rucEntrada);
  if (!validacion.valido) throw new Error(validacion.error);
  const ruc = rucEntrada.trim();
  const token = process.env.APISPERU_TOKEN?.trim();
  if (!token) throw new Error('CONSULTA_RUC_NO_CONFIGURADA: Configure la credencial de consulta RUC en el servidor.');
  let respuesta: Response;
  try {
    respuesta = await fetch(`https://dniruc.apisperu.com/api/v1/ruc/${ruc}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(6000),
    });
  } catch { throw new Error('CONSULTA_RUC_NO_DISPONIBLE: No se pudo conectar con el servicio de consulta RUC.'); }
  if (respuesta.status === 401 || respuesta.status === 403) throw new Error('CONSULTA_RUC_CREDENCIAL: La credencial de consulta RUC no fue aceptada.');
  if (respuesta.status === 429) throw new Error('CONSULTA_RUC_CUOTA: Se alcanzó el límite de consultas.');
  if (respuesta.status === 404) throw new Error('CONSULTA_RUC_NO_ENCONTRADO: No se encontró el RUC.');
  if (!respuesta.ok) throw new Error('CONSULTA_RUC_NO_DISPONIBLE: El servicio de consulta RUC no está disponible.');
  let datos: any;
  try { datos = await respuesta.json(); } catch { throw new Error('CONSULTA_RUC_RESPUESTA_INVALIDA: El servicio no devolvió datos válidos.'); }
  if (!datos || Array.isArray(datos) || datos.success === false || datos.ruc !== ruc || !texto(datos.razonSocial)) {
    throw new Error('CONSULTA_RUC_RESPUESTA_INVALIDA: La respuesta no corresponde al contribuyente solicitado.');
  }
  return { ruc, razonSocial: texto(datos.razonSocial), direccion: texto(datos.direccion),
    estado: normalizarEstado(datos.estado), condicion: normalizarCondicion(datos.condicion),
    departamento: texto(datos.departamento) || undefined, provincia: texto(datos.provincia) || undefined,
    distrito: texto(datos.distrito) || undefined, ubigeo: texto(datos.ubigeo) || undefined,
    esAgenteRetencion: typeof datos.esAgenteRetencion === 'boolean' ? datos.esAgenteRetencion : undefined,
    esBuenContribuyente: typeof datos.esBuenContribuyente === 'boolean' ? datos.esBuenContribuyente : undefined };
}
