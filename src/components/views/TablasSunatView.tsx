import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import {
  anexos,
  tablaSunat,
  textoTabla,
  normalizarBusqueda,
  type FuenteSunat,
} from '../../../shared/catalogoSunat';
import { SelectorEmergente } from '../ui/SelectorEmergente';

const porPagina = 50;
const control = 'h-8 rounded-md border border-black/15 bg-white px-2 text-xs';
const fuentes = { PLE: 'PLE · Anexo 3', RS234: 'R. S. 234' };

export function TablasSunatView({ inicial = 1, fija = false }: { inicial?: number; fija?: boolean }) {
  const [fuente, elegirFuente] = useState<FuenteSunat>('PLE');
  const [numero, elegirTabla] = useState(inicial);
  const [consulta, buscar] = useState('');
  const [pagina, ir] = useState(0);
  const [grupo, filtrar] = useState('');
  const anexo = anexos[fuente];
  const tabla = anexo.tablas[numero];
  const opciones = tablaSunat(numero, fuente);
  const palabras = normalizarBusqueda(consulta).split(/\s+/).filter(Boolean);
  const sectores = [...new Set(tabla.grupos.map((g) => g.split(' · ')[0]))].filter(Boolean);
  const filas = opciones.filter(
    (o) =>
      (!grupo || o.grupo.split(' · ')[0] === grupo) &&
      palabras.every((p) =>
        normalizarBusqueda([o.codigo, textoTabla(numero, o), o.grupo, o.detalle].join(' ')).includes(p),
      ),
  );
  const inicio = pagina * porPagina;
  const fin = Math.min(filas.length, inicio + porPagina);
  const cambiar = (origen: FuenteSunat, n: number) => {
    elegirFuente(origen);
    elegirTabla(anexos[origen].tablas[n] ? n : 1);
    buscar('');
    filtrar('');
    ir(0);
  };
  return (
    <section className="flex h-full min-h-0 flex-col gap-3 p-3 text-xs text-slate-800">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold">{fija ? 'Unidades de medida' : 'Tablas SUNAT'}</h2>
        <div className="flex rounded-md border border-black/10 p-0.5" aria-label="Fuente">
          {(Object.keys(fuentes) as FuenteSunat[]).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={fuente === f}
              onClick={() => cambiar(f, numero)}
              className={
                'rounded px-3 py-1.5 font-medium ' +
                (fuente === f ? 'bg-[#0059bc] text-white' : 'hover:bg-slate-100')
              }
            >
              {fuentes[f]}
            </button>
          ))}
        </div>
        {!fija && (
          <SelectorEmergente
            aria-label="Tabla SUNAT"
            className={control + ' w-[400px] max-w-full'}
            value={numero}
            onChange={(e) => cambiar(fuente, Number(e.target.value))}
          >
            {Object.entries(anexo.tablas).map(([n, t]) => (
              <option key={n} value={n}>
                {n} · {t.titulo}
              </option>
            ))}
          </SelectorEmergente>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className={control + ' flex flex-1 min-w-[210px] items-center gap-2'}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="min-w-0 flex-1 outline-none"
            aria-label="Buscar en la tabla"
            placeholder="Buscar código o descripción"
            value={consulta}
            onChange={(e) => {
              buscar(e.target.value);
              ir(0);
            }}
          />
        </label>
        {sectores.length > 1 && (
          <SelectorEmergente
            aria-label="Grupo o sector"
            className={control + ' w-[290px]'}
            value={grupo}
            onChange={(e) => {
              filtrar(e.target.value);
              ir(0);
            }}
          >
            <option value="">Todos los grupos</option>
            {sectores.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </SelectorEmergente>
        )}
        <span aria-live="polite" className="tabular-nums">
          {filas.length ? inicio + 1 : 0}–{fin} de {filas.length}
        </span>
        <button
          type="button"
          className={control + ' disabled:opacity-40'}
          aria-label="Página anterior"
          disabled={!pagina}
          onClick={() => ir(pagina - 1)}
        >
          <ChevronLeft size={14} />
        </button>
        <button
          type="button"
          className={control + ' disabled:opacity-40'}
          aria-label="Página siguiente"
          disabled={fin === filas.length}
          onClick={() => ir(pagina + 1)}
        >
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-black/10">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-slate-100">
            <tr>
              <th className="w-24 p-2">Código</th>
              <th className="p-2">Descripción</th>
              {sectores.length > 0 && <th className="w-1/3 p-2">Grupo y formato</th>}
              {tabla.columnas.length > 0 && <th className="w-1/3 p-2">Referencia</th>}
              <th className="w-20 p-2 text-right">Fila XLS</th>
            </tr>
          </thead>
          <tbody>
            {filas.slice(inicio, fin).map((o) => (
              <tr key={o.fila} className="border-t border-black/5 align-top hover:bg-blue-50">
                <td className="p-2 font-mono font-semibold text-[#0059bc]">{o.codigo}</td>
                <td className="p-2 leading-5">{textoTabla(numero, o)}</td>
                {sectores.length > 0 && <td className="p-2 text-slate-600">{o.grupo}</td>}
                {tabla.columnas.length > 0 && <td className="p-2 text-slate-600">{o.detalle}</td>}
                <td className="p-2 text-right tabular-nums">{o.fila}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filas.length && <p className="p-6 text-center">Sin coincidencias en esta tabla.</p>}
      </div>
      <footer className="text-[11px] text-slate-600">
        {tabla.notas.map((n) => (
          <p key={n}>{n}</p>
        ))}
        {anexo.archivo} · {tabla.hoja} · {opciones.length} registros. Compruebe la aplicabilidad del código al
        período y al libro.
      </footer>
    </section>
  );
}
