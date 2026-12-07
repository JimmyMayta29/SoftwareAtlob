import React, { useState } from 'react';
import { Play, RotateCcw, Search } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useSimularCierreAnual, useRevertirCierreAnual } from '../../hooks/useTributarioAnual';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { AvisoBanner } from '../ui/AvisoBanner';

interface PasoCierreAnual {
  paso: number;
  subdiario: string;
  glosa: string;
  cuentasIntervinientes: string;
  norma: string;
  estado: 'PENDIENTE' | 'GENERADO';
}

export const CierreAnualView: React.FC = () => {
  const { state, notify } = useAppContext();
  const [ejercicio, setEjercicio] = useState((state.activePeriodo || '2026-03').slice(0, 4));
  const [ejecutando, setEjecutando] = useState(false);
  const [mostrarSimulacion, setMostrarSimulacion] = useState(false);
  const empresaId = state.activeEmpresa || '';
  const simulacionQuery = useSimularCierreAnual(empresaId, Number(ejercicio));
  const revertirMutation = useRevertirCierreAnual(empresaId);
  const [pasos, setPasos] = useState<PasoCierreAnual[]>([
    {
      paso: 1,
      subdiario: '09 - Cierre',
      glosa: 'Cancelación de cuentas de costos y gastos analíticos (Elemento 9 contra 79)',
      cuentasIntervinientes: '791 Cargas Imputables → 941 / 951 / 971',
      norma: 'Dinámica PCGE 2019 Modificado - Elemento 9',
      estado: 'PENDIENTE',
    },
    {
      paso: 2,
      subdiario: '09 - Cierre',
      glosa: 'Determinación de saldos intermediarios de gestión (Elemento 8: 80, 81, 82, 83, 84, 85)',
      cuentasIntervinientes: 'Elementos 6 y 7 → Cuentas 80 a 85',
      norma: 'Dinámica PCGE 2019 Modificado - Elemento 8',
      estado: 'PENDIENTE',
    },
    {
      paso: 3,
      subdiario: '09 - Cierre',
      glosa: 'Determinación del Impuesto a la Renta Anual (88) y traslado a Resultados Acumulados (59)',
      cuentasIntervinientes: '851 → 881 / 40171 → 891 → 5911',
      norma: 'NIC 12 / TUO Ley del Impuesto a la Renta',
      estado: 'PENDIENTE',
    },
    {
      paso: 4,
      subdiario: '09 - Cierre',
      glosa: 'Asiento de reversión de cuentas de Activo, Pasivo y Patrimonio al 31 de diciembre',
      cuentasIntervinientes: 'Elemento 4 y 5 (Debe) → Elemento 1, 2 y 3 (Haber)',
      norma: 'Cierre de Libros de Inventarios y Balances',
      estado: 'PENDIENTE',
    },
    {
      paso: 5,
      subdiario: '00 - Apertura',
      glosa: `Asiento de reapertura del ejercicio ${Number(ejercicio) + 1} (01 de enero)`,
      cuentasIntervinientes: 'Elemento 1, 2 y 3 (Debe) → Elemento 4 y 5 (Haber)',
      norma: 'Reapertura automática de saldos de balance',
      estado: 'PENDIENTE',
    },
  ]);

  const ejecutarCierreAnual = async () => {
    setEjecutando(true);
    try {
      const res = await fetch('/api/operaciones/cierre/anual-elemento8', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
        },
        body: JSON.stringify({ 
          anio: Number(ejercicio),
          empresaId: state.activeEmpresa 
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || data?.message || 'Error en la respuesta del servidor');
      }
      setPasos((prev) => prev.map((p) => ({ ...p, estado: 'GENERADO' })));
      notify(`Asientos de cierre anual ${ejercicio} (Elemento 8) y apertura ${Number(ejercicio) + 1} generados con éxito`, 'success');
    } catch (err: any) {
      notify(`Error al ejecutar el cierre anual: ${err.message || 'Fallo de conexión'}`, 'error');
    } finally {
      setEjecutando(false);
    }
  };

  const handleSimularCierre = async () => {
    setMostrarSimulacion(true);
    try {
      await simulacionQuery.refetch();
      notify(`Simulación preliminar del cierre anual ${ejercicio} actualizada.`, 'info');
    } catch (err: any) {
      notify(`No se pudo simular el cierre anual: ${err?.message || 'Error'}`, 'error');
    }
  };

  const handleRevertirCierre = async () => {
    try {
      await revertirMutation.mutateAsync(Number(ejercicio));
      setPasos((prev) => prev.map((p) => ({ ...p, estado: 'PENDIENTE' })));
      notify(`Cierre anual ${ejercicio} revertido correctamente.`, 'success');
    } catch (err: any) {
      notify(`No se pudo revertir el cierre anual: ${err?.response?.data?.error || err?.message || 'Error'}`, 'error');
    }
  };

  const columnas: ColumnaTablaDensa<PasoCierreAnual>[] = [
    { key: 'paso', header: 'Sec.', width: '50px', align: 'center', render: (r) => <span className="font-mono font-bold">{r.paso}</span> },
    { key: 'subdiario', header: 'Subdiario', width: '105px', render: (r) => <span className="font-mono text-[#1E3A5F] font-bold">{r.subdiario}</span> },
    { key: 'glosa', header: 'Descripción del Asiento de Cierre', render: (r) => <span className="font-bold text-[#1D1D1F]">{r.glosa}</span> },
    { key: 'cuentasIntervinientes', header: 'Dinámica Contable PCGE', width: '250px', render: (r) => <span className="font-mono text-[11px]">{r.cuentasIntervinientes}</span> },
    { key: 'norma', header: 'Base Normativa', width: '230px', render: (r) => <span className="text-[#6E6E73]">{r.norma}</span> },
    {
      key: 'estado',
      header: 'Estado',
      width: '105px',
      align: 'center',
      render: (r) => (
        <span className={`font-bold text-[11px] ${r.estado === 'GENERADO' ? 'text-[#1E6F42]' : 'text-[#6E6E73]'}`}>
          {r.estado}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Cierre Contable Anual (Dinámica PCGE Elemento 8) y Asiento de Apertura"
        subtitulo="Secuencia ordenada de cancelación de cuentas de gestión, traslado a resultados acumulados y reapertura"
        acciones={[
          {
            id: 'simular-cierre',
            label: simulacionQuery.isFetching ? 'Simulando...' : 'Simular cierre',
            icono: Search,
            disabled: simulacionQuery.isFetching,
            onClick: handleSimularCierre,
          },
          {
            id: 'revertir-cierre',
            label: revertirMutation.isPending ? 'Revirtiendo...' : 'Revertir cierre',
            icono: RotateCcw,
            disabled: revertirMutation.isPending,
            onClick: handleRevertirCierre,
          },
          {
            id: 'ejecutar-cierre',
            label: ejecutando ? 'Generando secuencia...' : `Ejecutar cierre anual ${ejercicio}`,
            icono: Play,
            primario: true,
            disabled: ejecutando,
            onClick: ejecutarCierreAnual,
          },
        ]}
        derecha={
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] text-[#6E6E73]">Ejercicio Gravable:</label>
            <select
              value={ejercicio}
              onChange={(e) => setEjercicio(e.target.value)}
              className="h-8 px-2.5 text-[12px] font-mono bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] rounded-md"
            >
              <option value="2026">2026</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
            </select>
          </div>
        }
      />

      <div className="flex-1 p-3 overflow-auto flex flex-col gap-3">
        {mostrarSimulacion && simulacionQuery.data && (
          <AvisoBanner variante="info">
            Simulación ejercicio {ejercicio}: {(simulacionQuery.data as any)?.asientosPropuestos?.length ?? (simulacionQuery.data as any)?.pasos?.length ?? 5} pasos evaluados — Utilidad/Resultado estimado:{' '}
            <strong>
              S/ {Number((simulacionQuery.data as any)?.utilidadAntesImpuesto ?? (simulacionQuery.data as any)?.resultadoEjercicio ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
            </strong>
          </AvisoBanner>
        )}
        <TablaDensa
          columnas={columnas}
          datos={pasos}
          rowKey={(r) => r.paso}
        />
      </div>
    </div>
  );
};
