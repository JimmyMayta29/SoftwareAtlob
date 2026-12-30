import assert from 'node:assert/strict';
import {test} from 'node:test';
import AdmZip from 'adm-zip';
import {analizarPlame} from './anexoPlame';

import {resumirDevengo} from './asientoPlameSol';

const ruc='20123456789';
function ejemplo(neto='900.00',repetir=false){
 const zip=new AdmZip();
 const fila=(s:string)=>'0601|'+ruc+'|202601|'+s+'|\r\n';
 const persona='1|1|01|00000001|';
 const ingreso=fila(persona+'0121|1000.50|1000.50||');
 const tablas={
   DJM:fila('0'),JOR:fila('||||||||01|00000001'),
   DDJ:fila(persona+'01|1000.50|1000.50|0|100.50|90.05|0|0|'+neto),
   IDA:ingreso+fila(persona+'0608|||1000.50|100.50')+fila(persona+'0804|||1000.50|90.05')+(repetir?ingreso:'')
 };
 for(const [nombre,datos] of Object.entries(tablas))zip.addFile('ejemplo.'+nombre,Buffer.from(datos));
 return {name:'202601|1234567890|17/02/2026',base64:zip.toBuffer().toString('base64')};
}
test('Concilia cada persona y conserva importes en céntimos',()=>{
 const x=analizarPlame(ejemplo(),ruc,'2026');
 assert.deepEqual(x.totales,{ingresos:100050,pagado:100050,descuentos:10050,neto:90000,aportes:9005});
 assert.equal(x.trabajadores[0].documento,'01:00000001');
});
test('Rechaza otro RUC, mes, ejercicio, archivo incompleto, conceptos repetidos y neto discrepante',()=>{
 const a=ejemplo();
 for(const mal of [{...a,name:a.name.replace('202601','202602')},ejemplo('901.00'),ejemplo('900.00',true),{...a,base64:'QQ=='}]){
   assert.throws(()=>analizarPlame(mal,ruc,'2026'));
 }
 assert.throws(()=>analizarPlame(a,'20999999999','2026'));
 assert.throws(()=>analizarPlame(a,ruc,'2025'));
});

test('El neto va a 4111 por documento y los gastos y aportes se consolidan por cuenta',()=>{
 const d=analizarPlame(ejemplo(),ruc,'2026');
 const t=d.trabajadores[0];
 d.trabajadores.push({...t,documento:'04:00000001'},{...t,documento:'01:00000002',ingresos:0,pagado:0,neto:0,descuentos:0,aportes:0,lineas:[]});
 d.totales={ingresos:200100,pagado:200100,descuentos:20100,neto:180000,aportes:18010};
 const {lineas}=resumirDevengo(d,new Map([['01:00000001','Persona A'],['04:00000001','Persona B']]));
 assert.deepEqual(lineas.filter(l=>l.cuenta==='4111').map(l=>[l.documento,l.nombre,l.haber]),[
   ['01:00000001','Persona A',90000],['04:00000001','Persona B',90000]
 ]);
 assert.deepEqual(lineas.filter(l=>l.cuenta!=='4111').map(l=>[l.cuenta,l.debe-l.haber]),[
   ['4031',-18010],['417',-20100],['6211',200100],['6271',18010]
 ]);
 assert.equal(lineas.reduce((n,l)=>n+l.debe-l.haber,0),0);
});
test('Impide conceptos sin cuenta, netos alterados y diferencias entre devengado y pagado',()=>{
 const d=analizarPlame(ejemplo(),ruc,'2026');
 const generar=()=>resumirDevengo(d,new Map());
 d.totales.neto++;
 assert.throws(generar,/neto declarado/);
 d.totales.neto--;
 d.trabajadores[0].lineas[0].codigo='9999';
 assert.throws(generar,/9999/);
  d.trabajadores[0].pagado--;
  assert.throws(generar,/devengado/);
});

test('Acepta neto acotado a cero por SUNAT cuando los descuentos superan lo pagado e impide contabilizarlo sin rectificar',()=>{
 const zip=new AdmZip();
 const fila=(s:string)=>'0601|'+ruc+'|202510|'+s+'|\r\n';
 const persona='1|1|01|70546797|';
 const tablas={
   DJM:fila('0'),JOR:fila('||||||||01|70546797'),
   DDJ:fila(persona+'31|1130|1130|0|1483|15||1130|0'),
   IDA:fila(persona+'0121|1130|1130||')+fila(persona+'0606|||1130|1370')+fila(persona+'0608|||1130|113')+fila(persona+'0811||||15')
 };
 for(const [nombre,datos] of Object.entries(tablas))zip.addFile('ejemplo.'+nombre,Buffer.from(datos));
 const d=analizarPlame({name:'202510|1160957802|21/11/2025',base64:zip.toBuffer().toString('base64')},ruc,'2025');
 assert.deepEqual(d.totales,{ingresos:113000,pagado:113000,descuentos:148300,neto:0,aportes:1500});
 assert.throws(()=>resumirDevengo(d,new Map()),/descuentos declarados/);
});
