import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { REGISTRO_DATOS_EMPRESA } from '../../storage/registroDatosEmpresa';
import { verificarRegistroDatosEmpresa } from '../run_tests_registro_empresa';

interface ClaveCatalogo {
  nombre: string;
  hija: string;
  padre: string;
  columnas: string[];
  columnasPadre: string[];
  columnasNulas: string[];
  borrado: string;
  actualizacion: string;
  coincidencia: string;
  diferible: boolean;
  diferida: boolean;
  validada: boolean;
  aplicada: boolean;
}

async function catalogoClavesEmpresa(client: PoolClient) {
  const { rows } = await client.query<ClaveCatalogo>(`
    SELECT c.conname AS nombre, h.relname AS hija, p.relname AS padre,
           ARRAY(SELECT a.attname::text FROM unnest(c.conkey) WITH ORDINALITY AS k(num, orden)
             JOIN pg_attribute a ON a.attrelid = h.oid AND a.attnum = k.num ORDER BY k.orden) AS columnas,
           ARRAY(SELECT a.attname::text FROM unnest(c.confkey) WITH ORDINALITY AS k(num, orden)
             JOIN pg_attribute a ON a.attrelid = p.oid AND a.attnum = k.num ORDER BY k.orden) AS "columnasPadre",
           ARRAY(SELECT a.attname::text FROM unnest(c.confdelsetcols) WITH ORDINALITY AS k(num, orden)
             JOIN pg_attribute a ON a.attrelid = h.oid AND a.attnum = k.num ORDER BY k.orden) AS "columnasNulas",
           c.confdeltype AS borrado, c.confupdtype AS actualizacion, c.confmatchtype AS coincidencia,
           c.condeferrable AS diferible, c.condeferred AS diferida, c.convalidated AS validada, c.conenforced AS aplicada
      FROM pg_constraint c JOIN pg_class h ON h.oid = c.conrelid JOIN pg_class p ON p.oid = c.confrelid
     WHERE c.contype = 'f' AND h.relnamespace = 'public'::regnamespace AND p.relnamespace = 'public'::regnamespace
     ORDER BY c.conname
  `);
  const empresas = new Set(REGISTRO_DATOS_EMPRESA.filter(t => t.columnaEmpresa || t.empresaDesde).map(t => t.tabla));
  return rows.filter(fk => empresas.has(fk.hija) && empresas.has(fk.padre) && fk.padre !== 'empresas');
}

function contexto(client: PoolClient, empresa: string) {
  return client.query("SELECT set_config('app.empresa_id', $1, true), set_config('app.current_empresa_id', $1, true)", [empresa]);
}

async function rechazar(client: PoolClient, nombre: string, sql: string, valores: string[]) {
  await client.query('SAVEPOINT probar_referencia');
  try {
    await assert.rejects(
      () => client.query(sql, valores),
      (err: any) => (err.code === '23503' || err.code === '23001') && err.constraint === nombre
    );
  } finally {
    await client.query('ROLLBACK TO SAVEPOINT probar_referencia');
    await client.query('RELEASE SAVEPOINT probar_referencia');
  }
  console.log(`   ✔ ${nombre} aplicó la restricción.`);
}

export async function prepararPruebaClavesEmpresa(client: PoolClient) {
  const { rows: [sesion] } = await client.query(`
    SELECT current_database() AS bd, current_user AS rol, session_user AS usuario,
           rolsuper OR rolbypassrls AS evita_rls
    FROM pg_roles WHERE rolname = current_user
  `);
  assert(sesion?.bd === 'atlob_test' && sesion.rol === 'contabilidad_app' &&
    sesion.usuario === 'contabilidad_app' && !sesion.evita_rls, 'La prueba FK requiere contabilidad_app en atlob_test.');
  const antes = await catalogoClavesEmpresa(client);
  const originalesSimples = antes.filter(fk => fk.columnas.length === 1 && fk.columnasPadre.length === 1);
  assert(originalesSimples.length >= 75, `La prueba requiere al menos 75 relaciones originales activas (encontradas: ${originalesSimples.length}).`);
  assert(
    antes.every(fk =>
      ((fk.columnas.length === 1 && fk.columnasPadre.length === 1) ||
        (fk.columnas.length === 2 && fk.columnasPadre.length === 2 && fk.columnas[0] === 'empresa_id' && fk.columnasPadre[0] === 'empresa_id')) &&
      fk.validada && fk.aplicada
    ),
    'La prueba requiere las relaciones originales activas o compuestas por empresa_id.'
  );

  const tenant = randomUUID();
  await client.query("INSERT INTO tenants (id, nombre) VALUES ($1, 'Prueba de integridad FK')", [tenant]);
  async function insertarMaestros(ruc: string) {
    const empresa = randomUUID();
    const ejercicio = randomUUID();
    const periodo = randomUUID();
    const subdiario = randomUUID();
    const cuenta = randomUUID();
    const anexo = randomUUID();
    const banco = randomUUID();
    const trabajador = randomUUID();
    const planilla = randomUUID();
    const regla = randomUUID();
    const propuesta = randomUUID();
    await client.query(`INSERT INTO empresas
      (id, tenant_id, codigo_empresa, ruc, razon_social, regimen_tributario, domicilio_fiscal)
      VALUES ($1, $2, 'PRUEBA-FK', $3, 'Empresa de prueba FK', 'REGIMEN_GENERAL', 'Domicilio de prueba')`,
      [empresa, tenant, ruc]);
    await contexto(client, empresa);
    await client.query('INSERT INTO ejercicios (id, empresa_id, anio) VALUES ($1, $2, 2026)', [ejercicio, empresa]);
    await client.query(`INSERT INTO periodos (id, empresa_id, ejercicio_id, anio, mes, codigo_periodo)
      VALUES ($1, $2, $3, 2026, 11, '2026-11')`, [periodo, empresa, ejercicio]);
    await client.query(`INSERT INTO subdiarios (id, empresa_id, codigo, descripcion, tipo)
      VALUES ($1, $2, '01', 'Subdiario de prueba', 'APERTURA')`, [subdiario, empresa]);
    await client.query(`INSERT INTO plan_cuentas (id, empresa_id, codigo, nombre, nivel, tipo_cuenta)
      VALUES ($1, $2, '1011', 'Cuenta de prueba', 4, 'ACTIVO')`, [cuenta, empresa]);
    await client.query(`INSERT INTO anexos (id, empresa_id, tipo_documento, numero_documento, razon_social, tipo_entidad)
      VALUES ($1, $2, '6', $3, 'Anexo de prueba', 'AMBOS')`, [anexo, empresa, ruc]);
    await client.query(`INSERT INTO cuentas_financieras (id, empresa_id, tipo, banco, numero)
      VALUES ($1, $2, 'CAJA', 'CAJA_CENTRAL', '01')`, [banco, empresa]);
    await client.query(`INSERT INTO trabajadores (id, empresa_id, numero_documento, nombres, apellidos, fecha_ingreso, cargo, sueldo_base, sistema_pensiones)
      VALUES ($1, $2, '00000001', 'Trabajador', 'Prueba', DATE '2026-11-01', 'Prueba', 1000, 'ONP')`, [trabajador, empresa]);
    await client.query(`INSERT INTO planillas (id, empresa_id, periodo_id, mes, fecha_calculo)
      VALUES ($1, $2, $3, '2026-11', DATE '2026-11-15')`, [planilla, empresa, periodo]);
    await client.query(`INSERT INTO reglas_contabilizacion (id, empresa_id, tipo_operacion, nombre)
      VALUES ($1, $2, 'VENTA', 'Regla de prueba')`, [regla, empresa]);
    await client.query(`INSERT INTO sire_propuestas (id, empresa_id, tipo, periodo, hash_archivo)
      VALUES ($1, $2, 'COMPRAS', '2026-11', 'hash-de-prueba')`, [propuesta, empresa]);
    const {rows:[centro]}=await client.query(`INSERT INTO centros_costo(empresa_id,codigo,descripcion,tipo_centro)
      VALUES($1,'GRUPO-FK','Grupo de prueba','GRUPO') RETURNING id`,[empresa]);
    return { empresa, periodo, subdiario, cuenta, anexo, banco, trabajador, planilla, regla, propuesta, centro:centro.id as string };
  }

  const a = await insertarMaestros('20000000001');
  const b = await insertarMaestros('20000000002');
  await contexto(client, a.empresa);
  const { rows: [linea] } = await client.query(`INSERT INTO planilla_lineas
    (planilla_id, trabajador_id, sueldo_basico, total_remuneracion, total_descuentos, neto_pagar)
    VALUES ($1, $2, 1000, 1000, 0, 1000) RETURNING id`, [a.planilla, a.trabajador]);
  const { rows: [detalle] } = await client.query(`INSERT INTO reglas_contabilizacion_detalle
    (regla_id, orden, codigo_cuenta, lado, base_calculo)
    VALUES ($1, 1, '1011', 'DEBE', 'TOTAL') RETURNING id`, [a.regla]);
  await contexto(client, '');
  return { antes, a, b, linea: linea.id as string, detalle: detalle.id as string };
}

export async function probarClavesEmpresa(
  client: PoolClient,
  muestra: Awaited<ReturnType<typeof prepararPruebaClavesEmpresa>>
) {
  const { antes, a, b, linea, detalle } = muestra;
  const despues = await catalogoClavesEmpresa(client);
  assert.deepEqual(despues, antes.map(fk => (
    fk.columnas.length === 2
      ? fk
      : {
          ...fk,
          columnas: ['empresa_id', ...fk.columnas],
          columnasPadre: ['empresa_id', ...fk.columnasPadre],
          columnasNulas: fk.borrado === 'n' ? fk.columnas : [],
        }
  )));
  await verificarRegistroDatosEmpresa(client);
  console.log(`   ✔ Las ${despues.length} FK compuestas están validadas y preservan sus acciones. Registro declarativo verificado.`);

  await contexto(client, b.empresa);
  const { rows: [asientoB] } = await client.query(`INSERT INTO asientos (empresa_id, periodo_id, subdiario_id, fecha, glosa)
    VALUES ($1, $2, $3, DATE '2026-11-15', 'Asiento de prueba') RETURNING id`, [b.empresa, b.periodo, b.subdiario]);
  const compra = `INSERT INTO comprobantes_compra
    (empresa_id, periodo_id, proveedor_id, fecha_emision, fecha_contable, tipo_comprobante, serie, numero, total)
    VALUES ($1, $2, $3, DATE '2026-11-15', DATE '2026-11-15', '01', 'F001', '1', 1) RETURNING id`;
  const { rows: [compraB] } = await client.query(compra, [b.empresa, b.periodo, b.anexo]);
  await contexto(client, a.empresa);
  const centroDetalle=`INSERT INTO centros_costo(empresa_id,codigo,descripcion,tipo_centro,superior_id)
    VALUES($1,'DETALLE-FK','Detalle de prueba','DETALLE',$2)`;
  await rechazar(client,'centros_costo_superior_id_fkey',centroDetalle,[a.empresa,b.centro]);
  await client.query(centroDetalle,[a.empresa,a.centro]);
  await rechazar(client,'centros_costo_superior_id_fkey','DELETE FROM centros_costo WHERE id=$1',[a.centro]);
  await rechazar(client, 'asientos_periodo_id_fkey', `INSERT INTO asientos (empresa_id, periodo_id, subdiario_id, fecha, glosa)
    VALUES ($1, $2, $3, DATE '2026-11-15', 'Asiento de prueba')`, [a.empresa, b.periodo, a.subdiario]);
  await rechazar(client, 'asiento_detalle_asiento_id_fkey', `INSERT INTO asiento_detalle
    (empresa_id, asiento_id, cuenta_id, linea, debe) VALUES ($1, $2, $3, 1, 1)`, [a.empresa, asientoB.id, a.cuenta]);
  await rechazar(client, 'correlativos_subdiario_id_fkey', `INSERT INTO correlativos
    (empresa_id, periodo_id, subdiario_id) VALUES ($1, $2, $3)`, [a.empresa, a.periodo, b.subdiario]);
  await rechazar(client, 'comprobantes_compra_proveedor_id_fkey', compra, [a.empresa, a.periodo, b.anexo]);
  const { rows: [compraA] } = await client.query(compra, [a.empresa, a.periodo, a.anexo]);
  const cuentaPorPagar = `INSERT INTO cuentas_por_pagar
    (empresa_id, comprobante_id, proveedor_id, importe_original, saldo, fecha_emision, fecha_vencimiento)
    VALUES ($1, $2, $3, 1, 1, DATE '2026-11-15', DATE '2026-11-16') RETURNING id`;
  await rechazar(client, 'cuentas_por_pagar_comprobante_id_fkey', cuentaPorPagar, [a.empresa, compraB.id, a.anexo]);
  const { rows: [cxpA] } = await client.query(cuentaPorPagar, [a.empresa, compraA.id, a.anexo]);
  const caja = `INSERT INTO cajas_chicas (empresa_id, cuenta_financiera_id, nombre, monto_fondo, saldo_actual)
    VALUES ($1, $2, 'Caja de prueba', 1, 1)`;
  await rechazar(client, 'cajas_chicas_cuenta_financiera_id_fkey', caja, [a.empresa, b.banco]);
  await client.query(caja, [a.empresa, a.banco]);
  await rechazar(
    client,
    'cuentas_financieras_cuenta_contable_id_fkey',
    `INSERT INTO cuentas_financieras (empresa_id, tipo, banco, numero, cuenta_contable_id)
     VALUES ($1, 'BANCO', 'BCP', 'PRUEBA-FK-CRUCE', $2)`,
    [a.empresa, b.cuenta]
  );

  await contexto(client, b.empresa);
  const { rows: [perfilB] } = await client.query(`INSERT INTO conciliacion_perfiles_banco
    (empresa_id, codigo, nombre, banco, formato, mapeo_columnas_json)
    VALUES ($1, 'BCP_CSV_B', 'Perfil B', 'BCP', 'CSV', '{}'::jsonb) RETURNING id`, [b.empresa]);
  const { rows: [extractoB] } = await client.query(`INSERT INTO extractos_bancarios
    (empresa_id, cuenta_financiera_id, nombre_archivo, fecha_corte_desde, fecha_corte_hasta, hash_archivo)
    VALUES ($1, $2, 'b.csv', DATE '2026-11-01', DATE '2026-11-30', 'hash-ext-b') RETURNING id`, [b.empresa, b.banco]);
  const { rows: [importB] } = await client.query(`INSERT INTO extracto_import
    (empresa_id, cuenta_financiera_id, nombre_archivo, formato_archivo, tamano_bytes, hash_archivo, fecha_desde, fecha_hasta, saldo_inicial, saldo_final)
    VALUES ($1, $2, 'b.csv', 'CSV', 100, 'hash-imp-b', DATE '2026-11-01', DATE '2026-11-30', 0, 0) RETURNING id`, [b.empresa, b.banco]);
  const { rows: [rawB] } = await client.query(`INSERT INTO extracto_linea_raw
    (empresa_id, import_id, num_fila, raw_json, hash_linea)
    VALUES ($1, $2, 1, '{}'::jsonb, 'hash-raw-b') RETURNING id`, [b.empresa, importB.id]);

  await contexto(client, a.empresa);
  const { rows: [extractoA] } = await client.query(`INSERT INTO extractos_bancarios
    (empresa_id, cuenta_financiera_id, nombre_archivo, fecha_corte_desde, fecha_corte_hasta, hash_archivo)
    VALUES ($1, $2, 'a.csv', DATE '2026-11-01', DATE '2026-11-30', 'hash-ext-a') RETURNING id`, [a.empresa, a.banco]);
  await rechazar(client, 'extracto_import_cuenta_financiera_fkey', `INSERT INTO extracto_import
    (empresa_id, cuenta_financiera_id, nombre_archivo, formato_archivo, tamano_bytes, hash_archivo, fecha_desde, fecha_hasta, saldo_inicial, saldo_final)
    VALUES ($1, $2, 'cruce.csv', 'CSV', 100, 'hash-cruce-1', DATE '2026-11-01', DATE '2026-11-30', 0, 0)`, [a.empresa, b.banco]);
  await rechazar(client, 'extracto_import_extracto_bancario_fkey', `INSERT INTO extracto_import
    (empresa_id, cuenta_financiera_id, extracto_bancario_id, nombre_archivo, formato_archivo, tamano_bytes, hash_archivo, fecha_desde, fecha_hasta, saldo_inicial, saldo_final)
    VALUES ($1, $2, $3, 'cruce.csv', 'CSV', 100, 'hash-cruce-2', DATE '2026-11-01', DATE '2026-11-30', 0, 0)`, [a.empresa, a.banco, extractoB.id]);
  await rechazar(client, 'extracto_import_perfil_banco_fkey', `INSERT INTO extracto_import
    (empresa_id, cuenta_financiera_id, perfil_banco_id, nombre_archivo, formato_archivo, tamano_bytes, hash_archivo, fecha_desde, fecha_hasta, saldo_inicial, saldo_final)
    VALUES ($1, $2, $3, 'cruce.csv', 'CSV', 100, 'hash-cruce-3', DATE '2026-11-01', DATE '2026-11-30', 0, 0)`, [a.empresa, a.banco, perfilB.id]);
  const { rows: [importA] } = await client.query(`INSERT INTO extracto_import
    (empresa_id, cuenta_financiera_id, extracto_bancario_id, nombre_archivo, formato_archivo, tamano_bytes, hash_archivo, fecha_desde, fecha_hasta, saldo_inicial, saldo_final)
    VALUES ($1, $2, $3, 'a.csv', 'CSV', 100, 'hash-imp-a', DATE '2026-11-01', DATE '2026-11-30', 0, 0) RETURNING id`, [a.empresa, a.banco, extractoA.id]);
  await rechazar(client, 'extracto_linea_raw_import_fkey', `INSERT INTO extracto_linea_raw
    (empresa_id, import_id, num_fila, raw_json, hash_linea)
    VALUES ($1, $2, 1, '{}'::jsonb, 'hash-raw-cruce')`, [a.empresa, importB.id]);
  await rechazar(client, 'extracto_lineas_import_id_fkey', `INSERT INTO extracto_lineas
    (empresa_id, extracto_id, import_id, fecha, descripcion, monto)
    VALUES ($1, $2, $3, DATE '2026-11-01', 'Cruce', 10.00)`, [a.empresa, extractoA.id, importB.id]);
  await rechazar(client, 'extracto_lineas_linea_raw_id_fkey', `INSERT INTO extracto_lineas
    (empresa_id, extracto_id, import_id, linea_raw_id, fecha, descripcion, monto)
    VALUES ($1, $2, $3, $4, DATE '2026-11-01', 'Cruce', 10.00)`, [a.empresa, extractoA.id, importA.id, rawB.id]);

  // Fase 24: FKs compuestas de matching, reglas aprendidas e historial de desconciliación
  await contexto(client, b.empresa);
  const { rows: [asientoDetB] } = await client.query(`INSERT INTO asiento_detalle
    (empresa_id, asiento_id, cuenta_id, linea, debe) VALUES ($1, $2, $3, 1, 100.00) RETURNING id`, [b.empresa, asientoB.id, b.cuenta]);
  const { rows: [lineaExtB] } = await client.query(`INSERT INTO extracto_lineas
    (empresa_id, extracto_id, import_id, fecha, descripcion, monto)
    VALUES ($1, $2, $3, DATE '2026-11-01', 'Linea B', 100.00) RETURNING id`, [b.empresa, extractoB.id, importB.id]);
  const { rows: [movB] } = await client.query(`INSERT INTO movimientos_tesoreria
    (empresa_id, periodo_id, cuenta_financiera_id, fecha, tipo, importe, glosa)
    VALUES ($1, $2, $3, DATE '2026-11-01', 'INGRESO', 100.00, 'Mov B') RETURNING id`, [b.empresa, b.periodo, b.banco]);
  const { rows: [grupoB] } = await client.query(`INSERT INTO conciliacion_grupo
    (empresa_id, cuenta_financiera_id, periodo_id, tipo_match, regla_aplicada, capa_matching)
    VALUES ($1, $2, $3, '1:1', 'CAPA1_OP_EXACTA', 1) RETURNING id`, [b.empresa, b.banco, b.periodo]);

  await contexto(client, a.empresa);
  const { rows: [asientoA] } = await client.query(`INSERT INTO asientos (empresa_id, periodo_id, subdiario_id, fecha, glosa)
    VALUES ($1, $2, $3, DATE '2026-11-15', 'Asiento A') RETURNING id`, [a.empresa, a.periodo, a.subdiario]);
  const { rows: [asientoDetA] } = await client.query(`INSERT INTO asiento_detalle
    (empresa_id, asiento_id, cuenta_id, linea, debe) VALUES ($1, $2, $3, 1, 100.00) RETURNING id`, [a.empresa, asientoA.id, a.cuenta]);
  const { rows: [lineaExtA] } = await client.query(`INSERT INTO extracto_lineas
    (empresa_id, extracto_id, import_id, fecha, descripcion, monto)
    VALUES ($1, $2, $3, DATE '2026-11-01', 'Linea A', 100.00) RETURNING id`, [a.empresa, extractoA.id, importA.id]);
  const { rows: [movA] } = await client.query(`INSERT INTO movimientos_tesoreria
    (empresa_id, periodo_id, cuenta_financiera_id, fecha, tipo, importe, glosa)
    VALUES ($1, $2, $3, DATE '2026-11-01', 'INGRESO', 100.00, 'Mov A') RETURNING id`, [a.empresa, a.periodo, a.banco]);

  await rechazar(client, 'conciliacion_grupo_cuenta_financiera_fkey', `INSERT INTO conciliacion_grupo
    (empresa_id, cuenta_financiera_id, periodo_id, tipo_match, regla_aplicada, capa_matching)
    VALUES ($1, $2, $3, '1:1', 'CAPA1', 1)`, [a.empresa, b.banco, a.periodo]);
  await rechazar(client, 'conciliacion_grupo_periodo_fkey', `INSERT INTO conciliacion_grupo
    (empresa_id, cuenta_financiera_id, periodo_id, tipo_match, regla_aplicada, capa_matching)
    VALUES ($1, $2, $3, '1:1', 'CAPA1', 1)`, [a.empresa, a.banco, b.periodo]);
  const { rows: [grupoA] } = await client.query(`INSERT INTO conciliacion_grupo
    (empresa_id, cuenta_financiera_id, periodo_id, tipo_match, regla_aplicada, capa_matching)
    VALUES ($1, $2, $3, '1:1', 'CAPA1_OP_EXACTA', 1) RETURNING id`, [a.empresa, a.banco, a.periodo]);

  await rechazar(client, 'conciliacion_item_grupo_fkey', `INSERT INTO conciliacion_item
    (empresa_id, grupo_id, lado, extracto_linea_id, monto_imputado)
    VALUES ($1, $2, 'BANCO', $3, 100.00)`, [a.empresa, grupoB.id, lineaExtA.id]);
  await rechazar(client, 'conciliacion_item_extracto_linea_fkey', `INSERT INTO conciliacion_item
    (empresa_id, grupo_id, lado, extracto_linea_id, monto_imputado)
    VALUES ($1, $2, 'BANCO', $3, 100.00)`, [a.empresa, grupoA.id, lineaExtB.id]);
  await rechazar(client, 'conciliacion_item_movimiento_tesoreria_fkey', `INSERT INTO conciliacion_item
    (empresa_id, grupo_id, lado, origen_libro, movimiento_tesoreria_id, monto_imputado)
    VALUES ($1, $2, 'LIBRO', 'MOVIMIENTO_TESORERIA', $3, 100.00)`, [a.empresa, grupoA.id, movB.id]);
  await rechazar(client, 'conciliacion_item_asiento_fkey', `INSERT INTO conciliacion_item
    (empresa_id, grupo_id, lado, origen_libro, asiento_id, asiento_detalle_id, monto_imputado)
    VALUES ($1, $2, 'LIBRO', 'ASIENTO_MANUAL', $3, $4, 100.00)`, [a.empresa, grupoA.id, asientoB.id, asientoDetA.id]);
  await rechazar(client, 'conciliacion_item_asiento_detalle_fkey', `INSERT INTO conciliacion_item
    (empresa_id, grupo_id, lado, origen_libro, asiento_id, asiento_detalle_id, monto_imputado)
    VALUES ($1, $2, 'LIBRO', 'ASIENTO_MANUAL', $3, $4, 100.00)`, [a.empresa, grupoA.id, asientoA.id, asientoDetB.id]);

  await rechazar(client, 'conciliacion_reglas_aprendidas_anexo_fkey', `INSERT INTO conciliacion_reglas_aprendidas
    (empresa_id, patron_contraparte, anexo_id) VALUES ($1, 'PATRON_CRUCE_1', $2)`, [a.empresa, b.anexo]);
  await rechazar(client, 'conciliacion_reglas_aprendidas_cuenta_contable_fkey', `INSERT INTO conciliacion_reglas_aprendidas
    (empresa_id, patron_contraparte, cuenta_contable_id) VALUES ($1, 'PATRON_CRUCE_2', $2)`, [a.empresa, b.cuenta]);

  await rechazar(client, 'conciliacion_hist_desconcil_grupo_fkey', `INSERT INTO conciliacion_historial_desconciliacion
    (empresa_id, grupo_id, motivo) VALUES ($1, $2, 'Cruce grupo')`, [a.empresa, grupoB.id]);
  await rechazar(client, 'conciliacion_hist_desconcil_ext_linea_fkey', `INSERT INTO conciliacion_historial_desconciliacion
    (empresa_id, extracto_linea_id, motivo) VALUES ($1, $2, 'Cruce extracto')`, [a.empresa, lineaExtB.id]);
  await rechazar(client, 'conciliacion_hist_desconcil_mov_tes_fkey', `INSERT INTO conciliacion_historial_desconciliacion
    (empresa_id, movimiento_tesoreria_id, motivo) VALUES ($1, $2, 'Cruce movimiento')`, [a.empresa, movB.id]);
  await client.query(`INSERT INTO conciliacion_item
    (empresa_id, grupo_id, lado, origen_libro, movimiento_tesoreria_id, monto_imputado)
    VALUES ($1, $2, 'LIBRO', 'MOVIMIENTO_TESORERIA', $3, 100.00)`, [a.empresa, grupoA.id, movA.id]);

  // Fase 25: FKs compuestas de cartera-tesorería y cheques bancarios
  const { rows: [ventaA] } = await client.query(`INSERT INTO comprobantes_venta
    (empresa_id, periodo_id, cliente_id, fecha_emision, fecha_contable, tipo_comprobante, serie, numero, total)
    VALUES ($1, $2, $3, DATE '2026-11-15', DATE '2026-11-15', '01', 'F001', '1', 100.00) RETURNING id`, [a.empresa, a.periodo, a.anexo]);
  const { rows: [cxcA] } = await client.query(`INSERT INTO cuentas_por_cobrar
    (empresa_id, comprobante_id, cliente_id, importe_original, saldo, fecha_emision, fecha_vencimiento)
    VALUES ($1, $2, $3, 100.00, 100.00, DATE '2026-11-15', DATE '2026-11-16') RETURNING id`, [a.empresa, ventaA.id, a.anexo]);

  await rechazar(client, 'aplicaciones_cobranza_mov_tes_fkey', `INSERT INTO aplicaciones_cobranza
    (empresa_id, cuenta_por_cobrar_id, movimiento_tesoreria_id, fecha_cobranza, importe_aplicado)
    VALUES ($1, $2, $3, DATE '2026-11-15', 50.00)`, [a.empresa, cxcA.id, movB.id]);
  await rechazar(client, 'aplicaciones_pago_mov_tes_fkey', `INSERT INTO aplicaciones_pago
    (empresa_id, cuenta_por_pagar_id, movimiento_tesoreria_id, fecha_pago, importe_aplicado)
    VALUES ($1, $2, $3, DATE '2026-11-15', 1.00)`, [a.empresa, cxpA.id, movB.id]);

  await client.query(`INSERT INTO aplicaciones_cobranza
    (empresa_id, cuenta_por_cobrar_id, movimiento_tesoreria_id, fecha_cobranza, importe_aplicado)
    VALUES ($1, $2, $3, DATE '2026-11-15', 50.00)`, [a.empresa, cxcA.id, movA.id]);
  await client.query(`INSERT INTO aplicaciones_pago
    (empresa_id, cuenta_por_pagar_id, movimiento_tesoreria_id, fecha_pago, importe_aplicado)
    VALUES ($1, $2, $3, DATE '2026-11-15', 1.00)`, [a.empresa, cxpA.id, movA.id]);

  // Las referencias operativas nuevas también rechazan vínculos de otra empresa.
  await contexto(client,b.empresa);
  const {rows:[centroB]}=await client.query("INSERT INTO centros_costo(empresa_id,codigo,descripcion) VALUES($1,'CC','Centro B') RETURNING id",[b.empresa]);
  const {rows:[ventaB]}=await client.query(`INSERT INTO comprobantes_venta
    (empresa_id,periodo_id,cliente_id,fecha_emision,fecha_contable,tipo_comprobante,serie,numero,total)
    VALUES($1,$2,$3,'2026-11-15','2026-11-15','01','FB01','1',100) RETURNING id`,[b.empresa,b.periodo,b.anexo]);
  await contexto(client,a.empresa);
  await rechazar(client,'reglas_proveedor_sire_centro_costo_id_fkey',`INSERT INTO reglas_proveedor_sire
    (empresa_id,proveedor_ruc,destino_compra,cuenta_gasto,centro_costo_id) VALUES($1,'20000000002','DESTINO_1','6321',$2)`,[a.empresa,centroB.id]);
  await rechazar(client,'cajas_chicas_movimiento_apertura_id_fkey',
    'UPDATE cajas_chicas SET movimiento_apertura_id=$2 WHERE empresa_id=$1',[a.empresa,movB.id]);
  const {rows:[cajaA]}=await client.query('SELECT id FROM cajas_chicas WHERE empresa_id=$1 LIMIT 1',[a.empresa]);
  await rechazar(client,'rendiciones_caja_chica_asiento_gasto_id_fkey',`INSERT INTO rendiciones_caja_chica
    (empresa_id,caja_chica_id,fecha,total_rendido,glosa,asiento_gasto_id) VALUES($1,$2,'2026-11-15',1,'Cruce rechazado',$3)`,[a.empresa,cajaA.id,asientoB.id]);
  const {rows:[cruceA]}=await client.query(`INSERT INTO sire_conciliaciones(empresa_id,propuesta_id,tipo,periodo)
    VALUES($1,$2,'COMPRAS','2026-11') RETURNING id`,[a.empresa,a.propuesta]);
  for(const [columna,referencia] of [['compra_sistema_id',compraB.id],['venta_sistema_id',ventaB.id],['asiento_ajuste_id',asientoB.id],['asiento_extorno_id',asientoB.id]]){
    await rechazar(client,`sire_conciliacion_lineas_${columna}_fkey`,`INSERT INTO sire_conciliacion_lineas
      (empresa_id,conciliacion_id,clave_comprobante,estado_conciliacion,${columna}) VALUES($1,$2,'CRUCE','SOLO_EN_SUNAT',$3)`,[a.empresa,cruceA.id,referencia]);
  }

  const { rows: vistaCartera } = await client.query<{ tipo_aplicacion: string }>(
    'SELECT tipo_aplicacion FROM public.v_conciliacion_aplicaciones_cartera ORDER BY tipo_aplicacion'
  );
  assert.deepEqual(vistaCartera.map(r => r.tipo_aplicacion), ['COBRANZA', 'PAGO']);

  await rechazar(client, 'cheques_bancarios_cuenta_financiera_fkey', `INSERT INTO cheques_bancarios
    (empresa_id, cuenta_financiera_id, numero_cheque, beneficiario, monto, fecha_giro)
    VALUES ($1, $2, 'CHQ-CRUCE-1', 'Beneficiario', 100.00, DATE '2026-11-15')`, [a.empresa, b.banco]);
  await rechazar(client, 'cheques_bancarios_movimiento_tesoreria_fkey', `INSERT INTO cheques_bancarios
    (empresa_id, cuenta_financiera_id, movimiento_tesoreria_id, numero_cheque, beneficiario, monto, fecha_giro)
    VALUES ($1, $2, $3, 'CHQ-CRUCE-2', 'Beneficiario', 100.00, DATE '2026-11-15')`, [a.empresa, a.banco, movB.id]);
  await rechazar(client, 'cheques_bancarios_extracto_linea_fkey', `INSERT INTO cheques_bancarios
    (empresa_id, cuenta_financiera_id, extracto_linea_id, numero_cheque, beneficiario, monto, fecha_giro)
    VALUES ($1, $2, $3, 'CHQ-CRUCE-3', 'Beneficiario', 100.00, DATE '2026-11-15')`, [a.empresa, a.banco, lineaExtB.id]);
  await rechazar(client, 'cheques_bancarios_anexo_fkey', `INSERT INTO cheques_bancarios
    (empresa_id, cuenta_financiera_id, anexo_id, numero_cheque, beneficiario, monto, fecha_giro)
    VALUES ($1, $2, $3, 'CHQ-CRUCE-4', 'Beneficiario', 100.00, DATE '2026-11-15')`, [a.empresa, a.banco, b.anexo]);
  await client.query(`INSERT INTO cheques_bancarios
    (empresa_id, cuenta_financiera_id, movimiento_tesoreria_id, extracto_linea_id, anexo_id, numero_cheque, beneficiario, monto, fecha_giro)
    VALUES ($1, $2, $3, $4, $5, 'CHQ-OK-1', 'Beneficiario A', 100.00, DATE '2026-11-15')`,
    [a.empresa, a.banco, movA.id, lineaExtA.id, a.anexo]);

  // Fase 26: FKs compuestas de conciliacion_cierres_historial
  await contexto(client, b.empresa);
  const { rows: [concilB] } = await client.query(`INSERT INTO conciliaciones_bancarias
    (empresa_id, cuenta_financiera_id, periodo_id, fecha_corte, saldo_segun_libros, saldo_segun_banco)
    VALUES ($1, $2, $3, DATE '2026-11-30', 100.00, 100.00) RETURNING id`, [b.empresa, b.banco, b.periodo]);

  await contexto(client, a.empresa);
  const { rows: [concilA] } = await client.query(`INSERT INTO conciliaciones_bancarias
    (empresa_id, cuenta_financiera_id, periodo_id, fecha_corte, saldo_segun_libros, saldo_segun_banco)
    VALUES ($1, $2, $3, DATE '2026-11-30', 100.00, 100.00) RETURNING id`, [a.empresa, a.banco, a.periodo]);

  const hashCierreDemo = 'b'.repeat(64);
  await rechazar(client, 'concil_cierres_hist_conciliacion_fkey', `INSERT INTO conciliacion_cierres_historial
    (empresa_id, conciliacion_id, cuenta_financiera_id, periodo_id, codigo_periodo, tipo_evento, numero_secuencia, fecha_corte, saldo_libros, snapshot_json, hash_snapshot_sha256)
    VALUES ($1, $2, $3, $4, '2026-11', 'CIERRE', 1, DATE '2026-11-30', 100.00, '{"ok":true}'::jsonb, $5)`,
    [a.empresa, concilB.id, a.banco, a.periodo, hashCierreDemo]);
  await rechazar(client, 'concil_cierres_hist_cuenta_fin_fkey', `INSERT INTO conciliacion_cierres_historial
    (empresa_id, conciliacion_id, cuenta_financiera_id, periodo_id, codigo_periodo, tipo_evento, numero_secuencia, fecha_corte, saldo_libros, snapshot_json, hash_snapshot_sha256)
    VALUES ($1, $2, $3, $4, '2026-11', 'CIERRE', 1, DATE '2026-11-30', 100.00, '{"ok":true}'::jsonb, $5)`,
    [a.empresa, concilA.id, b.banco, a.periodo, hashCierreDemo]);
  await rechazar(client, 'concil_cierres_hist_periodo_fkey', `INSERT INTO conciliacion_cierres_historial
    (empresa_id, conciliacion_id, cuenta_financiera_id, periodo_id, codigo_periodo, tipo_evento, numero_secuencia, fecha_corte, saldo_libros, snapshot_json, hash_snapshot_sha256)
    VALUES ($1, $2, $3, $4, '2026-11', 'CIERRE', 1, DATE '2026-11-30', 100.00, '{"ok":true}'::jsonb, $5)`,
    [a.empresa, concilA.id, a.banco, b.periodo, hashCierreDemo]);
  await client.query(`INSERT INTO conciliacion_cierres_historial
    (empresa_id, conciliacion_id, cuenta_financiera_id, periodo_id, codigo_periodo, tipo_evento, numero_secuencia, fecha_corte, saldo_libros, snapshot_json, hash_snapshot_sha256)
    VALUES ($1, $2, $3, $4, '2026-11', 'CIERRE', 1, DATE '2026-11-30', 100.00, '{"ok":true}'::jsonb, $5)`,
    [a.empresa, concilA.id, a.banco, a.periodo, hashCierreDemo]);

  const lineaPlanilla = `INSERT INTO planilla_lineas
    (planilla_id, trabajador_id, sueldo_basico, total_remuneracion, total_descuentos, neto_pagar)
    VALUES ($1, $2, 1000, 1000, 0, 1000) RETURNING empresa_id`;
  await rechazar(client, 'planilla_lineas_trabajador_id_fkey', lineaPlanilla, [a.planilla, b.trabajador]);
  assert.equal((await client.query(lineaPlanilla, [a.planilla, a.trabajador])).rows[0].empresa_id, a.empresa);
  assert.equal((await client.query('SELECT empresa_id FROM planilla_lineas WHERE id = $1', [linea])).rows[0].empresa_id, a.empresa);
  assert.equal((await client.query('SELECT empresa_id FROM reglas_contabilizacion_detalle WHERE id = $1', [detalle])).rows[0].empresa_id, a.empresa);
  await rechazar(client, 'reglas_contabilizacion_detalle_regla_id_fkey',
    'UPDATE reglas_contabilizacion_detalle SET empresa_id = $1 WHERE id = $2', [b.empresa, detalle]);

  const honorarios = `INSERT INTO recibos_honorarios
    (empresa_id, periodo_id, proveedor_id, serie, numero, fecha_emision, importe_bruto, neto_pagar, glosa)
    VALUES ($1, $2, $3, 'E001', '1', DATE '2026-11-15', 1, 1, 'Recibo de prueba')`;
  await rechazar(client, 'recibos_honorarios_proveedor_id_fkey', honorarios, [a.empresa, a.periodo, b.anexo]);
  await client.query(honorarios, [a.empresa, a.periodo, a.anexo]);
  const conciliacion = `INSERT INTO sire_conciliaciones (empresa_id, propuesta_id, tipo, periodo)
    VALUES ($1, $2, 'COMPRAS', '2026-11')`;
  await rechazar(client, 'sire_conciliaciones_propuesta_id_fkey', conciliacion, [a.empresa, b.propuesta]);
  await client.query(conciliacion, [a.empresa, a.propuesta]);

  const { rows: [anexo] } = await client.query(`INSERT INTO anexos
    (empresa_id, tipo_documento, numero_documento, razon_social, tipo_entidad)
    VALUES ($1, '6', '20000000003', 'Anexo descartable', 'AMBOS') RETURNING id`, [a.empresa]);
  const { rows: [saldo] } = await client.query(`INSERT INTO saldos_mensuales
    (empresa_id, periodo, cuenta_codigo, cuenta_nombre, anexo_id) VALUES ($1, '2026-11', '1011', 'Prueba', $2) RETURNING id`,
    [a.empresa, anexo.id]);
  await client.query('DELETE FROM anexos WHERE id = $1', [anexo.id]);
  assert.deepEqual((await client.query('SELECT empresa_id, anexo_id FROM saldos_mensuales WHERE id = $1', [saldo.id])).rows[0],
    { empresa_id: a.empresa, anexo_id: null });
  await rechazar(client, 'planilla_lineas_trabajador_id_fkey', 'DELETE FROM trabajadores WHERE id = $1', [a.trabajador]);
  await client.query('DELETE FROM planillas WHERE id = $1', [a.planilla]);
  assert.equal((await client.query('SELECT id FROM planilla_lineas WHERE planilla_id = $1', [a.planilla])).rowCount, 0);
  await contexto(client, '');
  console.log('   ✔ Alcance de hijas, relleno histórico, SET NULL, RESTRICT y CASCADE comprobados.');
}
