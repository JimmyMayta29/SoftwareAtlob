import { createServer } from 'node:net';
import { setTimeout as pausa } from 'node:timers/promises';
import type { RequestHandler } from 'express';

let escrituras = 0;
let pendientes = 0;
const central = () => process.env.ATLOB_PILOTO_WEB === '1';

export const priorizarEscrituras: RequestHandler = (req, res, next) => {
  if (central() && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      !/\/(backups|ple|respaldos)(\/|$)/.test(req.path)) {
    escrituras++;
    let abierta = true;
    const terminar = () => {
      if (abierta) escrituras--;
      abierta = false;
    };
    res.once('finish', terminar);
    res.once('close', terminar);
  }
  next();
};

// Linux libera el nombre abstracto al salir el proceso. No se transmite informacion
// entre estudios. Todos deben compartir el espacio de red del servidor central.
async function reservar(tipo: 'respaldo' | 'exportacion') {
  const servidor = createServer(socket => socket.destroy());
  return new Promise<(() => void) | null>((resolve, reject) => {
    servidor.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') resolve(null);
      else reject(error);
    });
    servidor.listen({ path: '\0atlob-erp-' + tipo, exclusive: true }, () => {
      resolve(() => servidor.close());
    });
  });
}

export async function conTurno<T>(tipo: 'respaldo' | 'exportacion', tarea: () => Promise<T>): Promise<T> {
  if (!central() || process.platform !== 'linux') return tarea();
  if (pendientes >= 8) throw new Error('COLA_OCUPADA');
  pendientes++;
  try {
    const inicio = Date.now();
    // Ceder primero a los registros que llegaron en la misma rafaga.
    await pausa(150);
    while (Date.now() - inicio < 75000) {
      if (!escrituras || Date.now() - inicio > 8000) {
        const liberar = await reservar(tipo);
        if (liberar) {
          try { return await tarea(); }
          finally { liberar(); }
        }
      }
      await pausa(200 + Math.floor(Math.random() * 150));
    }
    throw new Error('COLA_OCUPADA');
  } finally {
    pendientes--;
  }
}
