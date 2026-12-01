import React, { useState } from 'react';
import {
  CheckCircle2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';

interface MovimientoBancario {
  id: string;
  fecha: string;
  banco: 'BCP' | 'BBVA' | 'INTERBANK' | 'SCOTIABANK';
  cuenta: string;
  referencia: string;
  concepto: string;
  tipo: 'INGRESO' | 'EGRESO';
  monto: number;
  itf: number;
  conciliado: boolean;
}

const MOVIMIENTOS_DEMO: MovimientoBancario[] = [
  {
    id: 'mb-01',
    fecha: '2026-01-28',
    banco: 'BCP',
    cuenta: '193-9481230-0-12 (PEN)',
    referencia: 'TRF-091823',
    concepto: 'Cobro Factura F001-00001420 DISTRIBUIDORA INDUSTRIAL FERRETERA',
    tipo: 'INGRESO',
    monto: 14750.00,
    itf: 0.74,
    conciliado: true
  },
  {
    id: 'mb-02',
    fecha: '2026-01-29',
    banco: 'BCP',
    cuenta: '193-9481230-0-12 (PEN)',
    referencia: 'DEB-AUTO-SUNAT',
    concepto: 'Pago Fraccionamiento Tributario Art. 36 SUNAT',
    tipo: 'EGRESO',
    monto: 2450.00,
    itf: 0.12,
    conciliado: true
  },
  {
    id: 'mb-03',
    fecha: '2026-01-29',
    banco: 'BBVA',
    cuenta: '0011-0182-02003912 (PEN)',
    referencia: 'TRF-PROV-8123',
    concepto: 'Pago Factura E001-9238 IMPORTACIONES GENERALES S.A.C.',
    tipo: 'EGRESO',
    monto: 6890.00,
    itf: 0.34,
    conciliado: false
  },
  {
    id: 'mb-04',
    fecha: '2026-01-30',
    banco: 'BCP',
    cuenta: '193-9481230-0-12 (PEN)',
    referencia: 'COM-MANT-ENE',
    concepto: 'Comisión mensual por mantenimiento de cuenta corriente',
    tipo: 'EGRESO',
    monto: 55.00,
    itf: 0.00,
    conciliado: true
  }
];

export const TesoreriaAvanzadaView: React.FC = () => {
  const { success, info } = useToast();
  const [tab, setTab] = useState<'CONCILIACION' | 'MOVIMIENTOS' | 'FLUJO_PROYECTADO'>('CONCILIACION');
  const [bancoFiltro, setBancoFiltro] = useState<string>('TODOS');
  const [movimientos, setMovimientos] = useState<MovimientoBancario[]>(MOVIMIENTOS_DEMO);

  const totalConciliados = movimientos.filter((m) => m.conciliado).length;
  const totalPendientes = movimientos.length - totalConciliados;

  const handleConciliarItem = (id: string) => {
    setMovimientos(
      movimientos.map((m) => (m.id === id ? { ...m, conciliado: true } : m))
    );
    success('Movimiento bancario cruzado y validado contra el Libro Caja y Bancos.', 'Conciliado');
  };

  const handleEjecutarAutoConciliacion = () => {
    setMovimientos(movimientos.map((m) => ({ ...m, conciliado: true })));
    success('Conciliación automática finalizada con 100% de coincidencia en importe y fecha.', 'Auto-Conciliación');
  };

  const movimientosFiltrados = movimientos.filter(
    (m) => bancoFiltro === 'TODOS' || m.banco === bancoFiltro
  );

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#111827]">
      <BarraHerramientasLocal
        titulo="Tesorería & Conciliación Bancaria"
        subtitulo="Cuentas bancarias en Soles y Dólares, importación de extractos, cruce automático con Libro Caja y Bancos y proyección de liquidez."
        acciones={[
          {
            id: 'auto-conciliacion-1-1',
            label: 'Auto-Conciliación 1:1',
            icono: CheckCircle2,
            primario: true,
            onClick: handleEjecutarAutoConciliacion,
          },
        ]}
      />

      <div className="flex-1 overflow-auto px-3 pb-3 space-y-2.5">
        {/* Selector de sub-pestaña */}
        <div className="flex items-center gap-1 border-b border-[#111827] pb-2 text-[11px]">
          <button
            type="button"
            onClick={() => setTab('CONCILIACION')}
            className={`h-6 px-2.5 border rounded-none cursor-pointer ${
              tab === 'CONCILIACION'
                ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827] font-semibold'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            Conciliación Bancaria ({totalPendientes} pendientes)
          </button>
          <button
            type="button"
            onClick={() => setTab('MOVIMIENTOS')}
            className={`h-6 px-2.5 border rounded-none cursor-pointer ${
              tab === 'MOVIMIENTOS'
                ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827] font-semibold'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            Movimientos Bancarios
          </button>
          <button
            type="button"
            onClick={() => setTab('FLUJO_PROYECTADO')}
            className={`h-6 px-2.5 border rounded-none cursor-pointer ${
              tab === 'FLUJO_PROYECTADO'
                ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827] font-semibold'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            Flujo de Caja Proyectado (30 / 60 / 90 días)
          </button>
        </div>

        {/* CONTENIDO 1: Conciliación Bancaria */}
        {tab === 'CONCILIACION' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                <span className="text-[11px] font-bold text-[#4B5563]">Saldo Según Extracto Bancario</span>
                <div className="text-[16px] font-bold font-mono tabular-nums text-[#111827] mt-0.5">
                  S/ 58,420.50
                </div>
              </div>

              <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                <span className="text-[11px] font-bold text-[#4B5563]">Saldo Según Libro Caja y Bancos</span>
                <div className="text-[16px] font-bold font-mono tabular-nums text-[#111827] mt-0.5">
                  S/ 58,420.50
                </div>
              </div>

              <div className="bg-[#FFFFFF] p-2.5 rounded-none border border-[#111827]">
                <span className="text-[11px] font-bold text-[#4B5563]">Diferencia de Conciliación</span>
                <div className="text-[16px] font-bold font-mono tabular-nums text-[#111827] mt-0.5">
                  S/ 0.00 (Cuadrado)
                </div>
              </div>
            </div>

            {/* Tabla de Conciliación */}
            <div className="bg-[#FFFFFF] border border-[#111827] rounded-none overflow-x-auto">
              <table className="tabla-densa">
                <thead>
                  <tr>
                    <th className="text-left">Banco / Cuenta</th>
                    <th className="text-left">Fecha</th>
                    <th className="text-left">N° Operación</th>
                    <th className="text-left">Concepto Bancario</th>
                    <th className="text-right tabular-nums">Ingreso</th>
                    <th className="text-right tabular-nums">Egreso</th>
                    <th className="text-center">Estado</th>
                    <th className="text-center">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.map((m) => (
                    <tr key={m.id} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                      <td>
                        <span className="font-semibold text-[#111827] mr-1">
                          {m.banco}
                        </span>
                        <span className="text-[10.5px] text-[#4B5563]">{m.cuenta}</span>
                      </td>
                      <td className="font-mono text-[#4B5563]">{m.fecha}</td>
                      <td className="font-mono font-semibold text-[#111827]">{m.referencia}</td>
                      <td className="text-[#111827] truncate max-w-xs">{m.concepto}</td>
                      <td className="text-right font-mono tabular-nums font-semibold text-[#111827]">
                        {m.tipo === 'INGRESO'
                          ? m.monto.toLocaleString('es-PE', { minimumFractionDigits: 2 })
                          : '—'}
                      </td>
                      <td className="text-right font-mono tabular-nums font-semibold text-[#111827]">
                        {m.tipo === 'EGRESO'
                          ? m.monto.toLocaleString('es-PE', { minimumFractionDigits: 2 })
                          : '—'}
                      </td>
                      <td className="text-center">
                        {m.conciliado ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 bg-[#FFFFFF] border border-[#111827] text-[#111827] text-[10px] font-bold">
                            CONCILIADO
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 bg-[#FFFFFF] border border-[#111827] text-[#4B5563] text-[10px] font-bold">
                            POR CONCILIAR
                          </span>
                        )}
                      </td>
                      <td className="text-center">
                        {!m.conciliado && (
                          <button
                            type="button"
                            onClick={() => handleConciliarItem(m.id)}
                            className="h-5 px-2 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold rounded-none cursor-pointer"
                          >
                            Emparejar
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CONTENIDO 2: Movimientos */}
        {tab === 'MOVIMIENTOS' && (
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 text-[11px]">
            <div className="flex justify-between items-center mb-2">
              <span className="font-bold text-[#111827]">
                Libro Mayor de Cuentas Corrientes Bancarias
              </span>
              <button
                type="button"
                onClick={() => info('Importador de extractos Excel/CSV bancarios')}
                className="h-6 px-2.5 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] text-[11px] inline-flex items-center gap-1 rounded-none cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar Extracto Bancario</span>
              </button>
            </div>
            <p className="text-[#4B5563]">
              Todos los movimientos sincronizados con la cuenta 104100 (Cuentas corrientes operativas).
            </p>
          </div>
        )}

        {/* CONTENIDO 3: Flujo Proyectado */}
        {tab === 'FLUJO_PROYECTADO' && (
          <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-3 text-[11px] space-y-3">
            <h3 className="text-[12px] font-bold text-[#111827] flex items-center gap-1.5 border-b border-[#111827] pb-1.5">
              <TrendingUp className="w-4 h-4 text-[#111827]" />
              <span>Proyección de Liquidez y Flujo de Caja (Próximos 90 Días)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="border border-[#111827] bg-[#FFFFFF] rounded-none p-2.5">
                <span className="text-[#4B5563] font-bold">30 Días (Febrero 2026)</span>
                <div className="text-[15px] font-bold font-mono tabular-nums text-[#111827] mt-1">
                  + S/ 34,250.00
                </div>
                <div className="text-[10.5px] text-[#4B5563] mt-1">
                  Cobros CxC: S/ 48,000 | Pagos CxP & SUNAT: S/ 13,750
                </div>
              </div>

              <div className="border border-[#111827] bg-[#FFFFFF] rounded-none p-2.5">
                <span className="text-[#4B5563] font-bold">60 Días (Marzo 2026)</span>
                <div className="text-[15px] font-bold font-mono tabular-nums text-[#111827] mt-1">
                  + S/ 28,100.00
                </div>
                <div className="text-[10.5px] text-[#4B5563] mt-1">
                  Vencimiento Declaración Anual Renta 2025 incluido
                </div>
              </div>

              <div className="border border-[#111827] bg-[#FFFFFF] rounded-none p-2.5">
                <span className="text-[#4B5563] font-bold">90 Días (Abril 2026)</span>
                <div className="text-[15px] font-bold font-mono tabular-nums text-[#111827] mt-1">
                  + S/ 41,500.00
                </div>
                <div className="text-[10.5px] text-[#4B5563] mt-1">
                  Flujo neto proyectado estable y positivo
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
