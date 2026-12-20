import { parse as leerVariablesEntorno } from 'dotenv';
import { spawnSync } from 'node:child_process';
import { cp, copyFile, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire, isBuiltin } from 'node:module';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { MIGRATION_FILES } from '../server/db/migration-files';
import { desktopFiles } from './package-files.mjs';
import { prepararOverlayLaboral } from './laboral-connector-build';

const { servidorAdministrado } = createRequire(import.meta.url)('./desktop-config.cjs');
const origen = process.env.ATLOB_SERVIDOR_HTTPS;
const servidor = origen === undefined ? undefined : servidorAdministrado(origen).servidorUrl;
const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const servidorLinux = process.argv[2] === '--servidor-linux';
const generated = servidorLinux ? join(root, 'build', 'servidor-linux') : join(root, 'desktop', 'generated');
const entornoGo = servidorLinux ? { ...process.env, GOOS: 'linux', GOARCH: 'amd64', CGO_ENABLED: '0' } : process.env;
const extension = !servidorLinux && process.platform === 'win32' ? '.exe' : '';
const appDir = join(root, 'build', 'desktop', 'app');
const arg = process.argv[2];
if (!servidorLinux && arg !== '--dev' && arg !== '--win' && arg !== '--portable') throw new Error('Indica --dev, --win o --portable.');

function node(args: string[], env = process.env) {
  const child = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
}

async function limpiarGenerado(directorio: string) {
  const destino = await realpath(directorio).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return directorio;
    throw error;
  });
  const ruta = relative(root, destino);
  if (!ruta || ruta === '..' || ruta.startsWith('..' + sep) || isAbsolute(ruta)) {
    throw new Error('Directorio de compilación fuera del repositorio.');
  }
  await rm(directorio, { recursive: true, force: true });
}

await limpiarGenerado(generated);
await mkdir(generated, { recursive: true });

const conector = spawnSync('go', [
  '-C', join(root, 'server', 'services', 'sireImportacionConnector'),
  'build', '-o', join(generated, `sire-importacion${extension}`), '.',
], { cwd: root, env: entornoGo, stdio: 'inherit', windowsHide: true });
if (conector.error) throw conector.error;
if (conector.status !== 0) process.exit(conector.status ?? 1);

const overlayLaboral=await prepararOverlayLaboral(root);
const laboral = spawnSync('go', [
  '-C', join(root, 'server', 'services', 'laboralSunatConnector'),
  'build', '-overlay', overlayLaboral, '-o', join(generated, `laboral-sunat${extension}`), '.',
], { cwd: root, env: entornoGo, stdio: 'inherit', windowsHide: true });
if (laboral.error) throw laboral.error;
if (laboral.status !== 0) process.exit(laboral.status ?? 1);

// La aplicación de escritorio usa su propio servidor, incluso si el shell configura otra API web.
const frontendEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^VITE_/i.test(key)));
node([join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', join(generated, 'dist'), '--emptyOutDir'], {
  ...frontendEnv, NODE_ENV: 'production',
});

const bundled = await build({
  absWorkingDir: root,
  // El empaquetado también admite dependencias auxiliares instaladas fuera de node_modules.
  nodePaths: process.env.ATLOB_BUILD_MODULES ? [resolve(process.env.ATLOB_BUILD_MODULES)] : [],
  entryPoints: ['server.ts'],
  outfile: join(generated, 'server.mjs'),
  platform: 'node',
  target: 'node22',
  format: 'esm',
  bundle: true,
  metafile: true,
  minifySyntax: true,
  minifyWhitespace: true,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  external: ['vite', 'pg-native'],
  banner: { js: [
    "import { createRequire as desktopCreateRequire } from 'node:module';",
    "import { fileURLToPath as desktopFileURLToPath } from 'node:url';",
    "import { dirname as desktopDirname } from 'node:path';",
    'const require = desktopCreateRequire(import.meta.url);',
    'const __filename = desktopFileURLToPath(import.meta.url);',
    'const __dirname = desktopDirname(__filename);',
  ].join('\n') },
});
for (const output of Object.values(bundled.metafile.outputs)) {
  const unexpected = output.imports.filter(item => item.external && !isBuiltin(item.path) && item.path !== 'pg-native');
  if (unexpected.length) throw new Error('El servidor empaquetado tiene dependencias externas: ' + unexpected.map(item => item.path).join(', '));
}
await Promise.all(MIGRATION_FILES.map(name => copyFile(join(root, 'server', 'db', name), join(generated, name))));
node(['--check', join(generated, 'server.mjs')]);

if (servidorLinux) process.exit(0);

if (arg === '--dev') {
  const { ELECTRON_RUN_AS_NODE: _runAsNode, ...devEnv } = process.env;
  const contenidoLocal = await readFile(join(root, '.env'), 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const variablesLocales = leerVariablesEntorno(contenidoLocal);
  const consultas = Object.fromEntries(['APISPERU_TOKEN', 'TIPO_CAMBIO_API_TOKEN']
    .map(nombre => [nombre, process.env[nombre] || variablesLocales[nombre]])
    .filter((entrada): entrada is [string, string] => !!entrada[1]));
  node([join(root, 'node_modules/electron/cli.js'), root], { ...devEnv, ...consultas });
} else {
  await limpiarGenerado(appDir);
  await mkdir(join(appDir, 'desktop', 'build'), { recursive: true });
  await mkdir(join(appDir, 'desktop', 'assets'), { recursive: true });
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  await writeFile(join(appDir, 'package.json'), JSON.stringify({
    name: pkg.name,
    servidor,
    version: pkg.version,
    description: 'Sistema contable ATLOB ERP',
    author: 'ATLOB Consultores',
    main: pkg.main,
    type: 'module',
  }, null, 2) + '\n');
  await Promise.all(desktopFiles.map(name => copyFile(join(root, 'desktop', name), join(appDir, 'desktop', name))));
  await cp(generated, join(appDir, 'desktop', 'generated'), { recursive: true });
  node([join(root, 'node_modules/electron-builder/cli.js'), '--config', 'desktop/electron-builder.yml',
    ...(process.platform==='win32' && process.arch==='x64' ? ['--config.electronDist='+join(root,'node_modules','electron','dist')] : []),
    '--win', ...(servidor && arg === '--win'
      ? ['nsis', '--config.directories.output=build/entrega-administrada',
        '--config.nsis.artifactName=ATLOB-ERP-${version}-Setup-${arch}.exe'] : []),
    ...(arg === '--portable' ? ['portable', '--config.compression=store', '--config.directories.output=build/entrega-portable',
      '--config.portable.artifactName=ATLOB-ERP-${version}-Portable-${arch}-actualizado.${ext}'] : []),
    '--x64', '--publish', 'never']);
}
