import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { conContextoEmpresa, db, setPostgresPool } from '../../config/database';
import { laboralSunatService, normalizarLaboral } from '../../services/laboralSunatService';
import { cryptoService } from '../../services/cryptoService';
import { trabajadorSchema } from '../../controllers/tesoreriaPlanillaController';
import { honorariosService } from '../../services/honorariosService';
import { constanciaPrueba } from '../../services/constanciaAltaService.test';

export async function probarSunatLaboral(pool: Pool,tenantId: string,userId: string) {
 const a=randomUUID(),b=randomUUID();
 const suf=Date.now().toString().slice(-6),ruc=`20901${suf}`;
 await pool.query(`INSERT INTO empresas(id,tenant_id,codigo_empresa,ruc,razon_social,regimen_tributario,domicilio_fiscal,moneda_principal)
  VALUES($1,$3,$4,$5,'PRUEBA LABORAL A','REGIMEN_GENERAL','PRUEBA','PEN'),($2,$3,$6,$7,'PRUEBA LABORAL B','REGIMEN_GENERAL','PRUEBA','PEN')`,[a,b,tenantId,'LA'+suf,ruc,'LB'+suf,`20902${suf}`]);
 const contexto=<T>(fn:()=>T)=>conContextoEmpresa(a,userId,fn);
 const w={tip_doc:'01',num_doc:'87654319',ape_pat:'PRUEBA',ape_mat:'PEREZ',nombres:'ANA',fecha_ingreso:'2026-01-01',fecha_cese:'',estado:'ACTIVO',cargo:'ASISTENTE',regimen_laboral:'',regimen_pensionario:'ONP',cuspp:'',sueldo_basico:0,cuenta_abono:'1234567890123456'};
 const rh={empresa_ruc:ruc,periodo:'202611',fecha_emision:'15/11/2026',tipo_doc:'RH',serie:'E001',numero:'00017',nro_doc_emisor:'10123456789',razon_emisor:'PROFESIONAL PRUEBA',estado:'NO ANULADO',moneda:'SOLES',renta_bruta:2000,impuesto_renta:160,renta_neta:1840,descripcion:'SERVICIO',es_anulado:false};
 let llamadas=0;
 const proveedor=async(s:any)=>{llamadas++;assert.equal(s.ruc,ruc);assert.equal(s.usuario,'usuario-fixture');assert.equal(s.clave,'clave-fixture');return {ruc,tipo:s.tipo,periodo:s.periodo,registros:s.tipo==='TREGISTRO'?[w]:[rh]};};
 const liberar=(tipo:string,periodo='')=>contexto(()=>db.query('UPDATE sunat_laboral_sincronizaciones SET proxima_consulta=now()-interval \'1 second\' WHERE empresa_id=$1 AND tipo=$2 AND periodo=$3',[a,tipo,periodo]));
 await contexto(()=>db.query(`INSERT INTO sunat_conexiones(empresa_id,ruc,modo_simulado,usuario_sol_encrypted,clave_sol_encrypted)
  VALUES($1,$2,false,$3,$4)`,[a,ruc,cryptoService.cifrar('usuario-fixture'),cryptoService.cifrar('clave-fixture')]));
 const pdf=constanciaPrueba(ruc);
 const remoto=await contexto(()=>laboralSunatService.sincronizar(a,'TREGISTRO','',userId,async s=>{
    const base=await proveedor(s);
    return {...base,registros:[{name:'ACTIVO_08765431.pdf',base64:pdf.toString('base64')}]};
 }));
 assert.equal(llamadas,1);
 assert.equal(remoto.registros[0].datos.fuente,'SOL');
 assert.equal(remoto.registros[0].datos.num_doc,'08765431');
 await liberar('TREGISTRO');
 const importada=await contexto(()=>laboralSunatService.importarConstancia(a,pdf,userId));
 const repetidaPdf=await contexto(()=>laboralSunatService.importarConstancia(a,pdf,userId));
 assert.equal(importada.id,repetidaPdf.id);assert.equal(importada.datos.fuente,'CONSTANCIA_PDF');assert.equal(importada.revisado,null);
 assert.equal((await contexto(()=>db.query('SELECT 1 FROM trabajadores WHERE empresa_id=$1 AND numero_documento=$2',[a,importada.datos.num_doc]))).rowCount,0);
 const id=importada.id;
 const ficha=trabajadorSchema.parse({tipoDocumento:'1',numeroDocumento:importada.datos.num_doc,nombres:importada.datos.nombres,apellidos:`${importada.datos.ape_pat} ${importada.datos.ape_mat}`,fechaNacimiento:importada.datos.fecha_nacimiento,fechaIngreso:importada.datos.fecha_ingreso,cargo:w.cargo,sueldoBase:1900,sistemaPensiones:'ONP'});
 await assert.rejects(()=>contexto(()=>laboralSunatService.aplicarTrabajador(a,id,'incorrecto',ficha,userId)),/DESCARGA_CAMBIO/);
 const pequena=new Pool({connectionString:pool.options.connectionString,max:1,connectionTimeoutMillis:2000});
 const inicio=performance.now();
 let creado;
 try {
  setPostgresPool(pequena);
  creado=await contexto(()=>laboralSunatService.aplicarTrabajador(a,id,importada.hash,ficha,userId));
 } finally {setPostgresPool(pool);await pequena.end();}
 assert(performance.now()-inicio<5000,'Aplicar una ficha no retiene conexiones ni supera cinco segundos con un pool de una conexión');
 const {planillaService}=await import('../../services/planillaService');
 const exp=await contexto(()=>planillaService.exportarTRegistro(a,userId,'ADMINISTRADOR'));
 assert.equal(exp.ruc,ruc);
 assert(exp.movimientos.some((m:any)=>m.tipoMovimiento==='ALTA'&&m.lineaExportacion.includes('08765431')));
 assert.deepEqual(exp.auditoria.reportes.map((r:any)=>r.codigo),['TR3','TR5','TR6']);
 for(const reporte of exp.auditoria.reportes){
   assert.equal(reporte.lineas,1);
   assert(reporte.contenido.includes('08765431 | DEL PINO | SOTO | ANA MARIA'));
   if(reporte.codigo==='TR3')assert(reporte.contenido.includes('01/01/1980'));
   assert(reporte.contenido.includes(ruc));
 }
 await assert.rejects(()=>contexto(()=>planillaService.exportarTRegistro(a,userId,'ASISTENTE')),/ACCESO_DENEGADO/);
 assert.equal(creado.sueldoBase,1900);assert.equal((await contexto(()=>laboralSunatService.listar(a,'TREGISTRO',''))).registros[0].revisado,true);
 const iguales=await contexto(()=>laboralSunatService.importarConstancia(a,pdf,userId));
 assert.equal(iguales.revisado,true);
 const consultaRh=await contexto(()=>laboralSunatService.sincronizar(a,'HONORARIOS','2026-11',userId,proveedor));
 assert.equal(consultaRh.registros.length,1);assert.equal(consultaRh.registros[0].datos.numero,'17');assert.equal(consultaRh.registros[0].contabilizado,false);
 assert.equal(consultaRh.registros[0].presente,true);
 const proveedorId=randomUUID();
 await contexto(()=>db.query("INSERT INTO anexos(id,empresa_id,tipo_documento,numero_documento,razon_social,tipo_entidad) VALUES($1,$2,'6',$3,'PRUEBA','PROVEEDOR')",[proveedorId,a,rh.nro_doc_emisor]));
 const ejercicioId=randomUUID(),periodoId=randomUUID();
 await contexto(()=>db.query('INSERT INTO ejercicios(id,empresa_id,anio) VALUES($1,$2,2026)',[ejercicioId,a]));
 await contexto(()=>db.query("INSERT INTO periodos(id,empresa_id,ejercicio_id,anio,mes,codigo_periodo,estado) VALUES($1,$2,$3,2026,11,'2026-11','ABIERTO')",[periodoId,a,ejercicioId]));
 const reciboDatos={periodoId,proveedorId,serie:'E001',numero:'17',fechaEmision:'2026-11-15',moneda:'PEN' as const,tipoCambio:1,importeBruto:2000};
 assert.equal(await contexto(()=>laboralSunatService.validarHonorario(a,consultaRh.registros[0].id,consultaRh.registros[0].hash,reciboDatos)),160);
 await assert.rejects(()=>contexto(()=>laboralSunatService.validarHonorario(a,consultaRh.registros[0].id,consultaRh.registros[0].hash,{...reciboDatos,importeBruto:1})),/RECIBO_INCOMPATIBLE/);
 await assert.rejects(()=>contexto(()=>honorariosService.registrarRecibo(a,{...reciboDatos,retencionEsperada:159},userId)),/RETENCION_DIFIERE/);
 await assert.rejects(()=>contexto(()=>honorariosService.registrarRecibo(a,{...reciboDatos,retencionEsperada:159.99},userId)),/RETENCION_DIFIERE/);
 assert(!JSON.stringify(consultaRh).includes('clave-fixture'));
 assert.equal((await contexto(()=>db.query('SELECT 1 FROM recibos_honorarios WHERE empresa_id=$1',[a]))).rowCount,0,'No contabiliza ni genera CxP al descargar');
 await liberar('HONORARIOS','2026-11');
 const antes=llamadas;
 const concurrentes=await Promise.allSettled([1,2].map(()=>contexto(()=>laboralSunatService.sincronizar(a,'HONORARIOS','2026-11',userId,proveedor))));
 assert.equal(concurrentes.filter(r=>r.status==='fulfilled').length,2);assert.equal(llamadas,antes+1,'Solo una solicitud llama a SUNAT; la otra consulta el estado');
 await liberar('HONORARIOS','2026-11');
 const vacia=await contexto(()=>laboralSunatService.sincronizar(a,'HONORARIOS','2026-11',userId,async(s:any)=>({ruc,tipo:s.tipo,periodo:s.periodo,registros:[]})));
 assert.equal(vacia.registros.length,1);assert.equal(vacia.registros[0].presente,false,'Una respuesta vacía no borra evidencia ni confirma documentos anteriores');
 await assert.rejects(()=>contexto(()=>laboralSunatService.validarHonorario(a,consultaRh.registros[0].id,consultaRh.registros[0].hash,reciboDatos)),/DESCARGA_CAMBIO/);
 await liberar('HONORARIOS','2026-11');
 await assert.rejects(()=>contexto(()=>laboralSunatService.sincronizar(a,'HONORARIOS','2026-11',userId,async(s:any)=>({ruc,tipo:s.tipo,periodo:s.periodo,registros:[rh,{...rh,nro_doc_emisor:'10987654321',empresa_ruc:'20999999999'}]}))),/RESPUESTA_INVALIDA/);
 assert.equal((await contexto(()=>laboralSunatService.listar(a,'HONORARIOS','2026-11'))).registros.length,1,'Respuesta inválida conserva descarga previa');
 await liberar('HONORARIOS','2026-11');
 await assert.rejects(()=>contexto(()=>laboralSunatService.sincronizar(a,'HONORARIOS','2026-11',userId,async()=>({codigoError:'CAPTCHA_REQUERIDO'}))),/CAPTCHA_REQUERIDO/);
 await contexto(()=>laboralSunatService.sincronizar(a,'HONORARIOS','2026-11',userId,proveedor));
 assert.equal(llamadas,antes+1,'Una pausa de credenciales tampoco repite llamadas a SUNAT');
 await assert.rejects(()=>conContextoEmpresa(b,userId,()=>laboralSunatService.importarConstancia(b,pdf,userId)),/OTRA_EMPRESA/);
 for(const tabla of ['sunat_laboral_registros','sunat_laboral_sincronizaciones']) {
  assert.equal((await conContextoEmpresa(b,userId,()=>db.query(`SELECT * FROM ${tabla} WHERE empresa_id=$1`,[a]))).rowCount,0);
  assert.equal((await conContextoEmpresa(b,userId,()=>db.query(`UPDATE ${tabla} SET periodo=periodo WHERE empresa_id=$1`,[a]))).rowCount,0);
 }
 await assert.rejects(()=>conContextoEmpresa(b,userId,()=>db.query(`INSERT INTO sunat_laboral_registros(empresa_id,tipo,periodo,clave,datos,contenido_hash) VALUES($1,'TREGISTRO','','cruzado','{}','x')`,[a])),{code:'42501'});
 const invalidos=[{...rh,fecha_emision:'31/11/2026'},{...rh,renta_neta:1},{...rh,moneda:'EUR'}];
 for(const invalido of invalidos) assert.throws(()=>normalizarLaboral('HONORARIOS',[invalido],ruc,'2026-11'));
 console.log('SUNAT_LABORAL_PG=OK: revisión, deduplicación, concurrencia, conservación, protección de credenciales y RLS; proveedor de prueba sin llamadas a SUNAT.');
}
