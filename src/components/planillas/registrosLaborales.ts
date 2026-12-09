import type { ReciboHonorarioApi } from '../../api/tesoreriaPlanillaApi';

export interface RegistroLaboralSunat {
 id: string; hash: string; datos: Record<string, any>; revisado: boolean;
 trabajador_id?: string; contabilizado: boolean; presente: boolean;
}

const identidadTrabajador = (tipo: string, numero: string) => `${String(tipo).replace(/^0+/, '')}:${numero}`;
const identidadRecibo = (ruc: string, serie: string, numero: string) => `${ruc}:${serie.toUpperCase()}:${numero.replace(/^0+/, '') || '0'}`;
const tiposHonorario = ['RH','RHE','RECIBO POR HONORARIOS','02'];

export function unirTrabajadores(locales: any[], descargas: RegistroLaboralSunat[]) {
 const filas = locales.map(t=>({...t,descargaSunat:undefined as RegistroLaboralSunat | undefined}));
 const porId = new Map(filas.map(t=>[t.id,t]));
 const porDocumento = new Map(filas.map(t=>[identidadTrabajador(t.tipoDocumento,t.numeroDocumento),t]));
 for(const r of descargas) {
  const d = r.datos;
  const local = porId.get(r.trabajador_id) || porDocumento.get(identidadTrabajador(d.tip_doc,d.num_doc));
  if(local) { local.descargaSunat=r; continue; }
  filas.push({id:r.id, tipoDocumento:d.tip_doc, numeroDocumento:d.num_doc, nombres:d.nombres,
   apellidos:`${d.ape_pat} ${d.ape_mat}`.trim(), cargo:d.cargo, tipoContrato:d.tipo_contrato, fechaIngreso:d.fecha_ingreso,
   regimenLaboral:d.regimen_laboral || 'Sin confirmar', sistemaPensiones:d.regimen_pensionario || 'Sin confirmar',
   sueldoBase:d.sueldo_basico || undefined, activo:d.estado==='ACTIVO', descargaSunat:r, soloDescarga:true});
 }
 return filas;
}

export type FilaHonorario = Omit<ReciboHonorarioApi,'estado'> & {estado:string;descargaSunat?:RegistroLaboralSunat};
export function unirHonorarios(locales: ReciboHonorarioApi[], descargas: RegistroLaboralSunat[], empresaId: string): FilaHonorario[] {
 const filas:FilaHonorario[] = [...locales];
 const identidades = new Set(locales.map(h=>identidadRecibo(h.proveedorRuc || '',h.serie,h.numero)));
 for(const r of descargas) {
  const d = r.datos;
  const identidad = identidadRecibo(d.nro_doc_emisor,d.serie,d.numero);
  if(r.contabilizado || identidades.has(identidad)) continue;
  identidades.add(identidad);
  filas.push({id:r.id, empresaId, periodoId:'', proveedorId:'', proveedorRuc:d.nro_doc_emisor,
   proveedorNombre:d.razon_emisor, serie:d.serie, numero:d.numero, fechaEmision:d.fecha_emision,
   moneda:d.moneda, tipoCambio:d.moneda==='PEN'?1:0, importeBruto:d.renta_bruta,
   retencion:d.impuesto_renta, netoPagar:d.renta_neta, aplicaRetencion:d.impuesto_renta>0,
   tasaRetencion:0.08, suspensionCuarta:false, cuentaGasto:'', glosa:d.descripcion, version:0,
   estado:!r.presente?'Sin confirmar en SUNAT':d.es_anulado?'ANULADO':!tiposHonorario.includes(d.tipo_doc)?'Tipo de documento no compatible':'Pendiente de revisión', descargaSunat:r});
 }
 return filas;
}

export function puedeRegistrarHonorario(r: RegistroLaboralSunat) {
 return r.presente && !r.contabilizado && !r.datos.es_anulado && tiposHonorario.includes(r.datos.tipo_doc);
}
