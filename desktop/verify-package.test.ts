import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createPackage } from '@electron/asar';
import { MIGRATION_FILES } from '../server/db/migration-files';
import { desktopFiles } from './package-files.mjs';

const base = fs.realpathSync(tmpdir());
const raiz = fs.mkdtempSync(path.join(base, 'paquete-descartable-'));
const contenido = path.join(raiz, 'contenido');
const manual = 'desktop/generated/dist/assets/MANUAL_USO-prueba.pdf';
const publicado = fs.readFileSync('docs/manual/MANUAL_USO.pdf');
let casos = 0;

function escribir(nombre: string, datos: string | Uint8Array) {
  const destino = path.join(contenido, nombre);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, datos);
}

async function comprobar(nombre: string, esperado: number) {
  const archivo = path.join(raiz, 'app.asar');
  await createPackage(contenido, archivo);
  const resultado = spawnSync(process.execPath, ['--import', 'tsx', 'desktop/verify-package.ts', archivo], {
    encoding: 'utf8', windowsHide: true,
  });
  assert.ifError(resultado.error);
  assert.equal(resultado.status, esperado, nombre);
  casos++;
}

try {
  // El fixture verifica la admisión de archivos, no el arranque de la aplicación.
  for (const archivo of [
    'package.json', ...desktopFiles.map(nombre => 'desktop/' + nombre),
    ...MIGRATION_FILES.map(nombre => 'desktop/generated/' + nombre),
    'desktop/generated/server.mjs', 'desktop/generated/sire-importacion.exe',
    'desktop/generated/laboral-sunat.exe', 'desktop/generated/dist/index.html',
  ]) escribir(archivo, '');
  escribir(manual, publicado);
  await comprobar('Manual publicado exacto aceptado', 0);

  escribir(manual, '%PDF-ALTERADO');
  await comprobar('Manual alterado rechazado', 1);

  escribir(manual, publicado);
  const ajeno = 'desktop/generated/dist/assets/otro.pdf';
  escribir(ajeno, '%PDF');
  await comprobar('PDF ajeno rechazado', 1);
  fs.unlinkSync(path.join(contenido, ajeno));

  fs.unlinkSync(path.join(contenido, manual));
  await comprobar('Manual ausente rechazado', 1);

  escribir(manual, publicado);
  escribir('desktop/generated/dist/assets/MANUAL_USO-duplicado.pdf', publicado);
  await comprobar('Manual duplicado rechazado', 1);
  console.log(`Manual empaquetado: ${casos} casos aprobados.`);
} finally {
  const objetivo = fs.realpathSync(raiz);
  assert(objetivo.startsWith(base + path.sep));
  fs.rmSync(objetivo, { recursive: true });
}
