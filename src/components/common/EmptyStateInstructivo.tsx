import React from 'react';
import { 
  FolderOpen, 
  Plus, 
  Upload, 
  FileSpreadsheet, 
  HelpCircle, 
  CheckCircle2, 
  AlertCircle 
} from 'lucide-react';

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
    <div className="bg-white rounded-xl border border-black/[0.08] p-8 text-center max-w-2xl mx-auto my-6">
      <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-black/[0.03] border border-black/[0.06] flex items-center justify-center text-[#6E6E73]">
        {icono || <FolderOpen className="w-6 h-6" strokeWidth={1.5} />}
      </div>

      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-black/[0.04] text-[#6E6E73] mb-2">
        <span>Módulo: {moduloNombre}</span>
      </div>

      <h3 className="text-[16px] font-medium tracking-[-0.01em] text-[#1D1D1F] mb-2">
        {titulo}
      </h3>
      <p className="text-[13px] text-[#6E6E73] max-w-lg mx-auto mb-6 leading-relaxed">
        {descripcion}
      </p>

      {/* Checklist de requisitos previos si existe */}
      {checklist.length > 0 && (
        <div className="mb-6 p-4 bg-[#F7F7F8] border border-black/[0.06] rounded-lg text-left">
          <p className="text-[11px] font-medium text-[#6E6E73] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            Checklist de requisitos previos para {moduloNombre}
          </p>
          <ul className="space-y-2 text-[12px] text-[#6E6E73]">
            {checklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    item.cumplido ? 'text-emerald-600' : 'text-black/20'
                  }`} 
                />
                <div>
                  <span className={`font-medium ${item.cumplido ? 'text-[#1D1D1F] line-through opacity-70' : 'text-[#1D1D1F]'}`}>
                    {item.titulo}
                  </span>
                  {item.descripcion && (
                    <p className="text-[11.5px] text-[#6E6E73] mt-0.5">{item.descripcion}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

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
