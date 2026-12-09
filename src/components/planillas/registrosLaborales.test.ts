import assert from 'node:assert/strict';
import { unirTrabajadores, unirHonorarios, puedeRegistrarHonorario, type RegistroLaboralSunat } from './registrosLaborales';
import type { ReciboHonorarioApi } from '../../api/tesoreriaPlanillaApi';

const descarga=(datos:Record<string,any>,extra:Partial<RegistroLaboralSunat>={}):RegistroLaboralSunat=>({
 id:'descarga',hash:'hash',datos,revisado:false,contabilizado:false,presente:true,...extra
});
const persona={tip_doc:'01',num_doc:'90000001',nombres:'Persona',ape_pat:'Prueba',ape_mat:'Uno',estado:'ACTIVO',sueldo_basico:0};
const local={id:'local',tipoDocumento:'1',numeroDocumento:'90000001',sueldoBase:1800,sistemaPensiones:'AFP'};
const r=descarga(persona);
const combinados=unirTrabajadores([local],[r]);
assert.equal(combinados.length,1,'El tipo 01 de SUNAT coincide con el tipo 1 local');
assert.equal(combinados[0].sueldoBase,1800,'La descarga no reemplaza parámetros de planilla sin revisión');
assert.equal(combinados[0].sistemaPensiones,'AFP');
assert.equal(combinados[0].descargaSunat?.revisado,false);
assert.equal((local as any).descargaSunat,undefined,'No altera el padrón persistido ni la caché');
const nueva=unirTrabajadores([],[r]);
assert.equal(nueva[0].soloDescarga,true);
assert.equal(nueva[0].sueldoBase,undefined,'No presenta remuneración cero como confirmada');
assert.equal(nueva[0].sistemaPensiones,'Sin confirmar','No inventa ONP');

const datos={nro_doc_emisor:'10900000001',serie:'E001',numero:'0007',fecha_emision:'2026-11-05',
 razon_emisor:'Persona de prueba',moneda:'PEN',renta_bruta:2000,impuesto_renta:160,renta_neta:1840,tipo_doc:'RH',es_anulado:false};
const rh=descarga(datos);
const registrado={id:'recibo-local',proveedorRuc:datos.nro_doc_emisor,serie:'E001',numero:'7',importeBruto:2000} as ReciboHonorarioApi;
assert.equal(unirHonorarios([registrado],[rh],'empresa-prueba').length,1,'No duplica un recibo contabilizado aunque el estado de sincronización esté atrasado');
const recibos=unirHonorarios([],[rh],'empresa-prueba');
assert.equal(recibos[0].estado,'Pendiente de revisión');
assert.equal(recibos[0].asientoId,undefined,'La descarga no genera asiento');
assert.equal(recibos[0].netoPagar,1840);
assert.equal(unirHonorarios([],[{...rh,datos:{...datos,renta_neta:1839.99}}],'empresa-prueba')[0].netoPagar,1839.99,'Muestra el neto informado por SUNAT, sin sustituirlo por un cálculo local');
assert.equal(recibos[0].empresaId,'empresa-prueba');
assert.equal(unirHonorarios([],[{...rh,contabilizado:true}],'empresa-prueba').length,0);
assert.equal(puedeRegistrarHonorario(rh),true);
for(const bloqueado of [{...rh,presente:false},{...rh,contabilizado:true},
 {...rh,datos:{...datos,es_anulado:true}},{...rh,datos:{...datos,tipo_doc:'FACTURA'}}]) {
 assert.equal(puedeRegistrarHonorario(bloqueado),false,'Exige presencia, tipo válido y recibo vigente sin contabilización previa');
}
assert.equal(unirHonorarios([],[{...rh,presente:false}],'empresa-prueba')[0].estado,'Sin confirmar en SUNAT');
assert.equal(unirHonorarios([],[{...rh,datos:{...datos,tipo_doc:'FACTURA'}}],'empresa-prueba')[0].estado,'Tipo de documento no compatible');
console.log('Tablas laborales: deduplicación, revisión previa y conservación de datos locales verificadas.');
