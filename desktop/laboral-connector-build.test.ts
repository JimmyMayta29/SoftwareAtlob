import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { adaptarClienteTRegistro, prepararOverlayLaboral, seleccionarDescargaTRegistro, solicitarReportesTRegistro, consultarReportesTRegistro } from './laboral-connector-build';

for(const titulo of ['Descarga de Información del Prestador de Servicios','Descarga de Información de Prestadores','Consultas y reportes']) {
  let elegido='';
  const padre={textContent:'T-Registro Registro de trabajadores '+titulo+' otras opciones',parentElement:null,click:()=>{elegido='padre';}};
  const hoja={textContent:titulo,parentElement:padre,click:()=>{elegido='descarga';}};
  const otra={textContent:'Otro registro',click:()=>{elegido='otra';}};
  assert.equal(vm.runInNewContext(seleccionarDescargaTRegistro,{document:{querySelectorAll:()=>[padre,otra,hoja]}}),true);
  assert.equal(elegido,'descarga','Abre la opción y no su grupo contenedor');
}
for(const titulo of ['Descarga de archivo personalizado T-Registro','Consultas y reportes']) {
  assert.equal(vm.runInNewContext(seleccionarDescargaTRegistro,{document:{querySelectorAll:()=>[{textContent:titulo,parentElement:null,click:()=>{throw Error('Opción ajena')}}]}}),false,'No abre ENC ni reportes ajenos');
}
let pedidos=0,descargas=0;
const fila=(textContent:string,ticket=1)=>({textContent,querySelector:()=>({textContent:String(ticket)})});
const registrar={textContent:'Registrar pedido',getAttribute:()=>'',getClientRects:()=>[{}],closest:()=>null,click:()=>pedidos++};
const selector={value:'',getClientRects:()=>[{}],dispatchEvent:()=>{},options:[{textContent:'TR3: Datos de identificación (IDE)',value:'3'},{textContent:'TR5: Datos laborales del trabajador (TRA)',value:'5'},{textContent:'TR6: Datos de seguridad social y adicionales (SSA)',value:'6'}]};
const documento=(filas:any[]=[],controles:any[]=[registrar],selects:any[]=[selector],checks:any[]=[])=>({querySelectorAll:(s:string)=>s==='tr'?filas:s==='select'?selects:s.includes('checkbox')?checks:controles});
const ejecutar=(renovar:boolean,reporte:string,doc:any)=>vm.runInNewContext(solicitarReportesTRegistro.replace('__RENOVAR__',String(renovar)).replace('__REPORTE__',reporte),{document:doc,Event:class{}});
for(const t of ['TR3','TR5','TR6'])assert.equal(ejecutar(true,t,documento()),'SOLICITADO');
assert.equal(pedidos,3);assert.equal(selector.value,'6');
assert.equal(ejecutar(true,'TR5',documento([fila('TR5 En proceso')])),'EXISTENTE');
assert.equal(pedidos,3,'Tampoco duplica un pedido pendiente al iniciar un ciclo nuevo');
assert.equal(ejecutar(false,'TR5',documento([fila('Datos laborales del trabajador En proceso')])),'EXISTENTE');
assert.equal(ejecutar(false,'TR3',documento([fila('TR3 Terminado')])),'EXISTENTE');assert.equal(pedidos,3,'No duplica el pedido en preparación');
assert.equal(ejecutar(true,'TR3',documento([fila('TR3 Terminado')])),'SOLICITADO');assert.equal(pedidos,4,'Una nueva sincronización renueva el reporte anterior');
assert.equal(ejecutar(true,'TR3',documento([],[],[])),'SIN_CONTROLES');
const listos=['TR3','TR5','TR6'].map(t=>fila(t+' Terminado',10));
const enlaces=listos.map(f=>({textContent:'Descargar',getAttribute:()=>'',getClientRects:()=>[{}],closest:()=>f,click:()=>descargas++}));
const consultar=(filas:any[],controles:any[])=>vm.runInNewContext(consultarReportesTRegistro,{document:documento(filas,controles)});
assert.equal(consultar(listos.slice(0,2),enlaces),false);assert.equal(descargas,0,'No publica un padrón parcial');
assert.equal(consultar([...listos,fila('TR5 En proceso',11)],enlaces),false);assert.equal(descargas,0,'El pedido reciente prevalece sobre un reporte antiguo');
assert.equal(consultar(listos,enlaces),true);assert.equal(descargas,3);
assert.equal(vm.runInNewContext(seleccionarDescargaTRegistro,{document:{querySelectorAll:()=>[]}}),false);
assert.throws(()=>adaptarClienteTRegistro('otro cliente'),/cambió/);
const root=process.cwd();
const fuente=await readFile('../Estudio DM/services/sire-go/internal/tregistro/sol_client.go','utf8');
const original=Buffer.from(fuente);
const overlay=await prepararOverlayLaboral(root);
const config=JSON.parse(await readFile(overlay,'utf8'));
const destino=Object.values(config.Replace)[0] as string;
const adaptado=await readFile(destino,'utf8');
assert(adaptado.includes('strings.HasPrefix(strings.ToLower(curURL), "https://e-menu.sunat.gob.pe/cl-ti-itmenu/")'));
assert(!adaptado.includes('chromedp.Navigate(c.descargaURL)'),'No utiliza la ruta antigua que devuelve no autorizado');
assert(adaptado.includes('TREGISTRO_ORIGEN_NO_VALIDO'));
assert(adaptado.includes('if !ReportesTRegistroCompletos(collectedFiles)'));
assert(adaptado.includes('strings.HasSuffix(lower, ".ssa")'));
assert.deepEqual(Buffer.from(await readFile('../Estudio DM/services/sire-go/internal/tregistro/sol_client.go','utf8')),original,'No modifica el proyecto de referencia');
const go=spawnSync('go',['-C','server/services/laboralSunatConnector','test','-tags','laboral_overlay','-overlay',overlay,'./...'],{stdio:'inherit',windowsHide:true});
assert.equal(go.status,0,'El puente Go verifica contrato seguro y reportes completos con el overlay real');
console.log('Cliente laboral: menú actual y antiguo, selección de hoja, origen válido y dependencia intacta verificados.');
