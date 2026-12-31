import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';

import { Pool } from 'pg';
import ExcelJS from 'exceljs';

async function probar() {
  const url = new URL(process.env.TEST_ADMIN_DATABASE_URL || '');
  assert(
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
      url.pathname === '/postgres' &&
      !url.search &&
      !process.env.EMPRESA_DATABASE_CONFIG,
    'Solo se admite un clúster local desechable.',
  );
  process.env.NODE_ENV = 'test';
  process.env.ATLOB_PILOTO_WEB = '1';
  const admin = new Pool({ connectionString: url.href });
  const bases: string[] = [];
  const { db, initializeDatabase, closeDatabase, conContextoEmpresa } = await import('../../config/database');
  const { runMigrations } = await import('../../db/migrate');
  const { kardexService: k } = await import('../../services/kardexService');
  const { importacionService: csv } = await import('../../services/importacionService');
  const { indicadores, contar, transferir, reconstruir, detalleMayor } =
    await import('../../services/inventarioOperativo');
  const { proponer, aplicar, pendientes } = await import('../../services/documentosInventario');
  const { generarLibroInventariosActivos } = await import('../../services/librosInventariosActivos');
  const periodo = '2026-11',
    fecha = periodo + '-15';
  const estudios = Array.from({ length: 4 }, (_, i) => ({
    e: uuid(),
    tenant: uuid(),
    ruc: '2099900000' + i,
    usuarios: Array.from({ length: 4 }, () => uuid()),
    producto: '',
  }));
  const tiempos: Record<string, number[]> = {};
  async function medir<T>(tipo: string, fn: () => Promise<T>) {
    const t = performance.now();
    const r = await fn();
    (tiempos[tipo] ??= []).push(performance.now() - t);
    return r;
  }
  try {
    const rutas: Record<string, string> = {};
    for (let i = -1; i < estudios.length; i++) {
      const nombre = 'test_inv_' + uuid().replaceAll('-', '');
      const clave = uuid();
      await admin.query(
        `CREATE ROLE ${nombre} LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOBYPASSRLS PASSWORD '${clave}'`,
      );
      bases.push(nombre);
      await admin.query(`CREATE DATABASE ${nombre} OWNER ${nombre}`);
      await admin.query(`REVOKE CONNECT ON DATABASE ${nombre} FROM PUBLIC`);
      const local = new URL(url);
      local.username = nombre;
      local.password = clave;
      local.pathname = '/' + nombre;
      if (i < 0) process.env.DATABASE_URL = local.href;
      else {
        const alias = 'EMPRESA_DATABASE_URL_KARDEX_' + i;
        rutas[estudios[i].e] = alias;
        process.env[alias] = local.href;
      }
      const pool = new Pool({ connectionString: local.href });
      const c = await pool.connect();
      try {
        await runMigrations({ externo: c });
        for (const { e, tenant, ruc } of i < 0 ? estudios : [estudios[i]]) {
          await c.query("INSERT INTO tenants(id,nombre) VALUES ($1,'Pruebas de inventario')", [tenant]);
          await c.query(
            `INSERT INTO empresas(id,tenant_id,codigo_empresa,ruc,razon_social,regimen_tributario,domicilio_fiscal,moneda_principal,metodo_inventario)
            VALUES ($1,$2,'INV',$3,'Prueba de almacén','REGIMEN_GENERAL','Prueba','PEN','PERMANENTE')`,
            [e, tenant, ruc],
          );
        }
      } finally {
        c.release();
        await pool.end();
      }
    }
    process.env.EMPRESA_DATABASE_CONFIG = JSON.stringify(rutas);
    await initializeDatabase();
    for (const x of estudios) {
      const { e, usuarios, ruc } = x,
        u = usuarios[0];
      await conContextoEmpresa(e, u, async () => {
        await db.withTenantAndEmpresa(u, e, async (c) => {
          const ejercicio = uuid();
          await c.query("INSERT INTO ejercicios(id,empresa_id,anio,estado) VALUES($1,$2,2026,'ABIERTO')", [
            ejercicio,
            e,
          ]);
          await c.query(
            `INSERT INTO periodos(empresa_id,ejercicio_id,anio,mes,codigo_periodo,estado) VALUES($1,$2,2026,11,$3,'ABIERTO')`,
            [e, ejercicio, periodo],
          );
          await c.query(
            `INSERT INTO plan_cuentas(empresa_id,codigo,nombre,nivel,tipo_cuenta)
            SELECT $1,codigo,codigo,4,'ACTIVO' FROM unnest(ARRAY['1011','101','1212','12121','20111','40111','4212','60111','6111','69111','70111','70121']) AS codigo`,
            [e],
          );
          await c.query(
            `INSERT INTO subdiarios(empresa_id,codigo,descripcion,tipo,is_active)
            VALUES($1,'01','Compras','COMPRAS',true),($1,'02','Ventas','VENTAS',true),
              ($1,'10','Destino de gastos','DESTINO',true),($1,'11','Cierre','CIERRE',true)`,
            [e],
          );
          for (const id of usuarios) {
            await c.query(
              `INSERT INTO usuarios_estudio(id,nombre,email,password_hash,rol_global) VALUES($1,'Prueba',$2,'!','ADMINISTRADOR') ON CONFLICT(id) DO UPDATE SET rol_global='ADMINISTRADOR',is_active=true`,
              [id, id + '@example.invalid'],
            );
            await c.query("SELECT set_config('app.usuario_id',$1,true)", [id]);
            await c.query(
              `INSERT INTO usuario_empresa(empresa_id,usuario_id,rol_en_empresa,estado) VALUES($1,$2,'ADMINISTRADOR','ACTIVO')`,
              [e, id],
            );
          }
        });
        const lote = await csv.analizarArchivo(e, 'ARTICULOS', csv.obtenerPlantillaCsv('ARTICULOS').contenidoCsv);
        const confirmar = () =>
          csv.confirmarImportacion(e, lote.loteId, { duplicados: 'OMITIR', modo: 'TODO_O_NADA' }, u);
        assert.equal((await confirmar()).insertados, 2);
        assert.equal((await confirmar()).insertados, 2);
        assert.equal((await k.listarProductos(e)).length, 2);
        assert((await csv.listarHistorial(e)).some((l) => l.loteId === lote.loteId));
        await csv.deshacerLote(e, lote.loteId, u);
        assert.equal((await k.listarProductos(e)).length, 0);
        const producto = { codigoProducto: 'P1', descripcion: 'Unidad' };
        await assert.rejects(
          k.registrarProducto(e, { ...producto, cuentaExistenciasPCGE: '29999999' }),
          /cuentas/,
        );
        const a = await k.registrarProducto(e, producto);
        const b = await k.registrarProducto(e, { ...producto, establecimiento: '0001' });
        x.producto = a.id;
        const d = {
          productoId: a.id,
          periodo,
          fecha,
          cantidad: 1000,
          tipoOperacionSUNAT: '02',
          costoUnitario: 2,
          flete: 100,
        };
        await k.registrarMovimiento(e, d, u);
        const v = {
          productoId: a.id,
          periodo,
          fecha,
          cantidad: 10,
          tipoOperacionSUNAT: '01',
          tipoComprobanteSUNAT: '01',
          serieComprobante: 'F001',
          numeroComprobante: '0001',
        };
        const [s, r] = await Promise.all([k.registrarMovimiento(e, v, u), k.registrarMovimiento(e, v, u)]);
        assert.equal(s.id, r.id);
        assert.equal(s.costoTotalSalida, 21);
        await assert.rejects(k.registrarMovimiento(e, { ...v, cantidad: 12 }, u), /otros datos/);
        const dev = { ...v, tipoOperacionSUNAT: '05', tipoComprobanteSUNAT: '07', cantidad: 4 };
        await assert.rejects(k.registrarMovimiento(e, dev, u), /original/);
        await assert.rejects(k.registrarMovimiento(e, { ...dev, origen: s.folio, costoUnitario: 99 }, u), /costo/);
        assert.equal((await k.registrarMovimiento(e, { ...dev, origen: s.folio }, u)).costoTotalEntrada, 8.4);
        await assert.rejects(
          k.registrarMovimiento(e, { ...dev, origen: s.folio, numeroComprobante: '2', cantidad: 7 }, u),
          /supera/,
        );
        const traslado = {
          productoId: a.id,
          periodo,
          fecha,
          glosa: 'Traslado',
          solicitud: uuid(),
          destino: b.id,
          cantidad: 4,
        };
        const par = await transferir(e, u, traslado);
        assert.equal(par.entrada.costoTotalEntrada, par.salida.costoTotalSalida);
        assert.equal((await transferir(e, u, traslado)).entrada.id, par.entrada.id);
        const ajuste = await contar(e, u, { ...traslado, esperado: 990, contado: 989, solicitud: uuid() });
        await assert.rejects(
          contar(e, u, { ...traslado, esperado: 990, contado: 988, solicitud: uuid() }),
          /cambió/,
        );
        await reconstruir(e, u, a.id, periodo, 'Revisión de conteo', ajuste.folio);
        assert.equal((await k.obtenerKardexProducto(e, a.id, periodo)).saldoFinalValorado, 2079);
        const t = await k.registrarProducto(e, {
          codigoProducto: 'T',
          descripcion: 'Lotes',
          ficha: { control: 'LOTE', factor: 5, presentacion: 'Caja' },
        });
        await k.registrarMovimiento(
          e,
          { ...d, productoId: t.id, cantidad: 2, traza: 'L1', paquetes: true, vence: '2026-11-16', flete: 0 },
          u,
        );
        await assert.rejects(k.registrarMovimiento(e, { ...v, productoId: t.id, traza: 'L2' }, u), /insuficiente/);
        await assert.rejects(
          k.registrarMovimiento(e, { ...v, productoId: t.id, traza: 'L1', fecha: '2026-11-17' }, u),
          /vencido/,
        );
        assert.equal(Number((await indicadores(e, u, periodo)).lotes[0].stock), 10);
        const serie = { codigoProducto: 'S', descripcion: 'Serie', ficha: { control: 'SERIE' as const } };
        const ser1 = await k.registrarProducto(e, serie),
          ser2 = await k.registrarProducto(e, { ...serie, establecimiento: '0001' });
        await k.registrarMovimiento(e, { ...d, productoId: ser1.id, cantidad: 1, traza: 'S1' }, u);
        await assert.rejects(
          k.registrarMovimiento(e, { ...d, productoId: ser2.id, cantidad: 1, traza: 'S1' }, u),
          /serie ya/,
        );
        await transferir(e, u, {
          ...traslado,
          solicitud: uuid(),
          productoId: ser1.id,
          destino: ser2.id,
          cantidad: 1,
          traza: 'S1',
        });
        const tercero = '20501234567',
          anexo = uuid();
        await db.query(
          `INSERT INTO anexos(id,empresa_id,tipo_documento,numero_documento,razon_social,tipo_entidad)
          VALUES($1,$2,'6',$3,'Tercero','AMBOS')`,
          [anexo, e, tercero],
        );
        const xmlProducto = await k.registrarProducto(e, {
          codigoProducto: 'X',
          descripcion: 'XML',
          ficha: { proveedor: tercero, codigoExterno: 'X' },
        });
        for (const clase of ['compra', 'venta'] as const) {
          const compra = clase === 'compra',
            id = uuid(),
            serie = compra ? 'F100' : 'F101';
          await db.query(
            `INSERT INTO comprobantes_${clase}(id,empresa_id,periodo_id,fecha_emision,fecha_contable,tipo_comprobante,serie,numero,
            ${compra ? 'proveedor_id' : 'cliente_id'},total,base_gravada,igv,estado)
            SELECT $1,$2,id,$3,$3,'01',$4,'1',$5,11.80,10,1.80,'BORRADOR' FROM periodos WHERE empresa_id=$2 AND codigo_periodo=$6`,
            [id, e, fecha, serie, anexo, periodo],
          );
          assert.equal((await pendientes(e, periodo, 1)).length, 1);
          await assert.rejects(proponer(e, u, clase, id), /XML único/);
          const xml = `<Invoice><InvoiceLine><InvoicedQuantity unitCode="NIU">2</InvoicedQuantity><LineExtensionAmount>8</LineExtensionAmount>
            <Item><SellersItemIdentification><ID>X</ID></SellersItemIdentification></Item></InvoiceLine>
            <InvoiceLine><InvoicedQuantity unitCode="ZZ">1</InvoicedQuantity><LineExtensionAmount>2</LineExtensionAmount>
            <Item><Description>Servicio</Description></Item></InvoiceLine></Invoice>`;
          await db.query(
            `INSERT INTO comprobantes_xml(empresa_id,nombre_archivo,hash_sha256,tamano_bytes,tipo_documento,serie,numero,
            ruc_emisor,ruc_receptor,fecha_emision,moneda,total,contenido_base64) VALUES($1,'test.xml',$2,500,'01',$3,'1',$4,$5,$6,'PEN',11.80,$7)`,
            [
              e,
              uuid().replaceAll('-', '').repeat(2),
              serie,
              compra ? tercero : ruc,
              compra ? ruc : tercero,
              fecha,
              Buffer.from(xml).toString('base64'),
            ],
          );
          const prop = await proponer(e, u, clase, id);
          assert.equal(prop.detalle[0].productoId, xmlProducto.id);
          const linea = { productoId: xmlProducto.id };
          await assert.rejects(aplicar(e, u, clase, id, periodo, prop.version, [linea, {}], true), /Identifique/);
          const antes = (
            await db.query(`SELECT estado,asiento_id FROM comprobantes_${clase} WHERE empresa_id=$1 AND id=$2`, [
              e,
              id,
            ])
          ).rows[0];
          assert.deepEqual(antes, { estado: 'BORRADOR', asiento_id: null });
          assert.equal((await k.obtenerKardexProducto(e, xmlProducto.id)).producto.stockActual, compra ? 0 : 2);
          await aplicar(e, u, clase, id, periodo, prop.version, [linea, { servicio: true }], true);
          assert.equal((await pendientes(e, periodo, 1)).length, 0);
          assert.equal(
            (
              await db.query(
                `SELECT a.estado FROM comprobantes_${clase} d JOIN asientos a ON a.id=d.asiento_id AND a.empresa_id=d.empresa_id
            WHERE d.empresa_id=$1 AND d.id=$2`,
                [e, id],
              )
            ).rows[0].estado,
            'CONTABILIZADO',
          );
          assert.equal((await k.obtenerKardexProducto(e, xmlProducto.id)).producto.stockActual, compra ? 2 : 0);
        }
      });
    }
    const larga = process.argv.includes('--prolongada');
    const rondas = larga ? 37 : 1;
    const iniciales = larga ? 25 : 140;
    const ventas = 4 * (iniciales + rondas - 1);
    const costo = (20.6 + ventas * 2.1).toFixed(2);
    if (larga)
      for (const { e, usuarios, ruc } of estudios) {
        await conContextoEmpresa(e, usuarios[0], async () => {
          const articulo = await k.registrarProducto(e, {
            codigoProducto: 'VOLUMEN',
            descripcion: 'Serie ' + ruc,
          });
          await db.withEmpresaTransaction(e, async (client) => {
            await client.query(
              `INSERT INTO movimientos_kardex(empresa_id,producto_id,periodo,fecha,tipo_operacion_sunat,
            cantidad_entrada,costo_unitario_entrada,costo_total_entrada,saldo_cantidad,saldo_costo_unitario,saldo_costo_total,created_at)
            SELECT $1,$2,$3,$4,'28',1,2.10,2.10,g,2.10,2.10*g,now()+g*interval '1 millisecond' FROM generate_series(1,1000) g`,
              [e, articulo.id, periodo, fecha],
            );
            await client.query(
              `UPDATE articulos_kardex SET stock_actual=1000,costo_unitario_actual=2.10,costo_total_valorado=2100 WHERE empresa_id=$1 AND id=$2`,
              [e, articulo.id],
            );
          });
        });
      }
    const inicio = performance.now();
    const rss = process.memoryUsage().rss;
    let pico = rss;
    const monitor = setInterval(() => {
      pico = Math.max(pico, process.memoryUsage().rss);
    }, 25);
    monitor.unref();
    for (let ronda = 0; ronda < rondas; ronda++) {
      if (ronda)
        await new Promise((ok) => setTimeout(ok, Math.max(0, inicio + 17000 * ronda - performance.now())));
      const resultados = await Promise.allSettled(
        estudios.flatMap(({ e, usuarios, producto, ruc }, i) =>
          usuarios.map((u, j) =>
            conContextoEmpresa(e, u, async () => {
              const otro = estudios[(i + 1) % 4].producto;
              if (!ronda) await assert.rejects(k.obtenerKardexProducto(e, otro, periodo), /no encontrado/);
              for (let n = ronda ? iniciales + ronda - 1 : 0; n < iniciales + ronda; n++) {
                const venta = {
                  productoId: producto,
                  periodo,
                  fecha,
                  cantidad: 1,
                  tipoOperacionSUNAT: '01',
                  tipoComprobanteSUNAT: '03',
                  serieComprobante: 'B00' + j,
                  numeroComprobante: String(n + 1),
                  ingreso: 3,
                };
                await medir('venta', () => k.registrarMovimiento(e, venta, u));
                await medir('tarjeta', () => k.obtenerKardexProducto(e, producto, periodo));
                if (n % 8 === 0) await medir('reporte', () => indicadores(e, u, periodo));
              }
            }),
          ),
        ),
      );
      for (const r of resultados) if (r.status === 'rejected') throw r.reason;

      if (ronda % 3 === 0) {
        const descargas = await Promise.all(
          estudios.flatMap(({ e, ruc, usuarios }) =>
            usuarios.map((u, j) =>
              conContextoEmpresa(e, u, () =>
                medir('excel', () =>
                  medir(j % 2 ? 'excel13' : 'excel12', () =>
                    generarLibroInventariosActivos(
                      { id: e, ruc, razonSocial: 'Prueba' },
                      j % 2 ? '13.1' : '12.1',
                      periodo,
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        const ola = tiempos.excel.slice(-16);
        console.log(
          'Excel ronda',
          ronda,
          'max ms',
          Math.round(Math.max(...ola)),
          'bytes',
          descargas.reduce((sum, a) => sum + a.contenido.length, 0),
        );
        for (const [i, archivo] of descargas.entries()) {
          const ruc = estudios[Math.floor(i / 4)].ruc;
          assert(archivo.nombre.includes(ruc));
          const wb = new ExcelJS.Workbook();
          await wb.xlsx.load(archivo.contenido as any);
          assert.equal(wb.worksheets.length, larga ? 7 : 6);
          assert(
            wb.worksheets.some((hoja) => hoja.rowCount === 10 + 4 * (iniciales + ronda)),
            'Faltan movimientos o totales.',
          );
          if (larga) {
            const extra = wb.worksheets.find((h) => h.rowCount === 1006)!;
            assert(String(extra.getCell('A3').value).includes('Serie ' + ruc));
            assert.equal(extra.getCell('F1006').result, 1000);
            assert.equal(extra.getCell(i % 2 ? 'N1006' : 'H1006').value, i % 2 ? 2100 : 1000);
          }
        }
      }
    }
    const duracion = performance.now() - inicio;
    clearInterval(monitor);
    console.log('RSS Node inicial y pico MiB', Math.round(rss / 1048576), Math.round(pico / 1048576));
    for (const { e, usuarios, producto } of estudios)
      await conContextoEmpresa(e, usuarios[0], async () => {
        const t = await k.obtenerKardexProducto(e, producto, periodo, 2);
        assert.equal(t.producto.stockActual, 990 - ventas);
        assert.equal(t.saldoFinalValorado, Number(((990 - ventas) * 2.1).toFixed(2)));
        assert.equal(t.totalFilas, ventas + 4);
        assert.equal(t.movimientos.length, 100);
        const propuesta = await indicadores(e, usuarios[0], periodo);
        assert.equal(propuesta.total, costo);
        await assert.rejects(k.generarAsientoCostoVentas(e, periodo, usuarios[0], '[]'), /ventas cambiaron/);
        await detalleMayor(e, periodo, '20111', 1);
        const cierre = await k.generarAsientoCostoVentas(e, periodo, usuarios[0], propuesta.propuesta);
        assert.equal(cierre.costoVentasTotal, Number(costo));
        assert((await detalleMayor(e, periodo, '20111', 1)).some((r) => r.asiento === cierre.numeroAsiento));
      });
    console.log('4 estudios × 4 usuarios, segundos:', (duracion / 1000).toFixed(2));
    for (const [tipo, ms] of Object.entries(tiempos)) {
      ms.sort((a, b) => a - b);
      console.log(
        tipo,
        ms.length,
        'p95 ms',
        ms[Math.ceil(ms.length * 0.95) - 1].toFixed(1),
        'max',
        ms.at(-1)!.toFixed(1),
      );
    }
    if (larga)
      assert(tiempos.excel[Math.ceil(tiempos.excel.length * 0.95) - 1] <= 2500, 'P95 de Excel superior a 2,5 s');
  } finally {
    await closeDatabase();
    try {
      for (const nombre of bases) {
        assert(/^test_inv_[0-9a-f]{32}$/.test(nombre));
        await admin.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`);
        await admin.query(`DROP ROLE ${nombre}`);
      }
    } finally {
      await admin.end();
    }
  }
}
probar().catch((err) => {
  console.error(err.message, err.stack?.split('\n').slice(1, 6));
  process.exitCode = 1;
});
