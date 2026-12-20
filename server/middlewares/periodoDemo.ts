import { ANIO_DEMO, MES_DEMO, PERIODO_DEMO } from '../../shared/periodoDemo';

// Solo campos que identifican el período contable. Los vencimientos pueden ser posteriores.
export function fueraDePeriodoDemo(datos: unknown): boolean {
  if (!datos || typeof datos !== 'object' || Buffer.isBuffer(datos)) return false;
  const pendientes: object[] = [datos];
  while (pendientes.length) {
    for (const [campo, valor] of Object.entries(pendientes.pop()!)) {
      if (valor == null || valor === '') continue;
      if (typeof valor === 'object') {
        pendientes.push(valor);
        continue;
      }
      const nombre = campo.toLowerCase().replaceAll('_', '');
      const texto = String(valor).trim();
      if (['anio', 'ejercicio', 'aniocontable'].includes(nombre) && /^\d{4}$/.test(texto) && Number(texto) !== ANIO_DEMO) return true;
      if (nombre === 'mes' && /^\d{1,2}$/.test(texto) && Number(texto) !== MES_DEMO) return true;
      if (!/^(?:periodo(?:id|desde|hasta|inicio|fin|contable)?|codigoperiodo|mes|fechacontable|fecha|codigo)$/.test(nombre)) continue;
      const match = /^(?:per-)?(\d{4})-?(\d{2})(?:-\d{2}(?:T.*)?)?$/.exec(texto);
      if (match && (nombre !== 'codigo' || texto.includes('-')) && match[1] + '-' + match[2] !== PERIODO_DEMO) return true;
    }
  }
  return false;
}
