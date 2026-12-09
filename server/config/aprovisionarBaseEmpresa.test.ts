import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { env } from './env';

const prueba = '04fd4a20-e836-4a88-af67-7b8b77ba29d0';
const controlAnterior = process.env.DATABASE_URL;
process.env.DATABASE_URL = 'postgresql://rol_control:secreto-control@127.0.0.1:5433/control?sslmode=require';
try {
  const { identidadBaseAutomatica, urlBaseAutomatica, claveRolBaseAutomatica } = await import('./aprovisionarBaseEmpresa');
  const identidad = identidadBaseAutomatica(prueba);
  assert.equal(identidad.base, 'atlob_e_04fd4a20e8364a88af677b8b77ba29d0');
  assert.equal(identidad.rol, 'atlob_r_04fd4a20e8364a88af677b8b77ba29d0');
  assert.throws(() => identidadBaseAutomatica('otro-nombre'), /EMPRESA_ID_INVALIDO/);
  const url = new URL(urlBaseAutomatica(prueba));
  assert.equal(url.username, identidad.rol);
  assert.equal(url.pathname, `/${identidad.base}`);
  assert.equal(url.port, '5433');
  assert.equal(url.searchParams.get('sslmode'), 'require');
  assert(!url.toString().includes('secreto-control'));
  assert.equal(url.password, claveRolBaseAutomatica(prueba));
  assert.equal(urlBaseAutomatica(prueba), urlBaseAutomatica(prueba.toUpperCase()));
  assert.notEqual(claveRolBaseAutomatica(prueba), claveRolBaseAutomatica('04fd4a20-e836-4a88-af67-7b8b77ba29d1'));
  const clave = env.BACKUP_ENCRYPTION_KEY;
  try {
    env.BACKUP_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    assert.notEqual(url.password, claveRolBaseAutomatica(prueba));
  } finally {
    env.BACKUP_ENCRYPTION_KEY = clave;
  }
  console.log('Preparación de empresa: identidad aislada, claves separadas y conexión reproducible verificadas.');
} finally {
  if (controlAnterior === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = controlAnterior;
}
