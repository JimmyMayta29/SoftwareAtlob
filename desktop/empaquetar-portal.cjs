const { build, Platform, Arch } = require('electron-builder');
const { join } = require('node:path');
const { mkdtempSync, copyFileSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { listPackage } = require('@electron/asar');
const { version } = require('../package.json');

async function empaquetar() {
  if (process.platform !== 'win32' || !/^[a-f0-9]{40}$/i.test(process.env.PORTAL_CERT_SHA1 || ''))
    throw Error('Falta la huella del certificado de firma de Windows.');
  const app = mkdtempSync(join(tmpdir(), 'atlob-portal-'));
  copyFileSync(join(__dirname, 'portal.cjs'), join(app, 'portal.cjs'));
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'atlob-portal', version,
    description: 'Cliente web ATLOB ERP', author: 'ATLOB', main: 'portal.cjs' }));
  await build({ targets: Platform.WINDOWS.createTarget(['nsis'], Arch.x64), publish: 'never',
    config: {
      appId: 'pe.atlob.erp.portal', productName: 'ATLOB ERP Web',
      electronVersion: require('electron/package.json').version,
      directories: { app, output: 'build/portal-firmado' },
      asar: true, forceCodeSigning: true, npmRebuild: false,
      files: ['portal.cjs', 'package.json'],
      win: { icon: join(__dirname, 'build/icon.ico'), signtoolOptions: {
        certificateSha1: process.env.PORTAL_CERT_SHA1, signingHashAlgorithms: ['sha256'] } },
      nsis: { oneClick: false, perMachine: false, artifactName: 'ATLOB-ERP-Web-${version}-Setup-x64.exe' },
      afterPack: async ({ appOutDir }) => {
        const archivos = listPackage(join(appOutDir, 'resources/app.asar')).map(f => f.slice(1)).sort();
        if (archivos.join() !== 'package.json,portal.cjs') throw Error('Contenido inesperado en el cliente.');
      },
    } });
}
empaquetar().catch(() => { console.error('No se pudo generar y firmar el cliente web.'); process.exitCode = 1; });
