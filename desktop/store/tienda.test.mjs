import test from 'node:test';
import assert from 'node:assert/strict';
import { validar, provisional } from './identidad.mjs';
import { incluir, manifiesto } from './tienda.mjs';
import { pagina, insignia, generarWeb } from './web.mjs';

const id = { Name:'Local.Validacion', Publisher:'CN=12345678-1234-1234-1234-123456789abc',
  PublisherDisplayName:'Ejemplo & Prueba', StoreId:'9ABCDEFGHIJK' };

test('la publicación exige la identidad completa y no acepta la provisional',()=>{
  assert.equal(validar(id),id);
  for (const campo of Object.keys(id)) assert.throws(()=>validar({...id,[campo]:''}));
  assert.throws(()=>validar({...provisional,StoreId:id.StoreId}));
  assert.throws(()=>insignia({...id,StoreId:'"><script>'}));
});
test('el manifiesto reserva el último número a la tienda y escapa el editor',()=>{
  const m=manifiesto(id,'1.0.0');
  assert.match(m,/Version="1.0.0.0"/);
  assert.ok(m.includes('Cliente\\ATLOB ERP.exe'));
  assert.ok(m.includes('Ejemplo &amp; Prueba'));
  assert.throws(()=>manifiesto(id,'1.0.0-beta'));
  assert.throws(()=>manifiesto(id,'1.65536.0'));
});
test('el cliente solo incorpora los recursos del escritorio administrado',()=>{
  for (const p of ['resources/app.asar','ATLOB ERP.exe','locales/es.pak','resources/app.asar.unpacked/desktop/generated/dist/index.html']) assert.ok(incluir(p));
  for (const p of ['resources/elevate.exe','resources/app-update.yml','resources/default_app.asar','.env','certificado.pfx','resources/app.asar.unpacked/desktop/generated/server.mjs','resources/app.asar.unpacked/desktop/generated/schema.sql','resources/app.asar.unpacked/desktop/generated/dist/../servidor']) assert.ok(!incluir(p));
});
test('la página pendiente no entrega instaladores y la activa usa el distintivo oficial aislado',()=>{
  assert.doesNotMatch(pagina(null),/iframe|\.exe|\.msix|<script/i);
  assert.ok(pagina(id).includes('https://apps.microsoft.com/detail/'+id.StoreId));
  assert.match(pagina(id),/sandbox="allow-scripts allow-downloads/);
  assert.match(insignia(id),/https:\/\/get.microsoft.com\/badge\/ms-store-badge.bundled.js/);
  assert.match(insignia(id),/window-mode="direct"/);
  assert.ok(insignia(id).includes(id.StoreId));
});
test('una ficha inexistente o de otro producto no activa la descarga',async t=>{
  t.mock.method(globalThis,'fetch',async()=>({ok:true,url:'https://apps.microsoft.com/detail/'+id.StoreId,text:async()=>'<title>Otra app</title>'}));
  await assert.rejects(generarWeb(id),/ficha pública/);
});
