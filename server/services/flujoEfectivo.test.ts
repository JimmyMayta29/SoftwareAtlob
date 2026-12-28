import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularFlujo, type MovimientoFlujo } from './flujoEfectivo';
import { construirEstructuraFlujoEfectivo } from '../../src/services/reports/formato_estandar/estadosFinancierosHelper';
import { combinarFichas, reportesPadron } from './reportesPadron';

const asiento=(debe:string,haber:string,valor:number,inicial=false):MovimientoFlujo[]=>{
  const efectivo=[debe,haber].includes('10');
  return [{cuenta:debe,importe:-valor,inicial,efectivo},{cuenta:haber,importe:valor,inicial,efectivo}];
};

test('Flujo directo e indirecto con apertura, crédito, depreciación, destinos y transferencias',()=>{
 const movimientos=[
  ...asiento('10','50',1000,true),...asiento('12','70',200),...asiento('10','12',120),
  ...asiento('63','42',60),...asiento('94','79',60),...asiento('42','10',20),
  ...asiento('68','39',15),...asiento('33','10',90),...asiento('10','45',100),
  ...asiento('10','10',600),...asiento('45','10',30)
 ];
 const f=calcularFlujo('a','2026-11',movimientos);
 assert.equal(f.indirecto.resultado,125);
 assert.equal(f.indirecto.noMonetario,15);
 assert.equal(f.indirecto.cobrar,-80);
 assert.equal(f.indirecto.pagar,40);
 assert.equal(f.indirecto.netoOperacion,100);
 assert.equal(f.actividadesOperacion.netoOperacion,100);
 assert.equal(f.saldoInicialEfectivo,1000);
 assert.equal(f.saldoFinalEfectivo,1080);
 assert.equal(f.estaConciliado,true);
 const directo=construirEstructuraFlujoEfectivo(f,f,'2026-11','directo');
 const indirecto=construirEstructuraFlujoEfectivo(f,f,'2026-11','indirecto');
 assert.equal(indirecto.saldoFinalActual,directo.saldoFinalActual);
 assert.equal(indirecto.saldoFinalAnterior,1080);
 assert(indirecto.lineas.some(l=>l.id==='fe-op-resultado'&&l.actual===125));
 assert(!directo.lineas.some(l=>l.id==='fe-op-resultado'));
 assert.equal(calcularFlujo('a','2026-11',movimientos.slice(0,-1)).estaConciliado,false);
});

test('Padrón de auditoría incluye las fichas todavía no aplicadas y evita duplicados',()=>{
 const remoto={tip_doc:'01',num_doc:'12345678',ape_pat:'Del Río',ape_mat:'Paz',nombres:'Prueba',
  estado:'CESADO',fecha_ingreso:'2026-01-01',sueldo_basico:1200,regimen_pensionario:'ONP'};
 const fichas=combinarFichas([],[remoto]);
 assert.equal(fichas[0].activo,false);
 const locales=[{...fichas[0],tipoDocumento:'1',sueldoBase:1300}];
 assert.deepEqual(combinarFichas(locales,[remoto]),locales);
 const datos=reportesPadron(fichas,'20123456789');
 assert.equal(datos.reportes.length,3);
 for(const r of datos.reportes)assert(r.lineas===1&&r.contenido.includes('Del Río | Paz'));
});
