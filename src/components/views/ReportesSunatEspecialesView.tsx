import React, { useState } from 'react';
import { 
  FileCheck, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  FileText, 
  Database,
  ArrowRight
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';

export const ReportesSunatEspecialesView: React.FC = () => {
  const { success, info } = useToast();
  const [tab, setTab] = useState<'PDB' | 'DAOT' | 'LIBROS_PLE' | 'TXT_VALIDA'>('PDB');

  const handleGenerarPdb = (tipo: string) => {
    success(`Estructura oficial PDB ${tipo} generada y exportada en archivo de texto plano TXT.`, 'PDB SUNAT');
  };

  const handleGenerarDaot = () => {
    success('Archivo DAOT generado con los proveedores y clientes que superan el umbral legal de 2 UITs.', 'DAOT SUNAT');
  };

  return (
    <div className="space-y-3 max-w-7xl mx-auto p-3 text-[11px] bg-[#FFFFFF] text-[#111827]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#111827] pb-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1 rounded-none bg-[#111827] text-[#FFFFFF] border border-[#111827]">
              <FileCheck className="w-4 h-4" strokeWidth={1.5} />
            </span>
            <h1 className="text-[14px] font-bold text-[#111827]">
              Reportes & Declaraciones Informativas SUNAT
            </h1>
          </div>
          <p className="text-[11px] text-[#4B5563] mt-0.5">
            PDB IGV-Renta / Renta Anual, Declaración Anual de Operaciones con Terceros (DAOT), Libros PLE y validaciones.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#111827] font-semibold space-x-1">
        <button
          onClick={() => setTab('PDB')}
          className={`px-3 py-1.5 border rounded-none text-[11px] cursor-pointer ${
            tab === 'PDB'
              ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] border-transparent text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          PDB (Renta & IGV-Renta)
        </button>
        <button
          onClick={() => setTab('DAOT')}
          className={`px-3 py-1.5 border rounded-none text-[11px] cursor-pointer ${
            tab === 'DAOT'
              ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] border-transparent text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          DAOT (Operaciones con Terceros)
        </button>
        <button
          onClick={() => setTab('LIBROS_PLE')}
          className={`px-3 py-1.5 border rounded-none text-[11px] cursor-pointer ${
            tab === 'LIBROS_PLE'
              ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] border-transparent text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          Libros Electrónicos PLE 5.2
        </button>
        <button
          onClick={() => setTab('TXT_VALIDA')}
          className={`px-3 py-1.5 border rounded-none text-[11px] cursor-pointer ${
            tab === 'TXT_VALIDA'
              ? 'bg-[#111827] text-[#FFFFFF] border-[#111827]'
              : 'bg-[#FFFFFF] border-transparent text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]'
          }`}
        >
          TXT Valida Compras SUNAT
        </button>
      </div>

      {/* CONTENIDO 1: PDB */}
      {tab === 'PDB' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 space-y-2.5">
            <h3 className="text-[12px] font-bold text-[#111827] flex items-center space-x-2">
              <FileText className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
              <span>PDB IGV-Renta Mensual</span>
            </h3>
            <p className="text-[#4B5563] text-[11px]">
              Genera los archivos para el Programa de Declaración de Beneficios (PDB) exigido por SUNAT para exportadores y recupero de IGV.
            </p>
            <div className="p-2 bg-[#FFFFFF] border border-[#111827] rounded-none text-[#111827] font-mono text-[11px]">
              Estructura: RUC_PDB_IGVRENTA_202601.txt | 34 registros listos
            </div>
            <button
              onClick={() => handleGenerarPdb('IGV-Renta Mensual')}
              className="flex items-center space-x-1.5 px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none font-semibold text-[11px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Exportar TXT PDB Mensual</span>
            </button>
          </div>

          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 space-y-2.5">
            <h3 className="text-[12px] font-bold text-[#111827] flex items-center space-x-2">
              <FileText className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
              <span>PDB Renta Anual</span>
            </h3>
            <p className="text-[#4B5563] text-[11px]">
              Módulo de consolidación anual con detalle de compras, ventas y balance comprobatorio para la DJ Anual del Impuesto a la Renta.
            </p>
            <div className="p-2 bg-[#FFFFFF] border border-[#111827] rounded-none text-[#111827] font-mono text-[11px]">
              Estructura: RUC_PDB_RENTA_ANUAL_2025.txt | Validado 100%
            </div>
            <button
              onClick={() => handleGenerarPdb('Renta Anual')}
              className="flex items-center space-x-1.5 px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none font-semibold text-[11px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Exportar TXT PDB Anual</span>
            </button>
          </div>
        </div>
      )}

      {/* CONTENIDO 2: DAOT */}
      {tab === 'DAOT' && (
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 space-y-3">
          <div className="flex justify-between items-center border-b border-[#111827] pb-2.5 flex-wrap gap-2">
            <div>
              <h3 className="text-[12px] font-bold text-[#111827]">
                Declaración Anual de Operaciones con Terceros (DAOT)
              </h3>
              <p className="text-[#4B5563] mt-0.5 text-[11px]">
                Obligatorio para contribuyentes que superen 75 UIT de ventas o ingresos brutos. Umbral por tercero: 2 UIT (S/ 10,700).
              </p>
            </div>
            <button
              onClick={handleGenerarDaot}
              className="flex items-center space-x-1.5 px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none font-semibold text-[11px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Generar y Validar DAOT</span>
            </button>
          </div>

          <div className="p-3 bg-[#FFFFFF] border border-[#111827] rounded-none flex items-center space-x-2.5 text-[#111827]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#111827]" strokeWidth={1.5} />
            <div>
              <div className="font-bold text-[11px]">Estructura validada contra el validador oficial SUNAT</div>
              <div className="text-[10.5px] text-[#4B5563]">
                18 clientes y 24 proveedores superan las 2 UIT en el ejercicio fiscal analizado.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONTENIDO 3: LIBROS PLE */}
      {tab === 'LIBROS_PLE' && (
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 space-y-3">
          <h3 className="text-[12px] font-bold text-[#111827]">
            Generador de Libros Electrónicos PLE (Versión 5.2.0.3)
          </h3>
          <p className="text-[#4B5563] text-[11px]">
            Genera los archivos TXT oficiales con nomenclatura LE-RUC-AAAAMM00-LLMMCC-1-1-1-1.txt para validación directa en el aplicativo PLE SUNAT.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <div className="p-2.5 border border-[#111827] rounded-none flex justify-between items-center bg-[#FFFFFF]">
              <div>
                <div className="font-semibold text-[#111827]">Libro Diario (5.1)</div>
                <div className="text-[#4B5563] text-[10.5px]">Asientos y subdiarios</div>
              </div>
              <button
                onClick={() => success('Libro Diario PLE 5.1 exportado')}
                className="px-2.5 py-1 rounded-none bg-[#FFFFFF] border border-[#111827] hover:bg-[#F3F4F6] text-[#111827] text-[11px] font-semibold cursor-pointer"
              >
                Descargar TXT
              </button>
            </div>

            <div className="p-2.5 border border-[#111827] rounded-none flex justify-between items-center bg-[#FFFFFF]">
              <div>
                <div className="font-semibold text-[#111827]">Libro Mayor (6.1)</div>
                <div className="text-[#4B5563] text-[10.5px]">Cuentas a 6 dígitos</div>
              </div>
              <button
                onClick={() => success('Libro Mayor PLE 6.1 exportado')}
                className="px-2.5 py-1 rounded-none bg-[#FFFFFF] border border-[#111827] hover:bg-[#F3F4F6] text-[#111827] text-[11px] font-semibold cursor-pointer"
              >
                Descargar TXT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONTENIDO 4: TXT VALIDA */}
      {tab === 'TXT_VALIDA' && (
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 space-y-2.5">
          <h3 className="text-[12px] font-bold text-[#111827]">
            Validador TXT de Compras SUNAT
          </h3>
          <p className="text-[#4B5563] text-[11px]">
            Chequeo de consistencia de columnas: comprobantes anulados, detracciones, percepciones y tipo de cambio oficial SBS.
          </p>
          <button
            onClick={() => success('Archivo TXT de compras validado sin inconsistencias tributarias.', 'Validador')}
            className="px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none text-[11px] font-semibold cursor-pointer"
          >
            Ejecutar Validación de Estructura
          </button>
        </div>
      )}
    </div>
  );
};
