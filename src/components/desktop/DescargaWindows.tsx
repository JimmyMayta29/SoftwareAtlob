import { useState } from 'react';
import { apiClient } from '../../api/client';

export function DescargaWindows() {
  const [estado, cambiar] = useState<'lista'|'espera'|'error'>('lista');
  if (import.meta.env?.VITE_DESCARGAS !== '1' || location.protocol !== 'https:') return null;
  async function descargar() {
    cambiar('espera');
    try {
      const data = await apiClient.post<unknown, { permiso: string }>('/descargas/permiso', {});
      const respuesta = await apiClient.post<unknown, Blob>('/descargas/windows', { permiso: data.permiso }, { responseType: 'blob' });
      if (!(respuesta instanceof Blob) || respuesta.size < 2 ||
          await respuesta.slice(0, 2).text() !== 'MZ') throw Error();
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(respuesta);
      enlace.download = 'ATLOB-ERP-Setup-x64.exe';
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 60000);
      cambiar('lista');
    } catch { cambiar('error'); }
  }
  return <div className="px-3 py-2 text-xs">
    <button type="button" disabled={estado === 'espera'} onClick={descargar}>
      {estado === 'espera' ? 'Verificando instalador…' : 'Descargar para Windows'}
    </button>
    {estado === 'error' && <p role="alert">Descarga no disponible. Consulta al administrador.</p>}
  </div>;
}
