import { closeDatabase, initializeDatabase } from '../server/config/database';
import { migrarEmpresaABase } from '../server/services/trasladoEmpresaService';
import { sanitizarMensaje } from '../server/utils/seguridadDatos';
import { DESTINO_AUTOMATICO } from '../server/config/aprovisionarBaseEmpresa';

async function ejecutar() {
  const [empresaId, usuarioId, alias = DESTINO_AUTOMATICO, ...resto] = process.argv.slice(2);
  if (!empresaId || !usuarioId || resto.length) {
    throw new Error('Uso: npm run empresa:migrar -- <UUID empresa> <UUID administrador> [alias de destino]');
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
