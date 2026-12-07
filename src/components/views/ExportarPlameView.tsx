import React, { useState } from 'react';
import { Download, CheckCircle2, AlertTriangle, ShieldCheck, FileArchive, Eye } from 'lucide-react';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import {
  useCalcularPlanilla,
  useValidarPlame,
  useExportarPlame
} from '../../hooks/useTesoreriaPlanilla';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';

interface ArchivoPlameFila {
  extension: string;
  estructura: string;
  descripcionAnexo3: string;
  nomenclatura: string;
  contenido: string;
  lineas: number;
}

export const ExportarPlameView: React.FC = () => {
  const { empresaActiva, periodo: ctxPeriodo } = useEmpresaPeriodo();
  const empresaId = empresaActiva?.id || '00000000-0000-0000-0000-000000000001';
  const ruc = empresaActiva?.ruc || '20601234567';
  const [periodo, setPeriodo] = useState(ctxPeriodo || '2026-09');
  const { success, error } = useToast();

  const calcularPlanillaMutation = useCalcularPlanilla(empresaId);
  const validarPlameMutation = useValidarPlame(empresaId);
  const exportarPlameMutation = useExportarPlame(empresaId);

  const [validacionResult, setValidacionResult] = useState<any | null>(null);
  const [exportResult, setExportResult] = useState<any | null>(null);
  const [archivoPreview, setArchivoPreview] = useState<ArchivoPlameFila | null>(null);

  const handleValidarYGenerarPlame = async () => {
    try {
      const planilla: any = await calcularPlanillaMutation.mutateAsync({
        periodoId: `per-${periodo}`,
        mes: periodo
      });
      const val = await validarPlameMutation.mutateAsync(planilla.id);
      setValidacionResult(val);
      const exp = await exportarPlameMutation.mutateAsync(planilla.id);
      setExportResult(exp);
      success(
        `Estructura PLAME (${periodo}) validada y generada (.jor, .snl, .rem, .4ta, .toc).`,
        'Validador PLAME OK'
      );
    } catch (err: any) {
      error(err?.response?.data?.error || err.message || 'Error al validar o exportar PLAME', 'Error PLAME');
    }
  };

  const perCompacto = periodo.replace('-', '');
  const baseName = exportResult?.nombreBase || `0601${perCompacto}${ruc}`;

  const construirFilasArchivos = (): ArchivoPlameFila[] => {
    const getTxt = (val: any): string => (typeof val === 'string' ? val : val?.contenido || '');
    const remTxt = getTxt(exportResult?.archivos?.rem);
    const jorTxt = getTxt(exportResult?.archivos?.jor);
    const snlTxt = getTxt(exportResult?.archivos?.snl);
    const tocTxt = getTxt(exportResult?.archivos?.toc);
    const cuartaTxt = getTxt(exportResult?.archivos?.['4ta'] ?? exportResult?.archivos?.cuarta);

    const contarLineas = (txt: string) =>
      txt
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean).length;

    return [
      {
        extension: '.jor',
        estructura: 'Estructura 14 — Datos de la Jornada Laboral por Trabajador',
        descripcionAnexo3:
          'Tipo Doc | N° Doc | Horas ordinarias | Minutos ordinarios | Horas sobretiempo (25%+35%) | Minutos sobretiempo |',
        nomenclatura: `${baseName}.jor`,
        contenido: jorTxt,
        lineas: contarLineas(jorTxt)
      },
      {
        extension: '.snl',
        estructura: 'Estructura 15 — Subsidios y Otros Días No Laborados',
        descripcionAnexo3:
          'Tipo Doc | N° Doc | Tipo Suspensión Relación Laboral (Tabla 21: 07 Falta no justificada / 05 Licencia SGH) | N° Días |',
        nomenclatura: `${baseName}.snl`,
        contenido: snlTxt,
        lineas: contarLineas(snlTxt)
      },
      {
        extension: '.rem',
        estructura: 'Estructura 18 — Detalle de Ingresos, Tributos, Descuentos y Aportes',
        descripcionAnexo3:
          'Tipo Doc | N° Doc | Cód. Concepto Tabla 22 (0121, 0201, 0105, 0106, 0601, 0605, 0606, 0607, 0608, 0705, 0804) | Monto Devengado | Monto Pagado/Descontado |',
        nomenclatura: `${baseName}.rem`,
        contenido: remTxt,
        lineas: contarLineas(remTxt)
      },
      {
        extension: '.4ta',
        estructura: 'Estructura 20 — Prestadores de Servicios de Cuarta Categoría (Comprobantes)',
        descripcionAnexo3:
          'Tipo Doc | N° Doc | Tipo Comprobante (02=RxH) | Serie | Número | Monto Bruto | Retención 8% | Fecha Emisión | Fecha Pago |',
        nomenclatura: `${baseName}.4ta`,
        contenido: cuartaTxt,
        lineas: contarLineas(cuartaTxt)
      },
      {
        extension: '.toc',
        estructura: 'Estructura 26 — Trabajador: Otras Condiciones y Tasas de Aseguramiento',
        descripcionAnexo3:
          'Tipo Doc | N° Doc | Ind. Asegura tu Pensión | Ind. +Vida | Ind. SCTR Salud | Ind. SCTR Pensión |',
        nomenclatura: `${baseName}.toc`,
        contenido: tocTxt,
        lineas: contarLineas(tocTxt)
      }
    ];
  };

  const filas = construirFilasArchivos();

  const descargarArchivoPlano = (item: ArchivoPlameFila) => {
    const blob = new Blob([item.contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.nomenclatura;
    a.click();
    URL.revokeObjectURL(url);
    success(`Archivo ${item.nomenclatura} descargado.`, 'Exportación PLAME');
  };

  const descargarZipCompleto = () => {
    if (!exportResult?.zipBase64) return;
    const byteChars = atob(exportResult.zipBase64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportResult.nombreArchivoZip || `${baseName}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    success(`Paquete ${exportResult.nombreArchivoZip || `${baseName}.zip`} descargado.`, 'ZIP PLAME');
  };

  const columnas: ColumnaTablaDensa<ArchivoPlameFila>[] = [
    {
      key: 'extension',
      header: 'Ext.',
      width: '65px',
      align: 'center',
      render: (r) => <span className="font-mono font-bold text-[#1D1D1F]">{r.extension}</span>
    },
    {
      key: 'estructura',
      header: 'Estructura Oficial Anexo 3 PLAME (R.S. 183-2011/SUNAT)',
      width: '310px',
      render: (r) => <span className="font-bold text-[#1D1D1F]">{r.estructura}</span>
    },
    {
      key: 'descripcionAnexo3',
      header: 'Layout de Campos Separados por Pipe (|)',
      render: (r) => <span className="text-[11px] text-[#6E6E73]">{r.descripcionAnexo3}</span>
    },
    {
      key: 'lineas',
      header: 'Registros',
      width: '75px',
      align: 'center',
      render: (r) => <span className="font-mono font-bold tabular-nums text-[#1D1D1F]">{r.lineas}</span>
    },
    {
      key: 'nomenclatura',
      header: 'Nomenclatura PDT 0601',
      width: '205px',
      render: (r) => <span className="font-mono font-bold text-[#1D1D1F]">{r.nomenclatura}</span>
    },
    {
      key: 'accion',
      header: 'Acciones',
      width: '155px',
      align: 'center',
      render: (r) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            disabled={!exportResult}
            onClick={() => setArchivoPreview(r)}
            className="h-7 px-2 text-[11px] font-semibold border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-black/[0.04] disabled:opacity-40 rounded-md inline-flex items-center gap-0.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <Eye className="w-3 h-3 text-[#1D1D1F]" strokeWidth={1.5} />
            Ver
          </button>
          <button
            type="button"
            disabled={!exportResult}
            onClick={() => descargarArchivoPlano(r)}
            className="h-7 px-2 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold rounded-md inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3 h-3" strokeWidth={1.5} />
            TXT
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Exportador Oficial de Archivos PDT PLAME (Formulario Virtual 0601)"
        subtitulo="Generación de archivos .jor, .snl, .rem, .4ta y .toc con Validador de Estructura Previo conforme al Anexo 3 R.M. N° 121-2011-TR y R.S. N° 016-2022/SUNAT"
        derecha={
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-[#1D1D1F]">Período:</label>
            <input
              type="month"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              className="h-8 px-2.5 font-mono text-[11px] border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] rounded-md"
            />
          </div>
        }
        acciones={[
          {
            id: 'validar-plame',
            label: 'Validar Estructura y Generar Archivos PLAME',
            icono: ShieldCheck,
            primario: true,
            onClick: handleValidarYGenerarPlame
          },
          ...(exportResult
            ? [
                {
                  id: 'descargar-zip',
                  label: `Descargar Paquete ${baseName}.zip`,
                  icono: FileArchive,
                  onClick: descargarZipCompleto
                }
              ]
            : [])
        ]}
      />

      {/* Panel del Validador de Estructura Previo */}
      {validacionResult && (
        <div
          className={`mx-3 mt-2 p-2.5 border bg-[#FFFFFF] text-[11px] rounded-md ${
            validacionResult.esValido
              ? 'border-black/[0.10] text-[#1D1D1F]'
              : 'border-[#B91C1C] text-[#B91C1C]'
          }`}
        >
          <div className="flex items-center justify-between font-bold">
            <div className="flex items-center gap-1.5">
              {validacionResult.esValido ? (
                <CheckCircle2 className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#B91C1C]" strokeWidth={1.5} />
              )}
              <span>
                VALIDADOR DE ESTRUCTURA PREVIO PLAME:{' '}
                {validacionResult.esValido ? 'CONFORME (0 ERRORES CRÍTICOS)' : 'OBSERVADO'}
              </span>
            </div>
            <span className="font-mono tabular-nums">
              Trabajadores procesados: {validacionResult.resumen?.trabajadoresProcesados || 0} | Advertencias:{' '}
              {validacionResult.advertencias?.length || 0}
            </span>
          </div>
          {validacionResult.errores?.length > 0 && (
            <ul className="list-disc pl-5 mt-1 text-[#B91C1C]">
              {validacionResult.errores.map((e: string, idx: number) => (
                <li key={idx}>{e}</li>
              ))}
            </ul>
          )}
          {validacionResult.advertencias?.length > 0 && (
            <ul className="list-disc pl-5 mt-1 text-[#6E6E73]">
              {validacionResult.advertencias.map((w: string, idx: number) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex-1 p-3 overflow-hidden flex flex-col gap-3">
        <TablaDensa columnas={columnas} datos={filas} rowKey={(r) => r.extension} />

        {/* Nota de supuestos normativos verificados */}
        <div className="p-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] rounded-md">
          <strong>Especificación técnica y supuestos verificados (Anexo 3 R.S. 183-2011/SUNAT y modificatorias):</strong>{' '}
          <span className="text-[#6E6E73]">
            Nomenclatura oficial <code className="font-mono text-[#1D1D1F]">0601AAAAMMRUC.ext</code>; separador de campos pipe (<code className="font-mono text-[#1D1D1F]">|</code>) con pipe final obligatorio y salto de línea CRLF; códigos de catálogo Tabla 22 (0121 Básico, 0201 Asig. Familiar, 0105/0106 Horas Extras 25%/35%, 0601/0606/0608 AFP, 0607 ONP, 0605 Renta 5ta, 0804 EsSalud). El exportador de T-Registro (altas, bajas y modificaciones) opera en módulo separado.
          </span>
        </div>
      </div>

      <VentanaModal
        abierto={Boolean(archivoPreview)}
        onCerrar={() => setArchivoPreview(null)}
        titulo={`Contenido Plano — ${archivoPreview?.nomenclatura || ''}`}
        ancho="lg"
        footer={
          <button
            type="button"
            onClick={() => setArchivoPreview(null)}
            className="h-8 px-2.5 text-[11px] font-semibold border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-black/[0.04] rounded-md cursor-pointer"
          >
            Cerrar
          </button>
        }
      >
        {archivoPreview && (
          <pre className="p-3 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] font-mono text-[11px] overflow-auto max-h-80 rounded-md">
            {archivoPreview.contenido || '(Archivo sin registros en el período seleccionado)'}
          </pre>
        )}
      </VentanaModal>
    </div>
  );
};
