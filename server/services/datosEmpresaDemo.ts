import type { PoolClient } from 'pg';
import { asientoService, type AsientoInput } from './asientoService';
import { Money } from '../utils/decimal';

import { ANIO_DEMO, PERIODO_DEMO } from '../../shared/periodoDemo';
export const EJERCICIO_DEMO = ANIO_DEMO;

export async function cargarDatosEmpresaDemo(client: PoolClient, empresaId: string, usuarioId: string) {
  const registrarAsiento = async (
    periodoId: string, subdiarioId: string, fecha: string, glosa: string, origen: string,
    lineas: Omit<AsientoInput['detalles'][number], 'linea'>[]
  ) => asientoService.crearAsiento(empresaId, {
    periodoId, subdiarioId, fecha, glosa, origen,
    prohibirAutoCreacionCuentas: true,
    detalles: lineas.map((linea, indice) => ({ ...linea, linea: indice + 1 }))
  }, usuarioId, client);

  const { rows: periodos } = await client.query<{ id: string; codigo: string }>(
    'SELECT id, codigo_periodo AS codigo FROM periodos WHERE empresa_id = $1 AND codigo_periodo = $2',
    [empresaId, PERIODO_DEMO]
  );
  if (periodos.length !== 1) throw new Error('PERIODO_DEMO_NO_DISPONIBLE');
  const apertura = periodos[0];
  await registrarAsiento(apertura.id, '00', `${apertura.codigo}-01`, 'Apertura de demostración', 'APERTURA', [
    { cuentaId: '101', debe: 10000, haber: 0 },
    { cuentaId: '1041', debe: 50000, haber: 0 },
    { cuentaId: '5011', debe: 0, haber: 60000 }
  ]);
  await client.query(
    `INSERT INTO cuentas_financieras (empresa_id, tipo, banco, numero, cuenta_contable_codigo, saldo_inicial, saldo_actual)
     VALUES ($1, 'CAJA', 'Caja de demostración', 'CAJA-DEMO', '101', 10000, 10000),
            ($1, 'BANCO', 'Banco de demostración', 'BANCO-DEMO', '1041', 50000, 50000)`, [empresaId]
  );

  const { rows: [proveedor, cliente] } = await client.query<{ id: string }>(
    `INSERT INTO anexos (empresa_id, tipo_documento, numero_documento, razon_social, tipo_entidad)
     VALUES ($1, '6', '20100000019', 'Proveedor de demostración S.A.C.', 'PROVEEDOR'),
            ($1, '6', '20200000015', 'Cliente de demostración S.A.C.', 'CLIENTE')
     RETURNING id`, [empresaId]
  );

  for (const operacion of [
    { origen: 'COMPRA', subdiario: '01', numDocumentos: 20, serie: 'F901', anexoId: proveedor.id,
      tabla: 'comprobantes_compra', cartera: 'cuentas_por_pagar', campoAnexo: 'proveedor_id', cuenta: '6361' },
    { origen: 'VENTA', subdiario: '02', numDocumentos: 15, serie: 'F902', anexoId: cliente.id,
      tabla: 'comprobantes_venta', cartera: 'cuentas_por_cobrar', campoAnexo: 'cliente_id', cuenta: '70411' },
  ]) {
    for (let numero = 1; numero <= operacion.numDocumentos; numero++) {
      const periodo = periodos[0];
      const fecha = `${periodo.codigo}-${String(numero + 1).padStart(2, '0')}`;
      const vencimiento = `${periodo.codigo}-28`;
      const base = (operacion.origen === 'COMPRA' ? 500 : 800) + numero * 100;
      const igv = Money.toNumber(Money.multiply(base, 0.18));
      const total = Money.toNumber(Money.add(base, igv));
      const referencia = { anexoId: operacion.anexoId, docTipo: '01', docSerie: operacion.serie, docNumero: String(numero), fechaVencimiento: vencimiento };
      const lineas = operacion.origen === 'COMPRA'
        ? [{ cuentaId: operacion.cuenta, debe: base, haber: 0 },
           { cuentaId: '40111', debe: igv, haber: 0 },
           { cuentaId: '4212', debe: 0, haber: total }]
        : [{ cuentaId: '1212', debe: total, haber: 0 },
           { cuentaId: '40111', debe: 0, haber: igv },
           { cuentaId: operacion.cuenta, debe: 0, haber: base }];
      const asiento = await registrarAsiento(periodo.id, operacion.subdiario, fecha,
        `${operacion.origen} de demostración ${operacion.serie}-${numero}`, operacion.origen,
        lineas.map(linea => ({ ...linea, ...referencia })));
      const { rows: [comprobante] } = await client.query(
        `INSERT INTO ${operacion.tabla} (
           empresa_id, periodo_id, fecha_emision, fecha_vencimiento, fecha_contable, tipo_comprobante,
           serie, numero, ${operacion.campoAnexo}, base_gravada, igv, total, forma_pago, estado, asiento_id, created_by
         ) VALUES ($1, $2, $3, $4, $3, '01', $5, $6, $7, $8, $9, $10, 'CREDITO', 'REGISTRADO', $11, $12)
         RETURNING id`,
        [empresaId, periodo.id, fecha, vencimiento, operacion.serie, numero, operacion.anexoId, base, igv, total, asiento.id, usuarioId]
      );
      await client.query(
        `INSERT INTO ${operacion.cartera} (empresa_id, comprobante_id, ${operacion.campoAnexo},
           importe_original, saldo, fecha_emision, fecha_vencimiento)
         VALUES ($1, $2, $3, $4, $4, $5, $6)`,
        [empresaId, comprobante.id, operacion.anexoId, total, fecha, vencimiento]
      );
    }
  }

  const { rows: trabajadores } = await client.query<{ id: string; sueldo: string }>(
    `INSERT INTO trabajadores (empresa_id, numero_documento, nombres, apellidos, fecha_ingreso, cargo, sueldo_base, sistema_pensiones)
     VALUES ($1, '00000001', 'Ana', 'Demostración', '2026-01-01', 'Administración', 1500, 'ONP'),
            ($1, '00000002', 'José', 'Demostración', '2026-01-01', 'Ventas', 1700, 'ONP'),
            ($1, '00000003', 'Luz', 'Demostración', '2026-01-01', 'Almacén', 1800, 'ONP')
     RETURNING id, sueldo_base AS sueldo`, [empresaId]
  );
  const remuneracion = trabajadores.reduce((suma, trabajador) => Money.add(suma, trabajador.sueldo), Money.create(0));
  const aportes = Money.multiply(remuneracion, 0.09);
  const descuentos = Money.multiply(remuneracion, 0.13);
  const neto = Money.subtract(remuneracion, descuentos);
  for (const periodo of periodos) {
    const fecha = `${periodo.codigo}-28`;
    const asiento = await registrarAsiento(periodo.id, '07', fecha, 'Planilla de demostración', 'PLANILLA', [
      { cuentaId: '6211', debe: Money.toNumber(remuneracion), haber: 0 },
      { cuentaId: '6271', debe: Money.toNumber(aportes), haber: 0 },
      { cuentaId: '4031', debe: 0, haber: Money.toNumber(aportes) },
      { cuentaId: '4032', debe: 0, haber: Money.toNumber(descuentos) },
      { cuentaId: '4111', debe: 0, haber: Money.toNumber(neto) }
    ]);
    const { rows: [planilla] } = await client.query(
      `INSERT INTO planillas (empresa_id, periodo_id, mes, fecha_calculo, total_ingresos, total_descuentos,
          total_aportes_empleador, total_neto, estado, asiento_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'CONTABILIZADA', $9, $10) RETURNING id`,
      [empresaId, periodo.id, periodo.codigo, fecha, remuneracion.toFixed(2), descuentos.toFixed(2),
        aportes.toFixed(2), neto.toFixed(2), asiento.id, usuarioId]
    );
    await client.query(
      `INSERT INTO planilla_lineas (planilla_id, trabajador_id, sueldo_basico, total_remuneracion,
          aporte_obligatorio_pension, total_descuentos, aporte_essalud, neto_pagar)
       SELECT $2, id, sueldo_base, sueldo_base, sueldo_base * 0.13, sueldo_base * 0.13,
              sueldo_base * 0.09, sueldo_base * 0.87
         FROM trabajadores WHERE empresa_id = $1`, [empresaId, planilla.id]
    );
  }
}
