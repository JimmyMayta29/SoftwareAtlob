import {asientoDeOrden, ErrorPlame, filtroPlanilla} from '../services/asientoPlameSol';
import { Router, type Request, type Response } from 'express';
import { db, conContextoEmpresa } from '../config/database';
import { requireEmpresaMembership } from '../middlewares/auth';
import { successResponse, errorResponse } from '../utils/response';
import { turnoSunat } from '../services/turnoSunat';
import { ejecutarLaboralGo } from '../services/laboralSunatService';
import { cryptoService } from '../services/cryptoService';
import { analizarPlame } from '../services/anexoPlame';

const rutas=Router();
const base='/empresas/:id/plame-sol/:anio';
const permiso=requireEmpresaMembership(['ADMINISTRADOR','CONTADOR_SENIOR']);
const mensajes:Record<string,string>={
  CAPTCHA_REQUERIDO:'SUNAT solicita una validación manual. Revise el acceso SOL.',
  CREDENCIALES_RECHAZADAS:'Revise las credenciales SOL de la empresa.',
  CONEXION_REAL_REQUERIDA:'Configure la conexión SOL real de esta empresa.',
  PLAME_ANEXO_INVALIDO:'Un anexo no coincide con su declaración o sus totales. Se conserva la última consulta válida.',
  TIEMPO_AGOTADO:'SUNAT no completó la consulta a tiempo. Intente más tarde.',
  RESPUESTA_INVALIDA:'La consulta del formulario 0601 quedó incompleta. Se conserva la información anterior.',
  MENU_SOL_NO_CONFIRMADO:'No se pudo confirmar el ingreso al Menú SOL de SUNAT. Intente nuevamente.',
  MOTOR_NO_DISPONIBLE:'El conector laboral está ocupado o no está disponible.',
  CONSULTA_FALLIDA:'No se pudo completar la consulta de PLAME. Se conservan los datos anteriores.'
};
function valido(anio:string){
  return /^20\d\d$/.test(anio) && Number(anio)>=2011 && Number(anio)<=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/Lima'}).format());
}

async function iniciar(id:string,anio:string,user:string) {
  const reserva=await db.withTenantAndEmpresa(user,id,async client=>{
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['laboral-sunat:'+id]);
    const {rowCount}=await client.query(`SELECT 1 FROM sunat_laboral_sincronizaciones
      WHERE empresa_id=$1 AND proxima_consulta>now() AND
      (estado IN ('CONSULTANDO','APLICANDO','CAPTCHA_REQUERIDO','CREDENCIALES_RECHAZADAS') OR (tipo='PLAME' AND periodo=$2))`,[id,anio]);
    if(rowCount)return null;
    const {rows:[r]}=await client.query(`INSERT INTO sunat_laboral_sincronizaciones(empresa_id,tipo,periodo,estado,proxima_consulta)
      VALUES($1,'PLAME',$2,'CONSULTANDO',now()+interval '6 minutes')
      ON CONFLICT(empresa_id,tipo,periodo) DO UPDATE SET estado='CONSULTANDO',proxima_consulta=excluded.proxima_consulta RETURNING proxima_consulta::text AS fin`,[id,anio]);
    return r.fin as string;
  });
  if(!reserva)return false;
  // La consulta sobrevive al cierre de la pantalla, sin mantener una conexión PostgreSQL durante el acceso SOL.
  void conContextoEmpresa(id,user,()=>descargar(id,anio,user,reserva)).catch(()=>{ /* la reserva caduca si se interrumpe PostgreSQL */ });
  return true;
}

async function descargar(id:string,anio:string,user:string,fin:string) {
  try {
    const {rows:[c]}=await db.query(`SELECT c.ruc,c.usuario_sol_encrypted,c.clave_sol_encrypted FROM sunat_conexiones c
      JOIN empresas e ON c.empresa_id=e.id AND c.ruc=e.ruc WHERE e.id=$1 AND c.modo_simulado=false`,[id]);
    if(!c || !/^\d{11}$/.test(c.ruc))throw Error('CONEXION_REAL_REQUERIDA');
    const respuesta=await turnoSunat(()=>ejecutarLaboralGo({tipo:'PLAME',periodo:anio,ruc:c.ruc,
      usuario:cryptoService.descifrar(c.usuario_sol_encrypted),clave:cryptoService.descifrar(c.clave_sol_encrypted)}));
    if(respuesta?.codigoError)throw Error(respuesta.codigoError);
    if(respuesta?.tipo!=='PLAME'||respuesta.ruc!==c.ruc||respuesta.periodo!==anio||
       !Array.isArray(respuesta.registros)||respuesta.registros.length>60)throw Error('RESPUESTA_INVALIDA');
    const ordenes=new Set<string>();
    const archivos=respuesta.registros.map((archivo:{name:string;base64:string})=>{
      const {periodo,orden,fecha,hash,totales,trabajadores}=analizarPlame(archivo,c.ruc,anio);
      if(ordenes.has(orden))throw Error('PLAME_ANEXO_INVALIDO');
      ordenes.add(orden);
      return {periodo,orden,hash,datos:{fecha,orden,totales,personas:trabajadores.length,archivo}};
    });
    await db.withTenantAndEmpresa(user,id,async client=>{
      const actual=await client.query(`SELECT 1 FROM sunat_laboral_sincronizaciones s JOIN empresas e ON e.id=s.empresa_id
        WHERE s.empresa_id=$1 AND s.tipo='PLAME' AND s.periodo=$2 AND s.estado='CONSULTANDO' AND s.proxima_consulta=$3 AND e.ruc=$4 FOR UPDATE OF s`,[id,anio,fin,c.ruc]);
      if(!actual.rowCount)throw Error('RESPUESTA_INVALIDA');
      const previas=await client.query("SELECT clave,contenido_hash FROM sunat_laboral_registros WHERE empresa_id=$1 AND tipo='PLAME' AND left(periodo,4)=$2",[id,anio]);
      for(const fila of previas.rows) {
        if(!archivos.some((x:{orden:string;hash:string})=>x.orden===fila.clave && x.hash===fila.contenido_hash))throw Error('PLAME_ANEXO_INVALIDO');
      }
      for(const a of archivos){
        const guardado=await client.query(`INSERT INTO sunat_laboral_registros(empresa_id,tipo,periodo,clave,datos,contenido_hash)
          VALUES($1,'PLAME',$2,$3,$4::jsonb,$5) ON CONFLICT(empresa_id,tipo,clave)
          DO UPDATE SET sincronizado_en=now() WHERE sunat_laboral_registros.contenido_hash=excluded.contenido_hash
          AND sunat_laboral_registros.periodo=excluded.periodo`,[id,a.periodo,a.orden,JSON.stringify(a.datos),a.hash]);
        if(!guardado.rowCount)throw Error('PLAME_ANEXO_INVALIDO');
      }
      await client.query(`UPDATE sunat_laboral_sincronizaciones SET estado='COMPLETADO',total=$3,consultado_en=now(),
        proxima_consulta=now()+interval '5 minutes' WHERE empresa_id=$1 AND tipo='PLAME' AND periodo=$2`,[id,anio,archivos.length]);
    });
  }catch(e){
    const codigo=e instanceof Error && Object.hasOwn(mensajes,e.message)?e.message:'CONSULTA_FALLIDA';
    await db.query(`UPDATE sunat_laboral_sincronizaciones SET estado=$4,proxima_consulta=now()+interval '10 minutes'
      WHERE empresa_id=$1 AND tipo='PLAME' AND periodo=$2 AND proxima_consulta=$3 AND estado='CONSULTANDO'`,[id,anio,fin,codigo]);
  }
}

rutas.post(base+'/sincronizar',permiso,async(req,res)=>{
  const {id,anio}=req.params;
  if(!valido(anio))return errorResponse(res,'Ejercicio inválido.');
  try{
    const iniciado=await iniciar(id,anio,(req as any).user.id);
    return successResponse(res,{iniciado},undefined,iniciado?202:200);
  }catch{return errorResponse(res,'No fue posible iniciar la consulta.',503);}
});

rutas.get(base,permiso,async(req,res)=>{
  const {id,anio}=req.params;
  if(!valido(anio))return errorResponse(res,'Ejercicio inválido.');
  try{
    const {rows:[s]}=await db.query(`SELECT estado,consultado_en,total,greatest(0,ceil(extract(epoch from (proxima_consulta-now()))))::int espera
      FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND tipo='PLAME' AND periodo=$2`,[id,anio]);
    const {rows}=await db.query(`SELECT periodo,clave AS orden,datos->>'fecha' fecha,datos->'totales' totales,datos->'personas' personas
      FROM sunat_laboral_registros WHERE empresa_id=$1 AND tipo='PLAME' AND left(periodo,4)=$2 ORDER BY periodo,fecha DESC,clave DESC`,[id,anio]);
    const {rows:asientos}=await db.query(`SELECT p.mes,a.numero,a.glosa,a.estado,a.origen_id FROM asientos a JOIN periodos p ON p.id=a.periodo_id AND p.empresa_id=a.empresa_id
      JOIN subdiarios s ON s.id=a.subdiario_id AND s.empresa_id=a.empresa_id
      WHERE a.empresa_id=$1 AND p.anio=$2 AND a.estado IN ('CONTABILIZADO','BORRADOR') AND ${filtroPlanilla}`,[id,Number(anio)]);
    const {rows:locales}=await db.query('SELECT mes FROM planillas WHERE empresa_id=$1 AND left(mes,4)=$2',[id,anio]);
    const declaraciones=rows.map(r=>{
      const grupo=rows.filter(x=>x.periodo===r.periodo);
      const ultima=grupo[0].fecha===r.fecha;
      const ambigua=ultima && grupo.filter(x=>x.fecha===r.fecha).length>1;
      const relacionados=asientos.filter(a=>Number(a.mes)===Number(r.periodo.slice(5)));
      const confirmado=relacionados.find(a=>a.estado==='CONTABILIZADO' && (a.origen_id==='PLAME-0601-'+r.periodo+'-'+r.orden || a.glosa.includes('PLAME 0601 '+r.periodo+' | SOL orden '+r.orden+' ')));
      return {...r,local:locales.some(l=>l.mes===r.periodo),vigente:ultima&&!ambigua,ambigua,asiento:confirmado?.numero,conciliar:relacionados.length>(confirmado?1:0)};
    });
    const estado=s?.estado==='CONSULTANDO' && !s.espera?'TIEMPO_AGOTADO':s?.estado;
    res.set('Cache-Control','no-store');
    return successResponse(res,{consulta:s?{...s,estado,mensaje:mensajes[estado]}:null,declaraciones});
  }catch{return errorResponse(res,'No se pudo leer el historial PLAME.',503);}
});

rutas.get(base+'/:orden',permiso,async(req,res)=>{
  const {id,anio,orden}=req.params;
  if(!valido(anio)||!/^\d{7,16}$/.test(orden))return errorResponse(res,'Orden inválida.');
  try {
    const {rows:[row]}=await db.query(`SELECT r.datos->'archivo' archivo,r.contenido_hash,e.ruc FROM sunat_laboral_registros r
      JOIN empresas e ON r.empresa_id=e.id WHERE e.id=$1 AND r.tipo='PLAME' AND r.clave=$2 AND left(r.periodo,4)=$3`,[id,orden,anio]);
    if(!row)return errorResponse(res,'No se encontró la declaración.',404);
    const detalle=analizarPlame(row.archivo,row.ruc,anio);
    if(detalle.hash!==row.contenido_hash||detalle.orden!==orden)throw Error();
    res.set('Cache-Control','no-store');
    if(req.query.zip==='1')return res.attachment('0601-'+detalle.periodo+'-'+orden+'.zip').send(Buffer.from(row.archivo.base64,'base64'));
    const {rows}=await db.query(`SELECT datos->>'tip_doc' tipo, datos->>'num_doc' doc,datos->>'nombre_completo' nombre
      FROM sunat_laboral_registros WHERE empresa_id=$1 AND tipo='TREGISTRO'`,[id]);
    const nombres=new Map(rows.map(d=>[d.tipo+':'+d.doc,d.nombre]));
    return successResponse(res,{...detalle,trabajadores:detalle.trabajadores.map(t=>({...t,nombre:nombres.get(t.documento)}))});
  }catch{return errorResponse(res,'No se pudo verificar el anexo de esta empresa.',422);}
});
async function procesarOrden(req:Request,res:Response){
  const {id,anio,orden}=req.params;
  if(!valido(anio)||!/^\d{7,16}$/.test(orden))return errorResponse(res,'Orden inválida.');
  const publicar=req.method==='POST';
  const revision=publicar?req.body?.revision:undefined;
  if(publicar && (typeof revision!=='string'||!/^[0-9a-f]{64}$/.test(revision)||Object.keys(req.body).length!==1)){
    return errorResponse(res,'Revise la propuesta antes de contabilizar.',400);
  }
  res.set('Cache-Control','no-store');
  try{
    const user=(req as any).user.id;
    const resultado=await db.withTenantAndEmpresa(user,id,c=>asientoDeOrden(c,id,anio,orden,user,revision));
    return successResponse(res,resultado);
  }catch(e){
    if(e instanceof ErrorPlame)return errorResponse(res,e.message,409);
    if(e instanceof Error && e.message==='PLAME_ANEXO_INVALIDO')return errorResponse(res,mensajes.PLAME_ANEXO_INVALIDO,422);
    return errorResponse(res,'No se pudo procesar la orden. Revise el período, el ZIP y las cuentas de planilla.',422);
  }
}
rutas.get(base+'/:orden/asiento',permiso,procesarOrden);
rutas.post(base+'/:orden/contabilizar',permiso,procesarOrden);
export default rutas;
