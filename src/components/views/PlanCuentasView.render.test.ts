import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
const compilado=await build({stdin:{contents:`
 import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
 import {ToastProvider} from './src/context/ToastContext';import {PlanCuentasView} from './src/components/views/PlanCuentasView';
 export const render=()=>renderToStaticMarkup(<ToastProvider><PlanCuentasView/></ToastProvider>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'node',format:'cjs',packages:'external',define:{'import.meta.env':'{}'},plugins:[{
 name:'consulta-aislada',setup(b){
  b.onResolve({filter:/context\/EmpresaPeriodoContext$/},()=>({path:'empresa',namespace:'prueba'}));
  b.onResolve({filter:/^@tanstack\/react-query$/},()=>({path:'consulta',namespace:'prueba'}));
  b.onLoad({filter:/.*/,namespace:'prueba'},a=>({contents:a.path==='empresa'?'export const useEmpresaPeriodo=()=>({empresaId:globalThis.__empresaPlanPrueba});':'export const useQuery=()=>globalThis.__consultaPlanPrueba;',loader:'js'}));
 }
}]});
const modulo={exports:{} as any};
new Function('module','exports','require',compilado.outputFiles[0].text)(modulo,modulo.exports,createRequire(import.meta.url));
(globalThis as any).__empresaPlanPrueba='empresa-prueba';
for(const cargando of [false,true]){
 (globalThis as any).__consultaPlanPrueba={isLoading:cargando,isError:!cargando,error:cargando?null:new Error('SQL no disponible'),data:undefined};
 const html=modulo.exports.render();
 assert(html.includes('0 cuentas en catálogo'),'Una empresa sin respuesta real no se rellena con el catálogo estático');
 assert(cargando?html.includes('Cargando'):html.includes('No se pudo cargar'),'La ausencia de datos se distingue del fallo de consulta');
 assert(!html.includes('>Exportar<'),'No se ofrece una exportación que solo mostraba una notificación');
}
(globalThis as any).__consultaPlanPrueba={isLoading:false,isError:false,data:{cuentas:[{id:'cuenta',codigo:'104101',nombre:'CUENTA PERSISTENTE DE PRUEBA',elemento:'1',naturalezaSaldo:'DEUDORA',clasificacionEEFF:'ACTIVO_CORRIENTE',esInactiva:false}]}};
assert(modulo.exports.render().includes('CUENTA PERSISTENTE DE PRUEBA'));
(globalThis as any).__empresaPlanPrueba='';(globalThis as any).__consultaPlanPrueba={isLoading:false,isError:false,data:undefined};
assert(!modulo.exports.render().includes('0 cuentas en catálogo'),'Sin empresa se conserva la consulta del catálogo de referencia');
delete (globalThis as any).__empresaPlanPrueba;delete (globalThis as any).__consultaPlanPrueba;
console.log('Plan contable: datos empresariales, error, carga y acciones disponibles comprobados.');
