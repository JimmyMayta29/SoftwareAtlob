import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import AdmZip from 'adm-zip';
import {backupEmpresaService as servicio} from './backupEmpresaService';

test('Verifica NDJSON por bloques, incluidos caracteres multibyte, y valida filas, huella e identidad',async()=>{
 const password=randomUUID();
 const zip=new AdmZip();
 const texto=JSON.stringify({valor:'á'.repeat(35)})+'\n';
 const tabla=Buffer.from(texto.repeat(14000));
 const empresa=Buffer.from(JSON.stringify({ruc:'20123456789'}));
 const info=(b:Buffer,lineas:number)=>({lineas,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});
 const archivos={'empresa.json':info(empresa,1),'tablas/datos.ndjson':info(tabla,14000)};
 zip.addFile('empresa.json',empresa);
 zip.addFile('tablas/datos.ndjson',tabla);
 const empaquetar=()=>{
   zip.addFile('manifest.json',Buffer.from(JSON.stringify({formatoVersion:2,ruc:'20123456789',archivos})));
   return servicio.cifrarBufferAesGcm(zip.toBuffer(),servicio.derivarClave(password));
 };
 const original=empaquetar();
 assert.equal((await servicio.verificarPorBloques(original,password)).valida,true);
 assert.equal(servicio.verificarIntegridadBackup(original,password).valida,true);
 const alterado=Buffer.from(original);
 alterado[alterado.length-1]^=1;
 assert.equal((await servicio.verificarPorBloques(alterado,password)).valida,false);
 archivos['tablas/datos.ndjson'].lineas++;
 assert.equal((await servicio.verificarPorBloques(empaquetar(),password)).valida,false);
 archivos['tablas/datos.ndjson'].lineas--;
 archivos['tablas/datos.ndjson'].sha256='0'.repeat(64);
 assert.equal((await servicio.verificarPorBloques(empaquetar(),password)).valida,false);
});