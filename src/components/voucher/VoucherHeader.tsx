import React from 'react';
import {
  Plus,
  Save,
  CheckCircle,
  Copy,
  RotateCcw,
  Ban,
  Printer,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Lock
} from 'lucide-react';
import { SUBDIARIOS_SISTEMA } from '../../data/sunatCatalogos';
import { PlantillaAsiento } from './plantillasAsientos';

interface VoucherHeaderProps {
  empresaRazonSocial: string;
  empresaRuc: string;
  periodo: string;
  usuarioNombre: string;
  subdiario: string;
  subdiarioFijo?: string;
  subdiarioNombre?: string;
  numeroVoucher: string;
  fechaContable: string;
  fechaEmisionDocRef: string;
  moneda: 'PEN' | 'USD';
  tipoCambioCompra: number;
  tipoCambioVenta: number;
  glosaGeneral: string;
  estado: 'BORRADOR' | 'CONTABILIZADO' | 'ANULADO';
  cuo?: string;
  isPeriodoCerrado?: boolean;
  onSubdiarioChange: (val: string) => void;
  onNumeroVoucherChange: (val: string) => void;
  onFechaContableChange: (val: string) => void;
  onFechaEmisionDocRefChange: (val: string) => void;
  onMonedaChange: (val: 'PEN' | 'USD') => void;
  onActualizarTipoCambio: () => void;
  onGlosaGeneralChange: (val: string) => void;
  onNuevo: () => void;
  onGuardarBorrador: () => void;
  onContabilizar: () => void;
  onDuplicar?: () => void;
  onExtornar?: () => void;
  onAnular?: () => void;
  onImprimirVoucher?: () => void;
  onBuscar?: () => void;
  onSeleccionarPlantilla?: (plantilla: PlantillaAsiento) => void;
  onAnteriorVoucher?: () => void;
  onSiguienteVoucher?: () => void;
  puedeContabilizar: boolean;
}

export const VoucherHeader: React.FC<VoucherHeaderProps> = ({
  empresaRazonSocial,
  empresaRuc,
  periodo,
  usuarioNombre,
  subdiario,
  subdiarioFijo,
  subdiarioNombre,
  numeroVoucher,
  fechaContable,
  fechaEmisionDocRef,
  moneda,
  tipoCambioCompra,
  tipoCambioVenta,
  glosaGeneral,
  estado,
  cuo,
  isPeriodoCerrado = false,
  onSubdiarioChange,
  onNumeroVoucherChange,
  onFechaContableChange,
  onFechaEmisionDocRefChange,
  onMonedaChange,
  onActualizarTipoCambio,
  onGlosaGeneralChange,
  onNuevo,
  onGuardarBorrador,
  onContabilizar,
  onDuplicar,
  onExtornar,
  onAnular,
  onImprimirVoucher,
  onBuscar,
  onSeleccionarPlantilla,
  onAnteriorVoucher,
  onSiguienteVoucher,
  puedeContabilizar,
}) => {
  const subdiarioObj = SUBDIARIOS_SISTEMA.find((s: { codigo: string; descripcion: string }) => s.codigo === subdiario) || {
    codigo: subdiario,
    descripcion: 'SUBDIARIO',
  };

  const esContabilizado = estado === 'CONTABILIZADO';

  return (
    <div className="bg-[#FFFFFF] border-b border-black/[0.08] font-sans text-xs select-none">
      {/* 1. Barra de Título Superior de Escritorio */}
      <div className="bg-[#FFFFFF] text-[#1D1D1F] border-b border-black/[0.08] px-4 py-2 flex flex-wrap items-center justify-between text-[12px] font-mono">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-[#1D1D1F] tracking-wide">
            [VOUCHER #{numeroVoucher || 'PROVISIONAL'}]
          </span>
          <span className="text-[#6E6E73] font-normal">
            {subdiarioObj.codigo} - {subdiarioObj.descripcion}
          </span>
          <span className="text-black/[0.15]">|</span>
          <span className="text-[#6E6E73] font-normal">PERÍODO: <strong className="font-medium text-[#1D1D1F]">{periodo}</strong></span>
        </div>

        <div className="flex items-center gap-3">
          {isPeriodoCerrado && (
            <span className="bg-red-500/[0.08] text-red-800 font-medium px-2 py-0.5 text-[10.5px] tracking-wide border border-red-500/20 rounded-md flex items-center gap-1">
              <Lock className="w-3 h-3 text-red-700" />
              PERÍODO CERRADO
            </span>
          )}
          {/* Badge de Estado */}
          {estado === 'CONTABILIZADO' ? (
            <span className="bg-emerald-500/[0.08] text-emerald-900 font-medium px-2 py-0.5 text-[10.5px] tracking-wide border border-emerald-500/20 rounded-md flex items-center gap-1">
              <Lock className="w-3 h-3 text-emerald-800" />
              CONTABILIZADO {cuo ? `[CUO: ${cuo}]` : ''}
            </span>
          ) : estado === 'ANULADO' ? (
            <span className="bg-red-500/[0.08] text-red-800 font-medium px-2 py-0.5 text-[10.5px] tracking-wide border border-red-500/20 rounded-md">
              ANULADO
            </span>
          ) : (
            <span className="bg-black/[0.03] text-[#1D1D1F] font-medium px-2 py-0.5 text-[10.5px] tracking-wide border border-black/[0.08] rounded-md">
              Borrador (Pendiente de contabilizar)
            </span>
          )}

          <span className="text-[#6E6E73] text-[11.5px] font-normal font-sans">
            Usuario: <strong className="font-medium text-[#1D1D1F]">{usuarioNombre}</strong>
          </span>
        </div>
      </div>

      {/* 2. Barra de Herramientas de Escritorio con Atajos de Teclado (1 primario + resto ghost) */}
      <div className="bg-[#FFFFFF] border-b border-black/[0.08] px-4 py-2 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {/* F10 Nuevo */}
          <button
            type="button"
            onClick={onNuevo}
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Crear nuevo voucher contable (F10)"
          >
            <Plus className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>Nuevo <kbd className="text-[10px] bg-black/[0.03] px-1 py-0.5 border border-black/[0.08] text-[#6E6E73] rounded ml-0.5">F10</kbd></span>
          </button>

          {/* Ctrl+S Guardar Asiento */}
          <button
            type="button"
            onClick={onGuardarBorrador}
            disabled={esContabilizado || isPeriodoCerrado}
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] disabled:opacity-40 font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-not-allowed"
            title="Guardar asiento en base de datos (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>Guardar asiento <kbd className="text-[10px] bg-black/[0.03] px-1 py-0.5 border border-black/[0.08] text-[#6E6E73] rounded ml-0.5">Ctrl+S</kbd></span>
          </button>

          {/* F8 Contabilizar (Botón Primario Único) */}
          <button
            type="button"
            onClick={onContabilizar}
            disabled={esContabilizado || isPeriodoCerrado || !puedeContabilizar}
            className="bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-40 text-white font-medium py-2 px-3.5 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-not-allowed"
            title="Validar partida doble y asentar con correlativo inmutable (F8)"
          >
            <CheckCircle className="w-3.5 h-3.5 text-white" strokeWidth={1.6} />
            <span>Contabilizar <kbd className="text-[10px] bg-white/15 px-1 py-0.5 border border-white/25 text-white rounded ml-0.5">F8</kbd></span>
          </button>

          <span className="text-black/[0.12] mx-0.5">|</span>

          {/* Duplicar */}
          {onDuplicar && (
            <button
              type="button"
              onClick={onDuplicar}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Duplicar asiento en nuevo borrador"
            >
              <Copy className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
              <span>Duplicar</span>
            </button>
          )}

          {/* Extornar */}
          {onExtornar && esContabilizado && (
            <button
              type="button"
              onClick={onExtornar}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Generar asiento de extorno inverso"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
              <span>Extornar</span>
            </button>
          )}

          {/* Anular */}
          {onAnular && esContabilizado && (
            <button
              type="button"
              onClick={onAnular}
              className="bg-transparent border border-black/[0.10] text-red-700 hover:bg-red-500/[0.06] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Anular asiento contabilizado (genera extorno formal)"
            >
              <Ban className="w-3.5 h-3.5 text-red-700" strokeWidth={1.6} />
              <span>Anular</span>
            </button>
          )}

          {/* Imprimir */}
          {onImprimirVoucher && (
            <button
              type="button"
              onClick={onImprimirVoucher}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Imprimir comprobante de voucher en formato estándar"
            >
              <Printer className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
              <span>Imprimir</span>
            </button>
          )}

          {/* Buscar */}
          {onBuscar && (
            <button
              type="button"
              onClick={onBuscar}
              className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Buscar vouchers registrados (F3)"
            >
              <Search className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
              <span>Buscar <kbd className="text-[10px] bg-black/[0.03] px-1 py-0.5 border border-black/[0.08] text-[#6E6E73] rounded ml-0.5">F3</kbd></span>
            </button>
          )}
        </div>

        {/* Navegación de Vouchers Anterior / Siguiente */}
        <div className="flex items-center gap-1.5">
          {onAnteriorVoucher && (
            <button
              type="button"
              onClick={onAnteriorVoucher}
              className="p-2 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] text-[#1D1D1F] rounded-md cursor-pointer transition-colors"
              title="Voucher anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}
          {onSiguienteVoucher && (
            <button
              type="button"
              onClick={onSiguienteVoucher}
              className="p-2 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] text-[#1D1D1F] rounded-md cursor-pointer transition-colors"
              title="Voucher siguiente"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 3. Formulario Compacto de Encabezado (2 a 3 filas de escritorio) */}
      <div className="px-4 py-3 bg-[#FFFFFF] grid grid-cols-12 gap-x-4 gap-y-2.5 text-[12px]">
        {/* Fila 1 */}
        {/* Subdiario */}
        <div className="col-span-12 sm:col-span-4 flex items-center gap-2">
          <label className="w-20 font-medium text-[#6E6E73] shrink-0">Subdiario:</label>
          {subdiarioFijo ? (
            <div className="flex-1 py-1.5 bg-black/[0.025] border border-black/[0.08] px-2.5 text-[#1D1D1F] font-mono font-medium text-[11.5px] rounded-md flex items-center gap-1.5">
              <span className="bg-[#1D1D1F] text-white px-1.5 py-0.5 rounded text-[10px]">{subdiario}</span>
              <span className="truncate">{subdiarioNombre || (subdiario === '10' ? 'Diario General' : subdiario === '08' ? 'Ajustes' : subdiario === '00' ? 'Apertura' : 'Subdiario Asignado')}</span>
            </div>
          ) : (
            <select
              value={subdiario}
              onChange={(e) => onSubdiarioChange(e.target.value)}
              disabled={esContabilizado}
              className="flex-1 py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2.5 text-[#1D1D1F] font-mono text-[11.5px] rounded-md focus:outline-none"
            >
              {SUBDIARIOS_SISTEMA.filter(s => ['00', '08', '09', '10', '11'].includes(s.codigo)).map((s: { codigo: string; descripcion: string }) => (
                <option key={s.codigo} value={s.codigo}>
                  {s.codigo} - {s.descripcion}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Número de Voucher */}
        <div className="col-span-6 sm:col-span-3 flex items-center gap-2">
          <label className="w-20 font-medium text-[#6E6E73] shrink-0">Nº Voucher:</label>
          <input
            type="text"
            value={numeroVoucher}
            onChange={(e) => onNumeroVoucherChange(e.target.value)}
            disabled={esContabilizado}
            className="w-full py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2.5 text-[#1D1D1F] font-mono font-medium text-[11.5px] rounded-md focus:outline-none"
            placeholder="01090001"
          />
        </div>

        {/* Fecha Contable */}
        <div className="col-span-6 sm:col-span-3 flex items-center gap-2">
          <label className="w-20 font-medium text-[#6E6E73] shrink-0">F. Contable:</label>
          <input
            type="date"
            value={fechaContable}
            onChange={(e) => onFechaContableChange(e.target.value)}
            disabled={esContabilizado}
            className="w-full py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2.5 text-[#1D1D1F] font-mono text-[11.5px] rounded-md focus:outline-none"
          />
        </div>

        {/* Moneda */}
        <div className="col-span-12 sm:col-span-2 flex items-center gap-2">
          <label className="w-16 font-medium text-[#6E6E73] shrink-0">Moneda:</label>
          <select
            value={moneda}
            onChange={(e) => onMonedaChange(e.target.value as 'PEN' | 'USD')}
            disabled={esContabilizado}
            className="w-full py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2 text-[#1D1D1F] font-mono font-medium text-[11.5px] rounded-md focus:outline-none"
          >
            <option value="PEN">PEN (Soles)</option>
            <option value="USD">USD (Dólares)</option>
          </select>
        </div>

        {/* Fila 2 */}
        {/* Fecha Emisión Referencia */}
        <div className="col-span-12 sm:col-span-4 flex items-center gap-2">
          <label className="w-20 font-medium text-[#6E6E73] shrink-0">F. Doc. Ref:</label>
          <input
            type="date"
            value={fechaEmisionDocRef}
            onChange={(e) => onFechaEmisionDocRefChange(e.target.value)}
            disabled={esContabilizado}
            className="w-full py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2.5 text-[#1D1D1F] font-mono text-[11.5px] rounded-md focus:outline-none"
          />
        </div>

        {/* Tipo de Cambio Unificado */}
        <div className="col-span-12 sm:col-span-4 flex items-center gap-2">
          <label className="w-20 font-medium text-[#6E6E73] shrink-0">Tipo Cambio:</label>
          <div className="flex-1 flex items-center gap-1.5">
            {tipoCambioCompra > 0 && tipoCambioVenta > 0 ? (
              <>
                <span className="text-[11px] text-[#6E6E73]">C:</span>
                <input
                  type="text"
                  readOnly
                  value={tipoCambioCompra.toFixed(3)}
                  className="w-16 py-1.5 bg-black/[0.02] border border-black/[0.08] px-2 text-[#1D1D1F] font-mono text-[11.5px] text-right tabular-nums rounded-md focus:outline-none"
                />
                <span className="text-[11px] text-[#6E6E73]">V:</span>
                <input
                  type="text"
                  readOnly
                  value={tipoCambioVenta.toFixed(3)}
                  className="w-16 py-1.5 bg-black/[0.02] border border-black/[0.08] px-2 text-[#1D1D1F] font-mono text-[11.5px] text-right font-medium tabular-nums rounded-md focus:outline-none"
                />
              </>
            ) : (
              <span className="py-1 inline-flex items-center text-[11px] font-medium text-red-800 bg-red-500/[0.08] px-2 border border-red-500/20 rounded-md">
                Sin tipo de cambio
              </span>
            )}
            <button
              type="button"
              onClick={onActualizarTipoCambio}
              disabled={esContabilizado}
              className="p-1.5 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] text-[#1D1D1F] rounded-md cursor-pointer transition-colors disabled:opacity-40"
              title="Ingresar o actualizar tipo de cambio"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {/* Glosa General */}
        <div className="col-span-12 flex items-center gap-2 pt-0.5">
          <label className="w-20 font-medium text-[#6E6E73] shrink-0">Glosa General:</label>
          <input
            type="text"
            value={glosaGeneral}
            onChange={(e) => onGlosaGeneralChange(e.target.value)}
            disabled={esContabilizado}
            placeholder="Ingrese la descripción de la operación contable..."
            className="flex-1 py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2.5 text-[#1D1D1F] placeholder-[#6E6E73] text-[12px] rounded-md focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};
