import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { setTimeout as pausa } from 'node:timers/promises';
import type { RequestHandler } from 'express';

let escrituras = 0;
let pendientes = 0;
let respaldoActivo = false;
const central = () => process.env.ATLOB_PILOTO_WEB === '1';

export const priorizarEscrituras: RequestHandler = (req, res, next) => {
  if (central() && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      !/\/(backups|ple|respaldos|auth\/login)(\/|$)/.test(req.path)) {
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
async function reservar(tipo: 'respaldo' | `respaldo-${number}` | 'exportacion') {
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

// Solo los respaldos por flujo pueden ocupar turnos adicionales. Si falta
// información de memoria, se conserva el único turno del servidor.
async function reservarTurno(tipo: 'respaldo' | 'exportacion', porFlujo: boolean) {
  const primero = await reservar(tipo);
  if (primero || tipo !== 'respaldo' || !porFlujo) return primero;
  if ((process.availableMemory?.() ?? 0) < 96 * 1024 * 1024) return null;
  const info = await readFile('/proc/meminfo', 'utf8').catch(() => '');
  const disponible = Number(info.match(/^MemAvailable:\s+(\d+)/m)?.[1] ?? 0) / 1024;
  const maximo = disponible >= 410 ? 4 : disponible >= 390 ? 2 : 1;
  for (let i = 2; i <= maximo; i++) {
    const liberar = await reservar(`respaldo-${i}`);
    if (liberar) return liberar;
  }
  return null;
}

export async function conTurno<T>(tipo: 'respaldo' | 'exportacion', tarea: () => Promise<T>, opciones: { porFlujo?: boolean } = {}): Promise<T> {
  if (!central() || process.platform !== 'linux') return tarea();
  if (pendientes >= 8) throw new Error('COLA_OCUPADA');
  pendientes++;
  try {
    const inicio = Date.now();
    // Ceder primero a los registros que llegaron en la misma rafaga.
    const respaldo = tipo === 'respaldo';
    await pausa(respaldo ? 15 : 150);
    while (Date.now() - inicio < 75000) {
      // Como máximo un respaldo por proceso, aunque haya turnos libres.
      if ((!respaldo || !respaldoActivo) && (!escrituras || Date.now() - inicio > 8000)) {
        if (respaldo) respaldoActivo = true;
        try {
          const liberar = await reservarTurno(tipo, opciones.porFlujo === true);
          if (liberar) {
            try { return await tarea(); }
            finally { liberar(); }
          }
        } finally {
          if (respaldo) respaldoActivo = false;
        }
      }
      await pausa(respaldo ? 35 + Math.floor(Math.random() * 30) : 200 + Math.floor(Math.random() * 150));
    }
    throw new Error('COLA_OCUPADA');
  } finally {
    pendientes--;
  }
}
