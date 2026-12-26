import React, { forwardRef, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ListFilter, Search, X } from 'lucide-react';

type Props = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onKeyDown' | 'onFocus' | 'multiple'> &
  Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onKeyDown' | 'onFocus'> & { soloCodigo?: boolean };

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
type Opcion = { indice: number; texto: string; valor: string; bloqueada: boolean; elegida: boolean };

function Ventana({
  titulo,
  opciones,
  inicial,
  elegir,
  cerrar,
}: {
  titulo: string;
  opciones: Opcion[];
  inicial: string;
  elegir: (i: number) => void;
  cerrar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const buscar = useRef<HTMLInputElement>(null);
  const lista = useId();
  const [consulta, filtrar] = useState(inicial);
  const [indice, activar] = useState(opciones.find((o) => o.elegida)?.indice);
  const palabras = normalizar(consulta.trim()).split(/\s+/);
  const visibles = opciones.filter((o) => palabras.every((p) => normalizar(o.valor + ' ' + o.texto).includes(p)));
  const activas = visibles.filter((o) => !o.bloqueada);
  const foco = activas.find((o) => o.indice === indice) ?? activas[0];
  useLayoutEffect(() => {
    const d = dialogo.current!;
    d.showModal();
    buscar.current?.focus();
    return () => d.close();
  }, []);
  useLayoutEffect(() => {
    dialogo.current?.querySelector('[data-foco="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [foco, consulta]);

  return createPortal(
    <dialog
      ref={dialogo}
      className="opciones-erp"
      aria-labelledby={lista + '-titulo'}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) cerrar();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          cerrar();
          return;
        }
        if (e.target !== buscar.current) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          if (foco) elegir(foco.indice);
          return;
        }
        if (!foco || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
        if (consulta && (e.key === 'Home' || e.key === 'End')) return;
        e.preventDefault();
        const n = activas.length;
        const pos =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : (activas.indexOf(foco) + (e.key === 'ArrowUp' ? -1 : 1) + n) % n;
        activar(activas[pos].indice);
      }}
    >
      <div className="opciones-panel">
        <header>
          <h2 id={lista + '-titulo'}>{titulo}</h2>
          <button type="button" onClick={cerrar} aria-label="Cerrar">
            <X size={17} />
          </button>
        </header>
        <div className="opciones-buscar">
          <Search size={16} />
          <input
            ref={buscar}
            type="text"
            autoComplete="off"
            aria-label="Buscar opciones"
            placeholder="Buscar por código o descripción"
            role="combobox"
            aria-controls={lista}
            aria-expanded="true"
            aria-autocomplete="list"
            aria-activedescendant={foco ? lista + '-' + foco.indice : undefined}
            value={consulta}
            onChange={(e) => {
              filtrar(e.target.value);
              activar(undefined);
            }}
          />
        </div>
        <div id={lista} role="listbox" aria-label={titulo} className="opciones-lista">
          {visibles.map((o) => {
            const partes = o.texto.match(/^([A-Z0-9.]{1,12})\s+[-·–]\s+(.+)$/i);
            return (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                key={o.indice}
                id={lista + '-' + o.indice}
                disabled={o.bloqueada}
                aria-selected={o.elegida}
                data-foco={o === foco}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(o.indice)}
              >
                {partes && <b>{partes[1]}</b>}
                <span>{partes?.[2] ?? o.texto}</span>
                {o.elegida && <Check size={16} aria-hidden />}
              </button>
            );
          })}
        </div>
        {!visibles.length && <p role="status">No se encontraron opciones.</p>}
        <footer>
          <span>
            {visibles.length} de {opciones.length}
          </span>
          <span>↑ ↓ Mover · Enter Elegir · Esc Cerrar</span>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}

// El control oculto conserva el contrato de FormData, required, reset y onChange de cada formulario.
export const SelectorEmergente = forwardRef<HTMLButtonElement, Props>(function SelectorEmergente(
  { className = '', id, disabled, onFocus, onKeyDown, soloCodigo, children, ...props },
  ref,
) {
  const campo = useRef<HTMLSelectElement>(null);
  const [texto, mostrar] = useState('');
  const [ventana, abrir] = useState<{ opciones: Opcion[]; titulo: string; inicial: string } | null>(null);
  const [invalido, marcar] = useState(false);
  function sincronizar() {
    const op = campo.current?.selectedOptions[0];
    mostrar(op ? (soloCodigo && op.value ? op.value : op.text) : 'Seleccionar');
    if (campo.current?.validity.valid) marcar(false);
  }
  useLayoutEffect(sincronizar);
  useLayoutEffect(() => {
    const form = campo.current?.form;
    const reset = () => queueMicrotask(sincronizar);
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, []);
  const lanzar = (boton: HTMLButtonElement, inicial = '') => {
    const textoLabel = boton.previousElementSibling?.previousElementSibling;
    const titulo =
      props['aria-label'] ||
      boton.labels?.[0]?.firstChild?.textContent?.trim() ||
      (textoLabel?.matches('label,span') && textoLabel.textContent?.trim()) ||
      'Seleccionar opción';
    abrir({
      titulo,
      inicial,
      opciones: Array.from(campo.current!.options, (o, indice) => ({
        indice,
        valor: o.value,
        texto: o.text || 'Sin selección',
        bloqueada: o.matches(':disabled'),
        elegida: o.selected,
      })),
    });
  };
  return (
    <>
      <select
        {...props}
        ref={campo}
        hidden
        tabIndex={-1}
        disabled={disabled}
        style={{ display: 'none' }}
        onInvalid={(e) => {
          e.preventDefault();
          marcar(true);
          (e.currentTarget.nextElementSibling as HTMLButtonElement)?.focus();
        }}
        onChange={(e) => {
          props.onChange?.(e);
          sincronizar();
        }}
      >
        {children}
      </select>
      <button
        type="button"
        ref={ref}
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={!!ventana}
        aria-label={props['aria-label'] ? props['aria-label'] + ' · ' + texto : undefined}
        aria-invalid={invalido || undefined}
        title={invalido ? 'Seleccione una opción' : texto}
        onFocus={onFocus}
        className={'selector-erp ' + className}
        onClick={(e) => {
          e.preventDefault();
          lanzar(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (
            ['ArrowUp', 'ArrowDown', 'F4'].includes(e.key) ||
            (!e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1 && e.key !== ' ')
          ) {
            e.preventDefault();
            e.stopPropagation();
            lanzar(e.currentTarget, e.key.length === 1 ? e.key : '');
            return;
          }
          onKeyDown?.(e);
        }}
      >
        <span>{texto}</span>
        <ListFilter size={14} strokeWidth={1.75} aria-hidden />
      </button>
      {ventana && (
        <Ventana
          {...ventana}
          cerrar={() => abrir(null)}
          elegir={(i) => {
            const c = campo.current!;
            const op = c.options[i];
            if (!op || op.value !== ventana.opciones[i].valor || op.matches(':disabled') || c.disabled) {
              abrir(null);
              return;
            }
            abrir(null);
            if (c.selectedIndex !== i) {
              c.selectedIndex = i;
              c.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }}
        />
      )}
    </>
  );
});
