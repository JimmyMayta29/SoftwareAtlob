import type { RequestHandler } from 'express';
import { gzip } from 'node:zlib';

export const comprimirLecturas: RequestHandler = (req, res, next) => {
  if (req.method === 'GET' && /^\/empresas\/[^/]+\/(libro-diario|libro-mayor|registro-compras|registro-ventas|panel-contable|asientos)$/.test(req.path)) {
    res.vary('Accept-Encoding');
    if (req.acceptsEncodings('gzip', 'identity') === 'gzip') {
      const json = res.json.bind(res);
      res.json = body => {
        if (res.statusCode !== 200 || res.hasHeader('Content-Encoding')) return json(body);
        const texto = JSON.stringify(body);
        res.type('application/json');
        if (!texto || texto.length < 4096) return res.send(texto);
        gzip(texto, { level: 1 }, (error, datos) => {
          if (res.destroyed || res.writableEnded) return;
          if (error) res.send(texto);
          else res.set('Content-Encoding', 'gzip').send(datos);
        });
        return res;
      };
    }
  }
  next();
};
