import { randomUUID } from 'node:crypto';
import { db } from '../config/database';
import { Money } from '../utils/decimal';
import { COMPRAS_MEMORIA } from './compraService';
import { VENTAS_MEMORIA } from './ventaService';
import { DECLARACIONES_PDT621_MEMORIA } from './liquidacionIGVService';
import { parametroRepository } from '../repositories/parametroRepository';
import { empresaRepository } from '../repositories/empresaRepository';

import type {ConceptoConciliacionTributaria,TramoCalculoRentaAnual,CalculoDjAnualRenta,ParametrosCalculoDjAnual} from '../../src/types/djRentaAnual';
export type {ConceptoConciliacionTributaria,TramoCalculoRentaAnual,CalculoDjAnualRenta,ParametrosCalculoDjAnual} from '../../src/types/djRentaAnual';
import {rentaAnualReporteService,validarAnioRenta} from './rentaAnualReporteService';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const DECLARACIONES_RENTA_ANUAL_MEMORIA: CalculoDjAnualRenta[] = [];

export function validarParametrosRenta(p?:ParametrosCalculoDjAnual){
 if(!p)return;
 if(p.regimen&&!['REGIMEN_GENERAL','MYPE_TRIBUTARIO'].includes(p.regimen))throw Error('REGIMEN_ANUAL_NO_ADMITIDO');
 if(p.sistemaCompensacionPerdidas&&!['SISTEMA_A','SISTEMA_B'].includes(p.sistemaCompensacionPerdidas))throw Error('SISTEMA_PERDIDAS_INVALIDO');
 for(const k of ['utilidadContableOverride','perdidaArrastrableDeclarada','pagosACuentaMensualesOverride','saldoAFavorAnterior','itanPagado']as const){if(p[k]!==undefined&&(!Number.isFinite(p[k])||(k!=='utilidadContableOverride'&&p[k]!<0)))throw Error('IMPORTE_ANUAL_INVALIDO');}
 for(const lista of [p.adicionesManuales,p.deduccionesManuales]){if(lista!==undefined&&(!Array.isArray(lista)||lista.length>500))throw Error('REPAROS_INVALIDOS');for(const l of lista||[])if(!l||!Number.isFinite(l.monto)||l.monto<0||typeof l.descripcion!=='string'||!l.descripcion.trim()||l.descripcion.length>1000)throw Error('REPARO_INVALIDO');}
}
export const djRentaAnualService = {
 async obtenerGuardado(empresaId:string,anio:number):Promise<CalculoDjAnualRenta|null>{
  validarAnioRenta(anio);
  if(!db.isPostgresConnected()){if(process.env.NODE_ENV!=='test')throw Error('DATABASE_NO_DISPONIBLE');return DECLARACIONES_RENTA_ANUAL_MEMORIA.find(d=>d.empresaId===empresaId&&d.anio===anio)||null;}
  const q=await db.query('SELECT * FROM declaraciones_renta_anual WHERE empresa_id=$1 AND anio=$2',[empresaId,anio]);const r=q.rows[0];if(!r)return null;
  const j=typeof r.reparos_json==='string'?JSON.parse(r.reparos_json):r.reparos_json||{},n=(k:string)=>Number(r[k]||0),creditos={pagosACuentaMensuales:n('pagos_a_cuenta_mensuales'),saldoAFavorAnterior:n('saldo_favor_anterior'),itanPagado:n('itan_pagado')};
  return {id:r.id,empresaId,anio,regimenTributario:r.regimen,uitAplicable:n('uit_aplicada'),ingresosBrutosAnuales:Number(j.resumen?.ingresosBrutosAnuales||0),costoGastoContableAnual:Number(j.resumen?.costoGastoContableAnual||0),utilidadContableAntesImpuestos:n('utilidad_contable'),totalAdiciones:n('total_adiciones'),adicionesDetalle:j.adiciones||[],totalDeducciones:n('total_deducciones'),deduccionesDetalle:j.deducciones||[],rentaNetaAntesPerdidas:n('renta_neta_antes_perdidas'),sistemaCompensacionPerdidas:r.sistema_compensacion_perdidas,perdidaArrastrableDeclarada:n('perdida_arrastrable_declarada'),perdidaCompensadaEjercicio:n('perdida_compensada_ejercicio'),saldoPerdidaArrastrableSiguienteAnio:Money.toNumber(Money.sub(n('perdida_arrastrable_declarada'),n('perdida_compensada_ejercicio'))),rentaNetaImponible:n('renta_neta_imponible'),tramosCalculo:j.resumen?.tramosCalculo||[],impuestoRentaCalculado:n('impuesto_renta_calculado'),tasaEfectiva:Number(j.resumen?.tasaEfectiva||0),totalCreditos:Money.toNumber(Money.add(Money.add(creditos.pagosACuentaMensuales,creditos.saldoAFavorAnterior),creditos.itanPagado)),creditosDetalle:creditos,saldoPorRegularizar:n('saldo_por_regularizar'),saldoAFavorContribuyente:n('saldo_a_favor_contribuyente'),estadoDeclaracion:n('saldo_por_regularizar')>=0?'POR_PAGAR_SUNAT':'SALDO_A_FAVOR',updatedAt:new Date(r.updated_at).toISOString()};
 },
  /**
   * Realiza el cálculo y conciliación tributaria de la Declaración Anual del Impuesto a la Renta
   * (Papeles de trabajo para FV 710) leyendo parámetros de parametros_tributarios.
   */
  async calcularDjAnual(
    empresaId: string,
    anio: number = 2026,
    params?: ParametrosCalculoDjAnual
  ): Promise<CalculoDjAnualRenta> {
    validarAnioRenta(anio);
    const persistente=db.isPostgresConnected();
    if(!persistente&&process.env.NODE_ENV!=='test')throw Error('DATABASE_NO_DISPONIBLE');
    validarParametrosRenta(params);
    const empresa = await empresaRepository.obtenerPorId(empresaId);
    const regimen: 'REGIMEN_GENERAL' | 'MYPE_TRIBUTARIO' =
      params?.regimen ||
      (empresa?.regimenTributario === 'MYPE_TRIBUTARIO' ? 'MYPE_TRIBUTARIO' : 'REGIMEN_GENERAL');

    const fechaRef = `${anio}-12-31`;
    const parametroUit=await parametroRepository.obtenerParametroPorCodigo(`VALOR_UIT_${anio}`,fechaRef);
    if(persistente&&!parametroUit)throw Error('UIT_EJERCICIO_NO_CONFIGURADA: Registre el parámetro oficial del ejercicio en Parámetros tributarios.');
    const uit = parametroUit?Number(parametroUit.valorNumerico):await parametroRepository.obtenerUitPorAnio(anio);
    const tasaMypeTramo1 = await parametroRepository.obtenerValorNumerico('TASA_RENTA_ANUAL_MYPE_T1', 0.10, fechaRef);
    const topeMypeUit = await parametroRepository.obtenerValorNumerico('TRAMO_RENTA_ANUAL_MYPE_UIT', 15, fechaRef);
    const tasaGeneral = await parametroRepository.obtenerValorNumerico('TASA_RENTA_ANUAL_GENERAL', 0.295, fechaRef);

    const guardada=await this.obtenerGuardado(empresaId,anio);
    const estados=persistente?await rentaAnualReporteService.generar(empresaId,anio):null;
    const ventas=persistente?[]:VENTAS_MEMORIA.filter(v=>v.empresaId===empresaId&&v.estado!=='ANULADO'&&String(v.fechaEmision).startsWith(String(anio)));
    const compras=persistente?[]:COMPRAS_MEMORIA.filter(v=>v.empresaId===empresaId&&v.estado!=='ANULADO'&&String(v.fechaEmision).startsWith(String(anio)));
    const totalIngresosVentas=estados?.ingresosBrutos??ventas.reduce((s,v)=>s+Number(v.baseGravada||0)*(v.tipoComprobante==='07'?-1:1),0);
    const totalCostosGastos=estados?.costosGastos??compras.reduce((s,v)=>s+Number(v.baseGravada||0)*(v.tipoComprobante==='07'?-1:1),0);
    const utilidadContable=params?.utilidadContableOverride!==undefined?Money.toNumber(Money.create(params.utilidadContableOverride)):(estados?.utilidadAntesImpuestos??Money.toNumber(Money.sub(totalIngresosVentas,totalCostosGastos)));
    const adiciones:ConceptoConciliacionTributaria[]=params?.adicionesManuales!==undefined?[...params.adicionesManuales]:[...(guardada?.adicionesDetalle||[])];
    const deducciones:ConceptoConciliacionTributaria[]=params?.deduccionesManuales!==undefined?[...params.deduccionesManuales]:[...(guardada?.deduccionesDetalle||[])];

    const totalAdiciones = Money.toNumber(
      adiciones.reduce((acc, a) => Money.add(acc, Number(a.monto) || 0), Money.create(0))
    );

    const totalDeducciones = Money.toNumber(
      deducciones.reduce((acc, d) => Money.add(acc, Number(d.monto) || 0), Money.create(0))
    );

    // Renta Neta antes de compensación de pérdidas arrastrables
    const rentaNetaAntesPerdidas = Math.max(
      0,
      Money.toNumber(Money.sub(Money.add(utilidadContable, totalAdiciones), totalDeducciones))
    );

    // Compensación de pérdidas tributarias arrastrables (Art. 50° TUO LIR)
    const sistemaPerdidas = params?.sistemaCompensacionPerdidas || guardada?.sistemaCompensacionPerdidas || 'SISTEMA_A';
    const perdidaDeclarada = Math.max(0, Number(params?.perdidaArrastrableDeclarada ?? guardada?.perdidaArrastrableDeclarada ?? 0));

    let perdidaCompensada = 0;
    if (perdidaDeclarada > 0 && rentaNetaAntesPerdidas > 0) {
      if (sistemaPerdidas === 'SISTEMA_B') {
        // Sistema B: Compensación máxima hasta el 50% de la renta neta obtenida en el ejercicio
        const limite50 = Money.toNumber(Money.round(Money.mul(rentaNetaAntesPerdidas, 0.50)));
        perdidaCompensada = Math.min(perdidaDeclarada, limite50);
      } else {
        // Sistema A: Compensación hasta el 100% de la renta neta dentro de los 4 años siguientes
        perdidaCompensada = Math.min(perdidaDeclarada, rentaNetaAntesPerdidas);
      }
    }

    const saldoPerdidaSiguiente = Money.toNumber(Money.sub(perdidaDeclarada, perdidaCompensada));
    const rentaNetaImponible = Money.toNumber(Money.sub(rentaNetaAntesPerdidas, perdidaCompensada));

    // Determinación del Impuesto según Régimen (Tasas y tramos desde parametros_tributarios)
    const tramosCalculo: TramoCalculoRentaAnual[] = [];
    let impuestoCalculado = 0;

    if (regimen === 'MYPE_TRIBUTARIO') {
      const topeSolesTramo1 = Money.toNumber(Money.mul(topeMypeUit, uit)); // 15 UIT = S/ 82,500 en 2026
      const baseTramo1 = Math.min(rentaNetaImponible, topeSolesTramo1);
      const impTramo1 = Money.toNumber(Money.round(Money.mul(baseTramo1, tasaMypeTramo1)));
      tramosCalculo.push({
        tramo: `Hasta ${topeMypeUit} UIT (S/ ${topeSolesTramo1.toLocaleString('es-PE')})`,
        topeUit: topeMypeUit,
        topeSoles: topeSolesTramo1,
        baseAfecta: baseTramo1,
        tasaPorcentaje: Number((tasaMypeTramo1 * 100).toFixed(2)),
        impuestoTramo: impTramo1
      });

      const baseTramo2 = Math.max(0, Money.toNumber(Money.sub(rentaNetaImponible, topeSolesTramo1)));
      const impTramo2 = Money.toNumber(Money.round(Money.mul(baseTramo2, tasaGeneral)));
      tramosCalculo.push({
        tramo: `Exceso de ${topeMypeUit} UIT (> S/ ${topeSolesTramo1.toLocaleString('es-PE')})`,
        topeUit: null,
        topeSoles: null,
        baseAfecta: baseTramo2,
        tasaPorcentaje: Number((tasaGeneral * 100).toFixed(2)),
        impuestoTramo: impTramo2
      });

      impuestoCalculado = Money.toNumber(Money.add(impTramo1, impTramo2));
    } else {
      impuestoCalculado = Money.toNumber(Money.round(Money.mul(rentaNetaImponible, tasaGeneral)));
      tramosCalculo.push({
        tramo: 'Tasa Única Régimen General (Art. 55° TUO LIR)',
        topeUit: null,
        topeSoles: null,
        baseAfecta: rentaNetaImponible,
        tasaPorcentaje: Number((tasaGeneral * 100).toFixed(2)),
        impuestoTramo: impuestoCalculado
      });
    }

    const tasaEfectiva = rentaNetaImponible > 0
      ? Number(((impuestoCalculado / rentaNetaImponible) * 100).toFixed(2))
      : 0;

    // Créditos contra el Impuesto (Pagos a cuenta mensuales del ejercicio + Saldo a favor anterior + ITAN)
    let sumaPagosCuentaDeclarados=0;
    if(persistente){
      const pagos=await db.query("SELECT COALESCE(SUM(pago_a_cuenta_renta),0)::numeric total FROM declaraciones_pdt621 WHERE empresa_id=$1 AND periodo LIKE $2 AND estado IN ('PRELIQUIDADO','PRESENTADO')",[empresaId,`${anio}-%`]);
      sumaPagosCuentaDeclarados=Number(pagos.rows[0]?.total||0);
    }else sumaPagosCuentaDeclarados=DECLARACIONES_PDT621_MEMORIA.filter(d=>d.empresaId===empresaId&&d.periodo.startsWith(`${anio}-`)&&d.estado!=='SUSTITUIDA').reduce((s,d)=>Money.toNumber(Money.add(s,d.pagoCuentaRenta)),0);
    const pagosACuentaMensuales=params?.pagosACuentaMensualesOverride!==undefined?Money.toNumber(Money.create(params.pagosACuentaMensualesOverride)):sumaPagosCuentaDeclarados;
    const saldoAFavorAnterior=Number(params?.saldoAFavorAnterior??guardada?.creditosDetalle.saldoAFavorAnterior??0);
    const itanPagado=Number(params?.itanPagado??guardada?.creditosDetalle.itanPagado??0);

    const totalCreditos = Money.toNumber(
      Money.add(Money.add(pagosACuentaMensuales, saldoAFavorAnterior), itanPagado)
    );
    const saldoPorRegularizar = Money.toNumber(Money.sub(impuestoCalculado, totalCreditos));
    const saldoAFavorContribuyente = saldoPorRegularizar < 0 ? Math.abs(saldoPorRegularizar) : 0;

    const resultado: CalculoDjAnualRenta = {
      id: `dj-anual-${empresaId}-${anio}`,
      empresaId,
      anio,
      regimenTributario: regimen,
      uitAplicable: uit,
      ingresosBrutosAnuales: totalIngresosVentas,
      costoGastoContableAnual: totalCostosGastos,
      utilidadContableAntesImpuestos: utilidadContable,
      totalAdiciones,
      adicionesDetalle: adiciones,
      totalDeducciones,
      deduccionesDetalle: deducciones,
      rentaNetaAntesPerdidas,
      sistemaCompensacionPerdidas: sistemaPerdidas,
      perdidaArrastrableDeclarada: perdidaDeclarada,
      perdidaCompensadaEjercicio: perdidaCompensada,
      saldoPerdidaArrastrableSiguienteAnio: saldoPerdidaSiguiente,
      rentaNetaImponible,
      tramosCalculo,
      impuestoRentaCalculado: impuestoCalculado,
      tasaEfectiva,
      totalCreditos,
      creditosDetalle: {
        pagosACuentaMensuales,
        saldoAFavorAnterior,
        itanPagado
      },
      saldoPorRegularizar,
      saldoAFavorContribuyente,
      estadoDeclaracion: saldoPorRegularizar >= 0 ? 'POR_PAGAR_SUNAT' : 'SALDO_A_FAVOR',
      updatedAt: new Date().toISOString()
    };

    const idx = DECLARACIONES_RENTA_ANUAL_MEMORIA.findIndex(
      d => d.empresaId === empresaId && d.anio === anio
    );
    if (!persistente && idx >= 0) {
      DECLARACIONES_RENTA_ANUAL_MEMORIA[idx] = resultado;
    } else if(!persistente) {
      DECLARACIONES_RENTA_ANUAL_MEMORIA.push(resultado);
    }

    if (db.isPostgresConnected() && UUID_REGEX.test(empresaId)) {
      {
        const djId = UUID_REGEX.test(resultado.id || '') ? resultado.id! : randomUUID();
        resultado.id = djId;
        await db.query(`
          INSERT INTO declaraciones_renta_anual (
            id, empresa_id, anio, regimen, uit_aplicada, utilidad_contable,
            total_adiciones, total_deducciones, renta_neta_antes_perdidas,
            sistema_compensacion_perdidas, perdida_arrastrable_declarada, perdida_compensada_ejercicio,
            renta_neta_imponible, impuesto_renta_calculado, pagos_a_cuenta_mensuales,
            saldo_favor_anterior, itan_pagado, saldo_por_regularizar, saldo_a_favor_contribuyente,
            reparos_json, estado, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9,
            $10, $11, $12,
            $13, $14, $15,
            $16, $17, $18, $19,
            $20, 'BORRADOR', CURRENT_TIMESTAMP
          )
          ON CONFLICT (empresa_id, anio) DO UPDATE SET
            regimen = EXCLUDED.regimen,
            uit_aplicada = EXCLUDED.uit_aplicada,
            utilidad_contable = EXCLUDED.utilidad_contable,
            total_adiciones = EXCLUDED.total_adiciones,
            total_deducciones = EXCLUDED.total_deducciones,
            renta_neta_antes_perdidas = EXCLUDED.renta_neta_antes_perdidas,
            sistema_compensacion_perdidas = EXCLUDED.sistema_compensacion_perdidas,
            perdida_arrastrable_declarada = EXCLUDED.perdida_arrastrable_declarada,
            perdida_compensada_ejercicio = EXCLUDED.perdida_compensada_ejercicio,
            renta_neta_imponible = EXCLUDED.renta_neta_imponible,
            impuesto_renta_calculado = EXCLUDED.impuesto_renta_calculado,
            pagos_a_cuenta_mensuales = EXCLUDED.pagos_a_cuenta_mensuales,
            saldo_favor_anterior = EXCLUDED.saldo_favor_anterior,
            itan_pagado = EXCLUDED.itan_pagado,
            saldo_por_regularizar = EXCLUDED.saldo_por_regularizar,
            saldo_a_favor_contribuyente = EXCLUDED.saldo_a_favor_contribuyente,
            reparos_json = EXCLUDED.reparos_json,
            updated_at = CURRENT_TIMESTAMP
        `, [
          djId, empresaId, anio, regimen, uit, utilidadContable,
          totalAdiciones, totalDeducciones, rentaNetaAntesPerdidas,
          sistemaPerdidas, perdidaDeclarada, perdidaCompensada,
          rentaNetaImponible, impuestoCalculado, pagosACuentaMensuales,
          saldoAFavorAnterior, itanPagado, saldoPorRegularizar, saldoAFavorContribuyente,
          JSON.stringify({ adiciones, deducciones, resumen:{ingresosBrutosAnuales:totalIngresosVentas,costoGastoContableAnual:totalCostosGastos,tramosCalculo,tasaEfectiva} })
        ]);
        const existente=await db.query('SELECT id FROM declaraciones_renta_anual WHERE empresa_id=$1 AND anio=$2',[empresaId,anio]);resultado.id=existente.rows[0].id;
      }
    }

    return resultado;
  }
};
