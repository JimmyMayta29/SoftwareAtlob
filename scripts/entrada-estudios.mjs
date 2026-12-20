import { createServer, request } from 'node:http';
import { readFileSync } from 'node:fs';

const mapa = JSON.parse(readFileSync(process.env.ERP_DIRECTORIO, 'utf8'));
const principal = mapa.principal;
const cuentas = new Map();
const usuarios = new Map();
for (const { correo, id, puerto } of mapa.usuarios) {
  const email = correo.trim().toLowerCase();
  if (!email || !id || cuentas.has(email) || usuarios.has(id) || !Number.isInteger(puerto)) {
    throw Error('DIRECTORIO_INVALIDO');
  }
  cuentas.set(email, puerto);
  usuarios.set(id, puerto);
}

// Solo selecciona el proceso. Cada backend verifica la firma, el puesto y los permisos
// con sus propias claves. Nunca se usa un host o puerto aportado por el cliente.
function destino(token) {
  try {
    const carga = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return usuarios.get(carga.sub) ?? principal;
  } catch { return principal; }
}

const servidor = createServer(async (req, res) => {
  const fallar = codigo => {
    if (!res.headersSent) res.writeHead(codigo, { 'Cache-Control': 'no-store' });
    res.end();
  };
  try {
    if (!req.url.startsWith('/') || req.url.startsWith('//')) return fallar(400);
    const ruta = req.url.split('?')[0].toLowerCase().replace(/\/$/, '');
    let puerto = destino(req.headers.authorization?.replace(/^Bearer /i, ''));
    let cuerpo;
    if (req.method === 'POST' && (ruta === '/api/auth/login' || ruta === '/api/auth/refresh')) {
      const partes = [];
      let bytes = 0;
      for await (const bloque of req) {
        bytes += bloque.length;
        if (bytes > 32768) return fallar(413);
        partes.push(bloque);
      }
      cuerpo = Buffer.concat(partes);
      let datos;
      try { datos = JSON.parse(cuerpo.toString()); } catch { return fallar(400); }
      if (ruta.endsWith('/login')) {
        const correo = String(datos?.email || datos?.usuario || '').trim().toLowerCase();
        puerto = cuentas.get(correo) ?? principal;
      } else puerto = destino(datos?.refreshToken);
    }
    const headers = { ...req.headers };
    for (const nombre of ['connection','proxy-connection','keep-alive','upgrade','transfer-encoding','te','trailer']) delete headers[nombre];
    if (cuerpo) headers['content-length'] = String(cuerpo.length);
    const salida = request({ host: '127.0.0.1', port: puerto, method: req.method, path: req.url, headers }, respuesta => {
      res.writeHead(respuesta.statusCode, respuesta.headers);
      respuesta.on('error', () => res.destroy());
      respuesta.pipe(res);
    });
    salida.on('error', () => fallar(502));
    salida.setTimeout(300000, () => salida.destroy());
    res.on('close', () => { if (!res.writableFinished) salida.destroy(); });
    req.on('error', () => salida.destroy());
    if (cuerpo) salida.end(cuerpo);
    else req.pipe(salida);
  } catch { fallar(502); }
});
servidor.listen(Number(process.env.PORT), '127.0.0.1');
