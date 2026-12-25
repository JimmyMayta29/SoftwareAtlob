import { XMLParser, XMLValidator } from 'fast-xml-parser';
import Decimal from 'decimal.js';
import type { PoolClient } from 'pg';
import { db } from '../config/database';
import { xmlImportService } from './xmlImportService';
import { bloquearPeriodoInventario } from './periodoInventario';
import { bloquearCosteoKardex, kardexService } from './kardexService';
import { Money } from '../utils/decimal';

type Clase = 'compra' | 'venta';
const tabla = (tipo: Clase) => (tipo === 'compra' ? 'comprobantes_compra' : 'comprobantes_venta');
const tercero = (tipo: Clase) => (tipo === 'compra' ? 'proveedor_id' : 'cliente_id');
const operacion = (tipo: Clase) => (tipo === 'compra' ? '02' : '01');
const valor = (x: any) => String(x?.['#text'] ?? x ?? '').trim();
const consulta = (tipo: Clase) => `SELECT d.id,'${tipo}' clase,d.estado,d.fecha_contable::text fecha,
  trim(d.tipo_comprobante) tipo,d.serie,d.numero,d.moneda,d.tipo_cambio,d.total,d.revision_inventario,
  d.base_gravada+d.exonerado+d.base_no_gravada base,a.numero_documento tercero,e.ruc,
  a.razon_social nombre,p.codigo_periodo periodo
  FROM ${tabla(tipo)} d JOIN empresas e ON e.id=d.empresa_id
  JOIN periodos p ON p.empresa_id=d.empresa_id AND p.id=d.periodo_id
  JOIN anexos a ON a.empresa_id=d.empresa_id AND a.id=d.${tercero(tipo)}
  WHERE d.empresa_id=$1 AND d.estado IN ('REGISTRADO','BORRADOR') AND d.tipo_comprobante IN ('01','03')`;

export async function pendientes(e: string, mes: string, pagina: number) {
  const parte = (tipo: Clase) => consulta(tipo) + ` AND p.codigo_periodo=$2 AND d.revision_inventario IS NULL`;
  return (
    await db.query(`${parte('compra')} UNION ALL ${parte('venta')} ORDER BY fecha,clase,id LIMIT 51 OFFSET $3`, [
      e,
      mes,
      (pagina - 1) * 50,
    ])
  ).rows;
}

async function leer(c: PoolClient, e: string, tipo: Clase, id: string, bloquear = false) {
  const d = (await c.query(consulta(tipo) + ' AND d.id=$2' + (bloquear ? ' FOR UPDATE OF d' : ''), [e, id])).rows[0];
  if (!d || d.revision_inventario) throw new Error('El comprobante ya fue revisado o dejó de estar disponible.');
  const compra = tipo === 'compra';
  const { rows } = await c.query(
    `SELECT contenido_base64,hash_sha256 FROM comprobantes_xml
    WHERE empresa_id=$1 AND ruc_emisor=$2 AND ruc_receptor=$3 AND tipo_documento=$4
      AND serie=$5 AND ltrim(numero,'0')=ltrim($6,'0') AND moneda=$7 AND total=$8 LIMIT 2`,
    [e, compra ? d.tercero : d.ruc, compra ? d.ruc : d.tercero, d.tipo, d.serie, d.numero, d.moneda, d.total],
  );
  if (rows.length !== 1 || !rows[0].contenido_base64)
    throw new Error('Falta un XML único que coincida con el documento, moneda, total y partes. Pendiente de revisión.');
  const texto = Buffer.from(rows[0].contenido_base64, 'base64').toString('utf8');
  xmlImportService.validarSeguridadXml(texto);
  if (XMLValidator.validate(texto) !== true) throw new Error('XML inválido.');
  const xml = new XMLParser({
    removeNSPrefix: true,
    parseTagValue: false,
    ignoreAttributes: false,
    processEntities: false,
  }).parse(texto).Invoice;
  const lineas = Array.isArray(xml?.InvoiceLine) ? xml.InvoiceLine : [xml?.InvoiceLine];
  if (!lineas[0] || lineas.length > 500) throw new Error('Revise el detalle del XML. Se admiten hasta 500 líneas.');
  if (!['PEN', 'USD'].includes(d.moneda) || (d.moneda === 'USD' && !(Number(d.tipo_cambio) > 0)))
    throw new Error('Falta el tipo de cambio.');
  const tc = d.moneda === 'PEN' ? 1 : d.tipo_cambio;
  const catalogo = (
    await c.query('SELECT id,codigo_producto,ficha,unidad_medida_sunat FROM articulos_kardex WHERE empresa_id=$1', [e])
  ).rows;
  let base = new Decimal(0);
  const detalle = lineas.map((l: any, i: number) => {
    const codigo = valor(l.Item?.SellersItemIdentification?.ID);
    const cantidad = Number(valor(l.InvoicedQuantity)),
      unidad = valor(l.InvoicedQuantity?.['@_unitCode']);
    const neto = valor(l.LineExtensionAmount);
    if (!neto || !Number.isFinite(Number(neto)) || Number(neto) < 0) throw new Error('Importe de línea incompleto.');
    base = base.plus(neto);
    const candidatos = catalogo.filter(
      (p) =>
        codigo &&
        (compra
          ? p.ficha.proveedor === d.tercero && p.ficha.codigoExterno === codigo
          : p.codigo_producto === codigo || p.ficha.barras === codigo),
    );
    return {
      linea: i + 1,
      descripcion: valor(l.Item?.Description),
      codigo,
      cantidad,
      unidad,
      importe: Money.round(new Decimal(neto).times(tc)).toNumber(),
      productoId: candidatos.length === 1 ? candidatos[0].id : '',
    };
  });
  if (!Money.round(base).eq(d.base))
    throw new Error('Las líneas no coinciden con la base del comprobante. Revise descuentos y gastos.');
  return { documento: d, detalle, version: rows[0].hash_sha256 };
}

export function proponer(e: string, u: string, tipo: Clase, id: string) {
  return db.withTenantAndEmpresa(u, e, (c) => leer(c, e, tipo, id));
}

export function aplicar(
  e: string,
  u: string,
  tipo: Clase,
  id: string,
  mes: string,
  version: string,
  seleccion: { productoId?: string; servicio?: boolean; traza?: string; vence?: string }[],
  confirmarBorrador = false,
) {
  return db.withTenantAndEmpresa(
    u,
    e,
    async (c) => {
      const { documento: d, detalle, version: actual } = await leer(c, e, tipo, id, true);
      if (d.periodo !== mes || actual !== version || detalle.length !== seleccion.length)
        throw new Error('Vuelva a revisar el comprobante.');
      await bloquearPeriodoInventario(c, e, mes);
      await bloquearCosteoKardex(c, e, mes);
      const documento = JSON.stringify([
        operacion(tipo),
        d.tipo,
        d.serie.toUpperCase(),
        d.numero.replace(/^0+(?=\d)/, ''),
        tipo === 'compra' ? d.tercero : '',
      ]);
      if (
        (
          await c.query(
            `SELECT 1 FROM movimientos_kardex WHERE empresa_id=$1 AND NOT (datos ? 'anulado')
      AND (datos->>'documento'=$2 OR (tipo_operacion_sunat=$3 AND tipo_comprobante_sunat=$4 AND upper(serie_comprobante)=upper($5)
      AND ltrim(numero_comprobante,'0')=ltrim($6,'0') AND (datos->>'tercero' IS NULL OR datos->>'tercero'=$7))) LIMIT 1`,
            [e, documento, operacion(tipo), d.tipo, d.serie, d.numero, d.tercero],
          )
        ).rowCount
      )
        throw new Error('El comprobante ya tiene movimientos. Revise el Kardex antes de importar.');
      if (d.estado === 'BORRADOR') {
        if (!confirmarBorrador) throw new Error('Confirme la contabilización del borrador.');
        if (tipo === 'compra') await (await import('./compraService')).compraService.registrar(e, id, u, c);
        else await (await import('./ventaService')).ventaService.registrar(e, id, u, c);
      }
      const folios: string[] = [];
      for (const l of detalle) {
        const s = seleccion[l.linea - 1];
        if (s.servicio && !s.productoId) continue;
        if (!s.productoId || s.servicio || !(l.cantidad > 0) || !l.unidad)
          throw new Error('Identifique la mercadería o marque servicio en cada línea.');
        const p = (
          await c.query('SELECT * FROM articulos_kardex WHERE empresa_id=$1 AND id=$2 FOR UPDATE', [e, s.productoId])
        ).rows[0];
        if (!p || (l.unidad !== p.unidad_medida_sunat && (l.unidad !== p.ficha.presentacion || !p.ficha.factor)))
          throw new Error('La unidad del documento no coincide con la ficha ni con su presentación.');
        const cantidad = new Decimal(l.cantidad)
          .times(l.unidad === p.unidad_medida_sunat ? 1 : p.ficha.factor)
          .toNumber();
        const mov = await kardexService.registrarMovimiento(
          e,
          {
            productoId: p.id,
            periodo: mes,
            fecha: d.fecha,
            tipoOperacionSUNAT: operacion(tipo),
            tercero: d.tercero,
            tipoComprobanteSUNAT: d.tipo,
            serieComprobante: d.serie,
            numeroComprobante: d.numero,
            linea: l.linea,
            cantidad,
            ingreso: tipo === 'venta' ? l.importe : undefined,
            traza: s.traza,
            vence: s.vence,
            glosa: l.descripcion,
          },
          u,
          c,
          tipo === 'compra' ? l.importe : undefined,
        );
        folios.push(mov.folio!);
      }
      await c.query(`UPDATE ${tabla(tipo)} SET revision_inventario=$3 WHERE empresa_id=$1 AND id=$2`, [
        e,
        id,
        {
          usuario: u,
          fecha: new Date().toISOString(),
          version,
          folios,
          servicios: detalle
            .filter((l: { linea: number }) => seleccion[l.linea - 1].servicio)
            .map((l: { linea: number }) => l.linea),
        },
      ]);
      return {
        mensaje: `${folios.length} líneas de inventario registradas.${detalle.length > folios.length ? ' Servicios excluidos.' : ''}`,
      };
    },
    { reutilizarConsultas: true },
  );
}
