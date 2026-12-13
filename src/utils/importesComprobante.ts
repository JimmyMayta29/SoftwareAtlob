import {Money} from '../../server/utils/decimal';

export function importeComprobanteSoles(c:{moneda?:string;tipoCambio?:number;tipoComprobante?:string;tipoDoc?:string},importe:number|undefined|null):number {
 const tc=c.moneda==='USD'?Number(c.tipoCambio):1;
 if(!Number.isFinite(tc)||tc<=0)throw new Error('TIPO_CAMBIO_INVALIDO: Revise el comprobante en dólares.');
 const monto=Money.create(importe||0);
 return Money.toNumber(Money.round(Money.times((c.tipoComprobante??c.tipoDoc)==='07'?monto.abs().negated():monto,tc)));
}
