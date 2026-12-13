import {randomUUID} from 'node:crypto';
import {db} from '../config/database';
import {Money} from '../utils/decimal';
import {asientoService} from './asientoService';
import {auditoriaRepository} from '../repositories/auditoriaRepository';
import type {NotaInput} from './notaCreditoDebitoService';

export async function aplicarNotaPersistente(empresa:string,originalId:string,d:NotaInput,actor:string) {
 const total=Money.round(d.total),base=Money.round(d.baseGravada),igv=Money.round(d.igv);
 if(![d.total,d.baseGravada,d.igv].every(Number.isFinite)||total.lte(0)||base.lt(0)||igv.lt(0)||!Money.isEqual(Money.add(base,igv),total))throw new Error('IMPORTES_NOTA_INVALIDOS');
 if(!['07','08'].includes(d.tipoNota)||!d.serie?.trim()||!d.numero?.trim()||!d.motivoDescripcion?.trim())throw new Error('DATOS_NOTA_INCOMPLETOS');
 const venta=d.esVenta,tabla=venta?'comprobantes_venta':'comprobantes_compra',cartera=venta?'cuentas_por_cobrar':'cuentas_por_pagar',anexo=venta?'cliente_id':'proveedor_id';
 return db.withTenantAndEmpresa(actor,empresa,async c=>{
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`nota:${empresa}:${tabla}:${d.serie}:${d.numero}`]);
  const o=(await c.query(`SELECT * FROM ${tabla} WHERE empresa_id=$1 AND id::text=$2 FOR UPDATE`,[empresa,originalId])).rows[0];
  if(!o||o.estado!=='REGISTRADO'||['07','08'].includes(o.tipo_comprobante))throw new Error('DOCUMENTO_ORIGINAL_NO_DISPONIBLE');
  const p=(await c.query('SELECT id,estado FROM periodos WHERE empresa_id=$1 AND codigo_periodo=$2 FOR SHARE',[empresa,d.fechaContable.slice(0,7)])).rows[0];
  if(!p||p.estado!=='ABIERTO')throw new Error('PERIODO_NO_DISPONIBLE');
  if(d.moneda&&d.moneda!==o.moneda)throw new Error('MONEDA_DOCUMENTO_INCOMPATIBLE');
  if((await c.query(`SELECT id FROM ${tabla} WHERE empresa_id=$1 AND tipo_comprobante=$2 AND serie=$3 AND numero=$4 AND ${anexo}=$5`,[empresa,d.tipoNota,d.serie,d.numero,o[anexo]])).rowCount)throw new Error('NOTA_DUPLICADA');
  const cp=(await c.query(`SELECT * FROM ${cartera} WHERE empresa_id=$1 AND comprobante_id=$2 FOR UPDATE`,[empresa,o.id])).rows[0];
  if(!cp)throw new Error('DOCUMENTO_SIN_CARTERA: Revise la devolución o el saldo a favor del documento al contado.');
  if(d.tipoNota==='07'&&(total.gt(o.total)||total.gt(cp.saldo)))throw new Error('NOTA_CREDITO_EXCEDE_SALDO');
  const original=(await c.query(`SELECT pc.codigo,ad.debe::text,ad.haber::text FROM asiento_detalle ad JOIN plan_cuentas pc ON pc.id=ad.cuenta_id AND pc.empresa_id=ad.empresa_id WHERE ad.empresa_id=$1 AND ad.asiento_id=$2 ORDER BY ad.linea`,[empresa,o.asiento_id])).rows;
  let cuentaBase=original.find(r=>venta?/^70/.test(r.codigo)&&Number(r.haber)>0:/^[623]/.test(r.codigo)&&Number(r.debe)>0)?.codigo;
  if(!cuentaBase)throw new Error('CUENTA_ORIGINAL_NO_IDENTIFICADA');
  const existencias=/^60/.test(cuentaBase);
  if(!venta&&existencias&&d.tipoNota==='07'&&['04','05'].includes(d.motivoCodigo))cuentaBase='7311';
  if(!venta&&d.tipoNota==='08'&&d.motivoCodigo==='03')cuentaBase='67311';
  const credito=d.tipoNota==='07',tc=Number(o.tipo_cambio),soles=(v:any)=>Money.toNumber(Money.round(Money.create(v).times(o.moneda==='USD'?tc:1)));
  const b=soles(base),i=soles(igv),t=Money.toNumber(Money.add(b,i));
  const debitoBase=venta?credito:!credito;
  const detalles:any[]=[{linea:1,cuentaId:cuentaBase,debe:debitoBase?b:0,haber:debitoBase?0:b},
   {linea:2,cuentaId:'40111',debe:debitoBase?i:0,haber:debitoBase?0:i},
   {linea:3,cuentaId:venta?'1212':'4212',anexoId:o[anexo],debe:debitoBase?0:t,haber:debitoBase?t:0}];
  const tieneCredito=venta||!['3','4'].includes(o.tipo_adquisicion),importeCosto=tieneCredito?b:t;
  if(!tieneCredito){detalles[0].debe=debitoBase?t:0;detalles[0].haber=debitoBase?0:t;detalles.splice(1,1);}
  if(!venta&&!/^67/.test(cuentaBase)){
   const destinos=original.filter(r=>/^9/.test(r.codigo)&&Number(r.debe)>0),suma=destinos.reduce((s,r)=>s+Number(r.debe),0);let repartido=0;
   for(let k=0;k<destinos.length;k++){const valor=k===destinos.length-1?Money.toNumber(Money.sub(importeCosto,repartido)):Money.toNumber(Money.round(Money.create(importeCosto).times(Number(destinos[k].debe)).div(suma)));repartido=Money.toNumber(Money.add(repartido,valor));detalles.push({linea:detalles.length+1,cuentaId:destinos[k].codigo,debe:credito?0:valor,haber:credito?valor:0});}
   if(destinos.length)detalles.push({linea:detalles.length+1,cuentaId:'791',debe:credito?importeCosto:0,haber:credito?0:importeCosto});
  }
  if(o.moneda==='USD')for(const l of detalles){l.debeMe=Money.toNumber(Money.round(Money.create(l.debe).div(tc)));l.haberMe=Money.toNumber(Money.round(Money.create(l.haber).div(tc)));}
  const id=randomUUID(),glosa=`Nota de ${credito?'crédito':'débito'} ${d.serie}-${d.numero}: ${d.motivoDescripcion}`;
  const asiento=await asientoService.crearAsiento(empresa,{periodoId:p.id,subdiario:venta?'02':'01',fecha:d.fechaContable,glosa,origen:venta?'VENTA':'COMPRA',origenId:id,moneda:o.moneda,tipoCambio:tc,detalles:detalles.map(l=>({...l,docTipo:d.tipoNota,docSerie:d.serie,docNumero:d.numero,fechaVencimiento:d.fechaContable}))},actor,c);
  await c.query(`INSERT INTO ${tabla}(id,empresa_id,periodo_id,fecha_emision,fecha_contable,tipo_comprobante,serie,numero,${anexo},moneda,tipo_cambio,base_gravada,igv,total,documento_modificado_id,motivo_nc_nd,estado,asiento_id,created_by,forma_pago${venta?'':',tipo_adquisicion'})
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'REGISTRADO',$17,$18,'CREDITO'${venta?'':',$19'})`,[id,empresa,p.id,d.fechaEmision,d.fechaContable,d.tipoNota,d.serie,d.numero,o[anexo],o.moneda,tc,base.toNumber(),igv.toNumber(),total.toNumber(),o.id,`${d.motivoCodigo}: ${d.motivoDescripcion}`.slice(0,150),asiento.id,actor,...(venta?[]:[o.tipo_adquisicion])]);
  const saldo=credito?Money.sub(cp.saldo,total):Money.add(cp.saldo,total);
  await c.query(`UPDATE ${cartera} SET saldo=$1,estado=$2,updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$3 AND id=$4`,[saldo.toNumber(),saldo.isZero()?'CANCELADO':saldo.eq(cp.importe_original)?'PENDIENTE':'PARCIAL',empresa,cp.id]);
  await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla,registroId:id,accion:'APLICAR_NOTA',valoresNuevos:{documentoOriginalId:o.id,tipoNota:d.tipoNota,total:total.toNumber(),asientoId:asiento.id,saldo:saldo.toNumber()}},c);
  return {success:true,notaId:id,documentoOriginalId:o.id,nuevoSaldo:saldo.toNumber(),asientoId:asiento.id,asientoNumero:asiento.numero};
 },{reutilizarConsultas:true});
}

export async function anularNotaPersistente(empresa:string,id:string,motivo:string,actor:string) {
 if(!motivo||motivo.trim().length<5)throw new Error('MOTIVO_REQUERIDO');
 return db.withTenantAndEmpresa(actor,empresa,async c=>{
  for(const [tabla,cartera] of [['comprobantes_venta','cuentas_por_cobrar'],['comprobantes_compra','cuentas_por_pagar']]){
   const n=(await c.query(`SELECT * FROM ${tabla} WHERE empresa_id=$1 AND id::text=$2 AND tipo_comprobante IN ('07','08') FOR UPDATE`,[empresa,id])).rows[0];if(!n)continue;
   if(n.estado!=='REGISTRADO')throw new Error('NOTA_NO_DISPONIBLE');
   const cp=(await c.query(`SELECT * FROM ${cartera} WHERE empresa_id=$1 AND comprobante_id=$2 FOR UPDATE`,[empresa,n.documento_modificado_id])).rows[0];if(!cp)throw new Error('CARTERA_NO_ENCONTRADA');
   const saldo=n.tipo_comprobante==='07'?Money.add(cp.saldo,n.total):Money.sub(cp.saldo,n.total);if(saldo.lt(0))throw new Error('NOTA_CON_APLICACIONES: Revise los pagos o cobros antes de anular.');
   await asientoService.anular(n.asiento_id,motivo,actor,empresa,c);
   await c.query(`UPDATE ${tabla} SET estado='ANULADO',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$1 AND id=$2`,[empresa,n.id]);
   await c.query(`UPDATE ${cartera} SET saldo=$1,estado=$2,updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$3 AND id=$4`,[saldo.toNumber(),saldo.isZero()?'CANCELADO':saldo.eq(cp.importe_original)?'PENDIENTE':'PARCIAL',empresa,cp.id]);
   await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla,registroId:id,accion:'ANULAR_NOTA',valoresNuevos:{motivo,saldo:saldo.toNumber()}},c);
   return {success:true,notaId:id,documentoOriginalId:n.documento_modificado_id,saldoRestituido:saldo.toNumber()};
  }
  throw new Error('NOTA_NO_ENCONTRADA');
 },{reutilizarConsultas:true});
}
