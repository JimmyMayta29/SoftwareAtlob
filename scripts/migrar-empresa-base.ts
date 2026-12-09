import { closeDatabase, initializeDatabase } from '../server/config/database';
import { migrarEmpresaABase } from '../server/services/trasladoEmpresaService';
import { sanitizarMensaje } from '../server/utils/seguridadDatos';

async function ejecutar() {
  const [empresaId, usuarioId, alias, ...resto] = process.argv.slice(2);
  if (!empresaId || !usuarioId || !alias || resto.length) {
    throw new Error('Uso: npm run empresa:migrar -- <UUID empresa> <UUID administrador> <EMPRESA_DATABASE_URL_DESTINO>');
  }
  await initializeDatabase();
  try {
    console.log(await migrarEmpresaABase({ empresaId, usuarioId, alias }));
  } finally {
    await closeDatabase();
  }
}

ejecutar().catch(error => {
  console.error(sanitizarMensaje(error, 'La migración de empresa no se pudo completar.'));
  process.exitCode = 1;
});
