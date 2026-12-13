import assert from 'node:assert/strict';
import {apiClient} from './client';
import {analisisCuentasApi} from './analisisCuentasApi';
const adaptador=apiClient.defaults.adapter;
const esperado={periodo:'2026-09',saldoInicialPen:118,movimientos:[{docNumero:'1',saldoDocumentoPen:0},{docNumero:'2',saldoDocumentoPen:118}]};
const recibidos:any[]=[];
const sesionPrueba=new Map<string,string>();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>sesionPrueba.get(k)??null,setItem:(k:string,v:string)=>sesionPrueba.set(k,v),removeItem:(k:string)=>sesionPrueba.delete(k)}});
try{
 apiClient.defaults.adapter=async config=>{recibidos.push(config);return {status:200,statusText:'OK',headers:{},config,data:{success:true,data:esperado}};};
 assert.deepEqual(await analisisCuentasApi.obtenerMovimientos('empresa','2026-09','12','201','16'),esperado,'El interceptor ya entregó el cuerpo: no debe leerse data dos veces');
 assert.equal(recibidos[0].params.anexo,'201');assert.equal(recibidos[0].params.cuentaHasta,'16');
 assert.deepEqual(await analisisCuentasApi.obtenerAntiguedad('empresa','2026-09','12','16','201'),esperado);
 assert.equal(recibidos[1].params.anexo,'201');
 for(const pedir of [()=>analisisCuentasApi.obtenerComparativoAnual('empresa',2026),()=>analisisCuentasApi.obtenerCuentasControl('empresa','2026-09'),()=>analisisCuentasApi.obtenerAlertas('empresa','2026-09'),()=>analisisCuentasApi.guardarMarca('empresa',{asientoId:'asiento',estadoRevision:'REVISADO'})])assert.deepEqual(await pedir(),esperado);
 console.log('Análisis API: respuesta real del interceptor y filtros de rango/anexo conservados en las seis operaciones.');
}finally{apiClient.defaults.adapter=adaptador;}
