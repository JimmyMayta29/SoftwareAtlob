// Un conector pesado por proceso de estudio. La espera no retiene procesos hijos.
let ocupado = false;
const cola: Array<() => void> = [];

export async function turnoSunat<T>(ejecutar: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  if (ocupado) {
    if (cola.length >= 8) throw new Error('SUNAT_OCUPADO');
    await new Promise<void>((resolve, reject) => {
      const limpiar = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancelar);
      };
      const continuar = () => { limpiar(); resolve(); };
      const cancelar = () => {
        limpiar();
        cola.splice(cola.indexOf(continuar), 1);
        reject(signal?.reason ?? new Error('SUNAT_OCUPADO'));
      };
      const timer = setTimeout(cancelar, 60000);
      cola.push(continuar);
      signal?.addEventListener('abort', cancelar, { once: true });
    });
  }
  ocupado = true;
  try {
    signal?.throwIfAborted();
    return await ejecutar();
  } finally {
    const siguiente = cola.shift();
    if (siguiente) siguiente();
    else ocupado = false;
  }
}
