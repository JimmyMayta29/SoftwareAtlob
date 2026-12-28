import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { activosKardexApi } from '../../api/activosKardexApi';
import { useToast } from '../../context/ToastContext';

export const campoInventario = 'block w-full h-9 mt-1 px-2.5 rounded-md bg-white border border-black/15 text-[12px] focus-visible:outline focus-visible:outline-2';
export const botonInventario = 'inline-flex items-center justify-center gap-1.5 h-8 px-3 text-[12px] border border-black/10 rounded-md hover:bg-black/[0.04] disabled:opacity-45';
export const botonPrincipalInventario = 'h-8 px-3 text-[12px] rounded-md bg-[#1D1D1F] text-white hover:bg-[#323236] disabled:opacity-45';
export const importeInventario = (valor: number, decimales = 2) =>
  valor.toLocaleString('es-PE', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

export function LibroInventariosBoton({ empresaId, ruc, formato, periodo, disabled }: {
  empresaId: string; ruc: string; formato: '7.1'|'12.1'|'13.1'; periodo: string; disabled?: boolean;
}) {
  const [cargando, setCargando] = useState(false);
  const { error } = useToast();
  return <button type="button" className={botonInventario} disabled={disabled || cargando} onClick={async () => {
    setCargando(true);
    try { await activosKardexApi.descargarLibro(empresaId,ruc,formato,periodo); }
    catch (err) { error((err as Error).message); }
    finally { setCargando(false); }
  }}><Download size={14} />{cargando ? 'Generando…' : formato==='12.1'?'12.1 · Unidades físicas · Excel':formato==='13.1'?'13.1 · Inventario valorizado · Excel':`Formato ${formato} · Excel`}</button>;
}
