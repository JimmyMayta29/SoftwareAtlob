import type {EmpresaCliente} from '../../types';
import type {EstandarReportDefinition} from './formato_estandar/formatoEstandarEngine';
import type {EstadosRentaAnual} from '../../types/rentaAnual';
import type {CalculoDjAnualRenta} from '../../types/djRentaAnual';
import type {NotaEstadoFinanciero} from '../../types/notasEstados';
import {apiClient} from '../../api/client';
import {configurarFuentesReporte, obtenerFuentesReporte, type FuentesReporte} from './documentoReporte';

let carga: Promise<FuentesReporte> | undefined;

export async function cargarFuentesPdf() {
  const existentes = obtenerFuentesReporte();
  if (existentes) return existentes;
  if (!carga) {
    carga = apiClient.get('/reportes/fuentes').then(res => {
      configurarFuentesReporte(res.data);
      return res.data as FuentesReporte;
    }).finally(() => { carga = undefined; });
  }
  return carga;
}

export type PeticionExportacion=({tipo:'reporte';definicion:EstandarReportDefinition}|{tipo:'anual';empresa:EmpresaCliente;estados:EstadosRentaAnual;declaracion:CalculoDjAnualRenta|null}|{tipo:'notas';empresa:any;periodo:string;notas:NotaEstadoFinanciero[]})&{formato:'pdf'|'xlsx'};
export function crearTrabajoExportacion(peticion:PeticionExportacion){
 const worker=new Worker(new URL('./generadorReporte.worker.ts',import.meta.url),{type:'module'});
 let rechazar:(e:Error)=>void=()=>{},terminado=false;
 const finalizar=()=>{terminado=true;clearTimeout(limite);worker.terminate();};
 const limite=setTimeout(()=>{if(!terminado){finalizar();rechazar(Error('La generación excedió el tiempo disponible. Reduce el período e inténtalo nuevamente.'));}},180000);
 const promesa=new Promise<{buffer:ArrayBuffer;mime:string;duracionMs:number}>((resolve,reject)=>{
  rechazar=reject;
  worker.onmessage=e=>{if(terminado)return;finalizar();if(e.data.error)reject(Error(e.data.error));else resolve(e.data);};
  worker.onerror=e=>{if(!terminado){finalizar();reject(Error(e.message||'No se pudo generar el reporte.'));}};
  worker.onmessageerror=()=>{if(!terminado){finalizar();reject(Error('No se pudo recibir el archivo generado.'));}};
  const fuentes = peticion.formato === 'pdf' ? cargarFuentesPdf() : Promise.resolve(undefined);
  fuentes.then(datos => {
    if (!terminado) worker.postMessage({peticion, fuentes: datos});
  }).catch(error => {
    if (!terminado) {
      finalizar();
      reject(error);
    }
  });
 });
 return {promesa,cancelar(){if(!terminado){finalizar();rechazar(new DOMException('Generación cancelada.','AbortError'));}}};
}
