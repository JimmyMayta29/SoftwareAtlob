import Decimal from 'decimal.js';
import { ASIENTO_CONTABILIZADO_SQL } from '../utils/asientoContabilizadoSql';

export type MovimientoFlujo = { cuenta:string; importe:string|number; inicial:boolean; efectivo:boolean };

// Agrupar antes de enviar datos a Node evita reconstruir el diario y el mayor completos.
// El saldo de apertura y el saldo de control se leen de la cuenta 10 de forma independiente.
export const SQL_FLUJO = `
  WITH caja AS (
    SELECT DISTINCT d.asiento_id
    FROM plan_cuentas c JOIN asiento_detalle d ON d.empresa_id=c.empresa_id AND d.cuenta_id=c.id
    WHERE c.empresa_id=$1 AND c.codigo LIKE '10%'
  )
  SELECT left(c.codigo,2) cuenta, sum(d.haber-d.debe)::text importe,
    (p.codigo_periodo=$3 OR coalesce(a.origen='APERTURA',false) OR s.codigo='00'
      OR (NOT $4::boolean AND p.codigo_periodo<$2)) inicial,
    caja.asiento_id IS NOT NULL efectivo
  FROM asientos a
    JOIN periodos p ON p.empresa_id=a.empresa_id AND p.id=a.periodo_id
    JOIN subdiarios s ON s.empresa_id=a.empresa_id AND s.id=a.subdiario_id
    JOIN asiento_detalle d ON d.empresa_id=a.empresa_id AND d.asiento_id=a.id
    JOIN plan_cuentas c ON c.empresa_id=d.empresa_id AND c.id=d.cuenta_id
    LEFT JOIN caja ON caja.asiento_id=a.id
  WHERE a.empresa_id=$1 AND p.codigo_periodo BETWEEN $3 AND $2 AND ${ASIENTO_CONTABILIZADO_SQL}
    AND (c.codigo LIKE '10%' OR ($4::boolean OR p.codigo_periodo=$2))
  GROUP BY 1,3,4`;

export function calcularFlujo(empresaId:string, periodo:string, filas:MovimientoFlujo[]){
  // Importes con signo acreedor. Las cuentas analíticas y sus contrapartidas se excluyen juntas.
  type Rubro='inicio'|'mayor'|'clientes'|'proveedores'|'remuneraciones'|'tributos'|'otros'|'inversion'|
    'capital'|'deuda'|'resultado'|'noMonetario'|'cobrar'|'existencias'|'pagar'|'otrosAjustes';
  const sumas=new Map<Rubro,Decimal>();
  const saldo=(k:Rubro)=>sumas.get(k)??new Decimal(0);
  const sumar=(k:Rubro,n:Decimal)=>sumas.set(k,saldo(k).plus(n));
  const valor=(k:Rubro)=>saldo(k).toNumber();
  for(const {cuenta:c,importe,inicial,efectivo} of filas){
    const n=new Decimal(importe);
    if(c==='10'){
      sumar('mayor',n.neg());
      if(inicial)sumar('inicio',n.neg());
      continue;
    }
    if(inicial||c==='79'||c.startsWith('9')||c.startsWith('0'))continue;
    if(efectivo && /^3[0-8]$/.test(c)){sumar('inversion',n);continue;}
    if(efectivo && ['45','50','52'].includes(c)){sumar(c==='45'?'deuda':'capital',n);continue;}
    if(efectivo){
      if(['12','13','70'].includes(c))sumar('clientes',n);
      else if(['42','43'].includes(c))sumar('proveedores',n);
      else if(c==='41')sumar('remuneraciones',n);
      else if(c==='40')sumar('tributos',n);
      else sumar('otros',n);
    }
    // Método indirecto por naturaleza, con variaciones del balance y movimientos sin efectivo.
    if(/^[67]/.test(c)||c==='88')sumar('resultado',n);
    else if(['19','29','39','48'].includes(c))sumar('noMonetario',n);
    else if(/^1[2-8]$/.test(c))sumar('cobrar',n);
    else if(c.startsWith('2'))sumar('existencias',n);
    else if(/^4[0-47]$/.test(c))sumar('pagar',n);
    else if(/^[1-5]/.test(c))sumar('otrosAjustes',n);
  }
  const operacion=saldo('clientes').plus(saldo('proveedores')).plus(saldo('remuneraciones')).plus(saldo('tributos')).plus(saldo('otros'));
  const indirecto=saldo('resultado').plus(saldo('noMonetario')).plus(saldo('cobrar')).plus(saldo('existencias')).plus(saldo('pagar')).plus(saldo('otrosAjustes'));
  const financiacion=saldo('capital').plus(saldo('deuda'));
  const variacion=operacion.plus(saldo('inversion')).plus(financiacion);
  const final=saldo('inicio').plus(variacion);
  return {
    periodo,empresaId,saldoInicialEfectivo:valor('inicio'),saldoCuenta10Mayor:valor('mayor'),
    actividadesOperacion:{
      cobranzasClientes:valor('clientes'),pagosProveedores:saldo('proveedores').neg().toNumber(),
      pagosRemuneraciones:saldo('remuneraciones').neg().toNumber(),pagosTributos:saldo('tributos').neg().toNumber(),
      otros:valor('otros'),netoOperacion:operacion.toNumber()
    },
    indirecto:{resultado:valor('resultado'),noMonetario:valor('noMonetario'),cobrar:valor('cobrar'),
      existencias:valor('existencias'),pagar:valor('pagar'),otrosAjustes:valor('otrosAjustes'),netoOperacion:indirecto.toNumber()},
    actividadesInversion:{compraActivoFijo:saldo('inversion').neg().toNumber(),netoInversion:valor('inversion')},
    actividadesFinanciamiento:{aportesCapital:valor('capital'),prestamosPagosFinancieros:valor('deuda'),netoFinanciamiento:financiacion.toNumber()},
    variacionNetaEfectivo:variacion.toNumber(),saldoFinalEfectivo:final.toNumber(),
    estaConciliado:final.eq(saldo('mayor'))&&operacion.eq(indirecto)
  };
}
