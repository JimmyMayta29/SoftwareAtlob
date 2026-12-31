import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { parse } from 'dotenv';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Pool, type PoolClient } from 'pg';

const envConfig = fs.existsSync('.env') ? parse(fs.readFileSync('.env', 'utf8')) : {};
const connectionString = process.env.TEST_DATABASE_URL || envConfig.TEST_DATABASE_URL || 'postgresql://contabilidad_app:Craxker29@localhost:5432/atlob_test';

async function ejecutar() {
  console.log('========================================================================');
  console.log('🏛️ VALIDACIÓN INTEGRAL EN POSTGRESQL REAL: FASE C (REPORTES Y CONCILIACIÓN)');
  console.log('========================================================================\n');

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = connectionString;

  let pool = new Pool({ connectionString, connectionTimeoutMillis: 10000 });
  const { setPostgresPool, conContextoEmpresa } = await import('../../config/database');
  setPostgresPool(pool, true);
  const { env } = await import('../../config/env');
  const { apiRoutes } = await import('../../routes');

  const { librosEEFFService } = await import('../../services/librosEEFFService');
  const { saldosService } = await import('../../services/saldosService');
  const { asientoService, ASIENTOS_MEMORIA } = await import('../../services/asientoService');
  const { cierreAnualService } = await import('../../services/cierreAnualService');
  const { periodoService } = await import('../../services/periodoService');
  const { aperturaCierreService } = await import('../../services/aperturaCierreService');
  const { pleExportService } = await import('../../services/pleExportService');
  const { archivoValidadorService } = await import('../../services/archivoValidadorService');
  const { subdiarioService } = await import('../../services/subdiarioService');
  const { planillaService, PLANILLAS_MEMORIA } = await import('../../services/planillaService');

  let client = await pool.connect();

  const tenantId = crypto.randomUUID();
  let usuarioEfectivoId = crypto.randomUUID();
  const empresaId = crypto.randomUUID();
  const ruc = '20999000033';
  const periodo = '2026-03';
  const ejercicioId = crypto.randomUUID();
  const periodoId = crypto.randomUUID();

  try {
    console.log('--- 1. SEMBRADO DE EMPRESA Y CONFIGURACIÓN CONTABLE BASE ---');
    await client.query('BEGIN');

    await client.query(`
      INSERT INTO tenants (id, nombre)
      VALUES ($1, 'Tenant Fase C')
      ON CONFLICT (id) DO NOTHING
    `, [tenantId]);

    const userRes = await client.query(`
      INSERT INTO usuarios_estudio (id, email, password_hash, nombre, rol_global, is_active)
      VALUES ($1, 'admin.fasec@atlob.pe', '$2b$10$abcdefghijklmnopqrstuv', 'Admin Fase C', 'ADMINISTRADOR', true)
      ON CONFLICT (email) DO UPDATE SET is_active = true
      RETURNING id
    `, [usuarioEfectivoId]);
    usuarioEfectivoId = userRes.rows[0].id;

    await client.query(`
      INSERT INTO empresas (
        id, tenant_id, codigo_empresa, ruc, razon_social, nombre_comercial,
        regimen_tributario, domicilio_fiscal, moneda_principal, is_active
      ) VALUES (
        $1, $2, 'EMP-FASE-C', $3, 'COMERCIAL FASE C S.A.C.', 'FASE C STORE',
        'MYPE_TRIBUTARIO', 'AV. LOS VENCEDORES 789, LIMA', 'PEN', true
      )
    `, [empresaId, tenantId, ruc]);

    // Buscar rol ADMINISTRADOR en roles
    const { rows: rolRows } = await client.query(`SELECT id FROM roles WHERE codigo = 'ADMINISTRADOR' LIMIT 1`);
    const rolAdminId = rolRows.length > 0 ? rolRows[0].id : crypto.randomUUID();
    if (rolRows.length === 0) {
      await client.query(`INSERT INTO roles (id, codigo, nombre) VALUES ($1, 'ADMINISTRADOR', 'Administrador General')`, [rolAdminId]);
    }

    await client.query(`
      SELECT set_config('app.usuario_id', $1, false),
             set_config('app.user_id', $1, false),
             set_config('app.empresa_id', $2, false),
             set_config('app.current_empresa_id', $2, false)
    `, [usuarioEfectivoId, empresaId]);

    await client.query(`
      INSERT INTO membresias (id, usuario_id, empresa_id, rol_id, is_active)
      VALUES ($1, $2, $3, $4, true)
    `, [crypto.randomUUID(), usuarioEfectivoId, empresaId, rolAdminId]);
    await client.query(`
      INSERT INTO usuario_empresa (usuario_id, empresa_id, rol_en_empresa, estado)
      VALUES ($1, $2, 'ADMINISTRADOR', 'ACTIVO')
    `, [usuarioEfectivoId, empresaId]);

    await client.query(`
      INSERT INTO ejercicios (id, empresa_id, anio, estado)
      VALUES ($1, $2, 2026, 'ABIERTO')
    `, [ejercicioId, empresaId]);

    await client.query(`
      INSERT INTO periodos (id, empresa_id, ejercicio_id, mes, anio, codigo_periodo, estado)
      VALUES ($1, $2, $3, 3, 2026, $4, 'ABIERTO')
    `, [periodoId, empresaId, ejercicioId, periodo]);

    const subdiariosConfig = [
      { codigo: '00', descripcion: 'APERTURA', tipo: 'APERTURA' },
      { codigo: '01', descripcion: 'REGISTRO DE COMPRAS', tipo: 'COMPRAS' },
      { codigo: '02', descripcion: 'REGISTRO DE VENTAS', tipo: 'VENTAS' },
      { codigo: '03', descripcion: 'COBRANZAS Y CAJA', tipo: 'COBRANZAS' },
      { codigo: '04', descripcion: 'PAGOS A PROVEEDORES', tipo: 'PAGOS' },
      { codigo: '05', descripcion: 'BANCOS Y CUENTAS CORRIENTES', tipo: 'BANCOS' },
      { codigo: '06', descripcion: 'CAJA CHICA', tipo: 'CAJA' },
      { codigo: '07', descripcion: 'PLANILLA DE REMUNERACIONES', tipo: 'PLANILLA' },
      { codigo: '08', descripcion: 'RECIBOS POR HONORARIOS', tipo: 'HONORARIOS' },
      { codigo: '09', descripcion: 'CIERRE CONTABLE ANUAL', tipo: 'CIERRE' },
      { codigo: '10', descripcion: 'ASIENTOS DE DIARIO Y PROVISIONES', tipo: 'DIARIO' },
      { codigo: '11', descripcion: 'COSTO DE VENTAS Y DESTINO', tipo: 'DESTINO' },
    ];

    const subMap = new Map<string, string>();
    for (const sub of subdiariosConfig) {
      const sId = crypto.randomUUID();
      await client.query(`
        INSERT INTO subdiarios (id, empresa_id, codigo, descripcion, tipo, is_active)
        VALUES ($1, $2, $3, $4, $5, true)
      `, [sId, empresaId, sub.codigo, sub.descripcion, sub.tipo]);
      subMap.set(sub.codigo, sId);
    }

    const planCuentas = [
      { c: '1021', n: 'Fondos fijos', tipo: 'ACTIVO', cl: 'ACTIVO_CORRIENTE' },
      { c: '1041', n: 'Cuentas corrientes operativas', tipo: 'ACTIVO', cl: 'ACTIVO_CORRIENTE' },
      { c: '1212', n: 'Emitidas en cartera', tipo: 'ACTIVO', cl: 'ACTIVO_CORRIENTE' },
      { c: '20111', n: 'Mercaderías manufacturadas', tipo: 'ACTIVO', cl: 'ACTIVO_CORRIENTE' },
      { c: '40111', n: 'IGV - Cuenta propia', tipo: 'PASIVO', cl: 'PASIVO_CORRIENTE' },
      { c: '4212', n: 'Facturas por pagar emitidas', tipo: 'PASIVO', cl: 'PASIVO_CORRIENTE' },
      { c: '5011', n: 'Capital social pagado', tipo: 'PATRIMONIO', cl: 'PATRIMONIO' },
      { c: '5911', n: 'Utilidades acumuladas', tipo: 'PATRIMONIO', cl: 'PATRIMONIO' },
      { c: '6011', n: 'Mercaderías manufacturadas', tipo: 'GASTO', cl: 'NO_APLICA' },
      { c: '6111', n: 'Variación de mercaderías', tipo: 'GASTO', cl: 'NO_APLICA' },
      { c: '6321', n: 'Servicios de asesoría', tipo: 'GASTO', cl: 'NO_APLICA' },
      { c: '676', n: 'Diferencia de cambio - Pérdida', tipo: 'GASTO', cl: 'NO_APLICA' },
      { c: '69121', n: 'Mercaderías - Costo de ventas', tipo: 'GASTO', cl: 'NO_APLICA' },
      { c: '70121', n: 'Mercaderías venta local', tipo: 'INGRESO', cl: 'NO_APLICA' },
      { c: '776', n: 'Diferencia de cambio - Ganancia', tipo: 'INGRESO', cl: 'NO_APLICA' },
      { c: '791', n: 'Cargas imputables a costos y gastos', tipo: 'INGRESO', cl: 'NO_APLICA' },
      { c: '941', n: 'Gastos de administración', tipo: 'FUNCION', cl: 'NO_APLICA' }
    ];

    const ctaMap = new Map<string, string>();
    for (const p of planCuentas) {
      const cId = crypto.randomUUID();
      await client.query(`
        INSERT INTO plan_cuentas (
          id, empresa_id, codigo, nombre, nivel, tipo_cuenta, permite_movimiento, clasificacion_eeff, is_active
        ) VALUES (
          $1, $2, $3, $4, 4, $5, true, $6, true
        )
      `, [cId, empresaId, p.c, p.n, p.tipo, p.cl]);
      ctaMap.set(p.c, cId);
    }

    const proveedorId = crypto.randomUUID();
    const clienteId = crypto.randomUUID();

    await client.query(`
      INSERT INTO anexos (id, empresa_id, tipo_entidad, tipo_documento, numero_documento, razon_social)
      VALUES 
      ($1, $2, 'PROVEEDOR', '6', '20500112233', 'PROVEEDOR CENTRAL S.A.C.'),
      ($3, $2, 'CLIENTE', '6', '20600998877', 'CLIENTE MAYORISTA S.A.C.')
    `, [proveedorId, empresaId, clienteId]);

    // Asiento 1: Apertura (Subdiario 00)
    const as1Id = crypto.randomUUID();
    await client.query(`
      INSERT INTO asientos (id, empresa_id, periodo_id, subdiario_id, numero, fecha, glosa, estado, origen)
      VALUES ($1, $2, $3, $4, '00030001', '2026-03-01', 'Asiento de apertura 2026 | Constitución', 'BORRADOR', 'APERTURA')
    `, [as1Id, empresaId, periodoId, subMap.get('00')]);

    await client.query(`
      INSERT INTO asiento_detalle (id, empresa_id, asiento_id, linea, cuenta_id, debe, haber, glosa_linea)
      VALUES
      ($1, $2, $3, 1, $4, 50000.00, 0.00, 'Bancos operativas'),
      ($5, $2, $3, 2, $6, 20000.00, 0.00, 'Clientes cartera apertura'),
      ($7, $2, $3, 3, $8, 30000.00, 0.00, 'Inventario inicial'),
      ($9, $2, $3, 4, $10, 0.00, 100000.00, 'Capital suscrito')
    `, [
      crypto.randomUUID(), empresaId, as1Id, ctaMap.get('1041'),
      crypto.randomUUID(), ctaMap.get('1212'),
      crypto.randomUUID(), ctaMap.get('20111'),
      crypto.randomUUID(), ctaMap.get('5011')
    ]);

    await client.query(`UPDATE asientos SET estado = 'CONTABILIZADO' WHERE id = $1`, [as1Id]);

    // Asiento 2: Compra Mercaderías (Subdiario 01)
    const as2Id = crypto.randomUUID();
    await client.query(`
      INSERT INTO asientos (id, empresa_id, periodo_id, subdiario_id, numero, fecha, glosa, estado, origen)
      VALUES ($1, $2, $3, $4, '01030001', '2026-03-05', 'Compra de mercaderías F001-0001', 'BORRADOR', 'COMPRA')
    `, [as2Id, empresaId, periodoId, subMap.get('01')]);

    await client.query(`
      INSERT INTO asiento_detalle (id, empresa_id, asiento_id, linea, cuenta_id, debe, haber, glosa_linea)
      VALUES
      ($1, $2, $3, 1, $4, 10000.00, 0.00, 'Base gravada compra'),
      ($5, $2, $3, 2, $6, 1800.00, 0.00, 'Crédito fiscal IGV'),
      ($7, $2, $3, 3, $8, 0.00, 11800.00, 'Factura por pagar'),
      ($9, $2, $3, 4, $10, 10000.00, 0.00, 'Destino almacén'),
      ($11, $2, $3, 5, $12, 0.00, 10000.00, 'Variación existencias')
    `, [
      crypto.randomUUID(), empresaId, as2Id, ctaMap.get('6011'),
      crypto.randomUUID(), ctaMap.get('40111'),
      crypto.randomUUID(), ctaMap.get('4212'),
      crypto.randomUUID(), ctaMap.get('20111'),
      crypto.randomUUID(), ctaMap.get('6111')
    ]);

    await client.query(`UPDATE asientos SET estado = 'CONTABILIZADO' WHERE id = $1`, [as2Id]);

    // Insertar comprobante de compra y cuenta por pagar
    const compraId = crypto.randomUUID();
    await client.query(`
      INSERT INTO comprobantes_compra (
        id, empresa_id, periodo_id, tipo_comprobante, serie, numero, fecha_emision, fecha_contable,
        fecha_vencimiento, proveedor_id, moneda, tipo_cambio, base_gravada, igv, total, estado
      ) VALUES (
        $1, $2, $3, '01', 'F001', '0000001', '2026-03-05', '2026-03-05',
        '2026-04-05', $4, 'PEN', 3.75, 10000.00, 1800.00, 11800.00, 'REGISTRADO'
      )
    `, [compraId, empresaId, periodoId, proveedorId]);

    const cxpId = crypto.randomUUID();
    await client.query(`
      INSERT INTO cuentas_por_pagar (
        id, empresa_id, comprobante_id, proveedor_id, moneda, importe_original, saldo, fecha_emision, fecha_vencimiento, estado
      ) VALUES (
        $1, $2, $3, $4, 'PEN', 11800.00, 11800.00, '2026-03-05', '2026-04-05', 'PENDIENTE'
      )
    `, [cxpId, empresaId, compraId, proveedorId]);

    // Asiento 3: Venta Mercaderías (Subdiario 02)
    const as3Id = crypto.randomUUID();
    await client.query(`
      INSERT INTO asientos (id, empresa_id, periodo_id, subdiario_id, numero, fecha, glosa, estado, origen)
      VALUES ($1, $2, $3, $4, '02030001', '2026-03-12', 'Venta mercaderías F001-0010', 'BORRADOR', 'VENTA')
    `, [as3Id, empresaId, periodoId, subMap.get('02')]);

    await client.query(`
      INSERT INTO asiento_detalle (id, empresa_id, asiento_id, linea, cuenta_id, debe, haber, glosa_linea)
      VALUES
      ($1, $2, $3, 1, $4, 23600.00, 0.00, 'Cuenta por cobrar cliente'),
      ($5, $2, $3, 2, $6, 0.00, 3600.00, 'Débito fiscal IGV'),
      ($7, $2, $3, 3, $8, 0.00, 20000.00, 'Venta neta local'),
      ($9, $2, $3, 4, $10, 8000.00, 0.00, 'Costo de ventas'),
      ($11, $2, $3, 5, $12, 0.00, 8000.00, 'Salida de existencias')
    `, [
      crypto.randomUUID(), empresaId, as3Id, ctaMap.get('1212'),
      crypto.randomUUID(), ctaMap.get('40111'),
      crypto.randomUUID(), ctaMap.get('70121'),
      crypto.randomUUID(), ctaMap.get('69121'),
      crypto.randomUUID(), ctaMap.get('20111')
    ]);

    await client.query(`UPDATE asientos SET estado = 'CONTABILIZADO' WHERE id = $1`, [as3Id]);

    // Insertar comprobante de venta y cuenta por cobrar
    const ventaId = crypto.randomUUID();
    await client.query(`
      INSERT INTO comprobantes_venta (
        id, empresa_id, periodo_id, tipo_comprobante, serie, numero, fecha_emision, fecha_contable,
        fecha_vencimiento, cliente_id, moneda, tipo_cambio, base_gravada, igv, total, estado
      ) VALUES (
        $1, $2, $3, '01', 'F001', '0000010', '2026-03-12', '2026-03-12',
        '2026-04-12', $4, 'PEN', 3.75, 20000.00, 3600.00, 23600.00, 'REGISTRADO'
      )
    `, [ventaId, empresaId, periodoId, clienteId]);

    const cxcId = crypto.randomUUID();
    await client.query(`
      INSERT INTO cuentas_por_cobrar (
        id, empresa_id, comprobante_id, cliente_id, moneda, importe_original, saldo, fecha_emision, fecha_vencimiento, estado
      ) VALUES (
        $1, $2, $3, $4, 'PEN', 23600.00, 23600.00, '2026-03-12', '2026-04-12', 'PENDIENTE'
      )
    `, [cxcId, empresaId, ventaId, clienteId]);

    await client.query('COMMIT');
    console.log('✅ Empresa de prueba, subdiarios, plan contable, asientos y comprobantes creados.\n');

    let mayorTotalSumasDebe = 0;

    await conContextoEmpresa(empresaId, usuarioEfectivoId, async () => {
      // --- 2. CONCILIACIÓN CONTABLE DE S/ 0.00 (DIARIO, MAYOR, BALANCE, EEFF) ---
      console.log('--- 2. CONCILIACIÓN MATEMÁTICA EXACTA DE S/ 0.00 ENTRE REPORTES ---');

      // 2.1 Libro Diario
      const diario = await librosEEFFService.generarLibroDiario(empresaId, periodo);
      console.log(`- Libro Diario: Total Débitos = S/ ${diario.totalDebe.toFixed(2)}, Total Créditos = S/ ${diario.totalHaber.toFixed(2)}`);
      assert.equal(diario.totalDebe, diario.totalHaber, 'Libro Diario debe estar perfectamente cuadrado Debe == Haber');
      assert.equal(diario.estaBalanceado, true, 'Libro Diario balanceado flag debe ser true');

      // 2.2 Libro Mayor
      const mayor = await librosEEFFService.generarLibroMayor(empresaId, periodo);
      console.log(`- Libro Mayor: Suma Débitos = S/ ${mayor.totalSumasDebe.toFixed(2)}, Suma Créditos = S/ ${mayor.totalSumasHaber.toFixed(2)}`);
      assert.equal(mayor.totalSumasDebe, mayor.totalSumasHaber, 'Libro Mayor debe estar balanceado Débitos == Créditos');
      assert.equal(mayor.totalSumasDebe, diario.totalDebe, 'Sumas del Mayor deben coincidir al centavo con el Libro Diario');
      mayorTotalSumasDebe = mayor.totalSumasDebe;

      const difMayorDiario = Math.abs(mayor.totalSumasDebe - diario.totalDebe);
      console.log(`  -> Diferencia Libro Diario vs Libro Mayor: S/ ${difMayorDiario.toFixed(2)} (Meta: S/ 0.00)`);
      assert.equal(difMayorDiario, 0, 'Diferencia entre Diario y Mayor debe ser exactamente S/ 0.00');

      // 2.3 Balance de Comprobación y Hoja de Trabajo 10 Columnas
      const hojaTrabajo = await librosEEFFService.generarHojaTrabajo10Columnas(empresaId, periodo);
      console.log(`- Hoja de Trabajo 10 Col: Montos Debe = S/ ${hojaTrabajo.totales.montosDebe.toFixed(2)}, Haber = S/ ${hojaTrabajo.totales.montosHaber.toFixed(2)}`);
      console.log(`  Saldos Deudor = S/ ${hojaTrabajo.totales.saldoDeudor.toFixed(2)}, Acreedor = S/ ${hojaTrabajo.totales.saldoAcreedor.toFixed(2)}`);
      console.log(`  Resultado Balance = S/ ${hojaTrabajo.resultadoEjercicio.monto.toFixed(2)} (${hojaTrabajo.resultadoEjercicio.tipo})`);

      assert.equal(hojaTrabajo.controlesCuadre.montosCuadrados, true, 'Montos de hoja de trabajo deben estar cuadrados');
      assert.equal(hojaTrabajo.controlesCuadre.saldosCuadrados, true, 'Saldos deudor y acreedor deben estar cuadrados');
      assert.equal(hojaTrabajo.controlesCuadre.todoCuadrado, true, 'Control integral de cuadre debe ser true');

      // 2.4 Estados Financieros Oficiales
      const eeffSituacion = await librosEEFFService.generarEstadoSituacionFinanciera(empresaId, periodo);
      const eeffResultados = await librosEEFFService.generarEstadoResultados(empresaId, periodo);

      console.log(`- Estado Situación Financiera: Total Activo = S/ ${eeffSituacion.totalActivo.toFixed(2)}, Pasivo + Patrimonio = S/ ${eeffSituacion.totalPasivoYPatrimonio.toFixed(2)}`);
      console.log(`  Diferencia de cuadre = S/ ${eeffSituacion.diferenciaCuadre.toFixed(2)}`);
      assert.equal(eeffSituacion.estaCuadrado, true, 'Estado de Situación Financiera debe estar cuadrado');
      assert.equal(eeffSituacion.diferenciaCuadre, 0, 'Diferencia de cuadre del Balance debe ser exactamente S/ 0.00');

      console.log(`- Estado de Resultados: Utilidad Naturaleza = S/ ${eeffResultados.porNaturaleza.utilidadNeta.toFixed(2)}, Utilidad Función = S/ ${eeffResultados.porFuncion.utilidadNeta.toFixed(2)}`);
      assert.equal(eeffResultados.porNaturaleza.utilidadNeta, eeffResultados.porFuncion.utilidadNeta, 'Utilidad Neta por Naturaleza y por Función deben ser idénticas');

      console.log('✅ Conciliación cuádruple de S/ 0.00 superada con éxito.\n');

      // --- 3. CARTERA CXC Y CXP DIRECTA A POSTGRESQL REAL ---
      console.log('--- 3. VERIFICACIÓN DE CARTERA CXC Y CXP CON OPERACIONES REALES ---');

      // CxC: Consultar y cobrar
      const cxcList = await saldosService.listarCxC(empresaId);
      console.log(`- Documentos por Cobrar detectados en PostgreSQL: ${cxcList.length}`);
      assert.ok(cxcList.length > 0, 'Debe existir al menos un documento por cobrar');
      const docCobrar = cxcList.find(d => d.comprobanteId === ventaId);
      assert.ok(docCobrar, 'Comprobante de venta debe figurar en cuentas por cobrar');
      assert.equal(docCobrar.saldo, 23600.00, 'Saldo inicial debe ser S/ 23,600.00');
      const cuentaCartera = crypto.randomUUID();
      const { db } = await import('../../config/database');
      await db.query(`INSERT INTO cuentas_financieras
        (id, empresa_id, tipo, banco, numero, moneda, cuenta_contable_codigo, saldo_inicial, saldo_actual)
        VALUES ($1,$2,'BANCO','BANCO PRUEBA CARTERA','CARTERA','PEN','1041',0,0)`, [cuentaCartera, empresaId]);
      await assert.rejects(saldosService.aplicarCobranza(empresaId, {
        fechaCobranza: '2026-03-20', moneda: 'USD', cuentaFinancieraId: cuentaCartera,
        aplicaciones: [{ cuentaPorCobrarId: docCobrar.id, importe: 1 }]
      }, usuarioEfectivoId), /TIPO_CAMBIO_REQUERIDO/);

      // Aplicar cobranza
      const cobroResultado = await saldosService.aplicarCobranza(empresaId, {
        fechaCobranza: '2026-03-20',
        cuentaFinancieraId: cuentaCartera,
        moneda: 'PEN',
        aplicaciones: [
          { cuentaPorCobrarId: docCobrar.id, importe: 23500 },
          { cuentaPorCobrarId: docCobrar.id, importe: 100 }
        ]
      }, usuarioEfectivoId);

      console.log(`- Cobranza total aplicada: ${cobroResultado.mensaje}`);
      assert.ok(cobroResultado.resultados[0].asientoId, 'La cobranza aplicada debe enlazar su asiento');
      const cxcActualizada = await saldosService.listarCxC(empresaId);
      const docCobradoFinal = cxcActualizada.find(d => d.id === docCobrar.id);
      assert.ok(!docCobradoFinal || docCobradoFinal.saldo === 0, 'El saldo por cobrar debe haber quedado en S/ 0.00');

      // CxP: Consultar y pagar
      const cxpList = await saldosService.listarCxP(empresaId);
      console.log(`- Documentos por Pagar detectados en PostgreSQL: ${cxpList.length}`);
      assert.ok(cxpList.length > 0, 'Debe existir al menos un documento por pagar');
      const docPagar = cxpList.find(d => d.comprobanteId === compraId);
      assert.ok(docPagar, 'Comprobante de compra debe figurar en cuentas por pagar');
      assert.equal(docPagar.saldo, 11800.00, 'Saldo inicial debe ser S/ 11,800.00');

      const { probarPagosXml } = await import('./test_pg_pagos_xml');
      await probarPagosXml(empresaId, usuarioEfectivoId, periodoId, docPagar.id);

      // Aplicar pago
      const pagoResultado = await saldosService.aplicarPago(empresaId, {
        fechaPago: '2026-03-22',
        cuentaFinancieraId: cuentaCartera,
        moneda: 'PEN',
        aplicaciones: [{
          cuentaPorPagarId: docPagar.id,
          importe: 11800.00
        }]
      }, usuarioEfectivoId);

      console.log(`- Pago total aplicado: ${pagoResultado.mensaje}`);
      assert.ok(pagoResultado.resultados[0].asientoId, 'El pago aplicado debe enlazar su asiento');
      const cxpActualizada = await saldosService.listarCxP(empresaId);
      const docPagadoFinal = cxpActualizada.find(d => d.id === docPagar.id);
      assert.ok(!docPagadoFinal || docPagadoFinal.saldo === 0, 'El saldo por pagar debe haber quedado en S/ 0.00');

      console.log('✅ Cartera CxC y CxP verificada y conectada a PostgreSQL real.\n');

      // --- 4. CIERRES, PERIODOS Y AJUSTES NIC 21 ---
      console.log('--- 4. CIERRE MENSUAL, CIERRE ANUAL Y AJUSTE DIFERENCIA DE CAMBIO ---');

      // 4.1 Cierre y reapertura de período contable
      const perCerrado = await periodoService.cerrar(periodoId, usuarioEfectivoId, empresaId);
      assert.equal(perCerrado.estado, 'CERRADO', 'Período debe quedar CERRADO');
      console.log(`- Período ${periodo} cerrado formalmente.`);
      const { tesoreriaService } = await import('../../services/tesoreriaService');
      await assert.rejects(tesoreriaService.anularMovimiento(empresaId,
        pagoResultado.resultados[0].movimientoTesoreriaId, 'Prueba en período cerrado', usuarioEfectivoId), /PERIODO_CERRADO/);

      const perReabierto = await periodoService.reabrir(periodoId, 'Reapertura para pruebas de auditoría Fase C', usuarioEfectivoId, 'ADMINISTRADOR', empresaId);
      assert.equal(perReabierto.estado, 'ABIERTO', 'Período debe quedar ABIERTO');
      console.log(`- Período ${periodo} reabierto con éxito.`);

      const { probarAnulacionCartera } = await import('./test_pg_tesoreria_paneles');
      await probarAnulacionCartera(empresaId, usuarioEfectivoId, cuentaCartera,
        { id: docPagar.id, movimiento: pagoResultado.resultados[0].movimientoTesoreriaId },
        { id: docCobrar.id, movimientos: cobroResultado.resultados.map(r => r.movimientoTesoreriaId) });

      // 4.2 Ajuste Diferencia de Cambio NIC 21
      const ajusteDc = aperturaCierreService.calcularDiferenciaCambio(10000, 3.730, 3.745, false);
      assert.ok(ajusteDc.ajusteSoles > 0, 'El ajuste de diferencia de cambio debe ser mayor a 0');
      console.log(`- Ajuste NIC 21 calculado: S/ ${ajusteDc.ajusteSoles.toFixed(2)} (${ajusteDc.esGanancia ? 'Ganancia' : 'Pérdida'})`);

      const asientoDc = await asientoService.crearAsiento(empresaId, {
        periodoId: periodo,
        subdiarioId: '06',
        fecha: '2026-03-28',
        glosa: 'Ajuste mensual diferencia de cambio NIC 21',
        moneda: 'PEN',
        tipoCambio: 3.745,
        origen: 'AJUSTES',
        detalles: ajusteDc.lineas.map((l, idx) => ({
          linea: idx + 1,
          cuentaId: l.codigoCuenta,
          debe: l.debe,
          haber: l.haber,
          glosaLinea: l.glosaLinea
        }))
      }, usuarioEfectivoId);
      assert.ok(asientoDc.id, 'Asiento de diferencia de cambio debe crearse');
      console.log(`- Asiento de diferencia de cambio creado: ${asientoDc.numero || asientoDc.id}`);

      if (process.env.TEST_PLE_VOLUMEN === '1') {
        const exportar = () => pleExportService.exportarLibro(
          empresaId, periodo, '050100', ruc, usuarioEfectivoId, { esOficial: true });
        const antes = await exportar();
        for (let lote = 0; lote < 4; lote++) {
          await asientoService.crearYContabilizar(empresaId, {
            periodoId: periodo, subdiarioId: '10', fecha: '2026-03-21',
            glosa: 'Volumen ' + lote, moneda: 'PEN', tipoCambio: 1, origen: 'MANUAL',
            detalles: Array.from({ length: 1000 }, (_, i) => ({
              linea: i + 1, cuentaId: i % 2 ? '1021' : '1041',
              debe: i % 2 ? 0 : 10.27, haber: i % 2 ? 10.27 : 0,
              glosaLinea: 'Referencia ' + (lote * 1000 + i)
            }))
          }, usuarioEfectivoId, { esAdmin: true });
        }
        const despues = await exportar();
        assert.equal(despues.totalFilas, antes.totalFilas + 4000);
        for (const campo of ['sumaDebe', 'sumaHaber'] as const) {
          assert.equal(Math.round(despues.totalesControl[campo] * 100) -
            Math.round(antes.totalesControl[campo] * 100), 2054000);
        }
        const listado = await pleExportService.listarExportaciones(empresaId);
        assert(listado.some(item => item.id === despues.id));
        assert(listado.every(item => !('contenidoTxt' in item)));
        const recuperado = await pleExportService.obtenerExportacion(empresaId, despues.id);
        assert.equal(recuperado?.contenidoTxt, despues.contenidoTxt);
        assert.deepEqual(recuperado?.totalesControl, despues.totalesControl);
        assert.equal(await pleExportService.obtenerExportacion(crypto.randomUUID(), despues.id), null);
        const filas = despues.contenidoTxt.split('\r\n').map(l => l.split('|'))
          .filter(c => c[15].startsWith('Volumen '));
        assert.equal(filas.length, 4000);
        assert.equal(new Set(filas.map(c => c[16])).size, 4000);
        for (const c of filas) {
          const indice = Number(c[16].split(' ')[1]);
          assert.equal(c[15], 'Volumen ' + Math.floor(indice / 1000));
          assert.equal(c[17], indice % 2 ? '0.00' : '10.27');
          assert.equal(c[18], indice % 2 ? '10.27' : '0.00');
        }
      }

      // 4.3 Cierre Anual PCGE (Elemento 8)
      const cierreAnual = await cierreAnualService.ejecutarCierreAnual(empresaId, 2026, usuarioEfectivoId);
      console.log(`- Cierre anual 2026 ejecutado: ${cierreAnual.asientosCreados} asientos generados.`);
      assert.ok(cierreAnual.asientosCreados >= 8, 'Deben generarse al menos los 8 asientos del elemento 8');

      console.log('✅ Módulos de cierre, reapertura y diferencia de cambio verificados.\n');

      // --- 5. EXPORTACIÓN PLE 5.1 Y PLE 5.2 ---
      console.log('--- 5. GENERACIÓN OFICIAL DE LIBROS ELECTRÓNICOS PLE ---');

      const app = express();
      app.use(express.json());
      app.use('/api', apiRoutes);
      const servidor = app.listen(0, '127.0.0.1');
      await new Promise<void>(resolve => servidor.once('listening', resolve));
      const puerto = (servidor.address() as { port: number }).port;
      const token = jwt.sign({
        tokenType: 'access', sub: usuarioEfectivoId, email: 'admin.fasec@atlob.pe', nombre: 'Admin Fase C',
        rolGlobal: 'ADMINISTRADOR', rolEnEmpresa: 'ADMINISTRADOR', empresaId, empresasPermitidas: [empresaId], mfaVerificado: true
      }, env.JWT_SECRET, { expiresIn: '5m' });
      const peticion = (ruta: string) => fetch(`http://127.0.0.1:${puerto}/api${ruta}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const asientoMemoria = {
        id: crypto.randomUUID(), empresaId, periodoId: periodo, estado: 'CONTABILIZADO',
        numero: 'MEMORIA-EXCLUIDA', fecha: `${periodo}-12`, detalles: [{ cuentaCodigo: '1041', debe: 99 }]
      } as any;
      ASIENTOS_MEMORIA.push(asientoMemoria);
      try {
        const {librosPle}=await import('../../../shared/estructuraPle');
        assert.equal(librosPle.length,47);
        for(const libro of librosPle){
          const res=await peticion(`/empresas/${empresaId}/ple/reporte?periodo=${periodo}&codigo=${libro.codigo}`);
          const {data,error}=await res.json() as any;
          assert.equal(res.status,200,libro.codigo+' '+error);
          assert.equal(data.ruc,ruc);
          assert.equal(data.codigo,libro.codigo);
          assert(!JSON.stringify(data).includes('MEMORIA-EXCLUIDA'));
          for(const fila of data.filas) assert.equal(fila.length,libro.codigo==='032300'?4:libro.campos.length,libro.codigo);
          if(['050100','060100'].includes(libro.codigo))assert(data.filas.length>0);
        }
        const {nombrePle}=await import('../../../shared/registroPle');
        const nombreCosto=nombrePle(ruc,periodo,'100100',true);
        const subir=(nombre:string,txt:string)=>fetch(`http://127.0.0.1:${puerto}/api/empresas/${empresaId}/ple/complemento`,{
          method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
          body:JSON.stringify({codigo:'100100',periodo,nombre,txt})
        });
        const costo='20260000|12.00|8.00|5.00|0.00|1|';
        assert.equal((await subir(nombreCosto.replace(ruc,'20111111111'),costo)).status,400);
        const respuesta=await subir(nombreCosto,costo);
        assert.equal(respuesta.status,200);
        assert.equal((await respuesta.json() as any).data.totalErrores,0);
        assert((await (await subir(nombreCosto,costo.slice(0,-1))).json() as any).data.totalErrores>0);
        const anual=await peticion(`/empresas/${empresaId}/ple/reporte?periodo=2026-06&codigo=100100`);
        assert.deepEqual((await anual.json() as any).data.filas,[costo.slice(0,-1).split('|')]);
        const ajena=await peticion(`/empresas/${crypto.randomUUID()}/ple/reporte?periodo=2026-06&codigo=100100`);
        assert.equal(ajena.status,403);
        const rutaDiario = `/empresas/${empresaId}/reportes/ple-5-1-diario`;
        const rutaLibros = `/sunat/ple/generar?empresaId=${empresaId}&codigoLibro=050100`;
        const respuestaDiario = await peticion(`${rutaDiario}?periodo=${periodo}`);
        const respuestaLibros = await peticion(`${rutaLibros}&periodo=${periodo}`);
        const archivo = (await respuestaLibros.json() as { data?: { contenidoTxt: string; nombreArchivo: string }; error?: string });
        const nombre = `LE${ruc}20260300050100001111.txt`;
        assert.equal(respuestaLibros.status, 200, archivo.error);
        assert.equal(respuestaDiario.status, 200, respuestaDiario.status === 200 ? undefined : await respuestaDiario.text());
        assert.equal(respuestaDiario.headers.get('content-disposition'), `attachment; filename="${nombre}"`);
        assert.equal(archivo.data?.nombreArchivo, nombre);
        const contenido = Buffer.from(await respuestaDiario.arrayBuffer());
        assert.deepEqual(contenido, Buffer.from(archivo.data!.contenidoTxt, 'utf8'), 'Las rutas entregan los mismos bytes');
        assert.ok(archivo.data!.contenidoTxt.includes('Constitución'));
        assert.ok(!archivo.data!.contenidoTxt.includes('2026 | Constitución'));
        assert.ok(!archivo.data!.contenidoTxt.includes('MEMORIA-EXCLUIDA'));
        assert.ok(archivo.data!.contenidoTxt.includes('\r\n'));
        const validacion = archivoValidadorService.validarArchivoTxt(archivo.data!.contenidoTxt, '050100', nombre);
        assert.equal(validacion.esValido, true, JSON.stringify(validacion.errores));
        assert.ok(validacion.totalLineas > 0);
        const vacio = await peticion(`${rutaLibros}&periodo=2026-10`);
        assert.equal(vacio.status, 200);
        assert.deepEqual((await vacio.json() as { data: unknown }).data, {
          nombreArchivo: `LE${ruc}20261000050100001011.txt`, contenidoTxt: ''
        });
        console.log(`- Ambas rutas del PLE 5.1 entregan ${nombre} (${validacion.totalLineas} líneas válidas).`);
      } finally {
        ASIENTOS_MEMORIA.splice(ASIENTOS_MEMORIA.indexOf(asientoMemoria), 1);
        await new Promise<void>(resolve => servidor.close(() => resolve()));
      }

      const pleCompras = await pleExportService.exportarLibro(empresaId, periodo, '080100', ruc, usuarioEfectivoId, { sinMovimiento: false, esOficial: true });
      assert.ok(pleCompras.nombreArchivo.startsWith('LE'), 'El nombre del archivo debe iniciar con LE');
      assert.ok(pleCompras.nombreArchivo.endsWith('.txt'), 'El archivo debe tener extensión .txt');
      console.log(`- PLE 5.2 Compras generado: ${pleCompras.nombreArchivo} (${pleCompras.totalFilas} registros).`);

      const pleVentas = await pleExportService.exportarLibro(empresaId, periodo, '140100', ruc, usuarioEfectivoId, { sinMovimiento: false, esOficial: true });
      assert.ok(pleVentas.nombreArchivo.startsWith('LE'), 'El nombre del archivo debe iniciar con LE');
      assert.ok(pleVentas.nombreArchivo.endsWith('.txt'), 'El archivo debe tener extensión .txt');
      console.log(`- PLE 5.2 Ventas generado: ${pleVentas.nombreArchivo} (${pleVentas.totalFilas} registros).`);

      console.log('✅ Generación de libros PLE oficiales verificada.\n');

      const { probarAnulacionComprobantes } = await import('./test_pg_anulacion_comprobantes');
      await probarAnulacionComprobantes(empresaId, usuarioEfectivoId, periodo, [
        { tipo: 'compra', id: compraId, asientoId: as2Id, saldo: 11800 },
        { tipo: 'venta', id: ventaId, asientoId: as3Id, saldo: 23600 }
      ]);

      const mayorPreReinicio = await librosEEFFService.generarLibroMayor(empresaId, periodo);
      mayorTotalSumasDebe = mayorPreReinicio.totalSumasDebe;
    });

    // --- 6. PERSISTENCIA TRAS REINICIO EN FRÍO ---
    console.log('--- 6. PERSISTENCIA TRAS REINICIO EN FRÍO (DISCONNECT & RECONNECT) ---');
    client.release();
    await pool.end();

    const freshPool = new Pool({ connectionString, connectionTimeoutMillis: 10000 });
    setPostgresPool(freshPool, true);

    await conContextoEmpresa(empresaId, usuarioEfectivoId, async () => {
      const mayorPostReinicio = await librosEEFFService.generarLibroMayor(empresaId, periodo);
      const balancePostReinicio = await librosEEFFService.generarBalanceComprobacion(empresaId, periodo);
      const { xmlImportService } = await import('../../services/xmlImportService');
      const xmlPostReinicio = await xmlImportService.listarComprobantes(empresaId);
      assert.equal(xmlPostReinicio.length, 2, 'Los XML confirmados persisten tras reconectar; el fallido no aparece');
      assert.equal(xmlPostReinicio[0].baseGravada, 100);
      assert.equal(xmlPostReinicio[0].igv, 18);

      assert.equal(mayorPostReinicio.totalSumasDebe, mayorTotalSumasDebe, 'Suma del mayor post reinicio debe ser idéntica');
      assert.equal(balancePostReinicio.totales.sumasDebe, mayorPostReinicio.totalSumasDebe, 'Balance de comprobación debe calcular idéntico tras reinicio');

      // --- 7. PLANILLA EDITABLE Y CONTABILIZACIÓN EN POSTGRESQL REAL ---
      console.log('--- 7. PERSISTENCIA EN POSTGRESQL REAL DE PLANILLA Y ASIENTO EDITABLES ---');
      const trab = await planillaService.crearTrabajador(empresaId, {
        tipoDocumento: '1',
        numeroDocumento: '40112233',
        nombres: 'LUCIA',
        apellidos: 'TORRES VEGA',
        fechaIngreso: '2026-01-01',
        cargo: 'ANALISTA',
        regimenLaboral: 'GENERAL',
        sueldoBase: 2500.00,
        tieneAsignacionFamiliar: false,
        sistemaPensiones: 'ONP',
        centroCosto: 'ADMINISTRACION',
        activo: true
      }, usuarioEfectivoId);

      const planCalc = await planillaService.calcularPlanilla(empresaId, periodoId, periodo, usuarioEfectivoId);
      assert.equal(planCalc.lineas.length, 1, 'Debe calcular planilla con 1 trabajador en PG');

      const planEdit = await planillaService.actualizarPlanillaLineas(
        empresaId,
        planCalc.id,
        [{ id: planCalc.lineas[0].id, sueldoBasico: 2800.00, bonificacionesGravadas: 200.00 }],
        usuarioEfectivoId
      );
      assert.equal(planEdit.lineas[0].totalRemuneracion, 3000.00, 'Total remuneración editada debe ser 3000.00');

      // Simular limpieza de memoria y recarga desde PostgreSQL
      for (let i = PLANILLAS_MEMORIA.length - 1; i >= 0; i--) {
        if (PLANILLAS_MEMORIA[i].empresaId === empresaId) PLANILLAS_MEMORIA.splice(i, 1);
      }
      const planRecargada = await planillaService.obtenerPlanillaPorMes(empresaId, periodo);
      assert.ok(planRecargada, 'Planilla editada debe recuperarse desde PostgreSQL');
      assert.equal(planRecargada.lineas[0].sueldoBasico, 2800.00, 'Sueldo básico editado debe persistir en planilla_lineas PG');
      assert.equal(planRecargada.lineas[0].bonificacionesGravadas, 200.00, 'Bonificación editada debe persistir en planilla_lineas PG');

      const prop = await planillaService.generarPropuestaAsientoPlanilla(empresaId, planRecargada.id);
      assert.equal(prop.cuadrado, true, 'Propuesta contable debe estar cuadrada');
      await planillaService.contabilizarPlanilla(empresaId, planRecargada.id, usuarioEfectivoId, {
        fecha: '2026-03-28',
        subdiario: '07',
        glosa: 'Planilla editable PG Fase C',
        lineas: prop.lineas.map(l => ({
          codigoCuenta: l.codigoCuenta,
          debe: l.debe,
          haber: l.haber,
          glosa: l.glosa,
          centroCostoId: l.centroCostoId
        }))
      });
      const planCont = await planillaService.obtenerPlanillaPorMes(empresaId, periodo);
      assert.equal(planCont?.estado, 'CONTABILIZADA', 'Planilla debe quedar CONTABILIZADA en PostgreSQL');
      const revisadaCont=await planillaService.actualizarPlanillaLineas(empresaId,planCont!.id,planCont!.lineas.map(l=>({id:l.id,revisado:true})),usuarioEfectivoId);
      assert.equal(revisadaCont.estado,'CONTABILIZADA');assert.equal(revisadaCont.asientoId,planCont!.asientoId);
      assert.deepEqual(revisadaCont.lineas.map(l=>[l.id,l.netoPagar]),planCont!.lineas.map(l=>[l.id,l.netoPagar]));
      console.log('✅ Planilla editable y asiento editable persistidos en PostgreSQL real.');

      await planillaService.calcularPlanilla(empresaId,'per-2026-11','2026-11',usuarioEfectivoId,[{trabajadorId:trab.id,diasSubsidioEnfermedad:5,subsidioEnfermedad:500}]);
      let mensual = await planillaService.calcularPlanilla(empresaId,'per-2026-12','2026-12',usuarioEfectivoId,
        [{trabajadorId:trab.id,diasVacaciones:7,remuneracionVacacional:583.33,comisiones:620}]);
      assert.equal(mensual.lineas[0].proyeccionQuinta?.remuneracionesAnteriores,27583.33,'La quinta acumulada excluye el subsidio de noviembre');
      for(let i=PLANILLAS_MEMORIA.length-1;i>=0;i--) if(PLANILLAS_MEMORIA[i].empresaId===empresaId) PLANILLAS_MEMORIA.splice(i,1);
      mensual=await planillaService.calcularPlanilla(empresaId,'per-2026-12','2026-12',usuarioEfectivoId);
      assert.equal(mensual.lineas[0].proyeccionQuinta?.remuneracionesAnteriores,27583.33,'El cálculo en frío relee toda la historia persistente del año');
      await planillaService.actualizarPlanillaLineas(empresaId,mensual.id,[{id:mensual.lineas[0].id,revisado:true}],usuarioEfectivoId);
      for(let i=PLANILLAS_MEMORIA.length-1;i>=0;i--) if(PLANILLAS_MEMORIA[i].empresaId===empresaId) PLANILLAS_MEMORIA.splice(i,1);
      const mensualPg=(await planillaService.obtenerPlanillaPorMes(empresaId,'2026-12'))!;
      assert.equal(mensualPg.lineas[0].sueldoBasico,1916.67);
      assert.equal(mensualPg.lineas[0].totalRemuneracion,3120);
      assert.equal(mensualPg.lineas[0].horasOrdinarias,184);
      assert.equal(mensualPg.lineas[0].detalleCalculo?.mensual?.comisiones,620);
      assert.equal(mensualPg.lineas[0].detalleCalculo?.mensual?.remuneracionVacacional,583.33);
      assert.equal(mensualPg.lineas[0].detalleCalculo?.revisado,true);
      for(let i=PLANILLAS_MEMORIA.length-1;i>=0;i--) if(PLANILLAS_MEMORIA[i].empresaId===empresaId) PLANILLAS_MEMORIA.splice(i,1);
      const exportada=await planillaService.exportarPlame(empresaId,mensualPg.id,usuarioEfectivoId,'ADMINISTRADOR',mensualPg.version);
      assert.equal(exportada.versionPlanilla,mensualPg.version,'Exportación después de limpiar caché usa PostgreSQL real');
      assert(exportada.archivos.rem.contenido.includes('|0103|620.00|620.00|'));
      assert(exportada.archivos.rem.contenido.includes('|0118|583.33|583.33|'));
      assert(exportada.archivos.jor.contenido.includes('|184|0|0|0|'));
      assert.equal(JSON.stringify(await planillaService.obtenerPlanillaPorMes(empresaId,'2026-12')),JSON.stringify(mensualPg),'Exportar conserva identidad, versión, revisión e importes persistidos');
      await assert.rejects(planillaService.exportarPlame(empresaId,mensualPg.id,usuarioEfectivoId,'ADMINISTRADOR',999),/PLANILLA_ACTUALIZADA/);
      const anterior=periodoService.obtenerEstadoPeriodo;
      let liberar!:()=>void,detenida!:()=>void,interceptada=false;
      const continua=new Promise<void>(r=>liberar=r),esperar=new Promise<void>(r=>detenida=r);
      periodoService.obtenerEstadoPeriodo=async(...args:Parameters<typeof anterior>)=>{
        if(!interceptada&&args[0]===empresaId&&args[1]==='2026-12'){interceptada=true;detenida();await continua;}
        return anterior.apply(periodoService,args);
      };
      try {
        const guardado=planillaService.actualizarPlanillaLineas(empresaId,mensualPg.id,[{id:mensualPg.lineas[0].id,retencionQuinta:1}],usuarioEfectivoId,mensualPg.version);
        const rechazo=assert.rejects(guardado,/PLANILLA_ACTUALIZADA|PLANILLA_CONTABILIZADA/);
        await esperar;
        await planillaService.contabilizarPlanilla(empresaId,mensualPg.id,usuarioEfectivoId,{versionEsperada:mensualPg.version});
        liberar();await rechazo;
        const conservada=(await planillaService.obtenerPlanillaPorMes(empresaId,'2026-12'))!;
        assert.equal(conservada.estado,'CONTABILIZADA');assert.equal(conservada.lineas[0].retencionQuinta,mensualPg.lineas[0].retencionQuinta);
        assert.equal(conservada.lineas[0].id,mensualPg.lineas[0].id);
        await assert.rejects(planillaService.actualizarPlanillaLineas(empresaId,mensualPg.id,[{id:conservada.lineas[0].id,revisado:true}],usuarioEfectivoId,mensualPg.version),/PLANILLA_ACTUALIZADA/);
      } finally {liberar();periodoService.obtenerEstadoPeriodo=anterior;}
      const simultaneas=await Promise.allSettled([0,1].map(()=>planillaService.calcularPlanilla(empresaId,'per-2026-10','2026-10',usuarioEfectivoId,undefined,0)));
      assert.equal(simultaneas.filter(r=>r.status==='fulfilled').length,1,'Dos altas simultáneas del mismo mes no se reemplazan');
      assert.equal(simultaneas.filter(r=>r.status==='rejected'&&String(r.reason).includes('PLANILLA_ACTUALIZADA')).length,1);
      const octubre=(await planillaService.obtenerPlanillaPorMes(empresaId,'2026-10'))!;
      const ajusteDias=await planillaService.actualizarPlanillaLineas(empresaId,octubre.id,[{id:octubre.lineas[0].id,diasLaborados:29,sueldoBasico:2400}],usuarioEfectivoId,octubre.version);
      for(let i=PLANILLAS_MEMORIA.length-1;i>=0;i--) if(PLANILLAS_MEMORIA[i].empresaId===empresaId) PLANILLAS_MEMORIA.splice(i,1);
      const ajustePg=(await planillaService.obtenerPlanillaPorMes(empresaId,'2026-10'))!;
      assert.equal(ajustePg.lineas[0].diasLaborados,29);assert.equal(ajustePg.lineas[0].horasOrdinarias,232);
      assert.equal(ajustePg.lineas[0].sueldoBasico,2400);assert.equal(ajustePg.lineas[0].detalleCalculo?.mensual?.diasOrdinarios,29);
      assert.equal(ajustePg.lineas[0].detalleCalculo?.revisado,false);assert.equal(ajustePg.version,ajusteDias.version);

      const { db } = await import('../../config/database');
      const { TRABAJADORES_MEMORIA } = await import('../../services/planillaService');
      const obrero = await planillaService.crearTrabajador(empresaId, {
        tipoDocumento: '01', numeroDocumento: '40112234', nombres: 'PRUEBA', apellidos: 'OBRERO',
        fechaIngreso: '2026-02-01', fechaCese: '2026-02-28', cargo: 'OPERARIO', regimenLaboral: 'CONSTRUCCION',
        sueldoBase: 89.30, construccion: { categoria: 'OPERARIO', sctrSaludPct: 1.53, sctrPensionPct: 0.75 },
        sistemaPensiones: 'ONP', tieneAsignacionFamiliar: false, centroCosto: 'OPERACIONES', activo: false
      }, usuarioEfectivoId);
      await planillaService.actualizarTrabajador(empresaId, obrero.id, {
        nombres: 'PRUEBA EDITADA', tipoContrato: 'PLAZO_FIJO', fechaFinContrato: '2026-02-28',
        sistemaPensiones: 'AFP', afpAdministradora: 'HABITAT', afpTipoComision: 'MIXTA', cuspp: '123456789012',
        cuentaBancoSueldo: '123456789000', centroCosto: 'OPERACIONES'
      }, usuarioEfectivoId);
      const { tesoreriaPlanillaController } = await import('../../controllers/tesoreriaPlanillaController');
      let estadoEdicion = 0;
      await tesoreriaPlanillaController.actualizarTrabajador({ params: { id: empresaId, trabajadorId: obrero.id }, body: { cargo: 'OPERARIO EDITADO' }, user: { id: usuarioEfectivoId, role: 'ADMINISTRADOR' } } as any,
        { status(codigo: number) { estadoEdicion = codigo; return this; }, json() {} } as any);
      assert.equal(estadoEdicion, 200);
      TRABAJADORES_MEMORIA.splice(0);
      const recargado = (await planillaService.listarTrabajadores(empresaId, true)).find(t => t.id === obrero.id)!;
      assert.equal(recargado.nombres, 'PRUEBA EDITADA');
      assert.equal(recargado.afpAdministradora, 'HABITAT');
      assert.equal(recargado.afpTipoComision, 'MIXTA');
      assert.equal(recargado.fechaFinContrato, '2026-02-28');
      assert.equal(recargado.cargo, 'OPERARIO EDITADO');
      assert.equal(recargado.activo, false, 'Editar un campo no aplica los valores por defecto del alta');
      assert.equal(recargado.construccion?.categoria, 'OPERARIO');
      const banco = await db.query('SELECT cuenta_banco_sueldo, cuenta_banco_sueldo_cifrada FROM trabajadores WHERE id = $1', [obrero.id]);
      assert.equal(banco.rows[0].cuenta_banco_sueldo, null);
      assert.ok(banco.rows[0].cuenta_banco_sueldo_cifrada);
      const febrero = await planillaService.calcularPlanilla(empresaId, 'per-2026-02', '2026-02', usuarioEfectivoId,
        [{ trabajadorId: obrero.id, diasLaborados: 12, diasDescanso: 2, horasExtras25: 1.5 }]);
      assert.equal(febrero.fechaPago, '2026-02-28', 'Febrero debe guardar una fecha de pago real');
      const filaCc = febrero.lineas.find(l => l.trabajadorId === obrero.id)!;
      await planillaService.actualizarPlanillaLineas(empresaId, febrero.id, [{ id: filaCc.id, revisado: true }], usuarioEfectivoId);
      await planillaService.actualizarTrabajador(empresaId, obrero.id, { sistemaPensiones: 'ONP' }, usuarioEfectivoId);
      PLANILLAS_MEMORIA.splice(0);
      TRABAJADORES_MEMORIA.splice(0);
      const febreroPg = (await planillaService.obtenerPlanillaPorMes(empresaId, '2026-02'))!;
      const ccPg = febreroPg.lineas.find(l => l.trabajadorId === obrero.id)!;
      assert.equal(ccPg.detalleCalculo?.revisado, true);
      assert.equal(ccPg.sistemaPensiones, 'AFP', 'Editar la ficha actual no reescribe el régimen previsional de una planilla calculada');
      assert.equal(Object.hasOwn(ccPg.detalleCalculo!.novedades!, 'trabajadorId'), false);
      assert.equal(ccPg.detalleCalculo?.novedades?.horasExtras25, 1.5);
      assert.equal(ccPg.detalleCalculo?.construccion?.buc, 342.91);
      assert.ok(ccPg.otrosAportesEmpleador! > 0);
      const transaccionOriginal = db.withTenantAndEmpresa;
      try {
        db.withTenantAndEmpresa = ((actor: string, empresa: string, accion: any) => transaccionOriginal(actor, empresa, async pgClient => accion({
          query: (sql: string, valores: any[]) => {
            if (sql.includes('INSERT INTO planilla_lineas')) throw new Error('FALLO_PLANILLA_DETALLE_PRUEBA');
            return pgClient.query(sql, valores);
          }
        }))) as typeof db.withTenantAndEmpresa;
        const lineaGeneral = febreroPg.lineas.find(l => l.trabajadorId === trab.id)!;
        await assert.rejects(planillaService.actualizarPlanillaLineas(empresaId, febrero.id,
          [{ id: lineaGeneral.id, sueldoBasico: lineaGeneral.sueldoBasico + 100 }], usuarioEfectivoId), /FALLO_PLANILLA_DETALLE_PRUEBA/);
      } finally { db.withTenantAndEmpresa = transaccionOriginal; }
      const trasFallo = (await planillaService.obtenerPlanillaPorMes(empresaId, '2026-02'))!;
      assert.equal(trasFallo.totalNeto, febreroPg.totalNeto, 'Un fallo de detalle revierte también la cabecera');
      assert.equal(trasFallo.lineas.length, febreroPg.lineas.length, 'Un fallo no elimina el detalle anterior');

      const { sireService, CONEXIONES_SUNAT_MEMORIA } = await import('../../services/sireService');
      await sireService.guardarConexion(empresaId, { ruc, usuarioSol: 'USUARIO_PRUEBA', claveSol: 'CLAVE_PRUEBA', clientId: 'API_PRUEBA', clientSecret: 'SECRETO_PRUEBA', modoSimulado: true }, usuarioEfectivoId);
      delete CONEXIONES_SUNAT_MEMORIA[empresaId];
      assert.equal((await sireService.obtenerEstadoConexion(empresaId)).configurado, true);
      assert.equal((await sireService.validarConexion(empresaId, usuarioEfectivoId)).valido, true, 'La validación simulada relee las credenciales cifradas después de vaciar la memoria');
      await assert.rejects(sireService.guardarConexion(empresaId, { ruc: '20000000000', usuarioSol: 'PRUEBA', claveSol: 'PRUEBA' }, usuarioEfectivoId), /RUC_INCOMPATIBLE/);
      console.log('✅ Ficha completa, jornada CC, revisión, rollback de planilla y credenciales tras recarga comprobados en PostgreSQL.');
    });

    console.log('✅ Persistencia en disco tras desconexión y reconexión verificada exitosamente.\n');

    // Limpieza
    const cleanClient = await freshPool.connect();
    try {
      await cleanClient.query("SELECT set_config('app.empresa_id', $1, false), set_config('app.current_empresa_id', $1, false)", [empresaId]);
      await cleanClient.query('DELETE FROM planilla_lineas WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM planillas WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM tregistro_movimientos WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM trabajadores WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM aplicaciones_cobranza WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM aplicaciones_pago WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM movimientos_tesoreria WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM cuentas_financieras WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM cuentas_por_cobrar WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM cuentas_por_pagar WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM comprobantes_venta WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM comprobantes_compra WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM asiento_detalle WHERE asiento_id IN (SELECT id FROM asientos WHERE empresa_id = $1)', [empresaId]);
      await cleanClient.query('DELETE FROM asientos WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM anexos WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM plan_cuentas WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM subdiarios WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM periodos WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM ejercicios WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM membresias WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM usuario_empresa WHERE empresa_id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM empresas WHERE id = $1', [empresaId]);
      await cleanClient.query('DELETE FROM usuarios_estudio WHERE id = $1', [usuarioEfectivoId]);
      await cleanClient.query('DELETE FROM tenants WHERE id = $1', [tenantId]);
    } catch (e) {
      // Ignorar fallos no críticos de limpieza
    } finally {
      cleanClient.release();
      await freshPool.end();
    }

    console.log('========================================================================');
    console.log('🎉 FASE C COMPLETADA Y APROBADA AL 100% EN POSTGRESQL REAL (EXIT 0)');
    console.log('========================================================================');
  } catch (err) {
    console.error('❌ ERROR CRÍTICO EN PRUEBAS DE FASE C:', err);
    try { client.release(); } catch {}
    try { await pool.end(); } catch {}
    process.exit(1);
  }
}

ejecutar();
