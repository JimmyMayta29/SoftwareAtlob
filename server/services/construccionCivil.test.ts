import assert from 'node:assert/strict';
import { calcularConstruccionCivil } from './construccionCivil';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
const { planillaService, PLANILLAS_MEMORIA } = await import('./planillaService');
const { calcularPlanillaSchema, trabajadorSchema } = await import('../controllers/tesoreriaPlanillaController');

const datos = { categoria: 'OPERARIO' as const, sctrSaludPct: 1.53, sctrPensionPct: 0.75 };
const semana = calcularConstruccionCivil('2026-01', 89.30, datos, { diasLaborados: 6, diasDescanso: 1 });
assert.equal(semana.basico, 535.80);
assert.equal(semana.dominical, 89.30);
assert.equal(semana.buc, 171.46);
assert.equal(semana.movilidad, 51.60);
assert.equal(semana.conafovicer, 12.50);
assert.equal(semana.fondoCapacitacion, 2.41);
assert.equal(semana.cts, 0, 'Los beneficios no se pagan sin elección expresa');
const beneficios = calcularConstruccionCivil('2026-01', 89.30, datos, { diasLaborados: 6, diasDescanso: 1, pagarBeneficiosCc: true });
assert.equal(beneficios.cts, 64.30);
assert.equal(beneficios.utilidades, 16.07);
assert.equal(beneficios.cts + beneficios.utilidades, 80.37);
assert.equal(beneficios.vacaciones, 53.58);
assert.equal(beneficios.gratificacion, 119.07);
assert.equal(beneficios.bonificacionExtra, 10.72);
const escolaridad = calcularConstruccionCivil('2026-01', 89.30, { ...datos, hijosEscolaridad: 1 }, { diasLaborados: 6, diasDescanso: 1 });
assert.equal(escolaridad.baseAportes, semana.baseAportes, 'La escolaridad acreditada se separa de la base previsional');
assert.ok(escolaridad.escolaridad > 0);
assert.throws(() => calcularConstruccionCivil('2027-01', 89.30, datos, { diasLaborados: 6 }), /CONVENIO_CC/);
assert.throws(() => calcularConstruccionCivil('2026-01', 80, datos, { diasLaborados: 6 }), /JORNAL_CC/);
assert.throws(() => calcularConstruccionCivil('2026-01', 89.30, datos, { diasLaborados: 30, diasDescanso: 5 }), /EXCEDE/);
assert.throws(() => calcularConstruccionCivil('2026-01', 89.30, { ...datos, sctrSaludPct: -1 }, { diasLaborados: 6 }), /SCTR/);
assert.equal(calcularPlanillaSchema.safeParse({ periodoId: 'per', mes: '2026-13' }).success, false);
assert.equal(calcularPlanillaSchema.safeParse({ periodoId: 'per', mes: '2026-01', novedades: [{ trabajadorId: 't', horasExtras25: -1 }] }).success, false);
assert.equal(trabajadorSchema.partial().safeParse({ construccion: { categoria: 'OTRA' } }).success, false);

const empresa = 'empresa-prueba-construccion';
const trabajador = await planillaService.crearTrabajador(empresa, {
  tipoDocumento: '01', numeroDocumento: '87654321', nombres: 'PRUEBA', apellidos: 'CONSTRUCCION',
  fechaIngreso: '2026-01-01', cargo: 'OPERARIO', regimenLaboral: 'CONSTRUCCION',
  sueldoBase: 89.30, construccion: datos, sistemaPensiones: 'ONP', tieneAsignacionFamiliar: false,
  centroCosto: 'OPERACIONES', activo: true,
}, 'usuario-prueba');
await assert.rejects(planillaService.calcularPlanilla(empresa, 'per', '2026-01', 'usuario-prueba'), /JORNADA_CC_REQUERIDA/);
const planilla = await planillaService.calcularPlanilla(empresa, 'per', '2026-01', 'usuario-prueba', [{ trabajadorId: trabajador.id, diasLaborados: 6, diasDescanso: 1, horasExtras25: 1.5 }]);
const linea = planilla.lineas[0];
assert.equal(linea.montoHorasExtras25, 26.79);
assert.equal(linea.detalleCalculo?.revisado, false);
assert.equal(Object.hasOwn(linea.detalleCalculo!.novedades!, 'trabajadorId'), false, 'El JSON de novedades no duplica claves foráneas que deban remapearse al restaurar');
assert.equal(linea.sueldoBasico, semana.basico);
assert.equal(linea.totalRemuneracion, 874.95);
assert.equal(linea.aporteObligatorioPension, 107.04);
assert.equal(linea.otrosDescuentos, semana.conafovicer);
assert.equal(linea.netoPagar, 755.41);
const propuesta = await planillaService.generarPropuestaAsientoPlanilla(empresa, planilla.id);
assert.equal(Math.round(propuesta.lineas.reduce((n: number, l: any) => n + l.debe - l.haber, 0) * 100), 0, 'El asiento incluye y cuadra las obligaciones de construcción');
assert.ok(propuesta.lineas.some((l: any) => l.glosa.includes('CONAFOVICER') && l.codigoCuenta === '4699'));
const revisada = await planillaService.actualizarPlanillaLineas(empresa, planilla.id, [{ id: linea.id, revisado: true }], 'usuario-prueba');
assert.equal(revisada.lineas[0].detalleCalculo?.revisado, true);
await assert.rejects(planillaService.actualizarPlanillaLineas(empresa, planilla.id, [{ id: linea.id, sueldoBasico: 1 }], 'usuario-prueba'), /AJUSTE_CC_JORNADA/);
assert.equal(PLANILLAS_MEMORIA.find(p => p.id === planilla.id)!.lineas[0].sueldoBasico, semana.basico, 'Un ajuste rechazado conserva la planilla');
const exportacion = await planillaService.exportarPlame(empresa, planilla.id);
assert.ok(exportacion.archivos.rem.includes('|0311|171.46|171.46|'));
assert.ok(exportacion.archivos.rem.includes('|0602|12.50|12.50|'));
assert.ok(exportacion.archivos.jor.includes('|48|0|1|30|'), '1.5 horas se exportan como 1 hora y 30 minutos');
assert.equal(exportacion.archivos.jor.contenido.trim().split('\r\n').length, 1, 'Una sola fila de jornada por trabajador');
assert.equal(exportacion.archivos.snl.contenido, '', 'No se declaran conceptos remunerativos como suspensiones');
const conFaltas = await planillaService.calcularPlanilla(empresa, 'per-feb', '2026-02', 'usuario-prueba', [{ trabajadorId: trabajador.id, diasLaborados: 6, diasDescanso: 1, diasFaltas: 2 }]);
await planillaService.actualizarPlanillaLineas(empresa,conFaltas.id,conFaltas.lineas.map(l=>({id:l.id,revisado:true})),'usuario-prueba');
const conSuspension = await planillaService.exportarPlame(empresa, conFaltas.id);
assert.equal(conSuspension.archivos.snl.contenido, '01|87654321|07|2|\r\n', 'Solo se declaran la suspensión real y sus días');
const conBeneficios = await planillaService.calcularPlanilla(empresa, 'per', '2026-01', 'usuario-prueba', [{ trabajadorId: trabajador.id, diasLaborados: 6, diasDescanso: 1, horasExtras25: 8, pagarBeneficiosCc: true }]);
assert.equal(conBeneficios.lineas[0].proyeccionQuinta?.remuneracionProyectadaRestante, linea.proyeccionQuinta?.remuneracionProyectadaRestante, 'Las horas extras y vacaciones truncas del mes no se proyectan como remuneración ordinaria futura');
await planillaService.actualizarTrabajador(empresa, trabajador.id, { sistemaPensiones: 'AFP', afpAdministradora: 'INTEGRA' }, 'usuario-prueba');
const conAfp = await planillaService.calcularPlanilla(empresa, 'per-mar', '2026-03', 'usuario-prueba', [{ trabajadorId: trabajador.id, diasLaborados: 6, diasDescanso: 1 }]);
assert.equal(conAfp.lineas[0].detalleCalculo?.construccion?.afpComplementarioTrabajador, 7.97);
assert.equal(conAfp.lineas[0].detalleCalculo?.construccion?.afpComplementarioEmpleador, 7.97);
assert.equal(conAfp.lineas[0].otrosDescuentos, 20.47);
assert.equal((await planillaService.generarPropuestaAsientoPlanilla(empresa, conAfp.id)).cuadrado, true);
assert.equal(trabajadorSchema.partial().safeParse({ numeroDocumento: '***12345' }).success, false);
assert.equal(trabajadorSchema.partial().safeParse({ cuentaBancoSueldo: '*** PROTEGIDO ***' }).success, false);
console.log('Construcción civil, revisión, validación y exportación: comprobaciones aprobadas.');
