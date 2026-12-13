import {actualizarEsquemasInstalacion} from '../server/db/actualizarEsquemas';
import {resolverCasillasOficialesPdt621} from '../src/services/reports/formato_estandar/excelEstandarEngine';
/** Reparaciones explícitas y ensayos limitados a la empresa ficticia identificada. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {db,initializeDatabase,closeDatabase,conContextoEmpresa} from '../server/config/database';
import {runMigrations} from '../server/db/migrate';
import {empresaRepository} from '../server/repositories/empresaRepository';
import {reconstruirCarteraHonorarios} from '../server/services/honorariosPersistenciaService';
import {contabilizarAperturaCaja,contabilizarGastoCaja} from '../server/services/cajaChicaContabilidad';
import {compraService} from '../server/services/compraService';
import {ventaService} from '../server/services/ventaService';
import {notaCreditoDebitoService} from '../server/services/notaCreditoDebitoService';
import {sireService} from '../server/services/sireService';
import {conciliadorSireService} from '../server/services/conciliadorSireService';
import {previsualizarDiferenciaCambio,aplicarDiferenciaCambio} from '../server/services/diferenciaCambioPersistente';
import {auditoriaTributariaService} from '../server/services/auditoriaTributariaService';
import {asientoService} from '../server/services/asientoService';
import {planillaService} from '../server/services/planillaService';
import {librosEEFFService} from '../server/services/librosEEFFService';
import {liquidacionIGVService} from '../server/services/liquidacionIGVService';
import {archivosEmpresaService} from '../server/storage/archivosEmpresa';
import {auditoriaRepository} from '../server/repositories/auditoriaRepository';
import {cargarFuentesReporte} from '../server/services/fuentesReporteService';
import {generarPlanillaMensualPdf,generarPlanillaMensualExcel} from '../src/services/reports/formato_estandar/planillaReporte';
import {generarReporteEstandarPdfDoc,construirDefinicionRegistroComprasEstandar,construirDefinicionRegistroVentasEstandar,construirDefinicionLibroDiarioEstandar,construirDefinicionEstadoSituacionFinancieraEstandar,generarResumenPdt621OficialPdfDoc,generarLoteBoletasPagoPdfBuffer} from '../src/services/reports/formato_estandar/formatoEstandarEngine';
import {mapearBoletaPlanilla} from '../src/components/planillas/mapearBoletaPlanilla';
import {sanitizarMensaje} from '../server/utils/seguridadDatos';

const carpeta=path.resolve('build/correcciones-integrales-20261212');
let empresa='',actor='';const modo=process.argv[2]||'auditar';
const fechaIso=(f:any)=>f instanceof Date?f.toISOString().slice(0,10):String(f).slice(0,10);
async function reparar(){
 const honorarios=await reconstruirCarteraHonorarios(empresa,actor);
 const caja=await db.withTenantAndEmpresa(actor,empresa,async c=>{
  const cajas=(await c.query('SELECT * FROM cajas_chicas WHERE empresa_id=$1 FOR UPDATE',[empresa])).rows;
  let aperturas=0,gastos=0;
  for(const caja of cajas){
   if(!caja.movimiento_apertura_id){
    // El efectivo inicial demo financia el fondo; se conserva el extracto bancario conciliado.
    const efectivo=(await c.query("SELECT id FROM cuentas_financieras WHERE empresa_id=$1 AND tipo='CAJA' AND moneda='PEN' AND activa ORDER BY id LIMIT 1",[empresa])).rows[0];
    assert(efectivo,'EFECTIVO_DEMO_REQUERIDO');
    await contabilizarAperturaCaja(c,empresa,{...caja,cuenta_financiera_id:efectivo.id},'2026-12-01',actor);aperturas++;
    await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'cajas_chicas',registroId:caja.id,accion:'REGULARIZAR_FONDO_DEMO',valoresNuevos:{cuentaOrigenEfectivoId:efectivo.id,monto:Number(caja.monto_fondo)}},c);
   }
   const rendiciones=(await c.query("SELECT * FROM rendiciones_caja_chica WHERE empresa_id=$1 AND caja_chica_id=$2 AND estado<>'ANULADA' AND asiento_gasto_id IS NULL FOR UPDATE",[empresa,caja.id])).rows;
   for(const r of rendiciones){
    const cuenta=/MOVILIDAD/.test(r.glosa)?'63112':'6593';
    assert((await c.query('SELECT id FROM plan_cuentas WHERE empresa_id=$1 AND codigo=$2 AND permite_movimiento',[empresa,cuenta])).rowCount,'CUENTA_DEMO_NO_DISPONIBLE: '+cuenta);
    await contabilizarGastoCaja(c,empresa,{...r,fecha:fechaIso(r.fecha)},actor,cuenta);gastos++;
    await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'rendiciones_caja_chica',registroId:r.id,accion:'REGULARIZAR_GASTO_DEMO',valoresNuevos:{cuenta,monto:Number(r.total_rendido)}},c);
   }
  }
  return {aperturas,gastos};
 },{reutilizarConsultas:true});
 return {honorarios,caja};
}
async function ensayarNotas(){
 const resultados=[];
 for(const venta of [false,true])for(const tipoNota of ['07','08'] as const){
  const tabla=venta?'comprobantes_venta':'comprobantes_compra';const serie=venta?'FTV1':'FTC1',numero=tipoNota==='07'?'1':'2';
  const previa=(await db.query(`SELECT id,estado FROM ${tabla} WHERE empresa_id=$1 AND serie=$2 AND numero=$3 AND tipo_comprobante=$4`,[empresa,serie,numero,tipoNota])).rows[0];
  if(previa){assert.equal(previa.estado,'ANULADO');continue;}
  const cartera=venta?'cuentas_por_cobrar':'cuentas_por_pagar';
  const original=(await db.query(`SELECT d.id FROM ${tabla} d JOIN ${cartera} cp ON cp.comprobante_id=d.id AND cp.empresa_id=d.empresa_id JOIN periodos p ON p.id=d.periodo_id AND p.empresa_id=d.empresa_id WHERE d.empresa_id=$1 AND d.serie=$2 AND d.estado='REGISTRADO' AND cp.saldo>=11.8 AND p.codigo_periodo='2026-09' ORDER BY d.numero,d.id LIMIT 1`,[empresa,venta?'FV01':'FD01'])).rows[0];assert(original);
  const nota=await notaCreditoDebitoService.aplicarNota(empresa,original.id,{esVenta:venta,tipoNota,serie,numero,fechaEmision:'2026-09-15',fechaContable:'2026-09-15',motivoCodigo:'04',motivoDescripcion:'ENSAYO DEMO DE INTEGRIDAD; SE REVIERTE AL FINAL',baseGravada:10,igv:1.8,total:11.8,moneda:'PEN'},actor);
  await notaCreditoDebitoService.anularNota(empresa,nota.notaId,'Fin del ensayo demo de integridad de notas',actor);
  resultados.push({venta,tipoNota,estado:'CREADA_Y_EXTORNADA'});
 }
 return resultados;
}
async function auditar(){
 const resultados:any={registros:[]};
 for(let m=1;m<=12;m++){
  const periodo=`2026-${String(m).padStart(2,'0')}`;
  const c=await compraService.obtenerRegistroCompras(empresa,periodo),v=await ventaService.obtenerRegistroVentas(empresa,periodo);
  assert(c.cuadreLibroDiario.estaCuadrado&&v.cuadreLibroDiario.estaCuadrado,'DESCUADRE_REGISTROS: '+periodo);
  resultados.registros.push({periodo,compras:c.comprobantes.length,ventas:v.comprobantes.length,diferenciaCompras:c.cuadreLibroDiario.diferencia,diferenciaVentasBase:v.cuadreLibroDiario.diferenciaBase,diferenciaVentasIgv:v.cuadreLibroDiario.diferenciaIgv});
 }
 resultados.honorarios=(await db.query(`SELECT count(*)::int recibos,count(cuenta_por_pagar_id)::int vinculados FROM recibos_honorarios WHERE empresa_id=$1 AND estado<>'ANULADO'`,[empresa])).rows[0];assert.equal(resultados.honorarios.recibos,resultados.honorarios.vinculados);
 resultados.caja=(await db.query(`SELECT (SELECT sum(saldo_actual) FROM cajas_chicas WHERE empresa_id=$1)::text gestion,COALESCE(sum(d.debe-d.haber),0)::text libro FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id JOIN plan_cuentas pc ON pc.id=d.cuenta_id AND pc.empresa_id=d.empresa_id WHERE d.empresa_id=$1 AND pc.codigo='1021' AND (a.estado='CONTABILIZADO' OR a.estado='ANULADO' AND a.asiento_extorno_id IS NOT NULL)`,[empresa])).rows[0];assert.equal(Number(resultados.caja.gestion),Number(resultados.caja.libro));
 resultados.sire=[];for(const tipo of ['COMPRAS','VENTAS'] as const){const r=await conciliadorSireService.conciliarPeriodo(empresa,tipo,'2026-12');assert.equal(r.totalSoloSunat,0);assert.equal(r.totalSoloSistema,0);assert.equal(r.totalDiferencias,0);assert(r.totalCoinciden>500);resultados.sire.push({tipo,coinciden:r.totalCoinciden,lineas:r.lineas.length});}
 const revision=await auditoriaTributariaService.ejecutarDiagnostico(empresa,2026);assert.equal(revision.alertas.filter(a=>a.tipo==='DETRACCION_PENDIENTE').length,6);assert.equal(revision.alertas.filter(a=>a.tipo==='DESCUADRE_REGISTRO').length,0);resultados.tributacion={metricas:revision.resumenMetricas,alertas:revision.alertas.map(a=>({tipo:a.tipo,titulo:a.titulo}))};
 const tc=await previsualizarDiferenciaCambio(empresa,'2026-12',3.8,3.82);assert(tc.partidas.length>0);resultados.tipoCambio={partidas:tc.partidas.length,saldoUsd:tc.partidas.reduce((s,p)=>s+p.saldoUsd,0),huella:tc.huella,fuente:'Cotización manual ficticia de prueba; no se contabiliza en este modo'};
 const esf=await librosEEFFService.generarEstadoSituacionFinanciera(empresa,'2026-12',true);assert.equal(Math.round((esf.totalActivo-esf.totalPasivoYPatrimonio)*100),0);resultados.estadoFinanciero={activo:esf.totalActivo,pasivoPatrimonio:esf.totalPasivoYPatrimonio};
 resultados.planillas=[];for(let m=1;m<=12;m++){const mes=`2026-${String(m).padStart(2,'0')}`,p=await planillaService.obtenerPlanillaPorMes(empresa,mes);assert(p&&p.lineas.length===30);resultados.planillas.push({mes,id:p.id,version:p.version,lineas:p.lineas.length,huella:createHash('sha256').update(JSON.stringify(p.lineas)).digest('hex')});}
 fs.writeFileSync(path.join(carpeta,'auditoria-demo-corregida.json'),JSON.stringify(resultados,null,2));return resultados;
}
async function reportes(){
 cargarFuentesReporte();const e=await empresaRepository.obtenerPorId(empresa);assert(e);const entidad={...e,direccionFiscal:e.domicilioFiscal} as any;
 const guardar=(nombre:string,buffer:Buffer,tipo='pdf')=>{fs.writeFileSync(path.join(carpeta,nombre),buffer);archivosEmpresaService.guardarArchivo(empresa,tipo,nombre,buffer);};
 const trabajadores=await planillaService.listarTrabajadores(empresa);
 for(let m=1;m<=12;m++){
  const periodo=`2026-${String(m).padStart(2,'0')}`,p=await planillaService.obtenerPlanillaPorMes(empresa,periodo);assert(p);
  guardar(`planilla-${periodo}.pdf`,Buffer.from(generarPlanillaMensualPdf(e,p as any).output('arraybuffer')));
  guardar(`planilla-${periodo}.xlsx`,Buffer.from(await generarPlanillaMensualExcel(e,p as any)),'adjuntos');
 }
 const septiembre=await planillaService.obtenerPlanillaPorMes(empresa,'2026-09');assert(septiembre);
 guardar('boletas-2026-09.pdf',generarLoteBoletasPagoPdfBuffer({empresa:e,periodo:'2026-09',boletas:septiembre.lineas.map(l=>mapearBoletaPlanilla(l,trabajadores.find(t=>t.id===l.trabajadorId)))}));
 const c=await compraService.obtenerRegistroCompras(empresa,'2026-08'),v=await ventaService.obtenerRegistroVentas(empresa,'2026-08');
 guardar('registro-compras-2026-08.pdf',Buffer.from(generarReporteEstandarPdfDoc(construirDefinicionRegistroComprasEstandar(entidad,c.comprobantes,'2026-08')).output('arraybuffer')));
 guardar('registro-ventas-2026-08.pdf',Buffer.from(generarReporteEstandarPdfDoc(construirDefinicionRegistroVentasEstandar(entidad,v.comprobantes,'2026-08'),'actual').output('arraybuffer')));
 const diario=await librosEEFFService.generarLibroDiario(empresa,'2026-09');
 guardar('libro-diario-2026-09.pdf',Buffer.from(generarReporteEstandarPdfDoc(construirDefinicionLibroDiarioEstandar(entidad,diario.asientos,'2026-09')).output('arraybuffer')));
 const esf=await librosEEFFService.generarEstadoSituacionFinanciera(empresa,'2026-12');guardar('estado-situacion-2026-12.pdf',Buffer.from(generarReporteEstandarPdfDoc(construirDefinicionEstadoSituacionFinancieraEstandar(entidad,esf,'2026-12')).output('arraybuffer')));
 const pdt=await liquidacionIGVService.calcular(empresa,'2026-09');const filasCasillas=pdt.detalleCalculo.filter(d=>d.casilla).map(d=>({seccion:'Liquidación',casillaTributo:d.casilla!,concepto:d.concepto,montoTributo:d.resultado,enteroSunat:Math.round(d.resultado)}));
 const parametros={empresa:e,periodo:'2026-09',estado:pdt.estado,version:pdt.version,filasCasillas,totalDeudaIgv:pdt.igvPorPagar,nuevoSaldoFavorIgv:pdt.nuevoSaldoAFavor,pagoCuentaRenta:pdt.pagoCuentaRenta,totalPagarSunat:pdt.totalTributosPorPagar};
 const oficiales=resolverCasillasOficialesPdt621(parametros);
 for(const [clave,monto] of Object.entries(pdt.casillas)){const codigo=clave.match(/^c(\d{3})_/);if(codigo&&('cas'+codigo[1]) in oficiales)(oficiales as any)['cas'+codigo[1]]=monto;}
 oficiales.cas312=pdt.casillas.c302_pagoACuentaDeterminadoRenta;oficiales.cas324=pdt.pagoCuentaRenta;oficiales.totalDeudaGeneral=pdt.totalTributosPorPagar;
 guardar('pdt-preliminar-2026-09.pdf',Buffer.from(generarResumenPdt621OficialPdfDoc({...parametros,casillasOficiales:oficiales}).output('arraybuffer')));
 return {reportes:30,carpeta};
}
try{
 await actualizarEsquemasInstalacion();await initializeDatabase();
 const administradores=(await db.queryControl("SELECT id FROM usuarios_estudio WHERE is_active AND rol_global='ADMINISTRADOR'")).rows;assert.equal(administradores.length,1);actor=administradores[0].id;
 const empresas=(await empresaRepository.listarPorUsuario(actor)).filter(e=>e.codigoEmpresa==='DEMO1212'&&e.esDemo);assert.equal(empresas.length,1);const e=empresas[0];assert.equal(e.ruc,'20991212001');empresa=e.id;
 await conContextoEmpresa(empresa,actor,async()=>{
  const resultado=modo==='tributos'?await liquidacionIGVService.preliquidar(empresa,'2026-12',actor,'ADMINISTRADOR'):modo==='reparar'?await reparar():modo==='notas'?await ensayarNotas():modo==='reportes'?await reportes():await auditar();
  console.log(JSON.stringify({modo,empresa:e.codigoEmpresa,resultado}));
 });
}catch(error){console.error(sanitizarMensaje(error));process.exitCode=1;}finally{await closeDatabase();}
