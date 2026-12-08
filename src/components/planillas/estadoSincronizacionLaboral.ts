export function demoraSincronizacionLaboral(estado: any, actualizadoEn: number, ultimoIntento: number, ahora: number) {
  if (['CAPTCHA_REQUERIDO','CREDENCIALES_RECHAZADAS'].includes(estado?.estado)) return null;
  const siguiente = estado?.esperar_ms !== undefined ? actualizadoEn + Number(estado.esperar_ms) : Date.parse(estado?.proxima_consulta || '') || 0;
  if (['CONSULTANDO','APLICANDO'].includes(estado?.estado) && siguiente > ahora) return null;
  return Math.max(1000, siguiente-ahora, ultimoIntento+60000-ahora);
}
