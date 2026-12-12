const { app, safeStorage } = require('electron');
const { readFile, mkdir } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { parse } = require('dotenv');
const { importarConsultasCifradas } = require('../desktop/desktop-config.cjs');
app.setName('contabilidad-estudio');
app.disableHardwareAcceleration();
if (process.env.ATLOB_USER_DATA_DIR) app.setPath('userData', resolve(process.env.ATLOB_USER_DATA_DIR));
app.whenReady().then(async () => {
  const origen = process.env.ATLOB_CONSULTAS_ORIGEN || join(__dirname, '..', '.env');
  const env = parse(await readFile(resolve(origen), 'utf8'));
  const ruta = app.getPath('userData');
  await mkdir(ruta, { recursive: true });
  const archivo = join(ruta, 'consultas.bin');
  const actuales = Object.fromEntries(['APISPERU_TOKEN', 'TIPO_CAMBIO_API_TOKEN'].filter(nombre => !!env[nombre]?.trim()).map(nombre => [nombre, env[nombre].trim()]));
  if (!Object.keys(actuales).length) throw new Error('No hay credenciales de consulta configuradas en el archivo indicado.');
  const comprobadas = await importarConsultasCifradas(archivo, actuales, safeStorage);
  console.log(JSON.stringify({ consultasCifradas: true, rucConfigurado: !!comprobadas.APISPERU_TOKEN, tcConfigurado: !!comprobadas.TIPO_CAMBIO_API_TOKEN }));
}).catch(() => { console.error('No se pudo preparar la configuración cifrada de consultas.');process.exitCode=1; }).finally(() => app.exit(process.exitCode || 0));
