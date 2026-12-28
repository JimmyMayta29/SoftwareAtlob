import test from 'node:test';
import assert from 'node:assert/strict';
import {generarTablaReportePdf} from './tablaReportePdf';

test('Una línea por detalle en PDF aunque el concepto tenga saltos de línea',()=>{
 const glosa='Servicio\n'+('descripción extensa '.repeat(80));
 const filas=[{glosa,importe:19999.22},{glosa:'Siguiente',importe:12}];
 const doc=generarTablaReportePdf({orientacion:'landscape',empresa:{ruc:'20123456789',razonSocial:'Pruebas',periodo:'2026-11'},
  titulo:'Libro Diario',moneda:'PEN',columnas:[{id:'glosa',label:'Glosa',cellWidthPdf:50},
   {id:'importe',label:'Importe',isNumeric:true}],grupos:[{filas,totalesGrupo:{}}],totalesGenerales:{}} as any);
 const rows=(doc as any).lastAutoTable.body;
 assert.equal(rows.length,2);
 assert.equal(rows[0].height,rows[1].height);
 assert.equal(rows[0].cells[0].text.length,1);
 assert(rows[0].cells[0].text[0].length<glosa.length);
 assert(rows[0].cells[1].text.join('').endsWith('22'));
 assert.equal(filas[0].glosa,glosa);
});
