import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {db} from '../config/database';
import {Money} from '../utils/decimal';
import {asientoService} from './asientoService';
import {tipoCambioService} from './tipoCambioService';
import {ASIENTO_CONTABILIZADO_SQL} from '../utils/asientoContabilizadoSql';

export async function previsualizarDiferenciaCambio(empresa:string,periodo:string,compra?:number,venta?:number) {
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo))throw new Error('PERIODO_INVALIDO');
 if(!db.isPostgresConnected())throw new Error('DATABASE_NO_DISPONIBLE');
 const [anio,mes]=periodo.split('-').map(Number),fecha=new Date(Date.UTC(anio,mes,0)).toISOString().slice(0,10);
 const cotizacion=await tipoCambioService.obtenerVigente(fecha);
 const vigente=cotizacion&&Date.parse(fecha)-Date.parse(cotizacion.fecha)<=7*86400000?cotizacion:null;
 const tcCompra=compra??vigente?.compra,tcVenta=venta??vigente?.venta;
 if(!Number.isFinite(tcCompra)||!Number.isFinite(tcVenta)||tcCompra!<=0||tcVenta!<=0)throw new Error('COTIZACION_CIERRE_REQUERIDA: Registre o ingrese las cotizaciones de cierre.');
 const filas=(await db.query(`SELECT pc.codigo cuenta,pc.nombre denominacion,d.anexo_id,
  SUM(CASE WHEN a.moneda='USD' THEN COALESCE(NULLIF(d.debe_me,0),d.debe/NULLIF(a.tipo_cambio,0))-COALESCE(NULLIF(d.haber_me,0),d.haber/NULLIF(a.tipo_cambio,0)) ELSE 0 END)::text saldo_usd,
  SUM(d.debe-d.haber)::text saldo_pen
  FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id
  JOIN plan_cuentas pc ON pc.id=d.cuenta_id AND pc.empresa_id=d.empresa_id
  WHERE d.empresa_id=$1 AND a.fecha<=$2 AND ${ASIENTO_CONTABILIZADO_SQL}
   AND (a.moneda='USD' OR a.origen_id LIKE 'DIFERENCIA_CAMBIO:%' OR EXISTS(SELECT 1 FROM asientos origen WHERE origen.empresa_id=a.empresa_id AND origen.asiento_extorno_id=a.id AND origen.origen_id LIKE 'DIFERENCIA_CAMBIO:%'))
   AND (pc.codigo LIKE '104%' OR pc.codigo LIKE '121%' OR pc.codigo LIKE '421%' OR pc.codigo LIKE '424%')
  GROUP BY pc.codigo,pc.nombre,d.anexo_id ORDER BY pc.codigo,d.anexo_id`,[empresa,fecha])).rows;
 const partidas=filas.filter(r=>!Money.round(r.saldo_usd).isZero()||!Money.round(r.saldo_pen).isZero()).map((r,i)=>{
  const activo=/^1/.test(r.cuenta),signo=activo?1:-1,usd=Money.create(r.saldo_usd).times(signo),libros=Money.round(Money.create(r.saldo_pen).times(signo)),tc=activo?tcCompra!:tcVenta!;
  const cierre=Money.round(usd.times(tc)),diferencia=Money.sub(cierre,libros).times(signo);
  return {id:String(i),cuenta:r.cuenta,anexoId:r.anexo_id||undefined,denominacion:r.denominacion,naturaleza:activo?'ACTIVO':'PASIVO',saldoUsd:usd.toNumber(),tcOrigen:usd.isZero()?0:libros.div(usd).toNumber(),saldoPenLibros:libros.toNumber(),tcCierre:tc,saldoPenAjustado:cierre.toNumber(),diferenciaPen:diferencia.toNumber(),cuentaAjuste:diferencia.gte(0)?'776':'676'};
 });
 const huella=createHash('sha256').update(JSON.stringify({empresa,periodo,tcCompra,tcVenta,partidas})).digest('hex');
 const previo=(await db.query(`SELECT id,numero FROM asientos a WHERE empresa_id=$1 AND origen_id=$2 AND a.estado='CONTABILIZADO'`,[empresa,`DIFERENCIA_CAMBIO:${periodo}`])).rows[0];
 return {periodo,fecha,tcCompraCierre:tcCompra!,tcVentaCierre:tcVenta!,fechaCotizacion:compra===undefined&&venta===undefined?vigente?.fecha:undefined,fuente:compra===undefined&&venta===undefined?vigente?.fuente:'MANUAL',partidas,huella,asiento:previo||null};
}

export async function aplicarDiferenciaCambio(empresa:string,periodo:string,compra:number,venta:number,huella:string,actor:string,conexion?:PoolClient):Promise<any>{
 if(!actor)throw new Error('USUARIO_REQUERIDO');
 if(!conexion)return db.withTenantAndEmpresa(actor,empresa,c=>aplicarDiferenciaCambio(empresa,periodo,compra,venta,huella,actor,c),{reutilizarConsultas:true});
 await conexion.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`diferencia-cambio:${empresa}:${periodo}`]);
 const vista=await previsualizarDiferenciaCambio(empresa,periodo,compra,venta);
 if(vista.asiento)return {asiento:vista.asiento,yaGenerado:true};
 if(!huella||huella!==vista.huella)throw new Error('VISTA_DESACTUALIZADA: Actualice la vista previa antes de contabilizar.');
 const detalles:any[]=[];
 for(const p of vista.partidas){
  const diferencia=Money.round(p.diferenciaPen);if(diferencia.isZero())continue;
  const importe=diferencia.abs().toNumber(),ganancia=diferencia.gt(0);
  detalles.push({linea:detalles.length+1,cuentaId:p.cuenta,anexoId:p.anexoId,debe:ganancia?importe:0,haber:ganancia?0:importe});
  detalles.push({linea:detalles.length+1,cuentaId:p.cuentaAjuste,debe:ganancia?0:importe,haber:ganancia?importe:0});
 }
 if(!detalles.length)throw new Error('SIN_DIFERENCIAS: No hay importes por ajustar.');
 const asiento=await asientoService.crearAsiento(empresa,{periodoId:periodo,subdiario:'06',fecha:vista.fecha,moneda:'PEN',tipoCambio:1,origen:'AJUSTE',origenId:`DIFERENCIA_CAMBIO:${periodo}`,glosa:`Diferencia de cambio ${periodo}. Compra ${compra}; venta ${venta}`,detalles},actor,conexion);
 return {asiento:{id:asiento.id,numero:asiento.numero},yaGenerado:false};
}
