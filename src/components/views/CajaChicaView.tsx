import React, { useState } from 'react';
import {
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';

interface GastoCajaChica {
  id: string;
  fecha: string;
  tipoDoc: string;
  serieNumero: string;
  proveedor: string;
  concepto: string;
  cuentaPcge: string;
  monto: number;
}

const GASTOS_INICIALES: GastoCajaChica[] = [
  {
    id: 'g-01',
    fecha: '2026-01-12',
    tipoDoc: '01 FACTURA',
    serieNumero: 'F002-0001429',
    proveedor: 'LIBRERIA & UTILES TAY HENG S.A.C.',
    concepto: 'Útiles de oficina, archivadores de palanca y tóner',
    cuentaPcge: '656100 - Suministros diversos',
    monto: 320.00
  },
  {
    id: 'g-02',
    fecha: '2026-01-16',
    tipoDoc: 'RECIBO GASTO',
    serieNumero: 'MOV-0001',
    proveedor: 'MOVILIDAD LOCAL MENSAJERIA',
    concepto: 'Trámites notariales y entrega de libros contables',
    cuentaPcge: '631100 - Transporte y movilidad',
    monto: 85.00
  },
  {
    id: 'g-03',
    fecha: '2026-01-20',
    tipoDoc: '03 BOLETA',
    serieNumero: 'B005-004312',
    proveedor: 'CAFETERIA & SERVICIOS GOURMET E.I.R.L.',
    concepto: 'Refrigerio de equipo en cierre contable mensual',
    cuentaPcge: '639100 - Gastos de representación y refrigerio',
    monto: 145.00
  },
  {
    id: 'g-04',
    fecha: '2026-01-24',
    tipoDoc: '01 FACTURA',
    serieNumero: 'F101-000918',
    proveedor: 'SERVICIOS DE LIMPIEZA EXPRESS S.A.',
    concepto: 'Materiales desinfectantes y útiles de limpieza',
    cuentaPcge: '656200 - Materiales de limpieza',
    monto: 190.00
  }
];

export const CajaChicaView: React.FC = () => {
  const { success, info } = useToast();
  const [fondoAsignado, setFondoAsignado] = useState<number>(2000.00);
  const [gastos, setGastos] = useState<GastoCajaChica[]>(GASTOS_INICIALES);
  const [mostrarModalNuevo, setMostrarModalNuevo] = useState(false);

  // Form states
  const [fechaNuevo, setFechaNuevo] = useState(new Date().toISOString().split('T')[0]);
  const [tipoDocNuevo, setTipoDocNuevo] = useState('01 FACTURA');
  const [docNuevo, setDocNuevo] = useState('');
  const [proveedorNuevo, setProveedorNuevo] = useState('');
  const [conceptoNuevo, setConceptoNuevo] = useState('');
  const [cuentaNuevo, setCuentaNuevo] = useState('656100 - Suministros diversos');
  const [montoNuevo, setMontoNuevo] = useState<number>(150);

  const totalGastado = gastos.reduce((acc, g) => acc + g.monto, 0);
  const saldoDisponible = fondoAsignado - totalGastado;
  const porcentajeUtilizado = Math.min(100, (totalGastado / fondoAsignado) * 100);

  const handleAgregarGasto = (e: React.FormEvent) => {
    e.preventDefault();
    if (montoNuevo > saldoDisponible) {
      info('El monto solicitado excede el saldo remanente de la caja chica.');
      return;
    }

    const nuevoGasto: GastoCajaChica = {
      id: `g-${Date.now()}`,
      fecha: fechaNuevo,
      tipoDoc: tipoDocNuevo,
      serieNumero: docNuevo || `VOU-${Date.now().toString().slice(-4)}`,
      proveedor: proveedorNuevo || 'PROVEEDOR MENOR',
      concepto: conceptoNuevo || 'Gasto operativo menor',
      cuentaPcge: cuentaNuevo,
      monto: Number(montoNuevo)
    };

    setGastos([nuevoGasto, ...gastos]);
    setMostrarModalNuevo(false);
    success('Gasto registrado con imputación contable al PCGE.', 'Caja Chica');
  };

  const handleSolicitarReposicion = () => {
    success(
      `Póliza de reembolso por S/ ${totalGastado.toFixed(2)} enviada al Libro Caja y Bancos. Fondo restablecido a S/ ${fondoAsignado.toFixed(2)}.`,
      'Reposición Ejecutada'
    );
    setGastos([]);
  };

  const columnas: ColumnaTablaDensa<GastoCajaChica>[] = [
    {
      key: 'fecha',
      header: 'Fecha',
      width: '90px',
      render: (g) => <span className="font-mono text-[#111827]">{g.fecha}</span>,
    },
    {
      key: 'doc',
      header: 'Tipo / N° Doc',
      width: '185px',
      render: (g) => (
        <div>
          <span className="font-semibold text-[#111827] mr-1">{g.tipoDoc}</span>
          <span className="font-mono text-[#111827]">{g.serieNumero}</span>
        </div>
      ),
    },
    {
      key: 'proveedor',
      header: 'Proveedor / Beneficiario',
      render: (g) => <span className="font-medium text-[#111827]">{g.proveedor}</span>,
    },
    {
      key: 'concepto',
      header: 'Concepto / Glosa',
      render: (g) => <span className="text-[#4B5563]">{g.concepto}</span>,
    },
    {
      key: 'cuentaPcge',
      header: 'Imputación Contable',
      render: (g) => <span className="font-mono text-[11px] text-[#111827]">{g.cuentaPcge}</span>,
    },
    {
      key: 'monto',
      header: 'Importe (S/)',
      width: '110px',
      align: 'right',
      numeric: true,
      render: (g) => (
        <span className="font-mono font-bold text-[#111827]">
          {g.monto.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#111827]">
      <BarraHerramientasLocal
        titulo="Caja Chica & Fondo Fijo"
        subtitulo="Control de gastos menores, comprobantes físicos, imputación a cuentas del PCGE (Elemento 6) y pólizas de reposición."
        acciones={[
          {
            id: 'registrar-gasto-caja-chica',
            label: 'Registrar Gasto',
            icono: Plus,
            primario: true,
            onClick: () => setMostrarModalNuevo(true),
          },
          {
            id: 'solicitar-reposicion-caja-chica',
            label: 'Solicitar Reposición',
            icono: RefreshCw,
            disabled: totalGastado === 0,
            onClick: handleSolicitarReposicion,
          },
        ]}
      />

      <div className="flex-1 overflow-auto px-3 pb-3 space-y-2.5">
        {/* Tarjetas de Arqueo y Resumen */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="bg-[#FFFFFF] p-2.5 border border-[#111827] rounded-none">
            <span className="text-[11px] font-bold text-[#4B5563]">
              Fondo Fijo Autorizado
            </span>
            <div className="text-[16px] font-bold font-mono tabular-nums text-[#111827] mt-0.5">
              S/ {fondoAsignado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-[10px] text-[#4B5563]">Responsable: Asistente Contable</span>
          </div>

          <div className="bg-[#FFFFFF] p-2.5 border border-[#111827] rounded-none">
            <span className="text-[11px] font-bold text-[#4B5563]">
              Total Gastado Acumulado
            </span>
            <div
              className={`text-[16px] font-bold font-mono tabular-nums mt-0.5 ${
                porcentajeUtilizado > 80 ? 'text-[#B91C1C]' : 'text-[#111827]'
              }`}
            >
              S/ {totalGastado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
            </div>
            <div className="w-full bg-[#E5E7EB] border border-[#111827] h-1.5 rounded-none mt-1.5 overflow-hidden">
              <div
                className={`h-full ${porcentajeUtilizado > 80 ? 'bg-[#B91C1C]' : 'bg-[#111827]'}`}
                style={{ width: `${porcentajeUtilizado}%` }}
              />
            </div>
          </div>

          <div className="bg-[#FFFFFF] p-2.5 border border-[#111827] rounded-none">
            <span className="text-[11px] font-bold text-[#4B5563]">
              Saldo Disponible en Efectivo
            </span>
            <div className="text-[16px] font-bold font-mono tabular-nums text-[#111827] mt-0.5">
              S/ {saldoDisponible.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
            </div>
            <span className="text-[10px] text-[#4B5563]">Disponible para desembolso inmediato</span>
          </div>
        </div>

        {/* Tabla de Rendición de Gastos */}
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none">
          <div className="px-3 py-1.5 bg-[#FFFFFF] border-b border-[#111827] flex justify-between items-center text-[11px]">
            <span className="font-bold text-[#111827]">
              Rendición de Gastos de Caja Chica ({gastos.length} registros)
            </span>
            <span className="text-[#4B5563] font-mono text-[10.5px]">
              Cuenta PCGE Centralizadora: 102100 (Fondos Fijos)
            </span>
          </div>

          <div className="p-2">
            <TablaDensa
              columnas={columnas}
              datos={gastos}
              rowKey={(g) => g.id}
              mensajeVacio="No hay gastos pendientes de reposición en caja chica."
              totales={{
                cuentaPcge: <span className="font-bold">TOTAL RENDIDO PARA REPOSICIÓN:</span>,
                monto: (
                  <span className="font-mono font-bold text-[#111827] tabular-nums">
                    S/ {totalGastado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </span>
                ),
              }}
            />
          </div>
        </div>
      </div>

      {/* Modal Nuevo Gasto */}
      <VentanaModal
        abierto={mostrarModalNuevo}
        onCerrar={() => setMostrarModalNuevo(false)}
        titulo="Registrar Nuevo Gasto de Caja Chica"
        ancho="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setMostrarModalNuevo(false)}
              className="h-7 px-3 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] text-[11px] cursor-pointer rounded-none"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-nuevo-gasto-caja-chica"
              className="h-7 px-3 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold cursor-pointer rounded-none"
            >
              Guardar Gasto
            </button>
          </>
        }
      >
        <form id="form-nuevo-gasto-caja-chica" onSubmit={handleAgregarGasto} className="space-y-2.5 text-[11px]">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-[#111827] mb-1">Fecha de Operación</label>
              <input
                type="date"
                value={fechaNuevo}
                onChange={(e) => setFechaNuevo(e.target.value)}
                className="w-full h-7 px-2 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-[#111827] mb-1">Tipo de Documento</label>
              <select
                value={tipoDocNuevo}
                onChange={(e) => setTipoDocNuevo(e.target.value)}
                className="w-full h-7 px-2 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] focus:outline-none"
              >
                <option value="01 FACTURA">01 FACTURA</option>
                <option value="03 BOLETA">03 BOLETA</option>
                <option value="RECIBO GASTO">RECIBO DE GASTO INTERNO</option>
                <option value="TICKET MAQUINA">TICKET POS / PEAJE</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#111827] mb-1">Serie y Número</label>
            <input
              type="text"
              placeholder="Ej: F001-0001290"
              value={docNuevo}
              onChange={(e) => setDocNuevo(e.target.value)}
              className="w-full h-7 px-2 bg-[#FFFFFF] border border-[#111827] rounded-none font-mono text-[11px] text-[#111827] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-[#111827] mb-1">Proveedor / Beneficiario</label>
            <input
              type="text"
              placeholder="Nombre o razón social"
              value={proveedorNuevo}
              onChange={(e) => setProveedorNuevo(e.target.value)}
              className="w-full h-7 px-2 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-[#111827] mb-1">Concepto / Glosa</label>
            <input
              type="text"
              placeholder="Motivo del desembolso"
              value={conceptoNuevo}
              onChange={(e) => setConceptoNuevo(e.target.value)}
              className="w-full h-7 px-2 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-[#111827] mb-1">Cuenta Contable PCGE (Elemento 6)</label>
            <select
              value={cuentaNuevo}
              onChange={(e) => setCuentaNuevo(e.target.value)}
              className="w-full h-7 px-2 bg-[#FFFFFF] border border-[#111827] rounded-none font-mono text-[11px] text-[#111827] focus:outline-none"
            >
              <option value="656100 - Suministros diversos">656100 - Suministros diversos</option>
              <option value="631100 - Transporte y movilidad">631100 - Transporte y movilidad</option>
              <option value="639100 - Gastos de representación y refrigerio">639100 - Gastos de representación</option>
              <option value="656200 - Materiales de limpieza">656200 - Materiales de limpieza</option>
              <option value="632100 - Correos y mensajería">632100 - Correos y mensajería</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-[#111827] mb-1">Monto Desembolsado (S/)</label>
            <input
              type="number"
              step="0.01"
              value={montoNuevo}
              onChange={(e) => setMontoNuevo(Number(e.target.value))}
              className="w-full h-7 px-2 bg-[#FFFFFF] border border-[#111827] rounded-none font-mono text-right font-bold text-[11px] text-[#111827] tabular-nums focus:outline-none"
              required
            />
          </div>
        </form>
      </VentanaModal>
    </div>
  );
};
