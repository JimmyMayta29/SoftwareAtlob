import React, { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import type { ValidacionPreCierreDto } from '../../api/asientosApi';
import { useAppContext } from '../../context/AppContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useCerrarPeriodo, usePreCierre, useReabrirPeriodo } from '../../hooks/useAsientos';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';
import { VentanaModal } from '../ui/VentanaModal';

const resultadoControl: Record<ValidacionPreCierreDto['estado'], string> = {
  OK: 'OK',
  OBSERVADO: 'Observado',
  NO_APLICA: 'No aplica',
  SIN_VERIFICAR: 'Sin verificar',
};

export const CierreMensualView: React.FC = () => {
  const { notify } = useAppContext();
  const { empresaId, periodo: periodoActivo } = useEmpresaPeriodo();
  const [periodoSeleccionado, setPeriodo] = useState<string | null>(null);
  const [solicitudCierre,pedirCierre]=useState<string|null>(null);
  const [solicitudReapertura, setSolicitudReapertura] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [errorOperacion, setErrorOperacion] = useState<{ periodoId: string; mensaje: string } | null>(null);

  const periodo = periodoSeleccionado ?? periodoActivo.replace(/-00$/, '-01').replace(/-13$/, '-12');
  const consulta = usePreCierre(empresaId, periodo);
  const cerrar = useCerrarPeriodo(empresaId ?? '');
  const reabrir = useReabrirPeriodo(empresaId ?? '');
  const preCierre = consulta.isError ? undefined : consulta.data;
  const estadoPeriodo = preCierre?.estado;
  const procesando = consulta.isFetching || cerrar.isPending || reabrir.isPending;
  const mostrarReapertura = !!preCierre && solicitudReapertura === preCierre.id && estadoPeriodo === 'CERRADO';

  function cancelarReapertura() {
    if (reabrir.isPending) return;
    setSolicitudReapertura(null);
    setMotivo('');
  }

  async function cambiarEstadoPeriodo(nuevoEstado: 'ABIERTO' | 'CERRADO') {
    if (!preCierre || procesando) return;
    const { id, codigoPeriodo } = preCierre;
    setErrorOperacion(null);
    try {
      if (nuevoEstado === 'CERRADO') {
        await cerrar.mutateAsync(id);
        notify(`Período ${codigoPeriodo} cerrado.`, 'success');
      } else {
        await reabrir.mutateAsync({ periodoId: id, motivo: motivo.trim() });
        setSolicitudReapertura(null);
        setMotivo('');
        notify(`Período ${codigoPeriodo} reabierto.`, 'success');
      }
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'No se pudo cambiar el estado del período.';
      setErrorOperacion({ periodoId: id, mensaje });
      notify(mensaje, 'error');
      void consulta.refetch();
    }
  }

  const mensajeOperacion = errorOperacion?.periodoId === preCierre?.id ? errorOperacion?.mensaje : undefined;
  const columnas: ColumnaTablaDensa<ValidacionPreCierreDto>[] = [
    { key: 'control', header: 'Verificación de Control Contable Pre-Cierre', render: (r) => <span className="font-bold text-[#1D1D1F]">{r.control}</span> },
    { key: 'modulo', header: 'Módulo Origen', width: '180px', render: (r) => r.modulo },
    {
      key: 'estado',
      header: 'Resultado',
      width: '110px',
      align: 'center',
      render: (r) => (
        <span className={`font-bold text-[11px] ${r.estado === 'OBSERVADO' ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`}>
          {resultadoControl[r.estado]}
        </span>
      ),
    },
    { key: 'detalle', header: 'Detalle de Auditoría', render: (r) => <span className="text-[#6E6E73]">{r.detalle}</span> },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      <BarraHerramientasLocal
        titulo="Cierre Contable Mensual y Bloqueo de Período"
        acciones={[
          {
            id: 'cerrar',
            label: 'Cerrar período mensual',
            icono: Lock,
            primario: estadoPeriodo === 'ABIERTO',
            disabled: procesando || estadoPeriodo !== 'ABIERTO' || !preCierre?.permisos.cerrar,
            onClick: () => pedirCierre(preCierre?.id??null),
          },
          {
            id: 'reabrir',
            label: 'Reabrir período (Auditoría)',
            icono: Unlock,
            disabled: procesando || estadoPeriodo !== 'CERRADO' || !preCierre?.permisos.reabrir,
            onClick: () => {
              if (preCierre) {
                setErrorOperacion(null);
                setSolicitudReapertura(preCierre.id);
              }
            },
          },
        ]}
        derecha={<SelectorPeriodo periodo={periodo} mostrarEstado={false} onChange={(valor) => {
          setPeriodo(valor);
          cancelarReapertura();
          setErrorOperacion(null);
        }} />}
      />

      <div className="px-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md mb-2 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3 text-[11px]">
          <span className="text-[#6E6E73]">Período seleccionado:</span>
          <span className="font-mono font-bold text-[#1D1D1F] tabular-nums">{periodo}</span>
          <span className="text-[#CBD5E1]">|</span>
          <span className="text-[#6E6E73]">Estado actual:</span>
          <span className={`px-2 py-0.5 font-bold text-[10px] border rounded-md bg-[#FFFFFF] ${
            estadoPeriodo === 'CERRADO'
              || estadoPeriodo === 'BLOQUEADO_AUDITORIA' ? 'text-[#B91C1C] border-[#B91C1C]'
              : 'text-[#1D1D1F] border-black/[0.10]'
          }`}>
            {estadoPeriodo === 'BLOQUEADO_AUDITORIA' ? 'BLOQUEADO POR AUDITORÍA' : estadoPeriodo ?? 'Sin consultar'}
          </span>
        </div>
        <div className="text-[11px] text-[#6E6E73]">
          Al cerrar el período se bloquea la inserción, edición y anulación de asientos en el mes.
        </div>
      </div>

      {consulta.isError && <p role="alert" className="px-3 py-2 text-[#B91C1C]">{consulta.error.message}</p>}
      {consulta.isFetching && !preCierre && <p role="status" className="px-3 py-2">Consultando el período…</p>}
      {mensajeOperacion && !mostrarReapertura && <p role="alert" className="px-3 py-2 text-[#B91C1C]">{mensajeOperacion}</p>}
      <div className="flex-1 overflow-hidden flex flex-col">
        {preCierre && <TablaDensa
          columnas={columnas}
          datos={preCierre.validaciones}
          rowKey={(r) => r.id}
        />}
      </div>

      <VentanaModal abierto={!!preCierre&&solicitudCierre===preCierre.id} onCerrar={()=>pedirCierre(null)} titulo="Confirmar cierre mensual" ancho="sm">
        <p>Al cerrar {periodo}, se bloquearán las altas, ediciones y anulaciones de asientos. Esta acción es distinta de registrar la consolidación.</p>
        <div className="guia-links mt-4">
          <button onClick={()=>pedirCierre(null)}>Volver a los controles</button>
          <button disabled={procesando||estadoPeriodo!=='ABIERTO'||!preCierre?.permisos.cerrar} onClick={()=>{pedirCierre(null);void cambiarEstadoPeriodo('CERRADO');}}>Cerrar y bloquear {periodo}</button>
        </div>
      </VentanaModal>
      <VentanaModal
        abierto={mostrarReapertura}
        onCerrar={cancelarReapertura}
        titulo="Reabrir período"
        subtitulo={periodo}
        ancho="sm"
        footer={<button
          type="submit"
          form="form-reapertura-periodo"
          disabled={procesando || motivo.trim().length < 10}
          className="rounded-md bg-[#1D1D1F] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
        >Reabrir período</button>}
      >
        <form id="form-reapertura-periodo" onSubmit={(evento) => {
          evento.preventDefault();
          if (motivo.trim().length >= 10) void cambiarEstadoPeriodo('ABIERTO');
        }}>
          <label htmlFor="motivo-reapertura">Motivo de reapertura</label>
          <textarea
            id="motivo-reapertura"
            className="mt-1 w-full rounded-md border border-black/[0.10] p-2"
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
            required
            minLength={10}
            autoFocus
          />
          {mensajeOperacion && <p role="alert" className="mt-2 text-[#B91C1C]">{mensajeOperacion}</p>}
        </form>
      </VentanaModal>
    </div>
  );
};
