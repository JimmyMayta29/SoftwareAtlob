import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { consultarMotorAislado } from './laboralSunatService';

test('Canal del padrón espera el cierre de entrada y rechaza errores sin exponer la solicitud', {skip:process.platform!=='linux'}, async () => {
 const nombre = 'laboral-' + randomUUID();
 const ruta = join(tmpdir(), nombre);
 const servidor = createServer({allowHalfOpen:true}, socket => {
  let texto = '';
  socket.on('data', datos => { texto += datos.toString(); });
  socket.on('error', () => {});
  socket.on('end', () => {
   if (!texto) return socket.destroy();
   const { prueba } = JSON.parse(texto);
   if (prueba === 'espera') return setTimeout(() => socket.destroy(), 200);
   if (prueba === 'malformado') return socket.end(texto + 'x');
   socket.write('{"tipo":');
   socket.end('"TREGISTRO"}');
  });
 });
 await new Promise<void>((resolve,reject) => servidor.once('error',reject).listen(ruta,resolve));
 try {
  assert.deepEqual(await consultarMotorAislado(ruta,{prueba:'correcto'},2000), {tipo:'TREGISTRO'});
  await assert.rejects(consultarMotorAislado(ruta,{prueba:'malformado'},2000), {message:'RESPUESTA_INVALIDA'});
  await assert.rejects(consultarMotorAislado(ruta,{prueba:'espera'},70), {message:'TIEMPO_AGOTADO'});
 } finally {
  servidor.close();
 }
});
