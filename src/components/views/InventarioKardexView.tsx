import { tablaSunat } from '../../../shared/catalogoSunat';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import {
  CamposFicha,
  leerFicha,
  OrigenDevolucion,
  OperacionesInventario,
  DocumentosInventario,
  ReportesInventario,
  useResumen,
} from './OperacionesInventario';
import React, { useMemo, useState } from 'react';
import { EmpresaCliente } from '../../types';
import type { MovimientoKardexModel, ProductoKardexModel } from '../../api/activosKardexApi';
import {
  useKardexProductos,
  useKardexTarjeta,
  useRegistrarProductoKardex,
  useRegistrarMovimientoKardex,
  useGenerarAsientoCostoVentas,
} from '../../hooks/useActivosKardex';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { PestanasTexto } from '../ui/PestanasTexto';
import {
  LibroInventariosBoton,
  botonInventario,
  botonPrincipalInventario,
  campoInventario,
  importeInventario,
} from './LibroInventariosBoton';

const operaciones = {
  '02': 'Compra',
  '01': 'Venta',
  '16': 'Saldo inicial',
  '05': 'Devolución recibida',
  '06': 'Devolución entregada',
  '10': 'Salida a producción',
  '28': 'Ajuste de inventario',
};
type Operacion = keyof typeof operaciones;

export function InventarioKardexView({ empresa, periodo }: { empresa: EmpresaCliente; periodo: string }) {
  const { rolEnEmpresa, isPeriodoCerrado } = useEmpresaPeriodo();
  const { success } = useToast();
  const productos = useKardexProductos(empresa.id);
  const alta = useRegistrarProductoKardex(empresa.id);
  const movimiento = useRegistrarMovimientoKardex(empresa.id);
  const costoVentas = useGenerarAsientoCostoVentas(empresa.id);
  const [vista, setVista] = useState<'productos' | 'kardex' | 'documentos' | 'reportes'>('productos');
  const [productoId, setProductoId] = useState('');
  const [buscar, setBuscar] = useState('');
  const [stock, setStock] = useState('todos');
  const [modal, setModal] = useState<'producto' | 'movimiento' | 'costo' | null>(null);
  const [operacion, setOperacion] = useState<Operacion>('02');
  const [sentido, setSentido] = useState<'ENTRADA' | 'SALIDA'>('ENTRADA');
  const [error, setError] = useState('');
  const puedeEditar = rolEnEmpresa !== 'AUDITOR';
  const mesValido = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo);
  const puedeMover = puedeEditar && mesValido && !isPeriodoCerrado;
  const [pagina, setPagina] = useState(1);
  const [solicitud, setSolicitud] = useState(() => crypto.randomUUID());
  const [anular, setAnular] = useState<string>();
  const responsable = ['ADMINISTRADOR', 'CONTADOR'].includes(rolEnEmpresa);
  const panel = { empresa: empresa.id, periodo, productos: productos.data || [], editar: puedeMover, responsable };
  const resumen = useResumen(empresa.id, periodo, modal === 'costo');
  React.useEffect(() => {
    setPagina(1);
    setAnular(undefined);
    setModal(null);
  }, [empresa.id, periodo, productoId]);
  const consulta = useKardexTarjeta(empresa.id, vista === 'kardex' && mesValido ? productoId : '', periodo, pagina);
  const producto = productos.data?.find((p) => p.id === productoId);
  const [anio, mes] = periodo.split('-').map(Number);
  const finMes = mesValido ? `${periodo}-${new Date(Date.UTC(anio, mes, 0)).getUTCDate()}` : '';
  const transacciones = useMemo(
    () => consulta.data?.movimientos.filter((m) => m.periodo === periodo) || [],
    [consulta.data, periodo],
  );
  const seleccionados = (productos.data || []).filter(
    (p) =>
      `${p.codigoProducto} ${p.descripcion} ${p.ficha?.familia || ''} ${p.ficha?.barras || ''} ${p.establecimiento}`
        .toLowerCase()
        .includes(buscar.trim().toLowerCase()) &&
      (stock === 'todos' || (stock === 'con' ? p.stockActual > 0 : p.stockActual <= 0)),
  );
  const entrada = ['02', '16', '05'].includes(operacion) || (operacion === '28' && sentido === 'ENTRADA');
  const documentoObligatorio = ['01', '02', '05', '06'].includes(operacion);
  const ocupado = alta.isPending || movimiento.isPending || costoVentas.isPending;
  const abrir = (nuevo: typeof modal) => {
    setError('');
    setSolicitud(crypto.randomUUID());
    setOperacion('02');
    setSentido('ENTRADA');
    setModal(nuevo);
  };
  const tarjeta = (p: ProductoKardexModel) => {
    setProductoId(p.id);
    setVista('kardex');
  };
  const guardar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const f = new FormData(e.currentTarget);
    const campo = (nombre: string) => String(f.get(nombre) || '').trim();
    try {
      if (modal === 'producto') {
        const registrado = await alta.mutateAsync({
          ficha: leerFicha(f),
          codigoProducto: campo('codigo'),
          descripcion: campo('descripcion'),
          unidadMedidaSUNAT: campo('unidad'),
          tipoExistenciaSUNAT: campo('existencia'),
          establecimiento: campo('establecimiento'),
          cuentaExistenciasPCGE: campo('cuenta'),
          cuentaCostoVentasPCGE: campo('costoVenta'),
        });
        tarjeta(registrado);
      } else if (producto) {
        await movimiento.mutateAsync({
          productoId: producto.id,
          periodo,
          fecha: campo('fecha'),
          tipoOperacionSUNAT: operacion,
          sentidoAjuste: operacion === '28' ? sentido : undefined,
          cantidad: Number(campo('cantidad')),
          costoUnitario: entrada && operacion !== '05' ? Number(campo('costo')) : undefined,
          origen: campo('origen') || undefined,
          tercero: campo('tercero') || undefined,
          solicitud,
          traza: campo('traza') || undefined,
          vence: campo('vence') || undefined,
          paquetes: f.has('paquetes'),
          flete: campo('flete') ? Number(campo('flete')) : undefined,
          ingreso: campo('ingreso') ? Number(campo('ingreso')) : undefined,
          linea: Number(campo('linea') || 1),
          tipoComprobanteSUNAT: campo('documento') || undefined,
          serieComprobante: campo('serie') || undefined,
          numeroComprobante: campo('numero') || undefined,
          glosa: campo('glosa') || undefined,
        });
      }
      setModal(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const dinero = (v: number) => importeInventario(v);
  const unidades = (v: number) => importeInventario(v, 4);
  return (
    <div className="bg-white">
      <BarraHerramientasLocal
        titulo="Inventarios y Kardex"
        subtitulo={periodo}
        onRefrescar={() => {
          void productos.refetch();
          if (vista === 'kardex' && productoId) void consulta.refetch();
        }}
        acciones={[
          ...(puedeEditar
            ? [
                {
                  id: 'nuevo',
                  label: 'Registrar producto',
                  primario: vista === 'productos',
                  onClick: () => abrir('producto'),
                },
              ]
            : []),
          ...(puedeMover && producto && vista === 'kardex'
            ? [
                {
                  id: 'movimiento',
                  label: 'Registrar movimiento',
                  primario: true,
                  disabled: producto.metodoValuacion !== 'PROMEDIO_PONDERADO',
                  onClick: () => abrir('movimiento'),
                },
              ]
            : []),
        ]}
        accionesSecundarias={
          puedeMover && responsable
            ? [{ id: 'asiento', label: 'Revisar costo de ventas', onClick: () => abrir('costo') }]
            : []
        }
        derecha={
          <div className="flex flex-wrap gap-2">
            <LibroInventariosBoton
              empresaId={empresa.id}
              ruc={empresa.ruc}
              formato="12.1"
              periodo={periodo}
              disabled={!mesValido}
            />
            <LibroInventariosBoton
              empresaId={empresa.id}
              ruc={empresa.ruc}
              formato="13.1"
              periodo={periodo}
              disabled={!mesValido}
            />
          </div>
        }
      />
      <div className="guia-ruta">
        {productos.isError?<span role="alert">No se pudo leer el catálogo. Vuelve a consultar antes de registrar productos.</span>:
         productos.isLoading?'Consultando productos…':!productos.data?.length?
         '1. Registra un producto con su unidad y establecimiento. Después indica la cantidad inicial si ya tienes existencias.':
         vista==='kardex'&&producto?<><span>2. Registra el saldo de apertura una sola vez o ingresa el movimiento documentado. Comprueba las cantidades y el costo en la tarjeta.</span>
           {puedeMover&&producto.metodoValuacion==='PROMEDIO_PONDERADO'&&consulta.isSuccess&&consulta.data?.inicial===0&&!consulta.data.movimientos.length&&pagina===1&&
             <button onClick={()=>{abrir('movimiento');setOperacion('16');}}>Registrar saldo inicial</button>}
           <button onClick={()=>setVista('documentos')}>Revisar compras y ventas</button></>:
         'Abre el Kardex del producto para registrar movimientos. Revisa documentos y costo de ventas antes de emitir el libro.'}
        {responsable&&puedeMover&&!!productos.data?.length&&<button onClick={()=>abrir('costo')}>Revisar costo de ventas</button>}
      </div>
      <PestanasTexto
        activa={vista}
        onChange={setVista}
        items={[
          { id: 'productos', label: 'Productos' },
          { id: 'kardex', label: 'Kardex' },
          { id: 'documentos', label: 'Compras y ventas', disabled: !mesValido },
          { id: 'reportes', label: 'Control y reportes', disabled: !mesValido },
        ]}
      />
      <div className="px-3 py-3 space-y-3">
        {vista === 'documentos' ? (
          <DocumentosInventario key={empresa.id + periodo} {...panel} />
        ) : vista === 'reportes' ? (
          <ReportesInventario {...panel} />
        ) : vista === 'productos' ? (
          <>
            <div className="flex flex-wrap items-end gap-3 text-[12px]">
              <label className="flex-1 min-w-44">
                Buscar producto
                <input
                  value={buscar}
                  onChange={(e) => setBuscar(e.target.value)}
                  placeholder="Código, barras, familia, establecimiento o descripción"
                  className={campoInventario}
                />
              </label>
              <label>
                Existencias
                <SelectorEmergente className={campoInventario} value={stock} onChange={(e) => setStock(e.target.value)}>
                  <option value="todos">Todos</option>
                  <option value="con">Con stock</option>
                  <option value="sin">Sin stock</option>
                </SelectorEmergente>
              </label>
            </div>
            <TablaDensa
              datos={seleccionados}
              rowKey={(p) => p.id}
              cargando={productos.isLoading}
              mensajeError={productos.error?.message}
              mensajeVacio={
                buscar || stock !== 'todos'
                  ? 'No hay productos para los filtros seleccionados.'
                  : 'Aún no hay productos registrados.'
              }
              columnas={[
                { key: 'codigoProducto', header: 'Código' },
                { key: 'descripcion', header: 'Producto' },
                { key: 'establecimiento', header: 'Estab.', render: (p) => p.establecimiento || '—' },
                { key: 'unidadMedidaSUNAT', header: 'Unidad' },
                { key: 'stockActual', header: 'Stock actual', numeric: true, render: (p) => unidades(p.stockActual) },
                {
                  key: 'costoUnitarioActual',
                  header: 'Costo unit. S/',
                  numeric: true,
                  render: (p) => unidades(p.costoUnitarioActual),
                },
                {
                  key: 'costoTotalValorado',
                  header: 'Valor S/',
                  numeric: true,
                  render: (p) => dinero(p.costoTotalValorado),
                },
                {
                  key: 'accion',
                  header: 'Acciones',
                  render: (p) => (
                    <button type="button" className={botonInventario} onClick={() => tarjeta(p)}>
                      Ver Kardex y movimientos
                    </button>
                  ),
                },
              ]}
            />
          </>
        ) : (
          <>
            <label className="block max-w-lg text-[12px]">
              Producto
              <SelectorEmergente className={campoInventario} value={productoId} onChange={(e) => setProductoId(e.target.value)}>
                <option value="">Seleccione producto</option>
                {(productos.data || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.establecimiento} · {p.codigoProducto} · {p.descripcion}
                  </option>
                ))}
              </SelectorEmergente>
            </label>
            {producto && (
              <OperacionesInventario
                key={producto.id + periodo}
                {...panel}
                p={producto}
                anular={anular}
                limpiar={() => setAnular(undefined)}
              />
            )}
            {producto?.metodoValuacion === 'PEPS' && (
              <AvisoBanner variante="aviso">
                Producto con historial PEPS. Su tarjeta está disponible para consulta.
              </AvisoBanner>
            )}
            {!mesValido && <AvisoBanner variante="info">Seleccione un mes entre enero y diciembre.</AvisoBanner>}
            {mesValido && consulta.data && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12px]">
                <span>
                  Saldo inicial <strong>{unidades(consulta.data.inicial || 0)}</strong>
                </span>
                <span>
                  Saldo al cierre <strong>{unidades(consulta.data.final || 0)}</strong>
                </span>
                <span>
                  Valor al cierre <strong>S/ {dinero(consulta.data.saldoFinalValorado || 0)}</strong>
                </span>
              </div>
            )}
            {consulta.data && (consulta.data.totalFilas > 100 || pagina > 1) && (
              <div className="flex gap-2 items-center text-[12px]">
                <button className={botonInventario} disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>
                  Anterior
                </button>
                Página {pagina} · {consulta.data.totalFilas} movimientos
                <button
                  className={botonInventario}
                  disabled={pagina * 100 >= consulta.data.totalFilas}
                  onClick={() => setPagina(pagina + 1)}
                >
                  Siguiente
                </button>
              </div>
            )}
            <TablaDensa<MovimientoKardexModel>
              datos={transacciones}
              rowKey={(m) => m.id}
              cargando={consulta.isLoading}
              mensajeError={consulta.error?.message || productos.error?.message}
              mensajeVacio={
                productoId ? 'Sin movimientos en el período.' : 'Seleccione un producto para consultar su Kardex.'
              }
              columnas={[
                { key: 'fecha', header: 'Fecha' },
                {
                  key: 'tipoOperacionSUNAT',
                  header: 'Operación',
                  render: (m) =>
                    operaciones[m.tipoOperacionSUNAT as Operacion] ||
                    (m.tipoOperacionSUNAT === '11'
                      ? 'Traslado de salida'
                      : m.tipoOperacionSUNAT === '21'
                        ? 'Traslado de entrada'
                        : m.tipoOperacionSUNAT),
                },
                {
                  key: 'documento',
                  header: 'Documento',
                  render: (m) =>
                    [m.tipoComprobanteSUNAT, m.serieComprobante, m.numeroComprobante].filter(Boolean).join(' · ') ||
                    '—',
                },
                { key: 'traza', header: 'Lote / serie', render: (m) => m.datos?.traza || '—' },
                { key: 'glosa', header: 'Sustento' },
                {
                  key: 'cantidadEntrada',
                  header: 'Entrada',
                  numeric: true,
                  render: (m) => unidades(m.cantidadEntrada),
                },
                {
                  key: 'costoTotalEntrada',
                  header: 'Entrada S/',
                  numeric: true,
                  render: (m) => dinero(m.costoTotalEntrada),
                },
                { key: 'cantidadSalida', header: 'Salida', numeric: true, render: (m) => unidades(m.cantidadSalida) },
                {
                  key: 'costoTotalSalida',
                  header: 'Salida S/',
                  numeric: true,
                  render: (m) => dinero(m.costoTotalSalida),
                },
                { key: 'saldoCantidad', header: 'Saldo', numeric: true, render: (m) => unidades(m.saldoCantidad) },
                { key: 'saldoCostoTotal', header: 'Saldo S/', numeric: true, render: (m) => dinero(m.saldoCostoTotal) },
                {
                  key: 'accion',
                  header: '',
                  render: (m) =>
                    puedeMover &&
                    responsable &&
                    m === transacciones.at(-1) &&
                    pagina * 100 >= (consulta.data?.totalFilas || 0) &&
                    !['11', '21'].includes(m.tipoOperacionSUNAT) ? (
                      <button className={botonInventario} onClick={() => setAnular(m.folio)}>
                        Anular
                      </button>
                    ) : null,
                },
              ]}
            />
          </>
        )}
      </div>
      <VentanaModal
        isOpen={modal !== null}
        onClose={() => !ocupado && setModal(null)}
        ancho="lg"
        titulo={
          modal === 'producto'
            ? 'Registrar producto'
            : modal === 'costo'
              ? 'Contabilizar costo de ventas'
              : 'Registrar movimiento'
        }
      >
        <form
          key={modal}
          onSubmit={
            modal === 'costo'
              ? async (e) => {
                  e.preventDefault();
                  setError('');
                  try {
                    const r = await costoVentas.mutateAsync({ periodo, propuesta: resumen.data!.propuesta });
                    success(r.mensaje);
                    setModal(null);
                  } catch (err) {
                    setError((err as Error).message);
                    void resumen.refetch();
                  }
                }
              : guardar
          }
          className="text-[12px] space-y-3"
        >
          {modal === 'producto' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Código
                <input required name="codigo" maxLength={50} className={campoInventario} />
              </label>
              <label>
                Descripción
                <input required name="descripcion" maxLength={255} className={campoInventario} />
              </label>
              <label>
                Tipo de existencia
                <SelectorEmergente name="existencia" defaultValue="01" className={campoInventario}>
                  {tablaSunat(5).map(t => <option key={t.codigo} value={t.codigo}>{t.codigo} · {t.descripcion}</option>)}
                </SelectorEmergente>
              </label>
              <label>
                Unidad
                <SelectorEmergente name="unidad" defaultValue="NIU" className={campoInventario}>
                  {tablaSunat(6).map(t => <option key={t.codigo} value={t.codigo}>{t.codigo} · {t.descripcion}</option>)}
                </SelectorEmergente>
              </label>
              <label>
                Código de establecimiento
                <input
                  required
                  name="establecimiento"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  placeholder="0000 para domicilio fiscal"
                  className={campoInventario}
                />
              </label>
              <div>
                Método<p className="mt-2 font-medium">Promedio ponderado móvil</p>
              </div>
              <label>
                Cuenta de existencias
                <input
                  required
                  name="cuenta"
                  inputMode="numeric"
                  pattern="2[0-9]+"
                  defaultValue="20111"
                  className={campoInventario}
                />
              </label>
              <label>
                Cuenta de costo de ventas
                <input
                  required
                  name="costoVenta"
                  inputMode="numeric"
                  pattern="69[0-9]*"
                  defaultValue="69111"
                  className={campoInventario}
                />
              </label>
              <CamposFicha />
            </div>
          )}
          {modal === 'movimiento' && producto && (
            <>
              <p className="font-semibold">
                {producto.codigoProducto} · {producto.descripcion} · Stock {unidades(producto.stockActual)}
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <label>
                  Operación
                  <SelectorEmergente
                    className={campoInventario}
                    value={operacion}
                    onChange={(e) => setOperacion(e.target.value as Operacion)}
                  >
                    {Object.entries(operaciones).map(([v, t]) => (
                      <option key={v} value={v}>
                        {v} · {tablaSunat(12).find(o=>o.codigo===v)?.descripcion ?? t}
                      </option>
                    ))}
                  </SelectorEmergente>
                </label>
                <label>
                  Fecha
                  <input
                    required
                    type="date"
                    name="fecha"
                    min={`${periodo}-01`}
                    max={finMes}
                    className={campoInventario}
                  />
                </label>
                <label>
                  Cantidad ({producto.unidadMedidaSUNAT})
                  <input
                    required
                    type="number"
                    name="cantidad"
                    min=".0001"
                    step=".0001"
                    max={entrada ? undefined : producto.stockActual}
                    className={campoInventario}
                  />
                </label>
                {operacion === '28' && (
                  <label>
                    Sentido
                    <SelectorEmergente
                      value={sentido}
                      onChange={(e) => setSentido(e.target.value as typeof sentido)}
                      className={campoInventario}
                    >
                      <option value="ENTRADA">Entrada</option>
                      <option value="SALIDA">Salida</option>
                    </SelectorEmergente>
                  </label>
                )}
                {['05', '06'].includes(operacion) && (
                  <OrigenDevolucion key={operacion} empresa={empresa.id} id={producto.id} tipo={operacion} />
                )}
                {['02', '06'].includes(operacion) && (
                  <label>
                    RUC proveedor
                    <input name="tercero" required pattern="[0-9]{11}" className={campoInventario} />
                  </label>
                )}
                {documentoObligatorio && (
                  <label>
                    Línea del documento
                    <input className={campoInventario} name="linea" type="number" min="1" defaultValue="1" />
                  </label>
                )}
                {operacion === '02' && (
                  <label>
                    Flete total S/
                    <input className={campoInventario} type="number" min="0" step=".01" name="flete" />
                  </label>
                )}
                {operacion === '01' && (
                  <label>
                    Venta neta total S/
                    <input className={campoInventario} type="number" min="0" step=".01" name="ingreso" />
                  </label>
                )}
                {producto.ficha?.presentacion && ['01', '02'].includes(operacion) && (
                  <label>
                    <input name="paquetes" type="checkbox" /> Cantidad y costo por {producto.ficha.presentacion} de{' '}
                    {producto.ficha.factor} unidades
                  </label>
                )}
                {producto.ficha?.control && producto.ficha.control !== 'LIBRE' && (
                  <label>
                    Lote o serie
                    <input className={campoInventario} name="traza" required />
                  </label>
                )}
                {entrada && operacion !== '05' && producto.ficha?.control === 'LOTE' && (
                  <label>
                    Vencimiento
                    <input className={campoInventario} name="vence" type="date" />
                  </label>
                )}
                {entrada && operacion !== '05' && (
                  <label>
                    Costo unitario S/
                    <input required type="number" name="costo" min="0" step=".0001" className={campoInventario} />
                  </label>
                )}
                <label>
                  Tipo de documento
                  <SelectorEmergente required={documentoObligatorio} name="documento" className={campoInventario}>
                    <option value="">Seleccione documento</option>
                    {tablaSunat(10).filter(t => !documentoObligatorio || t.codigo !== '00').map(t =>
                      <option key={t.codigo} value={t.codigo}>{t.codigo} · {t.descripcion}</option>)}
                  </SelectorEmergente>
                </label>
                <label>
                  Serie
                  <input required={documentoObligatorio} name="serie" maxLength={10} className={campoInventario} />
                </label>
                <label>
                  Número
                  <input required={documentoObligatorio} name="numero" maxLength={20} className={campoInventario} />
                </label>
                <label className="sm:col-span-3">
                  Sustento
                  <input required={!documentoObligatorio} name="glosa" maxLength={255} className={campoInventario} />
                </label>
              </div>
            </>
          )}
          {modal === 'costo' && (
            <>
              {resumen.error && <AvisoBanner variante="error">{resumen.error.message}</AvisoBanner>}
              {resumen.data && (
                <div className="space-y-1">
                  {resumen.data.costos.map((r, i) => (
                    <div key={i}>
                      {r.costo} / {r.inventario} · S/ {r.ventas}
                    </div>
                  ))}
                  <strong>Costo neto S/ {resumen.data.total}</strong>
                  {(resumen.data.estado.costoContabilizado || resumen.data.estado.consolidado) && (
                    <p>El mes ya fue contabilizado.</p>
                  )}
                </div>
              )}
            </>
          )}
          {modal === 'costo' && (
            <p>
              Se contabilizarán las salidas por venta registradas en el Kardex del período {periodo}, con las cuentas
              asignadas a cada producto.
            </p>
          )}
          {error && <AvisoBanner variante="error">{error}</AvisoBanner>}
          <div className="flex justify-end gap-2 pt-2 border-t border-black/10">
            <button type="button" className={botonInventario} disabled={ocupado} onClick={() => setModal(null)}>
              Cancelar
            </button>
            <button
              className={botonPrincipalInventario}
              disabled={
                ocupado ||
                (modal === 'costo' &&
                  (!resumen.data ||
                    resumen.data.estado.costoContabilizado ||
                    resumen.data.estado.consolidado ||
                    !resumen.data.costos.some((r) => Number(r.ventas) !== 0)))
              }
            >
              {ocupado ? 'Registrando…' : modal === 'costo' ? 'Contabilizar' : 'Guardar'}
            </button>
          </div>
        </form>
      </VentanaModal>
    </div>
  );
}
