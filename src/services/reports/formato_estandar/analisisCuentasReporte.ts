import Decimal from 'decimal.js';
import type {EstandarReportDefinition,ColumnaReporteEstandar} from './formatoEstandarEngine';
import type {EmpresaCliente} from '../../../types';
export function definirReporteAnalisis(empresa:EmpresaCliente,periodo:string,tab:string,datos:any,contexto:string):EstandarReportDefinition{
 let columnas:ColumnaReporteEstandar[]=[],filas:any[]=[],titulo='Análisis de cuentas',sumas:Record<string,number>={};
 const texto=(id:string,label:string)=>({id,label});const monto=(id:string,label:string,sumar=false)=>({id,label,isNumeric:true,sumar,align:'right' as const});
 if(tab==='movimientos'){
  titulo='Movimientos de cuentas';columnas=[texto('fecha','Fecha'),texto('cuenta','Cuenta'),texto('anexo','RUC / DNI'),texto('nombre','Tercero'),texto('doc','Documento'),texto('voucher','Asiento'),texto('glosa','Glosa'),monto('debe','Debe S/',true),monto('haber','Haber S/',true),monto('saldoDocumento','Saldo documento S/')];
  filas=datos.map((m:any)=>({fecha:m.fechaContable,cuenta:m.codigoCuenta,anexo:m.anexoNumeroDoc,nombre:m.anexoRazonSocial,doc:[m.docTipo,m.docSerie,m.docNumero].filter(Boolean).join('-'),voucher:m.voucherNumero,glosa:m.glosaLinea||m.glosaAsiento,debe:m.debePen,haber:m.haberPen,saldoDocumento:m.saldoDocumentoPen}));
 }else if(tab==='antiguedad'){
  titulo='Partidas pendientes y antigüedad';columnas=[texto('cuenta','Cuenta'),texto('anexo','RUC / DNI'),texto('nombre','Tercero'),texto('doc','Documento'),texto('fecha','Emisión'),texto('vencimiento','Vencimiento'),monto('saldo','Saldo S/',true),...['0_30','31_60','61_90','mas90'].map((id,i)=>monto(id,['0–30 días','31–60 días','61–90 días','Más de 90 días'][i],true))];
  filas=datos.partidas.map((p:any)=>({cuenta:p.codigoCuenta,anexo:p.anexoNumeroDoc,nombre:p.anexoRazonSocial,doc:[p.docTipo,p.docSerie,p.docNumero].filter(Boolean).join('-'),fecha:p.fechaEmision,vencimiento:p.fechaVencimiento,saldo:p.saldoTotal,'0_30':p.tramo0_30,'31_60':p.tramo31_60,'61_90':p.tramo61_90,mas90:p.tramoMas90}));
 }else if(tab==='evolucion'){
  titulo='Evolución anual de cuenta';columnas=[texto('nombreMes','Mes'),monto('debePen','Debe S/',true),monto('haberPen','Haber S/',true),monto('saldoNetoPen','Movimiento neto S/',true),monto('variacionPct','Variación %')];filas=datos.meses;
 }else if(tab==='control'){
  titulo='Control de auxiliares';columnas=[texto('codigoCuenta','Cuenta'),texto('nombreCuenta','Denominación'),texto('moduloAuxiliar','Auxiliar'),monto('saldoContable','Contable S/'),monto('saldoAuxiliar','Auxiliar S/'),monto('diferencia','Diferencia S/'),texto('estado','Estado')];filas=datos;
 }else{
  titulo='Alertas del análisis contable';columnas=[texto('severidad','Prioridad'),texto('codigoCuenta','Cuenta'),texto('titulo','Alerta'),texto('descripcion','Detalle'),texto('voucherNumero','Asiento'),monto('monto','Importe S/')];filas=datos;
 }
 for(const c of columnas.filter(c=>c.sumar))sumas[c.id]=filas.reduce((s,f)=>s.plus(f[c.id]??0),new Decimal(0)).toNumber();
 return {titulo,orientacion:'landscape',moneda:'SOLES',empresa:{razonSocial:empresa.razonSocial,ruc:empresa.ruc,direccion:empresa.direccionFiscal||'',periodo},columnas,grupos:[{grupoId:tab,tituloGrupo:contexto,filas,totalesGrupo:{}}],totalesGenerales:sumas};
}
