export interface ArchivoExportado {nombre:string;contenido:string;base64:string;filas:number;estructura:string;descripcion:string}
const estructuras:Record<string,[string,string]>={jor:['E14','Jornada laboral'],snl:['E15','Días subsidiados y no laborados'],rem:['E18','Ingresos, tributos y descuentos'],toc:['E26','Otras condiciones del trabajador'],'4ta':['E20','Comprobantes de cuarta categoría']};
const invalido=()=>new Error('ARCHIVO_EXPORTACION_INVALIDO: Vuelva a generar los archivos de la planilla.');
export function bytesArchivo(archivo:Pick<ArchivoExportado,'base64'>):Uint8Array<ArrayBuffer> {
 try { return Uint8Array.from(atob(archivo.base64),c=>c.charCodeAt(0)); } catch { throw invalido(); }
}
export function normalizarArchivosExportacion(respuesta:any):ArchivoExportado[] {
 const catalogo=respuesta?.archivosDetalle ?? respuesta?.archivos;
 if(!catalogo||typeof catalogo!=='object'||Array.isArray(catalogo)) throw invalido();
 const archivos=new Map<string,ArchivoExportado>();
 for(const valor of Object.values(catalogo) as any[]) {
  if(valor?.incluidoEnZip===false) continue;
  if(!valor||typeof valor.nombre!=='string'||!(/^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/).test(valor.nombre)||typeof valor.contenido!=='string') throw invalido();
  if([...valor.contenido].some(c=>c.charCodeAt(0)>255)) throw invalido();
  const base64=valor.base64 ?? btoa(valor.contenido);
  if(typeof base64!=='string') throw invalido();
  const bytes=bytesArchivo({base64});
  if(bytes.length!==valor.contenido.length||bytes.some((b,i)=>b!==valor.contenido.charCodeAt(i))) throw invalido();
  const anterior=archivos.get(valor.nombre);
  if(anterior) {if(anterior.base64!==base64) throw invalido();continue;}
  const extension=valor.nombre.split('.').pop()!.toLowerCase();
  const [estructura,descripcion]=estructuras[extension] ?? ['Archivo','Archivo generado'];
  archivos.set(valor.nombre,{nombre:valor.nombre,contenido:valor.contenido,base64,estructura,descripcion,filas:valor.contenido.split(/\r\n|\n|\r/).filter((l:string)=>l.length>0).length});
 }
 if(!archivos.size) throw invalido();
 return [...archivos.values()];
}
