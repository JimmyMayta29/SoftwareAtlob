import {db} from '../config/database';
import {leerComprobantesPeriodo} from '../repositories/comprobantesLecturaRepository';
import {parametroRepository} from '../repositories/parametroRepository';
import {Money} from '../utils/decimal';
import {importeComprobanteSoles} from '../../src/utils/importesComprobante';
import type {AlertaFiscal,DiagnosticoAuditoriaPreventiva} from './auditoriaTributariaService';
import {compraService} from './compraService';
import {ventaService} from './ventaService';

export async function revisarTributacionPersistente(empresaId:string,anio:number):Promise<DiagnosticoAuditoriaPreventiva>{
 if(!Number.isInteger(anio)||anio<2000||anio>2100)throw new Error('EJERCICIO_INVALIDO');
 const compras=(await leerComprobantesPeriodo(empresaId,'COMPRAS')).filter(c=>c.estado==='REGISTRADO'&&c.periodoCodigo.startsWith(String(anio)));
 const ventas=(await leerComprobantesPeriodo(empresaId,'VENTAS')).filter(c=>c.estado==='REGISTRADO'&&c.periodoCodigo.startsWith(String(anio)));
 const umbralPen=await parametroRepository.obtenerValorNumerico('UMBRAL_BANCARIZACION_PEN',2000,`${anio}-12-31`),umbralUsd=await parametroRepository.obtenerValorNumerico('UMBRAL_BANCARIZACION_USD',500,`${anio}-12-31`);
 const pagos=(await db.query(`SELECT cp.comprobante_id,m.id,m.medio_pago,m.moneda,ap.importe_aplicado::text importe
  FROM aplicaciones_pago ap JOIN cuentas_por_pagar cp ON cp.id=ap.cuenta_por_pagar_id AND cp.empresa_id=ap.empresa_id
  JOIN movimientos_tesoreria m ON m.id=ap.movimiento_tesoreria_id AND m.empresa_id=ap.empresa_id
  WHERE ap.empresa_id=$1 AND m.estado='REGISTRADO'`,[empresaId])).rows;
 const detracciones=(await db.query(`SELECT d.*,c.serie,c.numero,c.moneda,c.tipo_cambio FROM detracciones d
  JOIN comprobantes_compra c ON c.id=d.comprobante_id AND c.empresa_id=d.empresa_id JOIN periodos p ON p.id=c.periodo_id AND p.empresa_id=c.empresa_id
  WHERE d.empresa_id=$1 AND c.estado='REGISTRADO' AND p.anio=$2`,[empresaId,anio])).rows;
 const alertas:AlertaFiscal[]=[];const monedas=new Map(compras.map(c=>[c.id,c]));
 for(const compra of compras){
  const asociados=pagos.filter(p=>p.comprobante_id===compra.id),umbral=compra.moneda==='USD'?umbralUsd:umbralPen;
  if(compra.total>=umbral&&asociados.some(p=>p.medio_pago==='008'))alertas.push({id:`banco-${compra.id}`,tipo:'BANCARIZACION',nivelRiesgo:'CRITICO',titulo:`Pago en efectivo ${compra.serie}-${compra.numero}`,descripcion:'Hay aplicaciones de pago en efectivo sobre una obligación que alcanza el umbral general configurado.',baseLegal:'Ley 28194: revisión de medios de pago.',comprobanteRef:`${compra.serie}-${compra.numero}`,montoInvolucrado:importeComprobanteSoles(compra,asociados.filter(p=>p.medio_pago==='008').reduce((s,p)=>s+Number(p.importe),0)),recomendacion:'Revisar el medio de pago y el sustento de la obligación.'});
  if(compra.condicion_sunat&&compra.condicion_sunat!=='HABIDO'||compra.estado_sunat&&compra.estado_sunat!=='ACTIVO')alertas.push({id:`proveedor-${compra.id}`,tipo:'PROVEEDOR_RIESGO',nivelRiesgo:'MEDIO',titulo:`Condición del proveedor ${compra.serie}-${compra.numero}`,descripcion:`Estado guardado: ${compra.estado_sunat||'sin dato'} / ${compra.condicion_sunat||'sin dato'}.`,baseLegal:'Revisión de condición del proveedor.',comprobanteRef:`${compra.serie}-${compra.numero}`,montoInvolucrado:importeComprobanteSoles(compra,compra.total),recomendacion:'Actualizar y verificar el estado del proveedor y el sustento tributario.'});
 }
 for(const d of detracciones){if(d.estado==='NO_APLICA'||d.estado==='DEPOSITADA'&&d.numero_constancia)continue;const compra=monedas.get(d.comprobante_id);alertas.push({id:`detraccion-${d.id}`,tipo:'DETRACCION_PENDIENTE',nivelRiesgo:'CRITICO',titulo:`Detracción pendiente ${d.serie}-${d.numero}`,descripcion:'La detracción guardada no tiene depósito con constancia registrado.',baseLegal:'D.Leg. 940: revisión de depósitos registrados.',comprobanteRef:`${d.serie}-${d.numero}`,montoInvolucrado:compra?importeComprobanteSoles(compra,Number(d.monto)):Number(d.monto),recomendacion:'Revisar la obligación y registrar el depósito con su constancia cuando corresponda.'});}
 const unicos=new Set<string>();for(const c of compras){const k=`${c.proveedorId}:${c.tipoComprobante}:${c.serie}:${c.numero}`;if(unicos.has(k))alertas.push({id:`duplicado-${c.id}`,tipo:'COMPROBANTE_DUPLICADO',nivelRiesgo:'CRITICO',titulo:`Documento repetido ${c.serie}-${c.numero}`,descripcion:'Mismo proveedor, tipo, serie y número en registros persistentes.',baseLegal:'Integridad del Registro de Compras.',comprobanteRef:`${c.serie}-${c.numero}`,recomendacion:'Revisar los registros repetidos.'});unicos.add(k);}
 for(const periodo of [...new Set([...compras,...ventas].map(c=>c.periodoCodigo))]){
  for(const tipo of ['COMPRAS','VENTAS'] as const){
   const resultado=tipo==='COMPRAS'?await compraService.obtenerRegistroCompras(empresaId,periodo):await ventaService.obtenerRegistroVentas(empresaId,periodo);
   if(!resultado.cuadreLibroDiario.estaCuadrado)alertas.push({id:`cuadre-${tipo}-${periodo}`,tipo:'DESCUADRE_REGISTRO',nivelRiesgo:'MEDIO',titulo:`${tipo} ${periodo}: revisar cuadre`,descripcion:resultado.cuadreLibroDiario.mensaje,baseLegal:'Control contable entre registros y Libro Diario.',recomendacion:'Revisar documentos, notas, moneda y asientos de ajuste del período.'});
  }
 }
 const criticas=alertas.filter(a=>a.nivelRiesgo==='CRITICO').length,medias=alertas.filter(a=>a.nivelRiesgo==='MEDIO').length,informativas=alertas.filter(a=>a.nivelRiesgo==='INFORMATIVO').length,score=Math.max(0,100-criticas*15-medias*8-informativas*3);
 return {empresaId,anio,fechaDiagnostico:new Date().toISOString(),scoreSaludFiscal:score,nivelRiesgoGeneral:score>=80?'BAJO':score>=50?'MEDIO':'ALTO',resumenMetricas:{totalComprobantesAnalizados:compras.length+ventas.length,totalComprasAnalizadas:compras.length,totalVentasAnalizadas:ventas.length,totalAlertasDetectadas:alertas.length,alertasCriticas:criticas,alertasMedias:medias,alertasInformativas:informativas,montoTotalEnRiesgo:Money.toNumber(alertas.reduce((s,a)=>Money.add(s,a.montoInvolucrado||0),Money.create(0)))},alertas};
}
