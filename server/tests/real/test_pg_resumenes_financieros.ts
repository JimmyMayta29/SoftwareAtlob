import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { Pool } from 'pg';

const url = process.env.TEST_DATABASE_URL;
assert(url, 'TEST_DATABASE_URL_REQUERIDA');
const destino = new URL(url);
assert.equal(destino.pathname, '/atlob_test');
assert(['localhost', '127.0.0.1', '[::1]'].includes(destino.hostname));
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = '';
process.env.DOTENV_CONFIG_PATH = '';
delete process.env.EMPRESA_DATABASE_CONFIG;
delete process.env.EMPRESA_DATABASE_PROVISION_URL;
for (const nombre of ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SUNAT_ENCRYPTION_KEY', 'BACKUP_ENCRYPTION_KEY']) process.env[nombre] = randomBytes(32).toString('hex');
const { db, setPostgresPool, conContextoEmpresa } = await import('../../config/database');
const { runMigrations } = await import('../../db/migrate');
const { empresaRepository } = await import('../../repositories/empresaRepository');
const { asientoService } = await import('../../services/asientoService');
const { librosEEFFService: libros } = await import('../../services/librosEEFFService');
const pool = new Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 5000 });
setPostgresPool(pool);
const ruc = (base: string) => base + ((11 - [5,4,3,2,7,6,5,4,3,2].reduce((s,p,i) => s + p * Number(base[i]), 0) % 11) % 10);
try {
  await runMigrations();
  const actor = randomUUID(), tenant = randomUUID();
  await pool.query("INSERT INTO tenants(id,nombre) VALUES($1,'Prueba de resúmenes financieros')", [tenant]);
  await pool.query("INSERT INTO usuarios_estudio(id,email,password_hash,nombre,rol_global) VALUES($1,$2,'fixture','Prueba','ADMINISTRADOR')", [actor, actor + '@example.invalid']);
  const empresas: Array<{ id: string }> = [];
  for (const numero of [1, 2]) {
    const empresa = await empresaRepository.crear({ tenantId: tenant, usuarioId: actor, codigoEmpresa: randomUUID().slice(0,8),
      ruc: ruc('209912140' + numero), razonSocial: 'Empresa de resumen ' + numero, regimenTributario: 'REGIMEN_GENERAL',
      domicilioFiscal: 'Prueba', monedaPrincipal: 'PEN', ejercicio: 2026, metodoInventario: 'PERIODICO' });
    empresas.push(empresa);
    await conContextoEmpresa(empresa.id, actor, async () => {
      for (const [codigo, nombre, tipo] of [['1041', 'Banco personalizado de prueba', 'ACTIVO'], ['5011', 'Capital personalizado de prueba', 'PATRIMONIO']]) {
        await db.query(`INSERT INTO plan_cuentas(empresa_id,codigo,nombre,nivel,tipo_cuenta,permite_movimiento,is_active)
          VALUES($1,$2,$3,4,$4,true,true) ON CONFLICT(empresa_id,codigo) DO UPDATE SET nombre=EXCLUDED.nombre`, [empresa.id,codigo,nombre,tipo]);
      }
      const crear = (periodo: string, monto: number, subdiario = '05') => asientoService.crearAsiento(empresa.id, {
        periodoId: periodo, subdiarioId: subdiario, fecha: periodo.slice(0,4) + '-' + (periodo.endsWith('-00') ? '01' : periodo.slice(5)) + '-01',
        glosa: 'Prueba de agregación', moneda: 'PEN', origen: 'MANUAL', detalles: [
          { cuentaId: 'cta-1041', debe: monto, haber: 0 }, { cuentaId: 'cta-5011', debe: 0, haber: monto },
        ],
      }, actor);
      const regla = await db.query(`SELECT cuenta_destino_debe,cuenta_destino_haber FROM plan_cuentas
        WHERE empresa_id=$1 AND codigo='639'`,[empresa.id]);
      assert.deepEqual(regla.rows, [{cuenta_destino_debe:'911',cuenta_destino_haber:'791'}]);
      if (numero === 2) {
        await crear('2026-09', 99999, '00');
        const flujo=await libros.generarEstadoFlujoEfectivo(empresa.id,'2026-09');
        assert.equal(flujo.saldoInicialEfectivo,99999,'La apertura de un mes intermedio no es un cobro operativo');
        assert.equal(flujo.actividadesFinanciamiento.aportesCapital,0);
        assert.equal(flujo.estaConciliado,true);
        return;
      }
      await crear('2026-00', 1000, '00');
      await crear('2026-01', 10.1);
      for (const monto of [0.2, 0.3, 12.31]) await crear('2026-09', monto);
      await crear('2026-09', 20, '09');
      const extornado = await crear('2026-09', 7.77);
      await asientoService.anular(extornado.id, 'Prueba de paridad con extorno', actor, empresa.id);
      for (const periodo of ['2026-01', '2026-09']) for (const acumulado of [false, true]) {
        const mayor = await libros.generarLibroMayor(empresa.id, periodo, acumulado);
        const balance = await libros.generarBalanceComprobacion(empresa.id, periodo, acumulado);
        assert.deepEqual(balance.filas.map(f => [f.codigoCuenta, f.sumasDebe, f.sumasHaber, f.saldoDeudor, f.saldoAcreedor]),
          mayor.cuentas.map(f => [f.codigoCuenta, f.totalDebe, f.totalHaber, f.saldoDeudor, f.saldoAcreedor]));
        for (const incluirCierreYAjustes of [false, true]) {
          const apuntes = await libros.obtenerAsientosContabilizados(empresa.id, periodo, acumulado, incluirCierreYAjustes);
          const referencia = new Map<string, { debe: number; haber: number }>();
          for (const asiento of apuntes) for (const linea of asiento.items) {
            const suma = referencia.get(linea.codigoCuenta) || { debe: 0, haber: 0 };
            suma.debe = Math.round((suma.debe + linea.debe) * 100) / 100;
            suma.haber = Math.round((suma.haber + linea.haber) * 100) / 100;
            referencia.set(linea.codigoCuenta, suma);
          }
          const hoja = await libros.generarHojaTrabajo10Columnas(empresa.id, periodo, { acumuladoAlMes: acumulado, incluirCierreYAjustes });
          assert.deepEqual(hoja.filas.map(f => [f.codigoCuenta, f.montosDebe, f.montosHaber]),
            [...referencia].sort(([a],[b]) => a.localeCompare(b)).map(([codigo,suma]) => [codigo,suma.debe,suma.haber]));
        }
      }
      const obtener = libros.obtenerAsientosContabilizados;
      try {
        libros.obtenerAsientosContabilizados = async () => { throw Error('NO_MATERIALIZAR_DIARIO_EN_RESUMEN'); };
        const balance = await libros.generarBalanceComprobacion(empresa.id, '2026-09', true);
        const hoja = await libros.generarHojaTrabajo10Columnas(empresa.id, '2026-09');
        assert(balance.filas.length && hoja.filas.length);
        assert(hoja.filas.some(f => f.nombreCuenta === 'Banco personalizado de prueba'));
        assert(balance.filas.every(f => f.sumasDebe < 99999 && f.sumasHaber < 99999));
      } finally { libros.obtenerAsientosContabilizados = obtener; }

      // No duplicar el destino explícito. Completar la parte sin asignar y revertir las notas de crédito.
      const gasto = async (monto: number, asignado = 0) => {
        const linea = (codigo:string, valor:number) => ({
          cuentaId:'cta-'+codigo, debe:Math.max(0,valor), haber:Math.max(0,-valor)
        });
        return asientoService.crearAsiento(empresa.id, {
          periodoId:'2026-11', subdiario:'08', fecha:'2026-11-30', glosa:'Destino de prueba', origen:'AJUSTE',
          detalles:[linea('639',monto),linea('1041',-monto),
            ...(asignado ? [linea('941',asignado),linea('791',-asignado)] : [])]
        },actor);
      };
      await gasto(100.01);
      await gasto(40,40);
      await gasto(25,10);
      await gasto(-5);
      const h = await libros.generarHojaTrabajo10Columnas(empresa.id,'2026-11',{acumuladoAlMes:false});
      assert.equal(h.resultadoEjercicio.naturaleza,-160.01);
      assert.equal(h.resultadoEjercicio.funcion,h.resultadoEjercicio.naturaleza);
      assert.equal(h.filas.find(f=>f.codigoCuenta==='911')?.saldoDeudor,110.01);
      assert.equal(h.filas.find(f=>f.codigoCuenta==='791')?.saldoAcreedor,160.01);
      const er = await libros.generarEstadoResultados(empresa.id,'2026-11',false);
      assert.equal(er.porFuncion.gastosPendientes,110.01);
      assert.equal(er.porFuncion.gastosAdministracion,50);
      assert.equal(er.porFuncion.utilidadNeta,er.porNaturaleza.utilidadNeta);
      await assert.rejects(()=>gasto(100,101),/DESTINO_INCOMPLETO/);
    });
  }
  await conContextoEmpresa(empresas[0].id, actor, async () => {
    await assert.rejects(() => libros.generarHojaTrabajo10Columnas(empresas[1].id,'2026-09'), /CONTEXTO_EMPRESA_INCOMPATIBLE/);
  });
  console.log('RESUMENES_FINANCIEROS_PG=APROBADO: paridad con Diario y Mayor, decimales, apertura, cierre, extorno, datos persistentes y empresa aislada.');
} finally { setPostgresPool(null,false); await pool.end(); }
