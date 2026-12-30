const explicaciones: Record<string, string> = {
  CONSULTA_EN_ESPERA: 'Hay una descarga o revisión en curso. Espere a que termine y vuelva a intentar.',
  PERIODO_CERRADO: 'El período contable está cerrado. Solicite su reapertura antes de registrar cambios.',
  CONSULTA_RUC_NO_CONFIGURADA: 'La consulta de RUC aún no está configurada en el servidor. Comuníquese con el administrador.',
  CONSULTA_TC_CUOTA: 'Se alcanzó el límite de consultas del tipo de cambio. Intente nuevamente más tarde.',
  CONSULTA_TC_NO_ENCONTRADO: 'No se encontró un tipo de cambio publicado para la fecha seleccionada.',
  'Network Error': 'No se pudo conectar con el servidor. Revise su conexión e intente nuevamente.',
};

export function mensajeUsuario(valor: unknown): string {
  const mensaje = valor instanceof Error ? valor.message : typeof valor === 'string' ? valor : '';
  if (!mensaje.trim()) return 'No se pudo completar la operación. Intente nuevamente.';
  if (/SQLSTATE|duplicate key|violates .*constraint|syntax error|SELECT .* FROM|password=|Bearer /i.test(mensaje)) {
    return 'No se pudo guardar la información por una inconsistencia en los datos. Revise si el registro ya existe y comuníquese con soporte si el problema continúa.';
  }
  if (/timeout|timed out/i.test(mensaje)) return 'El servidor tardó demasiado en responder. Actualice la consulta antes de volver a guardar.';
  if (/Request failed with status code 5\d\d/i.test(mensaje)) return 'El servidor no pudo completar la operación. Intente nuevamente en unos momentos.';
  if (explicaciones[mensaje]) return explicaciones[mensaje];
  return mensaje.replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b\s*:?\s*/g, (codigo, posicion) => {
    const clave = codigo.trim().replace(/:$/, '').trim();
    const restante = mensaje.slice(posicion + codigo.length).trim();
    if (explicaciones[clave]) return restante ? '' : explicaciones[clave];
    if (restante && codigo.includes(':')) return '';
    const legible = clave.toLowerCase().replace(/_/g, ' ');
    return legible.charAt(0).toUpperCase() + legible.slice(1) + ' ';
  }).trim();
}

export function codigoError(valor: unknown): string {
  const error = valor as { mensajeOriginal?: string; message?: string } | null;
  return error?.mensajeOriginal || error?.message || '';
}
