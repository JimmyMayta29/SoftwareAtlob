import {jsPDF as DocumentoPdf} from 'jspdf';

export interface FuentesReporte {regular:string;negrita:string}
let fuentes:FuentesReporte|undefined;
export function obtenerFuentesReporte(){return fuentes;}
export function configurarFuentesReporte(datos:FuentesReporte){
 if(!datos.regular||!datos.negrita)throw new Error('FUENTE_REPORTE_INVALIDA');
 fuentes=datos;
}
export class jsPDF extends DocumentoPdf {
 constructor(opciones:any={}){
  const {fuenteFlexible=false,...opcionesPdf}=opciones;
  super(opcionesPdf);
  if(!fuentes && !(typeof process!=='undefined'&&process.env.NODE_ENV==='test'))throw new Error('FUENTE_REPORTE_NO_DISPONIBLE: Espere la carga de Arial Narrow o compruebe su instalación.');
  if(fuentes){
   this.addFileToVFS('ArialNarrow.ttf',fuentes.regular);this.addFont('ArialNarrow.ttf','ArialNarrow','normal');
   this.addFileToVFS('ArialNarrow-Bold.ttf',fuentes.negrita);this.addFont('ArialNarrow-Bold.ttf','ArialNarrow','bold');
  }
  const font=this.setFont.bind(this),size=this.setFontSize.bind(this),text=this.setTextColor.bind(this),draw=this.setDrawColor.bind(this) as any,fill=this.setFillColor.bind(this) as any;
  this.setFont=((_nombre:string,estilo?:string)=>font(fuentes?'ArialNarrow':'helvetica',estilo?.includes('bold')?'bold':'normal')) as typeof this.setFont;
  this.setFontSize=((n:number)=>size(fuenteFlexible&&Number.isFinite(n)&&n>0?n:10)) as typeof this.setFontSize;
  this.setTextColor=((..._c:unknown[])=>text(0)) as typeof this.setTextColor;
  this.setDrawColor=((..._c:unknown[])=>draw(0)) as typeof this.setDrawColor;
  this.setFillColor=((..._c:unknown[])=>fill(255)) as typeof this.setFillColor;
  this.setFont('ArialNarrow');this.setFontSize(10);this.setTextColor(0);this.setDrawColor(0);this.setFillColor('1');
 }
}

export default jsPDF;
