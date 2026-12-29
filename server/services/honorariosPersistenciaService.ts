import {laboralSunatService} from './laboralSunatService';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {db} from '../config/database';
import {Money} from '../utils/decimal';
import {parametroRepository} from '../repositories/parametroRepository';
import {auditoriaRepository} from '../repositories/auditoriaRepository';
import {asientoService} from './asientoService';
import {contabilizacionService} from './contabilizacionService';
import type {ReciboHonorarioModel} from './honorariosService';

async function crearCartera(c:PoolClient,empresa:string,r:any) {
 const id=randomUUID();
 await c.query(`INSERT INTO cuentas_por_pagar(id,empresa_id,comprobante_id,proveedor_id,moneda,importe_original,saldo,fecha_emision,fecha_vencimiento,estado)
 VALUES($1,$2,NULL,$3,$4,$5,$5,$6,$6,'PENDIENTE')`,[id,empresa,r.proveedor_id,r.moneda,r.neto_pagar,r.fecha_emision]);
 await c.query('UPDATE recibos_honorarios SET cuenta_por_pagar_id=$1,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$2 AND id=$3',[id,empresa,r.id]);
 return id;
}

export async function registrarHonorarioPersistente(empresa:string,d:any,actor:string):Promise<ReciboHonorarioModel> {
 if(!Number.isFinite(d.importeBruto)||d.importeBruto<=0)throw new Error('IMPORTE_HONORARIO_INVALIDO');
 if(d.fechaPago)throw new Error('PAGO_HONORARIO_REQUIERE_TESORERIA: Registre el pago desde Cuentas por pagar.');
 const moneda=d.moneda||'PEN',tc=moneda==='USD'?Number(d.tipoCambio):1;
 if(!Number.isFinite(tc)||tc<=0)throw new Error('TIPO_CAMBIO_INVALIDO');
 return db.withTenantAndEmpresa(actor,empresa,async c=>{
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`honorario:${empresa}:${d.proveedorId}:${d.serie}:${String(d.numero).replace(/^0+(?=\d)/,'')}`]);
  const periodo=(await c.query('SELECT id,estado,codigo_periodo FROM periodos WHERE empresa_id=$1 AND (id::text=$2 OR codigo_periodo=$2) FOR SHARE',[empresa,String(d.periodoId).replace(/^per-(?=\d{4}-\d{2}$)/,'')])).rows[0];
  if(!periodo||periodo.estado!=='ABIERTO')throw new Error('PERIODO_NO_DISPONIBLE');
  const mes=periodo.codigo_periodo;
  if(!String(d.fechaEmision).startsWith(mes+'-'))throw new Error('FECHA_FUERA_DEL_PERIODO');
  const proveedor=(await c.query('SELECT id,razon_social,numero_documento FROM anexos WHERE empresa_id=$1 AND id::text=$2 AND is_active',[empresa,d.proveedorId])).rows[0];
  if(!proveedor)throw new Error('PROVEEDOR_NO_ENCONTRADO');
  if((await c.query("SELECT id FROM recibos_honorarios WHERE empresa_id=$1 AND proveedor_id=$2 AND serie=$3 AND ltrim(numero,'0')=ltrim($4,'0')",[empresa,proveedor.id,d.serie,d.numero])).rowCount)throw new Error('HONORARIO_DUPLICADO');
  const tasa=await parametroRepository.obtenerValorNumerico('TASA_RETENCION_4TA',.08,d.fechaEmision);
  const tope=await parametroRepository.obtenerValorNumerico('TOPE_RETENCION_4TA',1500,d.fechaEmision);
  const suspension=Boolean(d.suspensionCuarta&&d.numeroResolucionSuspension&&(!d.vigenciaSuspensionDesde||d.fechaEmision>=d.vigenciaSuspensionDesde)&&(!d.vigenciaSuspensionHasta||d.fechaEmision<=d.vigenciaSuspensionHasta));
  if(d.suspensionCuarta&&!suspension)throw new Error('SUSPENSION_NO_ACREDITADA');
  const bruto=Money.round(d.importeBruto);
  const esperado=d.descargaSunatId ? await laboralSunatService.validarHonorario(empresa,d.descargaSunatId,d.descargaSunatHash,d) : undefined;
  const retencion=esperado===undefined
    ? (!suspension&&bruto.times(tc).gt(tope)?Money.round(bruto.times(tasa)):Money.create(0))
    : Money.round(esperado);
  if(retencion.lt(0)||retencion.gt(bruto))throw Error('RETENCION_SUNAT_INVALIDA');
  const neto=Money.sub(bruto,retencion);
  if(d.retencionEsperada!==undefined&&!Money.isEqual(retencion,d.retencionEsperada))throw new Error('RETENCION_DIFIERE');
  const id=randomUUID(),glosa=d.glosa||`Honorarios ${d.serie}-${d.numero}`;
  const imputable=await c.query("SELECT cuenta_destino_debe,cuenta_destino_haber FROM plan_cuentas WHERE empresa_id=$1 AND codigo=$2 AND codigo LIKE '6%' AND is_active AND permite_movimiento AND NOT coalesce(es_inactiva,false)",[empresa,d.cuentaGasto||'6321']);
  if(!imputable.rowCount)throw Error('Seleccione una cuenta de gasto activa e imputable.');
  const propuesta=await contabilizacionService.generar(empresa,'HONORARIO',{total:bruto.toNumber(),retencion:retencion.toNumber(),anexoId:proveedor.id,docSerie:d.serie,docNumero:d.numero,moneda,tipoCambio:tc,glosa,cuentaGastoHonorario:d.cuentaGasto||'6321',porcentajeAdmin:d.porcentajeAdmin,porcentajeVentas:100-(d.porcentajeAdmin??60)});
  const regla = imputable.rows[0];
  const pendiente = d.porcentajeAdmin === undefined && regla.cuenta_destino_debe === '911' && regla.cuenta_destino_haber === '791';
  const asiento=await asientoService.crearAsiento(empresa,{periodoId:periodo.id,subdiario:'06',fecha:d.fechaEmision,glosa:glosa.slice(0,255),origen:'HONORARIO',origenId:id,moneda,tipoCambio:tc,lineas:pendiente ? propuesta.lineas.filter(l=>!['941','951','791'].includes(l.codigoCuenta)) : propuesta.lineas},actor,c);
  await c.query(`INSERT INTO recibos_honorarios(id,empresa_id,periodo_id,proveedor_id,serie,numero,fecha_emision,moneda,tipo_cambio,importe_bruto,aplica_retencion,tasa_retencion,retencion,neto_pagar,suspension_cuarta,numero_resolucion_suspension,vigencia_suspension_desde,vigencia_suspension_hasta,cuenta_gasto,glosa,estado,asiento_id,version,created_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'REGISTRADO',$21,1,$22)`,
   [id,empresa,periodo.id,proveedor.id,d.serie,d.numero,d.fechaEmision,moneda,tc,bruto.toNumber(),retencion.gt(0),tasa*100,retencion.toNumber(),neto.toNumber(),suspension,d.numeroResolucionSuspension||null,d.vigenciaSuspensionDesde||null,d.vigenciaSuspensionHasta||null,d.cuentaGasto||'6321',glosa,asiento.id,actor]);
  const cartera=await crearCartera(c,empresa,{id,proveedor_id:proveedor.id,moneda,neto_pagar:neto.toNumber(),fecha_emision:d.fechaEmision});
  await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'recibos_honorarios',registroId:id,accion:'REGISTRAR_RECIBO_HONORARIOS',valoresNuevos:{serie:d.serie,numero:d.numero,descargaSunatId:d.descargaSunatId||null,asientoId:asiento.id,cuentaPorPagarId:cartera}},c);
  return {id,empresaId:empresa,periodoId:periodo.id,proveedorId:proveedor.id,proveedorNombre:proveedor.razon_social,proveedorRuc:proveedor.numero_documento,serie:d.serie,numero:d.numero,fechaEmision:d.fechaEmision,moneda,tipoCambio:tc,importeBruto:bruto.toNumber(),aplicaRetencion:retencion.gt(0),tasaRetencion:tasa*100,retencion:retencion.toNumber(),netoPagar:neto.toNumber(),suspensionCuarta:suspension,cuentaGasto:d.cuentaGasto||'6321',glosa,estado:'REGISTRADO',asientoId:asiento.id,cuentaPorPagarId:cartera,version:2};
 },{reutilizarConsultas:true});
}

export async function reconstruirCarteraHonorarios(empresa:string,actor:string) {
 return db.withTenantAndEmpresa(actor,empresa,async c=>{
  const filas=(await c.query("SELECT * FROM recibos_honorarios WHERE empresa_id=$1 AND cuenta_por_pagar_id IS NULL AND estado='REGISTRADO' FOR UPDATE",[empresa])).rows;
  for(const r of filas){const id=await crearCartera(c,empresa,r);await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'recibos_honorarios',registroId:r.id,accion:'VINCULAR_CARTERA_HONORARIOS',valoresNuevos:{cuentaPorPagarId:id}},c);}
  return {vinculados:filas.length};
 },{reutilizarConsultas:true});
}

export async function anularHonorarioPersistente(empresa:string,id:string,motivo:string,actor:string) {
 if(!motivo||motivo.trim().length<5)throw new Error('MOTIVO_REQUERIDO');
 return db.withTenantAndEmpresa(actor,empresa,async c=>{
  const r=(await c.query('SELECT * FROM recibos_honorarios WHERE empresa_id=$1 AND id::text=$2 FOR UPDATE',[empresa,id])).rows[0];
  if(!r||r.estado==='ANULADO')throw new Error('HONORARIO_NO_DISPONIBLE');
  if(r.cuenta_por_pagar_id){const p=(await c.query('SELECT * FROM cuentas_por_pagar WHERE empresa_id=$1 AND id=$2 FOR UPDATE',[empresa,r.cuenta_por_pagar_id])).rows[0];if(p&&!Money.isEqual(p.saldo,p.importe_original))throw new Error('HONORARIO_CON_PAGOS: Anule los pagos desde Tesorería antes de anular el recibo.');}
  if(r.asiento_id)await asientoService.anular(r.asiento_id,motivo,actor,empresa,c);
  await c.query("UPDATE recibos_honorarios SET estado='ANULADO',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$1 AND id=$2",[empresa,r.id]);
  if(r.cuenta_por_pagar_id)await c.query("UPDATE cuentas_por_pagar SET saldo=0,estado='CANCELADO',updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$1 AND id=$2",[empresa,r.cuenta_por_pagar_id]);
  await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'recibos_honorarios',registroId:id,accion:'ANULAR',valoresNuevos:{motivo}},c);
  return {success:true,mensaje:'Recibo anulado y asiento extornado.'};
 },{reutilizarConsultas:true});
}
