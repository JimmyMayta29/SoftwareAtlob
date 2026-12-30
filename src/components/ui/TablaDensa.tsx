import React from 'react';
import { mensajeUsuario } from '../../utils/mensajeUsuario';

export interface ColumnaTablaDensa<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  width?: string;
  numeric?: boolean;
  render?: (fila: T, index: number) => React.ReactNode;
}

export interface TablaDensaProps<T> {
  columnas: ColumnaTablaDensa<T>[];
  datos: T[];
  rowKey: (fila: T, index: number) => string | number;
  mensajeVacio?: string;
  mensajeError?: string | null;
  cargando?: boolean;
  filaTotales?: React.ReactNode;
  totales?: Record<string, React.ReactNode>;
  onRowClick?: (fila: T) => void;
  filaSeleccionadaKey?: string | null;
}

export function TablaDensa<T>({
  columnas,
  datos,
  rowKey,
  mensajeVacio = 'Sin registros para el filtro o período seleccionado.',
  mensajeError = null,
  cargando = false,
  filaTotales,
  totales,
  onRowClick,
  filaSeleccionadaKey,
}: TablaDensaProps<T>) {
  return (
    <div className="w-full overflow-x-auto border border-black/[0.08] bg-[#FFFFFF] rounded-lg">
      <table className="tabla-densa">
        <thead>
          <tr>
            {columnas.map((col) => (
              <th
                key={col.key}
                style={col.width ? { width: col.width } : undefined}
                className={
                  col.align === 'right' || col.numeric
                    ? 'text-right tabular-nums'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                }
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cargando ? (
            <tr>
              <td colSpan={columnas.length} className="text-center py-6 text-[12px] text-[#6E6E73]">
                Cargando registros contables...
              </td>
            </tr>
          ) : mensajeError ? (
            <tr>
              <td colSpan={columnas.length} className="text-center py-6 text-[12px] text-red-700 font-medium">
                {mensajeUsuario(mensajeError)}
              </td>
            </tr>
          ) : datos.length === 0 ? (
            <tr>
              <td colSpan={columnas.length} className="text-center py-6 text-[12px] text-[#6E6E73]">
                {mensajeVacio}
              </td>
            </tr>
          ) : (
            datos.map((fila, idx) => {
              const key = String(rowKey(fila, idx));
              const seleccionada = filaSeleccionadaKey === key;
              return (
                <tr
                  key={key}
                  aria-selected={seleccionada}
                  onClick={() => onRowClick?.(fila)}
                  className={`${seleccionada
                      ? 'bg-black/[0.04] text-[#1D1D1F] font-medium'
                      : 'bg-[#FFFFFF] hover:bg-black/[0.025]'
                    } ${onRowClick ? 'cursor-pointer' : ''} transition-colors`}
                >
                  {columnas.map((col) => (
                    <td
                      key={col.key}
                      className={
                        col.align === 'right' || col.numeric
                          ? 'text-right tabular-nums'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      }
                    >
                      {col.render ? col.render(fila, idx) : String((fila as any)[col.key] ?? '')}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
        {(filaTotales || totales) && (
          <tfoot>
            {filaTotales}
            {totales && (
              <tr>
                {columnas.map((col) => (
                  <td
                    key={col.key}
                    className={
                      col.align === 'right' || col.numeric
                        ? 'text-right tabular-nums'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                    }
                  >
                    {totales[col.key] ?? ''}
                  </td>
                ))}
              </tr>
            )}
          </tfoot>
        )}
      </table>
    </div>
  );
}
