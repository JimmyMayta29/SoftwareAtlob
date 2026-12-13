import type {PoolClient} from 'pg';
import {tesoreriaService} from './tesoreriaService';
import {asientoService} from './asientoService';

export async function contabilizarAperturaCaja(c:PoolClient,empresa:string,caja:any,fecha:string,actor:string) {
 const movimiento=await tesoreriaService.registrarMovimiento(empresa,{
  periodoId:fecha.slice(0,7),fecha,cuentaFinancieraId:caja.cuenta_financiera_id,tipo:'EGRESO',medioPago:'003',
  moneda:'PEN',tipoCambio:1,importe:Number(caja.monto_fondo),subdiario:'05',cuentaContrapartidaCodigo:'1021',
  glosa:`Apertura de caja chica ${caja.nombre}`
 },actor,c);
 await c.query('UPDATE cajas_chicas SET movimiento_apertura_id=$1 WHERE empresa_id=$2 AND id=$3',[movimiento.id,empresa,caja.id]);
 return movimiento;
}

export async function contabilizarGastoCaja(c:PoolClient,empresa:string,r:any,actor:string,cuenta?:string,centroCostoId?:string) {
 if(!cuenta)throw new Error('CUENTA_GASTO_REQUERIDA: Seleccione la cuenta que corresponde a la rendición.');
 const pc=(await c.query('SELECT codigo FROM plan_cuentas WHERE empresa_id=$1 AND codigo=$2 AND permite_movimiento AND is_active',[empresa,cuenta])).rows[0];
 if(!pc||!/^6/.test(pc.codigo))throw new Error('CUENTA_GASTO_INVALIDA');
 if(centroCostoId&&!(await c.query('SELECT id FROM centros_costo WHERE empresa_id=$1 AND id=$2',[empresa,centroCostoId])).rowCount)throw new Error('CENTRO_COSTO_INVALIDO');
 const monto=Number(r.total_rendido);
 const asiento=await asientoService.crearAsiento(empresa,{
  periodoId:String(r.fecha).slice(0,7),fecha:r.fecha,subdiario:'05',moneda:'PEN',tipoCambio:1,origen:'AJUSTE',origenId:r.id,
  glosa:`Rendición de caja chica: ${r.glosa}`,detalles:[
   {linea:1,cuentaId:cuenta,debe:monto,haber:0,centroCostoId},
   {linea:2,cuentaId:'1021',debe:0,haber:monto},
   {linea:3,cuentaId:'941',debe:monto,haber:0,centroCostoId},
   {linea:4,cuentaId:'791',debe:0,haber:monto}
  ]
 },actor,c);
 await c.query('UPDATE rendiciones_caja_chica SET asiento_gasto_id=$1 WHERE empresa_id=$2 AND id=$3',[asiento.id,empresa,r.id]);
 return asiento;
}
