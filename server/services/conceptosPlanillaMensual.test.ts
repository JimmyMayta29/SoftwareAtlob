import assert from 'node:assert/strict';
import { calcularDesgloseMensual, normalizarNovedadesMensuales } from './conceptosPlanillaMensual';

const contexto = { regimenLaboral:'GENERAL', mes:'2026-12', sueldoPeriodo:2450, diasBase:30, diasCalendarioVinculo:31, diasFaltas:0, diasSuspensionPerfecta:0 };
const nov = normalizarNovedadesMensuales({ diasVacaciones:7, remuneracionVacacional:571.67, comisiones:620, comisionesEventuales:50, montoFeriadosTrabajados:100 }, contexto);
const d = calcularDesgloseMensual(contexto, nov);
assert.equal(d.basicoOrdinario,1878.33);
assert.equal(d.remuneracionVacacional,571.67);
assert.equal(d.comisiones,620);
assert.equal(d.comisionesEventuales,50);
assert.equal(d.montoFeriadosTrabajados,100);
assert.equal(d.totalRemunerativos,1341.67);
assert.equal(d.diasOrdinarios,23);
assert.equal(d.horasOrdinarias,184);
assert.equal(d.basicoOrdinario+d.totalRemunerativos,3220);

const subsidio = calcularDesgloseMensual(contexto,normalizarNovedadesMensuales({ diasSubsidioEnfermedad:5, subsidioEnfermedad:500 },contexto));
assert.equal(subsidio.basicoOrdinario,2041.67);
assert.equal(subsidio.totalSubsidios,500);
assert.equal(subsidio.totalRemunerativos,0,'El subsidio no integra ingresos remunerativos');
assert.equal(subsidio.diasOrdinarios,25);

const febrero = { ...contexto,mes:'2026-02',diasCalendarioVinculo:28 };
const completo = calcularDesgloseMensual(febrero,normalizarNovedadesMensuales({ diasVacaciones:28,remuneracionVacacional:2450 },febrero));
assert.equal(completo.basicoOrdinario,0);
assert.equal(completo.diasOrdinarios,0);
assert.equal(completo.horasOrdinarias,0);
const ausenciasFebrero={...febrero,diasFaltas:14};
const mixto=calcularDesgloseMensual(ausenciasFebrero,normalizarNovedadesMensuales({diasVacaciones:14,remuneracionVacacional:1143.33},ausenciasFebrero));
assert.equal(mixto.basicoOrdinario,1143.33,'El básico previo al descuento no deja remuneración ordinaria residual en febrero sin jornada');

for (const campo of ['comisiones','montoFeriadosTrabajados','remuneracionVacacional','subsidioEnfermedad']) {
 for(const valor of [-1,NaN,Infinity,'10',null]) {
  assert.throws(()=>normalizarNovedadesMensuales({[campo]:valor},contexto),/NOVEDAD_MENSUAL_INVALIDA/);
 }
}
for (const entrada of [{diasVacaciones:32},{diasVacaciones:0.5},{diasVacaciones:20,diasSubsidioMaternidad:15},{diasVacaciones:7},{diasSubsidioEnfermedad:5},{diasSubsidioMaternidad:3},{remuneracionVacacional:100},{subsidioMaternidad:100},{horasOrdinarias:361}]) {
 assert.throws(()=>normalizarNovedadesMensuales(entrada,contexto),/NOVEDAD_MENSUAL_INVALIDA/);
}
assert.throws(()=>normalizarNovedadesMensuales({diasVacaciones:29,remuneracionVacacional:2450},febrero),/NOVEDAD_MENSUAL_INVALIDA/);
assert.throws(()=>normalizarNovedadesMensuales({comisiones:100},{...contexto,regimenLaboral:'CONSTRUCCION'}),/NOVEDAD_MENSUAL_NO_COMPATIBLE/);
assert.equal(calcularDesgloseMensual(contexto,normalizarNovedadesMensuales({},contexto)).basicoOrdinario,2450);
const parcial = { ...contexto,sueldoPeriodo:1225,diasBase:15,diasCalendarioVinculo:15,diasFaltas:2,diasSuspensionPerfecta:1 };
assert.equal(calcularDesgloseMensual(parcial,normalizarNovedadesMensuales({diasVacaciones:3,remuneracionVacacional:245},parcial)).diasOrdinarios,9);
assert.throws(()=>normalizarNovedadesMensuales({diasVacaciones:13,remuneracionVacacional:100},parcial),/NOVEDAD_MENSUAL_INVALIDA/);
assert.throws(()=>calcularDesgloseMensual(contexto,{diasSubsidioEnfermedad:30,subsidioEnfermedad:2450,horasOrdinarias:160}),/NOVEDAD_MENSUAL_INVALIDA/);
console.log('Conceptos mensuales: desglose, ausencia de doble pago, subsidios, calendario y validación comprobados.');
