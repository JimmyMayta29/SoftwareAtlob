import React, { useRef, useEffect } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { CuentaPCGE, buscarCuentaPCGE } from '../../data/pcgeAccounts';
import { TABLA_10_TIPO_COMPROBANTE } from '../../data/sunatCatalogos';

export interface FilaVoucherGrid {
  linea: number;
  codigoCuenta: string;
  denominacion: string;
  cuentaId?: string;
  permiteMovimiento?: boolean;
  requiereAnexo?: boolean;
  requiereDocumento?: boolean;
  requiereCentroCosto?: boolean;
  requiereVencimiento?: boolean;
  centroCosto: string;
  anexoTipoDoc: string;
  anexoNumDoc: string;
  anexoNombre: string;
  tipoComprobante: string;
  serieComprobante: string;
  numeroComprobante: string;
  fechaEmisionDoc: string;
  fechaVencimientoDoc: string;
  glosaLinea: string;
  debe: number;
  haber: number;
  debeUsd: number;
  haberUsd: number;
  cuo?: string;
}

interface VoucherGridProps {
  filas: FilaVoucherGrid[];
  moneda: 'PEN' | 'USD';
  tipoCambioVenta: number;
  readOnly?: boolean;
  activeCell: { rowIndex: number; colKey: string } | null;
  onActiveCellChange: (cell: { rowIndex: number; colKey: string } | null) => void;
  onFilaChange: (rowIndex: number, campo: keyof FilaVoucherGrid, valor: any) => void;
  onEliminarFila: (rowIndex: number) => void;
  onAgregarFila: () => void;
  onOpenF2Catalogo: (rowIndex: number) => void;
  erroresValidacionPorFila: Record<number, Record<string, string>>;
}

export const VoucherGrid: React.FC<VoucherGridProps> = ({
  filas,
  moneda,
  tipoCambioVenta,
  readOnly = false,
  activeCell,
  onActiveCellChange,
  onFilaChange,
  onEliminarFila,
  onAgregarFila,
  onOpenF2Catalogo,
  erroresValidacionPorFila,
}) => {
  const inputsRef = useRef<Map<string, HTMLInputElement | HTMLSelectElement>>(new Map());

  const setInputRef = (key: string, el: HTMLInputElement | HTMLSelectElement | null) => {
    if (el) inputsRef.current.set(key, el);
    else inputsRef.current.delete(key);
  };

  const focusCell = (rowIndex: number, colKey: string) => {
    onActiveCellChange({ rowIndex, colKey });
    const key = `${rowIndex}_${colKey}`;
    const el = inputsRef.current.get(key);
    if (el) {
      el.focus();
      if ('select' in el && typeof el.select === 'function') {
        el.select();
      }
    }
  };

  const columnasOrdenadas: Array<{ key: keyof FilaVoucherGrid; label: string; width: string; align: 'left' | 'center' | 'right' }> = [
    { key: 'linea', label: 'Nº', width: '32px', align: 'center' },
    { key: 'codigoCuenta', label: 'Cuenta PCGE', width: '90px', align: 'left' },
    { key: 'denominacion', label: 'Denominación de la Cuenta', width: '220px', align: 'left' },
    { key: 'centroCosto', label: 'C.Costo', width: '70px', align: 'center' },
    { key: 'anexoNumDoc', label: 'Anexo (RUC/DNI)', width: '100px', align: 'left' },
    { key: 'tipoComprobante', label: 'T/D', width: '45px', align: 'center' },
    { key: 'serieComprobante', label: 'Serie', width: '55px', align: 'center' },
    { key: 'numeroComprobante', label: 'Número', width: '85px', align: 'left' },
    { key: 'fechaEmisionDoc', label: 'F. Emisión', width: '85px', align: 'center' },
    { key: 'fechaVencimientoDoc', label: 'F. Venc.', width: '85px', align: 'center' },
    { key: 'glosaLinea', label: 'Glosa de la Línea', width: '190px', align: 'left' },
    { key: 'debe', label: 'Debe S/', width: '85px', align: 'right' },
    { key: 'haber', label: 'Haber S/', width: '85px', align: 'right' },
    { key: 'debeUsd', label: 'Debe US$', width: '80px', align: 'right' },
    { key: 'haberUsd', label: 'Haber US$', width: '80px', align: 'right' },
    { key: 'cuo', label: 'CUO', width: '75px', align: 'center' },
  ];

  const editableCols: Array<keyof FilaVoucherGrid> = [
    'codigoCuenta',
    'centroCosto',
    'anexoNumDoc',
    'tipoComprobante',
    'serieComprobante',
    'numeroComprobante',
    'fechaEmisionDoc',
    'fechaVencimientoDoc',
    'glosaLinea',
    'debe',
    'haber',
  ];

  const handleKeyDown = (e: React.KeyboardEvent, rowIndex: number, colKey: keyof FilaVoucherGrid) => {
    if (readOnly) return;

    // Ctrl+Enter para agregar una nueva línea contable inmediatamente
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      onAgregarFila();
      setTimeout(() => focusCell(filas.length, 'codigoCuenta'), 40);
      return;
    }

    if (e.key === 'F2' && colKey === 'codigoCuenta') {
      e.preventDefault();
      onOpenF2Catalogo(rowIndex);
      return;
    }

    const colIdx = editableCols.indexOf(colKey);

    if (e.key === 'Tab') {
      // Tab navegación
      if (!e.shiftKey) {
        if (colIdx < editableCols.length - 1) {
          e.preventDefault();
          focusCell(rowIndex, editableCols[colIdx + 1]);
        } else if (rowIndex < filas.length - 1) {
          e.preventDefault();
          focusCell(rowIndex + 1, editableCols[0]);
        } else {
          // Última celda de última fila: agregar fila
          e.preventDefault();
          onAgregarFila();
          setTimeout(() => focusCell(rowIndex + 1, editableCols[0]), 30);
        }
      } else {
        // Shift+Tab retroceso
        if (colIdx > 0) {
          e.preventDefault();
          focusCell(rowIndex, editableCols[colIdx - 1]);
        } else if (rowIndex > 0) {
          e.preventDefault();
          focusCell(rowIndex - 1, editableCols[editableCols.length - 1]);
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (colKey === 'codigoCuenta') {
        const cod = (filas[rowIndex]?.codigoCuenta || '').trim();
        if (cod) {
          handleCuentaBlur(rowIndex, cod);
        }
      }
      if (colIdx < editableCols.length - 1) {
        focusCell(rowIndex, editableCols[colIdx + 1]);
      } else if (rowIndex < filas.length - 1) {
        focusCell(rowIndex + 1, editableCols[0]);
      } else {
        // Enter en última celda: agregar fila
        onAgregarFila();
        setTimeout(() => focusCell(rowIndex + 1, editableCols[0]), 30);
      }
    } else if (e.key === 'ArrowDown') {
      if (rowIndex < filas.length - 1) {
        e.preventDefault();
        focusCell(rowIndex + 1, colKey);
      }
    } else if (e.key === 'ArrowUp') {
      if (rowIndex > 0) {
        e.preventDefault();
        focusCell(rowIndex - 1, colKey);
      }
    }
  };

  const handleCuentaBlur = (rowIndex: number, codigo: string) => {
    const cuenta = buscarCuentaPCGE(codigo);
    if (cuenta) {
      onFilaChange(rowIndex, 'denominacion', cuenta.denominacion);
      onFilaChange(rowIndex, 'permiteMovimiento', cuenta.permiteMovimiento);
      onFilaChange(rowIndex, 'requiereAnexo', cuenta.requiereAnexo);
      onFilaChange(rowIndex, 'requiereDocumento', cuenta.requiereDocumento);
      onFilaChange(rowIndex, 'requiereCentroCosto', cuenta.requiereCentroCosto);
      onFilaChange(rowIndex, 'requiereVencimiento', cuenta.requiereVencimiento);
    }
  };

  const handleImporteChange = (rowIndex: number, campo: 'debe' | 'haber', valStr: string) => {
    const num = parseFloat(valStr) || 0;
    onFilaChange(rowIndex, campo, num);

    // Calcular conversión USD automática
    const tc = tipoCambioVenta > 0 ? tipoCambioVenta : 3.75;
    if (moneda === 'PEN') {
      const usdVal = Math.round((num / tc) * 100) / 100;
      onFilaChange(rowIndex, campo === 'debe' ? 'debeUsd' : 'haberUsd', usdVal);
    } else {
      const penVal = Math.round(num * tc * 100) / 100;
      onFilaChange(rowIndex, campo === 'debe' ? 'debe' : 'haber', penVal);
    }

    // Si se llena Debe, vaciar Haber y viceversa
    if (num > 0) {
      const otro = campo === 'debe' ? 'haber' : 'debe';
      onFilaChange(rowIndex, otro, 0);
      onFilaChange(rowIndex, otro === 'haber' ? 'haberUsd' : 'debeUsd', 0);
    }
  };

  return (
    <div className="flex-1 overflow-auto bg-[#FFFFFF] select-none">
      <table className="tabla-captura font-mono text-[11.5px] bg-[#FFFFFF]">
        {/* Cabecera de Cuadrícula Limpia (Sin líneas verticales) */}
        <thead className="bg-[#FFFFFF] sticky top-0 z-10 text-[#6E6E73]">
          <tr>
            {columnasOrdenadas.map((col) => (
              <th
                key={col.key}
                style={{ width: col.width, minWidth: col.width }}
                className={`px-2 py-2.5 border-b border-black/[0.10] bg-[#FFFFFF] text-[#6E6E73] text-[10.5px] font-sans uppercase font-medium truncate ${
                  col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                }`}
              >
                {col.label}
              </th>
            ))}
            {!readOnly && (
              <th style={{ width: '36px', minWidth: '36px' }} className="px-1.5 py-2.5 border-b border-black/[0.10] bg-[#FFFFFF] text-[#6E6E73] text-center text-[10.5px] font-sans font-medium">
                Acc
              </th>
            )}
          </tr>
        </thead>

        {/* Cuerpo de Filas de Cuadrícula (Sin líneas verticales, padding cómodo) */}
        <tbody>
          {filas.map((fila, rIdx) => {
            const erroresFila = erroresValidacionPorFila[rIdx] || {};
            const tieneErrorCuenta = !!erroresFila.codigoCuenta;
            const tieneErrorAnexo = !!erroresFila.anexoNumDoc;
            const tieneErrorDoc = !!erroresFila.numeroComprobante || !!erroresFila.tipoComprobante;
            const tieneErrorCosto = !!erroresFila.centroCosto;

            return (
              <tr
                key={fila.linea || rIdx}
                className="bg-[#FFFFFF] hover:bg-black/[0.025] border-b border-black/[0.06] transition-colors"
              >
                {/* 1. Nº Línea */}
                <td className="text-center font-medium text-[#6E6E73] py-2 px-1.5">
                  {fila.linea}
                </td>

                {/* 2. Cuenta PCGE (F2 abre catálogo) */}
                <td className="py-2 px-1.5 relative">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_codigoCuenta`, el)}
                    type="text"
                    value={fila.codigoCuenta}
                    onChange={(e) => onFilaChange(rIdx, 'codigoCuenta', e.target.value.trim())}
                    onBlur={(e) => handleCuentaBlur(rIdx, e.target.value.trim())}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'codigoCuenta')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'codigoCuenta' })}
                    disabled={readOnly}
                    title={tieneErrorCuenta ? erroresFila.codigoCuenta : 'Presione [F2] para abrir el catálogo PCGE'}
                    placeholder="F2: PCGE"
                    className={`w-full h-7 px-1.5 bg-transparent font-medium tracking-wider text-[11.5px] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22] ${
                      tieneErrorCuenta ? 'border border-red-400 bg-red-500/[0.05] text-red-800' : 'border border-transparent hover:border-black/[0.08] text-[#1D1D1F]'
                    }`}
                  />
                </td>

                {/* 3. Denominación (Solo lectura) */}
                <td className="px-2 py-2 text-[#1D1D1F] font-sans text-[12px] truncate select-text">
                  {fila.denominacion || <span className="text-[#6E6E73]/70 italic">Nombre cuenta</span>}
                </td>

                {/* 4. Centro de Costo */}
                <td className="py-2 px-1.5">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_centroCosto`, el)}
                    type="text"
                    value={fila.centroCosto}
                    onChange={(e) => onFilaChange(rIdx, 'centroCosto', e.target.value.toUpperCase())}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'centroCosto')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'centroCosto' })}
                    disabled={readOnly || !fila.requiereCentroCosto}
                    placeholder={fila.requiereCentroCosto ? 'REQ' : '-'}
                    className={`w-full h-7 px-1.5 text-center bg-transparent text-[11px] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22] ${
                      tieneErrorCosto ? 'border border-red-400 bg-red-500/[0.05] text-red-800' : 'border border-transparent hover:border-black/[0.08] text-[#1D1D1F]'
                    } ${!fila.requiereCentroCosto ? 'text-[#6E6E73]/60' : ''}`}
                  />
                </td>

                {/* 5. Anexo / Auxiliar */}
                <td className="py-2 px-1.5">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_anexoNumDoc`, el)}
                    type="text"
                    value={fila.anexoNumDoc}
                    onChange={(e) => onFilaChange(rIdx, 'anexoNumDoc', e.target.value.trim())}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'anexoNumDoc')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'anexoNumDoc' })}
                    disabled={readOnly}
                    placeholder={fila.requiereAnexo ? 'RUC/DNI *' : ''}
                    title={tieneErrorAnexo ? erroresFila.anexoNumDoc : (fila.anexoNombre || 'RUC o DNI')}
                    className={`w-full h-7 px-1.5 bg-transparent text-[11px] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22] ${
                      tieneErrorAnexo ? 'border border-red-400 bg-red-500/[0.05] text-red-800 font-medium' : 'border border-transparent hover:border-black/[0.08] text-[#1D1D1F]'
                    }`}
                  />
                </td>

                {/* 6. Tipo Comprobante (Catálogo 10) */}
                <td className="py-2 px-1">
                  <select
                    ref={(el) => setInputRef(`${rIdx}_tipoComprobante`, el)}
                    value={fila.tipoComprobante || '01'}
                    onChange={(e) => onFilaChange(rIdx, 'tipoComprobante', e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'tipoComprobante')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'tipoComprobante' })}
                    disabled={readOnly}
                    className={`w-full h-7 text-center bg-transparent text-[11px] font-mono rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22] ${
                      tieneErrorDoc ? 'border border-red-400 bg-red-500/[0.05] text-red-800' : 'border border-transparent hover:border-black/[0.08] text-[#1D1D1F]'
                    }`}
                  >
                    <option value="">--</option>
                    {TABLA_10_TIPO_COMPROBANTE.slice(0, 15).map((t) => (
                      <option key={t.codigo} value={t.codigo}>
                        {t.codigo}
                      </option>
                    ))}
                  </select>
                </td>

                {/* 7. Serie */}
                <td className="py-2 px-1">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_serieComprobante`, el)}
                    type="text"
                    value={fila.serieComprobante}
                    onChange={(e) => onFilaChange(rIdx, 'serieComprobante', e.target.value.toUpperCase())}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'serieComprobante')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'serieComprobante' })}
                    disabled={readOnly}
                    placeholder="F001"
                    className="w-full h-7 px-1 text-center bg-transparent text-[#1D1D1F] text-[11px] border border-transparent hover:border-black/[0.08] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22]"
                  />
                </td>

                {/* 8. Número */}
                <td className="py-2 px-1">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_numeroComprobante`, el)}
                    type="text"
                    value={fila.numeroComprobante}
                    onChange={(e) => onFilaChange(rIdx, 'numeroComprobante', e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'numeroComprobante')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'numeroComprobante' })}
                    disabled={readOnly}
                    placeholder="0001234"
                    className={`w-full h-7 px-1.5 bg-transparent text-[11px] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22] ${
                      tieneErrorDoc ? 'border border-red-400 bg-red-500/[0.05] text-red-800' : 'border border-transparent hover:border-black/[0.08] text-[#1D1D1F]'
                    }`}
                  />
                </td>

                {/* 9. Fecha Emisión */}
                <td className="py-2 px-1">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_fechaEmisionDoc`, el)}
                    type="date"
                    value={fila.fechaEmisionDoc}
                    onChange={(e) => onFilaChange(rIdx, 'fechaEmisionDoc', e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'fechaEmisionDoc')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'fechaEmisionDoc' })}
                    disabled={readOnly}
                    className="w-full h-7 px-1 text-center bg-transparent text-[#1D1D1F] text-[10.5px] border border-transparent hover:border-black/[0.08] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22]"
                  />
                </td>

                {/* 10. Fecha Vencimiento */}
                <td className="py-2 px-1">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_fechaVencimientoDoc`, el)}
                    type="date"
                    value={fila.fechaVencimientoDoc}
                    onChange={(e) => onFilaChange(rIdx, 'fechaVencimientoDoc', e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'fechaVencimientoDoc')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'fechaVencimientoDoc' })}
                    disabled={readOnly}
                    className="w-full h-7 px-1 text-center bg-transparent text-[#1D1D1F] text-[10.5px] border border-transparent hover:border-black/[0.08] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22]"
                  />
                </td>

                {/* 11. Glosa Línea */}
                <td className="py-2 px-1.5">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_glosaLinea`, el)}
                    type="text"
                    value={fila.glosaLinea}
                    onChange={(e) => onFilaChange(rIdx, 'glosaLinea', e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'glosaLinea')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'glosaLinea' })}
                    disabled={readOnly}
                    className="w-full h-7 px-1.5 bg-transparent text-[#1D1D1F] font-sans text-[11.5px] border border-transparent hover:border-black/[0.08] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22]"
                  />
                </td>

                {/* 12. Debe S/ */}
                <td className="py-2 px-1.5">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_debe`, el)}
                    type="number"
                    step="0.01"
                    value={fila.debe > 0 ? fila.debe : ''}
                    onChange={(e) => handleImporteChange(rIdx, 'debe', e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'debe')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'debe' })}
                    disabled={readOnly}
                    placeholder="0.00"
                    className="w-full h-7 px-1.5 text-right bg-transparent text-[#1D1D1F] font-medium font-mono tabular-nums text-[11.5px] border border-transparent hover:border-black/[0.08] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22]"
                  />
                </td>

                {/* 13. Haber S/ */}
                <td className="py-2 px-1.5">
                  <input
                    ref={(el) => setInputRef(`${rIdx}_haber`, el)}
                    type="number"
                    step="0.01"
                    value={fila.haber > 0 ? fila.haber : ''}
                    onChange={(e) => handleImporteChange(rIdx, 'haber', e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, rIdx, 'haber')}
                    onFocus={() => onActiveCellChange({ rowIndex: rIdx, colKey: 'haber' })}
                    disabled={readOnly}
                    placeholder="0.00"
                    className="w-full h-7 px-1.5 text-right bg-transparent text-[#1D1D1F] font-medium font-mono tabular-nums text-[11.5px] border border-transparent hover:border-black/[0.08] rounded-md focus:outline-none focus:bg-white focus:ring-1 focus:ring-black/[0.22]"
                  />
                </td>

                {/* 14. Debe USD (solo lectura) */}
                <td className="px-2 py-2 text-right text-[#6E6E73] font-mono tabular-nums text-[11px] select-text">
                  {fila.debeUsd > 0 ? fila.debeUsd.toFixed(2) : '-'}
                </td>

                {/* 15. Haber USD (solo lectura) */}
                <td className="px-2 py-2 text-right text-[#6E6E73] font-mono tabular-nums text-[11px] select-text">
                  {fila.haberUsd > 0 ? fila.haberUsd.toFixed(2) : '-'}
                </td>

                {/* 16. CUO */}
                <td className="px-2 py-2 text-center text-[#6E6E73] font-mono text-[11px] select-text truncate">
                  {fila.cuo || '-'}
                </td>

                {/* Acción eliminar fila */}
                {!readOnly && (
                  <td className="py-2 px-1 text-center">
                    <button
                      type="button"
                      onClick={() => onEliminarFila(rIdx)}
                      disabled={filas.length <= 2}
                      className="p-1 text-[#6E6E73] hover:text-red-700 hover:bg-red-500/[0.06] disabled:opacity-20 cursor-pointer rounded-md transition-colors"
                      title="Eliminar línea del voucher"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
          {filas.length === 0 && (
            <tr>
              <td colSpan={17} className="text-center py-8 bg-[#FFFFFF] text-[#6E6E73] font-sans">
                <p className="font-medium text-xs mb-3 text-[#1D1D1F]">No hay líneas en la cuadrícula contable.</p>
                <button
                  type="button"
                  onClick={onAgregarFila}
                  className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-[#6E6E73]" />
                  <span>Insertar líneas de asiento (Ctrl+Enter)</span>
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Barra de Productividad al pie de la Cuadrícula */}
      {!readOnly && (
        <div className="sticky bottom-0 bg-[#FFFFFF] border-t border-black/[0.08] px-4 py-2 flex items-center justify-between z-10">
          <button
            type="button"
            onClick={onAgregarFila}
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-1.5 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Agregar una nueva línea al voucher (Ctrl+Enter)"
          >
            <Plus className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>+ Agregar nueva línea</span>
            <kbd className="text-[10px] bg-black/[0.03] px-1 py-0.5 border border-black/[0.08] text-[#6E6E73] rounded ml-0.5">Ctrl+Enter</kbd>
          </button>
          <div className="flex items-center gap-2.5 text-[11px] text-[#6E6E73] font-sans">
            <span><kbd className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 font-mono text-[#1D1D1F] rounded text-[10px]">F2</kbd> Catálogo PCGE</span>
            <span>•</span>
            <span><kbd className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 font-mono text-[#1D1D1F] rounded text-[10px]">Tab / Enter</kbd> Siguiente celda</span>
            <span>•</span>
            <span><kbd className="bg-black/[0.03] border border-black/[0.08] px-1.5 py-0.5 font-mono text-[#1D1D1F] rounded text-[10px]">Ctrl+S</kbd> Guardar asiento</span>
          </div>
        </div>
      )}
    </div>
  );
};

