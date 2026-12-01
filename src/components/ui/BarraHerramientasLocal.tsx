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

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#FFFFFF] border border-[#111827] rounded-none mb-2">
      <div className="flex items-center gap-2 min-w-0">
        <h2 className="text-[12px] font-bold text-[#111827] truncate">{tituloMostrar}</h2>
        {subtitulo && (
          <span className="text-[10.5px] text-[#4B5563] font-normal truncate">
            · {subtitulo}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {acciones.map((acc) => {
          const Icono = acc.icono;
          return (
            <button
              key={acc.id}
              type="button"
              disabled={acc.disabled || (acc.primario && deshabilitarEscritura)}
              onClick={acc.onClick}
              className={`h-6 px-2.5 text-[11px] font-semibold inline-flex items-center gap-1 border rounded-none cursor-pointer disabled:cursor-not-allowed ${
                acc.primario
                  ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] disabled:border-[#CBD5E1]'
                  : 'bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border-[#111827] disabled:bg-[#FFFFFF] disabled:text-[#9CA3AF] disabled:border-[#CBD5E1]'
              }`}
            >
              {Icono && <Icono className="w-3 h-3" strokeWidth={1.5} />}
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
            className="h-6 px-2.5 bg-[#111827] hover:bg-[#1F2937] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] text-[11px] font-semibold flex items-center gap-1 border border-[#111827] disabled:border-[#CBD5E1] cursor-pointer disabled:cursor-not-allowed rounded-none"
          >
            <Plus className="w-3 h-3" strokeWidth={1.5} />
            <span>{labelNuevo}</span>
          </button>
        )}

        {onEditar && (
          <button
            type="button"
            onClick={onEditar}
            disabled={deshabilitarEscritura}
            title={deshabilitarEscritura ? motivoDeshabilitado : 'Editar registro seleccionado'}
            className="h-6 px-2 bg-[#FFFFFF] hover:bg-[#F3F4F6] disabled:bg-[#FFFFFF] disabled:text-[#9CA3AF] text-[#111827] text-[11px] flex items-center gap-1 border border-[#111827] disabled:border-[#CBD5E1] cursor-pointer disabled:cursor-not-allowed rounded-none"
          >
            <Edit3 className="w-3 h-3" strokeWidth={1.5} />
            <span>Editar</span>
          </button>
        )}

        {onAnular && (
          <button
            type="button"
            onClick={onAnular}
            disabled={deshabilitarEscritura}
            title={deshabilitarEscritura ? motivoDeshabilitado : 'Anular registro'}
            className="h-6 px-2 bg-[#FFFFFF] hover:bg-[#FEF2F2] disabled:bg-[#FFFFFF] disabled:text-[#9CA3AF] text-[#B91C1C] text-[11px] flex items-center gap-1 border border-[#111827] disabled:border-[#CBD5E1] cursor-pointer disabled:cursor-not-allowed rounded-none"
          >
            <Ban className="w-3 h-3" strokeWidth={1.5} />
            <span>Anular</span>
          </button>
        )}

        {onImprimir && (
          <button
            type="button"
            onClick={onImprimir}
            title="Imprimir / Vista previa PDF"
            className="h-6 px-2 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] text-[11px] flex items-center gap-1 border border-[#111827] cursor-pointer rounded-none"
          >
            <Printer className="w-3 h-3" strokeWidth={1.5} />
            <span>Imprimir</span>
          </button>
        )}

        {onExportar && (
          <button
            type="button"
            onClick={onExportar}
            title={labelExportar}
            className="h-6 px-2 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] text-[11px] flex items-center gap-1 border border-[#111827] cursor-pointer rounded-none"
          >
            <Download className="w-3 h-3" strokeWidth={1.5} />
            <span>{labelExportar}</span>
          </button>
        )}

        {onRefrescar && (
          <button
            type="button"
            onClick={onRefrescar}
            title="Actualizar vista"
            className="h-6 px-2 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] text-[11px] flex items-center gap-1 border border-[#111827] cursor-pointer rounded-none"
          >
            <RefreshCw className="w-3 h-3" strokeWidth={1.5} />
          </button>
        )}

        {accionesExtra}
        {derecha}
      </div>
    </div>
  );
};
