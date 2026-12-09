import { createPrivateKey } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { emitirLicencia } from '../server/services/licenciaFirmada';

const [instalacion, plan, modalidad, usuarios, archivoClave, archivoSalida, inicio] = process.argv.slice(2);
if (!instalacion || !(plan === 'DEMO' || plan === 'MENSUAL' || plan === 'ANUAL') ||
    !(modalidad === 'LOCAL' || modalidad === 'CENTRAL') || !/^[1-9]\d*$/.test(usuarios ?? '') || !archivoClave || !archivoSalida) {
  throw new Error('Uso: emitir-licencia UUID DEMO|MENSUAL|ANUAL LOCAL|CENTRAL USUARIOS CLAVE_PRIVADA SALIDA [INICIO_ISO]');
}
const clave = createPrivateKey(readFileSync(archivoClave));
const token = emitirLicencia({ instalacion, plan, modalidad, maxUsuarios: Number(usuarios) }, clave, inicio ? new Date(inicio) : undefined);
writeFileSync(archivoSalida, `${token}\n`, { flag: 'wx', mode: 0o600 });
console.log('Licencia generada.');
