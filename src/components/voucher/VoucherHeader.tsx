import { SelectorEmergente } from '../ui/SelectorEmergente';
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
import type { SubdiarioItem } from '../../api/subdiariosApi';
import { PlantillaAsiento } from './plantillasAsientos';
import { MenuAccionesDropdown, ItemMenuAccion } from '../ui/MenuAccionesDropdown';
import { BotonAyudaAtajos } from '../ui/BotonAyudaAtajos';

interface VoucherHeaderProps {
  empresaRazonSocial: string;
  empresaRuc: string;
  periodo: string;
  usuarioNombre: string;
  subdiario: string;
  subdiarioFijo?: string;
  subdiarioNombre?: string;
  subdiariosDisponibles: SubdiarioItem[];
  errorSubdiarios?: boolean;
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
  subdiariosDisponibles,
  errorSubdiarios,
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
  const nombreSubdiario = subdiariosDisponibles.find(s => s.codigo === subdiario)?.nombre;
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
            {subdiario ? `${subdiarioObj.codigo} - ${nombreSubdiario || subdiarioObj.descripcion}` : 'Seleccione un subdiario'}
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
              Borrador
            </span>
          )}

          <span className="text-[#6E6E73] text-[11.5px] font-normal font-sans">
            Usuario: <strong className="font-medium text-[#1D1D1F]">{usuarioNombre}</strong>
          </span>
        </div>
      </div>

      {/* 2. Barra de Herramientas limpia (3 acciones principales + menú Más acciones + ayuda bajo demanda) */}
      <div className="bg-[#FFFFFF] border-b border-black/[0.08] px-4 py-2 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Contabilizar (Acción Primaria Única) */}
          <button
            type="button"
            onClick={onContabilizar}
            disabled={esContabilizado || isPeriodoCerrado || !puedeContabilizar}
            className="bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-40 text-white font-medium py-2 px-3.5 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-not-allowed"
            title="Validar partida doble y contabilizar (F8)"
          >
            <CheckCircle className="w-3.5 h-3.5 text-white" strokeWidth={1.6} />
            <span>Contabilizar</span>
          </button>

          {/* Guardar borrador */}
          <button
            type="button"
            onClick={onGuardarBorrador}
            disabled={esContabilizado || isPeriodoCerrado}
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] disabled:opacity-40 font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:cursor-not-allowed"
            title="Guardar borrador (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>Guardar</span>
          </button>

          {/* Nuevo voucher */}
          <button
            type="button"
            onClick={onNuevo}
            className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Nuevo asiento (F10)"
          >
            <Plus className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>Nuevo</span>
          </button>

          {/* Acciones secundarias agrupadas */}
          {(() => {
            const secundarias: ItemMenuAccion[] = [];
            if (onBuscar) {
              secundarias.push({
                id: 'buscar-voucher',
                label: 'Buscar asientos',
                icono: Search,
                title: 'Buscar asientos registrados (F3)',
                onClick: onBuscar,
              });
            }
            if (onImprimirVoucher) {
              secundarias.push({
                id: 'imprimir-voucher',
                label: 'Imprimir comprobante',
                icono: Printer,
                title: 'Vista previa e impresión',
                onClick: onImprimirVoucher,
              });
            }
            if (onDuplicar) {
              secundarias.push({
                id: 'duplicar-voucher',
                label: 'Duplicar asiento',
                icono: Copy,
                onClick: onDuplicar,
              });
            }
            if (onExtornar && esContabilizado) {
              secundarias.push({
                id: 'extornar-voucher',
                label: 'Extornar asiento',
                icono: RotateCcw,
                separadorAntes: true,
                onClick: onExtornar,
              });
            }
            if (onAnular && esContabilizado) {
              secundarias.push({
                id: 'anular-voucher',
                label: 'Anular asiento',
                icono: Ban,
                destructor: true,
                separadorAntes: !onExtornar,
                onClick: onAnular,
              });
            }
            return secundarias.length > 0 ? (
              <MenuAccionesDropdown items={secundarias} alineacion="left" />
            ) : null;
          })()}
        </div>

        {/* Navegación Anterior / Siguiente + Ayuda colapsable de atajos */}
        <div className="flex items-center gap-1.5">
          {onAnteriorVoucher && (
            <button
              type="button"
              onClick={onAnteriorVoucher}
              className="p-2 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] text-[#1D1D1F] rounded-md cursor-pointer transition-colors"
              title="Voucher anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          )}
          {onSiguienteVoucher && (
            <button
              type="button"
              onClick={onSiguienteVoucher}
              className="p-2 bg-transparent hover:bg-black/[0.04] border border-black/[0.10] text-[#1D1D1F] rounded-md cursor-pointer transition-colors"
              title="Voucher siguiente"
            >
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          )}
          <BotonAyudaAtajos
            atajos={[
              { tecla: 'F2', descripcion: 'Abrir catálogo PCGE' },
              { tecla: 'Tab / Enter', descripcion: 'Avanzar a la siguiente celda' },
              { tecla: 'Ctrl+Enter', descripcion: 'Agregar nueva línea' },
              { tecla: 'Ctrl+S', descripcion: 'Guardar borrador' },
              { tecla: 'F8', descripcion: 'Contabilizar asiento' },
              { tecla: 'F10', descripcion: 'Nuevo asiento' },
              { tecla: 'F3', descripcion: 'Buscar asientos' },
              { tecla: 'Esc', descripcion: 'Cerrar modal o cancelar' },
            ]}
          />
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
            <SelectorEmergente
              value={subdiario}
              onChange={(e) => onSubdiarioChange(e.target.value)}
              disabled={esContabilizado}
              className="flex-1 py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2.5 text-[#1D1D1F] font-mono text-[11.5px] rounded-md focus:outline-none"
            >
              {!subdiariosDisponibles.some(s => s.codigo === subdiario) && <option value={subdiario} disabled>{subdiario || (errorSubdiarios ? 'No se pudieron cargar los subdiarios' : 'Sin subdiarios disponibles')}</option>}
              {subdiariosDisponibles.map(s => (
                <option key={s.codigo} value={s.codigo}>
                  {s.codigo} - {s.nombre}
                </option>
              ))}
            </SelectorEmergente>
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
          <SelectorEmergente
            value={moneda}
            onChange={(e) => onMonedaChange(e.target.value as 'PEN' | 'USD')}
            disabled={esContabilizado}
            className="w-full py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2 text-[#1D1D1F] font-mono font-medium text-[11.5px] rounded-md focus:outline-none"
          >
            <option value="PEN">PEN (Soles)</option>
            <option value="USD">USD (Dólares)</option>
          </SelectorEmergente>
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
            placeholder="Glosa general"
            className="flex-1 py-1.5 bg-[#FFFFFF] border border-black/[0.10] focus:border-black/[0.25] px-2.5 text-[#1D1D1F] placeholder-[#6E6E73] text-[12px] rounded-md focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};
