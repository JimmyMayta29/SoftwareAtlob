import React from 'react';
import { Plus, Edit3, Ban, Printer, Download, RefreshCw } from 'lucide-react';

export interface AccionBarraLocal {
  id: string;
  label: string;
  icono?: React.ComponentType<any>;
  primario?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export interface BarraHerramientasLocalProps {
  tituloModulo?: string;
  titulo?: string;
  subtitulo?: string;
  onNuevo?: () => void;
  labelNuevo?: string;
  onEditar?: () => void;
  onAnular?: () => void;
  onImprimir?: () => void;
  onExportar?: () => void;
  labelExportar?: string;
  onRefrescar?: () => void;
  deshabilitarEscritura?: boolean;
  motivoDeshabilitado?: string;
  accionesExtra?: React.ReactNode;
  derecha?: React.ReactNode;
  acciones?: AccionBarraLocal[];
}

export const BarraHerramientasLocal: React.FC<BarraHerramientasLocalProps> = ({
  tituloModulo,
  titulo,
  subtitulo,
  onNuevo,
  labelNuevo = 'Nuevo [Ins]',
  onEditar,
  onAnular,
  onImprimir,
  onExportar,
  labelExportar = 'Exportar TXT/CSV',
  onRefrescar,
  deshabilitarEscritura = false,
  motivoDeshabilitado = 'No disponible para el rol o estado del período actual',
  accionesExtra,
  derecha,
  acciones = [],
}) => {
  const tituloMostrar = tituloModulo || titulo || '';

  const yaTienePrimarioEnAcciones = acciones.some((a) => a.primario);
  let primerPrimarioUsado = false;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#FFFFFF] border-b border-black/[0.08] mb-3">
      <div className="flex items-baseline gap-2.5 min-w-0">
        <h2 className="text-[14px] font-medium tracking-[-0.01em] text-[#1D1D1F] truncate">{tituloMostrar}</h2>
        {subtitulo && (
          <span className="text-[11.5px] text-[#6E6E73] font-normal truncate">
            {subtitulo}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {acciones.map((acc) => {
          const Icono = acc.icono;
          const esPrimarioEfectivo = Boolean(acc.primario && !primerPrimarioUsado);
          if (esPrimarioEfectivo) primerPrimarioUsado = true;
          return (
            <button
              key={acc.id}
              type="button"
              disabled={acc.disabled || (acc.primario && deshabilitarEscritura)}
              onClick={acc.onClick}
              className={`py-2 px-3 text-[12px] inline-flex items-center gap-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                esPrimarioEfectivo
                  ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] font-medium border border-transparent'
                  : 'bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] font-normal border border-black/[0.10]'
              }`}
            >
              {Icono && <Icono className="w-3.5 h-3.5 opacity-80" strokeWidth={1.6} />}
              <span>{acc.label}</span>
            </button>
          );
        })}

        {onNuevo && (
          <button
            type="button"
            onClick={onNuevo}
            disabled={deshabilitarEscritura}
            title={deshabilitarEscritura ? motivoDeshabilitado : labelNuevo}
            className={`py-2 px-3.5 text-[12px] inline-flex items-center gap-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              !yaTienePrimarioEnAcciones
                ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] font-medium border border-transparent'
                : 'bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] font-normal border border-black/[0.10]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>{labelNuevo}</span>
          </button>
        )}

        {onEditar && (
          <button
            type="button"
            onClick={onEditar}
            disabled={deshabilitarEscritura}
            title={deshabilitarEscritura ? motivoDeshabilitado : 'Editar registro seleccionado'}
            className="py-2 px-3 bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] text-[12px] font-normal inline-flex items-center gap-1.5 border border-black/[0.10] rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>Editar</span>
          </button>
        )}

        {onAnular && (
          <button
            type="button"
            onClick={onAnular}
            disabled={deshabilitarEscritura}
            title={deshabilitarEscritura ? motivoDeshabilitado : 'Anular registro'}
            className="py-2 px-3 bg-transparent hover:bg-red-500/[0.06] text-red-700 text-[12px] font-normal inline-flex items-center gap-1.5 border border-black/[0.10] rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Ban className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Anular</span>
          </button>
        )}

        {onImprimir && (
          <button
            type="button"
            onClick={onImprimir}
            title="Imprimir / Vista previa PDF"
            className="py-2 px-3 bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] text-[12px] font-normal inline-flex items-center gap-1.5 border border-black/[0.10] rounded-md transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>Imprimir</span>
          </button>
        )}

        {onExportar && (
          <button
            type="button"
            onClick={onExportar}
            title={labelExportar}
            className="py-2 px-3 bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] text-[12px] font-normal inline-flex items-center gap-1.5 border border-black/[0.10] rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>{labelExportar}</span>
          </button>
        )}

        {onRefrescar && (
          <button
            type="button"
            onClick={onRefrescar}
            title="Actualizar vista"
            aria-label="Actualizar vista"
            className="p-2 bg-transparent hover:bg-black/[0.04] text-[#6E6E73] hover:text-[#1D1D1F] text-[12px] inline-flex items-center justify-center border border-black/[0.10] rounded-md transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
        )}

        {accionesExtra}
        {derecha}
      </div>
    </div>
  );
};
