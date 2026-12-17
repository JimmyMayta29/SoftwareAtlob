import { createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFile, realpath } from 'node:fs/promises';
import { basename, isAbsolute, join, relative } from 'node:path';
import { promisify } from 'node:util';
import { Router } from 'express';
import { equipoWeb, esWeb } from './accesoWeb';

export class PermisosDescarga {
  private permisos = new Map<string, { sesion: string; vence: number }>();
  emitir(sesion: string, ahora = Date.now()) {
    for (const [id, p] of this.permisos) {
      if (p.vence <= ahora || p.sesion === sesion) this.permisos.delete(id);
    }
    const id = randomBytes(32).toString('hex');
    this.permisos.set(id, { sesion, vence: ahora + 60000 });
    return id;
  }
  consumir(id: string, sesion: string, ahora = Date.now()) {
    const p = this.permisos.get(id);
    if (!p || p.sesion !== sesion) return false;
    this.permisos.delete(id);
    return p.vence > ahora;
  }
}

export function validarHash(datos: Buffer, esperado: string) {
  if (!/^[a-f0-9]{64}$/.test(esperado) || createHash('sha256').update(datos).digest('hex') !== esperado)
    throw Error('INSTALADOR_INVALIDO');
}

// Solo se sirve el mismo contenido que aprobó el responsable de la publicación.
async function instaladorVerificado() {
  const { WEB_SETUP, WEB_SHA256, WEB_FIRMANTE_SHA256, SystemRoot } = process.env;
  if (process.platform !== 'win32' || !SystemRoot || !WEB_SETUP || !isAbsolute(WEB_SETUP) ||
      !WEB_SHA256 || !WEB_FIRMANTE_SHA256 || !/^[a-f0-9]{64}$/.test(WEB_FIRMANTE_SHA256))
    throw Error('PUBLICACION_INCOMPLETA');
  const archivo = await realpath(WEB_SETUP);
  if (!/^ATLOB-ERP-Web-[0-9]+[.][0-9]+[.][0-9]+-Setup-x64\.exe$/i.test(basename(archivo)) || !relative(await realpath('dist'), archivo).startsWith('..\\'))
    throw Error('RUTA_INVALIDA');
  const { stdout } = await promisify(execFile)(
    join(SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command', `
      $ErrorActionPreference='Stop'
      $s=Get-AuthenticodeSignature -LiteralPath $env:WEB_SETUP
      if ($s.Status -ne 'Valid' -or $s.SignatureType -ne 'Authenticode') {exit 1}
      $hash=[Security.Cryptography.SHA256]::Create().ComputeHash($s.SignerCertificate.RawData)
      [BitConverter]::ToString($hash).Replace('-','').ToLowerInvariant()
      (Get-FileHash -LiteralPath $env:WEB_SETUP -Algorithm SHA256).Hash.ToLowerInvariant()
    `], { windowsHide: true, timeout: 30000, env: { SystemRoot, WEB_SETUP: archivo } });
  if (stdout.trim().split(/\s+/).join(':') !== WEB_FIRMANTE_SHA256 + ':' + WEB_SHA256)
    throw Error('FIRMA_INVALIDA');
  const datos = await readFile(archivo);
  validarHash(datos, WEB_SHA256);
  return datos;
}

const permisos = new PermisosDescarga();
export const descargaPrivada = Router();
let ocupada = false;
descargaPrivada.use((req, res, next) => {
  const equipo = equipoWeb.getStore();
  if (!esWeb() || process.env.WEB_DESCARGAS !== '1' || equipo?.descarga !== true ||
      !req.user?.mfaVerificado || !req.user.puesto || req.user.id !== equipo.usuario ||
      req.user.puesto.huella !== equipo.huella) return res.sendStatus(403);
  res.locals.sesion = [equipo.huella, req.user.id, req.user.puesto.id, req.empresaId].join(':');
  next();
});
descargaPrivada.post('/permiso', (_req, res) => {
  res.json({ permiso: permisos.emitir(res.locals.sesion) });
});
descargaPrivada.post('/windows', async (req, res) => {
  if (!permisos.consumir(req.body?.permiso, res.locals.sesion)) return res.sendStatus(403);
  if (ocupada) return res.sendStatus(429);
  ocupada = true;
  try {
    const datos = await instaladorVerificado();
    console.info(JSON.stringify({ evento: 'descarga_verificada', usuario: req.user!.id, fecha: new Date().toISOString() }));
    res.attachment('ATLOB-ERP-Web-Setup-x64.exe').send(datos);
  } catch { res.sendStatus(503); }
  finally { ocupada = false; }
});
