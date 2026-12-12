import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {DetallePlanillaMensual} from './DetallePlanillaMensual';
import type {LineaPlanilla} from './columnasPlanilla';
const fila:LineaPlanilla={id:'fila',trabajadorId:'trabajador',trabajadorNombre:'PRUEBA DE TABLA',trabajadorDocumento:'81234567',centroCosto:'ADMINISTRACION',regimenLaboral:'GENERAL',sistemaPensiones:'ONP',diasLaborados:30,sueldoBasico:2450,asignacionFamiliar:0,horasExtras:0,otrosIngresos:0,totalRemuneracion:2450,aporteObligatorioPension:318.5,comisionAfp:0,primaSeguroAfp:0,retencionQuinta:0,otrosDescuentos:0,totalDescuentos:318.5,aporteEssalud:220.5,netoPagar:2131.5,detalleCalculo:{revisado:true,mensual:{diasBase:30,horasOrdinarias:240,remuneracionVacacional:0}}};
const html=renderToStaticMarkup(<DetallePlanillaMensual lineas={[fila]} bloqueada={false} guardando={false} onRevision={async()=>{}}/>);
assert.equal((html.match(/<table\b/g)||[]).length,1);
assert(!html.includes('<details'),'La planilla permanece visible en una sola tabla');
assert(!html.includes('Descargar boleta'),'Las boletas pertenecen a su módulo');
assert(!html.includes('Boleta / Quinta'),'La tabla mensual solo conserva la consulta de quinta');
const editable=renderToStaticMarkup(<DetallePlanillaMensual lineas={[fila]} bloqueada={false} guardando={false} edicion onRevision={async()=>{}}/>);
assert(editable.includes('aria-label="Días laborados: PRUEBA DE TABLA"'),'Los días se editan en la tabla');
assert(editable.includes('aria-label="Básico / jornal: PRUEBA DE TABLA"'),'El sueldo se edita en la tabla');
for(const texto of ['Jornada laboral','Ingresos','Descuentos','Neto','Aportes del empleador','TOTALES DEL PERÍODO','2,131.50','Revisado: PRUEBA DE TABLA']) assert(html.includes(texto));
assert(html.includes('scope="colgroup"')&&html.includes('scope="row"'));
const vacia=renderToStaticMarkup(<DetallePlanillaMensual lineas={[]} bloqueada={false} guardando={false} onRevision={async()=>{}} mensajeError="Fallo de PostgreSQL"/>);
assert(vacia.includes('role="alert"')&&vacia.includes('Fallo de PostgreSQL'));
assert(!vacia.includes('TOTALES DEL PERÍODO'));
for(const [codigo,etiqueta] of [['1','DNI'],['01','DNI'],['4','CE'],['04','CE'],['7','Pasaporte'],['07','Pasaporte'],['11','Tipo 11']]) {
 const documento=renderToStaticMarkup(<DetallePlanillaMensual lineas={[{...fila,detalleCalculo:{...fila.detalleCalculo,trabajador:{tipoDocumento:codigo}}}]} bloqueada={false} guardando={false} onRevision={async()=>{}}/>);
 assert(documento.includes(`${etiqueta} 81234567`),`La identidad muestra el tipo guardado ${codigo}, sin inferirlo del número`);
}
assert(html.includes('Tipo no registrado'),'Un histórico sin tipo no se identifica automáticamente como DNI');
console.log('Planilla fija: tabla única, agrupación, revisión, totales y error de carga comprobados.');
