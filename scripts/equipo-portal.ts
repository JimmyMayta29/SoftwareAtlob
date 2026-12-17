import { X509Certificate } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync, unlinkSync, closeSync, openSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { equipoVigente } from '../server/services/accesoWeb';

const [accion, archivoCertificado, usuario, instalacion, vence, permiso] = process.argv.slice(2);
const archivo = process.env.WEB_EQUIPOS;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
if (!archivo || !isAbsolute(archivo) || !['alta','revocar'].includes(accion)) throw Error('PARAMETROS_INVALIDOS');
const cert = new X509Certificate(readFileSync(archivoCertificado));
const huella = cert.fingerprint256.replaceAll(':','').toLowerCase();
const lock = archivo + '.lock';
const fd = openSync(lock, 'wx', 0o600);
try {
  const lista = JSON.parse(readFileSync(archivo, 'utf8'));
  if (!Array.isArray(lista)) throw Error('REGISTRO_INVALIDO');
  const nueva = lista.filter(e => e.huella !== huella);
  if (accion === 'alta') {
    const ca = new X509Certificate(readFileSync(process.env.WEB_CA_EQUIPOS!));
    if (nueva.length !== lista.length || !uuid.test(usuario) || !uuid.test(instalacion) ||
        cert.ca || !ca.ca || !cert.verify(ca.publicKey) || Date.parse(cert.validFrom) > Date.now() ||
        Date.parse(vence) > Date.parse(cert.validTo) || !['descarga','web'].includes(permiso))
      throw Error('ALTA_INVALIDA');
    nueva.push({ huella, usuario, instalacion, vence, descarga: permiso === 'descarga' });
    if (!equipoVigente(nueva, huella, instalacion)) throw Error('EQUIPO_INVALIDO');
  } else if (nueva.length === lista.length) throw Error('EQUIPO_NO_REGISTRADO');
  const temporal = archivo + '.nuevo';
  writeFileSync(temporal, JSON.stringify(nueva, null, 2), { mode: 0o600, flag: 'wx' });
  renameSync(temporal, archivo);
  console.info(JSON.stringify({ evento: 'equipo_' + accion, fecha: new Date().toISOString(), equipo: huella.slice(0,12) }));
} finally {
  closeSync(fd);
  unlinkSync(lock);
}
