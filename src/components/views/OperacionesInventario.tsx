import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import type { ProductoKardexModel as Producto, FichaInventario } from '../../api/activosKardexApi';
import { useToast } from '../../context/ToastContext';
import { AvisoBanner } from '../ui/AvisoBanner';
import {
  botonInventario as btn,
  botonPrincipalInventario as principal,
  campoInventario as campo,
  importeInventario as importe,
} from './LibroInventariosBoton';

type Props = { empresa: string; periodo: string; productos: Producto[]; editar: boolean; responsable: boolean };
type Fila = Record<string, string | number | null>;
type Resumen = {
  propuesta: string;
  productos: Fila[];
  observaciones: Fila[];
  cuentas: Fila[];
  lotes: Fila[];
  costos: Fila[];
  total: string;
  estado: { consolidado: boolean; costoContabilizado: boolean };
};
type Documento = {
  estado: string;
  clase: string;
  id: string;
  fecha: string;
  nombre: string;
  serie: string;
  numero: string;
  moneda: string;
  total: string;
};
type Detalle = {
  version: string;
  detalle: {
    linea: number;
    descripcion: string;
    codigo: string;
    productoId: string;
    cantidad: number;
    unidad: string;
    importe: number;
  }[];
};

function useDatos<T>(empresa: string, ruta: string, activo = true) {
  return useQuery({
    queryKey: ['inventario', empresa, ruta],
    queryFn: () => apiClient.get<T, T>(`/empresas/${empresa}/kardex/${ruta}`),
    enabled: activo,
  });
}
function useGuardar(e: string, cerrar: () => void) {
  const cache = useQueryClient(),
    { success } = useToast();
  return useMutation({
    mutationFn: ({ ruta, datos }: { ruta: string; datos: unknown }) =>
      apiClient.post<unknown, { mensaje?: string }>(`/empresas/${e}/kardex/${ruta}`, datos),
    onSuccess: async (r) => {
      await Promise.all(
        ['inventario', 'kardex-productos', 'kardex-tarjeta'].map((k) => cache.invalidateQueries({ queryKey: [k, e] })),
      );
      success(r.mensaje || 'Operación registrada.');
      cerrar();
    },
  });
}
export function useResumen(e: string, periodo: string, activo: boolean) {
  return useDatos<Resumen>(e, 'indicadores?periodo=' + periodo, activo);
}
function Alerta({ error }: { error: Error | null }) {
  return error ? <AvisoBanner variante="error">{error.message}</AvisoBanner> : null;
}
function opciones(productos: Producto[]) {
  return productos.map((p) => (
    <option key={p.id} value={p.id}>
      {p.establecimiento} · {p.codigoProducto} · {p.descripcion}
    </option>
  ));
}
export function CamposFicha({ f = {} }: { f?: FichaInventario }) {
  return (
    <>
      <label>
        Familia
        <input className={campo} name="familia" defaultValue={f.familia} />
      </label>
      <label>
        Código de barras
        <input className={campo} name="barras" defaultValue={f.barras} />
      </label>
      <label>
        Stock mínimo
        <input className={campo} name="minimo" type="number" min="0" step=".0001" defaultValue={f.minimo} />
      </label>
      <label>
        Stock máximo
        <input className={campo} name="maximo" type="number" min="0" step=".0001" defaultValue={f.maximo} />
      </label>
      <label>
        Control
        <SelectorEmergente className={campo} name="control" defaultValue={f.control}>
          <option value="LIBRE">Sin seguimiento</option>
          <option value="LOTE">Lote</option>
          <option value="SERIE">Serie individual</option>
        </SelectorEmergente>
      </label>
      <label>
        Presentación adicional
        <input className={campo} placeholder="BX" name="presentacion" defaultValue={f.presentacion} />
      </label>
      <label>
        Unidades por presentación
        <input className={campo} name="factor" type="number" min=".0001" step=".0001" defaultValue={f.factor} />
      </label>
      <label>
        RUC del proveedor
        <input className={campo} name="proveedor" pattern="[0-9]{11}" defaultValue={f.proveedor} />
      </label>
      <label>
        Código en XML del proveedor
        <input className={campo} name="codigoExterno" defaultValue={f.codigoExterno} />
      </label>
    </>
  );
}
export function leerFicha(f: FormData) {
  const campos = [
    'familia',
    'barras',
    'minimo',
    'maximo',
    'control',
    'presentacion',
    'factor',
    'proveedor',
    'codigoExterno',
  ];
  return Object.fromEntries(
    campos
      .filter((k) => f.get(k))
      .map((k) => [k, ['minimo', 'maximo', 'factor'].includes(k) ? Number(f.get(k)) : String(f.get(k)).trim()]),
  );
}

export function OperacionesInventario({
  empresa,
  periodo,
  productos,
  editar,
  responsable,
  p,
  anular,
  limpiar,
}: Props & { p: Producto; anular?: string; limpiar: () => void }) {
  const [tipo, setTipo] = useState(''),
    [solicitud, setSolicitud] = useState(() => crypto.randomUUID());
  const accion = anular ? 'anular' : tipo;
  const cerrar = () => {
    limpiar();
    setTipo('');
    setSolicitud(crypto.randomUUID());
  };
  const guardar = useGuardar(empresa, cerrar);
  if (!editar) return null;
  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget),
      str = (k: string) => String(f.get(k) || '').trim() || undefined;
    const base = {
      productoId: p.id,
      periodo,
      glosa: str('motivo'),
      fecha: str('fecha'),
      solicitud,
      traza: str('traza'),
      vence: str('vence'),
    };
    if (accion === 'ficha') guardar.mutate({ ruta: 'ficha', datos: { productoId: p.id, ficha: leerFicha(f) } });
    else if (accion === 'transferir')
      guardar.mutate({ ruta: accion, datos: { ...base, cantidad: Number(str('cantidad')), destino: str('destino') } });
    else if (accion === 'contar')
      guardar.mutate({
        ruta: accion,
        datos: {
          ...base,
          contado: Number(str('contado')),
          esperado: p.stockActual,
          costoUnitario: Number(str('costo') || 0),
        },
      });
    else
      guardar.mutate({
        ruta: 'reconstruir',
        datos: { productoId: p.id, periodo, motivo: str('motivo'), folio: anular },
      });
  };
  const acciones = [
    ['ficha', 'Editar ficha'],
    ['transferir', 'Trasladar'],
    ...(responsable
      ? [
          ['contar', 'Conteo físico'],
          ['recalcular', 'Reconstruir saldo'],
        ]
      : []),
  ];
  return (
    <div className="space-y-2 text-[12px]">
      <div className="flex gap-2 flex-wrap">
        {acciones.map(([id, t]) => (
          <button
            key={id}
            className={accion === id ? principal : btn}
            disabled={guardar.isPending}
            onClick={() => {
              cerrar();
              guardar.reset();
              setTipo(id);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {accion && (
        <form key={accion} className="border border-slate-200 rounded p-3 space-y-3" onSubmit={enviar}>
          <div className="font-medium">
            {anular ? 'Anular el último movimiento' : acciones.find((a) => a[0] === accion)?.[1]} · {p.codigoProducto} ·{' '}
            {p.establecimiento} · Stock actual {p.stockActual}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {accion === 'ficha' ? (
              <CamposFicha f={p.ficha} />
            ) : (
              <>
                {['transferir', 'contar'].includes(accion) && (
                  <>
                    <label>
                      Fecha
                      <input type="date" name="fecha" className={campo} required min={periodo + '-01'} />
                    </label>
                    {accion === 'transferir' ? (
                      <>
                        <label>
                          Almacén de destino
                          <SelectorEmergente className={campo} required name="destino">
                            <option value="">Seleccione destino</option>
                            {opciones(productos.filter((x) => x.id !== p.id && x.codigoProducto === p.codigoProducto))}
                          </SelectorEmergente>
                        </label>
                        <label>
                          Cantidad
                          <input type="number" name="cantidad" className={campo} required min=".0001" step=".0001" />
                        </label>
                      </>
                    ) : (
                      <>
                        <label>
                          Total físico del artículo
                          <input type="number" name="contado" className={campo} required min="0" step=".0001" />
                        </label>
                        <label>
                          Costo de sobrante S/
                          <input
                            type="number"
                            name="costo"
                            defaultValue={p.costoUnitarioActual}
                            required
                            min="0"
                            step=".0001"
                            className={campo}
                          />
                        </label>
                      </>
                    )}
                    {p.ficha?.control && p.ficha.control !== 'LIBRE' && (
                      <label>
                        Lote o serie afectado
                        <input name="traza" className={campo} required />
                      </label>
                    )}
                    {accion === 'contar' && p.ficha?.control === 'LOTE' && (
                      <label>
                        Vencimiento
                        <input type="date" name="vence" className={campo} />
                      </label>
                    )}
                  </>
                )}
                <label className="sm:col-span-2">
                  Motivo
                  <input className={campo} required name="motivo" maxLength={255} />
                </label>
              </>
            )}
          </div>
          <Alerta error={guardar.error} />
          <div className="flex gap-2">
            <button className={principal} disabled={guardar.isPending}>
              {anular ? 'Confirmar anulación' : 'Confirmar'}
            </button>
            <button className={btn} type="button" disabled={guardar.isPending} onClick={cerrar}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Tabla({ titulo, filas, columnas }: { titulo: string; filas: Fila[]; columnas: Record<string, string> }) {
  return (
    <section className="overflow-x-auto">
      <h3 className="font-semibold mb-2">{titulo}</h3>
      <table className="w-full text-left whitespace-nowrap">
        <thead className="bg-slate-50">
          <tr>
            {Object.entries(columnas).map(([k, v]) => (
              <th className="px-2 py-1" key={k}>
                {v}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i} className="border-b border-slate-100">
              {Object.keys(columnas).map((k) => (
                <td className="px-2 py-1 tabular-nums" key={k}>
                  {f[k] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!filas.length && <p className="p-2 text-slate-600">Sin registros para el período.</p>}
    </section>
  );
}
export function ReportesInventario({ empresa, periodo }: Props) {
  const { data: r, error, isLoading } = useResumen(empresa, periodo, true);
  const [cuenta, setCuenta] = useState(''),
    [pagina, setPagina] = useState(1);
  const mayor = useDatos<Fila[]>(empresa, `mayor?periodo=${periodo}&cuenta=${cuenta}&pagina=${pagina}`, !!cuenta);
  const [filtro, setFiltro] = useState('');
  if (!r) return isLoading ? <p>Calculando saldos…</p> : <Alerta error={error} />;
  return (
    <div className="space-y-4 text-[12px]">
      <Tabla
        titulo="Conciliación con el mayor al cierre del mes"
        columnas={{ codigo: 'Cuenta', valor: 'Inventario S/', saldo: 'Mayor S/', diferencia: 'Diferencia S/' }}
        filas={r.cuentas}
      />
      <div className="flex gap-2 items-center flex-wrap">
        Ver asientos
        {r.cuentas.map((c) => (
          <button
            key={c.codigo}
            className={cuenta === c.codigo ? principal : btn}
            onClick={() => {
              setPagina(1);
              setCuenta(cuenta === c.codigo ? '' : String(c.codigo));
            }}
          >
            {c.codigo}
          </button>
        ))}
      </div>
      <Alerta error={mayor.error} />
      {cuenta && mayor.data && (
        <>
          <Tabla
            titulo={'Mayor de ' + cuenta}
            filas={mayor.data.slice(0, 100)}
            columnas={{
              periodo: 'Período',
              asiento: 'Asiento',
              documento: 'Documento',
              glosa: 'Glosa',
              debe: 'Debe',
              haber: 'Haber',
            }}
          />
          <button className={btn} disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>
            Anterior
          </button>
          <button className={btn} disabled={mayor.data.length <= 100} onClick={() => setPagina(pagina + 1)}>
            Siguiente
          </button>
        </>
      )}
      <Tabla
        titulo="Movimientos sin sustento y anulaciones"
        filas={r.observaciones}
        columnas={{
          codigo: 'Código',
          almacen: 'Estab.',
          fecha: 'Fecha',
          operacion: 'Operación',
          documento: 'Documento',
          motivo: 'Observación',
        }}
      />
      <label>
        Filtrar existencias
        <SelectorEmergente className={campo} value={filtro} onChange={(ev) => setFiltro(ev.target.value)}>
          <option value="">Todos</option>
          <option>Reponer</option>
          <option>Exceso</option>
        </SelectorEmergente>
      </label>
      <Tabla
        titulo="Existencias y actividad del mes"
        columnas={{
          codigo: 'Código',
          almacen: 'Estab.',
          descripcion: 'Descripción',
          stock: 'Stock final',
          valor: 'Valor S/',
          vendidas: 'U. vendidas',
          rotacion: 'Rotación',
          margen: 'Margen S/',
          antiguedad: 'Edad máx. estimada (días)',
          dias: 'Días sin movimiento',
          alerta: 'Alerta',
        }}
        filas={r.productos.filter((f) => !filtro || f.alerta === filtro)}
      />
      <p className="text-slate-600">
        La edad estima la entrada más antigua del saldo suponiendo que salen primero las unidades más antiguas. El
        margen se muestra cuando todas las ventas tienen importe neto y no hubo devoluciones. La rotación usa el costo
        de las salidas por venta y el inventario promedio de apertura y cierre.
      </p>
      <Tabla
        titulo="Lotes y series con saldo"
        columnas={{ codigo: 'Código', almacen: 'Estab.', traza: 'Lote / serie', vence: 'Vencimiento', stock: 'Stock' }}
        filas={r.lotes}
      />
    </div>
  );
}

export function DocumentosInventario({ empresa, periodo, productos, editar }: Props) {
  const [pagina, setPagina] = useState(1),
    [doc, setDoc] = useState<Documento>();
  const lista = useDatos<Documento[]>(empresa, `pendientes?periodo=${periodo}&pagina=${pagina}`);
  const ruta = `documentos/${doc?.clase}/${doc?.id}`;
  const { data, error, isLoading } = useDatos<Detalle>(empresa, ruta, !!doc);
  const guardar = useGuardar(empresa, () => setDoc(undefined));
  return (
    <div className="space-y-3 text-[12px]">
      <p>
        Revise las facturas y boletas en orden de fecha. Para importar se necesita el XML con cantidades y unidades. Las
        líneas de servicio quedan fuera del Kardex.
      </p>
      <Alerta error={lista.error || error || guardar.error} />
      {doc ? (
        <>
          <div className="flex items-center gap-2">
            <button
              className={btn}
              disabled={guardar.isPending}
              onClick={() => {
                setDoc(undefined);
                guardar.reset();
              }}
            >
              Volver
            </button>
            {doc.nombre} · {doc.serie}-{doc.numero} · {doc.fecha}
          </div>
          {isLoading && <p>Leyendo detalle…</p>}
          {data && (
            <form
              key={doc.id}
              className="space-y-2"
              onSubmit={(ev) => {
                ev.preventDefault();
                const f = new FormData(ev.currentTarget);
                const seleccion = data.detalle.map((l) => {
                  const productoId = f.get('p' + l.linea);
                  return productoId === 'servicio'
                    ? { servicio: true }
                    : {
                        productoId,
                        traza: f.get('t' + l.linea) || undefined,
                        vence: f.get('v' + l.linea) || undefined,
                      };
                });
                guardar.mutate({
                  ruta,
                  datos: { periodo, version: data.version, seleccion, confirmarBorrador: doc.estado === 'BORRADOR' },
                });
              }}
            >
              {data.detalle.map((l) => (
                <div key={l.linea} className="grid sm:grid-cols-4 gap-2 items-end border-b border-slate-100 py-2">
                  <div>
                    {l.linea}. {l.codigo} {l.descripcion}
                    <br />
                    {l.cantidad} {l.unidad} · S/ {importe(l.importe)}
                  </div>
                  <label>
                    Destino
                    <SelectorEmergente className={campo} name={'p' + l.linea} required defaultValue={l.productoId}>
                      <option value="">Seleccione</option>
                      <option value="servicio">Servicio</option>
                      {opciones(productos)}
                    </SelectorEmergente>
                  </label>
                  <label>
                    Lote o serie
                    <input name={'t' + l.linea} className={campo} />
                  </label>
                  <label>
                    Vencimiento
                    <input type="date" className={campo} name={'v' + l.linea} />
                  </label>
                </div>
              ))}
              {editar && (
                <button className={principal} disabled={guardar.isPending}>
                  {doc.estado === 'BORRADOR'
                    ? 'Contabilizar borrador y registrar inventario'
                    : 'Confirmar clasificación y registrar'}
                </button>
              )}
            </form>
          )}
        </>
      ) : (
        <>
          {lista.isLoading && <p>Cargando comprobantes…</p>}
          {lista.data?.length === 0 && <p>Sin comprobantes pendientes en esta página.</p>}
          {lista.data?.slice(0, 50).map((d) => (
            <div key={d.clase + d.id} className="flex flex-wrap gap-3 items-center border-b border-slate-100 py-1">
              <span>{d.fecha}</span>
              <span className="capitalize">
                {d.clase} · {d.estado}
              </span>
              <span>
                {d.serie}-{d.numero}
              </span>
              <span className="flex-1">{d.nombre}</span>
              <span>
                {d.moneda} {d.total}
              </span>
              <button className={btn} onClick={() => setDoc(d)}>
                Revisar XML
              </button>
            </div>
          ))}
          <div className="flex gap-3 items-center">
            <button className={btn} disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>
              Anterior
            </button>
            Página {pagina}
            <button className={btn} disabled={(lista.data?.length || 0) <= 50} onClick={() => setPagina(pagina + 1)}>
              Siguiente
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function OrigenDevolucion({ empresa, id, tipo }: { empresa: string; id: string; tipo: string }) {
  const [buscar, setBuscar] = useState('');
  const { data, error } = useDatos<
    { folio: string; fecha: string; serie: string; numero: string; pendiente: string; traza: string; tercero: string }[]
  >(empresa, `origenes?productoId=${id}&tipo=${tipo}&buscar=${encodeURIComponent(buscar)}`);
  return (
    <>
      <label>
        Buscar documento original
        <input className={campo} value={buscar} onChange={(ev) => setBuscar(ev.target.value)} />
      </label>
      <label className="sm:col-span-2">
        Origen y cantidad pendiente
        <SelectorEmergente name="origen" required className={campo}>
          <option value="">Seleccione movimiento</option>
          {data?.map((o) => (
            <option key={o.folio} value={o.folio}>
              {o.fecha} · {o.serie}-{o.numero} · {o.tercero} {o.traza} · {o.pendiente}
            </option>
          ))}
        </SelectorEmergente>
      </label>
      <Alerta error={error} />
    </>
  );
}
