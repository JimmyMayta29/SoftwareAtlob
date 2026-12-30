import AdmZip from 'adm-zip';
import { createHash } from 'node:crypto';
import { crc32, inflateRawSync } from 'node:zlib';

function validar(ok:unknown):asserts ok {
  if (!ok) throw new Error('PLAME_ANEXO_INVALIDO');
}

// Los importes de IDA y DDJ se concilian en céntimos, sin recalcular la nómina.
function centimos(v:string) {
  validar(typeof v==='string' && (!v || /^\d{1,10}(?:\.\d{1,2})?$/.test(v)));
  const [soles,fraccion=''] = v.split('.');
  return Number(soles)*100 + Number(fraccion.padEnd(2,'0'));
}
export type TotalesPlame = {ingresos:number; pagado:number; descuentos:number; aportes:number; neto:number};
function inicial():TotalesPlame {return {ingresos:0,pagado:0,descuentos:0,aportes:0,neto:0};}
export function analizarPlame(archivo:{name:string;base64:string}, ruc:string, anio:string) {
  const m=/^(20\d{2})(0[1-9]|1[0-2])\|(\d{7,16})\|(\d\d)\/(\d\d)\/(20\d\d)$/.exec(archivo?.name);
  validar(m && m[1]===anio && /^\d{11}$/.test(ruc) && typeof archivo.base64==='string' && archivo.base64.length<15_000_000);
  const [,,mes,orden,dia,mm,aaaa]=m;
  const periodo=anio+'-'+mes, fecha=[aaaa,mm,dia].join('-');
  validar(!isNaN(Date.parse(fecha)) && new Date(fecha).toISOString().slice(0,10)===fecha && fecha>=periodo+'-01');
  const bytes=Buffer.from(archivo.base64,'base64');
  validar(bytes.length<=10*1024*1024);
  const zip=new AdmZip(bytes);
  const entradas=zip.getEntries();
  validar(entradas.length>0 && entradas.length<=120);
  const tablas=new Map<string,string[][]>();
  const hash=createHash('sha256').update(archivo.name);
  let restante=24*1024*1024;
  for(const entry of entradas.sort((a,b)=>a.entryName<b.entryName?-1:1)){
    const tipo=entry.entryName.split('.').pop()!.toUpperCase();
    const h=entry.header;
    validar(!entry.isDirectory && !/[\\/\0:]/.test(entry.entryName) && h.size<=restante && [0,8].includes(h.method));
    restante-=h.size;
    const raw=entry.getCompressedData();
    const b=h.method===0?raw:inflateRawSync(raw,{maxOutputLength:h.size+1});
    validar(b.length===h.size && crc32(b)===(h.crc>>>0));
    hash.update(entry.entryName).update(createHash('sha256').update(b).digest());
    if(!['DJM','IDA','DDJ','JOR'].includes(tipo)) continue;
    validar(!tablas.has(tipo));
    const filas=b.toString('latin1').split(/\r?\n/).filter(Boolean).map(row=>row.trim().split('|'));
    validar(filas.every(row=>row[0]==='0601' && row[1]===ruc && row[2]===anio+mes));
    tablas.set(tipo,filas);
  }
  const cabecera=tablas.get('DJM');
  validar(cabecera?.length===1);
  const detalles=tablas.get('IDA'), resumen=tablas.get('DDJ'), jornada=tablas.get('JOR');
  // No interpretar un anexo incompleto como una nómina vacía.
  validar(resumen?.length && detalles?.length && jornada?.length===resumen.length && resumen.length<=15000);
  const clave=(r:string[],i=5)=>{
    validar(/^\d{2}$/.test(r[i]) && /^[A-Z0-9]{4,16}$/.test(r[i+1]));
    return r[i]+':'+r[i+1];
  };
  const jornadas=new Set(jornada.map(r=>clave(r,11)));
  const conceptos=new Map<string,Map<string,number[]>>();
  for(const r of detalles){
    const key=clave(r);
    const grupo=conceptos.get(key)??new Map<string,number[]>();
    validar(/^\d{4}$/.test(r[7]) && !grupo.has(r[7]) && r.length>=12);
    grupo.set(r[7],r.slice(8,12).map(centimos));
    conceptos.set(key,grupo);
  }
  const totales=inicial();
  const trabajadores=resumen.map(r=>{
    const key=clave(r), grupo=conceptos.get(key);
    validar(grupo && jornadas.delete(key));
    conceptos.delete(key);
    const suma=inicial();
    const lineas=Array.from(grupo,([codigo,[devengado,pagado,base,importe]])=>{
      const familia=codigo.slice(0,2);
      if(familia==='07') suma.descuentos+=pagado;
      else if(familia==='06') suma.descuentos+=importe;
      else if(familia==='08') suma.aportes+=importe;
      else {suma.ingresos+=devengado; suma.pagado+=pagado;}
      return {codigo,devengado,pagado,base,importe};
    });
    suma.neto=Math.max(0,suma.pagado-suma.descuentos);
    validar(centimos(r[8])===suma.ingresos && centimos(r[9])===suma.pagado &&
      centimos(r[10])+centimos(r[11])===suma.descuentos && centimos(r[12])===suma.aportes && centimos(r[15])===suma.neto);
    for(const k of Object.keys(totales) as (keyof TotalesPlame)[]){
      totales[k]+=suma[k]; validar(Number.isSafeInteger(totales[k]));
    }
    return {documento:key,...suma,lineas};
  });
  validar(!conceptos.size && !jornadas.size);
  return {periodo,orden,fecha,trabajadores,totales,hash:hash.digest('hex')};
}
