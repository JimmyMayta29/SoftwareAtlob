import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BoletaPagoR08 } from './BoletaPagoR08';
import { BoletaPagoPdfItem, construirConceptosBoleta, totalAportesBoleta,generarBoletaPagoPdfBuffer } from '../../services/reports/formato_estandar/formatoEstandarEngine';

const boleta: BoletaPagoPdfItem = {
  tipoDocumento:'4', trabajadorNombre:'PRUEBA <script>', trabajadorDocumento:'123456789', regimenLaboral:'CONSTRUCCION',
  diasTrabajados:0, horasOrdinarias:0, horasExtras25:3.5, sueldoBasico:1000, asignacionFamiliar:0,
  bonificacionesGravadas:320, totalRemuneracion:1320, aporteObligatorioPension:171.60,
  comisionAfp:0, primaSeguroAfp:0, sistemaPensiones:'ONP', retencionQuintaCategoria:0,
  totalDescuentos:191.60, otrosDescuentos:20, aporteEssalud:118.80, netoPagar:1128.40,
  detalleConstruccion:{dominical:0,buc:320,vacaciones:0,movilidad:0,escolaridad:0,cts:0,utilidades:0,gratificacion:0,bonificacionExtra:0,conafovicer:20,sctrSalud:15,sctrPension:10,fondoCapacitacion:4.5}
};
const html=renderToStaticMarkup(<BoletaPagoR08 empresa={{ruc:'20123456789',razonSocial:'EMPRESA DE PRUEBA'}} periodo="2026-11" boleta={boleta}/>);
assert(html.includes('R08: TRABAJADOR'));
assert(html.includes('11/2026'));
assert(html.includes('CE 123456789'));
assert(html.includes('PRUEBA &lt;script&gt;'));
assert(!html.includes('<script>'));
assert(html.includes('0 h / 0 m'));
assert(html.includes('3 h / 30 m'));
assert(!html.includes('240 h'));
assert(html.includes('1,128.40'));
assert.equal(totalAportesBoleta(boleta),148.30);
assert(html.includes('148.30'));
for (const [codigo,nombre] of construirConceptosBoleta(boleta)) {
  if(codigo) assert(html.includes(codigo));
  assert(html.includes(nombre.replaceAll('&','&amp;')),'La vista previa incluye cada concepto del PDF');
}
assert(!html.includes('<iframe'),'La vista previa funciona sin habilitar marcos ni complementos PDF en el portable');
const general={...boleta,regimenLaboral:'GENERAL',detalleConstruccion:undefined,detalleMensual:{comisiones:620,comisionesEventuales:50,montoFeriadosTrabajados:100,remuneracionVacacional:571.67,subsidioEnfermedad:500,subsidioMaternidad:0}};
const conceptosMensuales=construirConceptosBoleta(general);
for(const codigo of ['0103','0104','0107','0118','0916']) assert(conceptosMensuales.some(f=>f[0]===codigo),`La boleta debe separar ${codigo}`);
const htmlMensual=renderToStaticMarkup(<BoletaPagoR08 empresa={{ruc:'20123456789',razonSocial:'PRUEBA'}} periodo="2026-12" boleta={general}/>);
assert(htmlMensual.includes('571.67'));
const vacaciones=renderToStaticMarkup(<BoletaPagoR08 empresa={{ruc:'20123456789',razonSocial:'PRUEBA'}} periodo="2026-12" boleta={{...general,diasTrabajados:15,diasVacaciones:7,diasSubsidiados:8,detalleMensual:{...general.detalleMensual,diasVacaciones:7,diasSubsidioEnfermedad:5,diasSubsidioMaternidad:3}}}/>);
for(const motivo of ['23 - Vacaciones (7 días)','21 - Incapacidad temporal (5 días)','22 - Maternidad (3 días)']) assert(vacaciones.includes(motivo),`La boleta identifica ${motivo}`);
const pdfVacaciones=generarBoletaPagoPdfBuffer({empresa:{ruc:'20123456789',razonSocial:'PRUEBA'},periodo:'2026-12',boleta:{...general,diasVacaciones:7,detalleMensual:{...general.detalleMensual,diasVacaciones:7,diasSubsidioEnfermedad:5,diasSubsidioMaternidad:3}}}).toString('latin1');
for(const motivo of ['23 - Vacaciones','21 - Incapacidad temporal','22 - Maternidad']) assert(pdfVacaciones.includes(motivo),`El PDF identifica ${motivo}`);
console.log('Boleta R08: conceptos compartidos, jornada cero, minutos, moneda y nombres escapados verificados.');
