import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, 
  Printer, 
  Download, 
  FileSpreadsheet, 
  FileText, 
  ChevronDown, 
  Check
} from 'lucide-react';
import { 
  EstandarReportDefinition,
  formatearImporteEstandar,
  formatearFechaHoraEmision24h
} from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { formatearMontoFinanciero } from '../../services/reports/formato_estandar/estadosFinancierosHelper';
import { useReportStyle } from '../../context/ReportStyleContext';

import {esFilaTotal,paginarReporte} from '../../services/reports/formato_estandar/filasReporte';
import {useExportacionReporte} from '../../hooks/useExportacionReporte';
interface VisorReporteModalProps {
  isOpen: boolean;
  onClose: () => void;
  definicion: EstandarReportDefinition;
  onExportarLegacyPdf?: () => void;
}

export const VisorReporteModal: React.FC<VisorReporteModalProps> = ({
  isOpen,
  onClose,
  definicion,
  onExportarLegacyPdf
}) => {
  const { 
    reportStyle, 
    mostrarFechaHoraImpresion, 
    setMostrarFechaHoraImpresion 
  } = useReportStyle();

  const [dropdownExportarOpen, setDropdownExportarOpen] = useState(false);
  const [pagina,setPagina]=useState(1);
  const paginado=useMemo(()=>paginarReporte(definicion,pagina),[definicion,pagina]);
  const exportacion=useExportacionReporte(definicion.empresa.ruc+':'+definicion.empresa.periodo+':'+isOpen);
  useEffect(()=>setPagina(1),[isOpen,definicion]);

  useEffect(() => {
    if (!isOpen) {setDropdownExportarOpen(false);return;}
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[data-exportar-reporte][open]')) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const exportar=(formato:'pdf'|'xlsx')=>{
    const nombre=definicion.titulo.replace(/\*/g,'').trim().replace(/\s+/g,'_')+'_'+definicion.empresa.ruc+'_'+definicion.empresa.periodo.replace(/[^0-9]/g,'')+'.'+formato;
    setDropdownExportarOpen(false);void exportacion.descargar({tipo:'reporte',formato,definicion:{...definicion,mostrarFechaHoraImpresion}},nombre);
  };
  const handleDescargarPdf=()=>exportar('pdf');
  const handleDescargarHojaCalculo=()=>exportar('xlsx');

  const handlePrint = () => {
    setDropdownExportarOpen(false);
    window.print();
  };

  const tituloLimpio = definicion.titulo.replace(/\*/g, '').trim().toUpperCase();
  const firstSumIdx = definicion.columnas.findIndex((c) => c.isNumeric && c.sumar);
  const esPortrait = definicion.orientacion === 'portrait';
  const ff = definicion.formatoFinanciero;
  const colorTextoFf = reportStyle === 'actual' ? 'text-[#0F172A]' : 'text-black';
  const borderColorFf = reportStyle === 'actual' ? 'border-[#0F172A]' : 'border-black';

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Vista previa de reporte ${tituloLimpio}`}
      className="ui-modal-overlay visor-reporte fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-2 sm:p-4 print:static print:p-0 print:bg-white"
    >
      <style>{`@media print { @page { size: A4 ${definicion.orientacion}; margin: 6mm; } }`}</style>
      <style>{`.reporte-documento,.reporte-documento *{font-family:"Arial Narrow",Arial,sans-serif!important;font-size:10pt!important;color:#000!important;background-color:#fff!important;border:0!important}.reporte-documento tbody tr{break-inside:avoid}.reporte-documento tbody td{white-space:nowrap!important}.reporte-documento td[data-descripcion]{overflow:hidden;text-overflow:ellipsis;max-width:var(--ancho-texto)}.reporte-documento th{text-align:center!important;border:.5pt solid #000!important}.reporte-documento [data-total] td{border-top:.5pt solid #000!important;border-bottom:1pt solid #000!important}.reporte-cabecera{display:block!important;text-align:center!important}.reporte-cabecera>div{text-align:center!important}`}</style>
      <div className="panel-visor-reporte bg-white rounded-xl shadow-2xl w-full max-w-[98vw] max-h-[calc(100dvh-1.5rem)] overflow-y-auto flex flex-col border border-black/[0.08] print:max-h-none print:overflow-visible print:border-none print:shadow-none print:rounded-none">
        {/* Barra Superior de Control sticky: siempre visible durante el scroll (No imprimible) */}
        <div className="print:hidden sticky top-0 z-30 shrink-0 flex flex-wrap items-center justify-between px-4 py-3 bg-white/95 backdrop-blur-md border-b border-black/[0.08] gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-medium px-2 py-1 rounded-md bg-black/[0.04] text-[#1D1D1F] shrink-0">
              Formato estándar
            </span>
            <span className="text-[11px] font-normal px-2 py-1 rounded-md border border-black/[0.08] text-[#6E6E73] shrink-0">
              {esPortrait ? 'A4 Vertical' : 'A4 Horizontal'}
            </span>
            <span className="text-[12.5px] font-medium text-[#1D1D1F] truncate max-w-md">
              {tituloLimpio} — {definicion.empresa.razonSocial}
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {/* Checkbox Fecha y Hora */}
            <label className="flex items-center gap-1.5 px-2.5 py-2 rounded-md border border-black/[0.08] text-[12px] font-normal text-[#1D1D1F] hover:bg-black/[0.03] transition-colors cursor-pointer">
              <input
                type="checkbox"
                checked={mostrarFechaHoraImpresion}
                onChange={(e) => setMostrarFechaHoraImpresion(e.target.checked)}
                className="accent-[#1D1D1F]"
              />
              <span>Fecha/Hora</span>
            </label>

            {/* Botón Primario Único 'Exportar PDF' con Menú Desplegable */}
            <div className="relative inline-block text-left">
              <div className="inline-flex rounded-md overflow-hidden">
                <button
                  type="button"
                  onClick={handleDescargarPdf} disabled={exportacion.generando}
                  className="px-3.5 py-2 bg-[#1D1D1F] hover:bg-[#323236] text-white text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Exportar a PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportacion.generando?'Generando…':'Exportar PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDropdownExportarOpen(!dropdownExportarOpen)}
                  aria-label="Más opciones de exportación"
                  className="px-2 py-2 bg-[#1D1D1F] hover:bg-[#323236] text-white text-[12px] border-l border-white/15 transition-colors cursor-pointer"
                  title="Más opciones de exportación"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              {dropdownExportarOpen && (
                <dialog data-exportar-reporte aria-label="Opciones de exportación"
                  ref={el=>{if(el&&!el.open)el.showModal()}}
                  onCancel={e=>{e.preventDefault();setDropdownExportarOpen(false)}}
                  onKeyDown={e=>{if(e.key==='Escape')e.stopPropagation()}}
                  onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)setDropdownExportarOpen(false)}}}
                  className="m-auto w-64 bg-white border rounded-lg shadow-lg p-2 text-[12px] backdrop:bg-black/30">
                  <div className="flex items-center justify-between p-2"><strong>Exportar reporte</strong>
                    <button type="button" aria-label="Cerrar opciones" onClick={()=>setDropdownExportarOpen(false)}><X size={15}/></button>
                  </div>
                  <button
                    type="button"
                    onClick={handleDescargarPdf} disabled={exportacion.generando}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-black/[0.03] cursor-pointer font-normal text-[#1D1D1F]"
                  >
                    <FileText className="w-4 h-4 text-[#6E6E73]" />
                    <span>Documento PDF (.pdf)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrint} disabled={!ff&&paginado.paginas>1} title={!ff&&paginado.paginas>1?"Descarga el PDF completo para imprimir todas las filas":undefined}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-black/[0.03] cursor-pointer font-normal text-[#1D1D1F] border-t border-black/[0.06]"
                  >
                    <Printer className="w-4 h-4 text-[#6E6E73]" />
                    <span>Imprimir</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDescargarHojaCalculo} disabled={exportacion.generando}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-black/[0.03] cursor-pointer font-normal text-[#1D1D1F] border-t border-black/[0.06]"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#6E6E73]" />
                    <span>Excel (.xlsx)</span>
                  </button>
                </dialog>
              )}
            </div>

            {/* Botón Cerrar siempre accesible */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar reporte"
              className="p-2 rounded-md border border-black/[0.08] bg-transparent text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] transition-colors cursor-pointer"
              title="Cerrar ventana [Esc]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {exportacion.generando&&<div role="status" className="px-4 py-2 flex justify-between items-center text-[12px]">Generando el archivo completo… <button onClick={exportacion.cancelar}>Cancelar generación</button></div>}
        {exportacion.error&&<p role="alert" className="px-4 py-2 text-red-700">{exportacion.error}</p>}
        {!ff&&paginado.paginas>1&&<nav aria-label="Páginas de la vista previa" className="px-4 py-2 text-[12px] flex flex-wrap items-center gap-3 print:hidden"><span>Filas {paginado.desde}–{paginado.hasta} de {paginado.cantidad.toLocaleString('es-PE')} · Página {paginado.pagina} de {paginado.paginas}</span><button disabled={paginado.pagina===1} onClick={()=>setPagina(1)}>Primera</button><button disabled={paginado.pagina===1} onClick={()=>setPagina(p=>p-1)}>Anterior</button><button disabled={paginado.pagina===paginado.paginas} onClick={()=>setPagina(p=>p+1)}>Siguiente</button><button disabled={paginado.pagina===paginado.paginas} onClick={()=>setPagina(paginado.paginas)}>Última</button><span className="text-slate-500">Las descargas incluyen todas las filas. Para imprimir todo, descarga el PDF.</span></nav>}

        {/* Hoja Imprimible (A4 Horizontal o Vertical Exacto) */}
        <div className="min-w-0 min-h-0 overflow-auto flex-1 p-4 sm:p-8 bg-[#F5F5F7] print:bg-white print:p-0 print:m-0 flex justify-center items-start reporte-imprimible">
          {ff ? (
            <div className={`reporte-documento min-w-0 bg-white ${colorTextoFf} w-full max-w-[210mm] shadow-lg print:shadow-none print:max-w-none px-7 py-6 sm:px-9 sm:py-8 border border-slate-300 print:border-none font-sans text-[10px] leading-snug select-text flex flex-col justify-between`}>
              <div>
                <div className="reporte-cabecera mb-4">
                  <div className="space-y-0.5">
                    <div className="text-[9px] text-slate-600 uppercase tracking-wide">
                      {definicion.empresa.razonSocial.toUpperCase()} · R.U.C.: <span className="font-mono">{definicion.empresa.ruc}</span>
                    </div>
                    <h1 className="font-bold text-[13px] tracking-tight pt-1">
                      {tituloLimpio}
                    </h1>
                    <div className="text-[10.5px] font-normal">
                      {ff.subtituloPeriodo}
                    </div>
                    <div className="text-[10.5px] font-bold">
                      {ff.subtituloMoneda}
                    </div>
                  </div>
                  {mostrarFechaHoraImpresion && (
                    <div className="text-right text-[8.5px] text-slate-500">
                      Emitido: {formatearFechaHoraEmision24h()}
                    </div>
                  )}
                </div>

                {ff.tipo === 'ESF' && ff.esf ? (
                  <div className="grid grid-cols-2 gap-6 items-stretch">
                    {/* Columna Activo */}
                    <div className="flex flex-col justify-between">
                      <table className="w-full border-collapse text-[9px]">
                        <thead>
                          <tr>
                            <th className="text-left font-bold py-1">Activo</th>
                            <th className="text-right font-bold py-1 w-20">{ff.anioActual}</th>
                            <th className="text-right font-bold py-1 w-20">{ff.anioAnterior}</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td colSpan={3} className="font-bold pt-1 pb-0.5">Activo Corriente</td>
                          </tr>
                          {ff.esf.activoCorriente.map((r) => (
                            <tr key={r.id}>
                              <td className="py-[1.5px] pr-2">{r.nombre}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.actual)}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.anterior)}</td>
                            </tr>
                          ))}
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total activos corrientes</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalActivoCorrienteActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalActivoCorrienteAnterior, { guionEnCero: true })}</td>
                          </tr>
                          <tr><td colSpan={3} className="h-4" /></tr>
                          <tr>
                            <td colSpan={3} className="font-bold pt-1 pb-0.5">Activo no corriente</td>
                          </tr>
                          {ff.esf.activoNoCorriente.map((r) => (
                            <tr key={r.id}>
                              <td className="py-[1.5px] pr-2">{r.nombre}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.actual)}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.anterior)}</td>
                            </tr>
                          ))}
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total activo no corriente</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalActivoNoCorrienteActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalActivoNoCorrienteAnterior, { guionEnCero: true })}</td>
                          </tr>
                        </tbody>
                      </table>
                      <table className="w-full border-collapse text-[9px] mt-2">
                        <tbody>
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total activo</td>
                            <td className={`py-1 text-right tabular-nums w-20 border-t border-b-[3px] border-double ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalActivoActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums w-20 border-t border-b-[3px] border-double ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalActivoAnterior, { guionEnCero: true })}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Columna Pasivo y Patrimonio */}
                    <div className="flex flex-col justify-between">
                      <table className="w-full border-collapse text-[9px]">
                        <thead>
                          <tr>
                            <th className="text-left font-bold py-1">Pasivo y Patrimonio</th>
                            <th className="text-right font-bold py-1 w-20">{ff.anioActual}</th>
                            <th className="text-right font-bold py-1 w-20">{ff.anioAnterior}</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td colSpan={3} className="font-bold pt-1 pb-0.5">Pasivo Corriente</td>
                          </tr>
                          {ff.esf.pasivoCorriente.map((r) => (
                            <tr key={r.id}>
                              <td className="py-[1.5px] pr-2">{r.nombre}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.actual)}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.anterior)}</td>
                            </tr>
                          ))}
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total pasivo corriente</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoCorrienteActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoCorrienteAnterior, { guionEnCero: true })}</td>
                          </tr>
                          <tr><td colSpan={3} className="h-3" /></tr>
                          <tr>
                            <td colSpan={3} className="font-bold pt-1 pb-0.5">Pasivo no corriente</td>
                          </tr>
                          {ff.esf.pasivoNoCorriente.map((r) => (
                            <tr key={r.id}>
                              <td className="py-[1.5px] pr-2">{r.nombre}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.actual)}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.anterior)}</td>
                            </tr>
                          ))}
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total pasivo no corriente</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoNoCorrienteActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoNoCorrienteAnterior, { guionEnCero: true })}</td>
                          </tr>
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total pasivo</td>
                            <td className={`py-1 text-right tabular-nums border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoAnterior, { guionEnCero: true })}</td>
                          </tr>
                          <tr><td colSpan={3} className="h-3" /></tr>
                          <tr>
                            <td colSpan={3} className="font-bold pt-1 pb-0.5">Patrimonio</td>
                          </tr>
                          {ff.esf.patrimonio.map((r) => (
                            <tr key={r.id}>
                              <td className="py-[1.5px] pr-2">{r.nombre}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.actual)}</td>
                              <td className="py-[1.5px] text-right tabular-nums">{formatearMontoFinanciero(r.anterior)}</td>
                            </tr>
                          ))}
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total Patrimonio</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPatrimonioActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums border-t border-b ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPatrimonioAnterior, { guionEnCero: true })}</td>
                          </tr>
                        </tbody>
                      </table>
                      <table className="w-full border-collapse text-[9px] mt-2">
                        <tbody>
                          <tr className="font-bold" data-total>
                            <td className="py-1 pr-2">Total pasivo y patrimonio</td>
                            <td className={`py-1 text-right tabular-nums w-20 border-t border-b-[3px] border-double ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoYPatrimonioActual, { esTotal: true })}</td>
                            <td className={`py-1 text-right tabular-nums w-20 border-t border-b-[3px] border-double ${borderColorFf}`}>{formatearMontoFinanciero(ff.esf.totalPasivoYPatrimonioAnterior, { guionEnCero: true })}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr>
                        <th className="text-left font-normal py-1" />
                        <th className={`text-right font-bold py-1 w-32 border-t border-b ${borderColorFf}`}>{ff.anioActual}</th>
                        <th className={`text-right font-bold py-1 w-32 border-t border-b ${borderColorFf}`}>{ff.anioAnterior}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(ff.er?.lineas || ff.efe?.lineas || []).map((l) => {
                        const esBold = l.tipo === 'seccion' || l.tipo === 'subtotal' || l.tipo === 'total';
                        const esTotalOStd = l.tipo === 'subtotal' || l.tipo === 'total';
                        const borderCell = l.tipo === 'total'
                          ? `border-t border-b-[3px] border-double ${borderColorFf}`
                          : l.tipo === 'subtotal' && l.lineaSuperior && l.lineaInferior
                          ? `border-t border-b ${borderColorFf}`
                          : l.tipo === 'subtotal' && l.lineaSuperior
                          ? `border-t ${borderColorFf}`
                          : l.lineaInferior
                          ? `border-b ${borderColorFf}`
                          : '';
                        return (
                          <tr key={l.id} data-total={esTotalOStd||undefined} className={esBold ? 'font-bold' : ''}>
                            <td className={`py-1 pr-4 ${l.tipo === 'seccion' ? 'pt-3 pb-1' : ''}`}>{l.concepto}</td>
                            <td className={`py-1 text-right tabular-nums ${borderCell}`}>
                              {l.tipo === 'seccion' ? '' : formatearMontoFinanciero(l.actual, { esTotal: esTotalOStd })}
                            </td>
                            <td className={`py-1 text-right tabular-nums ${borderCell}`}>
                              {l.tipo === 'seccion' ? '' : formatearMontoFinanciero(l.anterior, { esTotal: esTotalOStd })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

            </div>
          ) : (
          <div className={`reporte-documento min-w-0 bg-white text-black w-full ${esPortrait ? 'max-w-[210mm]' : definicion.columnas.length>16 ? 'max-w-[min(100%,110rem)]' : 'max-w-[297mm]'} shadow-lg print:shadow-none print:max-w-none p-5 sm:p-7 border border-slate-300 print:border-none font-sans font-light text-[10px] leading-tight select-text`}>
            
            {/* 1. Encabezado del reporte sin asteriscos */}
            <div className="reporte-cabecera space-y-1 mb-3 pb-2">
              {/* Izquierda */}
              <div className="space-y-0.5 text-left">
                <div className="font-normal text-xs text-black tracking-tight">
                  {definicion.empresa.razonSocial.toUpperCase()}
                </div>
                <div className="text-[10px]">
                  PERIODO {definicion.empresa.periodo}
                </div>
                <div className="text-[9px] text-slate-700">
                  {definicion.empresa.direccion}
                </div>
                <div className="text-[10px]">
                  R.U.C.: <span className="font-mono">{definicion.empresa.ruc}</span>
                </div>
              </div>

              {/* Centro: Título Centrado en Mayúsculas Sin Asteriscos */}
              <div className="text-center space-y-0.5">
                <h1 className="font-bold text-xs tracking-wider text-black">
                  {tituloLimpio}
                </h1>
                <div className="text-[10px] font-normal">
                  ({definicion.moneda.toUpperCase()})
                </div>
              </div>

              {/* Derecha (Fecha y hora opcional en 24h) */}
              <div className="text-right text-[9px] text-slate-600 space-y-0.5 min-w-[120px]">
                {mostrarFechaHoraImpresion && (
                  <div>
                    Emitido: {formatearFechaHoraEmision24h()}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Tabla del reporte */}
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left border-collapse font-light text-[9px] font-sans">
                {/* Cabecera */}
                <thead className={reportStyle === 'actual' ? 'bg-[#1E3A5F] text-white font-bold' : 'border-t-2 border-b-2 border-black font-normal text-black'}>
                  {/* Super Headers */}
                  {definicion.superHeaders && definicion.superHeaders.length > 0 && (
                    <tr className={reportStyle === 'actual' ? 'border-b border-[#2d5280] text-center' : 'border-b border-black font-normal text-center'}>
                      {definicion.superHeaders.map((sh, idx) => (
                        <th
                          key={idx}
                          colSpan={sh.colSpan}
                          className={`p-1 font-semibold ${reportStyle === 'actual' ? 'border-r border-[#2d5280] last:border-r-0' : 'border-r border-black last:border-r-0'}`}
                        >
                          {sh.label}
                        </th>
                      ))}
                    </tr>
                  )}

                  {/* Fila de Columnas */}
                  <tr className="font-semibold">
                    {definicion.columnas.map((col) => (
                      <th
                        key={col.id}
                        className={`p-1 ${reportStyle === 'actual' ? 'border-r border-[#2d5280] last:border-r-0' : 'border-r border-black last:border-r-0'} ${
                          col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>

                {/* Cuerpo de la tabla */}
                <tbody>
                  {paginado.definicion.grupos.map((grupo) => (
                    <React.Fragment key={grupo.grupoId}>
                      {/* Subtítulo de Grupo */}
                      {grupo.tituloGrupo && <tr>
                        <td
                          colSpan={definicion.columnas.length}
                          className="pt-2 pb-1 font-bold text-black text-left"
                        >
                          {grupo.tituloGrupo}
                        </td>
                      </tr>}

                      {/* Filas de datos del grupo */}
                      {grupo.filas.map((fila, fIdx) => (
                        <tr 
                          key={fIdx} data-total={esFilaTotal(fila)||undefined}
                          className={reportStyle === 'actual' ? (fIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white') : 'hover:bg-slate-50 print:hover:bg-white transition'}
                        >
                          {definicion.columnas.map((col) => {
                            const val = fila[col.id];
                            return (
                              <td
                                key={col.id}
                                title={col.isNumeric?undefined:String(val??'')}
                                data-descripcion={!col.isNumeric&&!/cuo|numero|fecha|voucher|codigo/i.test(col.id)?'':undefined}
                                style={{'--ancho-texto':(col.cellWidthPdf||45)+'mm'} as React.CSSProperties}
                                className={`px-1 py-0.5 whitespace-nowrap ${
                                  col.align === 'right'
                                    ? 'text-right font-mono'
                                    : col.align === 'center'
                                    ? 'text-center'
                                    : 'text-left'
                                }`}
                              >
                                {col.isNumeric ? formatearImporteEstandar(val) : (val ?? '')}
                              </td>
                            );
                          })}
                        </tr>
                      ))}

                      {/* Fila TOTALES del grupo */}
                      {Object.keys(grupo.totalesGrupo).length>0 && <tr className="font-bold" data-total>
                        {firstSumIdx > 0 ? (
                          <>
                            <td colSpan={firstSumIdx} className="px-1 py-1 text-right font-bold">
                              TOTALES:
                            </td>
                            {definicion.columnas.slice(firstSumIdx).map((col) => (
                              <td key={col.id} className="px-1 py-1 text-right font-mono font-bold">
                                {col.isNumeric && col.sumar ? formatearImporteEstandar(grupo.totalesGrupo[col.id]) : ''}
                              </td>
                            ))}
                          </>
                        ) : (
                          definicion.columnas.map((col, cIdx) => (
                            <td key={col.id} className={`px-1 py-1 font-bold ${cIdx === 0 ? 'text-left' : 'text-right font-mono'}`}>
                              {cIdx === 0 ? 'TOTALES:' : col.isNumeric && col.sumar ? formatearImporteEstandar(grupo.totalesGrupo[col.id]) : ''}
                            </td>
                          ))
                        )}
                      </tr>}
                    </React.Fragment>
                  ))}

                  {/* Fila TOTAL GENERAL final */}
                  {Object.keys(paginado.definicion.totalesGenerales).length>0&&<tr data-total className={`border-t border-black border-b-4 border-double border-black font-bold text-[9.5px] ${
                    reportStyle === 'actual' ? 'bg-slate-100' : ''
                  }`}>
                    {firstSumIdx > 0 ? (
                      <>
                        <td colSpan={firstSumIdx} className="px-1 py-1.5 text-right font-bold">
                          TOTAL GENERAL:
                        </td>
                        {definicion.columnas.slice(firstSumIdx).map((col) => (
                          <td key={col.id} className="px-1 py-1.5 text-right font-mono font-bold">
                            {col.isNumeric && col.sumar ? formatearImporteEstandar(definicion.totalesGenerales[col.id]) : ''}
                          </td>
                        ))}
                      </>
                    ) : (
                      definicion.columnas.map((col, cIdx) => (
                        <td key={col.id} className={`px-1 py-1.5 font-bold ${cIdx === 0 ? 'text-left' : 'text-right font-mono'}`}>
                          {cIdx === 0 ? 'TOTAL GENERAL:' : col.isNumeric && col.sumar ? formatearImporteEstandar(definicion.totalesGenerales[col.id]) : ''}
                        </td>
                      ))
                    )}
                  </tr>}
                </tbody>
              </table>
            </div>

          </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
