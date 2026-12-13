import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve, sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';

// El componente, el foco y las teclas se ejecutan en Chromium, sin datos ni sesión del usuario.
const temporal=mkdtempSync(join(tmpdir(),'menu-acciones-prueba-'));
try {
  buildSync({stdin:{contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {MenuAccionesDropdown} from './src/components/ui/MenuAccionesDropdown';
    globalThis.activaciones=[];
    const items=[
      {id:'primera',label:'Consultar',onClick:()=>activaciones.push('consultar')},
      {id:'bloqueada',label:'No disponible',disabled:true,onClick:()=>activaciones.push('bloqueada')},
      {id:'ultima',label:'Parámetros',onClick:()=>activaciones.push('parametros')},
    ];
    globalThis.escapesExternos=0;
    document.addEventListener('keydown',e=>{if(e.key==='Escape')escapesExternos++;});
    function Prueba(){const [opciones,cambiar]=React.useState(items);globalThis.cambiarOpciones=cambiar;return <>
      <button id="antes">Anterior</button><MenuAccionesDropdown items={opciones}/><button id="despues">Siguiente</button>
    </>;}
    createRoot(document.getElementById('root')).render(<Prueba/>);
  `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',format:'iife',outfile:join(temporal,'renderer.js')});
  writeFileSync(join(temporal,'index.html'),'<!doctype html><html lang="es"><meta charset="utf-8"><div id="root"></div><script src="renderer.js"></script></html>');
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const electron=createRequire(import.meta.url)('electron') as string;
  const necesitaPantalla=process.platform==='linux'&&!env.DISPLAY;
  const args=[resolve('server/tests/fixtures/menuAccionesElectron.cjs'),temporal];
  const res=spawnSync(necesitaPantalla?'xvfb-run':electron,necesitaPantalla?['-a',electron,...args]:args,{env,encoding:'utf8',windowsHide:true,timeout:90000});
  if(res.error)throw res.error;
  const resultado=JSON.parse(readFileSync(join(temporal,'resultado.json'),'utf8'));
  if(resultado.casos.some((caso:any)=>!caso.ok))console.error(JSON.stringify(resultado));
  for(const caso of resultado.casos)assert(caso.ok,`${caso.nombre}: esperado ${JSON.stringify(caso.esperado)}, observado ${JSON.stringify(caso.observado)}`);
  assert.equal(res.status,0,res.stderr);
  console.log(`Menú Más acciones: ${resultado.casos.length} comprobaciones DOM/teclado en Chromium real.`);
} finally {
  const comprobado=realpathSync(temporal);
  assert(comprobado.startsWith(realpathSync(tmpdir())+sep));
  rmSync(comprobado,{recursive:true,force:true,maxRetries:20,retryDelay:200});
}
