import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { analizarConstanciaAlta, analizarPadronSol } from './constanciaAltaService';

export function constanciaPrueba(ruc='20123456789', titulo='CONSTANCIA DE ALTA DEL TRABAJADOR', fechaBaja?:string, documento='L.E / DNI - 08765431', contrato='POR NECES DEL MERCADO') {
  const doc=new jsPDF();
  const lineas=[titulo,'Formulario 1604-1',`Número de RUC: ${ruc} Nombre o razón social: EMPRESA DE PRUEBA`,
    `Tipo y número de documento: ${documento} Fecha de nacimiento: 01/01/1980`,
    'Apellidos y nombres: DEL PINO SOTO ANA MARIA',
    'Periodos laborales:','Fecha de inicio Fecha de fin Motivo de baja','15/07/2026 -','02/10/2023 31/05/2025 RENUNCIA',
    'Tipos de trabajador:','Régimen laboral: PEQUEÑA EMPRESA Categoria ocupacional: EMPLEADO',
    `Ocupación: ASISTENTE Tipo de contrato: ${contrato}`,
    'Tipo de pago y periodicidad de Ingreso: MENSUAL Remuneración básica inicial: 1900'];
  if(fechaBaja) lineas.push("Fecha de baja: "+fechaBaja);
  lineas.forEach((l,i)=>doc.text(l,10,15+i*7));
  doc.addPage();
  ['Regimen pensionario:','Régimen pensionario Fecha de inicio Fecha de fin CUSPP',
    'SPP PRIMA 15/07/2026 -','SPP PRIMA 02/10/2023 31/05/2025 123456ABC123','Aporte al SCTR: SI'].forEach((l,i)=>doc.text(l,10,15+i*7));
  return Buffer.from(doc.output('arraybuffer'));
}
const ficha=analizarConstanciaAlta(constanciaPrueba(),'20123456789');
assert.equal(ficha.num_doc,'08765431');assert.equal(ficha.ape_pat,'DEL PINO');assert.equal(ficha.ape_mat,'SOTO');assert.equal(ficha.nombres,'ANA MARIA');
assert.equal(ficha.fecha_ingreso,'2026-07-15');assert.equal(ficha.fecha_cese,'');assert.equal(ficha.estado,'ACTIVO');
assert.equal(ficha.sueldo_basico,1900);assert.equal(ficha.regimen_laboral,'PEQUENA EMPRESA');
assert.equal(ficha.tipo_contrato,'SUJETO_MODALIDAD');assert.equal(ficha.regimen_pensionario,'PRIMA');
assert.equal(ficha.cuspp,'123456ABC123');assert(ficha.advertencias.some(a=>a.includes('período anterior')));
assert.equal(ficha.fuente,'CONSTANCIA_PDF');assert.equal(ficha.aporte_sctr,true);
assert.throws(()=>analizarConstanciaAlta(constanciaPrueba(),'20999999999'),/OTRA_EMPRESA/);
assert.throws(()=>analizarConstanciaAlta(constanciaPrueba(undefined,'CONSTANCIA DE BAJA DEL TRABAJADOR'),'20123456789'),/SOLO_ALTA/);
assert.throws(()=>analizarConstanciaAlta(Buffer.from('no es un PDF'),'20123456789'),/PDF_INVALIDO/);
assert.throws(()=>analizarConstanciaAlta(Buffer.from('%PDF-1.4\n%%EOF'),'20123456789'),/texto/i);
console.log('Constancia de alta: contenido, reingreso, sueldo, pensión, CUSPP histórico y rechazo de otra empresa verificados.');

const empleador = '20123456789';
const alta = { name: 'ACTIVO_08765431.pdf', base64: constanciaPrueba().toString('base64') };
const baja = (fecha: string) => ({
  name: 'BAJA_08765431.pdf',
  base64: constanciaPrueba(empleador, 'CONSTANCIA DE BAJA DEL TRABAJADOR', fecha).toString('base64')
});
const cese = baja('31/05/2025');
const [cesado] = analizarPadronSol([cese], empleador);
assert.equal(cesado.estado, 'CESADO');
assert.equal(cesado.fecha_cese, '2025-05-31');
for (const archivos of [[alta, cese], [cese, alta]]) {
  const reingreso = analizarPadronSol(archivos, empleador);
  assert.equal(reingreso.length, 1);
  assert.equal(reingreso[0].estado, 'ACTIVO');
  assert.equal(reingreso[0].fuente, 'SOL');
}
for (const archivos of [[], [alta, alta], [alta, baja('31/07/2026')], [{...alta, name: 'ACTIVO_08765432.pdf'}]]) {
  assert.throws(() => analizarPadronSol(archivos, empleador), /PADRON_INCOMPLETO/);
}
assert.throws(() => analizarPadronSol([alta], '20999999999'), /OTRA_EMPRESA/);

const ce=constanciaPrueba(undefined,undefined,undefined,'CARNÉ EXT. - 001234567','POR INICIO O INCREM DE ACTIV');
const [extranjero]=analizarPadronSol([{name:'ACTIVO_001234567.pdf',base64:ce.toString('base64')}],'20123456789');
assert.equal(extranjero.tip_doc,'04');
assert.equal(extranjero.num_doc,'001234567');
assert.ok('tipo_contrato' in extranjero);
assert.equal(extranjero.tipo_contrato,'SUJETO_MODALIDAD');
assert.throws(()=>analizarPadronSol([{name:'ACTIVO_001234568.pdf',base64:ce.toString('base64')}],'20123456789'),/PADRON_INCOMPLETO/);
