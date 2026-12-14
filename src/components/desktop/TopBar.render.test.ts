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
const sinEmpresa=renderToStaticMarkup(React.createElement(TopBar,{...props,empresaNombre:'Sin empresa seleccionada',empresaRuc:''}));
assert(!sinEmpresa.includes('aria-label="Barra de herramientas de acceso rápido"'),'La cartera sin empresa no muestra operaciones de una empresa');
for(const moduloId of ['planilla-mensual','boletas-pago','exportar-plame','t-registro','reg-compras']) {
 const vista=renderToStaticMarkup(React.createElement(TopBar,{...props,activeModuleId:moduloId}));
 assert(!vista.includes('aria-label="Barra de herramientas de acceso rápido"'),`El módulo ${moduloId} dispone de sus propias acciones`);
 assert(vista.includes('aria-label="Cambiar empresa: EMPRESA DE PRUEBA"'),'Se conserva el cambio de empresa en el encabezado');
}
console.log('Cabecera: accesos rápidos solo en inicio y cambio de empresa accesible en cada módulo.');
const efectoOriginal=React.useEffect;
const documentoOriginal=(globalThis as any).document;
const limpiezas:Array<()=>void>=[],teclas:Array<(evento:any)=>void>=[],acciones:string[]=[];
try {
 (globalThis as any).document={addEventListener:(tipo:string,f:(e:any)=>void)=>{if(tipo==='keydown')teclas.push(f);},removeEventListener:()=>{}};
 (React as any).useEffect=(efecto:()=>void|(()=>void))=>{const limpiar=efecto();if(limpiar)limpiezas.push(limpiar);};
 renderToStaticMarkup(React.createElement(TopBar,{...props,onAction:(_ruta:string,id?:string)=>{if(id)acciones.push(id);}}));
 assert.equal(teclas.length,1,'Se prueba el manejador real de la cabecera');
 for(const key of ['F2','F3','F4'])for(const modificador of ['altKey','ctrlKey','metaKey','shiftKey']){
  let prevenido=false;acciones.length=0;
  teclas[0]({key,target:{tagName:'DIV'},[modificador]:true,preventDefault:()=>{prevenido=true;}});
  assert.equal(acciones.length,0,`${modificador}+${key} conserva el atajo del sistema`);
  assert(!prevenido);
 }
 acciones.length=0;let f3Prevenido=false;
 teclas[0]({key:'F3',target:{tagName:'DIV'},preventDefault:()=>{f3Prevenido=true;}});
 assert.deepEqual(acciones,[],'F3 no abre el emisor no disponible');assert(!f3Prevenido);
 for(const [key,moduloId] of [['F2','asientos'],['F4','sire-conciliador']]){
  acciones.length=0;let prevenido=false;
  teclas[0]({key,target:{tagName:'DIV'},preventDefault:()=>{prevenido=true;}});
  assert.deepEqual(acciones,[moduloId]);assert(prevenido);
 }
} finally {
 limpiezas.forEach(f=>f());(React as any).useEffect=efectoOriginal;
 if(documentoOriginal===undefined)delete (globalThis as any).document;else (globalThis as any).document=documentoOriginal;
}
