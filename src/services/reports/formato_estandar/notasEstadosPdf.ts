import {jsPDF} from '../documentoReporte';
import type {NotaEstadoFinanciero} from '../../../types/notasEstados';
import {agruparDetalleNotas} from './notasDetalle';
export function generarNotasEstadosPdf(empresa:{razonSocial:string;ruc:string},periodo:string,notas:NotaEstadoFinanciero[]){
 const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'}),ancho=doc.internal.pageSize.getWidth(),alto=doc.internal.pageSize.getHeight(),margen=15,util=ancho-2*margen;
 let y=38,notaActual='',enDetalle=false;
 const xActual=ancho-margen-36,xAnterior=ancho-margen;
 const columnasDetalle=()=>{doc.setFont('ArialNarrow','bold');doc.setLineWidth(.15);doc.rect(margen,y,util,7);doc.line(xActual-34,y,xActual-34,y+7);doc.line(xAnterior-34,y,xAnterior-34,y+7);doc.text('Cuenta / detalle',margen+2,y+4.6);doc.text(periodo.slice(0,4)+' S/',xActual-17,y+4.6,{align:'center'});doc.text(String(Number(periodo.slice(0,4))-1)+' S/',xAnterior-17,y+4.6,{align:'center'});y+=11;doc.setFont('ArialNarrow','normal');};
 const cabecera=()=>{doc.setFont('ArialNarrow','bold');const nombre=doc.splitTextToSize(empresa.razonSocial,util);doc.text(nombre,ancho/2,12,{align:'center'});let fin=12+nombre.length*4.5;doc.setFont('ArialNarrow','normal');doc.text(`RUC ${empresa.ruc} · Período ${periodo}`,ancho/2,fin+2,{align:'center'});doc.setFont('ArialNarrow','bold');doc.text('NOTAS A LOS ESTADOS FINANCIEROS',ancho/2,fin+10,{align:'center'});doc.setFont('ArialNarrow','normal');return fin+20;};
 const espacio=()=>{if(y<=alto-18)return;doc.addPage();y=cabecera();if(notaActual){doc.setFont('ArialNarrow','bold');const titulo=doc.splitTextToSize(notaActual+' (continuación)',util);doc.text(titulo,margen,y);y+=titulo.length*4.5+2;doc.setFont('ArialNarrow','normal');}if(enDetalle)columnasDetalle();};
 const escribir=(texto:string,negrita=false)=>{doc.setFont('ArialNarrow',negrita?'bold':'normal');for(const parrafo of texto.split(/\r?\n/)){if(!parrafo.trim()){y+=3;continue;}for(const linea of doc.splitTextToSize(parrafo,util)){espacio();doc.setFont('ArialNarrow',negrita?'bold':'normal');doc.text(linea,margen,y);y+=4.5;}}};
 const monto=(n:number)=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const filaDetalle=(texto:string,actual:number,anterior:number,negrita=false,sangria=0)=>{const lineas=doc.splitTextToSize(texto,util-78-sangria);for(let i=0;i<lineas.length;i++){espacio();doc.setFont('ArialNarrow',negrita?'bold':'normal');doc.text(lineas[i],margen+sangria,y);if(i===0){doc.text(monto(actual),xActual,y,{align:'right'});doc.text(monto(anterior),xAnterior,y,{align:'right'});}y+=4.5;}};
 y=cabecera();
 for(const nota of [...notas].sort((a,b)=>a.numero-b.numero)){
  enDetalle=false;notaActual='';if(y>alto-42){y=alto;espacio();}
  notaActual=`Nota ${nota.numero}. ${nota.titulo}`;escribir(notaActual,true);y+=2;
  if(nota.cuentas.length){escribir('Cuentas: '+nota.cuentas.join(', '));escribir(`Saldo ${periodo.slice(0,4)}: S/ ${monto(nota.importeActual??0)}    Comparativo ${Number(periodo.slice(0,4))-1}: S/ ${monto(nota.importeAnterior??0)}`);y+=2;}
  escribir(nota.contenido);y+=3;
  if(nota.detalle?.length){
   if(y>alto-35){y=alto;espacio();}enDetalle=true;columnasDetalle();
   for(const g of agruparDetalleNotas(nota.detalle)){
    filaDetalle(g.codigo+' - '+g.nombre,g.actual,g.anterior,true);
    if(g.terceros.some(t=>t.nombre||t.documento||t.documentos.some(d=>d.documento)))for(const t of g.terceros){
     filaDetalle([t.documento,t.nombre].filter(Boolean).join(' - ')||'Sin tercero asignado',t.actual,t.anterior,false,3);
     if(t.documentos.some(d=>d.documento))for(const d of t.documentos)filaDetalle([d.fecha,d.documento||'Sin documento'].filter(Boolean).join(' - '),d.importeActual,d.importeAnterior,false,6);
    }
   }
   enDetalle=false;
  }
  y+=6;
 }
 if(!notas.length)escribir('No hay notas guardadas para este período.');
 const paginas=doc.getNumberOfPages();for(let p=1;p<=paginas;p++){doc.setPage(p);doc.setFont('ArialNarrow','normal');doc.text(`Página ${p} de ${paginas}`,ancho-margen,alto-8,{align:'right'});}
 doc.setProperties({title:'Notas a los estados financieros',author:'ATLOB ERP'});return doc;
}
