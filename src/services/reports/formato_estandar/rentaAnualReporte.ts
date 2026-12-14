import Decimal from 'decimal.js';
import {jsPDF} from '../documentoReporte';
import autoTable from 'jspdf-autotable';
import type {EmpresaCliente} from '../../../types';
import type {EstadosRentaAnual,CasillaEstadoAnual} from '../../../types/rentaAnual';
import type {CalculoDjAnualRenta} from '../../../types/djRentaAnual';

export function casillasDeterminacionAnual(d:CalculoDjAnualRenta|null):{casilla:string;concepto:string;importe:number}[]{
 if(!d)return [];
 const conciliado=d.utilidadContableAntesImpuestos+d.totalAdiciones-d.totalDeducciones;
 return [
  ['100','Utilidad antes de adiciones y deducciones',Math.max(0,d.utilidadContableAntesImpuestos)],['101','Pérdida antes de adiciones y deducciones',Math.min(0,d.utilidadContableAntesImpuestos)],
  ['103','Adiciones para determinar la renta imponible',d.totalAdiciones],['105','Deducciones para determinar la renta imponible',d.totalDeducciones],
  ['106','Renta neta del ejercicio',Math.max(0,conciliado)],['107','Pérdida neta del ejercicio',Math.min(0,conciliado)],['108','Pérdidas de ejercicios anteriores compensadas',d.perdidaCompensadaEjercicio],
  ['110','Renta neta imponible',d.rentaNetaImponible],['111','Saldo de pérdidas no compensadas',d.saldoPerdidaArrastrableSiguienteAnio],['113','TOTAL IMPUESTO A LA RENTA',d.impuestoRentaCalculado],
  ['127','Saldo a favor no aplicado del ejercicio anterior',d.creditosDetalle.saldoAFavorAnterior],['128','Pagos a cuenta mensuales del ejercicio',d.creditosDetalle.pagosACuentaMensuales],['131','Pagos del ITAN aplicados como crédito',d.creditosDetalle.itanPagado],
  ['138','SALDO A FAVOR DEL CONTRIBUYENTE',d.saldoAFavorContribuyente],['139','SALDO A FAVOR DEL FISCO',Math.max(0,d.saldoPorRegularizar)]
 ].map(([casilla,concepto,importe])=>({casilla:String(casilla),concepto:String(concepto),importe:Number(importe)}));
}
const monto=(n:number,decimales=0)=>n.toLocaleString('en-US',{minimumFractionDigits:decimales,maximumFractionDigits:decimales});
export function generarRentaAnualPdf(empresa:EmpresaCliente,e:EstadosRentaAnual,d:CalculoDjAnualRenta|null){
 const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',fuenteFlexible:true});
 const cabecera=(titulo:string)=>{doc.setFont('ArialNarrow','bold');doc.setFontSize(10);const nombre=empresa.razonSocial;doc.setFontSize(Math.min(10,10*184/Math.max(184,doc.getTextWidth(nombre))));doc.text(nombre,105,13,{align:'center'});doc.setFontSize(10);doc.setFont('ArialNarrow','normal');doc.text(`RUC ${empresa.ruc} · Ejercicio ${e.anio} · Soles`,105,19,{align:'center'});doc.setFont('ArialNarrow','bold');doc.text(`RENTA ANUAL 710 · PRELIMINAR`,105,26,{align:'center'});doc.text(titulo,105,33,{align:'center'});};
 const tabla=(head:string[],body:any[],x=10,ancho=190,startY=40,fontSize=9)=>autoTable(doc,{startY,margin:{left:x,right:210-x-ancho,bottom:15},tableWidth:ancho,head:[head],body,theme:'plain',styles:{font:'ArialNarrow',fontSize,textColor:0,fillColor:false,lineWidth:0,cellPadding:1.15,overflow:'linebreak'},headStyles:{fontStyle:'bold',halign:'center',lineWidth:.15,lineColor:0,fillColor:false,textColor:0},columnStyles:{0:{cellWidth:ancho-41},1:{cellWidth:13,halign:'center'},2:{cellWidth:28,halign:'right'}},didParseCell:h=>{if(h.section==='body'&&String((h.row.raw as any)?.[0]||'').startsWith('TOTAL'))h.cell.styles.fontStyle='bold';}});
 const filaPdf=(concepto:string,casilla:string,importe:number,total=false)=>[concepto,casilla,monto(importe)].map(content=>total?{content,styles:{fontStyle:'bold' as const,lineWidth:{top:.15,bottom:.15},lineColor:0}}:content);
 const filas=(fs:CasillaEstadoAnual[])=>fs.map(f=>filaPdf(f.concepto,f.casilla,f.importeDeclaracion,!!f.total));
 cabecera('Estado de Situación Financiera al 31 de diciembre');
 tabla(['ACTIVO','Cas.','Importe'],filas(e.situacion.filter(f=>f.seccion==='ACTIVO')),10,94,40,8.5);
 tabla(['PASIVO Y PATRIMONIO','Cas.','Importe'],filas(e.situacion.filter(f=>f.seccion!=='ACTIVO')),106,94,40,8.5);
 doc.addPage();cabecera('Estado de Resultados del 1 de enero al 31 de diciembre');tabla(['CONCEPTO','Cas.','Importe'],filas(e.resultados));
 if(d){doc.addPage();cabecera('Impuesto a la Renta y determinación de la deuda');tabla(['CONCEPTO','Cas.','Importe'],casillasDeterminacionAnual(d).map(f=>filaPdf(f.concepto,f.casilla,f.importe,['106','107','110','111','113','138','139'].includes(f.casilla))));const y=(doc as any).lastAutoTable.finalY+8;doc.setFont('ArialNarrow','normal');doc.setFontSize(10);doc.text(`Régimen: ${d.regimenTributario==='MYPE_TRIBUTARIO'?'MYPE Tributario':'General'} · UIT aplicada: S/ ${monto(d.uitAplicable)}`,10,y);doc.text(`Compensación de pérdidas: ${d.sistemaCompensacionPerdidas==='SISTEMA_A'?'Sistema A':'Sistema B'}`,10,y+6);
  tabla(['TRAMO / BASE AFECTA','Tasa','Impuesto'],d.tramosCalculo.map(t=>[`${t.tramo} · Base S/ ${monto(t.baseAfecta,2)}`,monto(t.tasaPorcentaje,2)+'%',monto(t.impuestoTramo,2)]),10,190,y+12);
  const reparos=[...d.adicionesDetalle.map(r=>['Adición · '+r.descripcion,r.codigo,monto(r.monto,2)]),...d.deduccionesDetalle.map(r=>['Deducción · '+r.descripcion,r.codigo,monto(r.monto,2)])];
  if(reparos.length){doc.addPage();cabecera('Conciliación tributaria');tabla(['CONCEPTO','Código','Importe'],reparos);}
 }
 for(let p=1;p<=doc.getNumberOfPages();p++){doc.setPage(p);doc.setFont('ArialNarrow','normal');doc.setFontSize(8);doc.text('Documento de preparación. No acredita presentación ante SUNAT.',10,285);doc.text(`${p} / ${doc.getNumberOfPages()}`,200,285,{align:'right'});}
 return doc;
}
export async function generarRentaAnualExcelBuffer(empresa:EmpresaCliente,e:EstadosRentaAnual,d:CalculoDjAnualRenta|null):Promise<ArrayBuffer>{
 const mod=await import('exceljs'),ExcelJS=mod.default||mod,wb=new ExcelJS.Workbook();
 const hoja=(nombre:string,filas:any[])=>{const ws=wb.addWorksheet(nombre);ws.addRow([empresa.razonSocial]);ws.addRow([`RUC ${empresa.ruc} · Renta anual ${e.anio} · PRELIMINAR`]);ws.addRow([]);ws.addRow(['Casilla','Concepto','Importe contable','Soles enteros']);for(const f of filas)ws.addRow([f.casilla,f.concepto,f.importeContable??f.importe,f.importeDeclaracion??new Decimal(f.importe||0).toDecimalPlaces(0,Decimal.ROUND_HALF_UP).toNumber()]);ws.columns=[{width:10},{width:65},{width:23},{width:20}];ws.eachRow((r,i)=>r.eachCell((c,col)=>{c.font={name:'Arial Narrow',size:10,color:{argb:'FF000000'},bold:i===1||i===4};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFFFF'}};c.border=i===4?{top:{style:'thin'},bottom:{style:'thin'},left:{style:'thin'},right:{style:'thin'}}:i>=5&&filas[i-5]?.total?{top:{style:'thin'},bottom:{style:'thin'}}:{};if(i>=5&&filas[i-5]?.total)c.font={...c.font,bold:true};if(col>=3){c.alignment={horizontal:'right'};c.numFmt=col===3?'#,##0.00;[Black]-#,##0.00':'#,##0;[Black]-#,##0';}}));ws.views=[{state:'frozen',ySplit:4}];ws.pageSetup={paperSize:9,orientation:'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0};return ws;};
 hoja('Situación financiera',e.situacion);hoja('Resultados',e.resultados);hoja('Determinación',casillasDeterminacionAnual(d).map(f=>({...f,total:['106','107','110','111','113','138','139'].includes(f.casilla)})));
 if(d){hoja('Conciliación',[...d.adicionesDetalle.map(r=>({casilla:r.codigo,concepto:'Adición: '+r.descripcion,importe:r.monto})),...d.deduccionesDetalle.map(r=>({casilla:r.codigo,concepto:'Deducción: '+r.descripcion,importe:r.monto}))]);}
 return await wb.xlsx.writeBuffer() as ArrayBuffer;
}
