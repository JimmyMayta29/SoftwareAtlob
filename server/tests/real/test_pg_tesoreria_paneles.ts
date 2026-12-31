import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db } from '../../config/database';
import { cajaChicaService, CAJAS_CHICAS_MEMORIA } from '../../services/cajaChicaService';
import { tesoreriaService } from '../../services/tesoreriaService';
import { saldosService } from '../../services/saldosService';
import { auditoriaRepository } from '../../repositories/auditoriaRepository';
import { librosEEFFService } from '../../services/librosEEFFService';
import { asientoService } from '../../services/asientoService';

export async function probarPanelesTesoreria(empresaId: string, userId: string, periodoId: string, cuentaId: string) {
  const base = await tesoreriaService.obtenerProyeccionCaja(empresaId, 'PEN');
  const baseUsd = await tesoreriaService.obtenerProyeccionCaja(empresaId, 'USD');
  const cuentaUsd = {tipo:'BANCO' as const,banco:'PRUEBA USD',numero:'USD',moneda:'USD' as const,cuentaContableCodigo:'1041',saldoInicial:777,activa:true};
  const extraUsd = (await tesoreriaService.crearCuenta(empresaId,cuentaUsd)).id;
  assert.ok((await db.query('SELECT cuenta_contable_id FROM cuentas_financieras WHERE id=$1 AND empresa_id=$2',[extraUsd,empresaId])).rows[0].cuenta_contable_id,'La cuenta nueva queda vinculada para conciliación');
  const inactiva = (await tesoreriaService.crearCuenta(empresaId,{...cuentaUsd,banco:'PRUEBA INACTIVA',numero:'INACTIVA',moneda:'PEN',saldoInicial:888,activa:false})).id;
  await assert.rejects(tesoreriaService.crearCuenta(empresaId,cuentaUsd),{code:'23505'});
  await assert.rejects(tesoreriaService.crearCuenta(empresaId,{...cuentaUsd,numero:'NO EXISTE',cuentaContableCodigo:'999999'}),/CUENTA_CONTABLE_NO_EXISTE/);
  assert.equal((await tesoreriaService.obtenerProyeccionCaja(empresaId,'PEN')).semanas[0].saldoInicial,base.semanas[0].saldoInicial);
  assert.equal((await tesoreriaService.obtenerProyeccionCaja(empresaId,'USD')).semanas[0].saldoInicial,baseUsd.semanas[0].saldoInicial+777);
  const ajena = await tesoreriaService.obtenerProyeccionCaja(randomUUID(),'PEN');
  assert.equal(ajena.semanas[0].saldoInicial,0);
  assert.equal(ajena.semanas[0].cobros,0);
  await assert.rejects(cajaChicaService.abrirFondo(empresaId,{nombre:'NO PERMITIDO',montoFondo:100,cuentaFinancieraId:extraUsd},userId),/CUENTA_ORIGEN_INVALIDA/);
  const pendiente = (await saldosService.listarCxP(empresaId))[0];
  await assert.rejects(tesoreriaService.registrarMovimiento(empresaId,{periodoId,cuentaFinancieraId:extraUsd,
    fecha:'2026-03-22',tipo:'EGRESO',medioPago:'003',moneda:'USD',tipoCambio:3,importe:1,glosa:'Moneda incompatible',
    aplicaciones:[{documentoId:pendiente.id,importeAplicado:1}]},userId),/MONEDA_DOCUMENTO_INCOMPATIBLE/);
  assert.equal((await saldosService.listarCxC(empresaId,{estado:'TODOS'})).some(d=>d.saldo===0),true,'Todos incluye documentos cancelados');
  assert.equal((await saldosService.listarCxC(empresaId)).some(d=>d.saldo===0),false);
  await db.query('DELETE FROM cuentas_financieras WHERE empresa_id=$1 AND id=ANY($2::uuid[])',[empresaId,[extraUsd,inactiva]]);

  const caja = await cajaChicaService.abrirFondo(empresaId,{nombre:'FONDO PRUEBA',montoFondo:300,cuentaFinancieraId:cuentaId,periodoId,fecha:'2026-03-22'},userId);
  const apertura=(await db.query('SELECT movimiento_apertura_id FROM cajas_chicas WHERE empresa_id=$1 AND id=$2',[empresaId,caja.id])).rows[0].movimiento_apertura_id;
  assert.ok(apertura,'La apertura queda financiada y vinculada a Tesorería');
  assert.equal(Number((await db.query('SELECT saldo_actual FROM cuentas_financieras WHERE empresa_id=$1 AND id=$2',[empresaId,cuentaId])).rows[0].saldo_actual),700);
  const resultados = await Promise.allSettled([1,2].map(n=>cajaChicaService.registrarRendicion(empresaId,caja.id,
    {fecha:'2026-03-22',totalRendido:200,glosa:`Rendición ${n}`,cuentaGastoCodigo:'6321'},userId)));
  assert.equal(resultados.filter(r=>r.status==='fulfilled').length,1,'Dos usuarios no pueden consumir dos veces el fondo');
  const rendicion = resultados.find(r=>r.status==='fulfilled');
  assert.ok(rendicion && rendicion.status==='fulfilled');
  assert.equal((await cajaChicaService.obtenerCajaPorId(empresaId,caja.id))!.saldoActual,100);
  const originalAudit = auditoriaRepository.registrar;
  try {
    auditoriaRepository.registrar = async (registro,client) => {
      if(registro.tabla==='rendiciones_caja_chica')throw new Error('FALLO_RENDICION_PRUEBA');
      return originalAudit.call(auditoriaRepository,registro,client);
    };
    await assert.rejects(cajaChicaService.registrarRendicion(empresaId,caja.id,{fecha:'2026-03-22',totalRendido:50,glosa:'Fallida',cuentaGastoCodigo:'6321'},userId),/FALLO_RENDICION_PRUEBA/);
    assert.equal((await cajaChicaService.obtenerCajaPorId(empresaId,caja.id))!.saldoActual,100);
    assert.equal((await cajaChicaService.listarRendiciones(empresaId,caja.id)).length,1);
  } finally { auditoriaRepository.registrar=originalAudit; }

  await assert.rejects(db.withTenantAndEmpresa(userId,empresaId,async client=>{
    await cajaChicaService.reponerFondo(empresaId,rendicion.value.id,periodoId,userId,'2026-03-23',client);
    const r=(await client.query('SELECT estado,asiento_reposicion_id,movimiento_reposicion_id FROM rendiciones_caja_chica WHERE id=$1',[rendicion.value.id])).rows[0];
    assert.equal(r.estado,'REPUERTA'); assert.ok(r.asiento_reposicion_id); assert.ok(r.movimiento_reposicion_id);
    const saldos=(await client.query('SELECT saldo_actual FROM cuentas_financieras WHERE id=$1',[cuentaId])).rows[0];
    assert.equal(Number(saldos.saldo_actual),500);
    assert.equal(Number((await client.query('SELECT saldo_actual FROM cajas_chicas WHERE id=$1',[caja.id])).rows[0].saldo_actual),300);
    await assert.rejects(cajaChicaService.reponerFondo(empresaId,rendicion.value.id,periodoId,userId,'2026-03-23',client),/RENDICION_NO_DISPONIBLE/);
    throw new Error('ROLLBACK_REPOSICION_PRUEBA');
  }),/ROLLBACK_REPOSICION_PRUEBA/);
  assert.equal((await cajaChicaService.obtenerRendicionPorId(empresaId,rendicion.value.id))!.estado,'PENDIENTE');
  assert.equal((await cajaChicaService.obtenerCajaPorId(empresaId,caja.id))!.saldoActual,100);
  assert.equal(Number((await db.query('SELECT saldo_actual FROM cuentas_financieras WHERE id=$1 AND empresa_id=$2',[cuentaId,empresaId])).rows[0].saldo_actual),700);
  const gastoAsiento=(await db.query('SELECT asiento_gasto_id FROM rendiciones_caja_chica WHERE empresa_id=$1 AND id=$2',[empresaId,rendicion.value.id])).rows[0].asiento_gasto_id;
  assert.ok(gastoAsiento,'La rendición tiene asiento persistente');
  await assert.rejects(tesoreriaService.anularMovimiento(empresaId,apertura,'Intento fuera de caja chica',userId),/REPOSICION_CAJA_CHICA/);
  await db.query('DELETE FROM rendiciones_caja_chica WHERE empresa_id=$1 AND caja_chica_id=$2',[empresaId,caja.id]);
  await db.query('DELETE FROM cajas_chicas WHERE empresa_id=$1 AND id=$2',[empresaId,caja.id]);
  await asientoService.anular(gastoAsiento,'Reversión de gasto de la prueba',userId,empresaId);
  await tesoreriaService.anularMovimiento(empresaId,apertura,'Reversión de apertura de la prueba',userId);
  assert.equal(Number((await db.query('SELECT saldo_actual FROM cuentas_financieras WHERE id=$1 AND empresa_id=$2',[cuentaId,empresaId])).rows[0].saldo_actual),1000);
  CAJAS_CHICAS_MEMORIA.push(caja);
  try { assert.equal((await cajaChicaService.listarCajas(empresaId)).some(c=>c.id===caja.id),false,'No aparece un fondo de memoria después de borrarlo en PostgreSQL'); }
  finally { CAJAS_CHICAS_MEMORIA.pop(); }
  console.log('✅ Paneles de Tesorería: proyección por moneda, cartera completa, fondo concurrente, reposición y rollback verificados.');
}

export async function probarAnulacionCartera(
  empresaId: string, usuarioId: string, cuentaId: string,
  pago: { id: string; movimiento: string }, cobro: { id: string; movimientos: string[] }
) {
  const motivo = 'Anulación de prueba';
  const anular = (id: string) => tesoreriaService.anularMovimiento(empresaId, id, motivo, usuarioId);
  const saldoBanco = async () => (await tesoreriaService.obtenerCuentaPorId(empresaId, cuentaId))!.saldoActual;
  const saldoCobro = async () => (await saldosService.listarCxC(empresaId, { estado: 'TODOS' })).find(d => d.id === cobro.id)!;
  assert.equal(await saldoBanco(), 11800);
  await anular(pago.movimiento);
  const pagoRestaurado = (await saldosService.listarCxP(empresaId)).find(d => d.id === pago.id);
  assert.equal(pagoRestaurado?.saldo, 11800, 'Anular el pago devuelve el saldo a la cartera');
  assert.equal(pagoRestaurado?.estado, 'PENDIENTE');
  assert.equal(await saldoBanco(), 23600);

  const [cobroAnterior, cobroParcial] = cobro.movimientos;
  const registrarAuditoria = auditoriaRepository.registrar;
  try {
    auditoriaRepository.registrar = async (registro, client) => {
      if (registro.accion === 'ANULAR_MOVIMIENTO_TESORERIA') {
        assert.ok(client, 'La auditoría de la anulación comparte la transacción');
        throw new Error('FALLO_ANULACION_PRUEBA');
      }
      return registrarAuditoria.call(auditoriaRepository, registro, client);
    };
    await assert.rejects(anular(cobroParcial), /FALLO_ANULACION_PRUEBA/);
  } finally { auditoriaRepository.registrar = registrarAuditoria; }
  assert.equal((await saldoCobro()).saldo, 0);
  assert.equal(await saldoBanco(), 23600);
  const antes = (await db.query(`SELECT m.estado, a.asiento_extorno_id AS extorno
    FROM movimientos_tesoreria m JOIN asientos a ON a.empresa_id=m.empresa_id AND a.id=m.asiento_id
    WHERE m.empresa_id=$1 AND m.id=$2`, [empresaId, cobroParcial])).rows[0];
  assert.deepEqual(antes, { estado: 'REGISTRADO', extorno: null });

  const intentos = await Promise.allSettled([anular(cobroParcial), anular(cobroParcial)]);
  assert.equal(intentos.filter(i => i.status === 'fulfilled').length, 1);
  assert.match(String(intentos.find(i => i.status === 'rejected')?.reason), /MOVIMIENTO_YA_ANULADO/);
  assert.equal((await saldoCobro()).saldo, 100);
  assert.equal((await saldoCobro()).estado, 'PARCIAL');
  assert.equal(await saldoBanco(), 23500);

  // Las aplicaciones anteriores al vínculo directo aún conservan su asiento.
  await db.query(`UPDATE aplicaciones_cobranza SET movimiento_tesoreria_id=NULL
    WHERE empresa_id=$1 AND movimiento_tesoreria_id=$2`, [empresaId, cobroAnterior]);
  const { rows: [anterior] } = await db.query('SELECT asiento_id FROM movimientos_tesoreria WHERE empresa_id=$1 AND id=$2',
    [empresaId, cobroAnterior]);
  const { asientoController } = await import('../../controllers/asientoController');
  let respuestaDiario: any;
  await asientoController.anular({ params: { id: anterior.asiento_id }, empresaId, body: { motivo }, user: { id: usuarioId } } as any,
    { status() { return this; }, json(r: any) { respuestaDiario = r; } } as any);
  assert.equal(respuestaDiario.data?.asientoOriginalId, anterior.asiento_id, 'El Diario usa la misma anulación de cartera');
  assert.equal((await saldoCobro()).saldo, 23600);
  assert.equal((await saldoCobro()).estado, 'PENDIENTE');
  assert.equal(await saldoBanco(), 0);
  const extornos = (await db.query(`SELECT m.estado, a.id AS original, a.asiento_extorno_id AS extorno, ex.estado AS estado_extorno,
      ((SELECT count(*) FROM asiento_detalle WHERE empresa_id=m.empresa_id AND asiento_id=a.id)
       =(SELECT count(*) FROM asiento_detalle WHERE empresa_id=m.empresa_id AND asiento_id=ex.id)
       AND NOT EXISTS (
         (SELECT cuenta_id,anexo_id,centro_costo_id,doc_tipo,doc_serie,doc_numero,debe,haber,debe_me,haber_me
          FROM asiento_detalle WHERE empresa_id=m.empresa_id AND asiento_id=a.id)
         EXCEPT ALL
         (SELECT cuenta_id,anexo_id,centro_costo_id,doc_tipo,doc_serie,doc_numero,haber,debe,haber_me,debe_me
          FROM asiento_detalle WHERE empresa_id=m.empresa_id AND asiento_id=ex.id))) AS lineas_invertidas
    FROM movimientos_tesoreria m JOIN asientos a ON a.empresa_id=m.empresa_id AND a.id=m.asiento_id
    JOIN asientos ex ON ex.empresa_id=a.empresa_id AND ex.id=a.asiento_extorno_id
    WHERE m.empresa_id=$1 AND m.id=ANY($2::uuid[])`, [empresaId, [pago.movimiento, ...cobro.movimientos]])).rows;
  assert.equal(new Set(extornos.map(e => e.extorno)).size, 3);
  assert.ok(extornos.every(e => e.estado === 'ANULADO' && e.estado_extorno === 'CONTABILIZADO' && e.lineas_invertidas),JSON.stringify(extornos));
  const diario = await librosEEFFService.obtenerAsientosContabilizados(empresaId, '2026-03');
  for (const { original, extorno } of extornos) {
    assert.equal(diario.filter(a => a.id === original || a.id === extorno).length, 2,
      'El libro conserva el asiento original junto con su extorno, que netean a cero');
  }
  await assert.rejects(asientoService.anular(extornos[0].extorno, motivo, usuarioId, empresaId), /EXTORNO_TESORERIA/);
  console.log('✅ Anulación de Tesorería: cartera pendiente y parcial, banco, extorno, vínculo anterior, reversión por error y concurrencia.');
}
