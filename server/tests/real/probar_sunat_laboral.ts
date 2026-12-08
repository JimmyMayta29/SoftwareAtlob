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
 const primera=await contexto(()=>laboralSunatService.sincronizar(a,'TREGISTRO','',userId,proveedor));
 assert.equal(primera.registros.length,1);assert.equal(primera.registros[0].revisado,null);
 assert(!JSON.stringify(primera).includes(w.cuenta_abono),'No se persisten cuentas bancarias del cliente externo');
 const id=primera.registros[0].id;
 assert.equal((await contexto(()=>db.query('SELECT 1 FROM trabajadores WHERE empresa_id=$1',[a]))).rowCount,0);
 assert.equal((await contexto(()=>db.query('SELECT 1 FROM asientos WHERE empresa_id=$1',[a]))).rowCount,0);
 const espera=await contexto(()=>laboralSunatService.sincronizar(a,'TREGISTRO','',userId,proveedor));
 assert.equal(espera.registros[0].id,id,'La espera devuelve el resultado existente sin pausar el cliente como un error');
 assert.equal(llamadas,1);
 await liberar('TREGISTRO');
 const repetida=await contexto(()=>laboralSunatService.sincronizar(a,'TREGISTRO','',userId,proveedor));assert.equal(repetida.registros[0].id,id);
 const ficha=trabajadorSchema.parse({tipoDocumento:'1',numeroDocumento:w.num_doc,nombres:w.nombres,apellidos:'PRUEBA PEREZ',fechaIngreso:w.fecha_ingreso,cargo:w.cargo,sueldoBase:1900,sistemaPensiones:'ONP'});
 await assert.rejects(()=>contexto(()=>laboralSunatService.aplicarTrabajador(a,id,'incorrecto',ficha,userId)),/DESCARGA_CAMBIO/);
 const pequena=new Pool({connectionString:pool.options.connectionString,max:1,connectionTimeoutMillis:2000});
 const inicio=performance.now();
 let creado;
 try {
  setPostgresPool(pequena);
  creado=await contexto(()=>laboralSunatService.aplicarTrabajador(a,id,primera.registros[0].hash,ficha,userId));
 } finally {setPostgresPool(pool);await pequena.end();}
 assert(performance.now()-inicio<5000,'Aplicar una ficha no retiene conexiones ni supera cinco segundos con un pool de una conexión');
 assert.equal(creado.sueldoBase,1900);assert.equal((await contexto(()=>laboralSunatService.listar(a,'TREGISTRO',''))).registros[0].revisado,true);
 await liberar('TREGISTRO');
 const iguales=await contexto(()=>laboralSunatService.sincronizar(a,'TREGISTRO','',userId,proveedor));assert.equal(iguales.registros[0].revisado,true);
 w.estado='CESADO';w.fecha_cese='2026-11-30';await liberar('TREGISTRO');
 const baja=await contexto(()=>laboralSunatService.sincronizar(a,'TREGISTRO','',userId,proveedor));assert.equal(baja.registros[0].revisado,false);
 assert.equal((await contexto(()=>db.query('SELECT sueldo_base,activo FROM trabajadores WHERE empresa_id=$1',[a]))).rows[0].activo,true,'La descarga sola no aplica bajas');
 await contexto(()=>laboralSunatService.aplicarTrabajador(a,id,baja.registros[0].hash,ficha,userId));
 const consultaRh=await contexto(()=>laboralSunatService.sincronizar(a,'HONORARIOS','2026-11',userId,proveedor));
 assert.equal(consultaRh.registros.length,1);assert.equal(consultaRh.registros[0].datos.numero,'17');assert.equal(consultaRh.registros[0].contabilizado,false);
 assert.equal(consultaRh.registros[0].presente,true);
 const proveedorId=randomUUID();
 await contexto(()=>db.query("INSERT INTO anexos(id,empresa_id,tipo_documento,numero_documento,razon_social,tipo_entidad) VALUES($1,$2,'6',$3,'PRUEBA','PROVEEDOR')",[proveedorId,a,rh.nro_doc_emisor]));
 const reciboDatos={periodoId:'per-2026-11',proveedorId,serie:'E001',numero:'17',fechaEmision:'2026-11-15',moneda:'PEN' as const,tipoCambio:1,importeBruto:2000};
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
 await liberar('TREGISTRO');
 await contexto(()=>laboralSunatService.sincronizar(a,'TREGISTRO','',userId,proveedor));
 assert.equal(llamadas,antes+1,'Una pausa de credenciales tampoco repite llamadas a SUNAT');
 const pdf=constanciaPrueba(ruc);
 const importada=await contexto(()=>laboralSunatService.importarConstancia(a,pdf,userId));
 const repetidaPdf=await contexto(()=>laboralSunatService.importarConstancia(a,pdf,userId));
 assert.equal(importada.id,repetidaPdf.id);assert.equal(importada.datos.fuente,'CONSTANCIA_PDF');assert.equal(importada.revisado,null);
 assert.equal((await contexto(()=>db.query('SELECT 1 FROM trabajadores WHERE empresa_id=$1 AND numero_documento=$2',[a,importada.datos.num_doc]))).rowCount,0);
 const confirmada=await contexto(()=>laboralSunatService.aplicarTrabajador(a,importada.id,importada.hash,trabajadorSchema.parse({...ficha,numeroDocumento:importada.datos.num_doc,nombres:importada.datos.nombres,apellidos:`${importada.datos.ape_pat} ${importada.datos.ape_mat}`,fechaIngreso:importada.datos.fecha_ingreso,sueldoBase:1900}),userId));
 assert.equal(confirmada.numeroDocumento,importada.datos.num_doc);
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
