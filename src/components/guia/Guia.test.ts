import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fechaEnPeriodo,fechaLima} from './periodo';
import {obtenerItemsHojaMenu,tienePermisoMenu} from '../../types/menu';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';

test('Las fechas contables siguen el período y la hora de Lima',()=>{
  assert.equal(fechaLima(new Date('2026-12-01T03:00:00Z')),'2026-11-30');
  assert(fechaEnPeriodo('2024-02-29','2024-02'));
  for(const d of ['','2026-02-29','2026-03-01','2026-02-01Z','2026-02-00'])
    assert(!fechaEnPeriodo(d,'2026-02'));
});
test('El catálogo mantiene las rutas anteriores y restringe PLAME',()=>{
  const items=obtenerItemsHojaMenu();
  for(const id of ['reg-compras','reg-ventas','centro-sunat','consultar-plame','exportar-plame','trabajadores','sincronizar-padron','t-registro','cierre-mensual','consolidar-mes'])
    assert.equal(items.filter(x=>x.id===id).length,1,id);
  const consulta=items.find(x=>x.id==='consultar-plame')!;
  assert(!tienePermisoMenu(consulta,'ASISTENTE'));
  assert(tienePermisoMenu(consulta,'CONTADOR'));
});
test('La demo inicia en compra y expone los libros del único mes permitido',()=>{
  const js=buildSync({stdin:{contents:`
    import React from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import {EmpresaDemo} from './src/components/views/EmpresaDemo';
    export default ()=>renderToStaticMarkup(<EmpresaDemo salir={()=>{}}/>);
  `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'node',format:'cjs',write:false,packages:'external',define:{'import.meta.env':'{}'}}).outputFiles[0].text;
  const modulo={exports:{} as {default:()=>string}};
  new Function('module','exports','require','window',js)(modulo,modulo.exports,createRequire(import.meta.url),{});
  const html=modulo.exports.default();
  for(const txt of ['Compra F001-000001','Los demás meses requieren una licencia','Libro Diario','Libro Mayor','Planillas','Kardex','Estados financieros','Asiento cuadrado'])
    assert(html.includes(txt),txt);
});
