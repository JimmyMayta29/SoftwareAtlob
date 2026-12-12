import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
const compilado=buildSync({entryPoints:['src/components/desktop/TopBar.tsx'],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',loader:{'.webp':'dataurl'}});
const modulo={exports:{} as any};
new Function('module','exports','require',compilado.outputFiles[0].text)(modulo,modulo.exports,createRequire(import.meta.url));
const {TopBar}=modulo.exports;
const props={onAction:()=>{},empresaNombre:'EMPRESA DE PRUEBA',empresaRuc:'20000000001',perfilSeleccionado:'ADMINISTRADOR',onCambiarPerfil:()=>{}};
const inicio=renderToStaticMarkup(React.createElement(TopBar,props));
const barra=inicio.match(/<div[^>]*aria-label="Barra de herramientas de acceso rápido"[^>]*>([\s\S]*?)<\/div>/)?.[1];
assert(barra);assert.equal((barra.match(/<button\b/g)||[]).length,5);
for(const moduloId of ['planilla-mensual','boletas-pago','exportar-plame','t-registro','reg-compras']) {
 const vista=renderToStaticMarkup(React.createElement(TopBar,{...props,activeModuleId:moduloId}));
 assert(!vista.includes('aria-label="Barra de herramientas de acceso rápido"'),`El módulo ${moduloId} dispone de sus propias acciones`);
 assert(vista.includes('aria-label="Cambiar empresa: EMPRESA DE PRUEBA"'),'Se conserva el cambio de empresa en el encabezado');
}
console.log('Cabecera: accesos rápidos solo en inicio y cambio de empresa accesible en cada módulo.');
