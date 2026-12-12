import assert from 'node:assert/strict';
process.env.NODE_ENV='test';process.env.DATABASE_URL='';
const {planillaService}=await import('./planillaService');
const empresa='empresa-regresion-revision';
const t=await planillaService.crearTrabajador(empresa,{tipoDocumento:'01',numeroDocumento:'81234579',nombres:'PRUEBA',apellidos:'REGRESION',fechaIngreso:'2026-11-01',cargo:'ASISTENTE',regimenLaboral:'GENERAL',sueldoBase:6000,sistemaPensiones:'ONP',centroCosto:'ADMINISTRACION',activo:true,tieneAsignacionFamiliar:false},'actor');
let fallos=0;
async function caso(nombre:string,fn:()=>Promise<void>){try{await fn();console.log('OK '+nombre);}catch(e){fallos++;console.error(nombre,e);}}
await caso('Subsidio no aumenta quinta del mes siguiente',async()=>{
 const nov=await planillaService.calcularPlanilla(empresa,'per','2026-11','actor',[{trabajadorId:t.id,diasSubsidioEnfermedad:5,subsidioEnfermedad:1500}]);
 const dic=await planillaService.calcularPlanilla(empresa,'per','2026-12','actor');
 assert.equal(dic.lineas[0].proyeccionQuinta?.remuneracionesAnteriores,nov.lineas[0].totalRemuneracion-1500);
});
await caso('Cálculo rechaza neto negativo sin reemplazar guardada',async()=>{
 const antes=JSON.stringify(await planillaService.obtenerPlanillaPorMes(empresa,'2026-12'));
 await assert.rejects(planillaService.calcularPlanilla(empresa,'per','2026-12','actor',[{trabajadorId:t.id,adelantosPrestamos:100000}]),/NETO_NEGATIVO/);
 assert.equal(JSON.stringify(await planillaService.obtenerPlanillaPorMes(empresa,'2026-12')),antes);
});
await caso('Monto HE contradictorio no genera archivos falsos',async()=>{
 await assert.rejects(planillaService.calcularPlanilla(empresa,'per','2026-12','actor',[{trabajadorId:t.id,horasExtras25:1,horasExtrasMonto:1}]),/DESGLOSE_HE_INCONSISTENTE/);
});
await caso('Revisión y guardado rechazan versión anterior',async()=>{
 const p=(await planillaService.obtenerPlanillaPorMes(empresa,'2026-12'))!;
 const editada=await planillaService.actualizarPlanillaLineas(empresa,p.id,[{id:p.lineas[0].id,retencionQuinta:2}],'actor');
 await assert.rejects((planillaService.actualizarPlanillaLineas as any)(empresa,p.id,[{id:p.lineas[0].id,revisado:true}],'actor',p.version),/PLANILLA_ACTUALIZADA/);
 await assert.rejects((planillaService.actualizarPlanillaLineas as any)(empresa,p.id,[{id:p.lineas[0].id,retencionQuinta:3}],'actor',p.version),/PLANILLA_ACTUALIZADA/);
 assert.equal((await planillaService.obtenerPlanillaPorMes(empresa,'2026-12'))!.version,editada.version);
});
await caso('Ajustar quinta conserva jornada y horas intactas',async()=>{
 const p=await planillaService.calcularPlanilla(empresa,'per','2026-12','actor',[{trabajadorId:t.id,diasFaltas:1,minutosTardanza:30,horasOrdinarias:155.5}]);
 const l=p.lineas[0];
 const actualizada=await planillaService.actualizarPlanillaLineas(empresa,p.id,[{id:l.id,retencionQuinta:1,diasLaborados:l.diasLaborados,descuentoFaltasTardanzas:l.descuentoFaltasTardanzas}],'actor');
 assert.equal(actualizada.lineas[0].horasOrdinarias,155.5);
 assert.equal(actualizada.lineas[0].detalleCalculo?.mensual?.descuentoJornadaDesglosado,1);
});
await caso('Días editables rechazan fracciones y solapamiento sin sustituir la planilla',async()=>{
 const p=(await planillaService.obtenerPlanillaPorMes(empresa,'2026-12'))!;
 const antes=JSON.stringify(p);
 for(const dias of [1.5,1.999,29.999,30]) await assert.rejects(planillaService.actualizarPlanillaLineas(empresa,p.id,[{id:p.lineas[0].id,diasLaborados:dias}],'actor'),/JORNADA_MENSUAL_INCONSISTENTE/);
 assert.equal(JSON.stringify(await planillaService.obtenerPlanillaPorMes(empresa,'2026-12')),antes);
 const editada=await planillaService.actualizarPlanillaLineas(empresa,p.id,[{id:p.lineas[0].id,diasLaborados:28,sueldoBasico:5800}],'actor');
 assert.equal(editada.lineas[0].horasOrdinarias,224);
 assert.equal(editada.lineas[0].detalleCalculo?.mensual?.diasOrdinarios,28);
 assert.equal(editada.lineas[0].sueldoBasico,5800);
 assert.equal(editada.lineas[0].aporteObligatorioPension,p.lineas[0].aporteObligatorioPension,'El ajuste final no cambia tributos sin recalcular');
});
await caso('Contabilizar y reabrir exigen la versión revisada',async()=>{
 const p=(await planillaService.obtenerPlanillaPorMes(empresa,'2026-12'))!;
 await assert.rejects(planillaService.contabilizarPlanilla(empresa,p.id,'actor',{versionEsperada:p.version-1} as any),/PLANILLA_ACTUALIZADA/);
 await assert.rejects((planillaService.anularPlanilla as any)(empresa,p.id,'Reapertura de prueba','actor',p.version-1),/PLANILLA_ACTUALIZADA/);
});
if(fallos) throw new Error(`${fallos} regresiones de planilla pendientes`);
console.log('Regresiones financieras y versiones de planilla comprobadas.');
