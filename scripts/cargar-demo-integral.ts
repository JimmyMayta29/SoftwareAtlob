/**
 * Carga persistente y auditoría de una empresa ficticia de 2026.
 * Requiere la configuración segura de la instalación y PostgreSQL estricto.
 * Conserva un manifiesto de etapas para continuar sin duplicar operaciones.
 * Los fallos funcionales quedan separados del éxito del proceso de carga.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
import {db,initializeDatabase,closeDatabase,conContextoEmpresa} from '../server/config/database';
import {empresaRepository} from '../server/repositories/empresaRepository';
import {anexoService} from '../server/services/anexoService';
import {compraService} from '../server/services/compraService';
import {ventaService} from '../server/services/ventaService';
import {tesoreriaService} from '../server/services/tesoreriaService';
import {asientoService} from '../server/services/asientoService';
import {planillaService} from '../server/services/planillaService';
import {honorariosService} from '../server/services/honorariosService';
import {librosEEFFService} from '../server/services/librosEEFFService';
import {kardexService} from '../server/services/kardexService';
import {activosFijosService} from '../server/services/activosFijosService';
import {cajaChicaService} from '../server/services/cajaChicaService';
import {liquidacionIGVService} from '../server/services/liquidacionIGVService';
import {prorrataIgvService} from '../server/services/prorrataIgvService';
import {djRentaAnualService} from '../server/services/djRentaAnualService';
import {daotService} from '../server/services/daotService';
import {importacionExtractoService} from '../server/services/conciliacion/importacion/importacionExtractoService';
import {matchingService} from '../server/services/conciliacion/matching/matchingService';
import {conciliacionV2Service} from '../server/services/conciliacionV2Service';
import {sireService} from '../server/services/sireService';
import {archivosEmpresaService} from '../server/storage/archivosEmpresa';
import {xmlImportService} from '../server/services/xmlImportService';
import {notaCreditoDebitoService} from '../server/services/notaCreditoDebitoService';
import {backupEmpresaService} from '../server/services/backupEmpresaService';
import {cierreAnualService} from '../server/services/cierreAnualService';
import {pleExportService} from '../server/services/pleExportService';
import {consolidacionMensualService} from '../server/services/consolidacionMensualService';
import {auditoriaTributariaService} from '../server/services/auditoriaTributariaService';
import {generarLoteBoletasPagoPdfBuffer} from '../src/services/reports/formato_estandar/formatoEstandarEngine';
import {mapearBoletaPlanilla} from '../src/components/planillas/mapearBoletaPlanilla';
import {auditoriaRepository} from '../server/repositories/auditoriaRepository';
import {conciliadorSireService} from '../server/services/conciliadorSireService';
import {REGISTRO_DATOS_EMPRESA} from '../server/storage/registroDatosEmpresa';
import {leerFilasEmpresa} from '../server/storage/filasRespaldoEmpresa';
import {sanitizarMensaje} from '../server/utils/seguridadDatos';

const base=path.resolve('build/demo-integral-20261212');
const archivo=path.join(base,'estado-demo.json');
let estado:any={etapas:{},hallazgos:[],metricas:[]};
let bloqueo:number|undefined;const rutaBloqueo=path.join(base,'carga-activa.lock');
const guardar=()=>fs.writeFileSync(archivo,JSON.stringify(estado,null,2));
const ruc=(prefijo:string)=>prefijo+((11-[5,4,3,2,7,6,5,4,3,2].reduce((s,p,i)=>s+p*Number(prefijo[i]),0)%11)%10);
const codigo='DEMO1212';const rucEmpresa=ruc('2099121200');
let actor='',empresa='';
const ejecutar=<T>(accion:()=>Promise<T>)=>conContextoEmpresa(empresa,actor,accion);
async function etapa(nombre:string,accion:()=>Promise<any>){
 if(estado.etapas[nombre])return;
 const inicio=performance.now();
 try{const resultado=await accion();estado.etapas[nombre]={resultado,ms:Math.round(performance.now()-inicio)};guardar();console.log(JSON.stringify({etapa:nombre,estado:'COMPLETA',ms:estado.etapas[nombre].ms}));}
 catch(error){estado.hallazgos.push({etapa:nombre,mensaje:sanitizarMensaje(error)});guardar();throw error;}
}
async function fotoReales(){
 const rutaAntes=path.join(base,'empresas-reales-antes.json');
 const antes=fs.existsSync(rutaAntes)?JSON.parse(fs.readFileSync(rutaAntes,'utf8')):undefined;
 const columnasNuevas:Record<string,string[]>={cajas_chicas:['movimiento_apertura_id'],rendiciones_caja_chica:['asiento_gasto_id'],sire_conciliacion_lineas:['datos_linea','compra_sistema_id','venta_sistema_id','asiento_ajuste_id','asiento_extorno_id']};
 const reales=(await db.queryControl('SELECT id,codigo_empresa FROM empresas WHERE is_active AND NOT es_demo ORDER BY id')).rows;
 const resultado:any={};
 for(const e of reales){resultado[e.id]=await db.withTenantAndEmpresa(actor,e.id,async client=>{
  const filas=await leerFilasEmpresa(client,e.id,REGISTRO_DATOS_EMPRESA.filter(t=>t.ambito==='empresa'&&t.exportar));
  const esquemaAnterior=antes?.[e.id]&&!Object.hasOwn(antes[e.id],'reglas_proveedor_sire');
  return Object.fromEntries([...filas].filter(([tabla,datos])=>{
    if(esquemaAnterior&&tabla==='reglas_proveedor_sire'){assert.equal(datos.length,0,'REGLAS_NUEVAS_EN_EMPRESA_REAL');return false;}return true;
  }).map(([tabla,datos])=>{
    const comparables=esquemaAnterior?datos.map(d=>{const copia={...d};for(const columna of columnasNuevas[tabla]||[]){assert(copia[columna]===null||copia[columna]===undefined||JSON.stringify(copia[columna])==='{}','DATO_NUEVO_EN_EMPRESA_REAL');delete copia[columna];}return copia;}):datos;
    return [tabla,{filas:datos.length,huella:createHash('sha256').update(comparables.map(d=>JSON.stringify(d)).sort().join('\n')).digest('hex')}];
  }));
 });}
 return resultado;
}
async function preparar(){
 const estudio=(await db.queryControl('SELECT tenant_id FROM estudio_configuracion WHERE id=TRUE')).rows[0];
 const administradores=(await db.queryControl("SELECT id FROM usuarios_estudio WHERE is_active AND rol_global='ADMINISTRADOR' ORDER BY created_at")).rows;
 assert.equal(administradores.length,1,'Seleccione un administrador del estudio antes de continuar');actor=administradores[0].id;
 if(!fs.existsSync(path.join(base,'empresas-reales-antes.json')))fs.writeFileSync(path.join(base,'empresas-reales-antes.json'),JSON.stringify(await fotoReales(),null,2));
 if(!estado.empresaId){
  const e=await empresaRepository.crear({tenantId:estudio.tenant_id,usuarioId:actor,ejercicio:2026,codigoEmpresa:codigo,ruc:rucEmpresa,razonSocial:'DEMO OPERACIONES INTEGRALES S.A.C.',nombreComercial:'DEMO INTEGRAL 2026',regimenTributario:'MYPE_TRIBUTARIO',domicilioFiscal:'DIRECCION FICTICIA DE PRUEBAS',contactoEmail:'demo@empresa.invalid',monedaPrincipal:'PEN',metodoInventario:'PERMANENTE'},async()=>{});
  estado.empresaId=e.id;estado.codigo=codigo;estado.ruc=rucEmpresa;estado.razonSocial=e.razonSocial;guardar();
 }
 empresa=estado.empresaId;
 const e=await empresaRepository.obtenerPorId(empresa);assert(e?.esDemo&&e.codigoEmpresa===codigo&&e.ruc===rucEmpresa&&e.tenantId===estudio.tenant_id,'La carga solo admite su empresa demo identificada');
 console.log(JSON.stringify({empresaId:empresa,empresa:e.razonSocial,accion:'DEMO_PERSISTENTE'}));
}
async function maestros(){
 estado.anexos=await anexoService.listar(empresa);
 for(let i=1;i<=24;i++){
  const doc=ruc('209912'+String(1200+i));
  if(!estado.anexos.some((a:any)=>a.numeroDocumento===doc))estado.anexos.push(await anexoService.crear(empresa,{tipoDocumento:'6',numeroDocumento:doc,razonSocial:`CONTRAPARTE DEMO ${String(i).padStart(2,'0')} S.A.C.`,direccion:'DIRECCION FICTICIA',tipoEntidad:'AMBOS',condicionSunat:'HABIDO',estadoSunat:'ACTIVO'}));
 }
 for(let i=1;i<=8;i++){
  const doc=String(99000000+i);
  if(!estado.anexos.some((a:any)=>a.numeroDocumento===doc))estado.anexos.push(await anexoService.crear(empresa,{tipoDocumento:'1',numeroDocumento:doc,razonSocial:`PROFESIONAL DEMO ${i}`,tipoEntidad:'PROVEEDOR',condicionSunat:'HABIDO',estadoSunat:'ACTIVO'}));
 }
 await db.withTenantAndEmpresa(actor,empresa,async c=>{
  for(const codigo of ['ADMINISTRACION','VENTAS','OPERACIONES'])await c.query('INSERT INTO centros_costo(empresa_id,codigo,descripcion) VALUES($1,$2,$2) ON CONFLICT DO NOTHING',[empresa,codigo]);
 });
 guardar();return {anexos:estado.anexos.length};
}
async function apertura(){
 const cuentas=await tesoreriaService.listarCuentas(empresa);
 for(const [tipo,banco,numero,codigo,saldo] of [['BANCO','BANCO DEMO PEN','DEMO-PEN-001','1041',10000000],['CAJA','CAJA DEMO','DEMO-CAJA-001','101',20000]] as const){
  if(!cuentas.some(c=>c.numero===numero))cuentas.push(await tesoreriaService.crearCuenta(empresa,{tipo,banco,numero,moneda:'PEN',cuentaContableCodigo:codigo,saldoInicial:saldo,activa:true}));
 }
 estado.cuentas=cuentas;guardar();
 const existe=(await db.query("SELECT id FROM asientos WHERE empresa_id=$1 AND glosa='APERTURA DEMO INTEGRAL 2026'",[empresa])).rowCount;
 if(!existe)await asientoService.crearAsiento(empresa,{periodoId:'2026-00',subdiarioId:'00',fecha:'2026-01-01',glosa:'APERTURA DEMO INTEGRAL 2026',origen:'APERTURA',contabilizarDirecto:true,detalles:[{linea:1,cuentaId:'1041',debe:10000000,haber:0},{linea:2,cuentaId:'101',debe:20000,haber:0},{linea:3,cuentaId:'5011',debe:0,haber:10020000}]},actor);
 return {cuentas:cuentas.length};
}
async function operaciones(hasta:number){
 const terceros=estado.anexos.filter((a:any)=>a.tipoDocumento==='6');
 const compras=(await db.query("SELECT numero FROM comprobantes_compra WHERE empresa_id=$1 AND serie='FD01'",[empresa])).rows;const ventas=(await db.query("SELECT numero FROM comprobantes_venta WHERE empresa_id=$1 AND serie='FV01'",[empresa])).rows;
 const hechasC=new Set(compras.map((r:any)=>String(r.numero))),hechasV=new Set(ventas.map((r:any)=>String(r.numero)));
 for(let i=1;i<=hasta;i++){
  const mes=`2026-${String((i-1)%12+1).padStart(2,'0')}`,dia=String(2+Math.floor((i-1)/12)%25).padStart(2,'0'),fecha=`${mes}-${dia}`;
  const anexo=terceros[(i-1)%terceros.length];
  const comun={periodoId:mes,fechaEmision:fecha,fechaContable:fecha,fechaVencimiento:`${mes}-28`,tipoComprobante:'01',numero:String(i),moneda:'PEN' as const,formaPago:'CREDITO' as const};
  for(const tipo of ['C','V']){
   const hechos=tipo==='C'?hechasC:hechasV;if(hechos.has(String(i)))continue;
   const centavos=(tipo==='C'?25000:75000)+(i%23)*1000+((i%4)*25),baseGravada=centavos/100,igv=Math.round(centavos*.18)/100,total=(centavos+Math.round(centavos*.18))/100;
   const inicio=performance.now();
   if(tipo==='C')await compraService.registrar(empresa,{...comun,serie:'FD01',proveedorId:anexo.id,baseGravada,igv,total,esServicio:i%3===0,porcentajeAdmin:40,porcentajeVentas:60,glosa:`COMPRA DEMO ${i}`},actor);
   else await ventaService.registrar(empresa,{...comun,serie:'FV01',clienteId:anexo.id,baseGravada,igv,total,glosa:`VENTA DEMO ${i}`},actor);
   estado.metricas.push({tipo,ms:Math.round((performance.now()-inicio)*100)/100});
  }
  if(i%100===0){guardar();console.log(JSON.stringify({avance:i,objetivo:hasta,documentosPrevistos:hasta*2}));}
 }
 guardar();return {compras:hasta,ventas:hasta};
}
async function laboral(){
 let trabajadores=await planillaService.listarTrabajadores(empresa);
 for(let i=1;i<=30;i++){
  const numeroDocumento=String(98000000+i);if(trabajadores.some(t=>t.numeroDocumento===numeroDocumento))continue;
  const cc=i>27,afp=i%2===0;
  const t=await planillaService.crearTrabajador(empresa,{tipoDocumento:'1',numeroDocumento,nombres:`PERSONA ${String(i).padStart(2,'0')}`,apellidos:'DEMO INTEGRAL',fechaIngreso:'2026-01-01',fechaNacimiento:'1990-01-15',cargo:cc?'OPERARIO DEMO':i%3===0?'VENDEDOR DEMO':'ASISTENTE DEMO',regimenLaboral:cc?'CONSTRUCCION':i%3===0?'MYPE_PEQUENA':i%5===0?'MYPE_MICRO':'GENERAL',sueldoBase:cc?100:1800+i*150,tieneAsignacionFamiliar:!cc&&i%4===0,cargasFamiliares:!cc&&i%4===0?1:0,sistemaPensiones:afp?'AFP':'ONP',afpAdministradora:afp?'INTEGRA':undefined,afpTipoComision:'FLUJO',cuspp:afp?`${String(i).padStart(6,'0')}DEMO12`:undefined,centroCosto:i%3===0?'VENTAS':'ADMINISTRACION',activo:true,construccion:cc?{categoria:'OPERARIO',sctrSaludPct:1.2,sctrPensionPct:1.5,sctrSaludProveedor:'ESSALUD',sctrPensionProveedor:'ONP',hijosEscolaridad:1}:undefined},actor);
  trabajadores.push(t);
 }
 for(let m=1;m<=12;m++){
  const mes=`2026-${String(m).padStart(2,'0')}`;let p=await planillaService.obtenerPlanillaPorMes(empresa,mes);
  if(p?.estado==='CONTABILIZADA'||p?.estado==='PAGADA')continue;
  const diasMes=new Date(2026,m,0).getDate();
  p=await planillaService.calcularPlanilla(empresa,mes,mes,actor,trabajadores.map((t,i)=>({trabajadorId:t.id,diasLaborados:t.regimenLaboral==='CONSTRUCCION'?Math.min(26,diasMes-4):30,diasDescanso:t.regimenLaboral==='CONSTRUCCION'?4:undefined,horasExtras25:i%4===0?4:0,horasExtras35:i%7===0?2:0,bonificacionesGravadas:t.regimenLaboral==='CONSTRUCCION'?0:i%5===0?150:0,comisiones:t.regimenLaboral==='CONSTRUCCION'?0:i%3===0?200:0})),p?.version||0);
  p=await planillaService.actualizarRevisionPlanilla(empresa,p.id,p.lineas.map(l=>({id:l.id,revisado:true})),actor,p.version);
  await planillaService.contabilizarPlanilla(empresa,p.id,actor,{versionEsperada:p.version});
  console.log(JSON.stringify({planilla:mes,trabajadores:p.lineas.length,neto:p.totalNeto}));
 }
 return {trabajadores:trabajadores.length,meses:12};
}
async function honorarios(){
 const proveedores=estado.anexos.filter((a:any)=>a.tipoDocumento==='1');
 const existentes=await honorariosService.listarRecibos(empresa);const hechos=new Set(existentes.map((r:any)=>`${r.serie}:${r.numero}`));
 for(let i=1;i<=120;i++){
  if(hechos.has(`E001:${i}`))continue;
  const mes=`2026-${String((i-1)%12+1).padStart(2,'0')}`;
  await honorariosService.registrarRecibo(empresa,{periodoId:mes,proveedorId:proveedores[(i-1)%proveedores.length].id,serie:'E001',numero:String(i),fechaEmision:`${mes}-15`,importeBruto:i%3===0?1200:2400,glosa:`SERVICIO PROFESIONAL DEMO ${i}`},actor);
 }
 return {recibos:120};
}
async function balance(){
 const e=await librosEEFFService.generarEstadoSituacionFinanciera(empresa,'2026-12',true);
 const b=await librosEEFFService.generarBalanceComprobacion(empresa,'2026-12',true);
 fs.writeFileSync(path.join(base,'balance-demo.json'),JSON.stringify({situacion:e,comprobacion:b},null,2));return {generado:true};
}
async function medir(nombre:string){
 const resultados:any={};
 for(const [prueba,accion] of Object.entries({balance:()=>librosEEFFService.generarBalanceComprobacion(empresa,'2026-12',true),situacion:()=>librosEEFFService.generarEstadoSituacionFinanciera(empresa,'2026-12',true),resultados:()=>librosEEFFService.generarEstadoResultados(empresa,'2026-12',true),diario:()=>librosEEFFService.generarLibroDiario(empresa,'2026-12')})){
  const tiempos:number[]=[];for(let i=0;i<10;i++){const t=performance.now();await accion();tiempos.push(Math.round((performance.now()-t)*100)/100);}tiempos.sort((a,b)=>a-b);resultados[prueba]={muestras:tiempos,p50:tiempos[4],p95:tiempos[9]};
 }
 estado.mediciones??={};estado.mediciones[nombre]=resultados;guardar();return resultados;
}
async function extractos(){
 const banco=estado.cuentas.find((c:any)=>c.tipo==='BANCO');let saldo=1000000000;const resumenes:any[]=[];
 const movimientos=(await db.query('SELECT id,fecha::text,tipo,importe,numero_operacion,glosa FROM movimientos_tesoreria WHERE empresa_id=$1 AND cuenta_financiera_id=$2 ORDER BY fecha,numero_operacion,id',[empresa,banco.id])).rows;
 for(let m=1;m<=12;m++){
  const periodo=`2026-${String(m).padStart(2,'0')}`,inicial=saldo;const filas=['Fecha,Descripción operación,Nro. operación,Monto,Saldo'];
  for(const mov of movimientos.filter((r:any)=>r.fecha.startsWith(periodo))){const cents=Math.round(Number(mov.importe)*100)*(mov.tipo==='INGRESO'?1:-1);saldo+=cents;filas.push([mov.fecha.split('-').reverse().join('/'),`OPERACION DEMO ${mov.tipo}`,mov.numero_operacion,(cents/100).toFixed(2),(saldo/100).toFixed(2)].join(','));}
  if(filas.length===1)continue;
  const nombreArchivo=`extracto-DEMO-${periodo}.csv`;
  const existentes=await importacionExtractoService.listarImportaciones(empresa,banco.id);
  if(!existentes.some(e=>e.periodo===periodo))await importacionExtractoService.confirmarImportacion(empresa,{cuentaFinancieraId:banco.id,periodo,perfilCodigo:'BCP_ESTANDAR',nombreArchivo,contentType:'text/csv',contenidoBase64:Buffer.from(filas.join('\r\n')+'\r\n').toString('base64'),saldoInicialDeclarado:inicial/100,saldoFinalDeclarado:saldo/100},actor);
  const match=await matchingService.ejecutarMatching(empresa,actor,{cuentaFinancieraId:banco.id,periodo,limpiarSugerenciasPrevias:true,toleranciaDias:0,toleranciaMonto:0});
  resumenes.push({periodo,filas:filas.length-1,autoConciliados:match.autoConciliados,sugeridos:match.sugeridos,resumen:await conciliacionV2Service.obtenerResumenConciliacion(empresa,banco.id,periodo)});
 }
 fs.writeFileSync(path.join(base,'extractos-demo.json'),JSON.stringify(resumenes,null,2));return resumenes.map(r=>({periodo:r.periodo,filas:r.filas,autoConciliados:r.autoConciliados,sugeridos:r.sugeridos}));
}
async function propuestas(){
 const resultados:any[]=[];
 for(const tipo of ['COMPRAS','VENTAS'] as const){
  const periodo='2026-12';
  const tabla=tipo==='COMPRAS'?'comprobantes_compra':'comprobantes_venta',campo=tipo==='COMPRAS'?'proveedor_id':'cliente_id';
  const docs=(await db.query(`SELECT c.*,a.numero_documento,a.razon_social FROM ${tabla} c JOIN anexos a ON a.id=c.${campo} AND a.empresa_id=c.empresa_id WHERE c.empresa_id=$1 AND to_char(c.fecha_contable,'YYYY-MM')=$2 ORDER BY c.serie,c.numero`,[empresa,periodo])).rows;
  const contenido=docs.map((d:any)=>[tipo==='COMPRAS'?d.numero_documento:rucEmpresa,tipo==='COMPRAS'?d.razon_social:'DEMO OPERACIONES INTEGRALES S.A.C.','01',d.serie,d.numero,String(d.fecha_emision instanceof Date?d.fecha_emision.toISOString().slice(0,10):d.fecha_emision).split('-').reverse().join('/'),'','6',tipo==='COMPRAS'?rucEmpresa:d.numero_documento,tipo==='COMPRAS'?'DEMO OPERACIONES INTEGRALES S.A.C.':d.razon_social,d.base_gravada,d.igv,'0','0',d.total,d.moneda,String(d.tipo_cambio),'0','','','1'].join('|')+'|').join('\r\n');
  const p=await sireService.importarPropuestaManual(empresa,tipo,periodo,Buffer.from(contenido),`propuesta-DEMO-${tipo}-${periodo}.txt`,actor);resultados.push({tipo,registros:p.totalRegistros});
 }
 return resultados;
}
async function conciliarSire(){
 await propuestas();const resultados:any[]=[];
 for(const tipo of ['COMPRAS','VENTAS'] as const)resultados.push({tipo,resumen:await conciliadorSireService.conciliarPeriodo(empresa,tipo,'2026-12')});
 fs.writeFileSync(path.join(base,'conciliacion-sire-demo.json'),JSON.stringify(resultados,null,2));return {tipos:resultados.length};
}
async function exportaciones(){
 const trabajadores=await planillaService.listarTrabajadores(empresa);let archivos=0;
 for(let m=1;m<=12;m++){
  const mes=`2026-${String(m).padStart(2,'0')}`,p=await planillaService.obtenerPlanillaPorMes(empresa,mes);assert(p);
  const exp=await planillaService.exportarPlame(empresa,p.id,actor,'ADMINISTRADOR',p.version);
  fs.writeFileSync(path.join(base,exp.nombreArchivoZip),Buffer.from(exp.zipBase64,'base64'));
  archivosEmpresaService.guardarArchivo(empresa,'adjuntos',exp.nombreArchivoZip,Buffer.from(exp.zipBase64,'base64'));
  for(const a of Object.values(exp.archivosDetalle) as any[])if(a.contenido)archivosEmpresaService.guardarArchivo(empresa,'txt',a.nombre,Buffer.from(a.contenido,'latin1'));archivos++;
  for(const l of p.lineas)await planillaService.consultarBoletaPago(empresa,p.id,l.trabajadorId,actor);
  const pdf=generarLoteBoletasPagoPdfBuffer({empresa:{ruc:rucEmpresa,razonSocial:'DEMO OPERACIONES INTEGRALES S.A.C.'},periodo:mes,boletas:p.lineas.map(l=>mapearBoletaPlanilla(l,trabajadores.find(t=>t.id===l.trabajadorId)))});
  assert(pdf.subarray(0,5).toString()==='%PDF-');archivosEmpresaService.guardarArchivo(empresa,'pdf',`boletas-DEMO-${mes}.pdf`,pdf);
  fs.writeFileSync(path.join(base,`boletas-DEMO-${mes}.pdf`),pdf);
 }
 const tr=await planillaService.exportarTRegistro(empresa,actor);fs.writeFileSync(path.join(base,'tregistro-demo.json'),JSON.stringify(tr,null,2));
 archivosEmpresaService.guardarArchivo(empresa,'adjuntos',tr.nombreArchivoZip,Buffer.from(tr.zipBase64,'base64'));
 for(const a of Object.values(tr.archivosDetalle) as any[])archivosEmpresaService.guardarArchivo(empresa,'txt',a.nombre,Buffer.from(a.contenido,'latin1'));
 return {plame:archivos,boletas:360,tregistro:true};
}
async function auditar(){
 const salida:any={fecha:new Date().toISOString(),empresaId:empresa,pruebas:[],tablas:{}};
 const comprobar=async(nombre:string,accion:()=>Promise<any>)=>{try{const resultado=await accion();salida.pruebas.push({nombre,estado:'APROBADO',resultado});}catch(e){salida.pruebas.push({nombre,estado:'FALLO',mensaje:sanitizarMensaje(e)});}};
 salida.almacenamiento=(await db.query('SELECT current_database() base,pg_database_size(current_database())::text bytes')).rows[0];
 await comprobar('Conciliacion SIRE lee comprobantes persistentes',async()=>{const resultados:any[]=[];for(const tipo of ['COMPRAS','VENTAS'] as const){const tabla=tipo==='COMPRAS'?'comprobantes_compra':'comprobantes_venta',esperados=Number((await db.query(`SELECT count(*) n FROM ${tabla} WHERE empresa_id=$1 AND to_char(fecha_contable,'YYYY-MM')='2026-12'`,[empresa])).rows[0].n),r=await conciliadorSireService.conciliarPeriodo(empresa,tipo,'2026-12');assert.equal(r.totalCoinciden,esperados,`${tipo}: ${esperados} comprobantes persistidos y propuesta identica; coincidencias=${r.totalCoinciden}`);resultados.push({tipo,esperados,coinciden:r.totalCoinciden});}return resultados;});
 await comprobar('Caja chica contra libro contable',async()=>{const gestion=Number((await db.query('SELECT COALESCE(sum(saldo_actual),0) saldo FROM cajas_chicas WHERE empresa_id=$1',[empresa])).rows[0].saldo),libro=Number((await db.query("SELECT COALESCE(sum(d.debe-d.haber),0) saldo FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id JOIN plan_cuentas p ON p.id=d.cuenta_id AND p.empresa_id=d.empresa_id WHERE d.empresa_id=$1 AND p.codigo='1021' AND a.estado='CONTABILIZADO'",[empresa])).rows[0].saldo);assert.equal(gestion,libro,'Gestion caja chica='+gestion+', libro 1021='+libro+'; falta vincular financiacion y rendiciones');return {gestion,libro};});
 await comprobar('Partida doble por asiento',async()=>{const r=await db.query("SELECT a.id FROM asientos a JOIN asiento_detalle d ON d.asiento_id=a.id AND d.empresa_id=a.empresa_id WHERE a.empresa_id=$1 AND a.estado='CONTABILIZADO' GROUP BY a.id HAVING SUM(d.debe)<>SUM(d.haber)",[empresa]);assert.equal(r.rowCount,0);return {descuadres:0};});
 await comprobar('Ecuacion del estado financiero',async()=>{const e=await librosEEFFService.generarEstadoSituacionFinanciera(empresa,'2026-12',true);assert.equal(Math.round(e.totalActivo*100),Math.round(e.totalPasivoYPatrimonio*100));return {activo:e.totalActivo,pasivoYPatrimonio:e.totalPasivoYPatrimonio};});
 await comprobar('Inventario contra libro contable',async()=>{const r=(await db.query("SELECT (SELECT COALESCE(sum(costo_total_valorado),0) FROM articulos_kardex WHERE empresa_id=$1)::text inventario,(SELECT COALESCE(sum(d.debe-d.haber),0) FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id JOIN plan_cuentas p ON p.id=d.cuenta_id AND p.empresa_id=d.empresa_id WHERE d.empresa_id=$1 AND a.estado='CONTABILIZADO' AND p.codigo='20111')::text libro",[empresa])).rows[0];assert.equal(Number(r.inventario),Number(r.libro));return r;});
 await comprobar('Banco contra movimientos y libro',async()=>{const banco=estado.cuentas.find((c:any)=>c.tipo==='BANCO');const r=(await db.query("SELECT f.saldo_actual::text saldo,(f.saldo_inicial+COALESCE((SELECT sum(CASE WHEN m.tipo='INGRESO' THEN m.importe ELSE -m.importe END) FROM movimientos_tesoreria m WHERE m.empresa_id=f.empresa_id AND m.cuenta_financiera_id=f.id AND m.estado<>'ANULADO'),0))::text movimientos,(SELECT COALESCE(sum(d.debe-d.haber),0) FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id JOIN plan_cuentas p ON p.id=d.cuenta_id AND p.empresa_id=d.empresa_id WHERE d.empresa_id=f.empresa_id AND a.estado='CONTABILIZADO' AND p.codigo=f.cuenta_contable_codigo)::text libro FROM cuentas_financieras f WHERE f.empresa_id=$1 AND f.id=$2",[empresa,banco.id])).rows[0];assert.equal(Number(r.saldo),Number(r.movimientos));assert.equal(Number(r.saldo),Number(r.libro));return r;});
 await comprobar('Cartera contra aplicaciones',async()=>{const resultado:any={};for(const [cartera,aplicaciones,fk] of [['cuentas_por_pagar','aplicaciones_pago','cuenta_por_pagar_id'],['cuentas_por_cobrar','aplicaciones_cobranza','cuenta_por_cobrar_id']]){const r=await db.query(`SELECT count(*)::int diferencias FROM ${cartera} c WHERE c.empresa_id=$1 AND c.saldo<>c.importe_original-COALESCE((SELECT sum(a.importe_aplicado) FROM ${aplicaciones} a WHERE a.${fk}=c.id AND a.empresa_id=c.empresa_id),0)`,[empresa]);assert.equal(r.rows[0].diferencias,0);resultado[cartera]=r.rows[0];}return resultado;});
 await comprobar('Documentos y asientos vinculados',async()=>{for(const tabla of ['comprobantes_compra','comprobantes_venta','recibos_honorarios']){const r=await db.query(`SELECT count(*)::int n FROM ${tabla} c LEFT JOIN asientos a ON a.id=c.asiento_id AND a.empresa_id=c.empresa_id WHERE c.empresa_id=$1 AND a.id IS NULL`,[empresa]);assert.equal(r.rows[0].n,0,tabla);}return {huerfanos:0};});
 await comprobar('Honorarios vinculados a cartera persistente',async()=>{const r=await db.query('SELECT count(*)::int n FROM recibos_honorarios r LEFT JOIN cuentas_por_pagar c ON c.id=r.cuenta_por_pagar_id AND c.empresa_id=r.empresa_id WHERE r.empresa_id=$1 AND c.id IS NULL',[empresa]);assert.equal(r.rows[0].n,0,'Recibos sin cuenta por pagar persistente');return {sinVinculo:0};});
 await comprobar('Revision tributaria detecta detracciones pendientes',async()=>{const pendientes=Number((await db.query("SELECT count(*) n FROM detracciones WHERE empresa_id=$1 AND estado='PENDIENTE'",[empresa])).rows[0].n);const diagnostico=await auditoriaTributariaService.ejecutarDiagnostico(empresa,2026);const detectadas=diagnostico.alertas.filter(a=>a.tipo==='DETRACCION_PENDIENTE').length;assert.equal(detectadas,pendientes,`Detracciones pendientes persistidas=${pendientes}, detectadas=${detectadas}`);return {pendientes,detectadas};});
 await comprobar('Libro y saldos persistidos',async()=>{await librosEEFFService.reconstruirSaldosMensuales(empresa,'2026-12');const r=await librosEEFFService.verificarIntegridadSaldosContraDiario(empresa,'2026-12');assert(r.integro,JSON.stringify(r.inconsistencias));return r;});
 await comprobar('Estados y hoja de trabajo',async()=>{const resultados=await librosEEFFService.generarEstadoResultados(empresa,'2026-12',true),flujo=await librosEEFFService.generarEstadoFlujoEfectivo(empresa,'2026-12',true),hoja=await librosEEFFService.generarHojaTrabajo10Columnas(empresa,'2026-12');fs.writeFileSync(path.join(base,'reportes-finales.json'),JSON.stringify({resultados,flujo,hoja},null,2));assert(hoja.controlesCuadre.todoCuadrado,JSON.stringify(hoja.controlesCuadre.alertas));return {generados:3,cuadreHoja:true};});
 await comprobar('Propuesta de cierre anual',async()=>{const propuesta=await cierreAnualService.simularCierreAnual(empresa,2026);fs.writeFileSync(path.join(base,'cierre-anual-demo.json'),JSON.stringify(propuesta,null,2));assert(propuesta.asientos.every(a=>a.cuadrado));return {asientosPropuestos:propuesta.asientos.length,ejecutado:false};});
 await comprobar('Libros electronicos',async()=>{const resultado:any[]=[];for(const codigo of ['050100','080100','140100','010200']){const libro=await pleExportService.exportarLibro(empresa,'2026-12',codigo,rucEmpresa,actor,{esOficial:false});assert(libro.validacionesSuperadas,JSON.stringify(libro.detalleValidaciones));resultado.push({codigo,libro});}fs.writeFileSync(path.join(base,'libros-electronicos-demo.json'),JSON.stringify(resultado,null,2));return {libros:resultado.length};});
 await comprobar('Planillas guardadas',async()=>{for(let m=1;m<=12;m++){const p=await planillaService.obtenerPlanillaPorMes(empresa,`2026-${String(m).padStart(2,'0')}`);assert(p);assert.equal(p.lineas.length,30);assert.equal(p.estado,'CONTABILIZADA');assert(Math.abs(p.lineas.reduce((s,l)=>s+l.netoPagar,0)-p.totalNeto)<.011);}return {meses:12,lineas:360};});
 await comprobar('Duplicado rechazado sin escrituras',async()=>{const q=()=>db.query('SELECT count(*)::int n FROM comprobantes_venta WHERE empresa_id=$1',[empresa]);const antes=(await q()).rows[0].n;await assert.rejects(()=>ventaService.registrar(empresa,{periodoId:'2026-01',fechaEmision:'2026-01-02',fechaContable:'2026-01-02',fechaVencimiento:'2026-01-28',tipoComprobante:'01',serie:'FV01',numero:'1',clienteId:estado.anexos[0].id,baseGravada:760.25,igv:136.85,total:897.1,formaPago:'CREDITO'},actor));assert.equal((await q()).rows[0].n,antes);return {rechazado:true};});
 await comprobar('Sobrepago rechazado atomicamente',async()=>{const banco=estado.cuentas.find((c:any)=>c.tipo==='BANCO'),doc=(await db.query("SELECT id,saldo FROM cuentas_por_pagar WHERE empresa_id=$1 AND moneda='PEN' AND saldo>0 ORDER BY id LIMIT 1",[empresa])).rows[0];assert(doc);const contar=async()=>JSON.stringify((await db.query('SELECT (SELECT count(*) FROM movimientos_tesoreria WHERE empresa_id=$1) movimientos,(SELECT count(*) FROM asientos WHERE empresa_id=$1) asientos,(SELECT count(*) FROM aplicaciones_pago WHERE empresa_id=$1) aplicaciones',[empresa])).rows);const antes=await contar();const monto=Math.round((Number(doc.saldo)+.01)*100)/100;await assert.rejects(()=>tesoreriaService.registrarMovimiento(empresa,{periodoId:'2026-12',cuentaFinancieraId:banco.id,fecha:'2026-12-28',tipo:'EGRESO',medioPago:'003',numeroOperacion:'DEMO-RECHAZO-SOBREPAGO',moneda:'PEN',tipoCambio:1,importe:monto,glosa:'PRUEBA DEMO DE RECHAZO',aplicaciones:[{documentoId:doc.id,importeAplicado:monto}]},actor),/SALDO_INSUFICIENTE/);assert.equal(await contar(),antes);return {rechazado:true,filasSinCambios:true};});
 await comprobar('Inventario sin saldos negativos',async()=>{assert.equal((await db.query('SELECT count(*)::int n FROM movimientos_kardex WHERE empresa_id=$1 AND (saldo_cantidad<0 OR saldo_costo_total<0)',[empresa])).rows[0].n,0);const producto=(await kardexService.listarProductos(empresa)).find(p=>p.codigoProducto==='DEMO-SIN-STOCK') ?? await kardexService.registrarProducto(empresa,{codigoProducto:'DEMO-SIN-STOCK',descripcion:'CONTROL DE RECHAZO SIN EXISTENCIAS DEMO',unidadMedidaSUNAT:'NIU',tipoExistenciaSUNAT:'01',cuentaExistenciasPCGE:'20111',cuentaCostoVentasPCGE:'69111'});const antes=(await db.query('SELECT count(*)::int n FROM movimientos_kardex WHERE empresa_id=$1',[empresa])).rows[0].n;await assert.rejects(()=>kardexService.registrarMovimiento(empresa,{productoId:producto.id,periodo:'2026-12',fecha:'2026-12-28',tipoOperacionSUNAT:'10',cantidad:1,glosa:'PRUEBA DE RECHAZO DEMO'},actor),/STOCK|SALDO|EXISTENCIA/i);assert.equal((await db.query('SELECT count(*)::int n FROM movimientos_kardex WHERE empresa_id=$1',[empresa])).rows[0].n,antes);return {rechazado:true,saldosNegativos:0};});
 for(const t of REGISTRO_DATOS_EMPRESA.filter(t=>t.ambito==='empresa')){
  if(t.columnaEmpresa==='empresa_id')salida.tablas[t.tabla]=(await db.query(`SELECT count(*)::int n FROM "${t.tabla}" WHERE empresa_id=$1`,[empresa])).rows[0].n;
  else if(t.empresaDesde)salida.tablas[t.tabla]=(await db.query(`SELECT count(*)::int n FROM "${t.tabla}" c JOIN "${t.empresaDesde.tabla}" p ON c."${t.empresaDesde.columna}"=p.id WHERE p.empresa_id=$1`,[empresa])).rows[0].n;
 }
 fs.writeFileSync(path.join(base,'auditoria-demo.json'),JSON.stringify(salida,null,2));return {tablas:Object.keys(salida.tablas).length,pruebas:salida.pruebas.map((p:any)=>({nombre:p.nombre,estado:p.estado,mensaje:p.mensaje})),almacenamiento:salida.almacenamiento};
}
async function persistencia(){
 const seleccion=new Set(['comprobantes_compra','comprobantes_venta','recibos_honorarios','asientos','asiento_detalle','cuentas_por_pagar','cuentas_por_cobrar','movimientos_tesoreria','trabajadores','planillas','planilla_lineas','movimientos_kardex','activos_fijos','extractos_bancarios','extracto_lineas']);
 const leidas=await db.withTenantAndEmpresa(actor,empresa,c=>leerFilasEmpresa(c,empresa,REGISTRO_DATOS_EMPRESA.filter(t=>seleccion.has(t.tabla))));
 const filas:any={};for(const [tabla,r] of leidas){r.sort((a,b)=>String(a.id).localeCompare(String(b.id)));filas[tabla]={filas:r.length,sha256:createHash('sha256').update(JSON.stringify(r)).digest('hex')};}
 const archivo=path.join(base,'persistencia-demo.json');if(fs.existsSync(archivo)){assert.deepEqual(filas,JSON.parse(fs.readFileSync(archivo,'utf8')));fs.writeFileSync(path.join(base,'persistencia-confirmada.json'),JSON.stringify({confirmada:true,procesoNuevo:process.pid,tablas:Object.keys(filas).length,fecha:new Date().toISOString()},null,2));return {persistenciaConfirmada:true,tablas:Object.keys(filas).length};}
 fs.writeFileSync(archivo,JSON.stringify(filas,null,2));return {instantaneaCreada:true,tablas:Object.keys(filas).length};
}
async function respaldo(){
 const b=await backupEmpresaService.generarBackupZip(empresa,'MANUAL',actor);assert(b.archivoZipBuffer);
 const v=backupEmpresaService.verificarIntegridadBackup(b.archivoZipBuffer);assert(v.valida);assert(!Object.keys(v.manifest.archivos).some(k=>/usuarios_estudio|usuario_empresa|sunat_conexiones/.test(k)));
 fs.writeFileSync(path.join(base,'respaldo-demo-resultado.json'),JSON.stringify({integridad:true,bytes:b.archivoZipBuffer.length,archivos:Object.keys(v.manifest.archivos).length,excluyeCredencialesYUsuarios:true},null,2));return {integridad:true,bytes:b.archivoZipBuffer.length};
}
async function cobranzasPagos(){
 const banco=estado.cuentas.find((c:any)=>c.tipo==='BANCO');
 const existentes=new Set((await db.query("SELECT numero_operacion FROM movimientos_tesoreria WHERE empresa_id=$1 AND numero_operacion LIKE 'DEMO-%'",[empresa])).rows.map((r:any)=>r.numero_operacion));
 for(const [tipo,tabla] of [['EGRESO','cuentas_por_pagar'],['INGRESO','cuentas_por_cobrar']] as const){
  const campoAnexo=tipo==='EGRESO'?'proveedor_id':'cliente_id';
  const filas=(await db.query(`SELECT c.id,c.saldo,c.importe_original,c.fecha_emision::text,c.${campoAnexo} anexo_id FROM ${tabla} c WHERE c.empresa_id=$1 AND c.moneda='PEN' AND c.importe_original>0 ORDER BY EXTRACT(DAY FROM c.fecha_emision),c.id LIMIT 500`,[empresa])).rows;
  for(const [i,c] of filas.entries()){
   const op=`DEMO-${tipo==='EGRESO'?'P':'C'}-${c.id}`;if(existentes.has(op))continue;
   const importe=Math.round(Number(c.importe_original)*100*(i%2===0?1:.5))/100;if(importe>Number(c.saldo))continue;
   const fecha=c.fecha_emision.slice(0,8)+'28';
   await tesoreriaService.registrarMovimiento(empresa,{periodoId:fecha.slice(0,7),cuentaFinancieraId:banco.id,fecha,tipo,medioPago:'003',numeroOperacion:op,anexoId:c.anexo_id,moneda:'PEN',importe,glosa:`${tipo==='EGRESO'?'PAGO':'COBRO'} DEMO ${i+1}`,aplicaciones:[{documentoId:c.id,importeAplicado:importe}]},actor);
  }
 }
 return {movimientos:(await db.query('SELECT count(*)::int n FROM movimientos_tesoreria WHERE empresa_id=$1',[empresa])).rows[0].n};
}
async function inventario(){
 let productos=await kardexService.listarProductos(empresa);
 for(let i=1;i<=20;i++){const codigoProducto=`DEMO-P${String(i).padStart(2,'0')}`;if(!productos.some(p=>p.codigoProducto===codigoProducto))productos.push(await kardexService.registrarProducto(empresa,{codigoProducto,descripcion:`INSUMO DEMO ${i}`,unidadMedidaSUNAT:'KGM',tipoExistenciaSUNAT:'01',cuentaExistenciasPCGE:'20111',cuentaCostoVentasPCGE:'69111'}));}
 const movimientos=(await db.query("SELECT serie_comprobante,numero_comprobante,tipo_operacion_sunat FROM movimientos_kardex WHERE empresa_id=$1",[empresa])).rows;
 const hechos=new Set(movimientos.map((m:any)=>`${m.serie_comprobante}:${m.numero_comprobante}:${m.tipo_operacion_sunat}`));
 const facturas=(await db.query("SELECT * FROM (SELECT 'C' tipo,serie,numero,fecha_contable::text fecha,base_gravada FROM comprobantes_compra WHERE empresa_id=$1 AND serie='FD01' UNION ALL SELECT 'V',serie,numero,fecha_contable::text,base_gravada FROM comprobantes_venta WHERE empresa_id=$1 AND serie='FV01') f ORDER BY fecha,tipo,numero::int",[empresa])).rows;
 for(const f of facturas){const indice=Number(f.numero);if(indice%3===0)continue;const operacion=f.tipo==='C'?'02':'01';const clave=`${f.serie}:${f.numero}:${operacion}`;if(hechos.has(clave))continue;
  const producto=productos[(indice-1)%productos.length];
  await kardexService.registrarMovimiento(empresa,{productoId:producto.id,periodo:f.fecha.slice(0,7),fecha:f.fecha,tipoOperacionSUNAT:operacion,tipoComprobanteSUNAT:'01',serieComprobante:f.serie,numeroComprobante:f.numero,cantidad:f.tipo==='C'?1:.5,costoUnitario:f.tipo==='C'?Number(f.base_gravada):undefined,glosa:`MOVIMIENTO VINCULADO A ${f.serie}-${f.numero} DEMO`},actor);
 }
 for(let m=1;m<=12;m++){const mes=`2026-${String(m).padStart(2,'0')}`;if(!facturas.some((f:any)=>f.tipo==='V'&&f.fecha.startsWith(mes)&&Number(f.numero)%3!==0))continue;await etapa(`costo-ventas-${mes}`,()=>kardexService.generarAsientoCostoVentas(empresa,mes,actor));}
 return {productos:productos.length,movimientos:facturas.filter((f:any)=>Number(f.numero)%3!==0).length};
}
async function activos(){
 let activos=await activosFijosService.listarActivos(empresa);
 for(let i=1;i<=5;i++){
  const codigoActivo=`DEMO-AF${i}`;if(activos.some(a=>a.codigoActivo===codigoActivo))continue;
  const valor=10000+i*2000;
  if(!(await db.query("SELECT id FROM comprobantes_compra WHERE empresa_id=$1 AND serie='FA01' AND numero=$2",[empresa,String(i)])).rowCount)await compraService.registrar(empresa,{periodoId:'2026-01',fechaEmision:'2026-01-02',fechaContable:'2026-01-02',fechaVencimiento:'2026-01-28',tipoComprobante:'01',serie:'FA01',numero:String(i),proveedorId:estado.anexos[i].id,baseGravada:valor,igv:valor*.18,total:valor*1.18,formaPago:'CREDITO',esActivo:true,glosa:`ADQUISICION ${codigoActivo} DEMO`},actor);
  activos.push(await activosFijosService.registrarActivo(empresa,{codigoActivo,descripcion:`MAQUINARIA DEMO ${i}`,categoria:'MAQUINARIA',fechaAdquisicion:'2026-01-02',fechaInicioUso:'2026-01-02',valorAdquisicion:valor,vidaUtilMesesFinanciera:120,tasaDepreciacionTributariaAnual:10,centroCosto:'OPERACIONES'}));
 }
 for(let m=1;m<=12;m++){const mes=`2026-${String(m).padStart(2,'0')}`;await etapa(`depreciacion-${mes}`,()=>activosFijosService.generarAsientoDepreciacion(empresa,mes,actor));}
 return {activos:activos.length};
}
async function beneficios(){
 await planillaService.listarTrabajadores(empresa);await planillaService.obtenerPlanillaPorMes(empresa,'2026-12');
 for(const p of ['2026-07','2026-12'])await etapa(`gratificacion-${p}`,async()=>{await planillaService.calcularGratificaciones(empresa,p,actor);return planillaService.contabilizarGratificaciones(empresa,p,actor);});
 for(const p of ['2026-05','2026-11'])await etapa(`cts-${p}`,async()=>{await planillaService.calcularCts(empresa,p,actor);return planillaService.contabilizarCts(empresa,p,actor);});
 return {gratificaciones:2,cts:2};
}
async function cajaChica(){
 const banco=estado.cuentas.find((c:any)=>c.tipo==='BANCO');let caja=(await cajaChicaService.listarCajas(empresa)).find(c=>c.nombre==='FONDO DEMO OPERACIONES');
 if(!caja)caja=await cajaChicaService.abrirFondo(empresa,{nombre:'FONDO DEMO OPERACIONES',cuentaFinancieraId:banco.id,montoFondo:3000,periodoId:'2026-12'},actor);
 if(!(await cajaChicaService.listarRendiciones(empresa,caja.id)).length){
  const rendicion=await cajaChicaService.registrarRendicion(empresa,caja.id,{fecha:'2026-12-10',totalRendido:500,glosa:'MOVILIDAD Y GASTOS MENORES DEMO'},actor);
  await cajaChicaService.reponerFondo(empresa,rendicion.id,'2026-12',actor,'2026-12-11');
  await cajaChicaService.registrarRendicion(empresa,caja.id,{fecha:'2026-12-12',totalRendido:150,glosa:'RENDICION DEMO PENDIENTE DE REVISION'},actor);
 }
 return {cajaId:caja.id};
}
async function tributario(){
 for(let m=1;m<=12;m++)await liquidacionIGVService.calcular(empresa,`2026-${String(m).padStart(2,'0')}`);
 await prorrataIgvService.calcularProrrata(empresa,'2026-12');
 await liquidacionIGVService.preliquidar(empresa,'2026-12',actor,'ADMINISTRADOR');
 await djRentaAnualService.calcularDjAnual(empresa,2026);
 const daot=await daotService.procesarDaot(empresa,2026);fs.writeFileSync(path.join(base,'daot-demo.json'),JSON.stringify(daot,null,2));
 for(let m=1;m<=12;m++)await consolidacionMensualService.calcular(empresa,`2026-${String(m).padStart(2,'0')}`,actor);
 const diagnostico=await auditoriaTributariaService.ejecutarDiagnostico(empresa,2026);fs.writeFileSync(path.join(base,'revision-tributaria-demo.json'),JSON.stringify(diagnostico,null,2));
 return {periodos:12,declaraciones:'BORRADORES LOCALES'};
}
async function casosEspeciales(){
 for(let m=1;m<=12;m++){
  const mes=`2026-${String(m).padStart(2,'0')}`;
  const comun={periodoId:mes,fechaEmision:`${mes}-20`,fechaContable:`${mes}-20`,fechaVencimiento:`${mes}-28`,tipoComprobante:'01',numero:String(m),moneda:'USD' as const,tipoCambio:3.75,baseGravada:1000,igv:180,total:1180,formaPago:'CREDITO' as const,glosa:'OPERACION DEMO USD CON TC MANUAL FICTICIO'};
  if(!(await db.query("SELECT id FROM comprobantes_compra WHERE empresa_id=$1 AND serie='FU01' AND numero=$2",[empresa,String(m)])).rowCount)await compraService.registrar(empresa,{...comun,serie:'FU01',proveedorId:estado.anexos[m].id,esServicio:true},actor);
  if(!(await db.query("SELECT id FROM comprobantes_venta WHERE empresa_id=$1 AND serie='FU02' AND numero=$2",[empresa,String(m)])).rowCount)await ventaService.registrar(empresa,{...comun,serie:'FU02',clienteId:estado.anexos[m].id},actor);
 }
 for(let i=1;i<=6;i++){
  if((await db.query("SELECT id FROM comprobantes_compra WHERE empresa_id=$1 AND serie='FD02' AND numero=$2",[empresa,String(i)])).rowCount)continue;
  await compraService.registrar(empresa,{periodoId:'2026-12',fechaEmision:'2026-12-20',fechaContable:'2026-12-20',fechaVencimiento:'2026-12-28',tipoComprobante:'01',serie:'FD02',numero:String(i),proveedorId:estado.anexos[i].id,baseGravada:2000,igv:360,total:2360,esServicio:true,formaPago:'CREDITO',tieneDetraccion:true,codigoBienDetraccion:'037',porcentajeDetraccion:12,montoDetraccion:283.2,glosa:'SERVICIO DEMO CON DETRACCION PENDIENTE'},actor);
 }
 return {comprasUSD:12,ventasUSD:12,serviciosDetraccion:6};
}
async function xml(){
 const existentes=await xmlImportService.listarComprobantes(empresa);if(existentes.length)return {existentes:existentes.length};
 const contenido=`<?xml version="1.0" encoding="UTF-8"?><Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"><cbc:UBLVersionID>2.1</cbc:UBLVersionID><cbc:ID>FV01-1</cbc:ID><cbc:IssueDate>2026-01-02</cbc:IssueDate><cbc:InvoiceTypeCode>01</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>PEN</cbc:DocumentCurrencyCode><cbc:Note>ARCHIVO FICTICIO DEMO SIN FIRMA NI VALIDEZ TRIBUTARIA</cbc:Note><cac:AccountingSupplierParty><cac:Party><cac:PartyIdentification><cbc:ID schemeID="6">${rucEmpresa}</cbc:ID></cac:PartyIdentification><cac:PartyLegalEntity><cbc:RegistrationName>DEMO OPERACIONES INTEGRALES S.A.C.</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty><cac:AccountingCustomerParty><cac:Party><cac:PartyIdentification><cbc:ID schemeID="6">${estado.anexos[0].numeroDocumento}</cbc:ID></cac:PartyIdentification><cac:PartyLegalEntity><cbc:RegistrationName>CONTRAPARTE DEMO 01 S.A.C.</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty><cac:TaxTotal><cbc:TaxAmount currencyID="PEN">136.85</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="PEN">760.25</cbc:TaxableAmount><cbc:TaxAmount currencyID="PEN">136.85</cbc:TaxAmount><cac:TaxCategory><cac:TaxScheme><cbc:ID>1000</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="PEN">760.25</cbc:LineExtensionAmount><cbc:TaxInclusiveAmount currencyID="PEN">897.10</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="PEN">897.10</cbc:PayableAmount></cac:LegalMonetaryTotal></Invoice>`;
 const res=await xmlImportService.importarLote(empresa,[{nombre:`${rucEmpresa}-01-FV01-1.xml`,buffer:Buffer.from(contenido)}],actor);assert.equal(res.fallidos,0,JSON.stringify(res.detalles));return {importados:res.exitosos,sinFirmaNiCDR:true};
}
async function notas(){
 if(estado.hallazgos.some((h:any)=>h.etapa==='notas'))throw new Error('NOTAS_PENDIENTES: Ensayo documentado; no se repite el flujo con fallo conocido.');
 const doc=(await db.query("SELECT id FROM comprobantes_venta WHERE empresa_id=$1 AND serie='FV01' AND numero='6000'",[empresa])).rows[0];assert(doc);
 return db.withTenantAndEmpresa(actor,empresa,()=>notaCreditoDebitoService.aplicarNota(empresa,doc.id,{esVenta:true,tipoNota:'07',serie:'FC01',numero:'1',fechaEmision:'2026-12-27',fechaContable:'2026-12-27',motivoCodigo:'04',motivoDescripcion:'DESCUENTO GLOBAL DEMO',baseGravada:10,igv:1.8,total:11.8},actor),{reutilizarConsultas:true});
}
async function diagnosticar(){
 const resultados:any={};
 resultados.cartera=(await db.query("SELECT c.id,c.saldo,c.importe_original,v.serie,v.numero,c.importe_original-COALESCE((SELECT sum(a.importe_aplicado) FROM aplicaciones_cobranza a WHERE a.cuenta_por_cobrar_id=c.id AND a.empresa_id=c.empresa_id),0) esperado FROM cuentas_por_cobrar c JOIN comprobantes_venta v ON v.id=c.comprobante_id AND v.empresa_id=c.empresa_id WHERE c.empresa_id=$1 AND c.saldo<>c.importe_original-COALESCE((SELECT sum(a.importe_aplicado) FROM aplicaciones_cobranza a WHERE a.cuenta_por_cobrar_id=c.id AND a.empresa_id=c.empresa_id),0)",[empresa])).rows;
 resultados.notasAsientos=(await db.query("SELECT id,estado,numero,glosa FROM asientos WHERE empresa_id=$1 AND glosa ILIKE '%FC01-1%'",[empresa])).rows;
 resultados.caja=(await db.query('SELECT nombre,monto_fondo,saldo_actual FROM cajas_chicas WHERE empresa_id=$1',[empresa])).rows;
 resultados.libroCaja=(await db.query("SELECT sum(d.debe-d.haber)::text saldo FROM asiento_detalle d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id JOIN plan_cuentas p ON p.id=d.cuenta_id AND p.empresa_id=d.empresa_id WHERE d.empresa_id=$1 AND p.codigo='1021' AND a.estado='CONTABILIZADO'",[empresa])).rows;
 fs.writeFileSync(path.join(base,'diagnostico-casos.json'),JSON.stringify(resultados,null,2));console.log(JSON.stringify(resultados));
}
async function repararEnsayoNota(){
 if(estado.reparacionNota)return estado.reparacionNota;
 const resultado=await db.withTenantAndEmpresa(actor,empresa,async c=>{
  assert.equal((await c.query("SELECT id FROM comprobantes_venta WHERE empresa_id=$1 AND serie='FC01' AND numero='1'",[empresa])).rowCount,0,'No se puede reparar un documento existente');
  const r=(await c.query("SELECT c.id,c.saldo,c.importe_original FROM cuentas_por_cobrar c JOIN comprobantes_venta v ON v.id=c.comprobante_id AND v.empresa_id=c.empresa_id WHERE c.empresa_id=$1 AND v.serie='FV01' AND v.numero='6000' FOR UPDATE OF c",[empresa])).rows[0];assert(r);
  assert.equal(Math.round((Number(r.importe_original)-Number(r.saldo))*100),1180,'Solo se revierte el ensayo identificado de S/11.80');
  assert.equal((await c.query('SELECT id FROM aplicaciones_cobranza WHERE empresa_id=$1 AND cuenta_por_cobrar_id=$2',[empresa,r.id])).rowCount,0);
  const asientos=(await c.query("SELECT id FROM asientos WHERE empresa_id=$1 AND glosa='Nota de Crédito FC01-1: DESCUENTO GLOBAL DEMO' AND estado='CONTABILIZADO'",[empresa])).rows;assert.equal(asientos.length,1);
  const extorno=await asientoService.anular(asientos[0].id,'Reversión del ensayo DEMO de nota fallida; no se generó el comprobante',actor,empresa,c);
  await c.query("UPDATE cuentas_por_cobrar SET saldo=importe_original,estado='PENDIENTE',updated_at=CURRENT_TIMESTAMP WHERE empresa_id=$1 AND id=$2",[empresa,r.id]);
  await auditoriaRepository.registrar({empresaId:empresa,usuarioId:actor,tabla:'cuentas_por_cobrar',registroId:r.id,accion:'REVERTIR_ENSAYO_DEMO_NOTA_FALLIDA',valoresAnteriores:{saldo:r.saldo},valoresNuevos:{saldo:r.importe_original,extornoId:extorno.extornoId,motivo:'Restituir exclusivamente el saldo previo al ensayo fallido identificado'}},c);
  return {extornoId:extorno.extornoId,importeRevertido:11.8,rastroConservado:true};
 },{reutilizarConsultas:true});
 estado.reparacionNota=resultado;guardar();return resultado;
}
async function recalcularReportes(){
 await djRentaAnualService.calcularDjAnual(empresa,2026);
 for(let m=1;m<=12;m++)await consolidacionMensualService.calcular(empresa,`2026-${String(m).padStart(2,'0')}`,actor);
 return balance();
}
async function opcional(nombre:string,accion:()=>Promise<any>){try{await etapa(nombre,accion);}catch(e){console.log(JSON.stringify({etapa:nombre,estado:'HALLAZGO',mensaje:sanitizarMensaje(e)}));}}
try{
 const modo=process.argv[2]||'base';
 assert(['base','volumen','complementos','integraciones','auditar','persistencia','respaldo','diagnosticar','reparar-ensayo','sire'].includes(modo),'MODO_DEMO_INVALIDO');
 assert.equal(process.env.ATLOB_BLOQUEAR_MEMORIA,'1','La carga requiere PostgreSQL estricto y configuración de instalación');
 fs.mkdirSync(base,{recursive:true});
 try{bloqueo=fs.openSync(rutaBloqueo,'wx');fs.writeFileSync(bloqueo,JSON.stringify({pid:process.pid,fecha:new Date().toISOString()}));}
 catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw new Error('CARGA_DEMO_EN_CURSO: Verifique el proceso indicado en carga-activa.lock antes de continuar.');throw e;}
 estado=fs.existsSync(archivo)?JSON.parse(fs.readFileSync(archivo,'utf8')):{etapas:{},hallazgos:[],metricas:[]};
 await initializeDatabase();await preparar();
 await ejecutar(async()=>{
  await etapa('maestros',maestros);await etapa('apertura',apertura);
  if(modo==='base'){await etapa('operaciones-50',()=>operaciones(50));await etapa('laboral',laboral);await etapa('honorarios',honorarios);await etapa('balance-base',balance);await etapa('rendimiento-base',()=>medir('100-documentos'));}
  else if(modo==='volumen'){for(const n of [500,2500,6000]){await etapa(`operaciones-${n}`,()=>operaciones(n));await etapa(`rendimiento-${n}`,()=>medir(`${n*2}-documentos`));}}
  else if(modo==='complementos'){
   await opcional('casos-especiales',casosEspeciales);await opcional('activos',activos);await opcional('inventario',inventario);await opcional('cobranzas-pagos',cobranzasPagos);await opcional('beneficios',beneficios);await opcional('caja-chica',cajaChica);await opcional('tributario',tributario);await etapa('balance-final',balance);
  }
  else if(modo==='integraciones'){await etapa('recalculo-post-inventario',recalcularReportes);await opcional('extractos',extractos);await opcional('propuestas',propuestas);await opcional('xml',xml);await opcional('notas',notas);await opcional('exportaciones',exportaciones);await etapa('rendimiento-final',()=>medir('final'));}
  else if(modo==='auditar'){estado.etapas['auditoria']=undefined;await etapa('auditoria',auditar);}
  else if(modo==='persistencia'){console.log(JSON.stringify(await persistencia()));}
  else if(modo==='respaldo'){await etapa('respaldo',respaldo);}
  else if(modo==='diagnosticar'){await diagnosticar();}
  else if(modo==='sire'){await etapa('conciliacion-sire',conciliarSire);}
  else if(modo==='reparar-ensayo'){console.log(JSON.stringify(await repararEnsayoNota()));}
 });
 if(modo==='auditar'){
 const ruta=path.join(base,'auditoria-demo.json'),informe=JSON.parse(fs.readFileSync(ruta,'utf8'));
 try{const antes=JSON.parse(fs.readFileSync(path.join(base,'empresas-reales-antes.json'),'utf8'));const despues=await fotoReales();fs.writeFileSync(path.join(base,'empresas-reales-despues.json'),JSON.stringify(despues,null,2));assert.deepEqual(despues,antes);informe.pruebas.push({nombre:'Empresas originales conservadas',estado:'APROBADO',resultado:{empresas:Object.keys(antes).length,conteosYHuellasIguales:true}});}
 catch(e){informe.pruebas.push({nombre:'Empresas originales conservadas',estado:'FALLO',mensaje:sanitizarMensaje(e)});}
 fs.writeFileSync(ruta,JSON.stringify(informe,null,2));
 }
}catch(error){console.error('CARGA_DEMO_FALLO',sanitizarMensaje(error));process.exitCode=1;}finally{try{if(bloqueo!==undefined)guardar();await closeDatabase();}finally{if(bloqueo!==undefined){fs.closeSync(bloqueo);fs.unlinkSync(rutaBloqueo);}}}
