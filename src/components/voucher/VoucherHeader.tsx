import React, { useState } from 'react';
import { 
  Plus, 
  Save, 
  CheckCircle, 
  Copy, 
  RotateCcw, 
  Ban, 
  Printer, 
  Search, 
  ChevronDown, 
  ChevronLeft, 
  ChevronRight,
  RefreshCw,
  FileText,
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
    <div className="bg-[#FFFFFF] border border-[#111827] rounded-none font-sans text-xs select-none">
      {/* 1. Barra de Título Superior de Escritorio */}
      <div className="bg-[#FFFFFF] text-[#111827] border-b border-[#111827] px-3 py-1 flex flex-wrap items-center justify-between text-[12px] font-bold font-mono">
        <div className="flex items-center gap-3">
          <span className="font-bold text-[#111827] tracking-wider">
            [VOUCHER #{numeroVoucher || 'PROVISIONAL'}]
          </span>
          <span className="text-[#4B5563] font-normal">
            {subdiarioObj.codigo} - {subdiarioObj.descripcion}
          </span>
          <span className="text-[#CBD5E1]">|</span>
          <span className="text-[#111827] font-normal">PERÍODO: <strong>{periodo}</strong></span>
        </div>

        <div className="flex items-center gap-3">
          {isPeriodoCerrado && (
            <span className="bg-[#FFFFFF] text-[#B91C1C] font-bold px-2 py-0.5 text-[10px] tracking-wider border border-[#B91C1C] rounded-none flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#B91C1C]" />
              PERÍODO CERRADO
            </span>
          )}
          {/* Badge de Estado */}
          {estado === 'CONTABILIZADO' ? (
            <span className="bg-[#FFFFFF] text-[#111827] font-bold px-2 py-0.5 text-[10px] tracking-wider border border-[#111827] rounded-none flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#111827]" />
              CONTABILIZADO {cuo ? `[CUO: ${cuo}]` : ''}
            </span>
          ) : estado === 'ANULADO' ? (
            <span className="bg-[#FFFFFF] text-[#B91C1C] font-bold px-2 py-0.5 text-[10px] tracking-wider border border-[#B91C1C] rounded-none">
              ANULADO
            </span>
          ) : (
            <span className="bg-[#FFFFFF] text-[#111827] font-bold px-2 py-0.5 text-[10px] tracking-wider border border-[#111827] rounded-none">
              Borrador (Pendiente de contabilizar)
            </span>
          )}

          <span className="text-[#4B5563] text-[11px] font-normal">
            Usuario: <strong className="text-[#111827]">{usuarioNombre}</strong>
          </span>
        </div>
      </div>

      {/* 2. Barra de Herramientas de Escritorio con Atajos de Teclado */}
      <div className="bg-[#FFFFFF] border-b border-[#111827] px-2 py-1 flex items-center justify-between flex-wrap gap-1">
        <div className="flex items-center gap-1 flex-wrap">
          {/* F10 Nuevo */}
          <button
            onClick={onNuevo}
            className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] font-bold text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
            title="Crear nuevo voucher contable (F10)"
          >
            <Plus className="w-3.5 h-3.5 text-[#111827]" />
            <span>Nuevo <kbd className="text-[9px] bg-[#FFFFFF] px-1 border border-[#111827] text-[#4B5563] rounded-none">F10</kbd></span>
          </button>

          {/* Ctrl+S Guardar Asiento */}
          <button
            onClick={onGuardarBorrador}
            disabled={esContabilizado || isPeriodoCerrado}
            className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] disabled:opacity-40 border border-[#111827] text-[#111827] font-bold text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
            title="Guardar asiento en base de datos (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5 text-[#111827]" />
            <span>Guardar asiento <kbd className="text-[9px] bg-[#FFFFFF] px-1 border border-[#111827] text-[#4B5563] rounded-none">Ctrl+S</kbd></span>
          </button>

          {/* F8 Contabilizar */}
          <button
            onClick={onContabilizar}
            disabled={esContabilizado || isPeriodoCerrado || !puedeContabilizar}
            className="px-3 py-1 bg-[#111827] hover:bg-[#1F2937] disabled:opacity-40 border border-[#111827] text-[#FFFFFF] font-bold text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
            title="Validar partida doble y asentar con correlativo inmutable (F8)"
          >
            <CheckCircle className="w-3.5 h-3.5 text-[#FFFFFF]" />
            <span>Contabilizar <kbd className="text-[9px] bg-[#1F2937] px-1 border border-[#FFFFFF] text-[#FFFFFF] rounded-none">F8</kbd></span>
          </button>

          <span className="text-[#CBD5E1] mx-1">|</span>

          {/* Duplicar */}
          {onDuplicar && (
            <button
              onClick={onDuplicar}
              className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
              title="Duplicar asiento en nuevo borrador"
            >
              <Copy className="w-3.5 h-3.5 text-[#111827]" />
              <span>Duplicar</span>
            </button>
          )}

          {/* Extornar */}
          {onExtornar && esContabilizado && (
            <button
              onClick={onExtornar}
              className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
              title="Generar asiento de extorno inverso"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#111827]" />
              <span>Extornar</span>
            </button>
          )}

          {/* Anular */}
          {onAnular && esContabilizado && (
            <button
              onClick={onAnular}
              className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#B91C1C] text-[#B91C1C] text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
              title="Anular asiento contabilizado (genera extorno formal)"
            >
              <Ban className="w-3.5 h-3.5 text-[#B91C1C]" />
              <span>Anular</span>
            </button>
          )}

          {/* Imprimir */}
          {onImprimirVoucher && (
            <button
              onClick={onImprimirVoucher}
              className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
              title="Imprimir comprobante de voucher en formato estándar"
            >
              <Printer className="w-3.5 h-3.5 text-[#111827]" />
              <span>Imprimir</span>
            </button>
          )}

          {/* Buscar */}
          {onBuscar && (
            <button
              onClick={onBuscar}
              className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] text-[11px] rounded-none flex items-center gap-1 cursor-pointer"
              title="Buscar vouchers registrados (F3)"
            >
              <Search className="w-3.5 h-3.5 text-[#111827]" />
              <span>Buscar <kbd className="text-[9px] bg-[#FFFFFF] px-1 border border-[#111827] text-[#4B5563] rounded-none">F3</kbd></span>
            </button>
          )}
        </div>

        {/* Navegación de Vouchers Anterior / Siguiente */}
        <div className="flex items-center gap-1">
          {onAnteriorVoucher && (
            <button
              onClick={onAnteriorVoucher}
              className="p-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] rounded-none cursor-pointer"
              title="Voucher anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}
          {onSiguienteVoucher && (
            <button
              onClick={onSiguienteVoucher}
              className="p-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] rounded-none cursor-pointer"
              title="Voucher siguiente"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 3. Formulario Compacto de Encabezado (2 a 3 filas de escritorio) */}
      <div className="p-2.5 bg-[#FFFFFF] grid grid-cols-12 gap-x-3 gap-y-2 text-[11px]">
        {/* Fila 1 */}
        {/* Subdiario */}
        <div className="col-span-12 sm:col-span-4 flex items-center gap-1.5">
          <label className="w-20 font-bold text-[#111827] shrink-0">Subdiario:</label>
          {subdiarioFijo ? (
            <div className="flex-1 h-6 bg-[#FFFFFF] border border-[#111827] px-2 text-[#111827] font-mono font-bold text-[11px] rounded-none flex items-center gap-1">
              <span className="bg-[#111827] text-[#FFFFFF] px-1.5 py-0.2 rounded-none text-[10px]">{subdiario}</span>
              <span className="truncate">{subdiarioNombre || (subdiario === '10' ? 'Diario General' : subdiario === '08' ? 'Ajustes' : subdiario === '00' ? 'Apertura' : 'Subdiario Asignado')}</span>
            </div>
          ) : (
            <select
              value={subdiario}
              onChange={(e) => onSubdiarioChange(e.target.value)}
              disabled={esContabilizado}
              className="flex-1 h-6 bg-[#FFFFFF] border border-[#CBD5E1] focus:border-[#111827] px-2 text-[#111827] font-mono text-[11px] rounded-none focus:outline-none"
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
        <div className="col-span-6 sm:col-span-3 flex items-center gap-1.5">
          <label className="w-20 font-bold text-[#111827] shrink-0">Nº Voucher:</label>
          <input
            type="text"
            value={numeroVoucher}
            onChange={(e) => onNumeroVoucherChange(e.target.value)}
            disabled={esContabilizado}
            className="w-full h-6 bg-[#FFFFFF] border border-[#CBD5E1] focus:border-[#111827] px-2 text-[#111827] font-mono font-bold text-[11px] rounded-none focus:outline-none"
            placeholder="01090001"
          />
        </div>

        {/* Fecha Contable */}
        <div className="col-span-6 sm:col-span-3 flex items-center gap-1.5">
          <label className="w-20 font-bold text-[#111827] shrink-0">F. Contable:</label>
          <input
            type="date"
            value={fechaContable}
            onChange={(e) => onFechaContableChange(e.target.value)}
            disabled={esContabilizado}
            className="w-full h-6 bg-[#FFFFFF] border border-[#CBD5E1] focus:border-[#111827] px-2 text-[#111827] font-mono text-[11px] rounded-none focus:outline-none"
          />
        </div>

        {/* Moneda */}
        <div className="col-span-12 sm:col-span-2 flex items-center gap-1.5">
          <label className="w-16 font-bold text-[#111827] shrink-0">Moneda:</label>
          <select
            value={moneda}
            onChange={(e) => onMonedaChange(e.target.value as 'PEN' | 'USD')}
            disabled={esContabilizado}
            className="w-full h-6 bg-[#FFFFFF] border border-[#CBD5E1] focus:border-[#111827] px-2 text-[#111827] font-mono font-bold text-[11px] rounded-none focus:outline-none"
          >
            <option value="PEN">PEN (Soles)</option>
            <option value="USD">USD (Dólares)</option>
          </select>
        </div>

        {/* Fila 2 */}
        {/* Fecha Emisión Referencia */}
        <div className="col-span-12 sm:col-span-4 flex items-center gap-1.5">
          <label className="w-20 font-bold text-[#111827] shrink-0">F. Doc. Ref:</label>
          <input
            type="date"
            value={fechaEmisionDocRef}
            onChange={(e) => onFechaEmisionDocRefChange(e.target.value)}
            disabled={esContabilizado}
            className="w-full h-6 bg-[#FFFFFF] border border-[#CBD5E1] focus:border-[#111827] px-2 text-[#111827] font-mono text-[11px] rounded-none focus:outline-none"
          />
        </div>

        {/* Tipo de Cambio Unificado */}
        <div className="col-span-12 sm:col-span-4 flex items-center gap-1.5">
          <label className="w-20 font-bold text-[#111827] shrink-0">Tipo Cambio:</label>
          <div className="flex-1 flex items-center gap-1">
            {tipoCambioCompra > 0 && tipoCambioVenta > 0 ? (
              <>
                <span className="text-[10px] text-[#4B5563]">C:</span>
                <input
                  type="text"
                  readOnly
                  value={tipoCambioCompra.toFixed(3)}
                  className="w-14 h-6 bg-[#FFFFFF] border border-[#CBD5E1] px-1 text-[#111827] font-mono text-[11px] text-right rounded-none focus:outline-none"
                />
                <span className="text-[10px] text-[#4B5563]">V:</span>
                <input
                  type="text"
                  readOnly
                  value={tipoCambioVenta.toFixed(3)}
                  className="w-14 h-6 bg-[#FFFFFF] border border-[#CBD5E1] px-1 text-[#111827] font-mono text-[11px] text-right font-bold rounded-none focus:outline-none"
                />
              </>
            ) : (
              <span className="h-6 inline-flex items-center text-[11px] font-bold text-[#B91C1C] bg-[#FFFFFF] px-1.5 border border-[#B91C1C] rounded-none">
                Sin tipo de cambio
              </span>
            )}
            <button
              onClick={onActualizarTipoCambio}
              disabled={esContabilizado}
              className="h-6 px-1.5 bg-[#FFFFFF] hover:bg-[#F3F4F6] border border-[#111827] text-[#111827] rounded-none cursor-pointer"
              title="Ingresar o actualizar tipo de cambio"
            >
              <RefreshCw className="w-3 h-3 text-[#111827]" />
            </button>
          </div>
        </div>

        {/* Glosa General */}
        <div className="col-span-12 sm:col-span-12 flex items-center gap-1.5 pt-0.5">
          <label className="w-20 font-bold text-[#111827] shrink-0">Glosa General:</label>
          <input
            type="text"
            value={glosaGeneral}
            onChange={(e) => onGlosaGeneralChange(e.target.value)}
            disabled={esContabilizado}
            placeholder="Ingrese la descripción de la operación contable..."
            className="flex-1 h-6 bg-[#FFFFFF] border border-[#CBD5E1] focus:border-[#111827] px-2 text-[#111827] text-[11px] rounded-none focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};
