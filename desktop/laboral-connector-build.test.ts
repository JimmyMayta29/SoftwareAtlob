import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { adaptarClienteTRegistro, prepararOverlayLaboral, seleccionarDescargaTRegistro } from './laboral-connector-build';

for(const titulo of ['Descarga de Información del Prestador de Servicios','Descarga de Información de Prestadores','Descarga de archivo personalizado T-Registro']) {
  let elegido='';
  const padre={textContent:'Mi RUC y otros Registros '+titulo+' otras opciones',click:()=>{elegido='padre';}};
  const hoja={textContent:titulo,click:()=>{elegido='descarga';}};
  const otra={textContent:'Otro registro',click:()=>{elegido='otra';}};
  assert.equal(vm.runInNewContext(seleccionarDescargaTRegistro,{document:{querySelectorAll:()=>[padre,otra,hoja]}}),true);
  assert.equal(elegido,'descarga','Abre la opción y no su grupo contenedor');
}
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
assert.deepEqual(Buffer.from(await readFile('../Estudio DM/services/sire-go/internal/tregistro/sol_client.go','utf8')),original,'No modifica el proyecto de referencia');
console.log('Cliente laboral: menú actual y antiguo, selección de hoja, origen válido y dependencia intacta verificados.');
