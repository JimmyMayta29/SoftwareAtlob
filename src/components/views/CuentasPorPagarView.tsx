import React, { useState, useEffect, useMemo } from 'react';
import { CheckCircle2, Search, Filter, RefreshCw, AlertCircle } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { analisisCuentasApi } from '../../api/analisisCuentasApi';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';

interface ObligacionPorPagar {
  id: string;
  codigoCuenta: string;
  rucProveedor: string;
  razonSocial: string;
  comprobante: string;
  fechaEmision: string;
  fechaVencimiento: string;
  importeOriginal: number;
  detraccionRetencion: number;
  netoPagarProveedor: number;
  estadoPago: 'PENDIENTE' | 'CANCELADO';
}

const PRESETS_CXP = [
  { label: 'Toda Cta 42 (Comerciales)', desde: '42', hasta: '42' },
  { label: '42 a 46 (Pasivos y Obligaciones)', desde: '42', hasta: '46' },
  { label: '41 Remuneraciones', desde: '41', hasta: '41' },
  { label: '46 Cuentas por Pagar Div.', desde: '46', hasta: '46' },
  { label: '47 Relacionadas', desde: '47', hasta: '47' },
];

export const CuentasPorPagarView: React.FC = () => {
  const { state, notify } = useAppContext();
  const { empresaId, periodo } = useEmpresaPeriodo();

  const [cuentaDesde, setCuentaDesde] = useState('42');
  const [cuentaHasta, setCuentaHasta] = useState('42');
  const [filtroTexto, setFiltroTexto] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'PENDIENTES' | 'PAGADOS'>('TODOS');
  const [cargando, setCargando] = useState(false);
  const [obligaciones, setObligaciones] = useState<ObligacionPorPagar[]>([]);

  const cargarObligaciones = async () => {
    if (!empresaId) return;
    setCargando(true);
    try {
      const res = await fetch(`/api/empresas/${empresaId}/cuentas-por-pagar`, {
        headers: {
          ...(state.token ? { Authorization: `Bearer ${state.token}` } : {})
        }
      });
      const json = await res.json().catch(() => null);
      const saldos = json?.data || [];

      if (Array.isArray(saldos) && saldos.length > 0) {
        const items: ObligacionPorPagar[] = saldos.map((s: any, idx: number) => ({
          id: s.id || `cxp-${idx}`,
          codigoCuenta: s.codigoCuenta || '4212',
          rucProveedor: s.anexoRuc || s.proveedorRuc || 'SIN_RUC',
          razonSocial: s.anexoNombre || s.proveedorNombre || 'PROVEEDOR DIVERSO',
          comprobante: s.serie && s.numero ? `${s.serie}-${s.numero}` : s.id,
          fechaEmision: s.fechaEmision ? String(s.fechaEmision).slice(0, 10) : periodo,
          fechaVencimiento: s.fechaVencimiento ? String(s.fechaVencimiento).slice(0, 10) : periodo,
          importeOriginal: Number(s.importeOriginal) || 0,
          detraccionRetencion: 0,
          netoPagarProveedor: Number(s.saldo) || 0,
          estadoPago: Number(s.saldo) <= 0 ? 'CANCELADO' : 'PENDIENTE',
        }));
        setObligaciones(items);
      } else {
        const resMov = await analisisCuentasApi.obtenerMovimientos(
          empresaId,
          periodo,
          cuentaDesde,
          undefined,
          cuentaHasta !== cuentaDesde ? cuentaHasta : undefined
        );
        if (resMov && resMov.movimientos && resMov.movimientos.length > 0) {
          const items: ObligacionPorPagar[] = resMov.movimientos
            .filter(m => m.haberPen > 0 || m.debePen > 0)
            .map((m, idx) => {
              const comp = m.docSerie && m.docNumero ? `${m.docSerie}-${m.docNumero}` : m.voucherNumero;
              const original = m.haberPen > 0 ? m.haberPen : m.debePen;
              const pagado = m.haberPen > 0 ? m.debePen : 0;
              const saldo = Math.round((original - pagado) * 100) / 100;
              return {
                id: m.lineaId || `cxp-${idx}`,
                codigoCuenta: m.codigoCuenta,
                rucProveedor: m.anexoNumeroDoc || 'SIN_RUC',
                razonSocial: m.anexoRazonSocial || m.denominacionCuenta || 'PROVEEDOR DIVERSO',
                comprobante: comp,
                fechaEmision: m.fechaContable,
                fechaVencimiento: m.fechaVencimiento || m.fechaContable,
                importeOriginal: original,
                detraccionRetencion: 0,
                netoPagarProveedor: saldo,
                estadoPago: saldo <= 0 ? 'CANCELADO' : 'PENDIENTE',
              };
            });
          setObligaciones(items);
        } else {
          setObligaciones([]);
        }
      }
    } catch {
      setObligaciones([]);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarObligaciones();
  }, [empresaId, periodo, cuentaDesde, cuentaHasta]);

  const cancelarObligacion = async (ob: ObligacionPorPagar) => {
    if (!empresaId) return;
    try {
      const res = await fetch(`/api/empresas/${empresaId}/aplicaciones-pago`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(state.token ? { Authorization: `Bearer ${state.token}` } : {})
        },
        body: JSON.stringify({
          fechaPago: new Date().toISOString().slice(0, 10),
          moneda: 'PEN',
          aplicaciones: [{
            cuentaPorPagarId: ob.id,
            importe: ob.netoPagarProveedor
          }]
        })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error || json?.message || 'Error al aplicar pago');
      }
      notify(`Pago a proveedor registrado en PostgreSQL para ${ob.comprobante} (Asiento ${ob.codigoCuenta} contra 1041)`, 'success');
      await cargarObligaciones();
    } catch (err: any) {
      notify(`Error al registrar pago: ${err.message || 'Fallo de conexión'}`, 'error');
    }
  };

  const obligacionesFiltradas = useMemo(() => {
    return obligaciones.filter((o) => {
      if (filtroEstado === 'PENDIENTES' && o.estadoPago === 'CANCELADO') return false;
      if (filtroEstado === 'PAGADOS' && o.estadoPago !== 'CANCELADO') return false;
      if (filtroTexto) {
        const busq = filtroTexto.toLowerCase();
        const coincide =
          o.rucProveedor.toLowerCase().includes(busq) ||
          o.razonSocial.toLowerCase().includes(busq) ||
          o.comprobante.toLowerCase().includes(busq) ||
          o.codigoCuenta.toLowerCase().includes(busq);
        if (!coincide) return false;
      }
      return true;
    });
  }, [obligaciones, filtroEstado, filtroTexto]);

  const columnas: ColumnaTablaDensa<ObligacionPorPagar>[] = [
    { key: 'codigoCuenta', header: 'Cuenta', width: '65px', render: (r) => <span className="font-mono font-bold text-[#1D1D1F]">{r.codigoCuenta}</span> },
    { key: 'rucProveedor', header: 'RUC Proveedor', width: '95px', render: (r) => <span className="font-mono">{r.rucProveedor}</span> },
    { key: 'razonSocial', header: 'Denominación del Proveedor', render: (r) => <span className="font-bold text-[#1D1D1F]">{r.razonSocial}</span> },
    { key: 'comprobante', header: 'Comprobante', width: '110px', render: (r) => <span className="font-mono font-bold text-[#1D1D1F]">{r.comprobante}</span> },
    { key: 'fechaEmision', header: 'F. Emisión', width: '85px', render: (r) => <span className="font-mono">{r.fechaEmision}</span> },
    { key: 'fechaVencimiento', header: 'F. Vencimiento', width: '95px', render: (r) => <span className="font-mono">{r.fechaVencimiento}</span> },
    { key: 'importeOriginal', header: 'Importe Total S/', width: '110px', align: 'right', numeric: true, render: (r) => r.importeOriginal.toFixed(2) },
    { key: 'netoPagarProveedor', header: 'Neto por Pagar S/', width: '120px', align: 'right', numeric: true, render: (r) => <span className={`font-bold ${r.netoPagarProveedor > 0 ? 'text-[#1D1D1F]' : 'text-[#6E6E73]'}`}>{r.netoPagarProveedor.toFixed(2)}</span> },
    {
      key: 'accion',
      header: 'Pago',
      width: '105px',
      align: 'center',
      render: (r) =>
        r.netoPagarProveedor > 0 ? (
          <button
            type="button"
            onClick={() => cancelarObligacion(r)}
            className="h-7 px-2 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold rounded-md cursor-pointer"
          >
            Pagar
          </button>
        ) : (
          <span className="px-1.5 py-0.5 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] font-bold text-[10px]">PAGADO</span>
        ),
    },
  ];

  const totalSaldo = obligacionesFiltradas.reduce((s, o) => s + o.netoPagarProveedor, 0);

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo={`Cuentas por Pagar Comerciales y Diversas — Rango ${cuentaDesde}${cuentaHasta !== cuentaDesde ? ` a ${cuentaHasta}` : ''} (Período ${periodo})`}
        subtitulo="Control configurable de pasivos y obligaciones con soporte de rango de cuentas (42 a 46)"
      />

      {/* Barra de Filtros y Configuración de Rangos */}
      <div className="mx-3 mb-2 p-2.5 bg-[#FFFFFF] border border-black/[0.10] flex flex-wrap items-center justify-between gap-3 text-[11px] rounded-md">
        {/* Presets rápidos */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold text-[#6E6E73] uppercase tracking-wider text-[10px]">Rango:</span>
          {PRESETS_CXP.map((p) => {
            const activo = cuentaDesde === p.desde && cuentaHasta === p.hasta;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setCuentaDesde(p.desde);
                  setCuentaHasta(p.hasta);
                }}
                className={`h-8 px-2.5 border text-[11px] rounded-md cursor-pointer ${
                  activo
                    ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border-[#1D1D1F] font-semibold'
                    : 'bg-[#FFFFFF] border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Inputs de rango personalizado y búsqueda */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1">
            <span className="font-bold text-[#1D1D1F]">Desde:</span>
            <input
              type="text"
              value={cuentaDesde}
              onChange={(e) => setCuentaDesde(e.target.value)}
              placeholder="42"
              className="w-14 h-8 px-2.5 font-mono font-bold bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1">
            <span className="font-bold text-[#1D1D1F]">Hasta:</span>
            <input
              type="text"
              value={cuentaHasta}
              onChange={(e) => setCuentaHasta(e.target.value)}
              placeholder="46"
              className="w-14 h-8 px-2.5 font-mono font-bold bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="font-bold text-[#1D1D1F]">Estado:</span>
            <select
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value as any)}
              className="h-8 px-2.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] font-semibold text-[#1D1D1F] focus:outline-none"
            >
              <option value="TODOS">Todos</option>
              <option value="PENDIENTES">Pendientes</option>
              <option value="PAGADOS">Pagados</option>
            </select>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-[#6E6E73]" />
            <input
              type="text"
              value={filtroTexto}
              onChange={(e) => setFiltroTexto(e.target.value)}
              placeholder="Buscar proveedor/RUC..."
              className="h-6 pl-7 pr-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] w-40 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={cargarObligaciones}
            disabled={cargando}
            className="h-8 px-2.5 bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] hover:bg-black/[0.04] rounded-md cursor-pointer inline-flex items-center"
            title="Refrescar obligaciones"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex-1 px-3 pb-3 overflow-hidden flex flex-col">
        <TablaDensa
          columnas={columnas}
          datos={obligacionesFiltradas}
          rowKey={(r) => r.id}
          cargando={cargando}
          totales={{
            razonSocial: <span className="font-bold">SALDO TOTAL PENDIENTE DE PAGO</span>,
            netoPagarProveedor: <span className="tabular-nums">{totalSaldo.toFixed(2)}</span>,
          }}
        />
      </div>
    </div>
  );
};
