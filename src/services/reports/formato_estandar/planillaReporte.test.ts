import {definirEstadoFinancieroVertical} from './tablaReportePdf';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ExcelJS from 'exceljs';
import {configurarFuentesReporte} from '../documentoReporte';
import {definirReportePlanilla,generarPlanillaMensualExcel,generarPlanillaMensualPdf} from './planillaReporte';
import {columnasPlanilla} from '../../../components/planillas/columnasPlanilla';
process.env.NODE_ENV='test';
if(process.platform==='win32')configurarFuentesReporte({regular:readFileSync('C:/Windows/Fonts/ARIALN.TTF').toString('base64'),negrita:readFileSync('C:/Windows/Fonts/ARIALNB.TTF').toString('base64')});
const base:any={id:'l1',trabajadorNombre:'PERSONA DEMO UNO',trabajadorDocumento:'99000001',diasLaborados:30,sueldoBasico:1200,asignacionFamiliar:0,horasExtras:0,otrosIngresos:0,totalRemuneracion:1200,aporteObligatorioPension:0,comisionAfp:0,primaSeguroAfp:0,retencionQuinta:0,otrosDescuentos:0,totalDescuentos:0,aporteEssalud:108,netoPagar:1200,centroCosto:'ADMINISTRACION',detalleCalculo:{mensual:{comisiones:100},revisado:true,camposManuales:['sueldoBasico']}};
const planilla:any={id:'p1',empresaId:'e1',mes:'2026-09',estado:'CALCULADA',version:3,lineas:[base,{...base,id:'l2',trabajadorNombre:'PERSONA DEMO DOS',trabajadorDocumento:'99000002',detalleCalculo:{mensual:{comisiones:-100}}}]};
const empresa={ruc:'20991212001',razonSocial:'EMPRESA DEMO'};
const pdf=definirReportePlanilla(empresa,planilla,false),excel=definirReportePlanilla(empresa,planilla,true);
assert(pdf.columnas.some(c=>c.id==='comisiones'),'Las columnas con importes compensados no se omiten.');
assert(!pdf.columnas.some(c=>c.id==='he25'),'La columna totalmente en cero se omite solo en PDF.');
assert.equal(excel.columnas.filter(c=>c.isNumeric).length,columnasPlanilla.length);
assert.equal(excel.grupos[0].filas[0].revision,'Sí');assert.equal(excel.grupos[0].filas[0].manual,'Sí');
const libro=new ExcelJS.Workbook();await libro.xlsx.load(await generarPlanillaMensualExcel(empresa,planilla));
const hoja=libro.worksheets[0];assert.equal(hoja.columnCount,excel.columnas.length);
assert(hoja.getRows(1,hoja.rowCount)!.some(r=>r.values&&Object.values(r.values).includes('PERSONA DEMO UNO')));
const documento=generarPlanillaMensualPdf(empresa,planilla);documento.setTextColor(255,0,0);documento.setFillColor('#123456');documento.setDrawColor('#ff0000');documento.setFontSize(6);
assert.equal(documento.getFontSize(),6,'La planilla horizontal admite ajustar la fuente para compartir el ancho de una hoja');assert.equal(documento.getTextColor(),'#000000');assert.equal(documento.getFillColor(),'#ffffff');assert.equal(documento.getDrawColor(),'#000000');
if(process.platform==='win32')assert.equal(documento.getFont().fontName,'ArialNarrow');
const texto=documento.output();assert(texto.includes('10 Tf'));assert(!/\b(?:[2-9]|1[1-9])(?:\.\d+)? Tf\b/.test(texto));
console.log('Reportes: PDF selectivo con fuente adaptable, Excel completo y paleta monocroma.');

const financiero=definirEstadoFinancieroVertical({titulo:'Estado',orientacion:'portrait',empresa:{razonSocial:'Demo',ruc:'20991212001',direccion:'',periodo:'2026-12'},moneda:'SOLES',columnas:[],grupos:[
 {grupoId:'A',tituloGrupo:'Activo',filas:[{activoRubro:'Efectivo',importe:100,activoAnterior:90}],totalesGrupo:{importe:100}},
 {grupoId:'P',tituloGrupo:'Pasivo',filas:[{pasivoRubro:'Obligaciones',pasivoActual:40,pasivoAnterior:30}],totalesGrupo:{importe:40}},
 {grupoId:'N',tituloGrupo:'Patrimonio',filas:[{pasivoRubro:'Capital',pasivoActual:60,pasivoAnterior:60}],totalesGrupo:{importe:60}}
],totalesGenerales:{importe:100},formatoFinanciero:{tipo:'ESF',esf:{anioActual:'2026',anioAnterior:'2025',totalActivoActual:100,totalActivoAnterior:90,totalPasivoActual:40,totalPasivoAnterior:30,totalPatrimonioActual:60,totalPatrimonioAnterior:60} as any} as any});
assert.equal(financiero.columnas.length,3);assert.equal(financiero.grupos[1].filas[0].actual,40);assert.equal(financiero.grupos[1].filas[0].rubro,'Obligaciones');assert.equal(financiero.grupos.at(-1)!.filas[1].actual,100);
