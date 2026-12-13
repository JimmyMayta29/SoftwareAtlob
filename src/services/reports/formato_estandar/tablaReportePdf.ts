import {jsPDF} from '../documentoReporte';
import autoTable from 'jspdf-autotable';
import type {EstandarReportDefinition,ColumnaReporteEstandar} from './formatoEstandarEngine';
import Decimal from 'decimal.js';

export function definirEstadoFinancieroVertical(def:EstandarReportDefinition):EstandarReportDefinition{
 if(def.formatoFinanciero?.tipo!=='ESF')return def;
 const s=def.formatoFinanciero.esf!;
 const grupos=def.grupos.map(g=>{
  const filas=g.filas.map(f=>({rubro:f.activoRubro??f.pasivoRubro,actual:f.importe??f.pasivoActual,anterior:f.activoAnterior??f.pasivoAnterior}));
  return {...g,filas,totalesGrupo:{actual:Number(g.totalesGrupo.importe||0),anterior:filas.reduce((a,f)=>a.plus(f.anterior||0),new Decimal(0)).toNumber()}};
 });
 grupos.push({grupoId:'TOTALES',tituloGrupo:'Totales del estado',filas:[
  {rubro:'TOTAL ACTIVO',actual:s.totalActivoActual,anterior:s.totalActivoAnterior},
  {rubro:'TOTAL PASIVO Y PATRIMONIO',actual:new Decimal(s.totalPasivoActual).plus(s.totalPatrimonioActual).toNumber(),anterior:new Decimal(s.totalPasivoAnterior).plus(s.totalPatrimonioAnterior).toNumber()}
 ],totalesGrupo:{} as any});
 return {...def,columnas:[{id:'rubro',label:'Concepto',cellWidthPdf:90},{id:'actual',label:s.anioActual,isNumeric:true,sumar:true,align:'right'},{id:'anterior',label:s.anioAnterior,isNumeric:true,sumar:true,align:'right'}],grupos,totalesGenerales:{}};
}

/** Ajusta los reportes horizontales al ancho útil y delimita solamente sus encabezados. */
export function generarTablaReportePdf(def:EstandarReportDefinition):jsPDF{
 const horizontal=def.orientacion==='landscape';
 const doc=new jsPDF({orientation:def.orientacion,unit:'mm',format:'a4',fuenteFlexible:horizontal});
 const ancho=doc.internal.pageSize.getWidth(),alto=doc.internal.pageSize.getHeight(),util=ancho-20;
 const filas=def.grupos.flatMap(g=>g.filas);
 const valor=(c:ColumnaReporteEstandar,v:any)=>v===null||v===undefined?'':c.isNumeric?Number(v).toLocaleString('en-US',{minimumFractionDigits:c.id==='tipoCambio'?4:2,maximumFractionDigits:c.id==='tipoCambio'?4:2}):String(v);
 const anchos=new Map(def.columnas.map(c=>{
  const valores=[...filas.map(f=>f[c.id]),def.totalesGenerales[c.id],...def.grupos.map(g=>g.totalesGrupo[c.id])];
  const largo=Math.max(0,...valores.map(v=>doc.getTextWidth(valor(c,v))))*1.08;
  const identificador=/cuo|voucher|numero|fecha|documento/i.test(c.id);
  doc.setFont('ArialNarrow','bold');const minimo=Math.max(c.id==='orden'?6:10,...c.label.split(/\s+/).map(p=>doc.getTextWidth(p)+4));doc.setFont('ArialNarrow','normal');
  return [c.id,Math.min(util,Math.max(minimo,c.isNumeric?largo+4:identificador?largo+4:Math.min(largo+4,c.cellWidthPdf?c.cellWidthPdf*1.5:55)))];
 }));
 const repetidas=def.columnas.filter(c=>/^(cuo|orden|documento|nombre)$/.test(c.id));
 if(!repetidas.length&&def.columnas.length)repetidas.push(def.columnas[0]);
 const otras=def.columnas.filter(c=>!repetidas.includes(c));
 const partes:ColumnaReporteEstandar[][]=[];let actual=[...repetidas],usado=actual.reduce((s,c)=>s+anchos.get(c.id)!,0);
 for(const col of otras){const w=anchos.get(col.id)!;if(actual.length>repetidas.length&&usado+w>util){partes.push(actual);actual=[...repetidas];usado=actual.reduce((s,c)=>s+anchos.get(c.id)!,0);}actual.push(col);usado+=w;}
 if(actual.length)partes.push(actual);
 if(horizontal)partes.splice(0,partes.length,[...def.columnas]);
 partes.forEach((cols,parte)=>{
  if(parte)doc.addPage();
  const total=cols.reduce((s,c)=>s+anchos.get(c.id)!,0),escala=horizontal?Math.min(1,util/Math.max(1,total)):1,sobra=Math.max(0,util-total*escala),fuente=10*escala;
  const descriptiva=cols.find(c=>/^(nombre|glosa|rubro)$/.test(c.id))||cols.find(c=>!c.isNumeric&&!repetidas.includes(c))||cols[0];
  const columnStyles:any=Object.fromEntries(cols.map((c,i)=>[i,{cellWidth:anchos.get(c.id)!*escala+(c===descriptiva?sobra:0),halign:c.align||(c.isNumeric?'right':'left'),overflow:/cuo|voucher|numero|fecha/i.test(c.id)?'visible':'linebreak'}]));
  const cuerpo:any[]=[];
  for(const grupo of def.grupos){
   if(grupo.tituloGrupo)cuerpo.push([{content:grupo.tituloGrupo,colSpan:cols.length,styles:{fontStyle:'bold',halign:'left'}}]);
   for(const f of grupo.filas)cuerpo.push(cols.map(c=>valor(c,f[c.id])));
   if(Object.keys(grupo.totalesGrupo).length)cuerpo.push(cols.map((c,i)=>({content:c.isNumeric&&c.sumar?valor(c,grupo.totalesGrupo[c.id]||0):i===0?'Subtotal':'',styles:{fontStyle:'bold'}})));
  }
  const pie=cols.map((c,i)=>c.isNumeric&&c.sumar?valor(c,def.totalesGenerales[c.id]||0):i===0?'TOTAL':'');
  const cabeceras:any[]=[];
  if(def.superHeaders?.reduce((s,h)=>s+h.colSpan,0)===cols.length&&partes.length===1)cabeceras.push(def.superHeaders.map(h=>({content:h.label,colSpan:h.colSpan})));
  else if(cols.some(c=>c.subLabel)){
    const grupos:Array<{content:string;colSpan:number}>=[];
    for(const c of cols){const etiqueta=c.subLabel||'';const ultimo=grupos.at(-1);if(ultimo?.content===etiqueta)ultimo.colSpan++;else grupos.push({content:etiqueta,colSpan:1});}
    cabeceras.push(grupos);
  }
  cabeceras.push(cols.map(c=>c.label));
  doc.setFont('ArialNarrow','bold');const nombreCabecera=doc.splitTextToSize(def.empresa.razonSocial,util);
  doc.setFont('ArialNarrow','normal');const tituloCabecera=doc.splitTextToSize(`${def.titulo.replace(/\*/g,'')} · ${def.moneda}${partes.length>1?` · Bloque ${parte+1}/${partes.length}`:''}`,util);
  const yDatos=12+nombreCabecera.length*4.5+2,yTitulo=yDatos+7,inicioTabla=Math.max(34,yTitulo+tituloCabecera.length*4.5+4);
  autoTable(doc,{tableWidth:util,head:cabeceras,body:cuerpo,foot:Object.keys(def.totalesGenerales).length?[pie]:[],showFoot:'lastPage',startY:inicioTabla,margin:{top:inicioTabla,bottom:15,left:10,right:10},theme:'plain',rowPageBreak:'avoid',styles:{font:'ArialNarrow',fontSize:fuente,cellPadding:1.1*escala,textColor:0,fillColor:false,lineWidth:0},headStyles:{fontStyle:'bold',textColor:0,fillColor:false,halign:'center',lineWidth:.15,lineColor:0},footStyles:{fontStyle:'bold',textColor:0,fillColor:false},columnStyles,
   didParseCell:celda=>{if(celda.section==='head')celda.cell.styles.halign='center';},
   didDrawPage:()=>{
    doc.setFontSize(10);doc.setFont('ArialNarrow','bold');doc.text(nombreCabecera,ancho/2,12,{align:'center'});
    doc.setFont('ArialNarrow','normal');doc.text(`RUC ${def.empresa.ruc} · Período ${def.empresa.periodo}`,ancho/2,yDatos,{align:'center'});
    doc.text(tituloCabecera,ancho/2,yTitulo,{align:'center'});
   }
  });
 });
 const paginas=doc.getNumberOfPages();for(let i=1;i<=paginas;i++){doc.setPage(i);doc.setFontSize(10);doc.setFont('ArialNarrow','normal');doc.text(`Página ${i} de ${paginas}`,ancho-10,alto-7,{align:'right'});}
 doc.setProperties({title:def.titulo,author:'ATLOB ERP',subject:'Formato estándar'});return doc;
}
