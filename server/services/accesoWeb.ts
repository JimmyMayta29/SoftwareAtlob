import { createHash } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { TLSSocket } from 'node:tls';
import { isIP } from 'node:net';
import type { RequestHandler } from 'express';

interface Equipo {
  huella: string;
  usuario: string;
  instalacion: string;
  vence: string;
  descarga: boolean;
}
export const equipoWeb = new AsyncLocalStorage<Equipo>();
export const esWeb = () => process.env.ATLOB_PILOTO_WEB === '1' && process.env.ATLOB_SERVIDOR_ADMINISTRADO !== '1';

/** El servicio administrado termina HTTPS en la entrada y solo acepta su conexión local. */
export function configuracionServidorAdministrado(config: NodeJS.ProcessEnv = process.env): string | undefined {
  if (config.ATLOB_SERVIDOR_ADMINISTRADO !== '1') return;
  let origen: URL;
  try { origen = new URL(config.WEB_ORIGEN || ''); }
  catch { throw Error('SERVIDOR_ADMINISTRADO_CONFIGURACION_INVALIDA'); }
  if (config.ATLOB_PILOTO_WEB !== '1' || config.NODE_ENV !== 'production' || config.HOST !== '127.0.0.1' ||
      origen.protocol !== 'https:' || origen.origin !== config.WEB_ORIGEN || origen.username || origen.password)
    throw Error('SERVIDOR_ADMINISTRADO_CONFIGURACION_INVALIDA');
  return origen.origin;
}

export function protegerServidorAdministrado(origen: string): RequestHandler {
  const host = new URL(origen).host.toLowerCase();
  return (req, res, next) => {
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
    const saludLocal = ['GET', 'HEAD'].includes(req.method) && req.path === '/api/health' &&
      /^127\.0\.0\.1:\d+$/.test(req.headers.host || '');
    if (!local || ((req.headers.host || '').toLowerCase() !== host && !saludLocal) ||
        (req.headers.origin !== undefined && req.headers.origin !== origen)) return void res.sendStatus(403);
    res.set({ 'Cache-Control': 'private, no-store', 'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy': "frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff' });
    // La entrada local es el único salto permitido. Descartar direcciones reenviadas arbitrarias.
    const cliente = req.headers['cf-connecting-ip'];
    delete req.headers['x-forwarded-for'];
    delete req.headers['cf-connecting-ip'];
    if (typeof cliente === 'string' && isIP(cliente)) req.headers['x-forwarded-for'] = cliente;
    next();
  };
}

export function opcionesTLS() {
  const { SSL_KEY_PATH, SSL_CERT_PATH, WEB_CA_EQUIPOS, WEB_EQUIPOS, WEB_ORIGEN } = process.env;
  if (!SSL_KEY_PATH || !SSL_CERT_PATH || !WEB_CA_EQUIPOS || !WEB_EQUIPOS ||
      !WEB_ORIGEN?.startsWith('https://') || new URL(WEB_ORIGEN).origin !== WEB_ORIGEN)
    throw Error('CONFIGURACION_TLS_INCOMPLETA');
  return { key: readFileSync(SSL_KEY_PATH), cert: readFileSync(SSL_CERT_PATH),
    ca: readFileSync(WEB_CA_EQUIPOS), requestCert: true, rejectUnauthorized: true,
    minVersion: 'TLSv1.3' as const };
}

export function equipoVigente(lista: Equipo[], huella: string, instalacion: string) {
  if (!/^[a-f0-9]{64}$/.test(huella)) return;
  const registros = lista.filter(e => e.huella === huella);
  const e = registros[0];
  if (registros.length === 1 && e.instalacion === instalacion && typeof e.usuario === 'string'
      && e.usuario && Date.parse(e.vence) > Date.now()) return e;
}

export function comprobarEquipo(usuario: string, mfa: boolean, huella?: string) {
  if (!esWeb()) return;
  const equipo = equipoWeb.getStore();
  if (!mfa || !equipo || equipo.usuario !== usuario || equipo.huella !== huella)
    throw Error('ACCESO_WEB_DENEGADO');
}

const consumidos = new Map<string, number>();
export function consumirSegundoFactor(usuario: string, codigo: string, ahora = Date.now()) {
  const clave = createHash('sha256').update(usuario + ':' + codigo).digest('hex');
  for (const [k, vence] of consumidos) if (vence <= ahora) consumidos.delete(k);
  if (consumidos.has(clave)) return false;
  consumidos.set(clave, ahora + 90000);
  return true;
}

const intentos = new Map<string, { hasta: number; cantidad: number }>();
export function limitarIngreso(huella: string, ahora = Date.now()) {
  let registro = intentos.get(huella);
  if (!registro || registro.hasta <= ahora) {
    registro = { hasta: ahora + 300000, cantidad: 0 };
    intentos.set(huella, registro);
  }
  return ++registro.cantidad <= 10;
}

let siguienteAviso = 0;
export function alertar(evento: 'limite_ingresos'|'servicio_no_disponible'|'fallo_tls') {
  if (Date.now() < siguienteAviso) return;
  siguienteAviso = Date.now() + 60000;
  const body = JSON.stringify({ sistema: 'ERP', evento, fecha: new Date().toISOString() });
  console.error(body);
  const destino = process.env.WEB_ALERTAS_URL;
  if (destino?.startsWith('https://')) {
    void fetch(destino, { method: 'POST', body, headers: {'Content-Type':'application/json'},
      redirect: 'error', signal: AbortSignal.timeout(5000) })
      .then(r => { if (!r.ok) console.error('ALERTA_NO_ENTREGADA'); })
      .catch(() => console.error('ALERTA_NO_ENTREGADA'));
  }
}

export function protegerWeb(licencia: () => Promise<string | undefined>): RequestHandler {
  return async (req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; font-src 'self' data:" });
    res.once('finish', () => {
      if (res.statusCode === 429) alertar('limite_ingresos');
      if (res.statusCode >= 500) alertar('servicio_no_disponible');
      if (res.statusCode >= 400) console.warn(JSON.stringify({ evento: 'web_rechazo', estado: res.statusCode,
        fecha: new Date().toISOString() }));
    });
    try {
      const origen = process.env.WEB_ORIGEN;
      if (!origen || 'https://' + req.headers.host !== origen ||
          (req.headers.origin && req.headers.origin !== origen) ||
          (!['GET','HEAD'].includes(req.method) && req.headers.origin !== origen) ||
          !(req.socket instanceof TLSSocket) || !req.socket.authorized) return res.sendStatus(403);
      const cert = req.socket.getPeerCertificate();
      if (!cert.fingerprint256 || !(Date.parse(cert.valid_to) > Date.now())) return res.sendStatus(403);
      const huella = cert.fingerprint256.replaceAll(':', '').toLowerCase();
      const id = await licencia();
      if (!id) return res.sendStatus(403);
      const equipo = equipoVigente(JSON.parse(readFileSync(process.env.WEB_EQUIPOS!, 'utf8')), huella, id);
      if (!equipo) return res.sendStatus(403);
      delete req.headers['x-forwarded-for'];
      delete req.headers['cf-connecting-ip'];
      if (/^\/api\/auth\/login\/?$/i.test(req.path) && !limitarIngreso(huella)) return res.sendStatus(429);
      equipoWeb.run(equipo, next);
    } catch { return res.sendStatus(503); }
  };
}
