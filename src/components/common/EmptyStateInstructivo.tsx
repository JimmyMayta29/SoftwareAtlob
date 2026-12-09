import React from 'react';
import { FolderOpen, Plus, Upload, FileSpreadsheet, HelpCircle } from 'lucide-react';

export interface ChecklistItem {
  titulo: string;
  cumplido: boolean;
  descripcion?: string;
}

export interface EmptyStateInstructivoProps {
  titulo: string;
  descripcion: string;
  moduloNombre: string;
  checklist?: ChecklistItem[];
  onRegistrarNuevo?: () => void;
  textoRegistrar?: string;
  onImportarCsv?: () => void;
  textoImportar?: string;
  onCargarPlantilla?: () => void;
  textoPlantilla?: string;
  onVerGuia?: () => void;
  icono?: React.ReactNode;
}

export const EmptyStateInstructivo: React.FC<EmptyStateInstructivoProps> = ({
  titulo,
  descripcion,
  moduloNombre,
  checklist = [],
  onRegistrarNuevo,
  textoRegistrar = 'Registrar Primera Operación',
  onImportarCsv,
  textoImportar = 'Importar desde hoja de cálculo / CSV',
  onCargarPlantilla,
  textoPlantilla = 'Cargar desde Plantilla Oficial',
  onVerGuia,
  icono
}) => {
  return (
    <div className="bg-white rounded-lg border border-black/[0.08] p-4 text-center max-w-xl mx-auto my-4">
      <div className="w-9 h-9 mx-auto mb-2 rounded-lg bg-black/[0.03] flex items-center justify-center text-[#6E6E73]">
        {icono || <FolderOpen className="w-6 h-6" strokeWidth={1.5} />}
      </div>

      <h3 className="text-[14px] font-medium text-[#1D1D1F] mb-1">
        {titulo}
      </h3>
      <details className="mb-3 text-left text-[12px] text-[#6E6E73]">
        <summary className="cursor-pointer text-center">Ayuda</summary>
        <p className="mt-2">{descripcion}</p>
        {checklist.length > 0 && <ul className="mt-2 space-y-1">
          {checklist.map((item,idx)=><li key={idx}>{item.titulo}{item.descripcion && `: ${item.descripcion}`}</li>)}
        </ul>}
      </details>

      {/* Botones de acción directa: 1 primario + resto ghost */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {onRegistrarNuevo && (
          <button
            type="button"
            onClick={onRegistrarNuevo}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1D1D1F] hover:bg-[#323236] text-white text-[12.5px] font-medium rounded-md transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{textoRegistrar}</span>
          </button>
        )}

        {onImportarCsv && (
          <button
            type="button"
            onClick={onImportarCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[12.5px] font-normal rounded-md transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#6E6E73]" />
            <span>{textoImportar}</span>
          </button>
        )}

        {onCargarPlantilla && (
          <button
            type="button"
            onClick={onCargarPlantilla}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[12.5px] font-normal rounded-md transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#6E6E73]" />
            <span>{textoPlantilla}</span>
          </button>
        )}

        {onVerGuia && (
          <button
            type="button"
            onClick={onVerGuia}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[#6E6E73] hover:text-[#1D1D1F] text-[12px] font-normal rounded-md transition-colors cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Guía Rápida</span>
          </button>
        )}
      </div>
    </div>
  );
};
