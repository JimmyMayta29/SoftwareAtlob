import { sign, verify, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';

interface CondicionesLicencia {
  instalacion: string;
  plan: 'DEMO' | 'MENSUAL' | 'ANUAL';
  modalidad: 'LOCAL' | 'CENTRAL';
  maxUsuarios: number;
}

interface LicenciaFirmada extends CondicionesLicencia {
  version: 1;
  vigenteDesde: string;
  vigenteHasta: string;
}

function invalida(): never {
  throw new Error('LICENCIA_INVALIDA');
}

function validarCondiciones(datos: CondicionesLicencia) {
  if (typeof datos.instalacion !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(datos.instalacion) ||
      !['DEMO', 'MENSUAL', 'ANUAL'].includes(datos.plan) || !['LOCAL', 'CENTRAL'].includes(datos.modalidad) ||
      !Number.isSafeInteger(datos.maxUsuarios) || datos.maxUsuarios < 1) invalida();
}

function vencimiento(plan: CondicionesLicencia['plan'], desde: Date) {
  const hasta = new Date(desde);
  if (plan === 'DEMO') {
    hasta.setUTCDate(hasta.getUTCDate() + 14);
  } else {
    const dia = hasta.getUTCDate();
    hasta.setUTCDate(1);
    hasta.setUTCMonth(hasta.getUTCMonth() + (plan === 'ANUAL' ? 12 : 1));
    const ultimo = new Date(hasta);
    ultimo.setUTCMonth(ultimo.getUTCMonth() + 1, 0);
    hasta.setUTCDate(Math.min(dia, ultimo.getUTCDate()));
  }
  return hasta.toISOString();
}

export function emitirLicencia(datos: CondicionesLicencia, clave: KeyObject, desde = new Date()): string {
  validarCondiciones(datos);
  if (clave.type !== 'private' || clave.asymmetricKeyType !== 'ed25519' || !Number.isFinite(desde.getTime())) invalida();
  const licencia: LicenciaFirmada = {
    ...datos, version: 1, vigenteDesde: desde.toISOString(), vigenteHasta: vencimiento(datos.plan, desde),
  };
  const carga = Buffer.from(JSON.stringify(licencia));
  return `${carga.toString('base64url')}.${sign(null, carga, clave).toString('base64url')}`;
}

export function verificarLicencia(token: string, clave: KeyObject, instalacion: string, modalidad: CondicionesLicencia['modalidad']): LicenciaFirmada {
  if (token.length > 4096 || !/^[\w-]+\.[\w-]+$/.test(token) || clave.type !== 'public' || clave.asymmetricKeyType !== 'ed25519') invalida();
  const [cargaCodificada, firmaCodificada] = token.split('.');
  const carga = Buffer.from(cargaCodificada, 'base64url');
  const firma = Buffer.from(firmaCodificada, 'base64url');
  if (carga.toString('base64url') !== cargaCodificada || firma.toString('base64url') !== firmaCodificada || !verify(null, carga, clave, firma)) invalida();
  try {
    const datos: LicenciaFirmada = JSON.parse(carga.toString('utf8'));
    validarCondiciones(datos);
    if (datos.version !== 1 || datos.instalacion !== instalacion || datos.modalidad !== modalidad ||
        new Date(datos.vigenteDesde).toISOString() !== datos.vigenteDesde ||
        datos.vigenteHasta !== vencimiento(datos.plan, new Date(datos.vigenteDesde))) invalida();
    return datos;
  } catch {
    return invalida();
  }
}

export function licenciaFirmadaConfigurada(): boolean {
  return Boolean(process.env.LICENCIA_ARCHIVO || process.env.LICENCIA_CLAVE_PUBLICA || process.env.ATLOB_PILOTO_WEB === '1');
}

export function leerArchivosLicencia() {
  const archivo = process.env.LICENCIA_ARCHIVO;
  const clavePublica = process.env.LICENCIA_CLAVE_PUBLICA;
  if (!archivo || !clavePublica) invalida();
  return { token: readFileSync(archivo, 'utf8').trim(), clave: readFileSync(clavePublica) };
}

export function permiteOperacionConLicenciaVencida(metodo: string, ruta: string) {
  return ['GET', 'HEAD', 'OPTIONS'].includes(metodo) ||
    (metodo === 'POST' && /^\/empresas\/[0-9a-f-]+\/backups\/(?:generar|verificar)\/?$/i.test(ruta));
}
