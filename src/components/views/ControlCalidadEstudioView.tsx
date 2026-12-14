import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { reportesApi } from '../../api/reportesApi';
import type { ControlCalidad } from '../../types/controlCalidad';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { AvisoBanner } from '../ui/AvisoBanner';

const estados = { CONFORME: 'Conforme', PENDIENTE: 'Pendiente', OBSERVADO: 'Observado', SIN_DATOS: 'Sin datos' };

export const ControlCalidadEstudioView: React.FC<{ onNavigate?: (modulo: string) => void }> = ({ onNavigate }) => {
  const { empresaId, empresaActiva, periodo } = useEmpresaPeriodo();
  const periodoMensual = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo);
  const consulta = useQuery({ queryKey: ['control-calidad', empresaId, periodo],
    queryFn: () => reportesApi.getControlCalidad(empresaId!, periodo), enabled: Boolean(empresaId && periodoMensual), staleTime: 0 });
  const listo = periodoMensual && consulta.isSuccess && !consulta.isFetching && !consulta.isError;
  const columnas: ColumnaTablaDensa<ControlCalidad>[] = [
    { key: 'titulo', header: 'Control', width: '225px', render: fila => <span className="font-medium">{fila.titulo}</span> },
    { key: 'estado', header: 'Resultado', width: '110px', render: fila => <span className={fila.estado === 'OBSERVADO' ? 'font-medium text-red-700' : fila.estado === 'PENDIENTE' ? 'text-amber-800' : ''}>{estados[fila.estado]}</span> },
    { key: 'detalle', header: 'Evidencia consultada', render: fila => fila.detalle },
    ...(onNavigate ? [{ key: 'modulo', header: '', width: '80px', render: (fila: ControlCalidad) =>
      <button type="button" className="underline underline-offset-2 text-[12px]" aria-label={`Revisar ${fila.titulo}`} onClick={() => onNavigate(fila.modulo)}>Revisar</button> }] : []),
  ];
  return <div className="flex flex-col h-full bg-white">
    <BarraHerramientasLocal titulo="Control de calidad" subtitulo={`${empresaActiva?.razonSocial || 'Seleccione una empresa'} · ${periodo}`} acciones={[
      { id: 'actualizar', label: consulta.isFetching ? 'Consultando…' : 'Actualizar', primario: true,
        disabled: !empresaId || !periodoMensual || consulta.isFetching, onClick: () => { void consulta.refetch(); } },
    ]} />
    <div className="p-3 flex-1 overflow-auto space-y-3">
      {consulta.isError ? <AvisoBanner variante="error" role="alert">No se pudieron consultar los controles: {(consulta.error as Error).message}. No hay un resultado aprobado.</AvisoBanner>
        : !listo ? <AvisoBanner variante="info" role="status">{!empresaId ? 'Seleccione una empresa autorizada.' : !periodoMensual ? 'Seleccione un mes de enero a diciembre para consultar los controles.' : 'Consultando información persistente de la empresa…'}</AvisoBanner>
        : <>
          <p className="text-[12px] text-[#6E6E73]">Consulta: {new Date(consulta.data.consultadoEn).toLocaleString('es-PE', { timeZone: 'America/Lima' })}. Los controles describen la evidencia indicada; requieren revisión del responsable y no acreditan aceptación ante SUNAT.</p>
          <TablaDensa columnas={columnas} datos={consulta.data.controles} rowKey={fila => fila.id} />
        </>}
    </div>
  </div>;
};
