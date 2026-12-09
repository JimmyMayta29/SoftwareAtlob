import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { MetadatosBackupItem } from '../../services/backupEmpresaService';

export function verificarRespaldoEnOtroProceso(
  respaldo: MetadatosBackupItem,
  otraEmpresaId: string,
  clave: string,
  connectionString = '',
) {
  const prueba = spawnSync(process.execPath, [
    '--import', 'tsx', fileURLToPath(import.meta.url), '--leer-respaldo',
    respaldo.empresaId, otraEmpresaId, respaldo.id, respaldo.hashSha256,
  ], {
    env: { ...process.env, NODE_ENV: 'test', DOTENV_CONFIG_PATH: '', DATABASE_URL: connectionString },
    input: clave,
    encoding: 'utf8',
    timeout: 30_000,
    windowsHide: true,
  });
  assert.ifError(prueba.error);
  assert.equal(prueba.status, 0, prueba.stderr || prueba.stdout);
}

if (process.argv[2] === '--leer-respaldo') {
  const { default: express } = await import('express');
  const { db, initializeDatabase, closeDatabase } = await import('../../config/database');
  const { backupEmpresaController } = await import('../../controllers/backupEmpresaController');
  const { backupEmpresaService } = await import('../../services/backupEmpresaService');
  const [, , , empresaId, otraEmpresaId, backupId, hashEsperado] = process.argv;
  const clave = readFileSync(0, 'utf8');
  const app = express();
  app.get('/empresas/:empresaId/backups', backupEmpresaController.listar);
  app.get('/empresas/:empresaId/backups/:backupId/descargar', backupEmpresaController.descargar);
  const servidor = app.listen(0, '127.0.0.1');

  try {
    await once(servidor, 'listening');
    if (process.env.DATABASE_URL) {
      await initializeDatabase();
      assert(db.isPostgresConnected(), 'El segundo proceso debe conectarse a PostgreSQL real');
    }
    const direccion = servidor.address();
    assert(direccion && typeof direccion !== 'string');
    const url = (id: string) => `http://127.0.0.1:${direccion.port}/empresas/${id}/backups`;
    const lista = await fetch(url(empresaId));
    assert.equal(lista.status, 200);
    const { data } = await lista.json() as { data: MetadatosBackupItem[] };
    const metadata = data.find(item => item.id === backupId);
    assert(metadata, 'El catálogo de un servidor nuevo debe contener el respaldo generado');
    assert.equal(metadata.hashSha256, hashEsperado);
    assert(!('archivoZipBuffer' in metadata));
    const descarga = await fetch(`${url(empresaId)}/${backupId}/descargar`);
    assert.equal(descarga.status, 200, 'El ZIP cifrado debe estar disponible en el segundo proceso');
    const cifrado = Buffer.from(await descarga.arrayBuffer());
    assert.equal(createHash('sha256').update(cifrado).digest('hex'), hashEsperado);
    const verificacion = backupEmpresaService.verificarIntegridadBackup(cifrado, clave);
    assert(verificacion.valida, verificacion.detalle);
    assert(!Object.keys(verificacion.manifest.archivos).some(nombre => nombre.startsWith('archivos/respaldos/')));
    const descargaOtraEmpresa = await fetch(`${url(otraEmpresaId)}/${backupId}/descargar`);
    assert.equal(descargaOtraEmpresa.status, 404);
    await descargaOtraEmpresa.body?.cancel();
  } finally {
    servidor.close();
    await closeDatabase();
  }
}
