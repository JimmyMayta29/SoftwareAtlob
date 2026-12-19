// Agrupar solo antes de consultar. Nunca conservar resultados ni aceptar solicitudes
// nuevas en una lectura ya iniciada, incluso si la consulta sigue en curso.
export function agruparLecturas<T>(esperaMs: number) {
  const pendientes = new Map<string, Promise<T>>();
  return (clave: string, leer: () => Promise<T>): Promise<T> => {
    if (process.env.ATLOB_PILOTO_WEB !== '1') return leer();
    const previa = pendientes.get(clave);
    if (previa) return previa;
    if (pendientes.size >= 256) return leer();
    const tarea = new Promise<void>(resolver => setTimeout(resolver, esperaMs)).then(() => {
      pendientes.delete(clave);
      return leer();
    });
    pendientes.set(clave, tarea);
    return tarea;
  };
}
