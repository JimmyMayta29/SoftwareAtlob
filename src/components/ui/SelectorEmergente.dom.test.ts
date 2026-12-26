import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

// El componente, el foco y las teclas se ejecutan en Chromium, sin datos ni sesión del usuario.
const temporal = mkdtempSync(join(tmpdir(), 'opciones-prueba-'));
try {
  buildSync({
    stdin: {
      contents: `
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {SelectorEmergente} from './src/components/ui/SelectorEmergente';
    import {TablasSunatView} from './src/components/views/TablasSunatView';
    import {TasaIgv} from './src/components/ui/TasaIgv';
    import {tiposCompra,tiposVenta} from './src/data/comprobantesRegistro';
    import {TABLA_10_TIPO_COMPROBANTE} from './src/data/sunatCatalogos';
    import {CATALOGO_OFICIAL_DETRACCIONES_SUNAT as bienes} from './src/data/detraccionesCatalogo';
    function Prueba(){
      const [valor,seleccionar]=React.useState('01');
      const [tasa,elegir]=React.useState(0.18);
      return <><form><SelectorEmergente aria-label="Tipo de comprobante" id="tipo" name="tipo" value={valor} onChange={e=>seleccionar(e.target.value)}>
        {tiposCompra.map(c=><option key={c} value={c}>{c} - {TABLA_10_TIPO_COMPROBANTE.find(t=>t.codigo===c).descripcion}</option>)}
      </SelectorEmergente>
      <SelectorEmergente id="bien" name="bien" defaultValue="" required>
        <option value="" disabled>Elija un bien</option>
        {bienes.map(b=><option key={b.codigo} value={b.codigo}>{b.codigo} - {b.descripcion} ({b.porcentaje}%)</option>)}
      </SelectorEmergente>
      <SelectorEmergente disabled id="bloqueado"><option>Sin permiso</option></SelectorEmergente>
      <TasaIgv fecha="2026-11-01" valor={tasa} cambiar={elegir}/>
      <output>{valor} {tasa}</output></form><TablasSunatView inicial={6}/></>
    }
    createRoot(document.getElementById('root')).render(<React.StrictMode><Prueba/></React.StrictMode>);
  `,
      resolveDir: process.cwd(),
      loader: 'tsx',
    },
    bundle: true,
    platform: 'browser',
    format: 'iife',
    outfile: join(temporal, 'renderer.js'),
  });
  const estilos = readFileSync('src/index.css', 'utf8');
  writeFileSync(
    join(temporal, 'index.html'),
    '<!doctype html><html lang="es"><meta charset="utf-8"><style>' +
      estilos.slice(estilos.indexOf('button.selector-erp')) +
      '</style><div id="root"></div><script src="renderer.js"></script></html>',
  );
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const electron = createRequire(import.meta.url)('electron') as string;
  const necesitaPantalla = process.platform === 'linux' && !env.DISPLAY;
  const args = [resolve('server/tests/fixtures/selectorEmergenteElectron.cjs'), temporal];
  const res = spawnSync(
    necesitaPantalla ? 'xvfb-run' : electron,
    necesitaPantalla ? ['-a', electron, ...args] : args,
    { env, encoding: 'utf8', windowsHide: true, timeout: 90000 },
  );
  if (res.error) throw res.error;
  const resultado = JSON.parse(readFileSync(join(temporal, 'resultado.json'), 'utf8'));
  if (resultado.casos.some((caso: any) => !caso.ok)) console.error(JSON.stringify(resultado));
  for (const caso of resultado.casos)
    assert(
      caso.ok,
      `${caso.nombre}: esperado ${JSON.stringify(caso.esperado)}, observado ${JSON.stringify(caso.observado)}`,
    );
  assert.equal(res.status, 0, res.stderr);
  console.log(`Selección de comprobantes: ${resultado.casos.length} comprobaciones DOM/teclado en Chromium real.`);
} finally {
  const comprobado = realpathSync(temporal);
  assert(comprobado.startsWith(realpathSync(tmpdir()) + sep));
  rmSync(comprobado, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
}
