import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, X509Certificate } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer, request } from 'node:https';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import express from 'express';
import { comprobarEquipo, consumirSegundoFactor, equipoVigente, equipoWeb, limitarIngreso, opcionesTLS, protegerWeb } from '../services/accesoWeb';
import { descargaPrivada, PermisosDescarga, validarHash } from '../services/descargaPrivada';

const equipo = { usuario: 'u1', instalacion: 'central1', huella: 'a'.repeat(64),
  vence: '2099-01-01T00:00:00Z', descarga: true };
process.env.ATLOB_PILOTO_WEB = '1';
delete process.env.WEB_ALERTAS_URL;

test('Rechaza equipos caducados, duplicados y de otro estudio', () => {
  assert.equal(equipoVigente([equipo], equipo.huella, 'central1'), equipo);
  for (const lista of [[], [equipo,equipo], [{ ...equipo, vence: '2000-01-01' }], [{ ...equipo, instalacion: 'otra' }]])
    assert.equal(equipoVigente(lista, equipo.huella, 'central1'), undefined);
});
test('Vincula JWT, usuario y segundo factor al certificado', () => {
  assert.throws(() => comprobarEquipo('u1', true, equipo.huella));
  equipoWeb.run(equipo, () => {
    comprobarEquipo('u1', true, equipo.huella);
    assert.throws(() => comprobarEquipo('u2', true, equipo.huella));
    assert.throws(() => comprobarEquipo('u1', false, equipo.huella));
    assert.throws(() => comprobarEquipo('u1', true, 'otro'));
  });
});
test('Controla reintentos y reutilización del segundo factor', () => {
  for (let i=0; i<10; i++) assert.ok(limitarIngreso('equipo', 0));
  assert.equal(limitarIngreso('equipo', 1), false);
  assert.ok(limitarIngreso('equipo', 300001));
  assert.ok(consumirSegundoFactor('u1','123456',0));
  assert.equal(consumirSegundoFactor('u1','123456',30000), false);
});
test('Permiso de un solo uso por sesión, reemplazo y caducidad', () => {
  const p = new PermisosDescarga();
  const a = p.emitir('sesion',0);
  assert.equal(p.consumir(a,'otra',1), false);
  assert.ok(p.consumir(a,'sesion',1));
  assert.equal(p.consumir(a,'sesion',2), false);
  const b = p.emitir('sesion',3);
  const c = p.emitir('sesion',4);
  assert.equal(p.consumir(b,'sesion',5), false);
  assert.equal(p.consumir(c,'sesion',60004), false);
});
test('Rechaza cambios en el contenido aprobado', () => {
  const bytes = Buffer.from('prueba');
  const hash = createHash('sha256').update(bytes).digest('hex');
  validarHash(bytes,hash);
  assert.throws(() => validarHash(Buffer.from('alterado'),hash));
});
test('TLS mutuo real, origen, revocación inmediata y bloqueo de descarga', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-tls-'));
  const bin = 'C:/Program Files/Git/usr/bin/openssl.exe';
  const openssl = (...args: string[]) => execFileSync(existsSync(bin) ? bin : 'openssl', args, { cwd: dir, stdio: 'pipe' });
  const leer = (f: string) => readFileSync(join(dir,f));
  const app = express();
  let licencia = true;
  app.use(protegerWeb(async () => licencia ? 'central1' : undefined));
  app.use(express.json());
  app.get('/', (_req,res) => res.sendStatus(200));
  app.use('/descargas', (req,_res,next) => {
    req.user = { id:'u1', mfaVerificado:true, puesto: { id:'abc', numero:1, huella: equipoWeb.getStore()!.huella } } as typeof req.user;
    next();
  }, descargaPrivada);
  try {
    openssl('req','-new','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=Prueba','-days','1','-keyout','ca.key','-out','ca.crt');
    for (const nombre of ['usuario','localhost']) {
      openssl('req','-new','-newkey','rsa:2048','-nodes','-subj','/CN='+nombre,'-keyout',nombre+'.key','-out',nombre+'.csr');
      openssl('x509','-req','-in',nombre+'.csr','-CA','ca.crt','-CAkey','ca.key','-CAcreateserial','-days','1','-out',nombre+'.crt');
    }
    const huella = new X509Certificate(leer('usuario.crt')).fingerprint256.replaceAll(':','').toLowerCase();
    const lista = join(dir,'equipos.json');
    writeFileSync(lista, JSON.stringify([{ ...equipo, huella }]));
    Object.assign(process.env, { WEB_ORIGEN: 'https://localhost', WEB_EQUIPOS: lista, WEB_CA_EQUIPOS: join(dir,'ca.crt'),
      SSL_KEY_PATH: join(dir,'localhost.key'), SSL_CERT_PATH: join(dir,'localhost.crt'), WEB_DESCARGAS: '0', WEB_SETUP: '' });
    const tls = createServer(opcionesTLS(),app);
    await new Promise<void>(ok => tls.listen(0,'127.0.0.1',ok));
    try {
      const direccion = tls.address();
      assert.ok(direccion && typeof direccion !== 'string');
      const port = direccion.port;
      const enviar = (path='/', certificado=true, origin='https://localhost', body={}) => new Promise<{status:number; data:string}>((ok,fail) => {
        const r = request({ hostname:'127.0.0.1', servername:'localhost', port, agent:false, ca:leer('ca.crt'),
          ...(certificado ? {key:leer('usuario.key'),cert:leer('usuario.crt')} : {}),
          path, method:path==='/'?'GET':'POST', headers: {host:'localhost', origin,'Content-Type':'application/json'} }, res => {
          let data='';
          res.on('data', d => data+=d);
          res.on('end',()=>ok({status:res.statusCode!,data}));
        });
        r.on('error',fail);
        r.end(path==='/' ? undefined : JSON.stringify(body));
      });
      await assert.rejects(enviar('/',false));
      assert.equal((await enviar()).status,200);
      assert.equal((await enviar('/',true,'https://otro.invalid')).status,403);
      assert.equal((await enviar('/descargas/permiso')).status,403);
      process.env.WEB_DESCARGAS='1';
      const permiso = JSON.parse((await enviar('/descargas/permiso')).data);
      assert.equal((await enviar('/descargas/windows',true,undefined,permiso)).status,503);
      assert.equal((await enviar('/descargas/windows',true,undefined,permiso)).status,403);
      licencia=false;
      assert.equal((await enviar()).status,403);
      licencia=true;
      writeFileSync(lista,'[]');
      assert.equal((await enviar()).status,403);
    } finally { tls.close(); }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
