import { turnoSunat } from './turnoSunat';
import { createHash } from 'node:crypto';
import { createConnection } from 'node:net';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { z } from 'zod';
import { db } from '../config/database';
import { cryptoService } from './cryptoService';
import { planillaService } from './planillaService';
import { analizarConstanciaAlta, analizarPadronSol } from './constanciaAltaService';

export type TipoLaboralSunat = 'TREGISTRO' | 'HONORARIOS';
const fecha = z.string().refine(v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v);
const trabajador = z.object({
 tip_doc: z.enum(['01','04','07']), num_doc: z.string().regex(/^[A-Z0-9]{8,15}$/),
 ape_pat: z.string(), ape_mat: z.string(), nombres: z.string().min(1),
 fecha_nacimiento: fecha.optional(),
 fecha_ingreso: z.union([fecha,z.literal('')]), fecha_cese: z.union([fecha,z.literal('')]),
 estado: z.enum(['ACTIVO','CESADO']), cargo: z.string(), regimen_laboral: z.string(),
 regimen_pensionario: z.string(), cuspp: z.string(), sueldo_basico: z.number().finite().nonnegative(),
 fuente: z.enum(['CONSTANCIA_PDF','SOL']).optional(), nombre_completo: z.string().optional(),
 advertencias: z.array(z.string()).optional(), aporte_sctr: z.boolean().optional(),
 tipo_contrato: z.enum(['SUJETO_MODALIDAD','INDETERMINADO']).optional()
});
const importe = z.number().finite().min(0).max(9999999999);
const honorario = z.object({
 empresa_ruc: z.string().regex(/^\d{11}$/), periodo: z.string(), fecha_emision: z.string(),
 tipo_doc: z.string(), serie: z.string().regex(/^[A-Z0-9]{1,8}$/), numero: z.string().regex(/^\d{1,20}$/),
 nro_doc_emisor: z.string().regex(/^\d{11}$/), razon_emisor: z.string().min(1),
 estado: z.string().min(1), moneda: z.string(), renta_bruta: importe, impuesto_renta: importe,
 renta_neta: importe, descripcion: z.string(), es_anulado: z.boolean()
});
export function normalizarLaboral(tipo: TipoLaboralSunat, registros: unknown, ruc: string, periodo: string) {
 if (!Array.isArray(registros) || registros.length > 30000) throw new Error('RESPUESTA_INVALIDA');
 const claves = new Set<string>();
 return registros.map(item => {
  const datos = tipo === 'TREGISTRO' ? trabajador.parse(item) : honorario.parse(item);
  let clave: string;
  if ('num_doc' in datos) {
   if (!datos.ape_pat && !datos.ape_mat) throw new Error('RESPUESTA_INVALIDA');
   if (datos.fecha_cese && datos.fecha_ingreso && datos.fecha_cese < datos.fecha_ingreso) throw new Error('RESPUESTA_INVALIDA');
   clave = `${datos.tip_doc}:${datos.num_doc}`;
  } else {
   if (datos.empresa_ruc !== ruc || datos.periodo !== periodo.replace('-','')) throw new Error('RESPUESTA_INVALIDA');
   const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(datos.fecha_emision);
   datos.fecha_emision = fecha.parse(dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : datos.fecha_emision);
   if (!datos.fecha_emision.startsWith(periodo)) throw new Error('RESPUESTA_INVALIDA');
   datos.moneda = /^(SOLES|PEN|S\/\.?|NUEVOS SOLES)$/.test(datos.moneda) ? 'PEN' : /^(DOLARES|DÓLARES|USD|US\$)$/.test(datos.moneda) ? 'USD' : datos.moneda;
   if (!['PEN','USD'].includes(datos.moneda) || Math.abs(datos.renta_bruta - datos.impuesto_renta - datos.renta_neta) > 0.011) throw new Error('RESPUESTA_INVALIDA');
   datos.numero = datos.numero.replace(/^0+(?=\d)/,'');
   clave = `${datos.nro_doc_emisor}:${datos.serie}:${datos.numero}`;
  }
  if (claves.has(clave)) throw new Error('RESPUESTA_DUPLICADA');
  claves.add(clave);
  return {clave,datos,hash:createHash('sha256').update(JSON.stringify(datos)).digest('hex')};
 });
}
function validarPeriodo(tipo: TipoLaboralSunat, periodo: string) {
 if (tipo === 'TREGISTRO') return '';
 // Comparación numérica independiente del orden de formato regional de Intl.
 const partes = new Intl.DateTimeFormat('en',{timeZone:'America/Lima',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const actual = `${partes.find(p=>p.type==='year')!.value}-${partes.find(p=>p.type==='month')!.value}`;
 if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(periodo) || periodo > actual) throw new Error('PERIODO_INVALIDO');
 return periodo;
}
// El directorio de la aplicación se monta en modo de solo lectura. El
// contenedor web no recibe permisos para gestionar procesos del anfitrión.
export function consultarMotorAislado(socketPath:string, entrada:object, plazo:number):Promise<unknown> {
 const solicitud=JSON.stringify(entrada);
 return new Promise((resolve,reject)=>{
  const socket=createConnection(socketPath);
  const bloques:Buffer[]=[];
  let total=0;
  const cerrar=(codigo:string)=>{
   reject(new Error(codigo));
   socket.destroy();
  };
  const timer=setTimeout(()=>cerrar('TIEMPO_AGOTADO'),plazo);
  socket.once('close',()=>clearTimeout(timer));
  socket.once('error',()=>cerrar('MOTOR_NO_DISPONIBLE'));
  socket.once('connect',()=>socket.end(solicitud));
  socket.on('data',(bloque:Buffer)=>{
   total+=bloque.length;
   if(total>25*1024*1024) return cerrar('RESPUESTA_INVALIDA');
   bloques.push(bloque);
  });
  socket.once('end',()=>{
   try { resolve(JSON.parse(Buffer.concat(bloques).toString('utf8'))); }
   catch { cerrar('RESPUESTA_INVALIDA'); }
  });
 });
}
export function ejecutarLaboralGo(entrada: object): Promise<any> {
 const padron='tipo' in entrada && (entrada.tipo==='TREGISTRO'||entrada.tipo==='PLAME');
 const timeout=padron?245000:165000;
 const canal='/app/laboral-sunat.sock';
 if(padron && process.platform==='linux' && process.env.LABORAL_SUNAT_BIN==='/app/laboral-sunat' && existsSync(canal)){
  return consultarMotorAislado(canal,entrada,timeout);
 }
 return new Promise((resolve,reject) => {
  const bin = process.env.LABORAL_SUNAT_BIN || path.resolve('desktop/generated/laboral-sunat' + (process.platform === 'win32' ? '.exe' : ''));
  const child = execFile(bin,[],{windowsHide:true,timeout,maxBuffer:25*1024*1024,env:{...process.env,SUNAT_SOL_HEADLESS:'true'}},(err,stdout) => {
   if (err) return reject(new Error('MOTOR_NO_DISPONIBLE: Revise el motor local SUNAT y la conexión de red.'));
   try { resolve(JSON.parse(stdout)); } catch { reject(new Error('RESPUESTA_INVALIDA')); }
  });
  child.stdin?.on('error',()=>{});
  child.stdin?.end(JSON.stringify(entrada));
 });
}
function requerirPg() { if (!db.isPostgresConnected()) throw new Error('POSTGRESQL_REQUERIDO'); }
async function credencialesSol(empresaId:string){
  const {rows:[c]} = await db.query(`SELECT c.ruc,e.ruc AS ruc_empresa,c.modo_simulado,c.usuario_sol_encrypted,c.clave_sol_encrypted
   FROM sunat_conexiones c JOIN empresas e ON e.id=c.empresa_id WHERE c.empresa_id=$1`,[empresaId]);
  if (!c || c.modo_simulado !== false || !/^\d{11}$/.test(c.ruc) || c.ruc !== c.ruc_empresa) throw new Error('CONEXION_REAL_REQUERIDA: Configure la conexión SOL real de esta empresa.');
  let usuario: string, clave: string;
  try { usuario=cryptoService.descifrar(c.usuario_sol_encrypted); clave=cryptoService.descifrar(c.clave_sol_encrypted); } catch { throw new Error('CREDENCIALES_NO_DISPONIBLES'); }
  if (!usuario || !clave) throw new Error('CREDENCIALES_NO_DISPONIBLES');
  return {ruc:c.ruc as string,usuario,clave};
}

export const laboralSunatService = {
 async reporteTR(empresaId:string,userId:string,reporte:string,ejecutar=ejecutarLaboralGo){
  const tipos=['IDE','DIR','TRA','SSA','PEN','PFL','TER','SEP','SET','RPI'];
  const numero=tipos.indexOf(reporte)+3;
  if(numero<3)throw Error('REPORTE_INVALIDO');
  const {ruc,usuario,clave}=await credencialesSol(empresaId);
  return this.conRevisionExclusiva(empresaId,null,userId,async()=>{
   const r=await turnoSunat(()=>ejecutar({tipo:'TREGISTRO',reporte,periodo:'',ruc,usuario,clave}));
   if(r.codigoError==='REPORTE_TREGISTRO_NO_DISPONIBLE')throw Error('Pedido pendiente en SUNAT. Vuelva a consultar más tarde.');
   if(r.codigoError==='TREGISTRO_OPCION_NO_DISPONIBLE')throw Error('Reporte no disponible en SOL para esta empresa.');
   const file=r.registros?.[0];
   const patron=new RegExp('^'+ruc+'_(?:'+reporte+'|TR'+numero+')_[0-9]{8}(?:_[0-9]{6})?[.]zip$','i');
   if(r.codigoError||r.tipo!=='TREGISTRO'||r.ruc!==ruc||r.registros?.length!==1||
      typeof file?.name!=='string'||!patron.test(file.name)||typeof file.base64!=='string'||
      !file.base64.startsWith('UEsD')||file.base64.length>14_000_000)throw Error('No se recibió un ZIP válido de SUNAT.');
   return {nombre:file.name,zip:file.base64,ruc};
  });
 },
 async listar(empresaId: string, tipo: TipoLaboralSunat, periodo: string) {
  requerirPg(); periodo = validarPeriodo(tipo,periodo);
  const registros = await db.query(`SELECT s.id,s.datos,s.contenido_hash AS hash,s.revision_hash = s.contenido_hash AS revisado,s.sincronizado_en,
   (COALESCE(s.datos->>'fuente'='CONSTANCIA_PDF',false) OR s.sincronizado_en>=COALESCE((SELECT c.consultado_en FROM sunat_laboral_sincronizaciones c WHERE c.empresa_id=s.empresa_id AND c.tipo=s.tipo AND c.periodo=s.periodo),s.sincronizado_en)) AS presente,
   (SELECT t.id FROM trabajadores t WHERE t.empresa_id=s.empresa_id AND t.numero_documento=s.datos->>'num_doc'
    AND t.tipo_documento=CASE s.datos->>'tip_doc' WHEN '01' THEN '1' WHEN '04' THEN '4' ELSE '7' END LIMIT 1) AS trabajador_id,
   EXISTS (SELECT 1 FROM recibos_honorarios h JOIN anexos a ON a.id=h.proveedor_id AND a.empresa_id=h.empresa_id
    WHERE h.empresa_id=s.empresa_id AND a.numero_documento=s.datos->>'nro_doc_emisor' AND h.serie=s.datos->>'serie'
    AND ltrim(h.numero,'0')=ltrim(s.datos->>'numero','0')) AS contabilizado
   FROM sunat_laboral_registros s WHERE s.empresa_id=$1 AND s.tipo=$2 AND s.periodo=$3 AND (s.tipo<>'TREGISTRO' OR s.datos->>'fuente' IN ('CONSTANCIA_PDF','SOL')) ORDER BY s.clave`,[empresaId,tipo,periodo]);

  const consulta = await db.query(`SELECT estado,consultado_en,proxima_consulta,total,
    GREATEST(0,EXTRACT(EPOCH FROM(proxima_consulta-clock_timestamp()))*1000)::bigint AS esperar_ms
    FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND tipo=$2 AND periodo=$3`,[empresaId,tipo,periodo]);
  return {registros:registros.rows,consulta:consulta.rows[0] || null};
 },
 async sincronizar(empresaId: string, tipo: TipoLaboralSunat, periodo: string, userId: string, ejecutar = ejecutarLaboralGo) {

  requerirPg(); periodo = validarPeriodo(tipo,periodo);
  const {ruc,usuario,clave}=await credencialesSol(empresaId);
  const c={ruc};
  const disponible = await db.withTenantAndEmpresa(userId,empresaId,async client=>{
   await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['laboral-sunat:'+empresaId]);
   const ocupado = await client.query(`SELECT 1 FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND proxima_consulta>now()
    AND (estado IN ('CONSULTANDO','APLICANDO','CAPTCHA_REQUERIDO','CREDENCIALES_RECHAZADAS') OR (tipo=$2 AND periodo=$3))`,[empresaId,tipo,periodo]);
   if (ocupado.rowCount) return null;
   await client.query(`INSERT INTO sunat_laboral_sincronizaciones(empresa_id,tipo,periodo,estado,proxima_consulta)
    VALUES($1,$2,$3,'CONSULTANDO',now()+interval '5 minutes') ON CONFLICT(empresa_id,tipo,periodo)
    DO UPDATE SET estado='CONSULTANDO',proxima_consulta=excluded.proxima_consulta`,[empresaId,tipo,periodo]);
   return true;
  });
  if (!disponible) return this.listar(empresaId,tipo,periodo);
  try {
   const respuesta = await turnoSunat(() => ejecutar({tipo,periodo:periodo.replace('-',''),ruc:c.ruc,usuario,clave}));
   if (respuesta.codigoError) throw new Error(['PADRON_INCOMPLETO','CAPTCHA_REQUERIDO','CREDENCIALES_RECHAZADAS','NAVEGADOR_NO_ENCONTRADO','TIEMPO_AGOTADO','REPORTE_TREGISTRO_NO_DISPONIBLE','TREGISTRO_OPCION_NO_DISPONIBLE','TREGISTRO_CONTROLES_NO_DISPONIBLES','MENU_SOL_NO_CONFIRMADO','LOGIN_SOL_NO_DISPONIBLE'].includes(respuesta.codigoError) ? respuesta.codigoError : 'CONSULTA_FALLIDA');
   if (respuesta.ruc!==c.ruc || respuesta.tipo!==tipo || respuesta.periodo!==periodo.replace('-','')) throw new Error('RESPUESTA_INVALIDA');
   const registros=tipo==='TREGISTRO'?analizarPadronSol(respuesta.registros,c.ruc):respuesta.registros;
   const filas=normalizarLaboral(tipo,registros,c.ruc,periodo);
   await db.withTenantAndEmpresa(userId,empresaId,async client=>{
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['laboral-sunat:'+empresaId]);
    for (const f of filas) await client.query(`INSERT INTO sunat_laboral_registros(empresa_id,tipo,periodo,clave,datos,contenido_hash)
     VALUES($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT(empresa_id,tipo,clave) DO UPDATE SET
      periodo=excluded.periodo,datos=excluded.datos,contenido_hash=excluded.contenido_hash,sincronizado_en=now()`,[empresaId,tipo,periodo,f.clave,JSON.stringify(f.datos),f.hash]);
    await client.query(`UPDATE sunat_laboral_sincronizaciones SET estado='COMPLETADO',consultado_en=now(),total=$4,proxima_consulta=now()+interval '5 minutes'
     WHERE empresa_id=$1 AND tipo=$2 AND periodo=$3`,[empresaId,tipo,periodo,filas.length]);
   });
   return this.listar(empresaId,tipo,periodo);
  } catch(err) {
   const codigo = tipo==='TREGISTRO' && err instanceof Error && err.message.startsWith('CONSTANCIA_')?'PADRON_INCOMPLETO':err instanceof Error && ['PADRON_INCOMPLETO','CAPTCHA_REQUERIDO','CREDENCIALES_RECHAZADAS','NAVEGADOR_NO_ENCONTRADO','TIEMPO_AGOTADO','RESPUESTA_INVALIDA','RESPUESTA_DUPLICADA','REPORTE_TREGISTRO_NO_DISPONIBLE','TREGISTRO_OPCION_NO_DISPONIBLE','TREGISTRO_CONTROLES_NO_DISPONIBLES','MENU_SOL_NO_CONFIRMADO','LOGIN_SOL_NO_DISPONIBLE'].includes(err.message) ? err.message : 'CONSULTA_FALLIDA';
   await db.query(`UPDATE sunat_laboral_sincronizaciones SET estado=$4,proxima_consulta=now()+CASE WHEN $4='REPORTE_TREGISTRO_NO_DISPONIBLE' THEN interval '1 minute' ELSE interval '10 minutes' END WHERE empresa_id=$1 AND tipo=$2 AND periodo=$3`,[empresaId,tipo,periodo,codigo]);
   if(codigo==='REPORTE_TREGISTRO_NO_DISPONIBLE') return this.listar(empresaId,tipo,periodo);
   throw new Error(codigo);
  }
 },
 async importarConstancia(empresaId: string, pdf: Buffer, userId: string) {
  requerirPg();
  const {rows:[empresa]}=await db.query('SELECT ruc FROM empresas WHERE id=$1',[empresaId]);
  if(!empresa) throw new Error('EMPRESA_NO_ENCONTRADA');
  const [fila]=normalizarLaboral('TREGISTRO',[analizarConstanciaAlta(pdf,empresa.ruc)],empresa.ruc,'');
  const registroId=await db.withTenantAndEmpresa(userId,empresaId,async client=>{
   await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['laboral-sunat:'+empresaId]);
   const ocupado=await client.query("SELECT 1 FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND estado IN ('CONSULTANDO','APLICANDO') AND proxima_consulta>now()",[empresaId]);
   if(ocupado.rowCount) throw new Error('Espere a que termine la descarga o revisión en curso antes de importar el PDF.');
   const {rows:[r]}=await client.query(`INSERT INTO sunat_laboral_registros(empresa_id,tipo,periodo,clave,datos,contenido_hash)
     VALUES($1,'TREGISTRO','',$2,$3::jsonb,$4) ON CONFLICT(empresa_id,tipo,clave)
     DO UPDATE SET datos=excluded.datos,contenido_hash=excluded.contenido_hash,sincronizado_en=now() RETURNING id`,[empresaId,fila.clave,JSON.stringify(fila.datos),fila.hash]);
   await client.query(`INSERT INTO sunat_laboral_sincronizaciones(empresa_id,tipo,periodo,estado,proxima_consulta)
     VALUES($1,'TREGISTRO','','SIN_CONSULTA',now()) ON CONFLICT DO NOTHING`,[empresaId]);
   return r.id;
  });
  const resultado=await this.listar(empresaId,'TREGISTRO','');
  return resultado.registros.find(r=>r.id===registroId)!;
 },
 async conRevisionExclusiva<T>(empresaId: string, registroId: string|null, userId: string, aplicar: ()=>Promise<T>): Promise<T> {
  requerirPg();
  const vence=new Date(Date.now()+300000).toISOString();
  const anterior=await db.withTenantAndEmpresa(userId,empresaId,async client=>{
   await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['laboral-sunat:'+empresaId]);
   const ocupado=await client.query("SELECT 1 FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND estado IN ('CONSULTANDO','APLICANDO') AND proxima_consulta>now()",[empresaId]);
   if(ocupado.rowCount) throw new Error('CONSULTA_EN_ESPERA: Hay una descarga o revisión en curso.');
   if(registroId===null){
    const bloqueada=await client.query("SELECT 1 FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND estado IN ('CAPTCHA_REQUERIDO','CREDENCIALES_RECHAZADAS') AND proxima_consulta>now()",[empresaId]);
    if(bloqueada.rowCount) throw Error('Consulta SOL en pausa.');
    await client.query("INSERT INTO sunat_laboral_sincronizaciones(empresa_id,tipo,periodo,estado,proxima_consulta) VALUES($1,'TREGISTRO','','SIN_CONSULTA',now()) ON CONFLICT DO NOTHING",[empresaId]);
   }
   const {rows:[r]}=registroId===null?await client.query("SELECT * FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND tipo='TREGISTRO' AND periodo=''",[empresaId]):
    await client.query(`SELECT c.* FROM sunat_laboral_sincronizaciones c JOIN sunat_laboral_registros s USING(empresa_id,tipo,periodo)
    WHERE s.empresa_id=$1 AND s.id=$2`,[empresaId,registroId]);
   if(!r) throw new Error('DESCARGA_NO_ENCONTRADA');
   await client.query("UPDATE sunat_laboral_sincronizaciones SET estado='APLICANDO',proxima_consulta=$4 WHERE empresa_id=$1 AND tipo=$2 AND periodo=$3",[empresaId,r.tipo,r.periodo,vence]);
   return r;
  });
  // La reserva es persistente y breve: ninguna conexión queda retenida mientras el padrón o el registro contable usan sus propias transacciones.
  try { return await aplicar(); }
  finally {
   await db.query(`UPDATE sunat_laboral_sincronizaciones SET estado=$4,proxima_consulta=$5
    WHERE empresa_id=$1 AND tipo=$2 AND periodo=$3 AND estado='APLICANDO' AND proxima_consulta=$6`,[empresaId,anterior.tipo,anterior.periodo,anterior.estado,anterior.proxima_consulta,vence]);
  }
 },
 async validarHonorario(empresaId: string, id: string, hash: string, datos: any) {
  requerirPg();
  const {rows:[r]}=await db.query(`SELECT s.datos,s.contenido_hash FROM sunat_laboral_registros s
    JOIN sunat_laboral_sincronizaciones c USING(empresa_id,tipo,periodo)
    WHERE s.empresa_id=$1 AND s.id=$2 AND s.tipo='HONORARIOS' AND s.sincronizado_en>=c.consultado_en`,[empresaId,id]);
  if(!r || r.contenido_hash!==hash) throw new Error('DESCARGA_CAMBIO: Actualice y revise nuevamente el recibo.');
  const d=honorario.parse(r.datos);
  const {rows:[anexo]}=await db.query('SELECT numero_documento FROM anexos WHERE empresa_id=$1 AND id=$2',[empresaId,datos.proveedorId]);
  if(d.es_anulado || !['RH','RHE','02','RECIBO POR HONORARIOS'].includes(d.tipo_doc) || anexo?.numero_documento!==d.nro_doc_emisor ||
    datos.serie!==d.serie || datos.numero.replace(/^0+(?=\d)/,'')!==d.numero || datos.fechaEmision!==d.fecha_emision || datos.moneda!==d.moneda || Math.abs(datos.importeBruto-d.renta_bruta)>0.001) {
   throw new Error('RECIBO_INCOMPATIBLE: Confirme emisor, documento, fecha, moneda e importe de la descarga.');
  }
  const {rowCount}=await db.query(`SELECT 1 FROM recibos_honorarios h JOIN anexos a ON a.id=h.proveedor_id AND a.empresa_id=h.empresa_id
   WHERE h.empresa_id=$1 AND a.numero_documento=$2 AND h.serie=$3 AND ltrim(h.numero,'0')=ltrim($4,'0')`,[empresaId,d.nro_doc_emisor,d.serie,d.numero]);
  if(rowCount) throw new Error('RECIBO_YA_REGISTRADO');
  return d.impuesto_renta;
 },
 async aplicarTrabajador(empresaId: string, registroId: string, hash: string, datos: any, userId: string) {
  requerirPg();
  return this.conRevisionExclusiva(empresaId,registroId,userId,async()=>{
  const {rows:[r]}=await db.query(`SELECT s.* FROM sunat_laboral_registros s JOIN sunat_laboral_sincronizaciones c USING(empresa_id,tipo,periodo)
   WHERE s.empresa_id=$1 AND s.id=$2 AND s.tipo='TREGISTRO' AND (s.datos->>'fuente'='CONSTANCIA_PDF' OR (s.datos->>'fuente'='SOL' AND s.sincronizado_en>=c.consultado_en))`,[empresaId,registroId]);
  if (!r || r.contenido_hash!==hash) throw new Error('DESCARGA_CAMBIO: Actualice y revise nuevamente el registro.');
  const t=trabajador.parse(r.datos);
  const tipoDocumento=({'01':'1','04':'4','07':'7'} as const)[t.tip_doc];
  if (datos.numeroDocumento!==t.num_doc || datos.tipoDocumento!==tipoDocumento) throw new Error('DOCUMENTO_INCOMPATIBLE');
  const {rows:[existente]}=await db.query('SELECT id FROM trabajadores WHERE empresa_id=$1 AND tipo_documento=$2 AND numero_documento=$3',[empresaId,tipoDocumento,t.num_doc]);
  if (!datos.fechaIngreso || (t.fecha_cese && t.fecha_cese < datos.fechaIngreso))
    throw new Error('Verifique la fecha de ingreso y la fecha de baja del trabajador.');
  const payload={...datos,fechaCese:t.fecha_cese || '',activo:t.estado==='ACTIVO',motivoCese:t.fecha_cese ? 'BAJA INFORMADA EN T-REGISTRO' : ''};
  const resultado=existente ? await planillaService.actualizarTrabajador(empresaId,existente.id,payload,userId) : await planillaService.crearTrabajador(empresaId,payload,userId);
  await db.query('UPDATE sunat_laboral_registros SET revision_hash=$3 WHERE empresa_id=$1 AND id=$2 AND contenido_hash=$3',[empresaId,registroId,hash]);
  return resultado;
  });
 }
};
