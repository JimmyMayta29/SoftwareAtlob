import React, { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, FileCheck2, Search } from 'lucide-react';
import { apiClient } from '../../api/client';
import { reportesApi } from '../../api/reportesApi';
import { descargarArchivoTxtUtf8 } from '../../api/sireApi';
import { useAppContext } from '../../context/AppContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, type ColumnaTablaDensa } from '../ui/TablaDensa';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';
import { VentanaModal } from '../ui/VentanaModal';
import { librosPle, type LibroPle } from '../../../shared/estructuraPle';
import {
  anual,
  complementarios,
  conTxtERP,
  libroPle,
  nombrePle,
  type ReportePle,
} from '../../../shared/registroPle';
import { descargarPle, estructura } from '../../services/reports/registroPle';

type Accion = 'Verificar' | 'PDF' | 'Excel' | 'TXT';
type Props = { simplificado?: boolean; puedeImportar?: boolean };
const boton =
  'inline-flex items-center justify-center whitespace-nowrap gap-1 rounded-md border border-black/10 px-2 h-7 font-medium hover:bg-black/5 disabled:opacity-50 disabled:cursor-not-allowed';
const normalizar = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function LibrosElectronicosView(props: Props) {
  const { state } = useAppContext();
  return <Libros key={[state.activeEmpresa, state.activePeriodo, props.simplificado].join('/')} {...props} />;
}

function Libros({ simplificado, puedeImportar }: Props) {
  const { state, notify } = useAppContext();
  const [periodo, setPeriodo] = useState(state.activePeriodo || '');
  const [filtro, filtrar] = useState('');
  const [ocupado, ocupar] = useState('');
  const [resumen, guardar] = useState<Record<string, { nombre: string; filas: number; estado: string }>>({});
  const [detalle, mostrar] = useState<ReportePle>();
  const [pagina, ir] = useState(0);
  const vigente = useRef(true);
  const corte = useRef(periodo);
  corte.current = periodo;
  useEffect(() => {
    vigente.current = true;
    return () => {
      vigente.current = false;
    };
  }, []);
  const id = state.activeEmpresa;
  const empresa = state.activeEmpresaObj;
  const conectado = !!(id && empresa && state.token && /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo));
  const datos = librosPle.filter(
    (l) =>
      (!simplificado || ['050200', '050400'].includes(l.codigo)) &&
      normalizar([l.codigo, l.numero, l.titulo].join(' ')).includes(normalizar(filtro.trim())),
  );

  async function ejecutar(codigo: string, accion: Accion, manual = false, archivo?: File, actual?: ReportePle) {
    if (!conectado || ocupado) return;
    ocupar(codigo + accion);
    try {
      if (accion === 'TXT') {
        const txt = await reportesApi.descargarPle51Diario(id, periodo, codigo);
        if (!vigente.current || corte.current !== periodo) return;
        descargarArchivoTxtUtf8(txt.nombreArchivo, txt.contenidoTxt);
        guardar((prev) => ({
          ...prev,
          [codigo]: {
            nombre: txt.nombreArchivo,
            filas: txt.contenidoTxt.split(/\r?\n/).filter(Boolean).length,
            estado: 'TXT generado',
          },
        }));
        if (txt.borradores) notify('Se excluyeron ' + txt.borradores + ' borradores.', 'info');
        return;
      }
      const base = '/empresas/' + id + '/ple/';
      if (archivo && archivo.size > 8000000) throw Error('El archivo supera los 8 MB.');
      const r =
        actual ??
        (archivo
          ? (
              await apiClient.post<ReportePle>(base + 'complemento', {
                periodo,
                codigo,
                nombre: archivo.name,
                txt: await archivo.text(),
              })
            ).data
          : (
              await apiClient.get<ReportePle>(base + 'reporte', {
                params: { periodo, codigo, manual: manual ? '1' : undefined },
              })
            ).data);
      if (!vigente.current || corte.current !== periodo) return;
      if (!r || r.codigo !== codigo || r.ruc !== empresa?.ruc)
        throw Error('Revise la empresa y el libro seleccionados.');
      const estado = r.totalErrores
        ? r.totalErrores + ' observaciones'
        : !r.filas.length
          ? r.fuente === 'TXT complementario'
            ? 'Pendiente de carga'
            : 'Sin registros'
          : r.avisos.length
            ? 'Con avisos'
            : 'Revisado';
      if (!archivo || !r.totalErrores)
        guardar((prev) => ({ ...prev, [codigo]: { nombre: r.nombre, filas: r.filas.length, estado } }));
      if (archivo && !r.totalErrores) notify('TXT complementario guardado para esta empresa.', 'success');
      if (
        accion === 'Verificar' ||
        (!r.filas.length && r.fuente === 'TXT complementario') ||
        (!actual && r.totalErrores)
      ) {
        mostrar(r);
        ir(0);
      } else await descargarPle(r, accion);
    } catch (err) {
      if (vigente.current) notify(err instanceof Error ? err.message : 'No se pudo consultar el libro.', 'error');
    } finally {
      ocupar('');
    }
  }

  const columnas: ColumnaTablaDensa<LibroPle>[] = [
    {
      key: 'codigo',
      header: 'Cód. Libro',
      width: '82px',
      render: (l) => <span className="font-mono font-semibold">{l.codigo}</span>,
    },
    {
      key: 'titulo',
      header: 'Libro o registro electrónico',
      render: (l) => (
        <div className="min-w-64 whitespace-normal leading-4">
          <strong>
            {l.numero} {l.titulo}
          </strong>
          <div className="text-[10px] text-slate-500">
            {anual(l.codigo)
              ? 'Anual · ' + periodo.slice(0, 4)
              : l.codigo.startsWith('03')
                ? 'Al cierre del mes'
                : 'Mensual'}
            {complementarios.has(l.codigo) ? ' · TXT complementario' : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'nombre',
      header: 'Nomenclatura PLE',
      width: '280px',
      render: (l) => (
        <div className="font-mono text-[11px] whitespace-nowrap">
          {resumen[l.codigo]?.nombre ?? '—'}
          <div className="font-sans text-slate-600">{resumen[l.codigo]?.estado}</div>
        </div>
      ),
    },
    {
      key: 'filas',
      header: 'Filas',
      numeric: true,
      width: '58px',
      render: (l) => resumen[l.codigo]?.filas ?? '—',
    },
    {
      key: 'accion',
      header: 'Verificar y exportar',
      width: '320px',
      align: 'center',
      render: (l) => (
        <div className="inline-flex gap-1 items-center">
          {(['Verificar', 'PDF', 'Excel', 'TXT'] as const).map((a) => {
            const Icono = { Verificar: FileCheck2, PDF: FileText, Excel: FileSpreadsheet, TXT: Download }[a];
            const txt = a === 'TXT';
            if (txt && !conTxtERP.has(l.codigo)) return <span key={a} className="w-14" />;
            return (
              <button
                type="button"
                key={a}
                className={boton + (txt ? ' w-14 bg-[#1D1D1F] text-white hover:!bg-black' : '')}
                disabled={!conectado || !!ocupado || (txt && empresa?.esDemo)}
                title={txt && empresa?.esDemo ? 'El TXT oficial requiere una empresa real' : a + ' · ' + l.numero}
                aria-label={a + ' ' + l.numero}
                onClick={() => ejecutar(l.codigo, a)}
              >
                <Icono size={13} strokeWidth={1.75} />
                {ocupado === l.codigo + a ? '…' : a}
              </button>
            );
          })}
        </div>
      ),
    },
  ];
  const libro = detalle && libroPle(detalle.codigo);
  const vista = detalle && estructura(detalle);
  const admite = libro && !conTxtERP.has(libro.codigo) && libro.codigo !== '032300';
  const rechazado = detalle?.fuente === 'TXT complementario' && !!detalle.totalErrores;
  return (
    <div className="flex flex-col h-full min-h-0 bg-white text-[#1D1D1F] text-[11px]">
      <BarraHerramientasLocal
        titulo={simplificado ? 'Libro Diario de Formato Simplificado' : 'Generación de Libros Electrónicos (PLE)'}
        derecha={
          <SelectorPeriodo
            periodo={periodo}
            onChange={(p) => {
              setPeriodo(p);
              guardar({});
              mostrar(undefined);
            }}
          />
        }
      />
      {simplificado ? (
        <p className="m-3 text-xs">
          Descargue el 5.2 del período y el 5.4 al iniciar el ejercicio, en la primera presentación o si modifica
          el plan contable. Valide los archivos con el PLE antes de presentarlos.
        </p>
      ) : (
        <div className="flex items-center gap-3 py-2 px-3">
          <label className="flex items-center gap-2 rounded-md border border-black/10 px-2 h-8 w-80 max-w-full">
            <Search size={14} />
            <input
              type="search"
              aria-label="Buscar libro"
              placeholder="Buscar por código, formato o nombre"
              className="flex-1 min-w-0 outline-none"
              value={filtro}
              onChange={(e) => filtrar(e.target.value)}
            />
          </label>
          <span>{datos.length} formatos</span>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-auto [&>div]:max-h-full [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10">
        <TablaDensa columnas={columnas} datos={datos} rowKey={(l) => l.codigo} />
      </div>
      {detalle && libro && vista && (
        <VentanaModal
          abierto
          titulo={vista.titulo}
          subtitulo={vista.empresa}
          ancho="2xl"
          onCerrar={() => mostrar(undefined)}
          footer={
            <div className="flex flex-wrap items-center gap-2 max-w-full">
              {admite && (
                <>
                  {!complementarios.has(libro.codigo) && (
                    <button
                      className={boton}
                      disabled={!!ocupado}
                      onClick={() => ejecutar(libro.codigo, 'Verificar', detalle.fuente === 'Contabilidad')}
                    >
                      {detalle.fuente === 'Contabilidad' ? 'Consultar TXT guardado' : 'Consultar contabilidad'}
                    </button>
                  )}
                  {puedeImportar && (
                    <label className={boton + ' cursor-pointer relative'}>
                      Cargar TXT complementario
                      <input
                        type="file"
                        accept=".txt"
                        aria-label="Cargar TXT complementario"
                        className="absolute inset-0 opacity-0 w-full cursor-pointer"
                        disabled={!!ocupado}
                        onChange={(e) => {
                          const archivo = e.target.files?.[0];
                          e.target.value = '';
                          if (archivo) void ejecutar(libro.codigo, 'Verificar', true, archivo);
                        }}
                      />
                    </label>
                  )}
                </>
              )}
              <span className="flex-1" />
              {detalle.fuente === 'TXT complementario' && !!detalle.filas.length && !rechazado && (
                <button
                  className={boton}
                  onClick={() =>
                    descargarArchivoTxtUtf8(
                      detalle.nombre,
                      detalle.filas.map((f) => f.join('|') + '|').join('\r\n'),
                    )
                  }
                >
                  Descargar TXT
                </button>
              )}
              {(['PDF', 'Excel'] as const).map((a) => (
                <button
                  className={boton}
                  key={a}
                  disabled={
                    !!ocupado || rechazado || (!detalle.filas.length && detalle.fuente === 'TXT complementario')
                  }
                  onClick={() => ejecutar(libro.codigo, a, false, undefined, detalle)}
                >
                  {a}
                </button>
              ))}
              <button className={boton} onClick={() => mostrar(undefined)}>
                Cerrar
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs overflow-y-auto max-h-[60dvh]">
            <strong>{vista.control}</strong>
            <div className="text-slate-600 break-all">
              {detalle.nombre} · Valide el archivo con el PLE antes de presentarlo.
            </div>
            {detalle.avisos.map((a, i) => (
              <div key={i} className="text-amber-800">
                {a}
              </div>
            ))}
            {admite && puedeImportar && (
              <p>
                Cargue un TXT en UTF-8 con nombre PLE, por ejemplo{' '}
                {nombrePle(detalle.ruc, periodo, libro.codigo, true)}. Si pasa la revisión se guardará como versión
                complementaria, sin modificar la contabilidad.
              </p>
            )}
            {!!detalle.totalErrores && (
              <div className="max-h-32 overflow-auto text-red-800 bg-red-50 rounded-md p-2">
                {detalle.errores.map((e, i) => (
                  <p key={i}>
                    Fila {e.linea} · Campo {e.columna} · {e.mensaje}
                  </p>
                ))}
                {detalle.totalErrores > 100 && <p>Se muestran las primeras 100 incidencias.</p>}
              </div>
            )}
            <div className="overflow-auto max-h-72 border rounded-md">
              <table className="tabla-densa">
                <thead>
                  <tr>
                    <th>Fila</th>
                    {vista.nombres.map((n) => (
                      <th key={n} title={n}>
                        <div className="min-w-32 max-w-48 whitespace-normal line-clamp-3">{n}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {detalle.filas.slice(50 * pagina, 50 * pagina + 50).map((f, i) => (
                    <tr key={i}>
                      <td>{50 * pagina + i + 1}</td>
                      {vista.campos.map((_, j) => (
                        <td key={j} className="align-top">
                          <div className="max-w-96 whitespace-pre-wrap break-words">
                            {f[j]}
                            {j === 2 && detalle.rubros?.[f[j]] ? ' · ' + detalle.rubros[f[j]] : ''}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {detalle.filas.length > 50 && (
              <div className="flex items-center gap-2">
                <button className={boton} disabled={!pagina} onClick={() => ir(pagina - 1)}>
                  Anterior
                </button>{' '}
                Página {pagina + 1} de {Math.ceil(detalle.filas.length / 50)}{' '}
                <button
                  className={boton}
                  disabled={(pagina + 1) * 50 >= detalle.filas.length}
                  onClick={() => ir(pagina + 1)}
                >
                  Siguiente
                </button>
              </div>
            )}
            {!!libro.campos.length && (
              <details>
                <summary className="cursor-pointer">
                  Estructura y reglas de los {libro.campos.length} campos · hasta {libro.maximo} con campos libres
                </summary>
                {libro.campos.map(([n, l, t, o, k, a], i) => (
                  <div key={i} className="py-2 border-b">
                    <strong>
                      {i + 1}. {n}
                    </strong>
                    <p>
                      {t} · {l} · {o ? 'Obligatorio' : 'Opcional'}
                      {k ? ' · Clave' : ''}
                    </p>
                    <p className="text-slate-600">{a}</p>
                  </div>
                ))}
              </details>
            )}
          </div>
        </VentanaModal>
      )}
    </div>
  );
}
