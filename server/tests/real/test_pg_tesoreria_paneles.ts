import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db } from '../../config/database';
import { cajaChicaService, CAJAS_CHICAS_MEMORIA } from '../../services/cajaChicaService';
import { tesoreriaService } from '../../services/tesoreriaService';
import { saldosService } from '../../services/saldosService';
import { auditoriaRepository } from '../../repositories/auditoriaRepository';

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

  const caja = await cajaChicaService.abrirFondo(empresaId,{nombre:'FONDO PRUEBA',montoFondo:300,cuentaFinancieraId:cuentaId},userId);
  const resultados = await Promise.allSettled([1,2].map(n=>cajaChicaService.registrarRendicion(empresaId,caja.id,
    {fecha:'2026-03-22',totalRendido:200,glosa:`Rendición ${n}`},userId)));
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
    await assert.rejects(cajaChicaService.registrarRendicion(empresaId,caja.id,{fecha:'2026-03-22',totalRendido:50,glosa:'Fallida'},userId),/FALLO_RENDICION_PRUEBA/);
    assert.equal((await cajaChicaService.obtenerCajaPorId(empresaId,caja.id))!.saldoActual,100);
    assert.equal((await cajaChicaService.listarRendiciones(empresaId,caja.id)).length,1);
  } finally { auditoriaRepository.registrar=originalAudit; }

  await assert.rejects(db.withTenantAndEmpresa(userId,empresaId,async client=>{
    await cajaChicaService.reponerFondo(empresaId,rendicion.value.id,periodoId,userId,'2026-03-23',client);
    const r=(await client.query('SELECT estado,asiento_reposicion_id,movimiento_reposicion_id FROM rendiciones_caja_chica WHERE id=$1',[rendicion.value.id])).rows[0];
    assert.equal(r.estado,'REPUERTA'); assert.ok(r.asiento_reposicion_id); assert.ok(r.movimiento_reposicion_id);
    const saldos=(await client.query('SELECT saldo_actual FROM cuentas_financieras WHERE id=$1',[cuentaId])).rows[0];
    assert.equal(Number(saldos.saldo_actual),800);
    assert.equal(Number((await client.query('SELECT saldo_actual FROM cajas_chicas WHERE id=$1',[caja.id])).rows[0].saldo_actual),300);
    await assert.rejects(cajaChicaService.reponerFondo(empresaId,rendicion.value.id,periodoId,userId,'2026-03-23',client),/RENDICION_NO_DISPONIBLE/);
    throw new Error('ROLLBACK_REPOSICION_PRUEBA');
  }),/ROLLBACK_REPOSICION_PRUEBA/);
  assert.equal((await cajaChicaService.obtenerRendicionPorId(empresaId,rendicion.value.id))!.estado,'PENDIENTE');
  assert.equal((await cajaChicaService.obtenerCajaPorId(empresaId,caja.id))!.saldoActual,100);
  assert.equal(Number((await db.query('SELECT saldo_actual FROM cuentas_financieras WHERE id=$1 AND empresa_id=$2',[cuentaId,empresaId])).rows[0].saldo_actual),1000);
  await db.query('DELETE FROM rendiciones_caja_chica WHERE empresa_id=$1 AND caja_chica_id=$2',[empresaId,caja.id]);
  await db.query('DELETE FROM cajas_chicas WHERE empresa_id=$1 AND id=$2',[empresaId,caja.id]);
  CAJAS_CHICAS_MEMORIA.push(caja);
  try { assert.equal((await cajaChicaService.listarCajas(empresaId)).some(c=>c.id===caja.id),false,'No aparece un fondo de memoria después de borrarlo en PostgreSQL'); }
  finally { CAJAS_CHICAS_MEMORIA.pop(); }
  console.log('✅ Paneles de Tesorería: proyección por moneda, cartera completa, fondo concurrente, reposición y rollback verificados.');
}
