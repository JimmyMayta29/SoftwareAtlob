import {configurarFuentesReporte,type FuentesReporte} from './documentoReporte';
import type {PeticionExportacion} from './exportacionAsincrona';
const canal=self as unknown as {onmessage:((e:MessageEvent)=>void)|null;postMessage:(valor:any,transfer:Transferable[])=>void;close:()=>void};
canal.onmessage=async(e:MessageEvent<{peticion:PeticionExportacion;fuentes?:FuentesReporte}>)=>{
 const inicio=performance.now();
 try{
  if(e.data.fuentes)configurarFuentesReporte(e.data.fuentes);
  const p=e.data.peticion;let buffer:ArrayBuffer;
  if(p.tipo==='reporte'){
   const motor=await import('./formato_estandar/formatoEstandarEngine');
   buffer=p.formato==='pdf'?motor.generarReporteEstandarPdfDoc(p.definicion).output('arraybuffer'):await motor.generarReporteEstandarExcelBuffer(p.definicion);
  }else if(p.tipo==='anual'){
   const motor=await import('./formato_estandar/rentaAnualReporte');
   buffer=p.formato==='pdf'?motor.generarRentaAnualPdf(p.empresa,p.estados,p.declaracion).output('arraybuffer'):await motor.generarRentaAnualExcelBuffer(p.empresa,p.estados,p.declaracion);
  }else{
   if(p.formato!=='pdf')throw Error('Formato de notas no disponible.');
   const {generarNotasEstadosPdf}=await import('./formato_estandar/notasEstadosPdf');buffer=generarNotasEstadosPdf(p.empresa,p.periodo,p.notas).output('arraybuffer');
  }
  canal.postMessage({buffer,mime:p.formato==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',duracionMs:performance.now()-inicio},[buffer]);
 }catch(error){canal.postMessage({error:error instanceof Error?error.message:'No se pudo generar el reporte.'},[]);}
 finally{canal.close();}
};
