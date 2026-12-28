import assert from 'node:assert/strict';
import {test} from 'node:test';
import AdmZip from 'adm-zip';
import {analizarPlame} from './anexoPlame';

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
