import { centrosDelPadron } from './centroCostoGasto';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { analizarPlame } from './anexoPlame';
import { asientoService, type DetalleInput } from './asientoService';

type Declaracion = ReturnType<typeof analizarPlame>;
export class ErrorPlame extends Error {}
function exigir(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new ErrorPlame(mensaje);
}

// Concepto de la tabla 22 -> cuenta de devengo y, para aportes patronales, su pasivo.
const reglas: Record<string, [string, string?]> = {
  '0103':['6212'], '0104':['6212'], '0105':['6211'], '0106':['6211'], '0107':['6211'],
  '0114':['6215'], '0115':['6211'], '0118':['6215'], '0121':['6211'], '0122':['6211'],
  '0201':['622'], '0306':['622'], '0902':['622'], '0909':['625'], '0916':['1699'],
  '0917':['625'], '0922':['625'],
  '0601':['417'], '0605':['40173'], '0606':['417'], '0607':['4032'], '0608':['417'],
  '0701':['1412'], '0704':['6211'], '0705':['6211'], '0706':['4699'],
  '0803':['6274','4699'], '0804':['6271','4031'], '0806':['6273','4031'], '0811':['6271','4039']
};
const observaciones: Record<string,string> = {
  '0701':'Conciliar los adelantos con las entregas anteriores.',
  '0706':'Identificar el destinatario de los otros descuentos (4699).',
  '0803':'Conciliar el seguro de vida con las pólizas registradas.',
  '0916':'Revisar el reembolso del subsidio de EsSalud (1699).',
  '0917':'Verificar el sustento de las condiciones de trabajo.',
  '0922':'Verificar los bienes o importes sin libre disposición.'
};
export type LineaSol = {cuenta:string; detalle:string; debe:number; haber:number; documento?:string; nombre?:string; centro?:string};
export function resumirDevengo(d:Declaracion, nombres:Map<string,string>, centros = new Map<string,string>()) {
  const gastosPorCentro = new Map<string,Map<string,number>>();
  const saldos = new Map<string,number>(), conceptos = new Map<string,Set<string>>();
  const avisos = new Set<string>(), sinCuenta = new Set<string>(), personas:LineaSol[]=[];
  const acumular=(cuenta:string, valor:number, concepto:string)=>{
    const total=(saldos.get(cuenta)??0)+valor;
    exigir(Number.isSafeInteger(total),'El importe supera el límite permitido.');
    saldos.set(cuenta,total);
    if(!conceptos.has(cuenta)) conceptos.set(cuenta,new Set());
    conceptos.get(cuenta)!.add(concepto);
  };
  for (const t of d.trabajadores) {
    exigir(t.ingresos===t.pagado && t.neto>=0,'Hay diferencias entre lo devengado y lo pagado por trabajador. Revise los saldos antes de contabilizar.');
    exigir(t.pagado>=t.descuentos,'Los descuentos declarados superan lo pagado en un trabajador. Revise o rectifique el período antes de contabilizar.');
    for (const l of t.lineas) {
      const grupo=l.codigo.slice(0,2);
      const monto=grupo==='06'||grupo==='08'?l.importe:grupo==='07'?l.pagado:l.devengado;
      if(!monto) continue;
      const regla=reglas[l.codigo];
      if(!regla){sinCuenta.add(l.codigo);continue;}
      if(observaciones[l.codigo]) avisos.add(l.codigo+' · '+observaciones[l.codigo]);
      acumular(regla[0],grupo==='06'||grupo==='07'?-monto:monto,l.codigo);
      if (regla[0].startsWith('62')) {
        const centro = centros.get(t.documento) || 'PENDIENTE';
        const grupoCentro = gastosPorCentro.get(regla[0]) || new Map<string,number>();
        grupoCentro.set(centro,(grupoCentro.get(centro) || 0) + (grupo === '07' ? -monto : monto));
        gastosPorCentro.set(regla[0],grupoCentro);
      }
      if(regla[1]) acumular(regla[1],-monto,l.codigo);
    }
    if(!t.neto) continue;
    const nombre=nombres.get(t.documento)?.trim();
    if(!nombre) avisos.add('Hay trabajadores sin nombre en T-Registro. Se conservará su documento PLAME.');
    personas.push({cuenta:'4111',documento:t.documento,nombre,
      detalle:t.documento+' · '+(nombre||'Neto por pagar'),debe:0,haber:t.neto});
  }
  exigir(!sinCuenta.size,'Falta definir la cuenta de los conceptos PLAME '+[...sinCuenta].join(', ')+'.');
  const lineas:LineaSol[]=[];
  for(const [cuenta,saldo] of [...saldos].sort(([a],[b])=>a.localeCompare(b))){
    if(!saldo) continue;
    const codigos=[...conceptos.get(cuenta)!].sort();
    const obs=codigos.some(c=>observaciones[c]);
    lineas.push({cuenta,detalle:(obs?'OBS · ':'')+'PLAME '+codigos.join(', '),debe:Math.max(0,saldo),haber:Math.max(0,-saldo)});
  }
  lineas.push(...personas);
  exigir(personas.reduce((n,l)=>n+l.haber,0)===d.totales.neto,'El detalle por trabajador no coincide con el neto declarado.');
  return {lineas,avisos:[...avisos],gastosPorCentro};
}

export const filtroPlanilla = `a.origen<>'DESTINO' AND NOT EXISTS (
  SELECT 1 FROM asientos an WHERE an.empresa_id=a.empresa_id AND an.asiento_extorno_id=a.id
) AND (s.codigo='07' OR a.origen='PLANILLA' OR a.glosa ILIKE '%PLAME%' OR a.glosa ILIKE '%planilla%')`;
export async function asientoDeOrden(c:PoolClient, empresa:string, anio:string, orden:string, actor:string, confirmar?:string) {
  const escribir=confirmar!==undefined;
  if(escribir) await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['laboral-sunat:'+empresa]);
  const {rows:[sync]}=await c.query(`SELECT estado='CONSULTANDO' AND proxima_consulta>now() ocupado
    FROM sunat_laboral_sincronizaciones WHERE empresa_id=$1 AND tipo='PLAME' AND periodo=$2 FOR SHARE`,[empresa,anio]);
  exigir(!sync?.ocupado,'Espere a que termine la consulta de PLAME.');
  const {rows:[r]}=await c.query(`SELECT e.ruc,r.periodo,r.datos->'archivo' archivo,r.contenido_hash,r.datos->>'fecha' fecha
    FROM sunat_laboral_registros r JOIN empresas e ON e.id=r.empresa_id
    WHERE r.empresa_id=$1 AND r.tipo='PLAME' AND r.clave=$2 AND left(r.periodo,4)=$3 AND e.is_active AND NOT e.es_demo`,
    [empresa,orden,anio]);
  exigir(r,'Orden PLAME no disponible para esta empresa.');
  const d=analizarPlame(r.archivo,r.ruc,anio);
  exigir(d.periodo===r.periodo && d.orden===orden && d.hash===r.contenido_hash && d.fecha===r.fecha,'El ZIP ya no coincide con la orden. Actualice la consulta.');
  const mes=d.periodo;
  if(escribir) await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[empresa+':'+mes]);
  const {rows:[p]}=await c.query(`SELECT p.id,p.estado,s.id AS sub FROM periodos p
    JOIN subdiarios s ON s.empresa_id=p.empresa_id AND s.codigo='07' AND s.activo
    WHERE p.empresa_id=$1 AND p.codigo_periodo=$2 AND p.anio=$3 AND p.mes=$4 FOR SHARE OF p,s`,[empresa,mes,Number(anio),Number(mes.slice(5))]);
  exigir(p?.estado==='ABIERTO','Revise el período contable y el subdiario 07. Ambos deben estar habilitados.');
  const otra=await c.query(`SELECT 1 FROM sunat_laboral_registros WHERE empresa_id=$1 AND tipo='PLAME' AND periodo=$2
    AND clave<>$3 AND (datos->>'fecha' >= $4 OR datos->>'fecha' IS NULL) LIMIT 1`,[empresa,mes,orden,d.fecha]);
  exigir(!otra.rowCount,'Existe otra presentación de fecha igual o posterior. Revise el historial.');
  const local=await c.query('SELECT 1 FROM planillas WHERE empresa_id=$1 AND mes=$2 LIMIT 1',[empresa,mes]);
  exigir(!local.rowCount,'Ya existe una planilla local. Revise ese mes en Planilla mensual.');
  const asociado=await c.query(`SELECT 1 FROM asientos a JOIN subdiarios s ON s.empresa_id=a.empresa_id AND s.id=a.subdiario_id
    WHERE a.empresa_id=$1 AND a.periodo_id=$2 AND a.estado IN ('BORRADOR','CONTABILIZADO')
      AND ${filtroPlanilla} LIMIT 1`,[empresa,p.id]);
  exigir(!asociado.rowCount,'Ya existe un asiento o borrador de planilla. Revise el mes antes de continuar.');
  const {rows:padron}=await c.query(`SELECT datos->>'tip_doc' tipo,datos->>'num_doc' doc,datos->>'nombre_completo' nombre,
    datos->>'cargo' cargo, datos->>'fecha_ingreso' ingreso, datos->>'fecha_cese' cese
    FROM sunat_laboral_registros WHERE empresa_id=$1 AND tipo='TREGISTRO'`,[empresa]);
  const {rows:fichas}=await c.query(`SELECT tipo_documento,numero_documento,centro_costo FROM trabajadores
    WHERE empresa_id=$1 AND centro_costo IS NOT NULL AND fecha_ingreso<($2::date+interval '1 month')
      AND (fecha_cese IS NULL OR fecha_cese>=$2::date) ORDER BY fecha_ingreso,id`, [empresa,mes+'-01']);
  const centros = centrosDelPadron(padron,mes);
  const locales = new Map<string,string>();
  for(const f of fichas){
    const clave=String(f.tipo_documento).padStart(2,'0')+':'+f.numero_documento;
    const centro=f.centro_costo.trim().toUpperCase();
    locales.set(clave, locales.has(clave) && locales.get(clave)!==centro ? 'PENDIENTE' : centro);
  }
  for(const [clave,centro] of locales) centros.set(clave,centro);
  const {lineas,avisos,gastosPorCentro}=resumirDevengo(d,new Map(padron.map(t=>[t.tipo+':'+t.doc,t.nombre])),centros);
  const {rows:plan}=await c.query(`SELECT id,codigo,nombre,cuenta_destino_debe,cuenta_destino_haber FROM plan_cuentas
    WHERE empresa_id=$1 AND is_active AND NOT coalesce(es_inactiva,false) AND permite_movimiento
      AND (codigo=ANY($2::text[]) OR codigo LIKE '9%' OR codigo LIKE '79%') FOR SHARE`,
    [empresa,[...new Set(lineas.map(l=>l.cuenta))]]);
  const cuentas=new Map(plan.map(t=>[t.codigo,t]));
  const destinos=new Map<string,{cuenta:string; centro?:string; saldo:number}>();
  function sumarDestino(cuenta:string, centro:string|undefined, importe:number) {
    const clave=JSON.stringify([cuenta,centro]);
    destinos.set(clave,{cuenta,centro,saldo:(destinos.get(clave)?.saldo??0)+importe});
  }
  for(const l of lineas){
    const cuenta=cuentas.get(l.cuenta);
    exigir(cuenta,'Revise la cuenta '+l.cuenta+' del plan contable. Debe estar activa y admitir movimientos.');
    if(!l.cuenta.startsWith('62'))continue;
    const debe=cuenta.cuenta_destino_debe, haber=cuenta.cuenta_destino_haber;
    exigir(debe?.startsWith('9')&&haber?.startsWith('79')&&cuentas.has(debe)&&cuentas.has(haber),'Configure las cuentas de destino de '+l.cuenta+' antes de contabilizar.');
    const reparto=gastosPorCentro.get(l.cuenta)!;
    if(reparto.size===1) l.centro=[...reparto.keys()][0];
    for(const [centro,importe] of reparto){
      const porFuncion:Record<string,string>={ADMINISTRACION:'941',VENTAS:'951',PRODUCCION:'921'};
      const funcion=debe==='911' && porFuncion[centro] ? porFuncion[centro] : debe;
      exigir(cuentas.has(funcion),'Habilite la cuenta de destino '+funcion+' para '+centro+'.');
      sumarDestino(funcion,centro,importe);
    }
    sumarDestino(haber,undefined,l.haber-l.debe);
  }
  for(const {cuenta,centro,saldo} of destinos.values()){
    if(saldo) lineas.push({cuenta,centro,debe:Math.max(saldo,0),haber:Math.max(-saldo,0),
      detalle:cuenta==='911'?'OBS · Pendiente de distribución por función':'Destino de planilla'+(centro?' · '+centro:'')});
  }
  lineas.sort((a,b)=>Number(b.debe>0)-Number(a.debe>0)||b.cuenta.localeCompare(a.cuenta));
  const total=lineas.reduce((n,l)=>n+l.debe,0);
  exigir(total>0 && Number.isSafeInteger(total) && total===lineas.reduce((n,l)=>n+l.haber,0),'El asiento no tiene importes o no está cuadrado.');
  const fecha=new Date(Date.UTC(Number(anio),Number(mes.slice(5)),0)).toISOString().slice(0,10);
  const detalle=lineas.map(l=>({...l,denominacion:cuentas.get(l.cuenta).nombre}));
  const revision=createHash('sha256').update(JSON.stringify([empresa,d.hash,detalle])).digest('hex');
  const cuentasDestino=new Set([...destinos.values()].map(v=>v.cuenta));
  const destino=detalle.filter(l=>cuentasDestino.has(l.cuenta));
  const origen=detalle.filter(l=>!cuentasDestino.has(l.cuenta));
  const totalDestino=destino.reduce((n,l)=>n+l.debe,0);
  exigir(totalDestino===destino.reduce((n,l)=>n+l.haber,0),'El destino debe cuadrar por separado.');
  if(!escribir)return {periodo:mes,fecha,orden,lineas:origen,destino,totalDestino,avisos,revision,total:total-totalDestino,neto:d.totales.neto};
  exigir(confirmar===revision,'Cambió la propuesta. Vuelva a revisarla antes de contabilizar.');
  const detalles:DetalleInput[]=lineas.map((l,i)=>{
    const [tipo,doc]=l.documento?.split(':')??[];
    return {linea:i+1,cuentaId:cuentas.get(l.cuenta).id,cuentaCodigo:l.cuenta,centroCostoCodigo:l.centro,
      debe:l.debe/100,haber:l.haber/100,glosaLinea:l.detalle.slice(0,200),
      anexoTipoDoc:tipo ? (/^0[147]$/.test(tipo) ? tipo[1] : '0') : undefined,anexoNumero:doc,anexoNombre:l.nombre?.slice(0,200)};
  });
  const borrador=await asientoService.crearBorrador(empresa,{periodoId:p.id,subdiarioId:p.sub,fecha,moneda:'PEN',tipoCambio:1,
    glosa:'PLAME 0601 '+mes+' | SOL orden '+orden+' del '+d.fecha+' | '+d.trabajadores.length+' trabajadores'+(avisos.length?' | OBS Revisar conceptos declarados':''),
    origen:'PLANILLA',origenId:'PLAME-0601-'+mes+'-'+orden,detalles},actor,c);
  const asiento=await asientoService.contabilizar(borrador.id,empresa,actor,undefined,c);
  return {numero:asiento.numero,destinoNumero:asiento.destinoNumero,cuo:asiento.cuo,periodo:mes,orden};
}
