import assert from 'node:assert/strict';
process.env.NODE_ENV='test'; process.env.DATABASE_URL='';
const { planillaService }=await import('./planillaService');
const { calcularPlanillaSchema,actualizarPlanillaLineasSchema }=await import('../controllers/tesoreriaPlanillaController');
const empresa='empresa-mensual-desglose';
const trabajador=await planillaService.crearTrabajador(empresa,{
 tipoDocumento:'01',numeroDocumento:'81234567',nombres:'PRUEBA',apellidos:'MENSUAL',fechaIngreso:'2026-01-01',
 cargo:'ASISTENTE',regimenLaboral:'GENERAL',sueldoBase:2450,sistemaPensiones:'ONP',tieneAsignacionFamiliar:false,
 centroCosto:'ADMINISTRACION',activo:true,
},'usuario-mensual');
const novedades={trabajadorId:trabajador.id,diasVacaciones:7,remuneracionVacacional:571.67,comisiones:620,comisionesEventuales:50,montoFeriadosTrabajados:100};
const parseada=calcularPlanillaSchema.parse({periodoId:'per',mes:'2026-12',novedades:[novedades]});
assert.equal((parseada.novedades![0] as any).comisiones,620,'El contrato HTTP debe conservar los conceptos separados');
const planilla=await planillaService.calcularPlanilla(empresa,'per','2026-12','usuario-mensual',[novedades]);
const l=planilla.lineas[0];
assert.equal(l.sueldoBasico,1878.33);
assert.equal(l.totalRemuneracion,3220);
assert.equal(l.aporteObligatorioPension,418.60);
assert.equal(l.aporteEssalud,289.80);
assert.equal((l.detalleCalculo as any).mensual.comisiones,620);
assert.equal(l.horasOrdinarias,184);
assert.equal(l.diasLaborados,23);
await planillaService.actualizarPlanillaLineas(empresa,planilla.id,[{id:l.id,revisado:true}],'usuario-mensual');
const editada=await planillaService.actualizarPlanillaLineas(empresa,planilla.id,[{id:l.id,retencionQuinta:1}],'usuario-mensual');
assert.equal(editada.lineas[0].totalRemuneracion,3220,'Un ajuste parcial conserva todos los ingresos desglosados');
assert.equal(editada.lineas[0].detalleCalculo?.revisado,false);
const hePayload=actualizarPlanillaLineasSchema.parse({lineas:[{id:l.id,montoHorasExtras25:10,montoHorasExtras35:20}]});
assert.equal((hePayload.lineas[0] as any).montoHorasExtras35,20,'El contrato de edición conserva ambos sobretiempos');
const heEditada=await planillaService.actualizarPlanillaLineas(empresa,planilla.id,hePayload.lineas,'usuario-mensual');
assert.equal(heEditada.lineas[0].montoHorasExtras25,10);
assert.equal(heEditada.lineas[0].montoHorasExtras35,20);
assert.equal(heEditada.lineas[0].horasExtras,30);
assert.equal(heEditada.lineas[0].totalRemuneracion,3250);
await assert.rejects(planillaService.actualizarPlanillaLineas(empresa,planilla.id,[{id:l.id,horasExtras:99,montoHorasExtras25:10,montoHorasExtras35:20}],'usuario-mensual'),/DESGLOSE_HE_INCONSISTENTE/);
await assert.rejects(planillaService.calcularPlanilla(empresa,'per','2026-12','usuario-mensual',[{...novedades,diasVacaciones:32}]),/NOVEDAD_MENSUAL_INVALIDA/);
const subsidios=await planillaService.calcularPlanilla(empresa,'per','2026-11','usuario-mensual',[{trabajadorId:trabajador.id,diasSubsidioEnfermedad:5,subsidioEnfermedad:500}]);
assert.equal(subsidios.lineas[0].sueldoBasico,2041.67);
assert.equal(subsidios.lineas[0].totalRemuneracion,2541.67);
assert.equal(subsidios.lineas[0].aporteObligatorioPension,265.42,'El subsidio no aumenta la base previsional');
const sinJornada=await planillaService.calcularPlanilla(empresa,'per','2026-10','usuario-mensual',[{trabajadorId:trabajador.id,diasLaborados:0}]);
assert.equal(sinJornada.lineas[0].horasOrdinarias,0,'Una jornada cero explícita no se transforma en 240 horas');
const {parametroRepository}=await import('../repositories/parametroRepository');
const rmv=(await parametroRepository.obtenerParametroPorCodigo('RMV','2026-12-01'))!.valorNumerico;
const otraEmpresa='empresa-mensual-minimo';
const minimo=await planillaService.crearTrabajador(otraEmpresa,{tipoDocumento:'01',numeroDocumento:'81234568',nombres:'PRUEBA',apellidos:'MINIMO',fechaIngreso:'2026-01-01',cargo:'ASISTENTE',regimenLaboral:'GENERAL',sueldoBase:rmv,sistemaPensiones:'ONP',tieneAsignacionFamiliar:false,centroCosto:'ADMINISTRACION',activo:true},'usuario-mensual');
const parcial=await planillaService.calcularPlanilla(otraEmpresa,'per','2026-12','usuario-mensual',[{trabajadorId:minimo.id,diasSubsidioEnfermedad:5,subsidioEnfermedad:500}]);
assert.equal(parcial.lineas[0].aporteEssalud,Math.round(rmv*25/30*0.09*100)/100,'El mínimo EsSalud mantiene la base salarial de treinta días y excluye los días subsidiados');
console.log('Planilla mensual: contrato HTTP, conceptos, bases, revisión y actualización parcial comprobados.');
