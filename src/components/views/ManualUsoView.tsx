import React from 'react';
import { version } from '../../../package.json';
import manualPdf from '../../../docs/manual/MANUAL_USO.pdf?url';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';

export function ManualUsoView() {
  return <div className="flex flex-col h-full bg-white">
    <BarraHerramientasLocal titulo="Manual de uso" subtitulo={`Distribución contable · Versión ${version}`} />
    <div className="p-5 max-w-3xl space-y-4 text-[13px] leading-relaxed">
      <p>El manual incluye configuración, registros, planillas, tributos, tesorería, estados financieros, reportes y recuperación de datos. Comience con el recorrido de aprendizaje y practique en una empresa de pruebas.</p>
      <a href={manualPdf} download={`Manual-de-uso-${version}.pdf`} className="inline-flex items-center rounded-md px-4 py-2 bg-[#1D1D1F] text-white text-[12px]">Descargar manual PDF</a>
      <p className="text-[#6E6E73]">Puede consultar el archivo descargado sin conexión. Para buscar un procedimiento, utilice el índice o la búsqueda de su lector de PDF.</p>
      <p>La emisión electrónica se realiza desde su facturador externo. Registrar documentos o generar archivos aquí no acredita por sí solo una presentación ante SUNAT.</p>
    </div>
  </div>;
}
