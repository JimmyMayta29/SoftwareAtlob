import {createHash,randomUUID} from 'node:crypto';
import {db} from '../config/database';
import type {SireConciliacionResumenModel,SireConciliacionLineaModel} from './conciliadorSireService';

function idLinea(clave:string){const h=createHash('sha256').update(clave).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;}
function instantanea(l:SireConciliacionLineaModel){
 const {id,empresaId,conciliacionId,comprobanteSistemaId,comprobanteGeneradoId,asientoAjusteId,asientoExtornoId,usuarioDecisionId,...datos}=l;
 return {...datos,generado:Boolean(comprobanteGeneradoId)};
}

export async function guardarConciliacionSire(r:SireConciliacionResumenModel,propuestaId:string) {
 return db.withEmpresaTransaction(r.empresaId,async c=>{
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`sire:${r.empresaId}:${r.tipo}:${r.periodo}`]);
  const vieja=(await c.query('SELECT id FROM sire_conciliaciones WHERE empresa_id=$1 AND propuesta_id=$2 AND tipo=$3 AND periodo=$4 ORDER BY fecha_conciliacion DESC LIMIT 1 FOR UPDATE',[r.empresaId,propuestaId,r.tipo,r.periodo])).rows[0];
  r.id=vieja?.id||randomUUID();
  await c.query(`INSERT INTO sire_conciliaciones(id,empresa_id,propuesta_id,tipo,periodo,total_coinciden,total_solo_sistema,total_solo_sunat,total_diferencias)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(id) DO UPDATE SET fecha_conciliacion=CURRENT_TIMESTAMP,total_coinciden=EXCLUDED.total_coinciden,total_solo_sistema=EXCLUDED.total_solo_sistema,total_solo_sunat=EXCLUDED.total_solo_sunat,total_diferencias=EXCLUDED.total_diferencias`,
   [r.id,r.empresaId,propuestaId,r.tipo,r.periodo,r.totalCoinciden,r.totalSoloSistema,r.totalSoloSunat,r.totalDiferencias]);
  for(const l of r.lineas){
   l.id=idLinea(`${r.id}:${l.claveComprobante}`);l.conciliacionId=r.id;
   const previa=(await c.query('SELECT * FROM sire_conciliacion_lineas WHERE empresa_id=$1 AND conciliacion_id=$2 AND clave_comprobante=$3 ORDER BY id LIMIT 1',[r.empresaId,r.id,l.claveComprobante])).rows[0];
   if(previa)l.id=previa.id;
   if(previa){
    l.asientoAjusteId=previa.asiento_ajuste_id||undefined;l.asientoExtornoId=previa.asiento_extorno_id||undefined;
    const generado=previa.datos_linea?.generado&&(previa.compra_sistema_id||previa.venta_sistema_id)===l.comprobanteSistemaId;
    if((previa.estado_conciliacion===l.estadoConciliacion&&['OBSERVADA','IGNORADA','COLA_REVISION'].includes(previa.decision))||(previa.decision==='ACEPTADA'&&(generado||previa.asiento_ajuste_id))){
      l.decision=previa.decision;l.motivoDecision=previa.motivo_decision;l.usuarioDecisionId=previa.usuario_decision_id;l.fechaDecision=previa.fecha_decision;
      if(generado)l.comprobanteGeneradoId=l.comprobanteSistemaId;
    }
   }
   await c.query(`INSERT INTO sire_conciliacion_lineas(id,empresa_id,conciliacion_id,clave_comprobante,estado_conciliacion,decision,motivo_decision,diferencia_base,diferencia_igv,diferencia_total,compra_sistema_id,venta_sistema_id,datos_linea)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(id) DO UPDATE SET estado_conciliacion=EXCLUDED.estado_conciliacion,decision=EXCLUDED.decision,motivo_decision=EXCLUDED.motivo_decision,diferencia_base=EXCLUDED.diferencia_base,diferencia_igv=EXCLUDED.diferencia_igv,diferencia_total=EXCLUDED.diferencia_total,datos_linea=EXCLUDED.datos_linea,compra_sistema_id=EXCLUDED.compra_sistema_id,venta_sistema_id=EXCLUDED.venta_sistema_id`,
    [l.id,r.empresaId,r.id,l.claveComprobante,l.estadoConciliacion,l.decision||'PENDIENTE',l.motivoDecision||null,l.diferenciaBase||0,l.diferenciaIgv||0,l.diferenciaTotal||0,r.tipo==='COMPRAS'?l.comprobanteSistemaId||null:null,r.tipo==='VENTAS'?l.comprobanteSistemaId||null:null,JSON.stringify(instantanea(l))]);
  }
  // Se conserva el historial de otras propuestas. Las líneas retiradas de esta versión se eliminan solo de su comparación.
  await c.query('DELETE FROM sire_conciliacion_lineas WHERE empresa_id=$1 AND conciliacion_id=$2 AND NOT(id=ANY($3::uuid[]))',[r.empresaId,r.id,r.lineas.map(l=>l.id)]);
  return r;
 });
}

export async function cargarConciliacionPorLinea(empresa:string,linea:string):Promise<SireConciliacionResumenModel|null>{
 const {rows:[cab]}=await db.query(`SELECT c.* FROM sire_conciliaciones c JOIN sire_conciliacion_lineas l ON l.conciliacion_id=c.id AND l.empresa_id=c.empresa_id WHERE c.empresa_id=$1 AND l.id::text=$2`,[empresa,linea]);
 if(!cab)return null;
 const {rows}=await db.query('SELECT * FROM sire_conciliacion_lineas WHERE empresa_id=$1 AND conciliacion_id=$2 ORDER BY clave_comprobante,id',[empresa,cab.id]);
 const lineas=rows.map(x=>{const sistema=x.compra_sistema_id||x.venta_sistema_id;return {...x.datos_linea,id:x.id,empresaId:empresa,conciliacionId:cab.id,comprobanteSistemaId:sistema||undefined,comprobanteGeneradoId:x.datos_linea?.generado?sistema:undefined,estadoConciliacion:x.estado_conciliacion,decision:x.decision,motivoDecision:x.motivo_decision,usuarioDecisionId:x.usuario_decision_id,fechaDecision:x.fecha_decision,asientoAjusteId:x.asiento_ajuste_id,asientoExtornoId:x.asiento_extorno_id} as SireConciliacionLineaModel;});
 return {id:cab.id,empresaId:empresa,tipo:cab.tipo,periodo:cab.periodo,fechaConciliacion:cab.fecha_conciliacion,totalCoinciden:cab.total_coinciden,totalSoloSistema:cab.total_solo_sistema,totalSoloSunat:cab.total_solo_sunat,totalDiferencias:cab.total_diferencias,totalAnuladosSunat:lineas.filter(l=>l.estadoConciliacion==='ANULADO_EN_SUNAT').length,totalPeriodoDistinto:lineas.filter(l=>l.estadoConciliacion==='PERIODO_DISTINTO').length,totalDiferenciaOtrosCampos:lineas.filter(l=>l.estadoConciliacion==='DIFERENCIA_OTROS_CAMPOS').length,totalPosibleDuplicado:lineas.filter(l=>l.estadoConciliacion==='POSIBLE_DUPLICADO').length,lineas};
}

export async function guardarDecisionSire(empresa:string,l:SireConciliacionLineaModel,tipo:'COMPRAS'|'VENTAS'){
 await db.query(`UPDATE sire_conciliacion_lineas SET decision=$1,motivo_decision=$2,usuario_decision_id=$3,fecha_decision=CURRENT_TIMESTAMP,compra_sistema_id=$4,venta_sistema_id=$5,asiento_ajuste_id=$6,asiento_extorno_id=$7,datos_linea=$8 WHERE empresa_id=$9 AND id=$10`,
  [l.decision||'PENDIENTE',l.motivoDecision||null,l.usuarioDecisionId||null,tipo==='COMPRAS'?l.comprobanteGeneradoId||l.comprobanteSistemaId||null:null,tipo==='VENTAS'?l.comprobanteGeneradoId||l.comprobanteSistemaId||null:null,l.asientoAjusteId||null,l.asientoExtornoId||null,JSON.stringify(instantanea(l)),empresa,l.id]);
}
