import assert from 'node:assert/strict';
import { calcularProyeccionCaja, tesoreriaService } from './tesoreriaService';
import { db } from '../config/database';

const datos = calcularProyeccionCaja('2026-12-08', '100.10', [
  {tipo:'CXC',fecha:'2026-12-07',importe:'0.20'},
  {tipo:'CXC',fecha:'2026-12-14',importe:'0.30'},
  {tipo:'CXP',fecha:'2026-12-15',importe:'25.50'},
  {tipo:'CXP',fecha:'2026-12-29',importe:'100'},
  {tipo:'CXC',fecha:'2027-01-05',importe:'9999'},
  {tipo:'CXP',fecha:null,importe:'50'}
]);
assert.equal(datos.semanas[0].cobros,0.5);
assert.equal(datos.semanas[0].saldoFinal,100.6);
assert.equal(datos.semanas[1].saldoInicial,100.6);
assert.equal(datos.semanas[1].saldoFinal,75.1);
assert.equal(datos.semanas[3].saldoFinal,-24.9);
assert.equal(datos.semanas[3].hasta,'2027-01-04');
assert.equal(datos.vencidoCobrar,0.2);
assert.equal(datos.sinVencimiento.pagar,50);
const conectado = db.isPostgresConnected;
const query = db.query;
try {
  let escrituras = 0;
  db.isPostgresConnected=()=>true;
  db.query=async(sql: string) => { if (/INSERT|UPDATE|DELETE/i.test(sql)) escrituras++; return {rows:[],rowCount:0} as any; };
  assert.deepEqual(await tesoreriaService.listarCuentas('empresa'),[]);
  assert.equal(escrituras,0,'Consultar cuentas no crea cuentas de ejemplo');
  db.isPostgresConnected=()=>false;
  await assert.rejects(tesoreriaService.obtenerProyeccionCaja('empresa','PEN'),/DATABASE_NO_DISPONIBLE/);
}finally { db.isPostgresConnected=conectado; db.query=query; }
console.log('Proyección: centavos exactos, vencidos, límites semanales, año nuevo y falta de conexión verificados.');
